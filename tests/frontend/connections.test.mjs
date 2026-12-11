import {test} from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';
import {connectionDialog} from '../../frontend/connections.js';import {officialSnapshot,officialChoices,officialTimer} from '../../frontend/official.js';import {rankingsContent} from '../../frontend/displays.js';
test('official server signs in without any installed runtime and exposes only configured pit/field choices',async()=>{const win=new Window(),doc=win.document;doc.body.innerHTML=connectionDialog('official');assert.ok(doc.querySelector('#official-address'));assert.equal(doc.querySelector('#official-password').type,'password');assert.ok(doc.querySelector('[data-action="official-connect"]'));assert.ok(!doc.querySelector('[data-action="remote-open:control"]'));assert.ok(!doc.querySelector('[data-action="official-choose"]'));doc.body.innerHTML=officialChoices({event_name:'<event>',version:'2',choices:[{key:'pit:1',name:'<Pit>',kind:'Pit'},{key:'field:2:3',name:'Field',kind:'Field'}]});assert.equal(doc.querySelectorAll('[data-action^="official-select:"]').length,2);assert.equal(doc.querySelector('event'),null);assert.match(doc.body.textContent,/<event>/);assert.ok(doc.querySelector('#official-fullscreen').checked);doc.body.innerHTML=connectionDialog();assert.ok(doc.querySelector('#remote-address'));assert.ok(doc.querySelector('[data-action="remote-open:control"]'));await win.happyDOM.close();});
const raw=()=>({connected:true,server_now:102,selection:{kind:'Field',fieldset:1,id:3,field_name:'Main'},data:{event_name:'Test',teams_per_alliance:2,fields:{fieldSets:[{fields:[{id:3,fieldSetId:1,name:'Main'}]}]},teams:{teams:[{id:1,number:'1A',name:'Alpha'},{id:2,number:'2B',name:'Beta'}]},matches:{matches:[{matchTuple:{division:1,round:2,match:1},assignedField:{id:3,fieldSetId:1},timeScheduled:120,state:0,alliances:[{teams:[{id:1}]},{teams:[{id:2}]}]}]},on_field:{matchTuple:{division:1,round:2,match:1}},rankings:{ranks:[{rank:1,number:'',name:'',alliance:{teams:[{number:'1A',name:'Alpha'}]},wp:2}]},skills:[{teamId:1,challengeId:1,score:30},{teamId:1,challengeId:2,score:20}],timers:{1:{id:15,time:{field:{id:3,fieldSetId:1},currentBlock:0,currentBlockStart:100,currentBlockEnd:103,blockList:{entries:[{type:5,seconds:3},{type:2,seconds:15},{type:3,seconds:105}]}}}},scores:{'1:2:0:1:0':{alliances:[{score:12},{score:34}]}},logos:{logos:[]}}});
test('native display data preserves team names, server rankings, scores and skills types',()=>{const r=raw(),s=officialSnapshot(r);assert.equal(s.active,1);assert.equal(s.event.matches[0].alliances[0].teams[0].team,1);assert.equal(s.rankings[0].team,1);assert.equal(s.scores.alliances[0].score,12);assert.equal(s.event.skills[0].programming,true);assert.equal(s.event.skills[1].programming,false);assert.equal(s.scheduled_start_ms,120000);r.selection={kind:'Pit',id:1};r.data.display_state={screen:9};const pit=officialSnapshot(r);assert.equal(pit.event.config.displays[0].kind,'Pit');assert.equal(pit.event.config.displays[0].screen,'Skills');assert.match(rankingsContent(pit,true),/Alpha/);});
test('field timer follows timestamped countdown, autonomous and driver blocks without controlling field',()=>{const r=raw();assert.deepEqual(officialTimer(r,r.selection),{phase:'Countdown',seconds:2});r.server_now=108;assert.deepEqual(officialTimer(r,r.selection),{phase:'Autonomous',seconds:10});r.server_now=120;assert.deepEqual(officialTimer(r,r.selection),{phase:'Driver',seconds:103});r.server_now=224;assert.deepEqual(officialTimer(r,r.selection),{phase:'Finished',seconds:0});r.data.timers[1]={id:16,state:{cause:5},time:{currentBlockEnd:27}};assert.deepEqual(officialTimer(r,r.selection),{phase:'Finished',seconds:0});r.data.timers={};assert.equal(officialTimer(r,r.selection).phase,'Awaiting timer');});

test('official nested ranking identities render numbers and names even before the roster arrives',()=>{
 const r=raw();r.selection={kind:'Pit',id:1};r.data.display_state={screen:5};
 r.data.rankings={ranks:[{rank:1,number:'',name:'',alliance:{teams:[{number:'1A',name:'Alpha'}]},wp:2},{rank:2,number:'',name:'',alliance:{teams:[{number:'2B',name:'Beta'}]},wp:1}]};
 for(const roster of [r.data.teams,{teams:[]}]){
  r.data.teams=roster;const s=officialSnapshot(r),html=rankingsContent(s);
  for(const text of ['1A','Alpha','2B','Beta'])assert.ok(html.includes(text),`Missing ${text}`);
  for(const rank of s.rankings){const team=s.event.teams.find(t=>t.id===rank.team);assert.ok(team?.number);assert.ok(team?.name);}
 }
 r.data.teams={teams:[{id:9,number:'1a ',name:''}]};const s=officialSnapshot(r);assert.equal(s.rankings[0].team,9);assert.equal(s.event.teams.find(t=>t.id===9).name,'Alpha');
});
test('legacy flat identities and paired IQ ranking identities remain visible',()=>{
 const r=raw();r.data.teams={teams:[]};r.data.rankings={ranks:[{rank:1,number:'44A',name:'Legacy'},{rank:2,alliance:{teams:[{number:'55A',name:'First'},{number:'66B',name:'Second'}]}}]};
 const s=officialSnapshot(r),html=rankingsContent(s);for(const text of ['44A','Legacy','55A &amp; 66B','First &amp; Second'])assert.ok(html.includes(text),text);
});

test('official saved results replace upcoming cards and corrections stay live',()=>{
 const r=raw();r.selection={kind:'Pit',id:1};r.data.display_state={screen:5};delete r.data.on_field;
 const first=r.data.matches.matches[0];
 r.data.matches.matches=[first,{...structuredClone(first),matchTuple:{division:1,round:2,match:2}}];
 let view=officialSnapshot(r);assert.equal(view.recent_quals.length,0);
 first.state=5;view=officialSnapshot(r);assert.equal(view.event.matches[0].state,'Scored');assert.equal(view.recent_quals.length,0);
 first.state=4;view=officialSnapshot(r);assert.equal(view.event.matches[0].state,'Submitted');assert.equal(view.recent_quals.length,1);
 let html=rankingsContent(view);assert.match(html,/FINAL/);assert.match(html,/>12</);assert.match(html,/>34</);
 r.data.scores['1:2:0:1:0']={alliances:[{score:56},{score:78}]};
 html=rankingsContent(officialSnapshot(r));assert.match(html,/>56</);assert.match(html,/>78</);assert.doesNotMatch(html,/>12</);
 // Reopening an official score removes it from the final-results section.
 first.state=5;assert.equal(officialSnapshot(r).recent_quals.length,0);
});

test('official saved-results screen follows the saved match independently of the active field',()=>{
 const r=raw();r.selection={kind:'Pit',id:1};r.data.display_state={screen:4};
 r.data.matches.matches[0].state=4;r.data.saved_match={matchTuple:{division:1,round:2,match:1}};
 const s=officialSnapshot(r);assert.equal(s.field_control.audience,'Saved Match Results');assert.equal(s.event.config.displays[0].kind,'Audience');assert.equal(s.field_control.saved.number,1);assert.deepEqual(s.field_control.saved_score.alliances,[{score:12},{score:34}]);
 delete r.data.saved_match;assert.equal(officialSnapshot(r).field_control.saved,undefined);
});
