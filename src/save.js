const DEFAULT={version:1,played:false,completed:false,shards:0,bestShards:0,checkpoint:100,checkpoints:[],collected:[],defeated:0,bounce:false,bossDefeated:false,upgrades:{heart:false,blade:false,magnet:false}};
const DEFAULT_SETTINGS={sfx:true,music:true,shake:true,reducedParticles:false};
function copy(value){return JSON.parse(JSON.stringify(value))}
export class SaveSystem{
 constructor(){this.data=this.read();this.settings={...DEFAULT_SETTINGS,...this.readSettings()}}
 read(){
  try{const raw=JSON.parse(localStorage.getItem("oddora-save")||"null");if(!raw||raw.version!==1)return copy(DEFAULT);return{...copy(DEFAULT),...raw,upgrades:{...DEFAULT.upgrades,...raw.upgrades},checkpoints:Array.isArray(raw.checkpoints)?raw.checkpoints:[],collected:Array.isArray(raw.collected)?raw.collected:[]}}
  catch{return copy(DEFAULT)}
 }
 readSettings(){try{return JSON.parse(localStorage.getItem("oddora-settings")||"{}")}catch{return{}}}
 write(){try{localStorage.setItem("oddora-save",JSON.stringify(this.data))}catch{}}
 writeSettings(){try{localStorage.setItem("oddora-settings",JSON.stringify(this.settings))}catch{}}
 newRun(){this.data.played=true;this.data.completed=false;this.data.checkpoint=100;this.data.checkpoints=[];this.data.collected=[];this.data.bounce=false;this.data.bossDefeated=false;this.data.defeated=0;this.write()}
}