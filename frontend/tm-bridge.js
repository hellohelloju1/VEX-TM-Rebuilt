window.__TM_REMOTE__=true;
window.__TM_CLIENT_INVOKE__=window.__TAURI_INTERNALS__?.invoke||window.__TAURI__?.core?.invoke;
let localHardwareModule;
const localHardware=()=>localHardwareModule??=import('./remote-hardware.js');
if(typeof sessionStorage!=='undefined'&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('client')==='1')sessionStorage.setItem('tm-desktop-client','1');
if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>{if(new URLSearchParams(location.search).has('control')&&window.matchMedia?.('(max-width: 760px)').matches)return;const link=document.createElement('button');link.textContent='Sign out';link.className='tm-signout';link.onclick=async()=>{await fetch('/TM/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'same-origin'});location.reload();};document.body.append(link);});
window.__TAURI__={core:{invoke:async(_,{action,payload})=>{
 if(action==='remote_hardware')return (await localHardware()).clientHardware(payload.command,payload).then(()=>window.__TAURI__.core.invoke('dispatch',{action:'snapshot'}));
 if(action==='hardware_diagnostics'){const h=await (await localHardware()).clientHardware('diagnostics');return window.__TAURI__.core.invoke('dispatch',{action:'snapshot'}).then(s=>({...s,hardware:{...s.hardware,usb:h}}));}
 if(action==='field_setting'&&Object.hasOwn(payload||{},'sounds')){(await localHardware()).setLocalSounds(payload.sounds);const rest={...payload};delete rest.sounds;if(Object.keys(rest).length)await window.__TAURI__.core.invoke('dispatch',{action,payload:rest});return window.__TAURI__.core.invoke('dispatch',{action:'snapshot'});}
 if(action==='timer')payload={...payload,local_sounds:true,local_controller:!!window.__TM_CLIENT_INVOKE__,controller_owner:window.__TM_CLIENT_ID__};
 if(action==='display'){location.href='/?display='+encodeURIComponent(payload.id);return;}
 if(action==='field_control'){if(typeof sessionStorage!=='undefined'&&sessionStorage.getItem('tm-desktop-client')==='1'){location.href='/TM/?control=1&client=1';return;}location.href='/TM/?control=1';return;}
 const response=await fetch('/TM/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,payload:payload||{}}),credentials:'same-origin'});
 if(!response.ok){if(response.status===401){if(typeof location!=='undefined')location.reload();throw Error('Tournament password required. Reload this page to sign in.');}let message;try{message=(await response.json()).error;}catch{}throw Error(message||'Server request failed');}const value=await response.json();if(action==='bootstrap'&&value.state)value.state=await (await localHardware()).syncClientHardware(value.state);else if(value?.event&&value.timer)return (await localHardware()).syncClientHardware(value);return value;
}}};
