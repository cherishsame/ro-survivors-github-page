// Native account, pet and wardrobe records are the only persistent stores.
let transact;
export function configureWorkshop(fn){transact=fn}
const account="ro-survivors.account.v1", petKey="ro-survivors.pets.v1", costumeKey="ro-survivors.cosmetics.v1";
const stock=id=>"solo.run."+id;
const pack=(hero,id)=>"solo.pack."+hero+"."+id;
const requireValue=(ok,message)=>{if(!ok)throw Error(message)};
function number(value,min,max,label,integer=true){
  const n=Number(value);
  requireValue(String(value).trim()!==""&&Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n)),
    label+"請填入 "+min+"～"+max+(integer?" 的整數":" 的數值"));
  return n;
}
function amount(x){return x.range[1]}
export function workshopMaterials(g,counts,ores,parts){
  const ids=new Set([...ores,...parts,...Object.keys(g.items).map(Number),...Object.keys(g.supplies).map(stock)]);
  return [...ids].filter(id=>counts[id]>0);
}
export function useWorkshopSupplies(game,g,hero){
  const stash=g.read(), m=stash.materials, grants=[];
  const used=new Set(game.runItems.slots.keys());
  for(const x of Object.values(g.supplies)){
    const tag=pack(hero,x.id), key=stock(x.id);
    if(!m[tag]||!(m[key]>0)||used.has(x.slot))continue;
    used.add(x.slot);
    grants.push({slot:x.slot,item:x.id,quality:0,vals:[amount(x)]});
    delete m[tag];if(!--m[key])delete m[key];
  }
  if(!grants.length)return;
  g.write(stash);
  if(JSON.stringify(g.read().materials)!==JSON.stringify(m))return;
  for(const grant of grants)game.runItems.grant(grant);
  game.recomputeStats();
}

function stones(g){
  const all=[];
  function add(color,what,util){
    const values=g.jewelValues[util?"u:"+util:color==="r"?"dmg":what];
    if(!values)return;
    const jewel={color,what,util,quality:0};
    if(g.qualityOfKey(g.jewelKey(jewel)))all.push({jewel,values,name:g.jewelName(jewel)});
  }
  for(const [color,stats] of Object.entries(g.stones))for(const stat of stats)add(color,stat);
  for(const r of g.recipes.allRecipes()){
    if(r.dmg)add("r",r.what);
    for(const u of r.utils)add("y",r.what,u);
  }
  return all;
}

export function catalog(g,gemList){
  const rows=[], known=new Set();
  function add(type,id,name,icon,data={},alias=""){
    rows.push({type,id,name,icon,data,search:[type,id,name,alias].join(" ").toLowerCase()});
    if(typeof id==="number")known.add(id);
  }
  for(const x of Object.values(g.equipment).sort((a,b)=>Number(!!a.starter)-Number(!!b.starter))){
    const type=x.slot==="weapon"?"武器":x.slot==="acc"?"飾品":"防具";
    add(type,x.id,g.title(x.id),g.image(x.id),x,[g.items[x.id]?.name,g.slots.find(s=>s.gear===x.slot)?.name,...(x.jobs??[]).map(g.jobName)].join(" "));
  }
  for(const id of Object.keys(g.cards).map(Number))add("卡片",id,g.cardName(id),g.cardImage(id),g.cards[id]);
  for(const id of new Set(g.materials))add("材料",id,g.title(id),g.image(id));
  for(const x of Object.values(g.supplies)){
    add("局內道具",x.id,x.name,g.supplyImage(x),x,[x.icon,g.title(x.icon),g.supplySlots.find(s=>s.id===x.slot)?.name,"消耗品"].join(" "));
    known.add(x.icon);
  }
  for(const x of gemList)add("寶石",g.jewelKey(x.jewel),x.name,g.jewelImage(x.jewel),x);
  for(const x of g.pets){
    if(x.egg)add("寵物蛋",x.egg,g.title(x.egg),g.image(x.egg),x,g.petName(x.id));
    if(x.acc)add("寵物飾品",x.acc,g.title(x.acc),g.image(x.acc),x,g.petName(x.id));
  }
  for(const x of Object.values(g.costumes))add("外觀",x.id,g.title(x.id),g.image(x.id),x);
  for(const id of Object.keys(g.items).map(Number))if(!known.has(id))add("其他",id,g.title(id),g.image(id),g.items[id]);
  return rows;
}
function affixOptions(g){
  const effects=[];
  for(const stat of [...Object.keys(g.primary),...Object.keys(g.secondary),g.basic]){
    const value=g.secondary[stat]?.base??(stat===g.basic ? 0.1 : 1);
    const label=g.effects([{stat,value}])[0].text(1);
    const percent=label.includes("%");
    effects.push({stat,label:stat==="reach"?"近戰攻擊範圍":label.replace(/\+?[\d.,]+%?\s*/,"").trim()||stat,percent,initial:percent?value*100:value});
  }
  for(const skill of g.skills())if(skill.id&&skill.id!==g.basic)
    effects.push({stat:"skill",skill:skill.id,label:"技能傷害 · "+skill.name,percent:true,initial:10});
  return effects;
}
export function makeGear(g,row,config){
  const def=g.equipment[row.id],q=number(config.quality,0,g.qualities.length-1,"品質");
  const tier=number(config.tier,1,g.tiers.at(-1).tier,"階級");
  const refine=number(config.refine,0,g.maxRefine,"精煉");
  requireValue(g.tiers.some(t=>t.tier===tier),"階級不支援");
  const cards=Array.from({length:g.cardSlots(row.id,q)},(_,i)=>{
    const id=Number(config.cards[i]);
    if(!id)return null;
    requireValue(g.cards[id]?.compound===g.cardType(def.slot),"卡片部位不符");return id;
  });
  const jewels=Array.from({length:g.jewelSlots(tier,q)},(_,i)=>{
    const key=config.jewels[i];if(!key)return null;
    const stone=g.qualityOfKey(key);
    requireValue(stone&&g.jewelAllowed(stone.color,def.slot),"寶石部位不符");return key;
  });
  requireValue(config.mods.length<=32,"每件最多 32 條詞綴");
  const totals=new Map();
  const affixes=config.mods.map(({effect,input})=>{
    const {stat,percent,skill}=effect;
    const max=percent?500:10000;
    const n=number(input,0,max,"詞綴",false);
    const sum=(totals.get(skill||stat)??0)+n;
    requireValue(sum<=max,"相同類型詞綴合計上限為 "+max+(percent?"%":""));
    totals.set(skill||stat,sum);
    return {stat,value:n/(percent?100:1),...(skill?{skill}:{})};
  });
  requireValue(g.legal(affixes)&&g.effects(affixes).length===affixes.length,"詞綴與遊戲版本不相容");
  return {uid:"preview",itemId:row.id,quality:q,tier,refine,cards,jewels,affixes,isNew:true};
}
function bump(bag,key,count){
  const n=bag[key]??0;
  requireValue(Number.isSafeInteger(n)&&n>=0&&Number.isSafeInteger(n+count),"庫存數量超過限制");
  bag[key]=n+count;
}
export async function deliver(g,hero,row,design,count,action){
  requireValue(transact&&g.ready()&&g.character(hero.id),"請先選擇角色再開啟工坊");
  const {type,id,data:x}=row;
  const single=["寵物蛋","寵物飾品","外觀"].includes(type);
  count=number(count,1,single?1:design.gear?100:9999,"數量");
  const change={},stash=g.read();
  let apply,ok;
  if(type==="外觀"){
    requireValue(!g.owned().has(id),"已擁有此外觀");
    const old=JSON.parse(localStorage.getItem(costumeKey)||'{"owned":[],"worn":{}}');
    change[costumeKey]={...old,owned:[...old.owned,id]};
    apply=()=>g.unlock([id]);ok=()=>g.owned().has(id);
  }else if(type==="寵物蛋"||type==="寵物飾品"){
    const info=g.petData(),pet=info.pets[x.id];
    if(type==="寵物蛋"){
      requireValue(!pet,"已擁有這隻寵物");info.pets[x.id]={intimacy:g.intimacy,at:Date.now()};
    }else{
      requireValue(pet,"請先取得對應寵物");requireValue(!pet.acc,"已持有這件飾品");pet.acc=true;
    }
    change[petKey]=info;apply=()=>g.petSave(info);ok=()=>JSON.stringify(g.petData())===JSON.stringify(info);
  }else{
    if(design.gear){
      const ids=new Set(stash.inventory.map(i=>i.uid));
      for(let i=0;i<count;i++){
        const item=g.newGear(id,design.gear.cards.length);
        requireValue(!ids.has(item.uid),"識別碼重複，請重試");ids.add(item.uid);
        stash.inventory.push({...structuredClone(design.gear),uid:item.uid});
      }
    }else if(type==="卡片")bump(stash.cards,id,count);
    else if(type==="寶石")bump(stash.jewels??={},design.key,count);
    else if(type==="局內道具"){
      const m=stash.materials;
      if(action==="pack"){
        const key=pack(hero.id,id),unpack=m[key];
        requireValue(unpack||m[stock(id)]>0,"請先創造這件道具");
        for(const y of Object.values(g.supplies))if(y.slot===x.slot)delete m[pack(hero.id,y.id)];
        if(!unpack)m[key]=1;
      }else bump(m,stock(id),count);
    }else bump(stash.materials,id,count);
    // Keep fields from newer upstream account formats even if the current reader omits them.
    const next={...JSON.parse(localStorage.getItem(account)||"{}"),...stash};
    change[account]=next;apply=()=>g.write(next);
    ok=()=>localStorage.getItem(account)===JSON.stringify(next);
  }
  await transact(change,()=>{
    requireValue(g.ready(),"請回到角色選擇畫面");
    apply();requireValue(ok(),"背包或瀏覽器儲存空間不足，請先匯出備份並整理空間");
  });
}
export function openWorkshop(g,hero,refresh){
  if(!g.ready())return;
  const modal=document.createElement("dialog");
  modal.id="workshop";modal.lang="zh-Hant";modal.setAttribute("aria-labelledby","forge-title");
  modal.innerHTML=`<div class="ro-title"><b id="forge-title">道具創造工坊</b><button class="ro-btn" id="f-close">關閉</button></div>
    <div class="f-grid">
    <section class="f-list">
      <div class="f-search"><select id="f-type" aria-label="分類"></select><input id="f-query" type="search" aria-label="搜尋道具" placeholder="名稱、職業或編號"></div>
      <div id="f-count"></div><div id="f-results"></div>
    </section>
    <section class="f-editor"><div id="f-head"></div><div id="f-options"></div><div id="f-preview"></div></section>
    </div>
    <div class="f-footer"><div role="status" id="f-status"></div><label>數量 <input id="f-qty" type="number" value="1" min="1" step="1"></label>
    <button id="f-create" class="ro-btn">創造道具</button></div>`;
  const $=s=>modal.querySelector(s),el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a};
  const btn=(text,click)=>{const b=el("button","ro-btn small",text);b.onclick=click;return b};
  function select(entries,val,label,change){
    const s=el("select");s.setAttribute("aria-label",label);
    for(const [value,name] of entries)s.add(new Option(name,String(value)));
    if(val!=null)s.value=String(val);
    s.onchange=()=>change(s.value);return s;
  }
  const field=(a,label)=>{const l=el("label","",label);l.append(a);return l};
  const icon=(src)=>{const i=el("img");i.alt="";i.loading="lazy";if(src)i.src=src;return i};
  function numeric(label,value,max,step=1){
    const a=el("input");a.type="number";a.min="0";a.max=max;a.step=step;a.value=value;a.setAttribute("aria-label",label);
    return a;
  }
  const gems=stones(g),all=catalog(g,gems),effects=affixOptions(g);
  const list=$("#f-results"),editor=$(".f-editor"),options=$("#f-options"),preview=$("#f-preview"),qty=$("#f-qty"),create=$("#f-create"),status=$("#f-status");
  let row,gear,cfg,busy=false,filtered=[],limit=60,packButton;
  const types=$("#f-type"),query=$("#f-query");
  types.add(new Option("全部道具",""));
  for(const name of new Set(all.map(x=>x.type)))types.add(new Option(name,name));
  function results(){
    list.replaceChildren();
    for(const x of filtered.slice(0,limit)){
      const b=el("button","f-entry");
      b.setAttribute("aria-pressed",String(row===x));
      b.append(icon(x.icon),el("span","",x.name),el("small","",x.type));
      b.onclick=()=>{if(busy)return;choose(x);editor.scrollTop=0};list.append(b);
    }
    if(filtered.length>limit)list.append(btn("顯示更多",()=>{limit+=60;results()}));
    if(!filtered.length)list.append(el("p","","找不到道具，請試試其他名稱或編號。"));
  }
  function search(){
    const words=query.value.trim().toLowerCase().split(/\s+/);
    filtered=all.filter(x=>(!types.value||x.type===types.value)&&words.every(w=>x.search.includes(w)));
    status.textContent="";
    $("#f-count").textContent=filtered.length+" 筆道具 ／ "+hero.name+" · 共用背包";
    limit=60;list.scrollTop=0;
    editor.inert=!filtered.length;
    editor.style.opacity=filtered.length?"1":".45";
    if(filtered.length&&!filtered.includes(row)){choose(filtered[0]);editor.scrollTop=0}
    else{results();update()}
  }
  function choose(x){
    row=x;status.textContent="";qty.value=1;
    gear=["武器","防具","飾品"].includes(x.type);
    cfg={quality:0,tier:g.tiers[0].tier,refine:0,cards:[],jewels:[],mods:[]};
    qty.disabled=["寵物蛋","寵物飾品","外觀"].includes(x.type);
    qty.max=qty.disabled?1:gear?100:9999;
    const top=$("#f-head");
    top.replaceChildren(icon(x.icon),el("strong","",x.name),el("small","",x.type+" · "+x.id));
    results();draw();
  }
  function draw(){
    options.replaceChildren();packButton=null;
    const attrs=el("div","f-attrs");
    const {type,id,data:x}=row;
    if(gear||type==="寶石"){
      const qualities=g.qualities.slice(0,gear?g.qualities.length:x.values.length);
      attrs.append(field(select(qualities.map((q,i)=>[i,q.name]),cfg.quality,"品質",v=>{
        cfg.quality=Number(v);draw();
      }),"品質"));
      options.append(attrs);
    }
    if(gear){
      const refine=numeric("精煉",cfg.refine,g.maxRefine);refine.id="f-refine";
      refine.oninput=()=>{cfg.refine=refine.value;update()};
      attrs.append(field(select(g.tiers.map(t=>[t.tier,"T"+t.tier]),cfg.tier,"階級",v=>{cfg.tier=Number(v);draw()}),"階級"),field(refine,"精煉 0–"+g.maxRefine));
      const sockets=el("div","f-sockets"),mods=el("div","f-mods");
      const cardCount=g.cardSlots(id,cfg.quality),jewelCount=g.jewelSlots(cfg.tier,cfg.quality);
      const pools=Object.keys(g.cards).map(Number).filter(k=>g.cards[k].compound===g.cardType(x.slot)).map(k=>[k,g.cardName(k)]);
      for(let i=0;i<cardCount;i++){
        const label="卡槽 "+(i+1);
        sockets.append(field(select([["","空槽"],...pools],cfg.cards[i],label,v=>{cfg.cards[i]=v;update()}),label));
      }
      const jewels=[["","空槽"]];
      if(jewelCount)for(const gem of gems){
        if(!g.jewelAllowed(gem.jewel.color,x.slot))continue;
        for(let quality=0;quality<gem.values.length;quality++){
          const j={...gem.jewel,quality};
          jewels.push([g.jewelKey(j),[g.qualities[quality].name,gem.name,g.recipes.canUse(hero,j)?"":"（異職）"].join(" ")]);
        }
      }
      for(let i=0;i<jewelCount;i++){
        const label="寶石槽 "+(i+1);
        sockets.append(field(select(jewels,cfg.jewels[i],label,v=>{cfg.jewels[i]=v;update()}),label));
      }
      const title=el("div","f-bar","自訂詞綴 · "+cfg.mods.length);
      const add=btn("＋ 新增詞綴",()=>{cfg.mods.push({effect:effects[0],input:effects[0].initial});draw();$(".f-mods").lastElementChild?.scrollIntoView({block:"nearest"})});
      add.disabled=cfg.mods.length>=32;title.append(add);options.append(title,mods);
      for(const [i,mod] of cfg.mods.entries()){
        const line=el("div","f-line");
        const percent=mod.effect.percent;
        const v=numeric("詞綴數值 "+(i+1),mod.input,percent?500:10000,"any");
        v.oninput=()=>{mod.input=v.value;update()};
        line.append(select(effects.map((e,k)=>[k,e.label]),effects.indexOf(mod.effect),"詞綴 "+(i+1),k=>{
          mod.effect=effects[Number(k)];mod.input=mod.effect.initial;draw();
        }),v,el("span","",percent?"%":""),btn("移除",()=>{cfg.mods.splice(i,1);draw()}));
        mods.append(line);
      }
      options.append(el("small","","精煉會放大詞綴效果。百分比填 10 代表 10%。技能詞綴須使用對應技能。"),el("div","f-bar","卡槽 "+cardCount+" ／ 寶石槽 "+jewelCount),sockets);
      if(!jewelCount)options.append(el("small","","調整階級與品質可改變插槽數，依原版裝備規則決定。"));
    }else if(type==="局內道具"){
      packButton=btn("下局使用",()=>submit("pack"));options.append(packButton);
    }
    update();
  }
  function design(){
    if(gear)return {gear:makeGear(g,row,cfg)};
    if(row.type==="寶石")return {key:g.jewelKey({...row.data.jewel,quality:cfg.quality})};
    return {};
  }
  function update(){
    create.disabled=true;
    if(!row||busy)return;
    preview.replaceChildren(el("div","f-bar","成品預覽"));
    const {type,id,data:x}=row;
    const note=t=>preview.append(el("div","f-note",t));
    const html=t=>{const div=el("div","f-tip");div.innerHTML=t;preview.append(div)};
    try{
      const draft=design(),bag=g.read();
      if(gear){
        html(g.gearTip(draft.gear,"",hero));
        note((g.compatible(hero,x)?"職業與性別符合":"目前角色不符合裝備限制")+(x.gender?" · 限"+(x.gender==="m"?"男性":"女性"):"")+(x.starter?" · 初始裝備沿用原版交易限制":""));
        const pair=g.preview(hero,draft.gear);
        if(pair){
          const stats=el("div","f-compare");
          for(const [k,label] of Object.entries({maxHp:"HP",atk:"近戰",atkRanged:"遠攻",matk:"魔攻",def:"DEF",str:"STR",agi:"AGI",vit:"VIT",int:"INT",dex:"DEX",luk:"LUK"})){
            const [old,next]=pair.map(s=>Math.round(s[k]*100)/100);
            requireValue(Number.isFinite(next),"試穿數值異常，請調整設定");
            if(next!==old)stats.append(el("span",next>old?"up":"down",label+" "+old+" → "+next));
          }
          const [reachBefore,reachAfter]=pair.map(s=>Math.round((s.reachMult-1)*10000)/100);
          requireValue(Number.isFinite(reachAfter),"近戰攻擊範圍異常，請調整設定");
          if(reachAfter!==reachBefore)stats.append(el("span",reachAfter>reachBefore?"up":"down","近戰攻擊範圍 "+reachBefore+"% → "+reachAfter+"%"));
          if(stats.children.length)preview.append(el("div","f-bar","試穿比較 · "+hero.name),stats);
        }
      }else if(type==="卡片"){
        html(g.cardTip(id));note("持有 "+(bag.cards[id]??0)+" 張。工坊不套用掉落上限，日後同種卡掉落結算仍會縮減至 10 張。");
      }else if(type==="寶石"){
        const j=g.qualityOfKey(draft.key);note(g.jewelDescription(j)+" · 持有 "+(bag.jewels?.[draft.key]??0));
        if(!g.recipes.canUse(hero,j))note("目前職業無法發揮這顆寶石的效果。");
      }else if(type==="局內道具"){
        const packed=bag.materials[pack(hero.id,id)];
        packButton.textContent=packed?"取消下局使用":"下局使用";
        packButton.disabled=!bag.materials[stock(id)]&&!packed;
        note(g.supplySlots.find(s=>s.id===x.slot)?.name+" · "+g.supplyEffect(x,amount(x)));
        note("庫存 "+(bag.materials[stock(id)]??0)+" 件。指定後於此角色下一場新的普通單機戰鬥消耗 1 件。同部位只帶最後選的 1 件。");
      }else if(type==="寵物蛋"||type==="寵物飾品"){
        note(g.petName(x.id)+" · "+(type==="寵物蛋"?"創造後直接加入寵物名冊":"直接為已持有的寵物裝上飾品"));
        note(x.bonuses?.map(b=>b.text(1)).join(" · ")||"");
      }else if(type==="外觀")note(g.owned().has(id)?"已持有此外觀":"解鎖帳號外觀，不增加戰鬥能力。");
      else{
        note("背包持有 "+(bag.materials[id]??0)+" 件");
        if(type==="其他")note("只有原版圖鑑資料，沒有獨立使用效果。可收藏於材料欄。");
        if(g.hints[id])note(g.translate(g.hints[id]));
      }
      number(qty.value,1,Number(qty.max),"數量");
      create.disabled=!filtered.includes(row);
    }catch(err){note(err.message)}
  }
  async function submit(action){
    if(busy||!row||!filtered.includes(row))return;
    const count=qty.value;
    busy=true;status.textContent="檢查存檔中…";modal.querySelector(".f-grid").inert=true;
    qty.readOnly=true;create.disabled=true;$("#f-close").disabled=true;
    try{
      await deliver(g,hero,row,design(),count,action);
      status.textContent=action==="pack"?"攜帶設定已更新":"已創造 "+row.name+" × "+count;
      refresh();
    }catch(err){status.textContent=err.message}
    finally{busy=false;qty.readOnly=false;modal.querySelector(".f-grid").inert=false;$("#f-close").disabled=false;update()}
  }
  create.onclick=()=>submit("create");qty.oninput=update;
  query.oninput=search;types.onchange=search;
  $("#f-close").onclick=()=>modal.close();
  modal.oncancel=e=>{if(busy)e.preventDefault()};
  modal.onclose=()=>modal.remove();
  modal.onkeydown=e=>e.stopPropagation();
  document.body.append(modal);modal.showModal();search();
}

