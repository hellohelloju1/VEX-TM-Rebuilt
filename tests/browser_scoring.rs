use tournament_manager_rs::scoring::Game;
#[test]
fn export_browser_rule_parity_cases(){
 let Ok(path)=std::env::var("TMRS_BROWSER_PARITY") else{return};let mut cases=vec![];
 for g in Game::all(){for seed in 0..48 {
  let mut m=g.new_match(1,if seed%3==0{3}else{2},&[1,2,3,4]);let mut i=0;
  for v in m.values.values_mut().chain(m.alliances.iter_mut().flat_map(|a|a.values.values_mut())) {i+=1;*v=if seed==0{0}else{((seed*17+i*3)%4)as i64};}
  if seed%7==0 {m.alliances[0].teams[0].dq=true;}
  if let (Ok(score),Ok(errors))=(g.score(&m),g.constraints(&m)){cases.push(serde_json::json!({"game":g.id(),"match":m,"expected":{"score":score,"errors":errors}}));}
 }}
 std::fs::write(path,serde_json::to_vec(&cases).unwrap()).unwrap();assert!(!cases.is_empty());
}
