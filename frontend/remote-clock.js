// Network snapshots carry transitions; a monotonic local clock renders between corrections.
export class RemoteClock {
 constructor(now=()=>performance.now()){this.now=now;this.anchor=null;}
 receive(s,force=false){const t=s.timer,n=this.now(),key=`${s.active}:${t.phase}:${t.sync_id??''}`,interval=t.phase==='Autonomous'?5000:20000;
  if(!['Countdown','Autonomous','Driver'].includes(t.phase)||force||!this.anchor||key!==this.anchor.key||n-this.anchor.at>=interval){this.anchor={key,at:n,phase:t.phase,seconds:t.precise_seconds??t.seconds};}
  return this.read(s);
 }
 read(s){if(!this.anchor)return s;const a=this.anchor,running=['Countdown','Autonomous','Driver'].includes(a.phase),seconds=Math.max(0,a.seconds-(running?(this.now()-a.at)/1000:0));return {...s,timer:{...s.timer,phase:a.phase,seconds:Math.ceil(seconds)}};}
}
