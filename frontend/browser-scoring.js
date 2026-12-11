// Generated from bundled rule AST. Regenerate with tools/generate-browser-scoring.py.
const truth=x=>Array.isArray(x)?x.length>0:!!x;
const item=(o,k)=>o?.[k]??0;
const attr=(o,k)=>{
 if(k==='append')return x=>o.push(x);
 if(k==='add')return x=>{if(!o.includes(x))o.push(x);};
 if(k==='update')return xs=>{for(const x of xs)if(!o.includes(x))o.push(x);};
 if(k==='format')return (...xs)=>xs.reduce((s,x)=>s.replace('{}',x),o);
 return o[k];
};
const collections={namedtuple:(_name,fields)=>(...args)=>{const kw=typeof args.at(-1)==='object'&&!Array.isArray(args.at(-1))?args.pop():{};return Object.fromEntries(fields.map((f,i)=>[f,kw[f]??args[i]]));}};
const enumerate=xs=>xs.map((x,i)=>[i,x]),any=xs=>xs.some(truth),sum=xs=>xs.reduce((a,b)=>a+b,0),int=Math.trunc,list=(xs=[])=>[...xs],set=(xs=[])=>[...new Set(xs)],next=(xs,fallback=null)=>xs[0]??fallback;
const IsMatchElim=m=>m.round>=3&&m.round<=9,IsMatchRoundRobin=m=>m.round===16,IsMatchTopNFinals=m=>m.round===15;
export const browserRules={};
browserRules["VIQC_2025_MixAndMatch"]=(()=>{function calc_match_score(match_score){var FinalScore=attr(collections,"namedtuple")("FinalScore",["alliances"]);
var Alliance=attr(collections,"namedtuple")("Alliance",["score","dq","teams"]);
var Team=attr(collections,"namedtuple")("Team",["score","wp","awp","ap","sp","win","loss","tie","no_show"]);
var final=FinalScore({"alliances":[]});
var score=((((((((item(attr(match_score,"scoreTypes"),"connected_pins")*1)+(item(attr(match_score,"scoreTypes"),"connected_beams")*10))+(item(attr(match_score,"scoreTypes"),"color_2_stacks")*5))+(item(attr(match_score,"scoreTypes"),"color_3_stacks")*15))+(item(attr(match_score,"scoreTypes"),"stacks_in_matching_goal")*10))+(item(attr(match_score,"scoreTypes"),"stacks_connected_to_standoff")*10))+(item(attr(match_score,"scoreTypes"),"cleared_starting_pins")*2))+(item(attr(match_score,"scoreTypes"),"robots_contacting_scoring_objects")*2));
var alliance_dq=false;
var ignore_no_show=false;
if(truth(IsMatchTopNFinals(attr(match_score,"matchTuple")))){if(truth(any([attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"dq"),attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"dq")]))){var alliance_dq=true;
var score=0;}else{if(truth((truth((truth(attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"noShow"))&&truth(!truth(attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"noShow")))))||truth((truth(attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"noShow"))&&truth(!truth(attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"noShow")))))))){var ignore_no_show=true;}else{}}}else{}
for(var [alliance_idx,alliance] of enumerate(attr(match_score,"alliances"))){var dq=(truth((truth(alliance_dq)||truth(attr(item(attr(alliance,"teams"),0),"dq"))||truth((truth(attr(item(attr(alliance,"teams"),0),"noShow"))&&truth(!truth(ignore_no_show))))))?true:false);
attr(attr(final,"alliances"),"append")(Alliance({"score":(truth(!truth(dq))?score:0),"dq":dq,"teams":[]}));}
for(var [alliance_idx,alliance] of enumerate(attr(final,"alliances"))){for(var team_score of attr(item(attr(match_score,"alliances"),alliance_idx),"teams")){if(truth((truth(attr(team_score,"dq"))||truth((truth(attr(team_score,"noShow"))&&truth(!truth(ignore_no_show))))||truth(attr(alliance,"dq"))))){var score=0;
var stop_time=0;}else{var score=attr(alliance,"score");
var stop_time=item(attr(match_score,"scoreTypes"),"stoptime");}
attr(attr(alliance,"teams"),"append")(Team({"score":score,"wp":stop_time,"awp":0,"ap":0,"sp":0,"win":0,"loss":0,"tie":0,"no_show":attr(team_score,"noShow")}));}}
return final;}
function check_constraints(match_score){var invalid_inputs=set();
var num_stacks=(item(attr(match_score,"scoreTypes"),"color_2_stacks")+item(attr(match_score,"scoreTypes"),"color_3_stacks"));
if(truth(((num_stacks>21)))){attr(invalid_inputs,"update")(["color_2_stacks","color_3_stacks"]);}else{}
if(truth(((num_stacks>((item(attr(match_score,"scoreTypes"),"connected_pins")+(item(attr(match_score,"scoreTypes"),"connected_beams")*3))/2))))){attr(invalid_inputs,"update")(["connected_pins","connected_beams","color_2_stacks","color_3_stacks"]);}else{}
return (truth(invalid_inputs)?list(invalid_inputs):null);}return {calc_match_score,check_constraints};})();
browserRules["VRC_2025_PushBack"]=(()=>{function calc_match_score(match_score){var red_alliance=0;
var blue_alliance=1;
var control_bonus_red=1;
var control_bonus_blue=2;
var auto_win_bonus=10;
var auto_tie_bonus=5;
var FinalScore=attr(collections,"namedtuple")("FinalScore",["alliances"]);
var Alliance=attr(collections,"namedtuple")("Alliance",["score","dq","teams"]);
var Team=attr(collections,"namedtuple")("Team",["score","wp","awp","ap","sp","win","loss","tie","no_show"]);
var final=FinalScore({"alliances":[]});
var red_alliance_score=0;
var blue_alliance_score=0;
red_alliance_score+=(3*(((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal")));
blue_alliance_score+=(3*(((item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal")));
red_alliance_score+=(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_1")===control_bonus_red)))?10:0);
red_alliance_score+=(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_2")===control_bonus_red)))?10:0);
blue_alliance_score+=(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_1")===control_bonus_blue)))?10:0);
blue_alliance_score+=(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_2")===control_bonus_blue)))?10:0);
if(truth(((item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal")>item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal"))))){red_alliance_score+=8;}else{if(truth(((item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal")>item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal"))))){blue_alliance_score+=8;}else{}}
if(truth(((item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal")>item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal"))))){red_alliance_score+=6;}else{if(truth(((item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal")>item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal"))))){blue_alliance_score+=6;}else{}}
for(var [alliance_idx,alliance] of enumerate(attr(match_score,"alliances"))){if(truth(((alliance_idx===red_alliance)))){var alliance_score=red_alliance_score;}else{if(truth(((alliance_idx===blue_alliance)))){var alliance_score=blue_alliance_score;}else{var alliance_score=0;}}
alliance_score+=((item(attr(alliance,"scoreTypes"),"auto")*auto_win_bonus)+(item(attr(alliance,"scoreTypes"),"auto_tie")*auto_tie_bonus));
if(truth(((item(attr(alliance,"scoreTypes"),"parked_robots")===1)))){alliance_score+=8;}else{if(truth(((item(attr(alliance,"scoreTypes"),"parked_robots")===2)))){alliance_score+=30;}else{}}
var alliance_dq=false;
if(truth((truth(IsMatchElim(attr(match_score,"matchTuple")))||truth(IsMatchRoundRobin(attr(match_score,"matchTuple")))))){var alliance_dq=any((()=>{const out=[];for(const team of attr(alliance,"teams")){if(truth(attr(team,"dq"))){out.push(true);}}return out;})());}else{}
alliance_dq|=next((()=>{const out=[];for(const team of attr(alliance,"teams")){if(truth((truth(!truth(attr(team,"dq")))&&truth(!truth(attr(team,"noShow")))))){out.push(0);}}return out;})(),1);
attr(attr(final,"alliances"),"append")(Alliance({"score":(truth(!truth(alliance_dq))?alliance_score:0),"dq":alliance_dq,"teams":[]}));}
for(var [alliance_idx,alliance] of enumerate(attr(final,"alliances"))){for(var team_score of attr(item(attr(match_score,"alliances"),alliance_idx),"teams")){if(truth((truth(attr(team_score,"dq"))||truth(attr(team_score,"noShow"))||truth(attr(alliance,"dq"))))){attr(attr(alliance,"teams"),"append")(Team({"score":0,"wp":0,"awp":0,"ap":0,"sp":0,"win":0,"loss":1,"tie":0,"no_show":attr(team_score,"noShow")}));
continue;}else{}
var this_alliance=item(attr(match_score,"alliances"),alliance_idx);
var other_alliance=item(attr(match_score,"alliances"),(1-alliance_idx));
var our_dq=sum((()=>{const out=[];for(const t of attr(this_alliance,"teams")){out.push((truth(attr(t,"dq"))?1:0));}return out;})());
var their_dq=sum((()=>{const out=[];for(const t of attr(other_alliance,"teams")){out.push((truth(attr(t,"dq"))?1:0));}return out;})());
var wp=0;
if(truth(attr(item(attr(final,"alliances"),(1-alliance_idx)),"dq"))){var wp=2;}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")>attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){var wp=2;}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")<attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){if(truth(((their_dq>0)))){var wp=2;}else{}}else{if(truth(((their_dq===0)))){var wp=1;}else{if(truth((truth(((their_dq>0)))&&truth(((our_dq===0)))))){var wp=2;}else{if(truth((truth(((their_dq>0)))&&truth(((our_dq>0)))))){var wp=1;}else{}}}}}}
var awp=item(attr(this_alliance,"scoreTypes"),"auto_wp");
var ap=((item(attr(this_alliance,"scoreTypes"),"auto")*auto_win_bonus)+(item(attr(this_alliance,"scoreTypes"),"auto_tie")*auto_tie_bonus));
var sp=0;
if(truth(attr(item(attr(final,"alliances"),(1-alliance_idx)),"dq"))){var sp=attr(item(attr(final,"alliances"),alliance_idx),"score");}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")>attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){var sp=attr(item(attr(final,"alliances"),(1-alliance_idx)),"score");}else{var sp=attr(item(attr(final,"alliances"),alliance_idx),"score");}}
var win=int(((wp===2)));
var tie=int(((wp===1)));
var loss=int(!truth((truth(win)||truth(tie))));
attr(attr(alliance,"teams"),"append")(Team({"score":attr(alliance,"score"),"wp":wp,"awp":awp,"ap":ap,"sp":sp,"win":win,"loss":loss,"tie":tie,"no_show":attr(team_score,"noShow")}));}}
return final;}
function check_constraints(match_score){var control_bonus_red=1;
var control_bonus_blue=2;
function get(alliance,name){return item(attr(item(attr(match_score,"alliances"),alliance),"scoreTypes"),name);}
var invalid_inputs=set();
if(truth((((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_1"))>16)))){attr(invalid_inputs,"update")(["red_blocks_long_goal_1","blue_blocks_long_goal_1"]);}else{}
if(truth((((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_2")+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_2"))>16)))){attr(invalid_inputs,"update")(["red_blocks_long_goal_2","blue_blocks_long_goal_2"]);}else{}
if(truth((((item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal")+item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal"))>8)))){attr(invalid_inputs,"update")(["red_blocks_upper_goal","blue_blocks_upper_goal"]);}else{}
if(truth((((item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal")+item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal"))>8)))){attr(invalid_inputs,"update")(["red_blocks_lower_goal","blue_blocks_lower_goal"]);}else{}
if(truth((((((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal"))>44)))){attr(invalid_inputs,"update")(["red_blocks_long_goal_1","red_blocks_long_goal_2","red_blocks_upper_goal","red_blocks_lower_goal"]);}else{}
if(truth((((((item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal"))>44)))){attr(invalid_inputs,"update")(["blue_blocks_long_goal_1","blue_blocks_long_goal_2","blue_blocks_upper_goal","blue_blocks_lower_goal"]);}else{}
if(truth((((((((((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_1")+item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"red_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"red_blocks_lower_goal"))+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_1"))+item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_2"))+item(attr(match_score,"scoreTypes"),"blue_blocks_upper_goal"))+item(attr(match_score,"scoreTypes"),"blue_blocks_lower_goal"))>48)))){attr(invalid_inputs,"update")(["red_blocks_long_goal_1","red_blocks_long_goal_2","red_blocks_upper_goal","red_blocks_lower_goal","blue_blocks_long_goal_1","blue_blocks_long_goal_2","blue_blocks_upper_goal","blue_blocks_lower_goal"]);}else{}
if(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_1")===control_bonus_red)))){if(truth(((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_1")===0)))){attr(invalid_inputs,"update")(["control_bonus_long_goal_1","red_blocks_long_goal_1"]);}else{}}else{if(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_1")===control_bonus_blue)))){if(truth(((item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_1")===0)))){attr(invalid_inputs,"update")(["control_bonus_long_goal_1","blue_blocks_long_goal_1"]);}else{}}else{}}
if(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_2")===control_bonus_red)))){if(truth(((item(attr(match_score,"scoreTypes"),"red_blocks_long_goal_2")===0)))){attr(invalid_inputs,"update")(["control_bonus_long_goal_2","red_blocks_long_goal_2"]);}else{}}else{if(truth(((item(attr(match_score,"scoreTypes"),"control_bonus_long_goal_2")===control_bonus_blue)))){if(truth(((item(attr(match_score,"scoreTypes"),"blue_blocks_long_goal_2")===0)))){attr(invalid_inputs,"update")(["control_bonus_long_goal_2","blue_blocks_long_goal_2"]);}else{}}else{}}
if(truth((((get(0,"auto")+get(1,"auto"))>1)))){attr(invalid_inputs,"update")(["a1_auto","a2_auto"]);}else{}
return (truth(invalid_inputs)?list(invalid_inputs):null);}return {calc_match_score,check_constraints};})();
browserRules["VIQC_2026_LevelUp"]=(()=>{function calc_match_score(match_score){var FinalScore=attr(collections,"namedtuple")("FinalScore",["alliances"]);
var Alliance=attr(collections,"namedtuple")("Alliance",["score","dq","teams"]);
var Team=attr(collections,"namedtuple")("Team",["score","wp","awp","ap","sp","win","loss","tie","no_show"]);
var final=FinalScore({"alliances":[]});
var score=(((((((((item(attr(match_score,"scoreTypes"),"red_goal_floor")*1)+(item(attr(match_score,"scoreTypes"),"blue_goal_floor")*1))+(item(attr(match_score,"scoreTypes"),"red_goal_level_1")*3))+(item(attr(match_score,"scoreTypes"),"blue_goal_level_1")*3))+(item(attr(match_score,"scoreTypes"),"red_goal_level_2")*6))+(item(attr(match_score,"scoreTypes"),"blue_goal_level_2")*6))+(item(attr(match_score,"scoreTypes"),"red_goal_level_3")*12))+(item(attr(match_score,"scoreTypes"),"blue_goal_level_3")*12))+(item(attr(match_score,"scoreTypes"),"goal_level_4")*16));
var alliance_dq=false;
var ignore_no_show=false;
if(truth(IsMatchTopNFinals(attr(match_score,"matchTuple")))){if(truth(any([attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"dq"),attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"dq")]))){var alliance_dq=true;
var score=0;}else{if(truth((truth((truth(attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"noShow"))&&truth(!truth(attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"noShow")))))||truth((truth(attr(item(attr(item(attr(match_score,"alliances"),1),"teams"),0),"noShow"))&&truth(!truth(attr(item(attr(item(attr(match_score,"alliances"),0),"teams"),0),"noShow")))))))){var ignore_no_show=true;}else{}}}else{}
for(var [alliance_idx,alliance] of enumerate(attr(match_score,"alliances"))){var dq=(truth((truth(alliance_dq)||truth(attr(item(attr(alliance,"teams"),0),"dq"))||truth((truth(attr(item(attr(alliance,"teams"),0),"noShow"))&&truth(!truth(ignore_no_show))))))?true:false);
attr(attr(final,"alliances"),"append")(Alliance({"score":(truth(!truth(dq))?score:0),"dq":dq,"teams":[]}));}
for(var [alliance_idx,alliance] of enumerate(attr(final,"alliances"))){for(var team_score of attr(item(attr(match_score,"alliances"),alliance_idx),"teams")){if(truth((truth(attr(team_score,"dq"))||truth((truth(attr(team_score,"noShow"))&&truth(!truth(ignore_no_show))))||truth(attr(alliance,"dq"))))){var score=0;
var stop_time=0;}else{var score=attr(alliance,"score");
var stop_time=item(attr(match_score,"scoreTypes"),"stoptime");}
attr(attr(alliance,"teams"),"append")(Team({"score":score,"wp":stop_time,"awp":0,"ap":0,"sp":0,"win":0,"loss":0,"tie":0,"no_show":attr(team_score,"noShow")}));}}
return final;}
function check_constraints(match_score){var invalid_inputs=set();
var num_red=(((item(attr(match_score,"scoreTypes"),"red_goal_floor")+item(attr(match_score,"scoreTypes"),"red_goal_level_1"))+item(attr(match_score,"scoreTypes"),"red_goal_level_2"))+item(attr(match_score,"scoreTypes"),"red_goal_level_3"));
var num_blue=(((item(attr(match_score,"scoreTypes"),"blue_goal_floor")+item(attr(match_score,"scoreTypes"),"blue_goal_level_1"))+item(attr(match_score,"scoreTypes"),"blue_goal_level_2"))+item(attr(match_score,"scoreTypes"),"blue_goal_level_3"));
var num_yellow=item(attr(match_score,"scoreTypes"),"goal_level_4");
if(truth((((num_red+num_yellow)>22)))){attr(invalid_inputs,"update")(["red_goal_floor","red_goal_level_1","red_goal_level_2","red_goal_level_3"]);
attr(invalid_inputs,"add")("goal_level_4");}else{}
if(truth((((num_blue+num_yellow)>22)))){attr(invalid_inputs,"update")(["blue_goal_floor","blue_goal_level_1","blue_goal_level_2","blue_goal_level_3"]);
attr(invalid_inputs,"add")("goal_level_4");}else{}
if(truth(((((num_red+num_blue)+num_yellow)>38)))){attr(invalid_inputs,"update")(["red_goal_floor","red_goal_level_1","red_goal_level_2","red_goal_level_3"]);
attr(invalid_inputs,"update")(["blue_goal_floor","blue_goal_level_1","blue_goal_level_2","blue_goal_level_3"]);
attr(invalid_inputs,"add")("goal_level_4");}else{}
return (truth(invalid_inputs)?list(invalid_inputs):null);}return {calc_match_score,check_constraints};})();
browserRules["VRC_2026_Override"]=(()=>{function calc_match_score(match_score){var red_alliance=0;
var blue_alliance=1;
var toggle_red=1;
var toggle_blue=2;
var auto_win_bonus=12;
var auto_tie_bonus=6;
var FinalScore=attr(collections,"namedtuple")("FinalScore",["alliances"]);
var Alliance=attr(collections,"namedtuple")("Alliance",["score","dq","teams"]);
var Team=attr(collections,"namedtuple")("Team",["score","wp","awp","ap","sp","win","loss","tie","no_show"]);
var final=FinalScore({"alliances":[]});
var red_alliance_score=0;
var blue_alliance_score=0;
red_alliance_score+=(5*((((item(attr(match_score,"scoreTypes"),"red_quad_1_red_pins")+item(attr(match_score,"scoreTypes"),"red_quad_2_red_pins"))+item(attr(match_score,"scoreTypes"),"blue_quad_1_red_pins"))+item(attr(match_score,"scoreTypes"),"blue_quad_2_red_pins"))+item(attr(match_score,"scoreTypes"),"center_red_pins")));
blue_alliance_score+=(5*((((item(attr(match_score,"scoreTypes"),"red_quad_1_blue_pins")+item(attr(match_score,"scoreTypes"),"red_quad_2_blue_pins"))+item(attr(match_score,"scoreTypes"),"blue_quad_1_blue_pins"))+item(attr(match_score,"scoreTypes"),"blue_quad_2_blue_pins"))+item(attr(match_score,"scoreTypes"),"center_blue_pins")));
for(var quadrant of ["red_quad_1","red_quad_2","blue_quad_1","blue_quad_2"]){if(truth(((item(attr(match_score,"scoreTypes"),(quadrant+"_toggle"))===toggle_red)))){red_alliance_score+=(item(attr(match_score,"scoreTypes"),(quadrant+"_yellow_pins"))*10);}else{if(truth(((item(attr(match_score,"scoreTypes"),(quadrant+"_toggle"))===toggle_blue)))){blue_alliance_score+=(item(attr(match_score,"scoreTypes"),(quadrant+"_yellow_pins"))*10);}else{}}}
if(truth(((item(attr(item(attr(match_score,"alliances"),red_alliance),"scoreTypes"),"midfield_robots")>item(attr(item(attr(match_score,"alliances"),blue_alliance),"scoreTypes"),"midfield_robots"))))){red_alliance_score+=(item(attr(match_score,"scoreTypes"),"center_yellow_pins")*10);}else{if(truth(((item(attr(item(attr(match_score,"alliances"),red_alliance),"scoreTypes"),"midfield_robots")<item(attr(item(attr(match_score,"alliances"),blue_alliance),"scoreTypes"),"midfield_robots"))))){blue_alliance_score+=(item(attr(match_score,"scoreTypes"),"center_yellow_pins")*10);}else{}}
for(var [alliance_idx,alliance] of enumerate(attr(match_score,"alliances"))){var alliance_score=0;
if(truth(((alliance_idx===red_alliance)))){var alliance_score=red_alliance_score;}else{if(truth(((alliance_idx===blue_alliance)))){var alliance_score=blue_alliance_score;}else{}}
alliance_score+=((item(attr(alliance,"scoreTypes"),"auto")*auto_win_bonus)+(item(attr(alliance,"scoreTypes"),"auto_tie")*auto_tie_bonus));
alliance_score+=(item(attr(alliance,"scoreTypes"),"midfield_robots")*8);
var alliance_dq=false;
if(truth((truth(IsMatchElim(attr(match_score,"matchTuple")))||truth(IsMatchRoundRobin(attr(match_score,"matchTuple")))))){var alliance_dq=any((()=>{const out=[];for(const team of attr(alliance,"teams")){if(truth(attr(team,"dq"))){out.push(true);}}return out;})());}else{}
alliance_dq|=next((()=>{const out=[];for(const team of attr(alliance,"teams")){if(truth((truth(!truth(attr(team,"dq")))&&truth(!truth(attr(team,"noShow")))))){out.push(0);}}return out;})(),1);
attr(attr(final,"alliances"),"append")(Alliance({"score":(truth(!truth(alliance_dq))?alliance_score:0),"dq":alliance_dq,"teams":[]}));}
for(var [alliance_idx,alliance] of enumerate(attr(final,"alliances"))){for(var team_score of attr(item(attr(match_score,"alliances"),alliance_idx),"teams")){if(truth((truth(attr(team_score,"dq"))||truth(attr(team_score,"noShow"))||truth(attr(alliance,"dq"))))){attr(attr(alliance,"teams"),"append")(Team({"score":0,"wp":0,"awp":0,"ap":0,"sp":0,"win":0,"loss":1,"tie":0,"no_show":attr(team_score,"noShow")}));
continue;}else{}
var this_alliance=item(attr(match_score,"alliances"),alliance_idx);
var other_alliance=item(attr(match_score,"alliances"),(1-alliance_idx));
var our_dq=sum((()=>{const out=[];for(const t of attr(this_alliance,"teams")){out.push((truth(attr(t,"dq"))?1:0));}return out;})());
var their_dq=sum((()=>{const out=[];for(const t of attr(other_alliance,"teams")){out.push((truth(attr(t,"dq"))?1:0));}return out;})());
var wp=0;
if(truth(attr(item(attr(final,"alliances"),(1-alliance_idx)),"dq"))){var wp=2;}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")>attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){var wp=2;}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")<attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){if(truth(((their_dq>0)))){var wp=2;}else{}}else{if(truth(((their_dq===0)))){var wp=1;}else{if(truth((truth(((their_dq>0)))&&truth(((our_dq===0)))))){var wp=2;}else{if(truth((truth(((their_dq>0)))&&truth(((our_dq>0)))))){var wp=1;}else{}}}}}}
var awp=item(attr(this_alliance,"scoreTypes"),"auto_wp");
var ap=((item(attr(this_alliance,"scoreTypes"),"auto")*auto_win_bonus)+(item(attr(this_alliance,"scoreTypes"),"auto_tie")*auto_tie_bonus));
var sp=0;
if(truth(attr(item(attr(final,"alliances"),(1-alliance_idx)),"dq"))){var sp=attr(item(attr(final,"alliances"),alliance_idx),"score");}else{if(truth(((attr(item(attr(final,"alliances"),alliance_idx),"score")>attr(item(attr(final,"alliances"),(1-alliance_idx)),"score"))))){var sp=attr(item(attr(final,"alliances"),(1-alliance_idx)),"score");}else{var sp=attr(item(attr(final,"alliances"),alliance_idx),"score");}}
var win=int(((wp===2)));
var tie=int(((wp===1)));
var loss=int(!truth((truth(win)||truth(tie))));
attr(attr(alliance,"teams"),"append")(Team({"score":attr(alliance,"score"),"wp":wp,"awp":awp,"ap":ap,"sp":sp,"win":win,"loss":loss,"tie":tie,"no_show":attr(team_score,"noShow")}));}}
return final;}
function check_constraints(match_score){function get(alliance,name){return item(attr(item(attr(match_score,"alliances"),alliance),"scoreTypes"),name);}
var invalid_inputs=set();
for(var quadrant of ["red_quad_1","red_quad_2","blue_quad_1","blue_quad_2"]){if(truth(((((item(attr(match_score,"scoreTypes"),(quadrant+"_red_pins"))+item(attr(match_score,"scoreTypes"),(quadrant+"_blue_pins")))+item(attr(match_score,"scoreTypes"),(quadrant+"_yellow_pins")))>16)))){attr(invalid_inputs,"update")([(quadrant+"_red_pins"),(quadrant+"_blue_pins"),(quadrant+"_yellow_pins")]);}else{}}
if(truth(((((item(attr(match_score,"scoreTypes"),"center_red_pins")+item(attr(match_score,"scoreTypes"),"center_blue_pins"))+item(attr(match_score,"scoreTypes"),"center_yellow_pins"))>8)))){attr(invalid_inputs,"update")(["center_red_pins","center_blue_pins","center_yellow_pins"]);}else{}
for(var [color,max_pins] of [["red",24],["blue",24],["yellow",78]]){if(truth(((((((item(attr(match_score,"scoreTypes"),attr("red_quad_1_{}_pins","format")(color))+item(attr(match_score,"scoreTypes"),attr("red_quad_2_{}_pins","format")(color)))+item(attr(match_score,"scoreTypes"),attr("blue_quad_1_{}_pins","format")(color)))+item(attr(match_score,"scoreTypes"),attr("blue_quad_2_{}_pins","format")(color)))+item(attr(match_score,"scoreTypes"),attr("center_{}_pins","format")(color)))>max_pins)))){attr(invalid_inputs,"update")([attr("red_quad_1_{}_pins","format")(color),attr("red_quad_2_{}_pins","format")(color),attr("blue_quad_1_{}_pins","format")(color),attr("blue_quad_2_{}_pins","format")(color),attr("center_{}_pins","format")(color)]);}else{}}
if(truth((((get(0,"auto")+get(1,"auto"))>1)))){attr(invalid_inputs,"update")(["a1_auto","a2_auto"]);}else{}
return (truth(invalid_inputs)?list(invalid_inputs):null);}return {calc_match_score,check_constraints};})();
export function localScore(game,match){const rules=browserRules[game];if(!rules)throw Error('Unsupported local scoring game');const m={matchTuple:{round:match.round},scoreTypes:match.values||{},alliances:match.alliances.map(a=>({scoreTypes:a.values||{},teams:a.teams.map(t=>({dq:!!t.dq,noShow:!!t.no_show}))}))};return JSON.parse(JSON.stringify({score:rules.calc_match_score(m),errors:rules.check_constraints(m)||[]},(_k,v)=>typeof v==='boolean'?Number(v):v));}
