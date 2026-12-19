export class AudioSystem{
 constructor(){this.context=null;this.master=null;this.musicGain=null;this.oscillators=[]}
 unlock(){
  if(!this.context){
   const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
   this.context=new C();this.master=this.context.createGain();this.master.gain.value=.3;this.master.connect(this.context.destination);
   this.musicGain=this.context.createGain();this.musicGain.gain.value=0;this.musicGain.connect(this.master);
   const filter=this.context.createBiquadFilter();filter.type="lowpass";filter.frequency.value=470;filter.connect(this.musicGain);
   [110,164.81,220].forEach((freq,i)=>{const o=this.context.createOscillator(),g=this.context.createGain();o.type=i===1?"triangle":"sine";o.frequency.value=freq;g.gain.value=i===0?.1:.03;o.connect(g);g.connect(filter);o.start();this.oscillators.push(o)});
   const lfo=this.context.createOscillator(),lg=this.context.createGain();lfo.frequency.value=.08;lg.gain.value=125;lfo.connect(lg);lg.connect(filter.frequency);lfo.start();
  }
  if(this.context.state==="suspended")this.context.resume();
 }
 startMusic(){
  if(!this.context)this.unlock();if(!this.context||!this.musicGain)return;
  let on=true;try{on=JSON.parse(localStorage.getItem("oddora-settings")||"{}").music!==false}catch{}
  if(!on)return;this.musicGain.gain.cancelScheduledValues(this.context.currentTime);this.musicGain.gain.setTargetAtTime(.48,this.context.currentTime,.8);
 }
 pauseMusic(){if(this.context&&this.musicGain)this.musicGain.gain.setTargetAtTime(0,this.context.currentTime,.4)}
 play(name){
  if(!this.context||!this.context.destination)return;
  let on=true;try{on=JSON.parse(localStorage.getItem("oddora-settings")||"{}").sfx!==false}catch{}if(!on)return;
  const c=this.context,t=c.currentTime,o=c.createOscillator(),g=c.createGain();
  const p={
   jump:[390,620,.12,"triangle"],double:[540,860,.16,"sine"],dash:[170,90,.14,"sawtooth"],
   attack:[310,180,.09,"triangle"],hurt:[190,65,.22,"sawtooth"],pickup:[520,920,.22,"sine"],
   power:[280,780,.38,"sine"],spring:[230,630,.18,"triangle"],checkpoint:[330,660,.35,"sine"],
   enemyDown:[190,120,.16,"triangle"],bossTell:[95,145,.5,"sine"],bossSlam:[80,48,.28,"sawtooth"],
   bossHit:[260,110,.1,"triangle"],bossDown:[140,760,.65,"sine"],respawn:[180,390,.3,"sine"],
   upgrade:[480,990,.22,"triangle"],complete:[390,880,.9,"sine"]
  }[name]||[300,500,.12,"sine"];
  o.type=p[3];o.frequency.setValueAtTime(p[0],t);o.frequency.exponentialRampToValueAtTime(Math.max(35,p[1]),t+p[2]);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.16,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+p[2]);
  o.connect(g);g.connect(this.master);o.start(t);o.stop(t+p[2]+.02);
 }
}