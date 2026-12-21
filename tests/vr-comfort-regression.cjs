// Standalone deterministic checks of the shipped VR preference and tracking code.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let previous;
for(const name of ['index.html','Avalon-VR.html']){
 const html=fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
 const src=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
 new vm.Script(src,{filename:name});
 const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
 const logic=part('const comfortPresets=','let vrPrefs=')+part('function xy(','function draw(');
 if(previous)assert.equal(logic,previous,'both game editions share comfort logic');previous=logic;
 vm.runInNewContext('const point=i=>[i*60,0];'+logic+`
 function ok(v,msg){if(!v)throw Error(msg)}
 function close(a,b){ok(Math.abs(a-b)<1e-8,a+' != '+b)}
 const base=normalizeComfort(null);ok(presetName(base)==='Comfortable','fresh preset');ok(base.snapAngle===30&&base.motion==='snap','safe defaults');
 const old=normalizeComfort({motion:'smooth',turn:'smooth',speed:120});ok(presetName(old)==='Balanced'&&old.speed===45,'legacy smooth choices migrate');
 const mixed=normalizeComfort({motion:'snap',turn:'smooth'});ok(mixed.motion==='snap'&&mixed.turn==='smooth','mixed choices retained');
 const saved=normalizeComfort({version:2,motion:'smooth',turn:'snap',snapAngle:15,moveSpeed:650,speed:30,vignette:0,quality:'High'});ok(saved.snapAngle===15&&saved.moveSpeed===650&&saved.vignette===0&&saved.speed===30,'custom saved values preserved');
 const invalid=normalizeComfort({version:2,moveSpeed:0,speed:NaN,snapAngle:360,motion:'bad',quality:'bad'});ok(invalid.moveSpeed===1000&&invalid.speed===45&&invalid.snapAngle===30&&invalid.quality==='Performance','reject invalid values');
 for(const p of Object.values(comfortPresets))ok(vrOptions.every(([,k,v])=>v.includes(p[k])),'valid preset');
 close(vrTimeScale(base,null),1);close(vrTimeScale(old,null),420/850);
 close(vrTimeScale(old,{ease:true,pace:1200}),420/1200);close(vrTimeScale(old,{ease:false}),1);
 let last=-1;for(let i=0;i<=420;i++){const f=xy(0,{to:1,elapsed:i,ms:420,ease:true})[0];ok(f>=last,'monotonic movement');last=f}
 close(last,60);close(xy(0,{to:1,elapsed:210,ms:420,ease:true})[0],30);ok(xy(0,{to:1,elapsed:10,ms:420,ease:true})[0]<60*10/420,'gradual acceleration');
 close(xy(0,{to:1,elapsed:10,ms:420})[0],60*10/420);
 let speed=0;for(let i=0;i<60;i++){speed=turnVelocity(speed,1,45,1/60);ok(speed<=45,'turn speed cap')}close(speed,45);
 for(let i=0;i<60;i++)speed=turnVelocity(speed,0,45,1/60);close(speed,0);close(turnVelocity(0,.24,90,.05),0);ok(turnVelocity(0,1,90,.05)<90,'ease into turn');
 const local={x:.3,y:.7,z:-.15};
 const head=(r,p)=>{const v=rotateXZ(p.x,p.z,r.angle);return{x:r.x+v.x,y:r.y+p.y,z:r.z+v.z}};
 let rig=comfortRig(null,local,.6,8.5,-4.5,Math.PI/2);
 let h=head(rig,local);close(h.x,8.5);close(h.z,-4.5);close(h.y,.72);
 const leaned={x:.4,y:.75,z:-.1};rig=comfortRig(rig.state,leaned,.8,8.5,-4.5,Math.PI/2);let before=head(rig,leaned);close(before.y,.77);
 rig=comfortRig(rig.state,leaned,.8,8.5,-4.5,Math.PI);h=head(rig,leaned);close(h.x,before.x);close(h.z,before.z);close(h.y,before.y);
 rig=comfortRig(rig.state,leaned,.8,9.5,-4.5,Math.PI);h=head(rig,leaned);close(h.x,before.x+1);close(h.z,before.z);
 rig=comfortRig(null,leaned,.8,2.5,-1.5,0);h=head(rig,leaned);close(h.x,2.5);close(h.z,-1.5);close(h.y,.72);
 `);
 const track=part('function track(){','function paintVignette');
 assert(!/c\.(position|rotationQuaternion)\.(set|copy|add|multiply)/.test(track),'tracking must not overwrite XR camera');
 assert(src.includes('xr.camera.parent=vrRoot'));
 assert(src.includes('n!==vrRoot')&&src.includes('m!==vignetteMesh?.material'),'level transitions preserve XR rig');
 assert(src.includes('settingsItems().length')&&src.includes('rows.slice(page*6,page*6+6)'),'controller menu supports every setting');
 console.log('PASS '+name+': preferences, timing, motion ramp, turn limits, tracked head pivot, level rig preservation, paged settings, script syntax');
}
