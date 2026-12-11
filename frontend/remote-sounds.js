// Pure cue selection; playback is supplied by the client, never the event server.
export class RemoteSounds {
 constructor(){this.previous=null;this.warned=new Set();this.ended=false;}
 update(s){const p=this.previous,t=s.timer,active=s.active,cues=[],running=x=>['Autonomous','Driver'].includes(x);
  if(!p||p.active!==active||(t.phase==='Countdown'&&p.phase!=='Countdown')){this.warned.clear();this.ended=false;}
  if(p&&p.active===active){
   if(t.phase!==p.phase){
    if(running(t.phase)&&['Countdown','Paused','AutoPause','Autonomous'].includes(p.phase)){cues.push('Start.wav');this.ended=false;}
    if(t.phase==='Paused'&&running(p.phase))cues.push('Pause.wav');
    if(['Idle','Aborted'].includes(t.phase)&&['Countdown','Autonomous','Driver','Paused','AutoPause'].includes(p.phase))cues.push('Abort.wav');
    if(['Finished','AutoPause'].includes(t.phase)&&running(p.phase)&&!this.ended){cues.push('Stop.wav');this.ended=true;}
   }
   if(t.phase==='Driver'&&p.phase==='Driver'&&t.seconds>0){
    const times=s.event.game?.startsWith('VIQC')?[35,25]:[10];
    for(const time of times)if(p.seconds>time&&t.seconds<=time&&!this.warned.has(time)){this.warned.add(time);cues.push('Warning.wav');}
   }
   if(running(t.phase)&&t.seconds===0&&!this.ended){cues.push('Stop.wav');this.ended=true;}
  }
  this.previous={active,phase:t.phase,seconds:t.seconds};return s.field_control?.sounds===false?[]:cues;
 }
}
