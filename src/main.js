import { AudioSystem } from "./audio.js";
import { SaveSystem } from "./save.js";

const canvas=document.querySelector("#game"),ctx=canvas.getContext("2d",{alpha:false});
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const screens=["menu-screen","pause-screen","settings-screen","collection-screen","controls-screen","complete-screen"].map(id=>$("#"+id));
const ui={hud:$("#game-hud"),touch:$("#touch-controls"),boss:$("#boss-hud"),bossFill:$("#boss-health-fill"),hearts:$("#health-icons"),health:$("#health-label"),objective:$("#objective"),shards:$("#shard-count"),ability:$("#ability-chip"),progress:$("#level-progress-fill"),toast:$("#toast")};
const audio=new AudioSystem(),save=new SaveSystem(),STEP=1/60;
let vw=960,vh=540,scale=1,dpr=1,camera=0,last=0,accumulator=0,elapsed=0,toastTimer=0,shake=0;
let state="menu",images={},assetsReady=false,settingsReturn="menu",isTouch=("ontouchstart"in window)||navigator.maxTouchPoints>0;
let particles=[],projectiles=[],runShards=0,runStart=0,finished=false;
const input={left:false,right:false,stick:0,stickId:null};
const world={
 width:4380,
 platforms:[
  {x:0,y:455,w:590,h:180},{x:690,y:415,w:285,h:180},{x:1070,y:455,w:345,h:180},
  {x:1515,y:400,w:320,h:180},{x:1935,y:445,w:320,h:180},{x:2355,y:390,w:350,h:180},
  {x:2805,y:445,w:345,h:180},{x:3250,y:410,w:360,h:180},{x:3710,y:455,w:670,h:180}
 ],
 hazards:[{x:1328,y:455,w:55},{x:2145,y:445,w:52},{x:3000,y:445,w:62}],
 springs:[{x:820,y:415},{x:2480,y:390}],
 checkpoints:[{x:1540,y:400},{x:3280,y:410}],
 seed:{x:1195,y:375},portal:{x:4245,y:365},
 shards:[{x:420,y:390},{x:850,y:350},{x:1165,y:330},{x:1645,y:330},{x:2055,y:380},{x:2470,y:310},{x:2925,y:390},{x:3395,y:350},{x:3860,y:395},{x:4050,y:380}],
 enemies:[
  {type:"watcher",x:850,y:368,min:735,max:930,hp:3,alive:true,dir:1,phase:0},
  {type:"thornlet",x:1650,y:368,min:1650,max:1650,hp:1,alive:true,dir:1,phase:0},
  {type:"mimic",x:2890,y:382,min:2815,max:3110,hp:4,alive:true,dir:-1,phase:0}
 ]
};
const player={x:100,y:389,w:42,h:66,vx:0,vy:0,face:1,ground:false,hp:5,maxHp:5,inv:0,attackCd:0,attackAnim:0,dashCd:0,dashTime:0,doubleJump:false,airJumps:0,checkpoint:100,step:0};
const boss={x:3895,y:300,hp:14,maxHp:14,alive:true,state:"sleep",timer:0,targetX:3895,hitFlash:0,phase:0};
const dust=Array.from({length:120},(_,i)=>({x:(i*197)%4500,y:40+(i*113)%340,r:1+(i%3),p:i*1.4,s:.15+(i%5)*.035}));

function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function random(a,b){return a+Math.random()*(b-a)}
function loadImage(name,path){return new Promise(resolve=>{const im=new Image();im.onload=()=>resolve([name,im]);im.onerror=()=>resolve([name,null]);im.src=path})}
Promise.all([
 loadImage("painting","./assets/cracked-garden.webp"),loadImage("backdrop","./assets/backdrop.svg"),loadImage("mimo","./assets/mimo.svg"),
 loadImage("watcher","./assets/watcher.svg"),loadImage("keeper","./assets/keeper.svg"),
 loadImage("thorn","./assets/thornlet.svg"),loadImage("seed","./assets/seed.svg")
]).then(entries=>{images=Object.fromEntries(entries);assetsReady=true;render()});

function resize(){
 const w=innerWidth,h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);scale=Math.min(w/960,h/540);
 vw=w/scale;vh=h/scale;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 ctx.setTransform(dpr*scale,0,0,dpr*scale,0,0);camera=clamp(camera,0,Math.max(0,world.width-vw));
}
addEventListener("resize",resize);new ResizeObserver(resize).observe(canvas);resize();
function showScreen(id){screens.forEach(s=>s.classList.toggle("active",s.id===id))}
function toast(message){
 ui.toast.textContent=message;ui.toast.classList.add("show");toastTimer=2.15;
}
function updateHud(){
 ui.hearts.innerHTML="";
 for(let i=0;i<player.maxHp;i++){const span=document.createElement("span");span.className="heart-icon"+(i>=player.hp?" empty":"");span.textContent="♥";ui.hearts.append(span)}
 ui.health.textContent="MIMO · "+player.hp+"/"+player.maxHp;ui.shards.textContent=save.data.shards;
 ui.ability.classList.toggle("unlocked",player.doubleJump);ui.ability.querySelector("small").textContent=player.doubleJump?"FOUND":"LOCKED";
 ui.progress.style.width=(100*clamp(player.x/world.width,0,1))+"%";
 ui.boss.classList.toggle("hidden",!boss.alive||boss.state==="sleep");ui.bossFill.style.width=(100*boss.hp/boss.maxHp)+"%";
}
function groundAt(x){const p=world.platforms.find(p=>x>=p.x&&x<=p.x+p.w);return p?p.y-player.h:370}
function resetRun(fromSave=false){
 player.maxHp=5+(save.data.upgrades.heart?1:0);player.hp=player.maxHp;
 player.x=fromSave?Math.max(100,save.data.checkpoint):100;player.y=groundAt(player.x);
 player.vx=0;player.vy=0;player.face=1;player.checkpoint=player.x;player.inv=0;
 player.attackCd=0;player.attackAnim=0;player.dashCd=0;player.dashTime=0;
 player.doubleJump=!!save.data.bounce;player.airJumps=0;player.ground=false;player.step=0;
 world.shards.forEach((s,i)=>s.taken=!!save.data.collected.includes(i));
 world.enemies.forEach(e=>{e.alive=true;e.hp=e.type==="mimic"?4:e.type==="watcher"?3:1;e.x=e.type==="watcher"?850:e.type==="thornlet"?1650:2890;e.phase=0});
 boss.hp=boss.maxHp;boss.alive=!save.data.bossDefeated;boss.state="sleep";boss.timer=0;boss.phase=0;
 projectiles=[];particles=[];runShards=0;runStart=performance.now();elapsed=0;finished=false;camera=0;updateHud();
}
function startGame(continueRun=false){
 audio.unlock();audio.startMusic();
 if(!continueRun)save.newRun();
 resetRun(continueRun);showScreen(null);state="playing";
 ui.hud.classList.remove("hidden");ui.touch.classList.toggle("hidden",!isTouch);
 ui.objective.textContent=player.doubleJump?"Find the Garden Keeper":"Follow the strange seed";
 last=performance.now();accumulator=0;requestAnimationFrame(frame);
 if(!continueRun)toast("THE CRACKED GARDEN · FIND YOUR THREAD");
 try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen({navigationUI:"hide"}).catch(()=>{})}catch{}
 try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock("landscape").catch(()=>{})}catch{}
}
function pauseGame(){
 if(state!=="playing")return;state="paused";showScreen("pause-screen");
 ui.hud.classList.add("hidden");ui.touch.classList.add("hidden");audio.pauseMusic();
}
function resumeGame(){
 if(state!=="paused"&&state!=="settings")return;
 showScreen(null);state="playing";ui.hud.classList.remove("hidden");ui.touch.classList.toggle("hidden",!isTouch);
 audio.startMusic();last=performance.now();accumulator=0;requestAnimationFrame(frame);
}
function saveProgress(){save.data.checkpoint=Math.max(save.data.checkpoint,player.checkpoint);save.write();updateHud()}
function respawn(){
 player.hp=player.maxHp;player.x=player.checkpoint;player.y=groundAt(player.checkpoint);player.vx=0;player.vy=0;player.inv=1.5;player.ground=false;
 toast("BACK AT THE MARKER");audio.play("respawn");updateHud();
}
function emit(x,y,color,count=9,power=170){
 const max=save.settings.reducedParticles?55:150;
 for(let i=0;i<count&&particles.length<max;i++){const a=Math.random()*Math.PI*2,s=random(power*.2,power);particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-random(15,55),life:random(.3,.8),max:.8,size:random(2,5),color})}
}
function hurt(){
 if(player.inv>0||player.dashTime>0)return;
 player.hp--;player.inv=1.15;shake=save.settings.shake?8:0;emit(player.x+player.w/2,player.y+player.h/2,"#ff9a83",12,180);audio.play("hurt");
 if(player.hp<=0)respawn();updateHud();
}
function jump(){
 if(state!=="playing")return;
 if(player.ground){player.vy=-650;player.ground=false;player.airJumps=0;emit(player.x+20,player.y+player.h,"#e7c58b",5,65);audio.play("jump")}
 else if(player.doubleJump&&player.airJumps<1){player.vy=-590;player.airJumps++;emit(player.x+20,player.y+player.h/2,"#c9ec83",13,160);audio.play("double")}
}
function dash(){
 if(state!=="playing"||player.dashCd>0)return;
 player.dashTime=.17;player.dashCd=1.05;player.vx=player.face*780;player.inv=Math.max(player.inv,.2);
 emit(player.x+player.w/2,player.y+player.h/2,"#b6d8a1",8,80);audio.play("dash");
}
function attack(){
 if(state!=="playing"||player.attackCd>0)return;
 player.attackCd=.36;player.attackAnim=.2;audio.play("attack");
 const range=save.data.upgrades.blade?112:86;
 const hitX=player.x+player.w/2+player.face*range*.6,hitY=player.y+player.h*.52;
 emit(player.x+player.w/2+player.face*42,hitY,"#fff0b6",5,85);
 for(const e of world.enemies){
  if(!e.alive)continue;const ex=e.x+(e.type==="thornlet"?14:22),ey=e.y+26;
  if(Math.abs(hitX-ex)<range*.66&&Math.abs(hitY-ey)<78){
   e.hp--;emit(ex,ey,e.type==="mimic"?"#e6a2bd":"#b7a3db",10,130);
   if(e.hp<=0){e.alive=false;save.data.defeated++;toast("ODDITY SCATTERED");audio.play("enemyDown")}
  }
 }
 if(boss.alive&&boss.state==="recover"&&Math.abs(hitX-boss.x)<range+52&&Math.abs(hitY-(boss.y+58))<130){
  boss.hp--;boss.hitFlash=.18;emit(boss.x,boss.y+55,"#ffc78c",12,150);audio.play("bossHit");
  if(boss.hp<=0){boss.alive=false;boss.state="down";save.data.bossDefeated=true;save.write();toast("THE GARDEN HAS LET GO");audio.play("bossDown")}
 }
 updateHud();
}
function setupTouch(){
 const pad=$("#move-pad"),knob=$("#move-knob");
 pad.addEventListener("pointerdown",e=>{if(state!=="playing")return;input.stickId=e.pointerId;pad.setPointerCapture(e.pointerId);moveStick(e)});
 pad.addEventListener("pointermove",e=>{if(input.stickId===e.pointerId)moveStick(e)});
 const release=e=>{if(input.stickId===e.pointerId){input.stickId=null;input.stick=0;knob.style.transform="translate(0,0)"}};
 pad.addEventListener("pointerup",release);pad.addEventListener("pointercancel",release);
 function moveStick(e){const r=pad.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2);input.stick=clamp(dx/(r.width*.31),-1,1);knob.style.transform="translate("+clamp(dx,-27,27)+"px,0)"}
 $$("[data-control]").forEach(button=>button.addEventListener("pointerdown",e=>{e.preventDefault();if(button.dataset.control==="jump")jump();if(button.dataset.control==="attack")attack();if(button.dataset.control==="dash")dash()}));
}
setupTouch();
let canvasGesture=null;
canvas.addEventListener("pointerdown",e=>{if(state==="playing")canvasGesture={id:e.pointerId,x:e.clientX,y:e.clientY}});
canvas.addEventListener("pointerup",e=>{if(!canvasGesture||canvasGesture.id!==e.pointerId)return;const dx=e.clientX-canvasGesture.x,dy=e.clientY-canvasGesture.y;if(dy<-35)jump();else if(Math.abs(dx)>75)dash();canvasGesture=null});
canvas.addEventListener("pointercancel",()=>canvasGesture=null);

addEventListener("keydown",e=>{
 const k=e.key.toLowerCase();if(["arrowleft","arrowright","arrowup"," ","a","d","w"].includes(k))e.preventDefault();
 if(k==="escape"||k==="p"){if(state==="playing")pauseGame();else if(state==="paused")resumeGame();return}
 if(k==="a"||k==="arrowleft")input.left=true;if(k==="d"||k==="arrowright")input.right=true;
 if((k===" "||k==="w"||k==="arrowup")&&!e.repeat)jump();if((k==="j"||k==="z")&&!e.repeat)attack();if((k==="shift"||k==="k")&&!e.repeat)dash();
});
addEventListener("keyup",e=>{const k=e.key.toLowerCase();if(k==="a"||k==="arrowleft")input.left=false;if(k==="d"||k==="arrowright")input.right=false});
$$("[data-action]").forEach(button=>button.addEventListener("click",()=>handleAction(button.dataset.action)));
function handleAction(action){
 if(action==="new-game")startGame(false);
 if(action==="continue")startGame(true);
 if(action==="pause")pauseGame();
 if(action==="resume")resumeGame();
 if(action==="restart"){resetRun(true);resumeGame();toast("BACK TO THE LAST MARKER")}
 if(action==="home"){saveProgress();showScreen("menu-screen");state="menu";ui.hud.classList.add("hidden");ui.boss.classList.add("hidden");ui.touch.classList.add("hidden");audio.pauseMusic();refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="complete-home"){showScreen("menu-screen");state="menu";ui.hud.classList.add("hidden");ui.boss.classList.add("hidden");refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="settings"){settingsReturn=state;showScreen("settings-screen");state="settings";syncSettings()}
 if(action==="settings-back"){
  if(settingsReturn==="playing"){showScreen(null);state="playing";ui.hud.classList.remove("hidden");ui.touch.classList.toggle("hidden",!isTouch);audio.startMusic();last=performance.now();requestAnimationFrame(frame)}
  else if(settingsReturn==="paused"){state="paused";showScreen("pause-screen")}
  else{state="menu";showScreen("menu-screen");requestAnimationFrame(idleFrame)}
 }
 if(action==="collection"){refreshNest();showScreen("collection-screen");state="collection"}
 if(action==="nest-back"){showScreen("menu-screen");state="menu";refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="controls"){showScreen("controls-screen");state="controls"}
 if(action==="controls-back"){showScreen("menu-screen");state="menu";requestAnimationFrame(idleFrame)}
 if(action==="fullscreen")toggleFullscreen();
}
function toggleFullscreen(){
 if(!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen({navigationUI:"hide"}).catch(()=>{});
 else if(document.exitFullscreen)document.exitFullscreen().catch(()=>{});
}
function refreshMenu(){$("#continue-button").disabled=!save.data.played;$("#continue-button").style.opacity=save.data.played?"1":".38"}
function refreshNest(){
 $("#nest-shards").textContent=save.data.shards;$("#nest-best").textContent=save.data.bestShards;
 $("#nest-relics").textContent=(save.data.bounce?1:0)+(save.data.bossDefeated?1:0)+Math.min(1,save.data.defeated>=3?1:0)+"/3";
 $$("[data-upgrade]").forEach(b=>{const key=b.dataset.upgrade,owned=!!save.data.upgrades[key],cost={heart:5,blade:4,magnet:3}[key];b.textContent=owned?"OWNED":cost+" ◆";b.classList.toggle("owned",owned);b.disabled=owned||save.data.shards<cost});
}
$$("[data-upgrade]").forEach(b=>b.addEventListener("click",()=>{
 const key=b.dataset.upgrade,cost={heart:5,blade:4,magnet:3}[key];
 if(!save.data.upgrades[key]&&save.data.shards>=cost){save.data.shards-=cost;save.data.upgrades[key]=true;save.write();refreshNest();audio.play("upgrade")}
}));
function syncSettings(){
 $("#sfx-toggle").checked=save.settings.sfx;$("#music-toggle").checked=save.settings.music;
 $("#shake-toggle").checked=save.settings.shake;$("#particles-toggle").checked=save.settings.reducedParticles;
}
$("#sfx-toggle").addEventListener("change",e=>{save.settings.sfx=e.target.checked;save.writeSettings()});
$("#music-toggle").addEventListener("change",e=>{save.settings.music=e.target.checked;save.writeSettings();if(e.target.checked)audio.startMusic();else audio.pauseMusic()});
$("#shake-toggle").addEventListener("change",e=>{save.settings.shake=e.target.checked;save.writeSettings()});
$("#particles-toggle").addEventListener("change",e=>{save.settings.reducedParticles=e.target.checked;save.writeSettings()});
function formatTime(seconds){const s=Math.floor(seconds);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")}
function finishLevel(){
 if(finished)return;finished=true;save.data.played=true;save.data.completed=true;
 save.data.bestShards=Math.max(save.data.bestShards,save.data.shards);save.write();
 $("#complete-shards").textContent=runShards;$("#complete-time").textContent=formatTime(elapsed);
 ui.boss.classList.add("hidden");ui.hud.classList.add("hidden");ui.touch.classList.add("hidden");
 showScreen("complete-screen");state="complete";audio.play("complete");audio.pauseMusic();
}

function update(dt){
 if(state!=="playing")return;elapsed=(performance.now()-runStart)/1000;
 player.inv=Math.max(0,player.inv-dt);player.attackCd=Math.max(0,player.attackCd-dt);
 player.attackAnim=Math.max(0,player.attackAnim-dt);player.dashCd=Math.max(0,player.dashCd-dt);player.dashTime=Math.max(0,player.dashTime-dt);
 const move=(input.right?1:0)-(input.left?1:0)||input.stick;
 if(player.dashTime>0)player.vx=player.face*780;
 else{if(move){player.vx+=move*1900*dt;player.face=move>0?1:-1}else player.vx*=Math.pow(.00015,dt);player.vx=clamp(player.vx,-340,340)}
 const oldBottom=player.y+player.h;player.x=clamp(player.x+player.vx*dt,0,world.width-player.w);
 player.vy=Math.min(1100,player.vy+1680*dt);player.y+=player.vy*dt;player.ground=false;
 for(const p of world.platforms)if(player.vy>=0&&player.x+player.w-7>p.x&&player.x+7<p.x+p.w&&oldBottom<=p.y+9&&player.y+player.h>=p.y){player.y=p.y-player.h;player.vy=0;player.ground=true;player.airJumps=0}
 if(player.ground)player.step+=Math.abs(player.vx)*dt*.045;
 if(player.y>780){player.hp=Math.max(0,player.hp-1);if(player.hp===0)respawn();else{player.x=player.checkpoint;player.y=groundAt(player.checkpoint);player.vx=0;player.vy=0;player.inv=1.1;toast("BACK AT THE MARKER");audio.play("respawn")}updateHud()}
 for(const h of world.hazards)if(player.x+player.w>h.x&&player.x<h.x+h.w&&player.y+player.h>h.y-23&&player.y+player.h<h.y+36)hurt();
 for(const s of world.springs)if(player.ground&&player.x+player.w>s.x-25&&player.x<s.x+25&&Math.abs(player.y+player.h-s.y)<5&&player.doubleJump){player.vy=-840;player.ground=false;emit(s.x,s.y,"#c9ec83",16,190);audio.play("spring")}
 if(!player.doubleJump&&Math.hypot(player.x+player.w/2-world.seed.x,player.y+player.h/2-world.seed.y)<58){
  player.doubleJump=true;save.data.bounce=true;save.write();ui.objective.textContent="The Garden Keeper is waiting";toast("BOUNCE FOUND · MIMO CAN JUMP AGAIN");emit(world.seed.x,world.seed.y,"#c9ec83",28,230);audio.play("power")
 }
 world.shards.forEach((s,i)=>{
  if(s.taken)return;const radius=save.data.upgrades.magnet?105:45;
  if(Math.hypot(player.x+player.w/2-s.x,player.y+player.h/2-s.y)<radius){
   s.taken=true;runShards++;save.data.shards++;save.data.collected.push(i);emit(s.x,s.y,"#d8e78d",17,155);audio.play("pickup");updateHud();save.write()
  }
 });
 for(const cp of world.checkpoints)if(player.x>cp.x&&!save.data.checkpoints.includes(cp.x)){
  save.data.checkpoints.push(cp.x);player.checkpoint=cp.x;save.data.checkpoint=cp.x;saveProgress();
  toast("THREAD ANCHORED · CHECKPOINT FOUND");emit(cp.x,cp.y-65,"#e8bf81",15,130);audio.play("checkpoint")
 }
 for(const e of world.enemies){
  if(!e.alive)continue;e.phase+=dt*4;
  if(e.type==="watcher"){e.x+=e.dir*90*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}
  else if(e.type==="mimic"){if(Math.abs(player.x-e.x)<240){e.x+=Math.sign(player.x-e.x)*110*dt;e.dir=Math.sign(player.x-e.x)||e.dir}else{e.x+=e.dir*35*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}}
  if(Math.abs(player.x-e.x)<38&&Math.abs(player.y-e.y)<58)hurt();
 }
 updateBoss(dt);
 for(let i=projectiles.length-1;i>=0;i--){const q=projectiles[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;if(Math.hypot(q.x-(player.x+player.w/2),q.y-(player.y+player.h/2))<24){hurt();projectiles.splice(i,1);continue}if(q.life<=0)projectiles.splice(i,1)}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=330*dt;p.vx*=Math.pow(.2,dt);if(p.life<=0)particles.splice(i,1)}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove("show")}
 shake=Math.max(0,shake-dt*25);camera+=(clamp(player.x-vw*.38,0,world.width-vw)-camera)*Math.min(1,dt*7);
 ui.progress.style.width=(100*player.x/world.width)+"%";
 if(player.x>world.portal.x-25&&!boss.alive)finishLevel();
}
function updateBoss(dt){
 if(!boss.alive){ui.boss.classList.add("hidden");return}
 const near=Math.abs(player.x+player.w/2-boss.x)<480;if(!near&&boss.state==="sleep")return;
 if(boss.state==="sleep"){boss.state="idle";boss.timer=1.1;toast("A GARDEN KEEPER · KEEP MOVING")}
 boss.timer-=dt;boss.hitFlash=Math.max(0,boss.hitFlash-dt);
 if(boss.state==="idle"&&boss.timer<=0){boss.state="tell";boss.timer=.8;boss.targetX=player.x+player.w/2;audio.play("bossTell")}
 else if(boss.state==="tell"&&boss.timer<=0){boss.state="slam";boss.timer=.36;shake=save.settings.shake?6:0}
 else if(boss.state==="slam"&&boss.timer<=0){if(Math.abs(player.x+player.w/2-boss.targetX)<112&&player.y+player.h>boss.y+50)hurt();emit(boss.targetX,438,"#f17f69",18,190);audio.play("bossSlam");boss.state="recover";boss.timer=boss.phase?.75:1.05}
 else if(boss.state==="recover"&&boss.timer<=0){boss.state="idle";boss.timer=boss.phase?.75:1.15}
 if(boss.hp<=7)boss.phase=1;ui.boss.classList.remove("hidden");ui.bossFill.style.width=(100*boss.hp/boss.maxHp)+"%";
}
function frame(now){
 if(state!=="playing")return;const dt=Math.min((now-last)/1000,.05);last=now;accumulator=Math.min(accumulator+dt,.12);
 while(accumulator>=STEP){update(STEP);accumulator-=STEP}
 render();if(state==="playing")requestAnimationFrame(frame);
}

function drawImage(name,x,y,w,h,flip=false){
 const im=images[name];if(!im)return;ctx.save();if(flip){ctx.translate(x+w,y);ctx.scale(-1,1);ctx.drawImage(im,0,0,w,h)}else ctx.drawImage(im,x,y,w,h);ctx.restore();
}
function render(){
 if(!assetsReady){ctx.fillStyle="#34334e";ctx.fillRect(0,0,vw,vh);return}
 ctx.save();if(shake>0&&save.settings.shake)ctx.translate(random(-shake,shake),random(-shake,shake));
 drawSky();
 ctx.save();ctx.translate(-camera*.16,0);drawRidge("#65516d",365,0);drawRidge("#756073",420,140);drawBackdropRuins();ctx.restore();
 ctx.save();ctx.translate(-camera*.38,0);drawFarPlants();ctx.restore();
 ctx.save();ctx.translate(-camera,0);drawFloatingDust();world.platforms.forEach(drawPlatform);drawHazards();world.springs.forEach(drawSpring);world.checkpoints.forEach(drawCheckpoint);
 drawImage("seed",world.seed.x-28,world.seed.y-30,56,60);
 world.shards.forEach(s=>{if(!s.taken)drawShard(s)});world.enemies.forEach(drawEnemy);drawBoss();drawPortal();drawPlayer();drawParticles();
 ctx.restore();drawWorldVignette();ctx.restore();
}
function drawSky(){
 const g=ctx.createLinearGradient(0,0,0,vh);g.addColorStop(0,"#3b3b61");g.addColorStop(.47,"#96667b");g.addColorStop(1,"#e9a17c");ctx.fillStyle=g;ctx.fillRect(0,0,vw,vh);
 ctx.save();ctx.translate(vw*.77,112);
 for(let i=0;i<4;i++){ctx.strokeStyle="rgba(255,229,177,"+(.1-i*.016)+")";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,42+i*18,0,Math.PI*2);ctx.stroke()}
 const sun=ctx.createRadialGradient(-9,-10,2,0,0,39);sun.addColorStop(0,"#fff3ca");sun.addColorStop(1,"#edb087");ctx.fillStyle=sun;ctx.beginPath();ctx.arc(0,0,34,0,Math.PI*2);ctx.fill();ctx.restore();
 if(images.painting){const tile=960,off=(camera*.12)%tile;for(let x=-off;x<vw+tile;x+=tile){const flip=Math.floor((x+off)/tile)%2!==0;ctx.save();if(flip){ctx.translate(x+tile,0);ctx.scale(-1,1);ctx.drawImage(images.painting,0,0,tile,vh)}else ctx.drawImage(images.painting,x,0,tile,vh);ctx.restore()}}else if(images.backdrop){const tile=1600,off=(camera*.12)%tile;for(let x=-off;x<vw+tile;x+=tile)ctx.drawImage(images.backdrop,x,0,tile,vh)}
}
function drawRidge(color,base,offset){
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-50,vh);
 for(let x=-50;x<vw+100;x+=110){const y=base+Math.sin((x+camera*.1+offset)*.006)*50+Math.sin(x*.013)*17;ctx.quadraticCurveTo(x-55,y-22,x,y)}
 ctx.lineTo(vw+100,vh);ctx.closePath();ctx.fill();
}
function drawBackdropRuins(){
 for(let i=0;i<8;i++){const x=i*250+75,y=278+(i%3)*35;ctx.fillStyle="#4b405b";ctx.strokeStyle="#39334d";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,y+100);ctx.lineTo(x,y+20);ctx.lineTo(x+23,y);ctx.lineTo(x+48,y+18);ctx.lineTo(x+48,y+100);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle="#e8b58b";ctx.fillRect(x+18,y+48,10,26);ctx.strokeStyle="#b98b83";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-15,y+100);ctx.lineTo(x+64,y+100);ctx.stroke()}
}
function drawFarPlants(){
 for(let i=0;i<18;i++){
  const x=i*210-40,y=455-(i%4)*25,wiggle=Math.sin(performance.now()*.0007+i)*3;ctx.save();ctx.translate(x,y);ctx.rotate(wiggle*.012);
  ctx.strokeStyle="#39404f";ctx.lineWidth=7;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(0,55);ctx.quadraticCurveTo(-10,-18,8,-95-(i%3)*13);ctx.stroke();
  drawLeaf(0,-43,.8,-.55,i%2?"#78936e":"#8fa16d");drawLeaf(4,-74,.68,.55,"#a5a46f");
  if(i%3===0){ctx.fillStyle="#d07e83";ctx.strokeStyle="#39334d";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(8,-105,13,23,.3,0,Math.PI*2);ctx.fill();ctx.stroke()}ctx.restore();
 }
}
function drawLeaf(x,y,s,a,c){
 ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.fillStyle=c;ctx.strokeStyle="#3b374d";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(25*s,-32*s,54*s,-7*s);ctx.quadraticCurveTo(35*s,25*s,0,0);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#e6ca9a77";ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(2,0);ctx.quadraticCurveTo(25*s,-4*s,48*s,-7*s);ctx.stroke();ctx.restore();
}
function drawFloatingDust(){
 for(const d of dust){const y=d.y+Math.sin(performance.now()*.0005*d.s+d.p)*8;ctx.globalAlpha=.16+.22*Math.sin(performance.now()*.001+d.p);ctx.fillStyle="#fff0c1";ctx.beginPath();ctx.arc(d.x,y,d.r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
}
function drawPlatform(p){
 const x=p.x,y=p.y,w=p.w,h=p.h;ctx.save();ctx.lineJoin="round";ctx.fillStyle="#40374d";ctx.strokeStyle="#29293f";ctx.lineWidth=6;
 ctx.beginPath();ctx.moveTo(x,y+12);ctx.quadraticCurveTo(x+w*.13,y-5,x+w*.26,y+5);ctx.quadraticCurveTo(x+w*.5,y-9,x+w*.73,y+4);ctx.quadraticCurveTo(x+w*.9,y-3,x+w,y+12);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();ctx.stroke();
 const stone=ctx.createLinearGradient(0,y,0,y+h);stone.addColorStop(0,"#927d78");stone.addColorStop(.18,"#6a5968");stone.addColorStop(1,"#40374d");ctx.fillStyle=stone;ctx.fill();
 ctx.strokeStyle="#c2a982";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x+4,y+8);ctx.quadraticCurveTo(x+w*.17,y-1,x+w*.33,y+7);ctx.quadraticCurveTo(x+w*.55,y-1,x+w*.77,y+7);ctx.quadraticCurveTo(x+w*.91,y,x+w-4,y+8);ctx.stroke();
 for(let i=0;i<w/48;i++){const fx=x+16+i*46,fy=y+35+(i%3)*31;ctx.strokeStyle=i%2?"#c0a69355":"#24273d66";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(fx+10,fy+5);ctx.lineTo(fx+24,fy-1);ctx.stroke()}
 for(let i=0;i<w/31;i++){const gx=x+10+i*29;ctx.strokeStyle=i%2?"#8eaa78":"#c3ad81";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(gx,y+7);ctx.quadraticCurveTo(gx-4,y-2,gx-7,y-9-(i%3)*4);ctx.moveTo(gx+2,y+7);ctx.quadraticCurveTo(gx+9,y-1,gx+12,y-7);ctx.stroke()}ctx.restore();
}
function drawHazards(){
 for(const h of world.hazards)for(let x=h.x;x<h.x+h.w;x+=18){ctx.fillStyle="#a9a278";ctx.strokeStyle="#363047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,h.y+2);ctx.quadraticCurveTo(x+3,h.y-13,x+10,h.y-28);ctx.quadraticCurveTo(x+16,h.y-13,x+18,h.y+2);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#e9c58e";ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x+10,h.y-22);ctx.lineTo(x+12,h.y-8);ctx.stroke()}
}
function drawSpring(s){
 ctx.save();ctx.translate(s.x,s.y+Math.sin(performance.now()*.004+s.x)*2);ctx.fillStyle="#34394a";ctx.strokeStyle="#28283f";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,27,9,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle="#c9ec83";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-18,-3);ctx.quadraticCurveTo(-8,-24,0,-13);ctx.quadraticCurveTo(8,-25,18,-3);ctx.stroke();ctx.restore();
}
function drawCheckpoint(c){
 ctx.strokeStyle="#38334a";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.lineTo(c.x,c.y-78);ctx.stroke();ctx.fillStyle="#edbd87";ctx.strokeStyle="#38334a";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(c.x+2,c.y-76);ctx.quadraticCurveTo(c.x+43,c.y-92,c.x+52,c.y-62);ctx.quadraticCurveTo(c.x+24,c.y-48,c.x+2,c.y-56);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.arc(c.x,c.y-84,5+Math.sin(performance.now()*.004)*1.3,0,Math.PI*2);ctx.fill();
}
function drawShard(s){
 ctx.save();ctx.translate(s.x,s.y+Math.sin(performance.now()*.003+s.x)*5);ctx.rotate(Math.sin(performance.now()*.002+s.x)*.2);ctx.globalAlpha=.17;ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.arc(0,0,25,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle="#d9ee9a";ctx.strokeStyle="#364052";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(12,-2);ctx.lineTo(3,16);ctx.lineTo(-12,5);ctx.lineTo(-9,-7);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#fff4c8";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(1,-10);ctx.stroke();ctx.restore();
}
function drawEnemy(e){
 if(e.type==="thornlet"){drawImage("thorn",e.x-14,e.y-17,58,55);return}
 const bob=Math.sin(e.phase)*4;drawImage("watcher",e.x-14,e.y-19+bob,70,70,e.dir<0);
 if(e.type==="mimic"){ctx.fillStyle="#f2c7a0";ctx.font="9px monospace";ctx.fillText("?",e.x+15,e.y-24+bob)}
}
function drawBoss(){
 if(!boss.alive){if(boss.state==="down")drawImage("seed",boss.x-35,boss.y-10,70,70);return}
 if(boss.state==="tell"){ctx.save();ctx.globalAlpha=.18+.12*Math.sin(performance.now()*.025);ctx.fillStyle="#ff8977";ctx.beginPath();ctx.ellipse(boss.targetX,438,100,12,0,0,Math.PI*2);ctx.fill();ctx.restore()}
 ctx.save();if(boss.hitFlash>0)ctx.globalAlpha=.55+.4*Math.sin(performance.now()*.04);drawImage("keeper",boss.x-105,boss.y-110,210,220);
 if(boss.state==="slam"){ctx.strokeStyle="#ffd2a0";ctx.lineWidth=5;ctx.beginPath();ctx.arc(boss.x,boss.y+75,90,0,Math.PI*2);ctx.stroke()}ctx.restore();
}
function drawPortal(){
 const x=world.portal.x,y=world.portal.y;ctx.save();ctx.translate(x,y);
 for(let i=0;i<4;i++){ctx.strokeStyle="rgba(201,236,131,"+(.12+i*.07)+")";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,26+i*10,46+i*11,Math.sin(performance.now()*.001+i)*.1,0,Math.PI*2);ctx.stroke()}
 const g=ctx.createRadialGradient(0,0,3,0,0,34);g.addColorStop(0,"#fff2c6");g.addColorStop(.4,"#c9ec83");g.addColorStop(1,"#789c82");ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,20,38,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#3b344a";ctx.font="9px monospace";ctx.textAlign="center";ctx.fillText("THE WAY ON",0,58);ctx.restore();
}
function drawPlayer(){
 const moving=Math.abs(player.vx)>35,scaleY=player.ground&&moving?1+Math.sin(player.step)*.035:player.ground?1:.94;
 ctx.save();ctx.translate(player.x+player.w/2,player.y+player.h/2);if(player.inv>0&&Math.floor(performance.now()/75)%2)ctx.globalAlpha=.35;ctx.scale(player.face,1);ctx.rotate(moving?Math.sin(player.step)*.045:0);ctx.scale(1/scaleY,scaleY);
 if(images.mimo)ctx.drawImage(images.mimo,-34,-42,70,88);else{ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.ellipse(0,0,22,28,0,0,Math.PI*2);ctx.fill()}
 if(player.attackAnim>0){ctx.strokeStyle="#fff0b7";ctx.lineWidth=5;ctx.beginPath();ctx.arc(25,0,44,-1.1,.7);ctx.stroke()}
 if(player.dashTime>0){ctx.strokeStyle="#d4ecb5aa";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-36,-4);ctx.lineTo(-66,1);ctx.moveTo(-27,12);ctx.lineTo(-50,18);ctx.stroke()}ctx.restore();
}
function drawParticles(){
 for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}
 for(const q of projectiles){ctx.fillStyle="#f6a27b";ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#ffe2b3";ctx.lineWidth=2;ctx.stroke()}ctx.globalAlpha=1;
}
function drawWorldVignette(){
 const g=ctx.createRadialGradient(vw/2,vh/2,vh*.12,vw/2,vh/2,vh*.82);g.addColorStop(0,"#1c203000");g.addColorStop(1,"#1e1a3855");ctx.fillStyle=g;ctx.fillRect(0,0,vw,vh);
}
function idleFrame(){if(state==="menu"||state==="collection"||state==="controls"){render();requestAnimationFrame(idleFrame)}}
function refreshMenu(){$("#continue-button").disabled=!save.data.played;$("#continue-button").style.opacity=save.data.played?"1":".38"}
function refreshNest(){
 $("#nest-shards").textContent=save.data.shards;$("#nest-best").textContent=save.data.bestShards;
 $("#nest-relics").textContent=(save.data.bounce?1:0)+(save.data.bossDefeated?1:0)+Math.min(1,save.data.defeated>=3?1:0)+"/3";
 $$("[data-upgrade]").forEach(b=>{const key=b.dataset.upgrade,owned=!!save.data.upgrades[key],cost={heart:5,blade:4,magnet:3}[key];b.textContent=owned?"OWNED":cost+" ◆";b.classList.toggle("owned",owned);b.disabled=owned||save.data.shards<cost});
}
function syncSettings(){
 $("#sfx-toggle").checked=save.settings.sfx;$("#music-toggle").checked=save.settings.music;$("#shake-toggle").checked=save.settings.shake;$("#particles-toggle").checked=save.settings.reducedParticles;
}
function formatTime(seconds){const s=Math.floor(seconds);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")}
function finishLevel(){
 if(finished)return;finished=true;save.data.played=true;save.data.completed=true;save.data.bestShards=Math.max(save.data.bestShards,save.data.shards);save.write();
 $("#complete-shards").textContent=runShards;$("#complete-time").textContent=formatTime(elapsed);
 ui.boss.classList.add("hidden");ui.hud.classList.add("hidden");ui.touch.classList.add("hidden");showScreen("complete-screen");state="complete";audio.play("complete");audio.pauseMusic();
}
function updateBoss(dt){
 if(!boss.alive){ui.boss.classList.add("hidden");return}
 const near=Math.abs(player.x+player.w/2-boss.x)<480;if(!near&&boss.state==="sleep")return;
 if(boss.state==="sleep"){boss.state="idle";boss.timer=1.1;toast("A GARDEN KEEPER · KEEP MOVING")}
 boss.timer-=dt;boss.hitFlash=Math.max(0,boss.hitFlash-dt);
 if(boss.state==="idle"&&boss.timer<=0){boss.state="tell";boss.timer=.8;boss.targetX=player.x+player.w/2;audio.play("bossTell")}
 else if(boss.state==="tell"&&boss.timer<=0){boss.state="slam";boss.timer=.36;shake=save.settings.shake?6:0}
 else if(boss.state==="slam"&&boss.timer<=0){if(Math.abs(player.x+player.w/2-boss.targetX)<112&&player.y+player.h>boss.y+50)hurt();emit(boss.targetX,438,"#f17f69",18,190);audio.play("bossSlam");boss.state="recover";boss.timer=boss.phase?.75:1.05}
 else if(boss.state==="recover"&&boss.timer<=0){boss.state="idle";boss.timer=boss.phase?.75:1.15}
 if(boss.hp<=7)boss.phase=1;ui.boss.classList.remove("hidden");ui.bossFill.style.width=(100*boss.hp/boss.maxHp)+"%";
}
function update(dt){
 if(state!=="playing")return;elapsed=(performance.now()-runStart)/1000;
 player.inv=Math.max(0,player.inv-dt);player.attackCd=Math.max(0,player.attackCd-dt);player.attackAnim=Math.max(0,player.attackAnim-dt);player.dashCd=Math.max(0,player.dashCd-dt);player.dashTime=Math.max(0,player.dashTime-dt);
 const move=(input.right?1:0)-(input.left?1:0)||input.stick;
 if(player.dashTime>0)player.vx=player.face*780;
 else{if(move){player.vx+=move*1900*dt;player.face=move>0?1:-1}else player.vx*=Math.pow(.00015,dt);player.vx=clamp(player.vx,-340,340)}
 const oldBottom=player.y+player.h;player.x=clamp(player.x+player.vx*dt,0,world.width-player.w);player.vy=Math.min(1100,player.vy+1680*dt);player.y+=player.vy*dt;player.ground=false;
 for(const p of world.platforms)if(player.vy>=0&&player.x+player.w-7>p.x&&player.x+7<p.x+p.w&&oldBottom<=p.y+9&&player.y+player.h>=p.y){player.y=p.y-player.h;player.vy=0;player.ground=true;player.airJumps=0}
 if(player.ground)player.step+=Math.abs(player.vx)*dt*.045;
 if(player.y>780)hurt();
 for(const h of world.hazards)if(player.x+player.w>h.x&&player.x<h.x+h.w&&player.y+player.h>h.y-23&&player.y+player.h<h.y+36)hurt();
 for(const s of world.springs)if(player.ground&&player.x+player.w>s.x-25&&player.x<s.x+25&&Math.abs(player.y+player.h-s.y)<5&&player.doubleJump){player.vy=-840;player.ground=false;emit(s.x,s.y,"#c9ec83",16,190);audio.play("spring")}
 if(!player.doubleJump&&Math.hypot(player.x+player.w/2-world.seed.x,player.y+player.h/2-world.seed.y)<58){player.doubleJump=true;save.data.bounce=true;save.write();ui.objective.textContent="The Garden Keeper is waiting";toast("BOUNCE FOUND · MIMO CAN JUMP AGAIN");emit(world.seed.x,world.seed.y,"#c9ec83",28,230);audio.play("power")}
 world.shards.forEach((s,i)=>{if(s.taken)return;const radius=save.data.upgrades.magnet?105:45;if(Math.hypot(player.x+player.w/2-s.x,player.y+player.h/2-s.y)<radius){s.taken=true;runShards++;save.data.shards++;save.data.collected.push(i);emit(s.x,s.y,"#d8e78d",17,155);audio.play("pickup");updateHud();save.write()}});
 for(const cp of world.checkpoints)if(player.x>cp.x&&!save.data.checkpoints.includes(cp.x)){save.data.checkpoints.push(cp.x);player.checkpoint=cp.x;save.data.checkpoint=cp.x;saveProgress();toast("THREAD ANCHORED · CHECKPOINT FOUND");emit(cp.x,cp.y-65,"#e8bf81",15,130);audio.play("checkpoint")}
 for(const e of world.enemies){
  if(!e.alive)continue;e.phase+=dt*4;
  if(e.type==="watcher"){e.x+=e.dir*90*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}
  else if(e.type==="mimic"){if(Math.abs(player.x-e.x)<240){e.x+=Math.sign(player.x-e.x)*110*dt;e.dir=Math.sign(player.x-e.x)||e.dir}else{e.x+=e.dir*35*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}}
  if(Math.abs(player.x-e.x)<38&&Math.abs(player.y-e.y)<58)hurt();
 }
 updateBoss(dt);
 for(let i=projectiles.length-1;i>=0;i--){const q=projectiles[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;if(Math.hypot(q.x-(player.x+player.w/2),q.y-(player.y+player.h/2))<24){hurt();projectiles.splice(i,1);continue}if(q.life<=0)projectiles.splice(i,1)}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=330*dt;p.vx*=Math.pow(.2,dt);if(p.life<=0)particles.splice(i,1)}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove("show")}
 shake=Math.max(0,shake-dt*25);camera+=(clamp(player.x-vw*.38,0,world.width-vw)-camera)*Math.min(1,dt*7);ui.progress.style.width=(100*player.x/world.width)+"%";
 if(player.x>world.portal.x-25&&!boss.alive)finishLevel();
}
function frame(now){
 if(state!=="playing")return;const dt=Math.min((now-last)/1000,.05);last=now;accumulator=Math.min(accumulator+dt,.12);
 while(accumulator>=STEP){update(STEP);accumulator-=STEP}render();if(state==="playing")requestAnimationFrame(frame);
}
function drawImage(name,x,y,w,h,flip=false){
 const im=images[name];if(!im)return;ctx.save();if(flip){ctx.translate(x+w,y);ctx.scale(-1,1);ctx.drawImage(im,0,0,w,h)}else ctx.drawImage(im,x,y,w,h);ctx.restore();
}
function render(){
 if(!assetsReady){ctx.fillStyle="#34334e";ctx.fillRect(0,0,vw,vh);return}
 ctx.save();if(shake>0&&save.settings.shake)ctx.translate(random(-shake,shake),random(-shake,shake));drawSky();
 ctx.save();ctx.translate(-camera*.16,0);drawRidge("#65516d",365,0);drawRidge("#756073",420,140);drawBackdropRuins();ctx.restore();
 ctx.save();ctx.translate(-camera*.38,0);drawFarPlants();ctx.restore();
 ctx.save();ctx.translate(-camera,0);drawFloatingDust();world.platforms.forEach(drawPlatform);drawHazards();world.springs.forEach(drawSpring);world.checkpoints.forEach(drawCheckpoint);
 drawImage("seed",world.seed.x-28,world.seed.y-30,56,60);world.shards.forEach(s=>{if(!s.taken)drawShard(s)});world.enemies.forEach(drawEnemy);drawBoss();drawPortal();drawPlayer();drawParticles();ctx.restore();drawWorldVignette();ctx.restore();
}
function drawSky(){
 const g=ctx.createLinearGradient(0,0,0,vh);g.addColorStop(0,"#3b3b61");g.addColorStop(.47,"#96667b");g.addColorStop(1,"#e9a17c");ctx.fillStyle=g;ctx.fillRect(0,0,vw,vh);
 ctx.save();ctx.translate(vw*.77,112);for(let i=0;i<4;i++){ctx.strokeStyle="rgba(255,229,177,"+(.1-i*.016)+")";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,42+i*18,0,Math.PI*2);ctx.stroke()}
 const sun=ctx.createRadialGradient(-9,-10,2,0,0,39);sun.addColorStop(0,"#fff3ca");sun.addColorStop(1,"#edb087");ctx.fillStyle=sun;ctx.beginPath();ctx.arc(0,0,34,0,Math.PI*2);ctx.fill();ctx.restore();
 if(images.backdrop){const tile=1600,off=(camera*.12)%tile;for(let x=-off;x<vw+tile;x+=tile)ctx.drawImage(images.backdrop,x,0,tile,vh)}
}
function drawRidge(color,base,offset){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-50,vh);for(let x=-50;x<vw+100;x+=110){const y=base+Math.sin((x+camera*.1+offset)*.006)*50+Math.sin(x*.013)*17;ctx.quadraticCurveTo(x-55,y-22,x,y)}ctx.lineTo(vw+100,vh);ctx.closePath();ctx.fill()}
function drawBackdropRuins(){
 for(let i=0;i<8;i++){const x=i*250+75,y=278+(i%3)*35;ctx.fillStyle="#4b405b";ctx.strokeStyle="#39334d";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,y+100);ctx.lineTo(x,y+20);ctx.lineTo(x+23,y);ctx.lineTo(x+48,y+18);ctx.lineTo(x+48,y+100);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle="#e8b58b";ctx.fillRect(x+18,y+48,10,26);ctx.strokeStyle="#b98b83";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-15,y+100);ctx.lineTo(x+64,y+100);ctx.stroke()}
}
function drawFarPlants(){
 for(let i=0;i<18;i++){const x=i*210-40,y=455-(i%4)*25,wiggle=Math.sin(performance.now()*.0007+i)*3;ctx.save();ctx.translate(x,y);ctx.rotate(wiggle*.012);ctx.strokeStyle="#39404f";ctx.lineWidth=7;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(0,55);ctx.quadraticCurveTo(-10,-18,8,-95-(i%3)*13);ctx.stroke();drawLeaf(0,-43,.8,-.55,i%2?"#78936e":"#8fa16d");drawLeaf(4,-74,.68,.55,"#a5a46f");if(i%3===0){ctx.fillStyle="#d07e83";ctx.strokeStyle="#39334d";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(8,-105,13,23,.3,0,Math.PI*2);ctx.fill();ctx.stroke()}ctx.restore()}
}
function drawLeaf(x,y,s,a,c){
 ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.fillStyle=c;ctx.strokeStyle="#3b374d";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(25*s,-32*s,54*s,-7*s);ctx.quadraticCurveTo(35*s,25*s,0,0);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#e6ca9a77";ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(2,0);ctx.quadraticCurveTo(25*s,-4*s,48*s,-7*s);ctx.stroke();ctx.restore();
}
function drawFloatingDust(){if(save.settings.reducedParticles)return;for(const d of dust){const y=d.y+Math.sin(performance.now()*.0005*d.s+d.p)*8;ctx.globalAlpha=.16+.22*Math.sin(performance.now()*.001+d.p);ctx.fillStyle="#fff0c1";ctx.beginPath();ctx.arc(d.x,y,d.r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}
function drawPlatform(p){
 const x=p.x,y=p.y,w=p.w,h=p.h;ctx.save();ctx.lineJoin="round";ctx.fillStyle="#40374d";ctx.strokeStyle="#29293f";ctx.lineWidth=6;
 ctx.beginPath();ctx.moveTo(x,y+12);ctx.quadraticCurveTo(x+w*.13,y-5,x+w*.26,y+5);ctx.quadraticCurveTo(x+w*.5,y-9,x+w*.73,y+4);ctx.quadraticCurveTo(x+w*.9,y-3,x+w,y+12);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();ctx.stroke();
 const stone=ctx.createLinearGradient(0,y,0,y+h);stone.addColorStop(0,"#927d78");stone.addColorStop(.18,"#6a5968");stone.addColorStop(1,"#40374d");ctx.fillStyle=stone;ctx.fill();
 ctx.strokeStyle="#c2a982";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x+4,y+8);ctx.quadraticCurveTo(x+w*.17,y-1,x+w*.33,y+7);ctx.quadraticCurveTo(x+w*.55,y-1,x+w*.77,y+7);ctx.quadraticCurveTo(x+w*.91,y,x+w-4,y+8);ctx.stroke();
 for(let i=0;i<w/48;i++){const fx=x+16+i*46,fy=y+35+(i%3)*31;ctx.strokeStyle=i%2?"#c0a69355":"#24273d66";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(fx+10,fy+5);ctx.lineTo(fx+24,fy-1);ctx.stroke()}
 for(let i=0;i<w/31;i++){const gx=x+10+i*29;ctx.strokeStyle=i%2?"#8eaa78":"#c3ad81";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(gx,y+7);ctx.quadraticCurveTo(gx-4,y-2,gx-7,y-9-(i%3)*4);ctx.moveTo(gx+2,y+7);ctx.quadraticCurveTo(gx+9,y-1,gx+12,y-7);ctx.stroke()}ctx.restore();
}
function drawHazards(){for(const h of world.hazards)for(let x=h.x;x<h.x+h.w;x+=18){ctx.fillStyle="#a9a278";ctx.strokeStyle="#363047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,h.y+2);ctx.quadraticCurveTo(x+3,h.y-13,x+10,h.y-28);ctx.quadraticCurveTo(x+16,h.y-13,x+18,h.y+2);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#e9c58e";ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x+10,h.y-22);ctx.lineTo(x+12,h.y-8);ctx.stroke()}}
function drawSpring(s){ctx.save();ctx.translate(s.x,s.y+Math.sin(performance.now()*.004+s.x)*2);ctx.fillStyle="#34394a";ctx.strokeStyle="#28283f";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,27,9,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle="#c9ec83";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-18,-3);ctx.quadraticCurveTo(-8,-24,0,-13);ctx.quadraticCurveTo(8,-25,18,-3);ctx.stroke();ctx.restore()}
function drawCheckpoint(c){ctx.strokeStyle="#38334a";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.lineTo(c.x,c.y-78);ctx.stroke();ctx.fillStyle="#edbd87";ctx.strokeStyle="#38334a";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(c.x+2,c.y-76);ctx.quadraticCurveTo(c.x+43,c.y-92,c.x+52,c.y-62);ctx.quadraticCurveTo(c.x+24,c.y-48,c.x+2,c.y-56);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.arc(c.x,c.y-84,5+Math.sin(performance.now()*.004)*1.3,0,Math.PI*2);ctx.fill()}
function drawShard(s){ctx.save();ctx.translate(s.x,s.y+Math.sin(performance.now()*.003+s.x)*5);ctx.rotate(Math.sin(performance.now()*.002+s.x)*.2);ctx.globalAlpha=.17;ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.arc(0,0,25,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle="#d9ee9a";ctx.strokeStyle="#364052";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(12,-2);ctx.lineTo(3,16);ctx.lineTo(-12,5);ctx.lineTo(-9,-7);ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle="#fff4c8";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(1,-10);ctx.stroke();ctx.restore()}
function drawEnemy(e){if(e.type==="thornlet"){drawImage("thorn",e.x-14,e.y-17,58,55);return}const bob=Math.sin(e.phase)*4;drawImage("watcher",e.x-14,e.y-19+bob,70,70,e.dir<0);if(e.type==="mimic"){ctx.fillStyle="#f2c7a0";ctx.font="9px monospace";ctx.fillText("?",e.x+15,e.y-24+bob)}}
function drawBoss(){
 if(!boss.alive){if(boss.state==="down")drawImage("seed",boss.x-35,boss.y-10,70,70);return}
 if(boss.state==="tell"){ctx.save();ctx.globalAlpha=.18+.12*Math.sin(performance.now()*.025);ctx.fillStyle="#ff8977";ctx.beginPath();ctx.ellipse(boss.targetX,438,100,12,0,0,Math.PI*2);ctx.fill();ctx.restore()}
 ctx.save();if(boss.hitFlash>0)ctx.globalAlpha=.55+.4*Math.sin(performance.now()*.04);drawImage("keeper",boss.x-105,boss.y-110,210,220);if(boss.state==="slam"){ctx.strokeStyle="#ffd2a0";ctx.lineWidth=5;ctx.beginPath();ctx.arc(boss.x,boss.y+75,90,0,Math.PI*2);ctx.stroke()}ctx.restore();
}
function drawPortal(){
 const x=world.portal.x,y=world.portal.y;ctx.save();ctx.translate(x,y);
 for(let i=0;i<4;i++){ctx.strokeStyle="rgba(201,236,131,"+(.12+i*.07)+")";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,26+i*10,46+i*11,Math.sin(performance.now()*.001+i)*.1,0,Math.PI*2);ctx.stroke()}
 const g=ctx.createRadialGradient(0,0,3,0,0,34);g.addColorStop(0,"#fff2c6");g.addColorStop(.4,"#c9ec83");g.addColorStop(1,"#789c82");ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,20,38,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#3b344a";ctx.font="9px monospace";ctx.textAlign="center";ctx.fillText("THE WAY ON",0,58);ctx.restore();
}
function drawPlayer(){
 const moving=Math.abs(player.vx)>35,scaleY=player.ground&&moving?1+Math.sin(player.step)*.035:player.ground?1:.94;
 ctx.save();ctx.translate(player.x+player.w/2,player.y+player.h/2);if(player.inv>0&&Math.floor(performance.now()/75)%2)ctx.globalAlpha=.35;ctx.scale(player.face,1);ctx.rotate(moving?Math.sin(player.step)*.045:0);ctx.scale(1/scaleY,scaleY);
 if(images.mimo)ctx.drawImage(images.mimo,-34,-42,70,88);else{ctx.fillStyle="#c9ec83";ctx.beginPath();ctx.ellipse(0,0,22,28,0,0,Math.PI*2);ctx.fill()}
 if(player.attackAnim>0){ctx.strokeStyle="#fff0b7";ctx.lineWidth=5;ctx.beginPath();ctx.arc(25,0,44,-1.1,.7);ctx.stroke()}
 if(player.dashTime>0){ctx.strokeStyle="#d4ecb5aa";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-36,-4);ctx.lineTo(-66,1);ctx.moveTo(-27,12);ctx.lineTo(-50,18);ctx.stroke()}ctx.restore();
}
function drawParticles(){
 for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill()}
 for(const q of projectiles){ctx.fillStyle="#f6a27b";ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#ffe2b3";ctx.lineWidth=2;ctx.stroke()}ctx.globalAlpha=1;
}
function drawWorldVignette(){const g=ctx.createRadialGradient(vw/2,vh/2,vh*.12,vw/2,vh/2,vh*.82);g.addColorStop(0,"#1c203000");g.addColorStop(1,"#1e1a3855");ctx.fillStyle=g;ctx.fillRect(0,0,vw,vh)}
function idleFrame(){if(state==="menu"||state==="collection"||state==="controls"){render();requestAnimationFrame(idleFrame)}}

function refreshMenu(){const has=save.data.played;$("#continue-button").disabled=!has;$("#continue-button").style.opacity=has?"1":".38"}
function refreshNest(){
 $("#nest-shards").textContent=save.data.shards;$("#nest-best").textContent=save.data.bestShards;
 $("#nest-relics").textContent=(save.data.bounce?1:0)+(save.data.bossDefeated?1:0)+Math.min(1,save.data.defeated>=3?1:0)+"/3";
 $$("[data-upgrade]").forEach(b=>{const key=b.dataset.upgrade,owned=!!save.data.upgrades[key],cost={heart:5,blade:4,magnet:3}[key];b.textContent=owned?"OWNED":cost+" ◆";b.classList.toggle("owned",owned);b.disabled=owned||save.data.shards<cost});
}
function syncSettings(){$("#sfx-toggle").checked=save.settings.sfx;$("#music-toggle").checked=save.settings.music;$("#shake-toggle").checked=save.settings.shake;$("#particles-toggle").checked=save.settings.reducedParticles}
function formatTime(seconds){const s=Math.floor(seconds);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")}
function finishLevel(){
 if(finished)return;finished=true;save.data.played=true;save.data.completed=true;save.data.bestShards=Math.max(save.data.bestShards,save.data.shards);save.write();
 $("#complete-shards").textContent=runShards;$("#complete-time").textContent=formatTime(elapsed);
 ui.boss.classList.add("hidden");ui.hud.classList.add("hidden");ui.touch.classList.add("hidden");showScreen("complete-screen");state="complete";audio.play("complete");audio.pauseMusic();
}
function updateBoss(dt){
 if(!boss.alive){ui.boss.classList.add("hidden");return}
 const near=Math.abs(player.x+player.w/2-boss.x)<480;if(!near&&boss.state==="sleep")return;
 if(boss.state==="sleep"){boss.state="idle";boss.timer=1.1;toast("A GARDEN KEEPER · KEEP MOVING")}
 boss.timer-=dt;boss.hitFlash=Math.max(0,boss.hitFlash-dt);
 if(boss.state==="idle"&&boss.timer<=0){boss.state="tell";boss.timer=.8;boss.targetX=player.x+player.w/2;audio.play("bossTell")}
 else if(boss.state==="tell"&&boss.timer<=0){boss.state="slam";boss.timer=.36;shake=save.settings.shake?6:0}
 else if(boss.state==="slam"&&boss.timer<=0){if(Math.abs(player.x+player.w/2-boss.targetX)<112&&player.y+player.h>boss.y+50)hurt();emit(boss.targetX,438,"#f17f69",18,190);audio.play("bossSlam");boss.state="recover";boss.timer=boss.phase?.75:1.05}
 else if(boss.state==="recover"&&boss.timer<=0){boss.state="idle";boss.timer=boss.phase?.75:1.15}
 if(boss.hp<=7)boss.phase=1;ui.boss.classList.remove("hidden");ui.bossFill.style.width=(100*boss.hp/boss.maxHp)+"%";
}
function update(dt){
 if(state!=="playing")return;elapsed=(performance.now()-runStart)/1000;
 player.inv=Math.max(0,player.inv-dt);player.attackCd=Math.max(0,player.attackCd-dt);player.attackAnim=Math.max(0,player.attackAnim-dt);player.dashCd=Math.max(0,player.dashCd-dt);player.dashTime=Math.max(0,player.dashTime-dt);
 const move=(input.right?1:0)-(input.left?1:0)||input.stick;
 if(player.dashTime>0)player.vx=player.face*780;
 else{if(move){player.vx+=move*1900*dt;player.face=move>0?1:-1}else player.vx*=Math.pow(.00015,dt);player.vx=clamp(player.vx,-340,340)}
 const oldBottom=player.y+player.h;player.x=clamp(player.x+player.vx*dt,0,world.width-player.w);player.vy=Math.min(1100,player.vy+1680*dt);player.y+=player.vy*dt;player.ground=false;
 for(const p of world.platforms)if(player.vy>=0&&player.x+player.w-7>p.x&&player.x+7<p.x+p.w&&oldBottom<=p.y+9&&player.y+player.h>=p.y){player.y=p.y-player.h;player.vy=0;player.ground=true;player.airJumps=0}
 if(player.ground)player.step+=Math.abs(player.vx)*dt*.045;
 if(player.y>780)hurt();
 for(const h of world.hazards)if(player.x+player.w>h.x&&player.x<h.x+h.w&&player.y+player.h>h.y-23&&player.y+player.h<h.y+36)hurt();
 for(const s of world.springs)if(player.ground&&player.x+player.w>s.x-25&&player.x<s.x+25&&Math.abs(player.y+player.h-s.y)<5&&player.doubleJump){player.vy=-840;player.ground=false;emit(s.x,s.y,"#c9ec83",16,190);audio.play("spring")}
 if(!player.doubleJump&&Math.hypot(player.x+player.w/2-world.seed.x,player.y+player.h/2-world.seed.y)<58){player.doubleJump=true;save.data.bounce=true;save.write();ui.objective.textContent="The Garden Keeper is waiting";toast("BOUNCE FOUND · MIMO CAN JUMP AGAIN");emit(world.seed.x,world.seed.y,"#c9ec83",28,230);audio.play("power")}
 world.shards.forEach((s,i)=>{if(s.taken)return;const radius=save.data.upgrades.magnet?105:45;if(Math.hypot(player.x+player.w/2-s.x,player.y+player.h/2-s.y)<radius){s.taken=true;runShards++;save.data.shards++;save.data.collected.push(i);emit(s.x,s.y,"#d8e78d",17,155);audio.play("pickup");updateHud();save.write()}});
 for(const cp of world.checkpoints)if(player.x>cp.x&&!save.data.checkpoints.includes(cp.x)){save.data.checkpoints.push(cp.x);player.checkpoint=cp.x;save.data.checkpoint=cp.x;saveProgress();toast("THREAD ANCHORED · CHECKPOINT FOUND");emit(cp.x,cp.y-65,"#e8bf81",15,130);audio.play("checkpoint")}
 for(const e of world.enemies){
  if(!e.alive)continue;e.phase+=dt*4;
  if(e.type==="watcher"){e.x+=e.dir*90*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}
  else if(e.type==="mimic"){if(Math.abs(player.x-e.x)<240){e.x+=Math.sign(player.x-e.x)*110*dt;e.dir=Math.sign(player.x-e.x)||e.dir}else{e.x+=e.dir*35*dt;if(e.x<e.min||e.x>e.max)e.dir*=-1}}
  if(Math.abs(player.x-e.x)<38&&Math.abs(player.y-e.y)<58)hurt();
 }
 updateBoss(dt);
 for(let i=projectiles.length-1;i>=0;i--){const q=projectiles[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;if(Math.hypot(q.x-(player.x+player.w/2),q.y-(player.y+player.h/2))<24){hurt();projectiles.splice(i,1);continue}if(q.life<=0)projectiles.splice(i,1)}
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=330*dt;p.vx*=Math.pow(.2,dt);if(p.life<=0)particles.splice(i,1)}
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove("show")}
 shake=Math.max(0,shake-dt*25);camera+=(clamp(player.x-vw*.38,0,world.width-vw)-camera)*Math.min(1,dt*7);ui.progress.style.width=(100*player.x/world.width)+"%";
 if(player.x>world.portal.x-25&&!boss.alive)finishLevel();
}

$$("[data-action]").forEach(button=>button.addEventListener("click",()=>handleAction(button.dataset.action)));
function handleAction(action){
 if(action==="new-game")startGame(false);
 if(action==="continue")startGame(true);
 if(action==="pause")pauseGame();
 if(action==="resume")resumeGame();
 if(action==="restart"){resetRun(true);resumeGame();toast("BACK TO THE LAST MARKER")}
 if(action==="home"){saveProgress();showScreen("menu-screen");state="menu";ui.hud.classList.add("hidden");ui.boss.classList.add("hidden");ui.touch.classList.add("hidden");audio.pauseMusic();refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="complete-home"){showScreen("menu-screen");state="menu";ui.hud.classList.add("hidden");ui.boss.classList.add("hidden");refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="settings"){settingsReturn=state;showScreen("settings-screen");state="settings";syncSettings()}
 if(action==="settings-back"){
  if(settingsReturn==="playing"){showScreen(null);state="playing";ui.hud.classList.remove("hidden");ui.touch.classList.toggle("hidden",!isTouch);audio.startMusic();last=performance.now();requestAnimationFrame(frame)}
  else if(settingsReturn==="paused"){state="paused";showScreen("pause-screen")}
  else{state="menu";showScreen("menu-screen");requestAnimationFrame(idleFrame)}
 }
 if(action==="collection"){refreshNest();showScreen("collection-screen");state="collection"}
 if(action==="nest-back"){showScreen("menu-screen");state="menu";refreshMenu();requestAnimationFrame(idleFrame)}
 if(action==="controls"){showScreen("controls-screen");state="controls"}
 if(action==="controls-back"){showScreen("menu-screen");state="menu";requestAnimationFrame(idleFrame)}
 if(action==="fullscreen")toggleFullscreen();
}
function toggleFullscreen(){
 if(!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen({navigationUI:"hide"}).catch(()=>{});
 else if(document.exitFullscreen)document.exitFullscreen().catch(()=>{});
}
$$("[data-upgrade]").forEach(b=>b.addEventListener("click",()=>{
 const key=b.dataset.upgrade,cost={heart:5,blade:4,magnet:3}[key];
 if(!save.data.upgrades[key]&&save.data.shards>=cost){save.data.shards-=cost;save.data.upgrades[key]=true;save.write();refreshNest();audio.play("upgrade")}
}));
$("#sfx-toggle").addEventListener("change",e=>{save.settings.sfx=e.target.checked;save.writeSettings()});
$("#music-toggle").addEventListener("change",e=>{save.settings.music=e.target.checked;save.writeSettings();if(e.target.checked)audio.startMusic();else audio.pauseMusic()});
$("#shake-toggle").addEventListener("change",e=>{save.settings.shake=e.target.checked;save.writeSettings()});
$("#particles-toggle").addEventListener("change",e=>{save.settings.reducedParticles=e.target.checked;save.writeSettings()});

refreshMenu();syncSettings();updateHud();requestAnimationFrame(idleFrame);
if("serviceWorker"in navigator&&location.protocol!=="file:")addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
addEventListener("blur",()=>{if(state==="playing")pauseGame()});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&state==="playing")pauseGame()});
addEventListener("contextmenu",e=>e.preventDefault());