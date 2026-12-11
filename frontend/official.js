import {startDisplay} from './displays.js';
import {escapeHtml as h} from './planner.js';
export const matchKey=t=>['division','round','instance','match','session'].map(k=>Number(t?.[k])||0).join(':');
const modes={1:'None',4:'Saved Match Results',5:'Rankings',6:'Logo',7:'Alliance Selection',8:'Elim Bracket',9:'Skills Rankings',13:'Schedule',14:'Alliance Selection',15:'Inspection',16:'Rankings',19:'Schedule',21:'Rankings',22:'Logo',23:'Rankings'};
export function officialTimer(raw,selection){
 const data=raw.data||{},clock=data.timers?.[String(selection?.fieldset)],now=raw.server_now||0;
 if(!clock)return {phase:'Awaiting timer',seconds:0};
 const time=clock.time||{},blocks=time.blockList?.entries||[],type=clock.id;
 if(time.field?.id&&time.field.id!==selection.id)return {phase:'Idle',seconds:0};
 if(type===17)return {phase:'Idle',seconds:clock.schedule?.entries?.[0]?.seconds||0};
 if(type===16)return {phase:'Finished',seconds:0};
 if(type===39){const state=clock.state||{};if(state.cause===3)return {phase:'Paused',seconds:Math.max(0,Math.ceil((time.currentBlockEnd||0)-(clock.now||0)))};if([2,5,6].includes(state.cause))return {phase:'Finished',seconds:0};}
 let index=Math.max(0,time.currentBlock||0),end=Number(time.currentBlockEnd)||0;
 while(end<=now&&index+1<blocks.length){index++;const block=blocks[index];if(block.type===4&&block.seconds===0)return {phase:'AutoPause',seconds:0};end+=block.seconds||0;}
 const block=blocks[index];if(!block)return {phase:'Awaiting timer',seconds:0};
 if(end<=now)return {phase:'Finished',seconds:0};
 const phase={1:'Timeout',2:'Autonomous',3:'Driver',4:'Paused',5:'Countdown'}[block.type]||'Idle';
 const seconds=Math.max(0,Math.ceil((end-now)/(phase==='Countdown'?.75:1)));
 return {phase:raw.connected?phase:'Disconnected',seconds};
}
export function officialSnapshot(raw){
 const d=raw.data||{},sel=raw.selection||{},iq=Number(d.teams_per_alliance)===1||/iq|level up|levelup|mix.*match/i.test(d.game_name||'');
 const teams=(d.teams?.teams||[]).map(t=>({id:t.id,number:t.number||'',name:t.name||'',organization:t.school||'',checked_in:!!t.checkedIn,inspected:(d.inspection?.teams||[]).some(i=>i.info?.id===t.id&&i.status===3)}));
 const teamId=t=>t.id||teams.find(x=>x.number===t.number)?.id||0;
 const fieldName=f=>(d.fields?.fieldSets||[]).flatMap(s=>s.fields||[]).find(x=>x.id===f?.id&&(!f.fieldSetId||x.fieldSetId===f.fieldSetId))?.name||f?.name||'';
 const matches=(d.matches?.matches||[]).map((m,i)=>({id:i+1,official_key:matchKey(m.matchTuple),round:m.matchTuple?.round||2,number:m.matchTuple?.match||0,instance:m.matchTuple?.instance||0,field:fieldName(m.assignedField),planned:m.timeScheduled?new Date((m.timeScheduled-Number(d.timezone||0))*1000).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',timeZone:'UTC'}):'',state:m.state===4?'Submitted':m.state===5?'Scored':'Unplayed',alliances:(m.alliances||[]).map(a=>({teams:(a.teams||[]).map(t=>({team:teamId(t)}))})),values:{},planned_epoch:m.timeScheduled||0}));
 const onField=d.on_field,active=matches.find(m=>m.official_key===matchKey(onField?.matchTuple)&&(!sel.field_name||m.field===sel.field_name));
 // Current official rankings use alliance.teams; the flat fields are legacy.
 // Ranking identities also cover the brief interval before a roster refresh.
 let nextDisplayTeam=-1;
 const numberKey=n=>String(n??'').trim().toUpperCase();
 const rankingTeam=r=>{
  const identities=(r.alliance?.teams||[]).filter(t=>numberKey(t.number));
  if(!identities.length&&numberKey(r.number))identities.push({number:r.number,name:r.name});
  const members=identities.map(identity=>{
   let team=teams.find(t=>numberKey(t.number)===numberKey(identity.number));
   if(!team){team={id:nextDisplayTeam--,number:String(identity.number).trim(),name:identity.name||'',organization:'',checked_in:false,inspected:false};teams.push(team);}
   else if(!team.name&&identity.name)team.name=identity.name;
   return team;
  });
  if(members.length===1)return members[0].id;
  if(members.length>1){const group={id:nextDisplayTeam--,number:members.map(t=>t.number).join(' & '),name:members.map(t=>t.name).filter(Boolean).join(' & ')};teams.push(group);return group.id;}
  return 0;
 };
 const ranks=(d.rankings?.ranks||[]).slice().sort((a,b)=>a.rank-b.rank).map(r=>({team:rankingTeam(r),wp:r.wp||0,ap:r.ap||0,sp:r.sp||0,wins:r.wins||0,losses:r.losses||0,ties:r.ties||0,average_score:r.avgPoints||0}));
 const skills=(d.skills||[]).filter(s=>!s.deleted).map(s=>({team:s.teamId||teams.find(t=>t.number===s.teamNum)?.id||0,score:s.score||0,programming:s.challengeId===1}));
 const sponsors=(d.logos?.logos||[]).filter(s=>s.data).map(s=>({name:s.name||'Sponsor',image:Uint8Array.from(atob(s.data),c=>c.charCodeAt(0))}));
 const mode=modes[d.display_state?.screen]||'Rankings',pitRanks=['Rankings','Skills Rankings'].includes(mode);
 const display={id:1,name:sel.name||'Official TM',kind:sel.kind==='Field'?'Field':pitRanks?'Pit':'Audience',field:sel.kind==='Field'?sel.field_name:undefined,screen:mode==='Skills Rankings'?'Skills':'Rankings'};
 const alliances=(d.alliances||[]).map(a=>(a.teams||[]).slice().sort((a,b)=>a.position-b.position).map(t=>t.id||teams.find(x=>x.number===t.teamNum)?.id||0));
 const bracket=(d.bracket||[]).map((b,i)=>({id:i+1,round:b.round,instance:b.instance,teams:(b.alliances||[]).map(a=>(a.teams||[]).map(t=>t.id||teams.find(x=>x.number===t.teamNum)?.id||0)),wins:(b.alliances||[]).map(a=>a.wins??null),winner:(b.alliances||[]).findIndex(a=>a.won_round)}));
 const e={name:d.event_name||'Tournament',game:iq?'VIQC_2026_LevelUp':'VRC_2026_Override',teams,matches,skills,alliances,bracket,awards:[],announcements:'',config:{sponsors,displays:[display],show_score_preview:false}};
 const scores=d.scores?.[active?.official_key];
 const saved=matches.find(m=>m.official_key===matchKey(d.saved_match?.matchTuple));
 const recent=matches.filter(m=>m.round===2&&m.state==='Submitted').slice(-2).reverse().map(m=>({match:m,scores:d.scores?.[m.official_key]})).filter(x=>x.scores?.alliances).map(x=>({match:x.match,score:x.scores}));
 return {event:e,active:active?.id??null,rankings:ranks,recent_quals:recent,scores:scores||{alliances:[]},field_control:{audience:mode,show_score_preview:false,saved,saved_score:d.scores?.[saved?.official_key]},timer:officialTimer(raw,sel),server_time_ms:(raw.server_now||0)*1000,scheduled_start_ms:active?.planned_epoch?active.planned_epoch*1000:null};
}
export function officialChoices(connection){return `<h2>${h(connection.event_name||'Official TM')}</h2><p class="help">Server ${h(connection.version||'')} · Choose a display</p><div class="display-picker-grid">${connection.choices.map(d=>`<button data-action="official-select:${h(d.key)}"><strong>${h(d.name||d.kind)}</strong><span>${h(d.kind)} display</span></button>`).join('')}</div><p id="remote-error" class="error-text" role="alert" hidden></p><label class="check"><input id="official-fullscreen" type="checkbox" checked>Fullscreen</label><div class="actions"><button data-action="official-disconnect">Disconnect</button><button data-action="close-modal">Close</button></div>`;}
export async function startOfficialDisplay(api,id){
 let banner=document.createElement('div');banner.className='official-connection-status';banner.setAttribute('role','status');banner.hidden=true;document.body.append(banner);
 const fetchState=async()=>{try{const raw=await api('official_display_snapshot',{id});banner.hidden=raw.connected;banner.textContent=raw.connected?'':`Disconnected — ${raw.error||'Reconnecting…'}`;return officialSnapshot(raw);}catch(e){banner.hidden=false;banner.textContent=String(e);throw e;}};
 await startDisplay(1,fetchState);
}
