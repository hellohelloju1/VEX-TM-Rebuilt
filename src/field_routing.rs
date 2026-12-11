use std::{collections::{HashMap,HashSet},time::{Instant,Duration}};
use anyhow::{Result,bail};
#[derive(Default)]pub struct ControllerFields {known:HashSet<String>,clients:HashMap<String,(String,Instant)>}
impl ControllerFields {
 pub fn register(&mut self,id:&str,field:&str,connected:bool,fields:&[String],now:Instant)->Result<()> {
  self.clients.retain(|_,(_,seen)|now.duration_since(*seen)<Duration::from_secs(10));
  if !id.starts_with("client-")||id.len()!=23{bail!("Invalid controller identity")}
  if !connected {self.clients.remove(id);return Ok(())}
  if !fields.iter().any(|f|f==field){bail!("Choose a configured field for this controller")}
  if self.clients.iter().any(|(other,(f,_))|other!=id&&f==field){bail!("This field already has a connected controller on another computer")}
  self.known.insert(field.into());
  self.clients.insert(id.into(),(field.into(),now));Ok(())
 }
 pub fn is_remote(&self,field:&str)->bool{self.known.contains(field)}
 pub fn owner(&self,field:&str,now:Instant)->Option<String>{self.clients.iter().find(|(_, (f,seen))|f==field&&now.duration_since(*seen)<Duration::from_secs(10)).map(|(id,_)|id.clone())}
}
pub fn match_field(scheduled:&str,explicit:Option<&str>,fields:&[String])->Result<String>{let field=explicit.unwrap_or(scheduled);if !fields.iter().any(|f|f==field){bail!("Unknown field")};Ok(field.into())}
