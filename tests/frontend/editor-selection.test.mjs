import {test} from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';
import {selectedRegion} from '../../tools/display-editor/selection.js';
test('clicking static text selects its label rather than the containing header or panel',()=>{
 const w=new Window(),d=w.document;d.body.innerHTML='<header class="display-head"><h1><span data-display-text="rankings">RANKINGS</span></h1></header><section class="pit-left"><span data-display-text="rank">RANK</span></section><section class="pit-left"><span data-display-text="rank">RANK</span></section>';
 const regions={header:'.display-head',title:'.display-head h1',rankings:'.pit-left','text:rankings':'[data-display-text="rankings"]','text:rank':'[data-display-text="rank"]'};
 assert.equal(selectedRegion(d.querySelector('h1 span'),regions),'text:rankings');assert.equal(selectedRegion(d.querySelector('h1'),regions),'text:rankings');assert.equal(selectedRegion(d.querySelectorAll('section span')[1],regions),'text:rank');
});
