// Applied only to the Pages copy before precache.py hashes it.
const fs = require("node:fs");
const {execFileSync}=require("node:child_process");
const {join} = require("node:path");
module.exports = function prepare(root) {
const read = file => fs.readFileSync(join(root,file),"utf8").replaceAll("\r\n","\n");
const save = (file,data) => fs.writeFileSync(join(root,file),data);
const html = read("index.html");
const main = html.match(/src="\.\/(build\/main-[\w-]+\.js)"/)?.[1];
if (!main || !html.includes('data-game-mode="standalone"')) throw Error("Missing standalone entry");
let m = read(main);
function sub(a,b) {
  if (m.split(a).length !== 2) throw Error("Solo Pages: upstream changed near "+a.slice(0,90));
  m=m.replace(a,()=>b);
}
function section(from,to,replacement) {
  const start=m.indexOf(from),end=m.indexOf(to,start+from.length);
  if(start<0||end<0||end-start>13000)throw Error("Unexpected solo section: "+from);
  sub(m.slice(start,end),replacement);
}
// Keep the expedition picker, saved difficulty and in-battle cycle in sync.
const paces = JSON.stringify([1,2,3,4,5]);
sub("const hh=[1,2,3];","const hh="+paces+";");
const controls = "standalone-battle-controls.js";
const battle = read(controls), speedList = "const SPEEDS = [1, 2, 3];";
if(battle.split(speedList).length!==2)throw Error("Solo Pages: battle speeds changed");
save(controls,battle.replace(speedList,"const SPEEDS = "+paces+";"));
sub('const G7=[','const G7=[{id:"solo",label:"倍率"},');
// The normal budget is derived, not saved. Keep actual costs for reset,
// level-up rewards and random allocation. DI still clamps each stat on load.
sub('function LG(a,e){', `function soloStatLeft(level,stats){
  const left=_r(level,stats);
  return isStandaloneGame()?Math.max(100,left):left;
}
function soloCanRaise(level,stats,key){
  return isStandaloneGame()?stats[key]<ul&&soloStatLeft(level,stats)>=lw(stats[key]):bu(level,stats,key);
}
function LG(a,e){`);
for(const [before,after] of [
  ['B=_r(1,h);Ve("cc-stat-left")','B=soloStatLeft(1,h);Ve("cc-stat-left")'],
  ['bu(1,h,z)?','soloCanRaise(1,h,z)?'],
  ['bu(1,h,Y):','soloCanRaise(1,h,Y):'],
  ['const de=_r(t.level,t.stats);','const de=soloStatLeft(t.level,t.stats);'],
  ['X=_r(t.level,t.stats);Se("cp-prim-left")','X=soloStatLeft(t.level,t.stats);Se("cp-prim-left")'],
  ['bu(t.level,t.stats,I)','soloCanRaise(t.level,t.stats,I)'],
  ['bu(t.level,t.stats,de)','soloCanRaise(t.level,t.stats,de)'],
  ['_r(e.level,e.stats)<0&&(e.stats=zi())','soloStatLeft(e.level,e.stats)<0&&(e.stats=zi())'],
  ['&&_r(a.level,s)>=0?a.stats=s','&&soloStatLeft(a.level,s)>=0?a.stats=s']
])sub(before,after);
// Apply the floor only to an existing local roster. A blank device must still
// look empty to cloud sync. Reads by themselves never trigger a new revision.
sub('function Pt(){var t;const a=Lw(xa(Ir));',
    `function soloKafra(value){
  if(value>=1000000||!isStandaloneGame()||xa(Ir)!==Ir||!Tn().length)return value;
  return 1000000;
}
function Pt(){var t;const a=Lw(xa(Ir));`);
sub('kafra:a.kafra??0,materials:a.materials','kafra:soloKafra(a.kafra??0),materials:a.materials');
sub('return jw(xa(Ir),e),sd(Tn()),e}', 'return jw(xa(Ir),e),sd(Tn()),e.kafra=soloKafra(e.kafra),e}');
// Revive and tower reset compare the passed object to the saved balance.
sub('function Yo(a){KI(a.inventory),jw(xa(Ir),a)',
    'function Yo(a){a.kafra=soloKafra(a.kafra);KI(a.inventory),jw(xa(Ir),a)');
// Spendable feat points are derived. Keep actual achievements and ranks intact.
sub('function kb(a){return iC(a)-jI(a)}',
    'function kb(a){const left=iC(a)-jI(a);return isStandaloneGame()?Math.max(100,left):left}');
sub('<small>/ ${iC(f)}</small>', '<small>${isStandaloneGame()?"（自動補充至 100）":" / "+iC(f)}</small>');
sub('LA={sound:', 'LA={solo:[],sound:');
sub('if(ki==="sound")a.innerHTML','if(ki==="solo")showRates(a);else if(ki==="sound")a.innerHTML');
sub('W.recomputeStats();\n    if (glastExpedition','W.recomputeStats();\n    enableSolo(W,n,i,showGlastStory||showBiolabStory);\n    if (glastExpedition');
sub('const s=t*this.baseMult*eb(this.level,e);this.base+=s','const raw=t*this.baseMult*eb(this.level,e),s=raw*soloRate(this,"base");this.base+=s');
sub('o=s*NL*this.jobMult*(n<0?1:this.jobDecay**(n+1))','o=raw*NL*this.jobMult*(n<0?1:this.jobDecay**(n+1))*soloRate(this,"job")');
sub('gainExp(e){this.exp+=e*','gainExp(e){this.exp+=e*soloRate(this,"run")*');
sub('case"zeny":this.zeny+=e.value','case"zeny":this.zeny+=soloRate(this,"zeny")===1?e.value:Math.round(e.value*soloRate(this,"zeny"))');
sub('o&&ge()<u&&(this.difficulty.easy','o&&ge()<u*soloRate(this,"card")&&(this.difficulty.easy');
sub('ge()<un(!!e.def.boss)*c&&','ge()<un(!!e.def.boss)*c*soloRate(this,"egg")&&');
sub('if (ge() < bossChance)', 'if (ge() < bossChance * soloRate(this,"boss"))');
sub('ry(id, rate, false) * multiplier * 2)', 'ry(id, rate, false) * multiplier * 2 * soloRate(this,"gear"))');
sub('for(let tier=0;tier<dropFloor;tier++)w[tier]=0;', 'for(let tier=0;tier<dropFloor;tier++)w[tier]=0;\n  w[5]*=soloRate(this,"relic");');

// Bosses bypass dropMonsterPickups. Keep one roll for regular and elite mobs.
sub('ge()<(e.elite?m7:p7)&&this.dropPickup("magnet",e.x+6,e.y-12,0)',
    'ge()<(this.coop?(e.elite?m7:p7):(e.elite?1:0.01))&&this.dropPickup("magnet",e.x+6,e.y-12,0)');
sub('if(e.def.boss){this.bossKills++,this.rareBossDown(e),',
    'if(e.def.boss){if(!this.coop)this.dropPickup("magnet",e.x+6,e.y-12,0);this.bossKills++,this.rareBossDown(e),');
// Use magnet speed at any distance. Leave paid chests on their original path.
sub('if(i.kind==="drop"){this.updateDrop(i,r,l,c,s,e);',
    'if(!t.dead&&!this.coop&&i.kind!=="chest"){i.magnet=true;i.vacuum=true;}if(i.kind==="drop"){this.updateDrop(i,r,l,c,s,e);');

// Filter only newly rolled loot. Never filter loaded saves or reroll low tiers.
sub('this.dropPickup("loot", enemy.x', 'if(quality>=4)this.dropPickup("loot", enemy.x');
sub('const quality=jk(roll(6),GS,minimumQuality,discovery/1e3,easy);',
    'const quality=jk(roll(6),GS,minimumQuality,discovery/1e3,easy);if(quality<4)return;');
sub('game.dropPickup("loot",boss.x+(ge()-.5)*70,boss.y+50+ge()*20,0,item,game.rollT3GearQuality(Fr),"maya");',
    'const x=boss.x+(ge()-.5)*70,y=boss.y+50+ge()*20,quality=game.rollT3GearQuality(Fr);if(quality<4)return;game.dropPickup("loot",x,y,0,item,quality,"maya");');
sub('const gear=(id,quality)=>game.collect({kind:"loot",ref:id,quality,src:"maya"}',
    'const gear=(id,quality)=>quality>=4&&game.collect({kind:"loot",ref:id,quality,src:"maya"}');

// Limit only loose stacks touched by a run reward, including resumed runs.
// Never trim cards on load, purchase, unsocket, import or cloud restore.
sub('for(const c of e.cards)a.cards[c]=(a.cards[c]??0)+1;',
    'for(const c of e.cards)a.cards[c]=Math.min(10,(a.cards[c]??0)+1);');

// Keep the original offline nest script and resume path. No event ticket,
// shared HP, score submissions or last-hit rewards.
sub("if(offline)installPartyInvitationHint();","");
sub("installPartyPickerTaps();","");
sub("function jc(town=false){town=town===true;", "function jc(town=false){town=false;");
sub("async function enterStandaloneSouthGate(characterId, onBack, options = {}) {",
    "async function enterStandaloneSouthGate(characterId, onBack, options = {}) { return onBack?.();");
sub("function launchGuildWar({session,build,create,quit,active,takeParty}) {",
    "function launchGuildWar({session,build,create,quit,active,takeParty}) { return;");
sub("const online=!!getParty;", "const online=false;");
sub(m.includes("const nestPid=online?worldBossPlayerId(ds):null;")
  ? "const nestPid=online?worldBossPlayerId(ds):null;"
  : "const nestPid=online?worldBossPlayerId():null;", "");
section("  const checking=S(\"Consultando…", "  const nestCard=", '  const gateOnly="單人挑戰";\n');
section("  let refreshTimer,requestId=0;", "  const detail=g(\"sd-detail\"),", `
  const cancelNest=()=>{};
  const showAntNest=()=>{
    const nest=pt[ANT_NEST_STAGE];
    const panel=g("sd-detail");
    panel.innerHTML='<div class="stg-banner" style="--art:url('+menuBanner("ant_hell")+')"><span class="stg-banner-state"></span><div class="stg-banner-text"><b>'+antTitle+'</b><small>蟻后 Maya</small></div></div>'+
      sec("挑戰規則","<p>守住蟻群的攻勢，迎戰蟻后。蟻后預計在第 "+Math.round(nest.bosses[0].t/60)+" 分鐘現身。可使用自訂倍率，進度只保存在此瀏覽器。</p>")+
      sec(d("Jefes"),'<div class="stg-bosses">'+nest.bosses.map(boss).join("")+'</div>');
    goButton.textContent="出發";
    setNestState("單人挑戰",true);
  };
`);
section("  const say=html=>qe(antTitle,", "  const card=()=>g(\"sd-list\")", `
  goButton.onclick=()=>{
    if(goButton.disabled)return;
    disarmWorldBossRun();close();
    if(chosen===ANT_NEST_STAGE)return go(a,ANT_NEST_STAGE);
    OT({...Nr(),bank});go(a,Ou);
  };
`);
sub("const worldRun=e===ANT_NEST_STAGE&&!t&&worldBossRunArmed();","const worldRun=e===ANT_NEST_STAGE&&!t;");
sub("async function YV(a,e,t=Nr(),s=\"prontera\",n=null,o=1,i=null,r=null,l=null){",
    "async function YV(a,e,t=Nr(),s=\"prontera\",n=null,o=1,i=null,r=null,l=null){if(n)return;");
const bridge=require("./workshop-bind.cjs")({read,save,sub,main,source:m});
save(main,bridge+'import {enableSolo,soloRate,showRates} from "../extensions/solo/rates.js";\n'+m);
const rates=read("extensions/solo/rates.js");
if(rates.split("enabled.add(game.charExp);").length!==2)throw Error("Workshop: solo mode guard changed");
save("extensions/solo/rates.js",rates.replace("enabled.add(game.charExp);","enabled.add(game.charExp);return true;"));
m=read("save-transfer.js");
sub('import {installCloudSave} from "./cloud-save.js";','import {configureWorkshop} from "./extensions/solo/workshop.js";');
section("  void installCloudSave({","  const codeActions =", `  const importedKey="private-solo.import-pending";
  window.addEventListener("ro-local-save-replaced",()=>localStorage.setItem(importedKey,"1"));
  configureWorkshop(async (next,commit)=>{
    if(writing||!isSelecting()||!canRestore())throw Error("目前無法寫入，請返回選角畫面。");
    writing=true;
    try{
      const before=readProgress(localStorage), record=snapshot(before,"manual");
      if(record.damaged)throw Error("存檔驗證失敗，已停止創造。");
      const candidate=makeSave(before);
      Object.assign(candidate.data,next);
      try{checkedSave(JSON.stringify(candidate))}
      catch{throw Error("存檔格式或容量超出限制，未新增道具。")}
      try{await saveHistory(record)}catch{throw Error("無法建立本機備份，請檢查儲存空間。")}
      const now=readProgress(localStorage);
      if(!isSelecting()||!canRestore()||before.size!==now.size||[...before].some(([k,v])=>now.get(k)!==v))
        throw Error("存檔已變更，請重新開啟工坊。");
      commit();
      window.dispatchEvent(new Event("solo-sync"));
    }finally{writing=false}
  });
  mountPrivateCloud({
    read:()=>makeSave(readProgress(localStorage)).data,
    validate:data=>checkedSave(JSON.stringify({format,version,exportedAt:new Date().toISOString(),data})),
    safe:()=>isSelecting()&&canRestore(),
    writing:()=>writing,
    checkpoint: checkpointRun,
    snapshot:()=>snapshot(readProgress(localStorage),"restore"),
    replace:data=>replaceProgress(localStorage,readProgress(localStorage),data),
    refresh,
    imported:()=>!!localStorage.getItem(importedKey),
    clearImport:()=>localStorage.removeItem(importedKey)
  });
`);
save("save-transfer.js",'import {mountPrivateCloud} from "./extensions/solo/private-cloud.js";\n'+m);
const cfg=JSON.parse(read("extensions/solo/firebase-config.json"));
let connections="",frames="'none'";
if(Object.keys(cfg).length){
  if(!["projectId","apiKey","authDomain","appId","databaseURL"].every(k=>typeof cfg[k]==="string"&&cfg[k])||
     !/^[a-z0-9-]+$/.test(cfg.projectId)||cfg.authDomain!==cfg.projectId+".firebaseapp.com"||
     !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)?\.(?:firebaseio\.com|firebasedatabase\.app)$/.test(cfg.databaseURL)||
     Object.keys(cfg).some(k=>!["apiKey","appId","projectId","authDomain","databaseURL","messagingSenderId","storageBucket","measurementId"].includes(k)))
    throw Error("Check public Firebase Web configuration");
  frames="https://"+cfg.authDomain;
  connections=[frames,cfg.databaseURL,"https://www.gstatic.com","https://identitytoolkit.googleapis.com","https://securetoken.googleapis.com","https://apis.google.com","https://accounts.google.com"].join(" ");
}
save("extensions/local.js","export const localExtensions = [];\n");
for(const name of ["cloud-save","standalone-party","standalone-town"])save(name+"-config.json",'{"enabled":false}\n');
m=html.replace(/.*(?:fonts\.g|modulepreload.*href="\.\/cloud-save\.js").*\n/g,"");
sub("<html ","<html data-private-solo ");
sub('<div id="save-code-actions"', '<button class="ro-btn small" id="solo-forge" disabled type="button">道具創造</button><div id="save-code-actions"');
sub("</head>",'<link rel="stylesheet" href="./extensions/solo/workshop.css"></head>');
sub("<head>",`<head>
    <meta http-equiv="Content-Security-Policy" content="connect-src 'self' blob: data: ${connections}; frame-src ${frames}; form-action 'none'; worker-src 'self' blob:">
    <link rel="stylesheet" href="./extensions/solo/solo.css">`);
save("index.html",m);
// Refuse publication on broken module syntax.
for(const file of [main,"save-transfer.js","extensions/solo/rates.js","extensions/solo/sync-core.js","extensions/solo/private-cloud.js","extensions/solo/workshop.js","standalone-skill-jewels.js"])
  execFileSync(process.execPath,["--check",join(root,file)]);
execFileSync(process.execPath,[join(root,"extensions/solo/verify.mjs")],{stdio:"inherit"});
if(process.env.GITHUB_ACTIONS==="true"||process.env.RO_TEST_WORKSHOP==="1"){
  execFileSync(process.execPath,[join(process.cwd(),"scripts/verify-workshop.mjs"),root],{stdio:"inherit",timeout:150000});
}
};
