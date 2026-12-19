// ODDORA — Chapter 01: The Cracked Garden
// Original Canvas art, responsive world, gesture controls and improved combat.
const canvas=document.querySelector("#game");
const ctx=canvas.getContext("2d",{alpha:false});
const overlay=document.querySelector("#overlay");
const startButton=document.querySelector("#start");
const chapter=document.querySelector(".chapter");
const hint=document.querySelector("#hint");
const progress=document.querySelector("#progress");
const BASE_H=540;
let W=960,H=BASE_H,viewScale=1,dpr=1,cam=0;
let started=false,won=false,last=0,clock=0,shake=0,attackTime=0;
let particles=[];
const keys={left:false,right:false},touchDirections=new Map();
let gesture=null;
const world={
  width:3300,
  platforms:[
    {x:0,y:450,w:520,h:130},{x:610,y:415,w:280,h:165},
    {x:960,y:370,w:280,h:210},{x:1290,y:430,w:330,h:150},
    {x:1680,y:390,w:350,h:190},{x:2100,y:355,w:300,h:225},
    {x:2480,y:425,w:820,h:155}
  ],
  springs:[{x:770,y:415},{x:2250,y:355}],
  hazards:[{x:1450,y:430,w:66}],
  seed:{x:1095,y:325},checkpoint:{x:1370,y:430},portal:{x:3160,y:350}
};
const player={x:90,y:398,vx:0,vy:0,w:38,h:52,ground:false,face:1,hp:5,inv:0,cool:0,air:0,step:0,checkpoint:90,checkpointReached:false};
const watcher={x:705,y:372,w:42,h:43,dir:1,hp:3,alive:true,phase:0};
const keeper={x:1855,y:276,hp:12,maxHp:12,alive:true,state:"idle",timer:1.2,targetX:1855,phase:0};
let bounceUnlocked=false;
const motes=Array.from({length:72},(_,i)=>({x:(i*173)%3400,y:35+(i*97)%360,r:1+(i%3),speed:.12+(i%5)*.035,phase:i*1.71}));
function resize(){
  const r=canvas.getBoundingClientRect();
  dpr=Math.min(window.devicePixelRatio||1,2);
  viewScale=Math.max(.55,r.height/BASE_H);W=r.width/viewScale;H=r.height/viewScale;
  canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);
  ctx.setTransform(dpr*viewScale,0,0,dpr*viewScale,0,0);
  cam=Math.max(0,Math.min(world.width-W,player.x-W*.34));
}
new ResizeObserver(resize).observe(canvas);window.addEventListener("resize",resize);resize();
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function rnd(a,b){return a+Math.random()*(b-a)}
function emit(x,y,color,count=9,power=170){
  for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=rnd(power*.25,power);particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-rnd(10,55),life:rnd(.28,.8),max:.8,size:rnd(2,5),color})}
}
function jump(){
  if(player.ground){player.vy=-620;player.ground=false;player.air=0;emit(player.x+player.w/2,player.y+player.h,"#e8bd83",5,70)}
  else if(bounceUnlocked&&player.air===1){player.vy=-570;player.air=2;emit(player.x+player.w/2,player.y+player.h,"#c5f36b",12,190)}
}
function hurt(){
  if(player.inv>0)return;
  player.hp=Math.max(0,player.hp-1);player.inv=1.15;shake=10;
  emit(player.x+player.w/2,player.y+player.h/2,"#ff9b76",13,190);
  if(player.hp<=0){player.hp=5;player.x=player.checkpoint;player.y=260;player.vx=0;player.vy=0;hint.textContent="MIMO found its way back. Try again!"}
}
function doAttack(){
  if(player.cool>0)return;
  player.cool=.34;attackTime=.2;
  const tx=player.x+player.w/2+player.face*67,ty=player.y+player.h*.52;
  emit(tx,ty,"#ffe6a3",6,95);
  const hitWatcher=watcher.alive&&Math.abs(tx-(watcher.x+watcher.w/2))<58&&Math.abs(ty-(watcher.y+20))<72;
  if(hitWatcher){watcher.hp--;emit(watcher.x+20,watcher.y+20,"#b99be0",13,160);if(watcher.hp<=0){watcher.alive=false;hint.textContent="The Watcher has scattered."}}
  const hitKeeper=keeper.alive&&Math.abs(tx-keeper.x)<125&&Math.abs(ty-(keeper.y+55))<132;
  if(hitKeeper){keeper.hp--;emit(keeper.x,keeper.y+55,"#ffbd79",12,150);keeper.phase=keeper.hp<=6?1:0;if(keeper.hp<=0){keeper.alive=false;emit(keeper.x,keeper.y+55,"#c5f36b",34,250);hint.textContent="The Garden Keeper is down. Find the way out."}}
}
function localPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/viewScale,y:(e.clientY-r.top)/viewScale}}
canvas.addEventListener("pointerdown",e=>{
  const p=localPoint(e);gesture={id:e.pointerId,x:p.x,y:p.y,moved:false};
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  if(p.x<W*.58){const dir=p.x<W*.28?-1:1;touchDirections.set(e.pointerId,dir)}
});
canvas.addEventListener("pointermove",e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const p=localPoint(e),dx=p.x-gesture.x,dy=p.y-gesture.y;
  if(Math.abs(dx)>24||Math.abs(dy)>24)gesture.moved=true;
  if(touchDirections.has(e.pointerId)&&Math.abs(dx)>28)touchDirections.set(e.pointerId,dx<0?-1:1);
});
canvas.addEventListener("pointerup",e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const p=localPoint(e),dx=p.x-gesture.x,dy=p.y-gesture.y;
  touchDirections.delete(e.pointerId);
  if(dy<-35)jump();
  else if(Math.abs(dx)>65){player.vx=Math.sign(dx)*510;player.face=Math.sign(dx);emit(player.x+player.w/2,player.y+player.h*.8,"#c5f36b",8,100)}
  else if(gesture.x>=W*.58&&!gesture.moved)doAttack();
  gesture=null;
});
canvas.addEventListener("pointercancel",e=>{touchDirections.delete(e.pointerId);gesture=null});
function key(e,down){
  const k=e.key.toLowerCase();
  if(["arrowleft","arrowright","arrowup"," ","a","d","w","j","k"].includes(k))e.preventDefault();
  if(k==="arrowleft"||k==="a")keys.left=down;
  if(k==="arrowright"||k==="d")keys.right=down;
  if(down&&(k==="arrowup"||k==="w"||k===" "))jump();
  if(down&&(k==="j"||k==="k"))doAttack();
}
addEventListener("keydown",e=>key(e,true));addEventListener("keyup",e=>key(e,false));
startButton.addEventListener("click",async()=>{
  if(won){location.reload();return}
  try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen({navigationUI:"hide"})}catch{}
  try{if(screen.orientation?.lock)await screen.orientation.lock("landscape")}catch{}
  started=true;overlay.classList.add("hidden");last=performance.now();requestAnimationFrame(loop);
});
function update(dt){
  clock+=dt;const p=player;
  p.inv=Math.max(0,p.inv-dt);p.cool=Math.max(0,p.cool-dt);attackTime=Math.max(0,attackTime-dt);
  const touchMove=[...touchDirections.values()].reduce((a,b)=>a+b,0);
  const dir=(keys.right?1:0)-(keys.left?1:0)||touchMove,move=clamp(dir,-1,1);
  if(move){p.vx+=move*1900*dt;p.face=move>0?1:-1}else p.vx*=Math.pow(.00012,dt);
  p.vx=clamp(p.vx,-330,330);
  const oldBottom=p.y+p.h;p.x=clamp(p.x+p.vx*dt,0,world.width-p.w);
  p.vy=Math.min(1050,p.vy+1580*dt);p.y+=p.vy*dt;p.ground=false;
  for(const b of world.platforms){
    if(p.vy>=0&&p.x+p.w-5>b.x&&p.x+5<b.x+b.w&&oldBottom<=b.y+8&&p.y+p.h>=b.y){
      p.y=b.y-p.h;p.vy=0;p.ground=true;p.air=1;
      const spring=world.springs.find(s=>Math.abs((p.x+p.w/2)-s.x)<31&&Math.abs(s.y-b.y)<3);
      if(spring&&bounceUnlocked){p.vy=-820;p.ground=false;p.air=1;emit(spring.x,spring.y,"#c5f36b",17,220)}
    }
  }
  if(p.ground)p.step+=Math.abs(p.vx)*dt*.045;
  if(p.y>780){p.x=p.checkpoint;p.y=260;p.vx=0;p.vy=0;hurt()}
  for(const h of world.hazards)if(p.x+p.w>h.x&&p.x<h.x+h.w&&p.y+p.h>h.y-23&&p.y+p.h<h.y+35)hurt();
  if(watcher.alive){
    watcher.phase+=dt*4;watcher.x+=watcher.dir*74*dt;
    if(watcher.x<665||watcher.x>845)watcher.dir*=-1;
    if(Math.abs((p.x+p.w/2)-(watcher.x+20))<37&&Math.abs((p.y+p.h/2)-(watcher.y+20))<55)hurt();
  }
  if(!bounceUnlocked&&Math.hypot((p.x+p.w/2)-world.seed.x,(p.y+p.h/2)-world.seed.y)<58){
    bounceUnlocked=true;progress.textContent="BOUNCE · FOUND";hint.textContent="BOUNCE found. Try a second jump in mid-air!";emit(world.seed.x,world.seed.y,"#c5f36b",28,230);
  }
  if(p.x>world.checkpoint.x&&!p.checkpointReached){
    p.checkpointReached=true;p.checkpoint=world.checkpoint.x;hint.textContent="Garden marker reached. Your path is anchored.";emit(world.checkpoint.x,world.checkpoint.y,"#f5c77b",18,140);
  }
  if(keeper.alive){
    const distance=Math.abs((p.x+p.w/2)-keeper.x);
    if(distance<355){
      keeper.timer-=dt;
      if(keeper.state==="idle"&&keeper.timer<=0){keeper.state="tell";keeper.timer=.92;keeper.targetX=p.x+p.w/2}
      else if(keeper.state==="tell"&&keeper.timer<=0){keeper.state="slam";keeper.timer=.34;shake=5}
      else if(keeper.state==="slam"&&keeper.timer<=0){
        if(Math.abs((p.x+p.w/2)-keeper.targetX)<94&&p.y+p.h>300)hurt();
        emit(keeper.targetX,390,"#f47b55",18,190);keeper.state="idle";keeper.timer=keeper.phase?1.15:1.65;
      }
    }
  }
  for(let i=particles.length-1;i>=0;i--){
    const q=particles[i];q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=430*dt;q.vx*=Math.pow(.25,dt);
    if(q.life<=0)particles.splice(i,1);
  }
  shake=Math.max(0,shake-dt*24);cam+=(clamp(p.x-W*.36,0,world.width-W)-cam)*Math.min(1,dt*6);
  if(p.x>world.portal.x-30&&!keeper.alive){
    won=true;overlay.classList.remove("hidden");document.querySelector(".wordmark").textContent="ODDORA";
    chapter.textContent="THE CRACKED GARDEN · COMPLETE";startButton.textContent="PLAY AGAIN";
    hint.textContent="The garden is open. The Heart is still out there.";
  }
}
function draw(){
  ctx.clearRect(0,0,W,H);
  const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,"#332b53");sky.addColorStop(.48,"#82516a");sky.addColorStop(1,"#e99a75");
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);drawSun();
  ctx.save();ctx.translate(-cam*.18,0);drawFarRidge();ctx.restore();
  ctx.save();ctx.translate(-cam*.37,0);drawMidRidge();drawDistantRuins();ctx.restore();
  ctx.save();ctx.translate(-cam*.65,0);drawGiantPlants();ctx.restore();
  ctx.save();ctx.translate(-cam,0);drawMotes();
  for(const b of world.platforms)drawPlatform(b);
  drawHazards();world.springs.forEach(drawSpring);drawCheckpoint();drawSeed();drawPortal();
  if(watcher.alive)drawWatcher();drawKeeper();drawMimo();drawParticles();ctx.restore();
  drawVignette();drawHearts();
}
function drawSun(){
  ctx.save();ctx.translate(W*.77,105);
  for(let i=0;i<4;i++){ctx.strokeStyle="rgba(255,226,166,"+(.13-i*.025)+")";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,45+i*17,0,Math.PI*2);ctx.stroke()}
  const g=ctx.createRadialGradient(-10,-12,3,0,0,42);g.addColorStop(0,"#fff0bd");g.addColorStop(1,"#efaa82");
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,38,0,Math.PI*2);ctx.fill();ctx.restore();
}
function ridge(points,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0][0],H);
  points.forEach((p,i)=>{if(i===0)ctx.lineTo(p[0],p[1]);else{const prev=points[i-1],mx=(prev[0]+p[0])/2;ctx.quadraticCurveTo(prev[0],prev[1],mx,(prev[1]+p[1])/2);ctx.lineTo(p[0],p[1])}});
  ctx.lineTo(points[points.length-1][0],H);ctx.closePath();ctx.fill();
}
function drawFarRidge(){
  ridge([[-80,345],[80,240],[220,300],[390,195],[560,290],[720,205],[900,305],[1100,230],[1300,335]],"#554267");
  ridge([[-100,410],[70,340],[245,370],[410,285],[600,370],[790,310],[980,380],[1180,320],[1400,405]],"#674766");
}
function drawMidRidge(){
  ridge([[-100,445],[100,360],[210,390],[360,325],[510,395],[700,335],[860,425],[1040,350],[1250,430]],"#4c4059");
  ctx.strokeStyle="#b77a78";ctx.lineWidth=3;ctx.lineCap="round";
  for(let i=0;i<8;i++){const x=i*190+35;ctx.beginPath();ctx.moveTo(x,390+(i%3)*12);ctx.quadraticCurveTo(x+22,365,x+48,382);ctx.stroke()}
}
function drawDistantRuins(){
  for(let i=0;i<5;i++){
    const x=130+i*260,y=300+(i%2)*42;ctx.fillStyle="#443652";ctx.strokeStyle="#30283f";ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(x,y+100);ctx.lineTo(x,y+24);ctx.lineTo(x+24,y+5);ctx.lineTo(x+50,y+24);ctx.lineTo(x+50,y+100);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#e8b27f";ctx.fillRect(x+20,y+50,10,22);
    ctx.strokeStyle="#bd8b80";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-8,y+100);ctx.lineTo(x+65,y+100);ctx.stroke();
  }
}
function leaf(x,y,s,angle,color){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=color;ctx.strokeStyle="#30283f";ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(28*s,-34*s,64*s,-9*s);ctx.quadraticCurveTo(44*s,29*s,0,0);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle="#f3c18c88";ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(3*s,0);ctx.quadraticCurveTo(30*s,-3*s,57*s,-8*s);ctx.stroke();ctx.restore();
}
function drawGiantPlants(){
  for(let i=0;i<11;i++){
    const x=i*340-50,y=430-(i%3)*18,s=.72+(i%4)*.16;
    ctx.strokeStyle="#3b334c";ctx.lineWidth=8*s;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(x,y+75);ctx.quadraticCurveTo(x-16*s,y-10,x+12*s,y-105*s);ctx.stroke();
    leaf(x+5,y-52*s,s,-.5,"#6f936e");leaf(x+10,y-85*s,s,.55,"#a6a05e");
    if(i%2===0){ctx.fillStyle="#c87474";ctx.strokeStyle="#3b334c";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x+12,y-112*s,18*s,29*s,.3,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(x+12,y-112*s,7*s,0,Math.PI*2);ctx.fillStyle="#f2c27e";ctx.fill()}
  }
  ctx.strokeStyle="#342c43";ctx.lineWidth=18;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(980,430);ctx.quadraticCurveTo(970,225,1100,205);ctx.quadraticCurveTo(1220,200,1245,395);ctx.stroke();
  ctx.strokeStyle="#7c6b72";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(990,418);ctx.quadraticCurveTo(1000,235,1100,220);ctx.stroke();
  for(let i=0;i<7;i++){const x=1030+i*25;ctx.strokeStyle="#4f705c";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,230);ctx.quadraticCurveTo(x-10,270+(i%3)*10,x+8,310);ctx.stroke()}
}
function drawMotes(){
  for(const m of motes){const y=m.y+Math.sin(clock*m.speed*5+m.phase)*8;ctx.globalAlpha=.25+.25*Math.sin(clock*1.3+m.phase);ctx.fillStyle="#ffe2a4";ctx.beginPath();ctx.arc(m.x,y,m.r,0,Math.PI*2);ctx.fill()}
  ctx.globalAlpha=1;
}
function drawPlatform(b){
  const x=b.x,y=b.y,w=b.w,h=b.h;ctx.save();ctx.lineJoin="round";
  ctx.fillStyle="#3a3048";ctx.strokeStyle="#2c263c";ctx.lineWidth=6;
  ctx.beginPath();ctx.moveTo(x,y+12);ctx.quadraticCurveTo(x+w*.12,y-5,x+w*.25,y+5);ctx.quadraticCurveTo(x+w*.52,y-9,x+w*.72,y+4);ctx.quadraticCurveTo(x+w*.9,y-3,x+w,y+11);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.closePath();ctx.fill();ctx.stroke();
  const rock=ctx.createLinearGradient(0,y,0,y+h);rock.addColorStop(0,"#88716b");rock.addColorStop(.18,"#665365");rock.addColorStop(1,"#40364e");ctx.fillStyle=rock;ctx.fill();
  ctx.strokeStyle="#b7a17c";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x+4,y+8);ctx.quadraticCurveTo(x+w*.2,y-1,x+w*.33,y+7);ctx.quadraticCurveTo(x+w*.58,y-2,x+w*.76,y+7);ctx.quadraticCurveTo(x+w*.91,y,x+w-3,y+8);ctx.stroke();
  for(let i=0;i<Math.floor(w/44);i++){
    const fx=x+18+i*42,fy=y+34+(i%3)*25;ctx.strokeStyle=i%2?"#b49a8b55":"#29263e55";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(fx+14,fy+5+(i%2)*6);ctx.lineTo(fx+27,fy+1);ctx.stroke();
    if(i%3===0){ctx.fillStyle="#c1ad8b55";ctx.beginPath();ctx.arc(fx+7,fy+29,2,0,Math.PI*2);ctx.fill()}
  }
  for(let i=0;i<Math.floor(w/30);i++){
    const gx=x+12+i*29;ctx.strokeStyle=i%2?"#9bb078":"#c2ae82";ctx.lineWidth=2;ctx.lineCap="round";ctx.beginPath();
    ctx.moveTo(gx,y+7);ctx.quadraticCurveTo(gx-5,y-3,gx-8,y-10-(i%3)*3);ctx.moveTo(gx+3,y+7);ctx.quadraticCurveTo(gx+9,y-1,gx+12,y-6);ctx.stroke();
    if(i%4===1){ctx.fillStyle="#e9a18a";ctx.beginPath();ctx.arc(gx+1,y-10,3,0,Math.PI*2);ctx.fill()}
  }
  ctx.restore();
}
function drawHazards(){
  for(const h of world.hazards)for(let x=h.x;x<h.x+h.w;x+=19){
    ctx.fillStyle="#a4a36b";ctx.strokeStyle="#343047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,h.y+2);ctx.quadraticCurveTo(x+4,h.y-12,x+10,h.y-28);ctx.quadraticCurveTo(x+16,h.y-13,x+18,h.y+2);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle="#e3bd86";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+9,h.y-24);ctx.lineTo(x+12,h.y-9);ctx.stroke();
  }
}
function drawSpring(s){
  const bob=Math.sin(clock*5+s.x)*2;ctx.save();ctx.translate(s.x,s.y+bob);
  ctx.fillStyle="#394052";ctx.strokeStyle="#29283d";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,26,9,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle="#c5f36b";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-17,-3);ctx.quadraticCurveTo(-9,-22,0,-12);ctx.quadraticCurveTo(9,-25,18,-3);ctx.stroke();
  ctx.fillStyle="#f5d18e";ctx.beginPath();ctx.arc(0,-13,4,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCheckpoint(){
  const x=world.checkpoint.x,y=world.checkpoint.y;ctx.strokeStyle="#373047";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-78);ctx.stroke();
  ctx.fillStyle="#f2bd7d";ctx.strokeStyle="#373047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+2,y-76);ctx.quadraticCurveTo(x+42,y-91,x+50,y-62);ctx.quadraticCurveTo(x+23,y-48,x+2,y-56);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle="#c5f36b";ctx.beginPath();ctx.arc(x,y-84,6+Math.sin(clock*4)*1.2,0,Math.PI*2);ctx.fill();
}
function drawSeed(){
  const s=world.seed;ctx.save();ctx.translate(s.x,s.y+Math.sin(clock*2.8)*6);
  ctx.globalAlpha=.15+.08*Math.sin(clock*3);ctx.fillStyle="#c5f36b";ctx.beginPath();ctx.arc(0,0,42+Math.sin(clock*3)*4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  for(let i=0;i<3;i++){ctx.save();ctx.rotate(clock*.25+i*Math.PI/3);ctx.strokeStyle="#e6d99a";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,25+i*7,10+i*3,0,0,Math.PI*2);ctx.stroke();ctx.restore()}
  ctx.fillStyle="#c5f36b";ctx.strokeStyle="#35404a";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-23);ctx.bezierCurveTo(28,-4,16,23,0,24);ctx.bezierCurveTo(-20,14,-22,-6,0,-23);ctx.fill();ctx.stroke();
  ctx.strokeStyle="#fff0b4";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-14);ctx.quadraticCurveTo(9,1,0,16);ctx.stroke();ctx.restore();
}
function drawPortal(){
  const x=world.portal.x,y=world.portal.y;ctx.save();ctx.translate(x,y);
  for(let i=0;i<4;i++){ctx.strokeStyle="rgba(197,243,107,"+(.16+i*.08)+")";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,29+i*9,49+i*9,Math.sin(clock+i)*.12,0,Math.PI*2);ctx.stroke()}
  const g=ctx.createRadialGradient(0,0,5,0,0,36);g.addColorStop(0,"#fff0bd");g.addColorStop(.35,"#c5f36b");g.addColorStop(1,"#7aa477");
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,23,40,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#40334d";ctx.font="900 11px system-ui";ctx.textAlign="center";ctx.fillText("THE WAY ON",0,67);ctx.restore();
}
function drawPetal(a,len,color){
  ctx.save();ctx.rotate(a);ctx.fillStyle=color;ctx.strokeStyle="#393047";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-len*.6,-len*.48,-len*.36,-len*1.1,0,-len);ctx.bezierCurveTo(len*.42,-len*1.03,len*.54,-len*.42,0,0);ctx.fill();ctx.stroke();
  ctx.strokeStyle="#ffe0a0aa";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-5);ctx.quadraticCurveTo(2,-len*.45,0,-len*.84);ctx.stroke();ctx.restore();
}
function drawWatcher(){
  const x=watcher.x+21,y=watcher.y+Math.sin(watcher.phase)*6;ctx.save();ctx.translate(x,y);
  ctx.strokeStyle="#393047";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-10,9);ctx.quadraticCurveTo(-29,20,-31,35);ctx.moveTo(10,9);ctx.quadraticCurveTo(28,20,31,35);ctx.stroke();
  ctx.fillStyle="#a18ac2";ctx.strokeStyle="#393047";ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(0,0,22,24,Math.sin(watcher.phase)*.08,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="#f5e2b6";ctx.beginPath();ctx.ellipse(0,-2,12,13,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#30283f";ctx.beginPath();ctx.ellipse(watcher.dir*3,-2,5,8,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#393047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-9,-17);ctx.quadraticCurveTo(-18,-31,-24,-25);ctx.moveTo(9,-17);ctx.quadraticCurveTo(18,-31,24,-25);ctx.stroke();
  ctx.fillStyle="#f4a078";ctx.beginPath();ctx.arc(-24,-25,4,0,Math.PI*2);ctx.arc(24,-25,4,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawKeeper(){
  const k=keeper,x=k.x,y=k.y;ctx.save();ctx.translate(x,y+Math.sin(clock*2)*3);
  if(k.alive&&k.state==="tell"){ctx.globalAlpha=.28+.2*Math.sin(clock*24);ctx.fillStyle="#ff856e";ctx.beginPath();ctx.ellipse(k.targetX-x,111,82,10,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1}
  ctx.strokeStyle="#3a2c43";ctx.lineWidth=11;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-8,70);ctx.quadraticCurveTo(-28,108,-45,114);ctx.moveTo(12,70);ctx.quadraticCurveTo(30,105,47,113);ctx.stroke();
  const palette=["#f27e68","#f59a72","#e66c78","#e8a36d","#db718c","#f0b071","#d68170"];
  for(let i=0;i<7;i++)drawPetal(i*Math.PI*2/7+clock*.025,74+(i%2)*7,palette[i]);
  const body=ctx.createRadialGradient(-13,-16,3,0,0,50);body.addColorStop(0,"#f6c17f");body.addColorStop(.7,"#d96e72");body.addColorStop(1,"#8f526e");
  ctx.fillStyle=body;ctx.strokeStyle="#393047";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,43,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="#fff0c9";ctx.beginPath();ctx.ellipse(-15,-4,10,14,0,0,Math.PI*2);ctx.ellipse(15,-4,10,14,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#30283f";ctx.beginPath();ctx.arc(-12,-3,4,0,Math.PI*2);ctx.arc(18,-3,4,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#5b354b";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-12,17);ctx.quadraticCurveTo(0,24,12,15);ctx.stroke();
  if(k.alive){ctx.fillStyle="#30283f";ctx.fillRect(-55,-91,110,11);ctx.fillStyle="#f0dfbd";ctx.fillRect(-52,-88,104,5);ctx.fillStyle="#c5f36b";ctx.fillRect(-52,-88,104*k.hp/k.maxHp,5);ctx.fillStyle="#fff0c9";ctx.font="900 11px system-ui";ctx.textAlign="center";ctx.fillText("GARDEN KEEPER",0,-101)}
  ctx.restore();
}
function drawMimo(){
  const p=player,x=p.x+p.w/2,y=p.y+p.h/2,moving=Math.abs(p.vx)>30;
  const squash=p.ground&&moving?Math.sin(p.step)*.045:0;ctx.save();ctx.translate(x,y);
  if(p.inv>0&&Math.floor(clock*18)%2)ctx.globalAlpha=.36;
  ctx.globalAlpha*=.22;ctx.fillStyle="#211e35";ctx.beginPath();ctx.ellipse(0,28,22,6,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=p.inv>0&&Math.floor(clock*18)%2?.36:1;
  ctx.scale(p.face,1);ctx.rotate(moving?Math.sin(p.step)*.06:0);ctx.scale(1+squash,1-squash);
  ctx.strokeStyle="#39404a";ctx.lineWidth=5;ctx.lineCap="round";ctx.beginPath();
  ctx.moveTo(-10,14);ctx.quadraticCurveTo(-15,26,-20+(moving?Math.sin(p.step)*4:0),25);ctx.moveTo(10,14);ctx.quadraticCurveTo(15,26,20-(moving?Math.sin(p.step)*4:0),25);
  ctx.moveTo(-13,-2);ctx.quadraticCurveTo(-25,3,-25+Math.sin(clock*6)*2,13);ctx.moveTo(13,-2);ctx.quadraticCurveTo(24,2,25,10);ctx.stroke();
  const body=ctx.createLinearGradient(-16,-22,15,24);body.addColorStop(0,"#e0f58b");body.addColorStop(.58,"#bde76a");body.addColorStop(1,"#78ae66");
  ctx.fillStyle=body;ctx.strokeStyle="#303047";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-18,15);ctx.quadraticCurveTo(-28,-4,-17,-20);ctx.quadraticCurveTo(-7,-32,8,-25);ctx.quadraticCurveTo(26,-18,22,5);ctx.quadraticCurveTo(21,25,3,25);ctx.quadraticCurveTo(-13,28,-18,15);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle="#f4ffd0";ctx.lineWidth=2;ctx.beginPath();ctx.quadraticCurveTo(-13,-13,-3,-17);ctx.stroke();
  ctx.fillStyle="#f47b55";ctx.strokeStyle="#303047";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-13,-17);ctx.quadraticCurveTo(-26,-34,-21,-39);ctx.quadraticCurveTo(-5,-34,-2,-20);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle="#f1b76d";ctx.beginPath();ctx.moveTo(10,-20);ctx.quadraticCurveTo(18,-34,23,-31);ctx.quadraticCurveTo(25,-18,14,-12);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle="#fff0cf";ctx.beginPath();ctx.ellipse(-7,-3,5,7,0,0,Math.PI*2);ctx.ellipse(9,-3,5,7,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#2b2b40";ctx.beginPath();ctx.arc(-6,-2,2.5,0,Math.PI*2);ctx.arc(10,-2,2.5,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#3a3046";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-2,10);ctx.quadraticCurveTo(3,14,8,9);ctx.stroke();
  if(attackTime>0){ctx.strokeStyle="#fff0b3";ctx.lineWidth=5;ctx.beginPath();ctx.arc(20,2,35,-1.15,.78);ctx.stroke();ctx.strokeStyle="#f47b55";ctx.lineWidth=2;ctx.beginPath();ctx.arc(20,2,41,-1.05,.55);ctx.stroke()}
  ctx.restore();
}
function drawParticles(){
  for(const q of particles){ctx.globalAlpha=clamp(q.life/q.max,0,1);ctx.fillStyle=q.color;ctx.beginPath();ctx.arc(q.x,q.y,q.size,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
}
function drawVignette(){
  const g=ctx.createRadialGradient(W/2,H/2,H*.18,W/2,H/2,H*.78);g.addColorStop(0,"#16132700");g.addColorStop(1,"#1d193555");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
}
function drawHearts(){
  ctx.save();ctx.translate(22,24);
  for(let i=0;i<5;i++){
    ctx.globalAlpha=i<player.hp?1:.25;ctx.fillStyle=i<player.hp?"#ff9b82":"#51435a";
    ctx.beginPath();ctx.moveTo(i*27,5);ctx.bezierCurveTo(i*27-13,-5,i*27-23,13,i*27,27);ctx.bezierCurveTo(i*27+23,13,i*27+13,-5,i*27,5);ctx.fill();ctx.strokeStyle="#30283f";ctx.lineWidth=2;ctx.stroke();
  }
  ctx.restore();ctx.globalAlpha=1;
}
function loop(t){
  if(!started)return;const dt=Math.min((t-last)/1000,.033);last=t;update(dt);
  if(shake>0){ctx.save();ctx.translate(rnd(-shake,shake),rnd(-shake,shake));draw();ctx.restore()}else draw();
  if(!won)requestAnimationFrame(loop);
}
draw();
if("serviceWorker"in navigator&&location.protocol!=="file:")addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
