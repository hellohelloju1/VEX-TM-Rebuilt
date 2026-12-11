import {selectedRegion} from './selection.js';
const $=s=>document.querySelector(s),frame=$('iframe'),overlay=$('.overlay');
let config=await fetch('/config').then(r=>r.json()),layouts=config.layouts,history=[],dirty=false,zoom=1;
const compatible=config.editorVersion>=3;
config.texts=await fetch('/frontend/display-text-catalog.json').then(r=>r.json());Object.keys(config.texts).forEach(key=>config.regions['text:'+key]=`[data-display-text="${key}"]`);
const clone=x=>JSON.parse(JSON.stringify(x));
$('#screen').innerHTML=config.screens.map(s=>`<option>${s}</option>`).join('');$('#screen').value='Pit:Rankings';
$('#region').innerHTML=Object.keys(config.regions).map(s=>`<option value="${s}">${s.startsWith('text:')?'Text: '+config.texts[s.slice(5)]:s}</option>`).join('');
$('#text-label').innerHTML='<option value="">Choose a label…</option>'+Object.entries(config.texts).map(([key,text])=>`<option value="${key}">${text}</option>`).join('');
$('#text-label').onchange=()=>{if(!$('#text-label').value)return;$('#region').value='text:'+$('#text-label').value;controls();highlight();$('#text').focus();};
function layout(){const l=layouts[$('#screen').value]||={regions:{}};l.regions||={};return l;}
function values(){return layout().regions[$('#region').value]||{x:0,y:0,scale:1,hidden:false};}
function remember(){history.push(clone(layouts));if(history.length>100)history.shift();}
function changed(){dirty=true;$('#dirty').textContent='• Unsaved';apply();}
function controls(){const v=values();for(const k of ['x','y','scale']){$('#'+k).value=v[k]??(k==='scale'?1:0);$('#'+k+'v').textContent=$('#'+k).value+(k==='scale'?'×':'%');}$('#hidden').checked=!!v.hidden;$('#background').value=layout().background||'#111111';$('#color').value=layout().color||'#ffffff';$('#align').value=v.align||'';
 const key=$('#region').value.startsWith('text:')?$('#region').value.slice(5):null;$('#text-editor').hidden=false;$('#text-label').value=key||'';$('#text').disabled=!key;$('#reset-text').disabled=!key;if(!key){$('#text').value='';$('#tokens').textContent='Choose a label above, or click text in the preview.';}
 if(key){$('#text').value=layout().texts?.[key]??config.texts[key];$('#tokens').textContent=(config.texts[key].match(/\{\w+\}/g)||[]).length?'Keep placeholders: '+config.texts[key].match(/\{\w+\}/g).join(', '):'Static text only; event data stays live.';$('#fontSize').value=v.fontSize??'';$('#weight').value=v.weight||'';$('#text-color').value=v.color||'#ffffff';}}

function apply(){const doc=frame.contentDocument;if(!doc?.body)return;const [kind,mode]=$('#screen').value.split(':');frame.contentWindow.__DISPLAY_TEXTS__={[$('#screen').value]:layout().texts||{}};frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('resize'));let css='';const l=layout();if(l.background)css+=`.display-root{background:${l.background}!important}`;if(l.color)css+=`.display-root{color:${l.color}!important}`;for(const [r,v]of Object.entries(l.regions))css+=`${config.regions[r]}{${r.startsWith('text:')?'display:inline-block;':''}position:relative;left:${v.x||0}vw;top:${v.y||0}vh;scale:${v.scale||1};transform-origin:top left;${v.hidden?'visibility:hidden!important;':''}${v.align?(r.startsWith('text:')?'display:block;width:100%;':'')+'text-align:'+v.align+'!important;':''}${v.fontSize?'font-size:'+v.fontSize+'vw!important;':''}${v.weight?'font-weight:'+v.weight+'!important;':''}${v.color?'color:'+v.color+'!important;fill:'+v.color+'!important;':''}}`;let style=doc.querySelector('#editor-style');if(!style){style=doc.createElement('style');style.id='editor-style';doc.head.append(style);}style.textContent=css;highlight();}
function highlight(){const el=frame.contentDocument?.querySelector(config.regions[$('#region').value]);overlay.hidden=!el;if(!el)return;const r=el.getBoundingClientRect();Object.assign(overlay.style,{left:r.x*zoom+'px',top:r.y*zoom+'px',width:r.width*zoom+'px',height:r.height*zoom+'px'});}
function size(){const [w,h]=$('#size').value.split(' × ').map(Number);zoom=Math.min(1,($('.stage').clientWidth-44)/w);frame.style.width=w+'px';frame.style.height=h+'px';frame.style.transform=`scale(${zoom})`;$('.viewport').style.width=w*zoom+'px';$('.viewport').style.height=h*zoom+'px';highlight();}
async function screen(){await frame.contentWindow.setPreview($('#screen').value,$('#program').value);controls();size();apply();}
for(const id of ['screen','program','size'])$('#'+id).onchange=screen;
$('#region').onchange=()=>{controls();highlight();};
for(const k of ['x','y','scale','hidden','background','color']){const el=$('#'+k);el.addEventListener('pointerdown',remember);el.addEventListener('keydown',e=>{if(!e.repeat)remember();});el.oninput=()=>{if(k==='background'||k==='color')layout()[k]=el.value;else layout().regions[$('#region').value]={...values(),[k]:k==='hidden'?el.checked:Number(el.value)};controls();changed();};}
for(const direction of ['left','center','right','top','middle','bottom'])document.querySelector(`[data-align="${direction}"]`).onclick=()=>{
 const el=frame.contentDocument?.querySelector(config.regions[$('#region').value]);if(!el)return;remember();
 const r=el.getBoundingClientRect(),w=frame.contentWindow.innerWidth,h=frame.contentWindow.innerHeight,v={...values()};
 if(['left','center','right'].includes(direction)){const target=direction==='left'?0:direction==='right'?w-r.width:(w-r.width)/2;v.x=Math.max(-100,Math.min(100,(v.x||0)+(target-r.left)/w*100));}
 else{const target=direction==='top'?0:direction==='bottom'?h-r.height:(h-r.height)/2;v.y=Math.max(-100,Math.min(100,(v.y||0)+(target-r.top)/h*100));}
 layout().regions[$('#region').value]=v;controls();changed();
};
for(const id of ['align','fontSize','weight','text-color']){$('#'+id).addEventListener('focus',remember);$('#'+id).oninput=()=>{const v={...values()},key=id==='text-color'?'color':id,value=$('#'+id).value;if(value==='')delete v[key];else v[key]=id==='fontSize'?Number(value):value;layout().regions[$('#region').value]=v;changed();};}
$('#text').addEventListener('focus',remember);$('#text').oninput=()=>{const key=$('#region').value.slice(5);layout().texts||={};layout().texts[key]=$('#text').value;changed();};
$('#reset-text').onclick=()=>{remember();delete layout().texts?.[$('#region').value.slice(5)];controls();changed();};
$('#undo').onclick=()=>{if(history.length){layouts=history.pop();controls();changed();}};
$('#reset').onclick=()=>{remember();delete layouts[$('#screen').value];controls();changed();};
$('#save').onclick=async()=>{if(!compatible){$('#status').textContent='Close the editor Terminal and reopen Edit Display Screens.command to enable saving text.';return;}try{const r=await fetch('/save',{method:'POST',headers:{'Content-Type':'application/json','X-Editor-Token':config.token},body:JSON.stringify(layouts)});const text=await r.text();if(!r.ok)throw Error(text);dirty=false;$('#dirty').textContent='';$('#status').textContent=text;}catch(e){$('#status').textContent='Save failed: '+e.message;}};
function bind(){const doc=frame.contentDocument;let drag;
 doc.addEventListener('pointerdown',e=>{const r=selectedRegion(e.target,config.regions);if(!r)return;$('#region').value=r;controls();if(r.startsWith('text:'))$('#text-editor').scrollIntoView({block:'nearest'});remember();drag={x:e.clientX,y:e.clientY,v:{...values()}};e.target.setPointerCapture?.(e.pointerId);e.preventDefault();highlight();});
 doc.addEventListener('pointermove',e=>{if(!drag)return;layout().regions[$('#region').value]={...drag.v,x:Math.max(-100,Math.min(100,(drag.v.x||0)+(e.clientX-drag.x)/frame.contentWindow.innerWidth*100)),y:Math.max(-100,Math.min(100,(drag.v.y||0)+(e.clientY-drag.y)/frame.contentWindow.innerHeight*100))};controls();changed();});doc.addEventListener('pointerup',()=>drag=null);
}
let initialized=false;async function ready(){if(initialized||!frame.contentWindow.setPreview)return;initialized=true;await screen();bind();$('#status').textContent=compatible?'Ready':'Restart the editor launcher to enable saving text';}
frame.addEventListener('load',ready);const readyTimer=setInterval(()=>{if(initialized)clearInterval(readyTimer);else ready();},100);ready();
window.addEventListener('resize',size);window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
