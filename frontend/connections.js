import {escapeHtml as h} from './planner.js';
export function connectionDialog(type='rust'){
 const official=type==='official';
 const button=(label,action,cls='',disabled=false)=>`<button class="${cls}" data-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
 return `<h2>Connect to a remote tournament</h2><div class="row" role="group" aria-label="Server software">${button('Rust TM','remote-type:rust',official?'':'primary')}${button('Official VEX TM','remote-type:official',official?'primary':'')}</div>${official?`
 <p>Connect directly to an official VEX TM tournament server. Only pit and field displays are available.</p>
 <div class="field"><label for="official-address">Server address</label><input id="official-address" placeholder="192.168.1.20:3922" autocomplete="off" autofocus></div>
 <div class="field"><label for="official-password">Tournament password</label><input id="official-password" type="password" autocomplete="off"></div>
 <p id="remote-error" class="error-text" role="alert" hidden></p>
 <div class="actions">${button('Cancel','close-modal')}${button('Connect','official-connect','primary')}</div>`:`
 <div class="field"><label for="remote-address">Server address</label><input id="remote-address" placeholder="192.168.1.20:8790" autocomplete="url" autofocus></div>
 <p class="muted">Start the Rust TM event server on the host computer. Enter its tournament password in the connection window.</p>
 <p id="remote-error" class="error-text" role="alert" hidden></p>
 <div class="actions">${button('Cancel','close-modal')}${button('Displays','remote-open:displays')}${button('Match controller','remote-open:controller')}${button('Matches & scoring','remote-open:control','primary')}</div>`}`;
}
