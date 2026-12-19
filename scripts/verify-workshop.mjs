// Run with Node 24 and Chrome. Serve only the prepared copy on a random
// loopback port. The probe is appended to the HTTP response, never the artifact.
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {mkdtempSync,readFileSync,createReadStream,statSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join,sep,extname} from "node:path";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";

const root=resolve(process.argv[2]), token=randomUUID();
const profile=mkdtempSync(join(tmpdir(),"ro-workshop-test-"));
const mime={".js":"text/javascript",".html":"text/html",".json":"application/json",".css":"text/css",".wasm":"application/wasm",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".ogg":"audio/ogg",".mp3":"audio/mpeg",".woff2":"font/woff2"};
const result=Promise.withResolvers();
const server=createServer((req,res)=>{
  try {
    if(req.headers.host!==server.address().address+":"+server.address().port)throw Error();
    const path=new URL(req.url,"http://127.0.0.1").pathname;
    if(path==="/"+token&&req.method==="POST"){
      let msg="";req.on("data",b=>{if(msg.length<1024)msg+=b});
      req.on("end",()=>{res.end();if(msg==="PASS")result.resolve();else result.reject(Error(msg))});
      return;
    }
    const file=resolve(root,"."+decodeURIComponent(path==="/" ? "/index.html" : path));
    if(req.method!=="GET"||!file.startsWith(root+sep)||!statSync(file).isFile())throw Error();
    res.setHeader("Content-Type",mime[extname(file)]||"application/octet-stream");
    if(/^\/build\/main-[\w-]+\.js$/.test(path)){
      res.end(readFileSync(file,"utf8")+"\n;("+smoke.toString()+")("+JSON.stringify(token)+");");
    }else createReadStream(file).on("error",()=>res.destroy()).pipe(res);
  }catch{res.writeHead(404).end()}
});

async function smoke(token){
  const check=(condition,message)=>{if(!condition)throw Error(message)};
  const q=s=>document.querySelector(s);
  const wait=async(test,msg)=>{
    for(let n=0;n<600;n++){if(test())return;await new Promise(r=>setTimeout(r,100))}
    throw Error(msg);
  };
  let status="PASS";
  try{
    await wait(()=>q("#sp-play")&&!q("#sp-play").disabled,"game startup");
    const id="forge-test";
    const seed=()=>{io({...OI("swordsman"),id,name:"Test",slot:0,job:"swordsman",look:{gender:"m",hair:1,hairColor:0,cloth:0},record:II(),createdAt:Date.now(),level:1,jobLevel:1});js()};
    if(!sessionStorage.forgeSeed){
      q("#sp-play").click();
      await wait(()=>q("#solo-forge")?.onclick,"workshop entry");
      seed();sessionStorage.forgeSeed="1";location.reload();return;
    }
    q("#sp-play").click();
    await wait(()=>q("#solo-forge")?.onclick&&!q("#solo-forge").disabled,"character selector");
    const g=forgeGame(),hero=st(id),before=K5(hero);
    check(g.skills().length&&g.tiers.length&&g.qualities.length>=6&&Object.keys(g.secondary).length,"database");
    const lib=await import("../extensions/solo/workshop.js");
    for(const def of Object.values(g.equipment)){
      for(const [quality] of g.qualities.entries()){
        const item=lib.makeGear(g,{id:def.id},{quality,tier:g.tiers.at(-1).tier,
          refine:g.maxRefine,cards:[],jewels:[],mods:[]});
        check(g.gearTip(item,"",hero)&&Number.isFinite(Kd(item)),"equipment "+def.id);
      }
    }
    for(const key of Object.keys(g.cards))check(g.cardTip(Number(key)),"card "+key);
    for(const supply of Object.values(g.supplies)){
      check(Number.isFinite(supply.range[1])&&g.supplyEffect(supply,supply.range[1]),"supply "+supply.id);
    }
    const target=Object.values(g.equipment).find(d=>!d.starter&&d.slot==="weapon"&&g.compatible(hero,d));
    q("#solo-forge").click();
    const change=(node,value,kind="change")=>{node.value=value;node.dispatchEvent(new Event(kind,{bubbles:true}))};
    change(q("#f-query"),target.id,"input");
    change(q('[aria-label="品質"]'),5);
    change(q('[aria-label="階級"]'),g.tiers.at(-1).tier);
    change(q("#f-refine"),g.maxRefine,"input");
    q("#f-options .f-bar button").click();
    change(q(".f-mods input"),37,"input");
    q("#f-options .f-bar button").click();
    const reach=q('[aria-label="詞綴 2"]');
    const opt=[...reach.options].find(o=>o.textContent==="近戰攻擊範圍");
    check(opt,"missing melee reach option");
    change(reach,opt.value);
    change(q('[aria-label="詞綴數值 2"]'),50,"input");
    check(q(".f-compare")?.textContent.includes("近戰攻擊範圍"),"reach preview");
    const card=q('[aria-label="卡槽 1"]'),gem=q('[aria-label="寶石槽 1"]');
    change(card,card.options[1].value);change(gem,gem.options[1].value);
    check(!q("#f-create").disabled,"preview or schema");
    q("#f-create").click();
    await wait(()=>q("#f-status").textContent.startsWith("已創造"),"save validation");
    const user=st(id),piece=user.inventory.at(-1);
    check(piece.itemId===target.id&&piece.affixes[0].value===37&&piece.cards[0]&&piece.jewels[0],"inventory");
    check(X5(user,piece.uid),"equip");
    const after=K5(user),mods=piece.affixes;
    check(mods[1].stat==="reach"&&mods[1].value===0.5,"reach percentage");
    piece.affixes=mods.slice(0,1);
    const withoutReach=K5(user);
    check(after.reachMult>withoutReach.reachMult&&after.areaMult===withoutReach.areaMult,"melee reach isolation");
    piece.affixes=[];
    check(after.str>K5(user).str&&Number.isFinite(before.maxHp),"affix not applied");
    piece.affixes=mods;
    hI(user,"weapon");check(!Jn(user,piece.uid),"unequip");
  }catch(e){status=String(e.stack||e).slice(0,700)}
  await fetch("/"+token,{method:"POST",body:status});
}
server.listen(0,"127.0.0.1");await once(server,"listening");
const chrome=process.env.CHROME_BIN||(process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":"google-chrome");
const browser=spawn(chrome,["--headless","--disable-background-networking","--no-first-run","--no-default-browser-check","--enable-unsafe-swiftshader","--mute-audio","--user-data-dir="+profile,"http://127.0.0.1:"+server.address().port+"/"],{windowsHide:true,stdio:"ignore"});
const exited=once(browser,"exit").catch(()=>{});
browser.on("error",e=>result.reject(e));
browser.on("exit",()=>result.reject(Error("Chrome exited before workshop test completed")));
const timer=setTimeout(()=>result.reject(Error("Workshop test timed out")),135000);
try{await result.promise;console.log("Workshop browser checks passed.")}
finally{
  clearTimeout(timer);browser.kill();server.close();server.closeAllConnections();
  await Promise.race([exited,delay(1500)]);
  // Only the private temporary profile created above.
  try{rmSync(profile,{recursive:true,force:true,maxRetries:4})}catch{console.warn("Temporary browser profile in "+profile)}
}
