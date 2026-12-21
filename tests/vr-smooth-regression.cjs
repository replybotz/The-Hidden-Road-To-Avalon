// Deterministic continuous VR movement/HUD tests against the shipped code.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
let previous;
for(const name of ['index.html','Avalon-VR.html']){
 const html=fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
 const src=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
 const part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)};
 const logic=part('function xy(','const keys=')+part('function canVRContinue(','function pads(){')+
  part('function vrTimeScale(','function turnVelocity(')+part('function guide(){','const helpDialog=');
 if(previous)assert.equal(logic,previous,'both editions share continuous movement and HUD logic');previous=logic;
 const stub=`
 const compass=[-19,1,19,-1],point=i=>[(i%19)*60+30,(i/19|0)*60+30];
 const close=(a,b,m)=>{if(Math.abs(a-b)>1e-7)throw Error(m+': '+a+' != '+b)};
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const row=6*19,radar={classList:{contains:()=>false,remove(){}}},elements=new Map();
 const $=k=>{if(!elements.has(k))elements.set(k,{textContent:''});return elements.get(k)};
 let hero=row+1,free,key,gate,loot,pits,foes,walk,held,queued,turn,pendingTurn=0,repeatAfter=0,heading=1,face,clock,yaw=0,started=true,spell=-1,remaining=0,bag=[],scrollCell=null,scrollKind=0,mode='play',gold=0;
 let viewMap=false,immersive=true,vrWalkDirection=1,vrPrefs={motion:'smooth',moveSpeed:850},scent=[],steps=0,lives=3;
 let ledger={coins:0},lastClock=0,alertUntil=0;
 const magicList=[['Veil']],stepSound=()=>steps++,wake=()=>{started=true},note=()=>{},chime=()=>{},hud=()=>{},spellStatus=()=>{},resetPower=()=>{},saveLedger=()=>{},surface=()=>{mode='arrival'},die=()=>{mode='lost'},encounter=()=>die(),decide=()=>{};
 const adjacent=i=>compass.map(d=>i+d).filter(j=>free.has(j));
 const rotateStep=()=>{},render3D=()=>{};
 let level=1,choice=0,settingsOpen=false,quitConfirm=false,menuChoice=0,prior='',lastPaint=0,now=0,uploads=0;
 const road=[['Stonehenge']],film={open:false},arsenal={open:false},performance={now:()=>now};
 const ctx={clearRect(){},fillRect(){},fillText(){},strokeRect(){},drawImage(){}};
 const canvasVR={getContext:()=>ctx,update:()=>uploads++};
 const board={setEnabled(){},scaling:{setAll(){}},position:{set(){}}};
 function reset(pace){
  hero=row+1;free=new Set(Array.from({length:17},(_,i)=>row+1+i));key=row+10;gate=row+16;loot=new Set([row+3,row+5]);pits=new Set;foes=[];walk=held=queued=turn=null;
  clock=0;mode='play';started=true;heading=1;gold=0;ledger.coins=0;scent=[];steps=0;vrWalkDirection=1;vrPrefs={motion:'smooth',moveSpeed:pace};
 }
 function frame(realDt){
  let dt=realDt*vrTimeScale(vrPrefs,walk);
  while(dt>0&&mode==='play'){const step=Math.min(8,dt);advance(step);dt-=step}
 }
 `;
 const cases=`
 for(const pace of [850,420]){
  reset(pace);check(beginVRStep(1),'start');
  let pos=xy(hero,walk)[0],boundaries=0,oldCell=hero;
  for(let i=0;hero<row+8&&i<1000;i++){
   const realDt=[1000/90,1000/72,17,9,22][i%5];frame(realDt);
   const next=xy(hero,walk)[0],movement=next-pos;
   check(movement>=0,'monotonic movement');
   if(i>25)close(movement,60/pace*realDt,'no artificial slowdown at a straight cell boundary');
   if(hero!==oldCell){boundaries++;check(!!walk,'next tile begins in the same simulation step');oldCell=hero}
   pos=next;
  }
  check(boundaries>=7,'multiple cell boundaries exercised');
  check(gold===100&&ledger.coins===100,'collect each gold exactly once');
  const stopAt=walk.to;vrWalkDirection=0;
  for(let i=0;i<200&&walk;i++)frame(13);
  check(hero===stopAt&&!walk,'release stops at next tile without starting another');
  check(beginVRStep(1),'restart after release');
  frame(10);check(walk.rate>0&&walk.rate<1,'restart accelerates from rest');
 }
 reset(420);free.delete(row+4);check(beginVRStep(1),'start toward wall');
 for(let i=0;i<300&&walk;i++)frame(11);
 check(hero===row+3&&!walk,'wall cannot be crossed while movement held');
 check(!beginVRStep(1),'blocked start');
 reset(420);key=row+2;gate=row+4;check(beginVRStep(1),'start toward key');
 for(let i=0;i<300&&mode==='play';i++)frame(11);
 check(!key&&mode==='arrival'&&hero===gate,'key collection and gate transition preserved');
 reset(420);gate=row+3;check(beginVRStep(1),'start toward locked gate');
 for(let i=0;i<300&&walk;i++)frame(11);
 check(hero===row+2&&key&&!walk,'locked gate stops continuous movement');
 // A stationary HUD need not upload a large texture at every cell or time tick.
 reset(420);prior='';uploads=0;guide();check(uploads===1,'initial HUD upload');
 hero+=1;now+=500;guide();check(uploads===1,'no update for cell/time change alone');
 $('footer').textContent='New warning';guide();check(uploads===2,'actual visible content refreshes immediately');
 now+=500;guide();check(uploads===2,'unchanged HUD remains cached');
 gold+=50;guide();check(uploads===3,'gold HUD refreshes');
 `;
 vm.runInNewContext(stub+logic+cases,{console},{filename:name+' smooth locomotion',timeout:15000});
 console.log('PASS '+name+': uninterrupted held motion at both speeds, release, wall/key/gate rules, compact HUD invalidation');
}
