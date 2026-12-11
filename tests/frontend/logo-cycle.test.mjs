import {test} from 'node:test';import assert from 'node:assert/strict';
import {audienceContent} from '../../frontend/displays.js';
test('Logo screen cycles every configured nonempty sponsor every twelve seconds and loops',()=>{
 const s={event:{teams:[],config:{sponsors:[{name:'One',image:[137,1]},{name:'Empty',image:[]},{name:'Two & Co',image:[137,2]}]}}};
 const at=now=>audienceContent(s,'Logo',false,{now});
 assert.match(at(0),/alt="One"/);assert.match(at(11999),/alt="One"/);assert.match(at(12000),/alt="Two &amp; Co"/);assert.equal(at(24000),at(0));
 s.event.config.sponsors=[{name:'Only',image:[137,3]}];assert.equal(at(0),at(12000));
 s.event.config.sponsors=[];assert.match(at(0),/v5-display.png/);assert.match(audienceContent(s,'Logo',true,{now:0}),/iq-display.png/);
});
