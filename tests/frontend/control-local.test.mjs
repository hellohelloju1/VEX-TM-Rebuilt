import {test} from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';import {startControl} from '../../frontend/control.js';
test('local timer ticks preserve the controller buttons instead of replacing the page',async()=>{
 const w=new Window();w.document.body.innerHTML='<div id="app"></div>';globalThis.window=w;globalThis.document=w.document;
 const oldInterval=globalThis.setInterval,oldClear=globalThis.clearInterval,jobs=[];globalThis.setInterval=(fn,ms)=>{jobs.push({fn,ms});return jobs.length;};globalThis.clearInterval=()=>{};
 const state={active:1,event:{game:'VRC_2026_Override',name:'Event',matches:[{id:1,number:1,round:2,alliances:[],state:'Unplayed'}],config:{field_sets:[{fields:['Field 1']}]}},timer:{phase:'Driver',seconds:100},hardware:{connected:false},field_control:{}};
 const stop=await startControl(async()=>state);const button=document.querySelector('[data-control="timer:pause"]');jobs.find(x=>x.ms===100).fn();assert.equal(document.querySelector('[data-control="timer:pause"]'),button);stop();globalThis.setInterval=oldInterval;globalThis.clearInterval=oldClear;delete globalThis.document;delete globalThis.window;await w.happyDOM.close();
});
