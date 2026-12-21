// Test the exact shipped recovery functions without a headset or a browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
async function main(){
 let previous;
 for(const name of ['index.html','Avalon-VR.html']){
  const s=[...fs.readFileSync(path.resolve(__dirname,'..',name),'utf8').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
  new vm.Script(s,{filename:name});
  const core=s.slice(s.indexOf('function xrDelay('),s.indexOf('function xrRenderTarget('));
  if(previous)assert.equal(core,previous);previous=core;
  const run=vm.runInNewContext(core+';recoverXRLayer',{setTimeout,clearTimeout,performance});
  const session=()=>{let listeners=new Map();return {addEventListener(k,fn){listeners.set(k,fn)},removeEventListener(k){listeners.delete(k)},end(){listeners.get('end')?.()},listeners}};
  let clock=0,epoch=0,lost=false,engineReady=true,calls=0,constructed=0,active=session();
  const gl={isContextLost:()=>lost,async makeXRCompatible(){calls++;if(calls===1){lost=true;engineReady=false;epoch++;throw Error('context lost')}}};
  const opts={antialias:false,framebufferScaleFactor:.8};
  const result=await run(gl,active,opts,{now:()=>clock,sleep:async ms=>{clock+=ms;if(clock>=135)lost=false;if(clock>=180)engineReady=true},ready:()=>engineReady,epoch:()=>epoch,
   layer:(s,g,o)=>{assert.equal(s,active);assert.equal(g,gl);assert.equal(o,opts);assert(!lost&&engineReady);constructed++;return 'layer'}});
  assert.equal(result,'layer');assert.equal(calls,2);assert.equal(constructed,1);assert.equal(active.listeners.size,0);
  // A race during layer creation must not abort the granted session if recovery is possible.
  clock=0;calls=0;constructed=0;lost=false;engineReady=true;active=session();
  gl.makeXRCompatible=async()=>{calls++};
  await run(gl,active,opts,{now:()=>clock,sleep:async ms=>{clock+=ms;if(clock>=100){lost=false;engineReady=true}},ready:()=>engineReady,epoch:()=>epoch,layer:()=>{if(++constructed===1){lost=true;engineReady=false;epoch++;throw Error('Cannot create an XRWebGLLayer with a lost WebGL context')}return 'recovered'}});
  assert.equal(constructed,2);assert.equal(calls,2);assert.equal(active.listeners.size,0);
  // Permission and other unrelated errors propagate immediately; no repeated session requests.
  calls=0;gl.makeXRCompatible=async()=>{calls++;throw Error('NotAllowedError: denied')};active=session();
  await assert.rejects(run(gl,active,opts,{layer:()=>{throw Error('unexpected layer')}}),/denied/);assert.equal(calls,1);
  // A closed session or unrecoverable GPU context must stop with an actionable error.
  clock=0;lost=true;active=session();
  await assert.rejects(run(gl,active,opts,{now:()=>clock,sleep:async ms=>{clock+=ms;if(clock>90)active.end()},layer:()=>{throw Error('unexpected layer')}}),/closed/);
  clock=0;active=session();
  await assert.rejects(run(gl,active,opts,{now:()=>clock,sleep:async ms=>{clock+=ms},layer:()=>{throw Error('unexpected layer')}}),/did not recover/);assert.equal(active.listeners.size,0);
  assert(s.includes('xrCompatible:xrCapable'));assert(s.includes("await xr.enterXRAsync('immersive-vr','local-floor',xrTarget)"));assert(s.includes('engine.onContextRestoredObservable.add'));assert(s.includes('if(busy||immersive)return;if(document.hidden)'));
  console.log('PASS '+name+': recovery waits for browser and Babylon, retries same session, handles layer race, stops on permission denial, closed session and timeout');
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
