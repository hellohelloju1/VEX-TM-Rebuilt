export function driverSwitchState(s,match=s.event?.matches?.find(m=>m.id===s.active)){
 if(!s.event?.game?.startsWith('VIQC')||!match||match.state==='Submitted'||match.programming)return null;
 const phase=s.timer?.phase,t=Number(s.timer?.seconds);if(!Number.isFinite(t)||!['Driver','Paused'].includes(phase))return null;
 const seconds=Math.ceil(t);
 return seconds>=25&&seconds<=35?{title:'Switch Drivers'}:null;
}
export function driverSwitchView(s,match){
 if(!driverSwitchState(s,match))return '';
 return '<section class="iq-driver-switch" aria-label="IQ driver switch"><strong>Switch Drivers</strong></section>';
}
