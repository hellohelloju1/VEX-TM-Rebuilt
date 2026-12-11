import {test} from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';
import {displayText,rankingsContent,allianceSelectionContent} from '../../frontend/displays.js';
test('screen text edits preserve live values and escape markup',()=>{
 const win=new Window();globalThis.window=win;globalThis.document=win.document;
 document.body.dataset.displayKind='Pit';document.body.dataset.displayScreen='Rankings';
 win.__DISPLAY_TEXTS__={'Pit:Rankings':{seed:'Alliance {number}',scheduled:'Starts in {time}',rank:'<script>bad</script>',scheduleResults:'LATEST RESULTS'}};
 assert.equal(displayText('seed',null,{number:4}),'Alliance 4');assert.equal(displayText('scheduled',null,{time:'02:15'}),'Starts in 02:15');
 const event={game:'VRC_2026_Override',teams:[],matches:[],skills:[],config:{sponsors:[]}};
 const html=rankingsContent({event,rankings:[]});assert.match(html,/LATEST RESULTS/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));
 const alliance=allianceSelectionContent({...event,alliances:[[1,2]]});assert.match(alliance,/Alliance 1/);
 document.body.dataset.displayKind='Field';document.body.dataset.displayScreen='Timer';assert.equal(displayText('seed',null,{number:4}),'Seed 4');
 delete globalThis.window;delete globalThis.document;
});
