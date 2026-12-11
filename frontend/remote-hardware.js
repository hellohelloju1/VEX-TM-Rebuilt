export function localInvoke(){return window.__TM_CLIENT_INVOKE__||window.__TAURI_INTERNALS__?.invoke;}
export async function clientHardware(command,payload={}){const invoke=localInvoke();if(!invoke)throw Error('Local controllers require the desktop app on this computer.');return invoke('dispatch',{action:'client_hardware',payload:{...payload,command}});}
let lastRegistration='',registeredAt=0;
async function registerController(hardware){
 if(!hardware.client_id)return;const registration={client_id:hardware.client_id,field:hardware.assigned_field||'',connected:!!hardware.connected};
 const key=JSON.stringify(registration),now=performance.now();if(key===lastRegistration&&now-registeredAt<2000)return;
 const response=await fetch('/TM/api',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'register_client_controller',payload:registration})});
 if(!response.ok){let error;try{error=(await response.json()).error;}catch{}throw Error(error||'Could not register controller field assignment');}
 lastRegistration=key;registeredAt=now;
}
export async function syncClientHardware(s){if(!s?.event||!s.timer)return s;
 if(!localInvoke())return {...s,hardware:{connected:false,count:0,status:null,local_client:true,available:false,error:'Use the desktop app on this computer to connect a local controller.'}};
 const m=s.event.matches.find(m=>m.id===s.active),fields=s.event.config.field_sets.flatMap(f=>f.fields);
 let hardware;try{hardware=await clientHardware('sync',{active:s.active,phase:s.timer.phase,seconds:s.timer.precise_seconds??s.timer.seconds,sync_id:s.timer.sync_id,owner:s.field_control?.controller_owner,round:m?.round,number:m?.number,field_name:m?.field,field:Math.max(1,fields.indexOf(m?.field)+1)});window.__TM_CLIENT_ID__=hardware.client_id;await registerController(hardware);return {...s,hardware};}
 catch(e){return {...s,hardware:{...(hardware||{connected:false,count:0,status:null,local_client:true}),error:String(e)}};}
}
