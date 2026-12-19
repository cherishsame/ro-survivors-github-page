// This guard runs on the prepared Pages version, before the artifact is uploaded.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decide,digest,encode,decode,nextVersion} from "./sync-core.js";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const page=read("../../index.html");
assert.match(page,/data-private-solo/);
assert.match(page,/id="save-cloud"/);
assert.match(read("../../save-transfer.js"),/mountPrivateCloud\(\{/);
assert.doesNotMatch(read("../../save-transfer.js"),/installCloudSave/);
assert.doesNotMatch(read("../local.js"),/p2p/);
for(const id of ["cloud-save","standalone-town","standalone-party"])
  assert.equal(JSON.parse(read("../../"+id+"-config.json")).enabled,false);
const config=JSON.parse(read("firebase-config.json"));
// A missing or substituted project must not silently replace the working site.
assert.equal(config.projectId,"ro-solo");
assert.equal(config.databaseURL,"https://ro-solo-default-rtdb.asia-southeast1.firebasedatabase.app");
assert.equal(config.appId,"1:631210532552:web:e9181f79b20f0e517dcffd");
assert(config.apiKey && page.includes(config.databaseURL) && page.includes(config.authDomain));
const a={rev:1,hash:"a"},b={rev:2,hash:"b"};
assert.equal(decide("c",b,a,false),"conflict");
assert.equal(decide("a",b,a,false),"pull");
assert.equal(decide("c",a,a,false),"push");
assert.equal(decide("b",b,a,false),"equal");
assert.equal(decide("c",a,null,false),"conflict");
assert.equal(decide("c",a,null,true),"pull");
assert.equal(decide("c",null,a,false),"conflict");
assert.equal(decide("c",a,b,false),"conflict");
let state;
for(let i=1;i<=9;i++){
  const text=JSON.stringify({name:"劍士",i,rates:{job:5.5}});
  state=nextVersion(state,await digest(text),await encode(text));
  state.items[0].time=Date.now();
  assert.equal((await decode(state.items[0],v=>v)).i,i);
}
assert.deepEqual(state.items.map(v=>v.rev),[9,8,7,6,5,4]);
await assert.rejects(decode({...state.items[0],hash:"invalid"},v=>v));
console.log("Solo Pages checks passed.");

const {nextBattleSpeed}=await import("../../standalone-battle-controls.js");
assert.deepEqual([1,2,3,4,5].map(nextBattleSpeed),[2,3,4,5,1]);
const speedSource=read("../../"+page.match(/src="\.\/(build\/main-[\w-]+\.js)"/)[1]);
for(const pattern of ["const hh=[1,2,3,4,5];","hh.map(B=>","hh.includes(Number(t.pace))","qc = hh.includes(speed)","W.advance(u.deltaMS/1e3,qc)"])
  assert(speedSource.includes(pattern),"Check solo expedition speed: "+pattern);
