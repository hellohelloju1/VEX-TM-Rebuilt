//! Bounded protobuf wire decoder for the recovered TM proto2 schemas.
use anyhow::{Context, Result, bail, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Map, Value, json};
use std::sync::OnceLock;
fn schema() -> &'static Value {
    static S: OnceLock<Value> = OnceLock::new();
    S.get_or_init(|| {
        serde_json::from_str(include_str!("../../assets/official-tm/schema.json")).unwrap()
    })
}
fn fields(name: &str) -> Result<&'static Map<String, Value>> {
    schema()["messages"][name]
        .as_object()
        .context("Unknown TM protobuf message")
}
fn varint(data: &[u8], pos: &mut usize) -> Result<u64> {
    let mut value = 0;
    for shift in (0..70).step_by(7) {
        let b = *data.get(*pos).context("Truncated protobuf varint")?;
        *pos += 1;
        ensure!(shift < 63 || b <= 1, "Protobuf varint overflow");
        value |= ((b & 127) as u64) << shift;
        if b < 128 {
            return Ok(value);
        }
    }
    bail!("Protobuf varint overflow")
}
fn take<'a>(data: &'a [u8], pos: &mut usize, n: usize) -> Result<&'a [u8]> {
    let end = pos.checked_add(n).context("Protobuf length overflow")?;
    let part = data.get(*pos..end).context("Truncated protobuf field")?;
    *pos = end;
    Ok(part)
}
fn put(mut n: u64, out: &mut Vec<u8>) {
    while n >= 128 {
        out.push((n as u8 & 127) | 128);
        n >>= 7
    }
    out.push(n as u8)
}
fn default(f: &Value) -> Value {
    if f["r"] == true {
        return json!([]);
    }
    let d = f["d"].as_str();
    match f["t"].as_u64().unwrap_or(0) {
        9 | 12 => json!(d.unwrap_or("")),
        8 => json!(d == Some("true")),
        11 => Value::Null,
        14 => {
            let e = &schema()["enums"][f["m"].as_str().unwrap_or("")];
            d.and_then(|d| e.get(d)).cloned().unwrap_or_else(|| {
                e.as_object()
                    .and_then(|e| e.values().min_by_key(|v| v.as_i64()))
                    .cloned()
                    .unwrap_or(json!(0))
            })
        }
        1 | 2 => json!(d.and_then(|d| d.parse::<f64>().ok()).unwrap_or(0.)),
        _ => json!(d.and_then(|d| d.parse::<i64>().ok()).unwrap_or(0)),
    }
}
pub fn decode(name: &str, data: &[u8]) -> Result<Value> {
    decode_at(name, data, 0)
}
fn decode_at(name: &str, data: &[u8], depth: usize) -> Result<Value> {
    ensure!(
        depth <= 24 && data.len() <= 16 * 1024 * 1024,
        "TM protobuf exceeds limits"
    );
    let fs = fields(name)?;
    let mut out: Map<String, Value> = fs.iter().map(|(k, f)| (k.clone(), default(f))).collect();
    let mut pos = 0;
    let mut count = 0;
    while pos < data.len() {
        count += 1;
        ensure!(count <= 200000, "Too many protobuf fields");
        let key = varint(data, &mut pos)?;
        let number = key >> 3;
        let wire = key & 7;
        ensure!(number > 0, "Invalid protobuf tag");
        let f = fs.iter().find(|(_, f)| f["n"].as_u64() == Some(number));
        let t = f.map(|(_, f)| f["t"].as_u64().unwrap_or(0)).unwrap_or(0);
        let value = match wire {
            0 => {
                let n = varint(data, &mut pos)?;
                match t {
                    8 => json!(n != 0),
                    5 | 14 => json!(n as i32),
                    17 | 18 => json!(((n >> 1) as i64) ^ -((n & 1) as i64)),
                    _ => json!(n),
                }
            }
            1 => {
                let b: [u8; 8] = take(data, &mut pos, 8)?.try_into()?;
                if t == 1 {
                    json!(f64::from_le_bytes(b))
                } else {
                    json!(u64::from_le_bytes(b))
                }
            }
            2 => {
                let n = usize::try_from(varint(data, &mut pos)?)?;
                let b = take(data, &mut pos, n)?;
                match t {
                    11 => decode_at(
                        f.unwrap().1["m"].as_str().context("Missing message type")?,
                        b,
                        depth + 1,
                    )?,
                    9 => json!(std::str::from_utf8(b).context("Invalid TM UTF-8")?),
                    12 => json!(STANDARD.encode(b)),
                    _ => Value::Null,
                }
            }
            5 => {
                let b: [u8; 4] = take(data, &mut pos, 4)?.try_into()?;
                if t == 2 {
                    json!(f32::from_le_bytes(b))
                } else {
                    json!(u32::from_le_bytes(b))
                }
            }
            _ => bail!("Unsupported protobuf wire type"),
        };
        if let Some((name, f)) = f {
            let expected = match t {
                1 | 6 | 16 => 1,
                9 | 11 | 12 => 2,
                2 | 7 | 15 => 5,
                _ => 0,
            };
            ensure!(wire == expected, "Unexpected protobuf field wire type");
            if f["r"] == true {
                out.get_mut(name)
                    .unwrap()
                    .as_array_mut()
                    .unwrap()
                    .push(value)
            } else {
                out.insert(name.clone(), value);
            }
        }
    }
    Ok(Value::Object(out))
}
pub fn encode(name: &str, value: &Value) -> Result<Vec<u8>> {
    encode_at(name, value, 0)
}
fn encode_at(name: &str, value: &Value, depth: usize) -> Result<Vec<u8>> {
    ensure!(depth < 24, "TM protobuf nesting limit");
    let mut out = Vec::new();
    for (k, v) in value.as_object().context("Expected protobuf object")? {
        let f = fields(name)?.get(k).context("Unknown protobuf field")?;
        let values = if f["r"] == true {
            v.as_array()
                .context("Expected repeated protobuf field")?
                .clone()
        } else {
            vec![v.clone()]
        };
        for v in values {
            if v.is_null() {
                continue;
            }
            let t = f["t"].as_u64().unwrap_or(0);
            let wire = match t {
                1 | 6 | 16 => 1,
                9 | 11 | 12 => 2,
                2 | 7 | 15 => 5,
                _ => 0,
            };
            put((f["n"].as_u64().unwrap() << 3) | wire, &mut out);
            match wire {
                0 => {
                    let n = if t == 8 {
                        u64::from(v.as_bool().unwrap_or(false))
                    } else if t == 14 && v.is_string() {
                        schema()["enums"][f["m"].as_str().unwrap()][v.as_str().unwrap()]
                            .as_i64()
                            .context("Unknown enum")? as u64
                    } else {
                        v.as_i64()
                            .map(|v| v as u64)
                            .or_else(|| v.as_u64())
                            .context("Invalid protobuf number")?
                    };
                    put(n, &mut out)
                }
                1 => out.extend(v.as_f64().unwrap_or(0.).to_le_bytes()),
                5 => out.extend((v.as_f64().unwrap_or(0.) as f32).to_le_bytes()),
                2 => {
                    let b = match t {
                        11 => encode_at(f["m"].as_str().unwrap(), &v, depth + 1)?,
                        12 => STANDARD.decode(v.as_str().unwrap_or(""))?,
                        _ => v
                            .as_str()
                            .context("Invalid protobuf text")?
                            .as_bytes()
                            .to_vec(),
                    };
                    put(b.len() as u64, &mut out);
                    out.extend(b)
                }
                _ => unreachable!(),
            }
        }
    }
    ensure!(out.len() <= 16 * 1024 * 1024, "TM protobuf exceeds limit");
    Ok(out)
}
