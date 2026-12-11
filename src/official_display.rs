//! Standalone, display-only client for the official TM protocol v2.
//! Neither the official app nor Python is needed at runtime.
pub mod proto;
pub mod wire;
use anyhow::{Context, Result, bail, ensure};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
use wire::Wire;
use zeroize::Zeroizing;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DisplayKind {
    Pit,
    Field,
}
impl DisplayKind {
    pub fn parse(s: &str) -> Result<Self> {
        match s {
            "pit" => Ok(Self::Pit),
            "field" => Ok(Self::Field),
            _ => bail!("Official TM connections support pit and field displays only"),
        }
    }
}
struct View {
    data: Value,
    selected: Option<Value>,
    status: String,
    connected: bool,
    stamp: f64,
    stamp_at: Instant,
}
struct Client {
    cancel: Arc<AtomicBool>,
    view: Mutex<View>,
}
fn clients() -> &'static Mutex<HashMap<u64, Arc<Client>>> {
    static C: OnceLock<Mutex<HashMap<u64, Arc<Client>>>> = OnceLock::new();
    C.get_or_init(Default::default)
}
fn get(id: u64) -> Result<Arc<Client>> {
    clients()
        .lock()
        .unwrap()
        .get(&id)
        .cloned()
        .context("Official TM display connection is closed")
}
pub fn choices(data: &Value) -> Vec<Value> {
    let mut out = Vec::new();
    for p in data["pits"]["displays"].as_array().into_iter().flatten() {
        let id = p["id"].as_i64().unwrap_or(0);
        if id > 0 {
            out.push(json!({"key":format!("pit:{id}"),"kind":"Pit","name":p["name"],"id":id,"division":p["division"]["id"].as_u64().unwrap_or(1)}))
        }
    }
    for fs in data["fields"]["fieldSets"].as_array().into_iter().flatten() {
        for f in fs["fields"].as_array().into_iter().flatten() {
            let id = f["id"].as_i64().unwrap_or(0);
            let set = fs["id"].as_i64().unwrap_or(0);
            if id > 0 && set > 0 {
                out.push(json!({"key":format!("field:{set}:{id}"),"kind":"Field","name":format!("{} · {}",fs["name"].as_str().unwrap_or("Field set"),f["name"].as_str().unwrap_or("Field")),"field_name":f["name"],"id":id,"fieldset":set,"division":1}))
            }
        }
    }
    out
}
pub fn connect(address: &str, password: String) -> Result<Value> {
    ensure!(password.len() <= 1024, "Password is too long");
    let password = Zeroizing::new(password);
    let cancel = Arc::new(AtomicBool::new(false));
    let mut wire = Wire::connect(address, &password, cancel.clone())?;
    let mut data = json!({"event_name":"Tournament","version":"","game_name":"","teams_per_alliance":2,"fields":{},"pits":{},"teams":{},"matches":{},"rankings":{},"skills":[],"logos":{},"timers":{},"scores":{},"warnings":[]});
    bootstrap(&mut wire, &mut data)?;
    let available = choices(&data);
    ensure!(
        !available.is_empty(),
        "This server has no configured pit displays or fields"
    );
    let id = rand::random::<u64>() & 0x001f_ffff_ffff_ffff;
    let result = json!({"id":id,"event_name":data["event_name"],"version":data["version"],"choices":available});
    let client = Arc::new(Client {
        cancel,
        view: Mutex::new(View {
            data,
            selected: None,
            status: String::new(),
            connected: true,
            stamp: wire.now(),
            stamp_at: Instant::now(),
        }),
    });
    {
        let mut all = clients().lock().unwrap();
        ensure!(
            all.len() < 12,
            "Close an official TM display before opening another"
        );
        all.insert(id, client.clone());
    }
    let address = address.to_owned();
    std::thread::spawn(move || worker(client, wire, address, password));
    Ok(result)
}
fn bootstrap(w: &mut Wire, d: &mut Value) -> Result<()> {
    let v = w.request(138, json!({}))?;
    d["version"] = v["eventConfig"]["backendVer"].clone();
    let v = w.request(101, json!({}))?;
    d["event_name"] = v["eventConfig"]["eventName"].clone();
    d["fields"] = w.request(300, json!({}))?["fieldSetList"].clone();
    d["pits"] = w.request(302, json!({}))?["pitDisplayList"].clone();
    if let Ok(v) = w.request(103, json!({})) {
        d["teams_per_alliance"] = v["eventConfig"]["teamsPerAlliance"].clone()
    }
    if let Ok(v) = w.request(127, json!({})) {
        d["game_name"] = v["scoringConfig"]["gameName"].clone()
    }
    d["teams"] = w.request(704, json!({}))?["teamList"].clone();
    d["timezone"] = json!(w.timezone);
    Ok(())
}
fn refresh(w: &mut Wire, d: &mut Value, selection: Option<&Value>, full: bool) -> Result<()> {
    // Fetch only display data. No schema-defined request is exposed to the GUI.
    if full {
        d["fields"] = w.request(300, json!({}))?["fieldSetList"].clone();
        d["pits"] = w.request(302, json!({}))?["pitDisplayList"].clone();
        d["teams"] = w.request(704, json!({}))?["teamList"].clone();
        if let Ok(v) = w.request(142, json!({})) {
            d["logos"] = v["sponsorLogos"].clone()
        }
    }
    let Some(sel) = selection else { return Ok(()) };
    let division = sel["division"].as_u64().filter(|d| *d > 0).unwrap_or(1);
    let filter =
        json!({"matchTuple":{"division":division,"round":0,"instance":0,"match":0,"session":0}});
    d["matches"] = w.request(1004, filter)?["matchSchedule"].clone();
    if let Ok(v) = w.request(
        1100,
        json!({"division":{"id":division},"matchTuple":{"round":2}}),
    ) {
        d["rankings"] = v["rankings"].clone()
    }
    if sel["kind"] == "Pit" {
        let v=w.request(305,json!({"displayState":{"displayType":2,"pitDisplayId":sel["id"],"division":{"id":division}}}))?;
        d["display_state"] = v["displayState"].clone();
        let screen = d["display_state"]["screen"].as_u64().unwrap_or(5);
        let changed_screen = d["last_screen"] != json!(screen);
        if matches!(screen, 7 | 14) && (full || changed_screen || d["alliances_dirty"] == true) {
            let count = w
                .request(107, json!({"division":{"id":division}}))
                .ok()
                .and_then(|v| v["eventConfig"]["numElimAlliances"].as_u64())
                .unwrap_or(16)
                .min(64);
            let mut alliances = Vec::new();
            for id in 1..=count {
                if let Ok(v) = w.request(
                    1300,
                    json!({"division":{"id":division},"elimAlliance":{"allianceId":id}}),
                ) {
                    alliances.push(v["elimAlliance"].clone());
                }
            }
            d["alliances"] = json!(alliances);
            d["alliances_dirty"] = json!(false);
        }
        if screen == 8 && (full || changed_screen || d["bracket_dirty"] == true) {
            let tuples = d["matches"]["matches"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|m| {
                    let t = &m["matchTuple"];
                    let r = t["round"].as_u64()?;
                    if (3..=9).contains(&r) {
                        Some((r, t["instance"].as_u64().unwrap_or(1)))
                    } else {
                        None
                    }
                })
                .collect::<std::collections::BTreeSet<_>>();
            let mut bracket = Vec::new();
            for (round, instance) in tuples.into_iter().take(128) {
                if let Ok(v) = w.request(
                    1305,
                    json!({"matchTuple":{"division":division,"round":round,"instance":instance}}),
                ) {
                    bracket.push(json!({"round":round,"instance":instance,"alliances":v["elimAllianceList"]["alliances"]}));
                }
            }
            d["bracket"] = json!(bracket);
            d["bracket_dirty"] = json!(false);
        }
        if screen == 15 && (full || changed_screen) {
            if let Ok(v) = w.request(708, json!({})) {
                d["inspection"] = v["teamInspectionList"].clone();
            }
        }
        d["last_screen"] = json!(screen);

        // Driver and autonomous skills challenge identifiers follow the original client.
        let mut skills = Vec::new();
        for id in [1, 2] {
            if let Ok(v) = w.request(1204, json!({"sideChallenge":{"id":id}})) {
                skills.extend(
                    v["sideChallengeScoreList"]["scores"]
                        .as_array()
                        .cloned()
                        .unwrap_or_default(),
                )
            }
        }
        d["skills"] = json!(skills);
    } else {
        d["on_field"] = w.request(
            309,
            json!({"onFieldMatch":{"field":{"id":sel["id"],"fieldSetId":sel["fieldset"]}}}),
        )?["onFieldMatch"]
            .clone();
    }
    // Saved results follow the field selected by the host display, not the active match.
    let saved_field = if sel["kind"] == "Pit" { d["display_state"]["field"].clone() }
        else { json!({"id":sel["id"],"fieldSetId":sel["fieldset"]}) };
    d["saved_match"] = Value::Null;
    if saved_field["fieldSetId"].as_u64().unwrap_or(0) > 0 {
        if let Ok(v) = w.request(311, json!({"savedMatch":{"field":saved_field}})) {
            d["saved_match"] = v["savedMatch"].clone();
        }
    }
    // Keep totals for the on-field match and the two most recently submitted quals.
    let mut tuples = d["matches"]["matches"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|m| m["state"] == 4 && m["matchTuple"]["round"] == 2)
        .rev()
        .take(2)
        .map(|m| m["matchTuple"].clone())
        .collect::<Vec<_>>();
    if d["on_field"]["matchTuple"].is_object() {
        tuples.push(d["on_field"]["matchTuple"].clone())
    }
    if d["saved_match"]["matchTuple"].is_object() { tuples.push(d["saved_match"]["matchTuple"].clone()); }
    for t in tuples {
        let cache = tuple_key(&t);
        if let Ok(v) = w.request(1000, json!({"matchTuple":t})) {
            d["scores"][&cache] =
                score_totals(&v["matchScore"], d["game_name"].as_str().unwrap_or(""))
        }
    }
    Ok(())
}
pub fn tuple_key(t: &Value) -> String {
    ["division", "round", "instance", "match", "session"]
        .iter()
        .map(|k| t[*k].as_i64().unwrap_or(0).to_string())
        .collect::<Vec<_>>()
        .join(":")
}
fn score_totals(raw: &Value, name: &str) -> Value {
    use crate::{
        model::{AllianceInput, Match, Slot},
        scoring::Game,
    };
    use std::collections::BTreeMap;
    fn values(v: &Value) -> BTreeMap<String, i64> {
        v.as_array()
            .into_iter()
            .flatten()
            .filter_map(|x| Some((x["key"].as_str()?.into(), x["value"].as_i64()?)))
            .collect()
    }
    let all = Game::all();
    let game = all.iter().find(|g| {
        g.data["name"]
            .as_str()
            .is_some_and(|n| n.replace("&&", "&").eq_ignore_ascii_case(name))
            || g.id() == name
    });
    let Some(game) = game else { return Value::Null };
    let m = Match {
        round: raw["matchTuple"]["round"].as_u64().unwrap_or(2) as u32,
        values: values(&raw["scoreTypes"]),
        alliances: raw["alliances"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|a| AllianceInput {
                values: values(&a["scoreTypes"]),
                teams: a["teams"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .map(|t| Slot {
                        team: t["id"].as_u64().unwrap_or(0) as u32,
                        dq: t["dq"].as_bool().unwrap_or(false),
                        no_show: t["noShow"].as_bool().unwrap_or(false),
                        ..Default::default()
                    })
                    .collect(),
            })
            .collect(),
        ..Default::default()
    };
    game.score(&m).unwrap_or(Value::Null)
}
fn fieldset(n: &Value) -> Option<String> {
    n["fieldTime"]["field"]["fieldSetId"]
        .as_i64()
        .or_else(|| n["fieldState"]["field"]["fieldSetId"].as_i64())
        .or_else(|| n["field"]["fieldSetId"].as_i64())
        .map(|v| v.to_string())
}
fn apply_notices(w: &mut Wire, d: &mut Value) -> Result<bool> {
    let mut changed = false;
    for n in std::mem::take(&mut w.notices) {
        let id = n["id"].as_u64().unwrap_or(0);
        if id == 32 {
            bail!("Official tournament server shut down")
        }
        if id == 42 {
            bail!("Tournament password changed. Connect again with the new password.")
        }
        match id {
            15 | 16 | 17 | 39 => {
                if let Some(fs) = fieldset(&n) {
                    let old = d["timers"][&fs].clone();
                    let time = if n["fieldTime"].is_object() {
                        n["fieldTime"].clone()
                    } else {
                        old["time"].clone()
                    };
                    d["timers"][&fs] = json!({"id":id,"time":time,"state":n["fieldState"],"schedule":n["matchTimeSchedList"],"now":w.now()});
                }
            }
            59 => d["event_name"] = n["eventName"].clone(),
            61 => d["field_status"] = n["fieldControlStatus"].clone(),
            8 | 10 | 38 => {
                d["alliances_dirty"] = json!(true);
                d["bracket_dirty"] = json!(true);
                changed = true;
            }
            3 => {
                d["bracket_dirty"] = json!(true);
                changed = true;
            }
            _ => changed = true,
        }
    }
    Ok(changed)
}
fn worker(client: Arc<Client>, mut wire: Wire, address: String, password: Zeroizing<String>) {
    let mut last_refresh = Instant::now() - Duration::from_secs(10);
    let mut last_full = Instant::now() - Duration::from_secs(60);
    let original_id = wire.server_id.clone();
    while !client.cancel.load(Ordering::Relaxed) {
        let result = (|| -> Result<()> {
            wire.poll()?;
            let (mut data, selected) = {
                let v = client.view.lock().unwrap();
                (v.data.clone(), v.selected.clone())
            };
            let changed = apply_notices(&mut wire, &mut data)?;
            {
                let mut v = client.view.lock().unwrap();
                v.data = data.clone();
                v.stamp = wire.now();
                v.stamp_at = Instant::now();
            }
            if last_refresh.elapsed() >= Duration::from_secs(2)
                || (changed && last_refresh.elapsed() >= Duration::from_millis(300))
            {
                let full = last_full.elapsed() >= Duration::from_secs(20);
                refresh(&mut wire, &mut data, selected.as_ref(), full)?;
                if full {
                    last_full = Instant::now()
                }
                last_refresh = Instant::now();
                apply_notices(&mut wire, &mut data)?;
            }
            let mut v = client.view.lock().unwrap();
            v.data = data;
            v.connected = true;
            v.status.clear();
            v.stamp = wire.now();
            v.stamp_at = Instant::now();
            Ok(())
        })();
        if let Err(error) = result {
            if client.cancel.load(Ordering::Relaxed) {
                break;
            }
            let message = format!("{error:#}");
            {
                let mut v = client.view.lock().unwrap();
                v.connected = false;
                v.status = message.clone();
            }
            if message.contains("password")
                || message.contains("certificate")
            {
                break;
            }
            // Keep this session alive across network outages and server restarts.
            // Cancellation is checked during backoff and by the socket layer.
            let mut delay = 1;
            loop {
                for _ in 0..delay * 10 {
                    if client.cancel.load(Ordering::Relaxed) { return; }
                    std::thread::sleep(Duration::from_millis(100));
                }
                match wire.reconnect(&address, &password) {
                    Ok(new) => {
                        if new.server_id != original_id {
                            client.view.lock().unwrap().status =
                                "Server tournament changed. Connect again to choose its displays.".into();
                            return;
                        }
                        wire = new;
                        last_refresh = Instant::now() - Duration::from_secs(10);
                        last_full = Instant::now() - Duration::from_secs(60);
                        break;
                    }
                    Err(error) => {
                        let message = format!("{error:#}");
                        client.view.lock().unwrap().status = message.clone();
                        if message.contains("password") || message.contains("certificate") { return; }
                    }
                }
                delay = (delay * 2).min(10);
            }
        }
    }
}
pub fn select(id: u64, key: &str) -> Result<Value> {
    let c = get(id)?;
    let mut v = c.view.lock().unwrap();
    ensure!(v.connected, "Official TM server is disconnected");
    let selected = choices(&v.data)
        .into_iter()
        .find(|d| d["key"] == key)
        .context("Choose a configured pit display or field")?;
    v.selected = Some(selected.clone());
    Ok(selected)
}
pub fn snapshot(id: u64) -> Result<Value> {
    let c = get(id)?;
    let v = c.view.lock().unwrap();
    let now = if v.connected {
        v.stamp + v.stamp_at.elapsed().as_secs_f64()
    } else {
        v.stamp
    };
    Ok(
        json!({"connected":v.connected,"error":v.status,"selection":v.selected,"server_now":now,"data":v.data,"id":id,"event_name":v.data["event_name"],"version":v.data["version"],"choices":choices(&v.data)}),
    )
}
pub fn disconnect(id: u64) {
    if let Some(c) = clients().lock().unwrap().remove(&id) {
        c.cancel.store(true, Ordering::Relaxed)
    }
}
pub fn disconnect_all() {
    let ids = clients()
        .lock()
        .unwrap()
        .keys()
        .copied()
        .collect::<Vec<_>>();
    for id in ids {
        disconnect(id)
    }
}
