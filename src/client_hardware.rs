//! Controller attached to a desktop client connected to a remote event.
use crate::hardware::{self,V5};
use anyhow::{Result,bail,Context};
use serde_json::{Value,json};
use std::sync::{Arc,Mutex,OnceLock};
use std::time::{Duration,Instant};
#[derive(Default)]
pub struct FieldClock {pub phase:String,seconds:f64,anchor:Option<Instant>,seen:Option<Instant>,key:String}
impl FieldClock {
 pub fn receive(&mut self,p:&Value,now:Instant)->Result<()> {
  let phase=p["phase"].as_str().context("Missing timer phase")?;
  if !["Idle","Countdown","Autonomous","Driver","Paused","AutoPause","Finished","Aborted","Timeout"].contains(&phase){bail!("Invalid timer phase")}
  let seconds=p["seconds"].as_f64().context("Missing timer duration")?;
  if !seconds.is_finite()||!(0.0..=86400.0).contains(&seconds){bail!("Invalid timer duration")}
  let key=format!("{}:{}:{}",phase,p["active"],p["sync_id"]);
  let interval=5.0;
  if key!=self.key||self.anchor.is_none_or(|a|now.duration_since(a).as_secs_f64()>=interval)||!["Autonomous","Driver","Countdown"].contains(&phase){self.key=key;self.seconds=seconds;self.anchor=Some(now);}
  self.phase=phase.into();self.seen=Some(now);Ok(())
 }
 pub fn output(&self,now:Instant)->(&str,u64) {
  let fresh=self.seen.is_some_and(|s|now.duration_since(s)<Duration::from_secs(3));
  let running=["Autonomous","Driver"].contains(&self.phase.as_str());
  let seconds=(self.seconds-if running{self.anchor.map(|a|now.duration_since(a).as_secs_f64()).unwrap_or(0.0)}else{0.0}).max(0.0).ceil() as u64;
  if !fresh||seconds==0{return ("disable",0)}
  (match self.phase.as_str(){"Autonomous"=>"auto","Driver"=>"driver","Idle"=>"idle",_=>"disable"},seconds)
 }
}
#[derive(Default)]
struct Client {assigned_field:Option<String>,assigned_index:u32,client_id:String,owns_match:bool,driver:Option<V5>,clock:FieldClock,status:Value,error:String,mode:String,seconds:u64,prepared:Option<(u32,u32,u32)>}
fn client()->&'static Arc<Mutex<Client>> {
 static CLIENT:OnceLock<Arc<Mutex<Client>>>=OnceLock::new();
 CLIENT.get_or_init(||{let state=Arc::new(Mutex::new(Client{client_id:format!("client-{:016x}",rand::random::<u64>()),..Client::default()}));let worker=state.clone();std::thread::spawn(move||loop{
  std::thread::sleep(Duration::from_millis(200));let mut c=worker.lock().unwrap();let (mode,seconds)=c.clock.output(Instant::now());let mode=if c.owns_match{mode}else{"disable"}.to_owned();
  if !c.driver.as_ref().is_some_and(|d|d.connected){continue}
  let changed=c.mode!=mode;let tick=c.seconds!=seconds;
  let result=(||->Result<Value>{let d=c.driver.as_mut().unwrap();if changed{d.control(&mode,seconds)?}else{d.request("heartbeat")?;if tick{d.request(&format!("timer {}",seconds*1000))?;}}d.status()})();
  match result {Ok(status)=>{c.status=status;c.mode=mode.into();c.seconds=seconds;},Err(e)=>{c.error=e.to_string();c.driver=None;c.mode.clear();}}
 });state})
}
pub fn execute(command:&str,p:&Value)->Result<Value>{
 let mut c=client().lock().unwrap();
 match command {
  "sync"=>{c.clock.receive(p,Instant::now())?;c.owns_match=p["owner"].as_str()==Some(c.client_id.as_str())&&c.assigned_field.as_deref()==p["field_name"].as_str()&&c.assigned_field.is_some();
   let tuple=(p["round"].as_u64().unwrap_or(0).min(99) as u32,p["number"].as_u64().unwrap_or(0).min(100000) as u32,p["field"].as_u64().unwrap_or(1).clamp(1,64) as u32);
   if c.assigned_field.as_deref()==p["field_name"].as_str()&&c.assigned_field.is_some()&&c.prepared!=Some(tuple)&&tuple.0>0&&!["Autonomous","Driver","Countdown"].contains(&c.clock.phase.as_str()) {
    if let Some(d)=c.driver.as_mut().filter(|d|d.connected){d.prepare(tuple.0,tuple.1,tuple.2)?;c.prepared=Some(tuple);}
   }
  },
  "assign"=>{
   if c.owns_match&&["Autonomous","Driver","Countdown","Paused","AutoPause"].contains(&c.clock.phase.as_str()){bail!("Finish or abort the match before changing the assigned field")}
   let name=p["field"].as_str().filter(|f|!f.is_empty()&&f.len()<=256).context("Choose a field")?;
   let index=p["field_index"].as_u64().filter(|i|(1..=64).contains(i)).context("Choose a valid field")? as u32;
   if let Some(d)=c.driver.as_mut().filter(|d|d.connected){d.control("disable",0)?;}
   c.assigned_field=Some(name.into());c.assigned_index=index;c.owns_match=false;c.prepared=None;c.mode.clear();
  },
  "discover"|"rescan"|"connect"=>{
   if c.owns_match&&["Autonomous","Driver","Countdown","Paused","AutoPause"].contains(&c.clock.phase.as_str()){bail!("Finish or abort the match before changing local controllers")}
   match command {"discover"=>{c.driver=None;c.driver=Some(V5::discover(&hardware::default_driver())?);c.prepared=None;},"rescan"=>{c.driver.as_mut().context("Discover local controllers first")?.rescan()?;},_=>{if c.assigned_field.is_none(){bail!("Assign this controller to a field before connecting")};let i=p["index"].as_u64().context("Choose a local controller index")?;let d=c.driver.as_mut().context("Discover local controllers first")?;if i>=d.count as u64{bail!("Controller index is not available")};d.connect(i as usize)?;c.mode.clear();c.prepared=None;}}
   c.error.clear();
  },
  "disconnect"=>{c.driver=None;c.mode.clear();c.prepared=None;},
  "sound"=>{let name=p["name"].as_str().unwrap_or("");if !["Start.wav","Pause.wav","Stop.wav","Abort.wav","Warning.wav"].contains(&name){bail!("Unknown match sound")};crate::platform::play_sound(name);},
  "status"=>{},
  _=>bail!("Unknown local hardware action")
 }
 Ok(json!({"assigned_field":c.assigned_field,"assigned_index":c.assigned_index,"client_id":c.client_id,"owns_match":c.owns_match,"connected":c.driver.as_ref().is_some_and(|d|d.connected),"count":c.driver.as_ref().map(|d|d.count).unwrap_or(0),"status":c.status,"error":c.error,"local_client":true,"driver":hardware::default_driver().to_string_lossy()}))
}
pub fn disconnect(){let _=execute("disconnect",&Value::Null);}
