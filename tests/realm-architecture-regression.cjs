// Validate the shared, visual-only architectural data and geometry calculations.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
let prev;
for(const file of ['index.html','Avalon-VR.html']){
 const src=[...fs.readFileSync(path.resolve(__dirname,'..',file),'utf8').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
 new vm.Script(src,{filename:file});
 const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
 const art=part('const realmArt=','let realmNormals=')+part('function artHash','function normalTexture')+part('function corridorAxis','function vaults');
 if(prev)assert.equal(art,prev,'both builds use the same architectural definitions');prev=art;
 vm.runInNewContext('let level=1;'+art+`
 const check=(v,m)=>{if(!v)throw Error(m)};
 check(realmArt.length===10,'ten profiles');
 check(new Set(realmArt.map(a=>a.style)).size===10,'unique architectural styles');
 check(new Set(realmArt.map(a=>a.motif)).size===10,'unique environmental motifs');
 const c=6*19+9;
 check(corridorAxis(c,new Set([c,c-19,c+19]))===0,'north-south');
 check(corridorAxis(c,new Set([c,c-1,c+1]))===1,'east-west');
 for(const cells of [[c,c+1,c-19],[c,c+1,c-1,c-19],[c,c+1]])check(corridorAxis(c,new Set(cells))===-1,'junctions and dead ends remain clear');
 for(level=1;level<=10;level++){
  const a=realmArt[level-1];check(a.profile.length===8,'profile segments');
  for(let i=0;i<247;i++){
   const p=realmProfile(a,i);check(p.every(y=>Number.isFinite(y)&&y>=1.24&&y<=1.69),'clearance and ceiling range');
   check(p.every(y=>y-.075>=1.16),'arch underside clearance');
   check(artHash(i,2)===artHash(i,2),'deterministic art placement');
   check(artHash(i,2)>=0&&artHash(i,2)<1,'hash range');
   for(let axis of [0,1]){
    const v=ceilingPoint(i,axis,0,1.6,.5);
    check(v[1]===1.6,'vertical height unchanged');
    const u=i%19+.5,z=-Math.floor(i/19)-.5;
    check(axis===0?v[0]===u&&v[2]===z+.5:v[0]===u+.5&&v[2]===z,'correct tile orientation')
   }
  }
 }
 `);
 assert(!/\brandom\s*\(/.test(part('const realmArt=','function dressStone')),'art must not use gameplay RNG');
 assert(src.includes("const detailed=!vrStarting&&!graphicsLost&&(immersive?vrPresented&&vrPrefs.quality==='High':mode!=='intro')"),'normal maps gated by VR readiness and quality');
 assert(src.includes('releaseRealmNormals();\n for(let n'),'normal texture lifecycle on rebuild');
 console.log('PASS '+file+': ten unique profiles/motifs, clear corridors, deterministic art, correct orientations, safe ceiling heights and VR quality gating');
}
