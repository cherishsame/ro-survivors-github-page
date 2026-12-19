// Only the staged build needs to know the names from the upstream bundle.
module.exports = ({read,save,sub,main,source}) => {
  const db = source.match(/from"\.\/(soul_linker-[\w-]+\.js)"/)?.[1];
  if (!db) throw Error("Workshop: game database missing");
  const shared=read("build/"+db);
  for (const anchor of ["Ed=Ka((t,e)=>t.reachMult+=e,t=>et(\"reach\",t))","e.stat in k1","Object.keys(Nu)","k1[d].base","Xo.damaging(","function WX(t,e=0)","function YJ(t)","function WJ(t,e=1"])
    if(!shared.includes(anchor)) throw Error("Workshop database changed: "+anchor);
  // Native equipment and save validation look up k1 by key. Keep reach out of random rolls.
  save("build/"+db, shared+'\nif(!Object.hasOwn(k1,"reach"))Object.defineProperty(k1,"reach",{value:{bonus:Ed,base:.01},enumerable:false});\nexport { Nu as forgePrimary };\nexport const forgeSecondary={...k1,reach:k1.reach};\nexport function forgeSkills(){return Xo.damaging([...tm,...sc].map(job=>job.id)).map(id=>({id,name:Xo.name(id)}))}\n');
  const recipes=read("standalone-skill-jewels.js"), anchor="lookup: what => recipes.get(what),";
  if(recipes.split(anchor).length!==2)throw Error("Workshop: jewel recipes changed");
  save("standalone-skill-jewels.js",recipes.replace(anchor,anchor+"\n    allRecipes: () => [...recipes.values()],"));
  sub('const vendor = Ve("btn-vendor");',`
  const forgeButton=Ve("solo-forge");
  forgeButton.onclick=()=>{
    const hero=i();
    if(!hero||s||!isStandaloneGame()||W||en()||xa(Ir)!==Ir)return;
    openWorkshop(forgeGame(),hero,o);
  };
  const vendor = Ve("btn-vendor");`);
  sub('vendor.disabled = !x || !!s;', 'vendor.disabled = !x || !!s;forgeButton.disabled=vendor.disabled;');
  // The native materials tab only lists ores and fragments. Show the rest of
  // the account's item IDs and run stock, never the per-character queue tags.
  sub('ha=[...CG,...vi].filter(xe=>wt[xe]>0)',
    'ha=workshopMaterials(forgeGame(),wt,CG,vi)');
  sub('data-ore="${xe}"><img src="${Ee(xe)}"',
    'data-ore="${xe}"><img src="${typeof xe==="string"?Li(Rs[xe.slice(9)].slot,xe.slice(9)):Ee(xe)}"');
  sub('F=Number(xe.dataset.ore),J()', 'F=xe.dataset.ore.startsWith("solo.run.")?xe.dataset.ore:Number(xe.dataset.ore),J()');
  sub('const X=vi.indexOf(F);if(X>=0)',`
    if(!CG.includes(F)&&!vi.includes(F)){
      const supply=typeof F==="string"&&Rs[F.slice(9)];
      const title=supply?supply.name:kt(F);
      const desc=supply?so.itemText(supply,[supply.range[1]])+" · 可在道具創造工坊選擇下局使用。"
        :Fc.includes(F)||F===ku?"活動材料":"收藏道具，無獨立使用效果。";
      I.textContent=title+" × "+P+"　"+desc;return;
    }
    const X=vi.indexOf(F);if(X>=0)`);
  sub('enableSolo(W,n,i,showGlastStory||showBiolabStory);',
      'if(enableSolo(W,n,i,showGlastStory||showBiolabStory)&&!e) useWorkshopSupplies(W,forgeGame(),a.id);');
  return `import {forgePrimary,forgeSecondary,forgeSkills} from "./${db}";
import {openWorkshop,useWorkshopSupplies,workshopMaterials} from "../extensions/solo/workshop.js";
function forgeGame(){
  return {
    equipment:Ae, cards:Zt, qualities:Ue, tiers:dk, slots:ua,
    primary:forgePrimary, secondary:forgeSecondary, basic:CL, skills:forgeSkills,
    effects:Vv, compatible:Ao, cardType:LE, cardSlots:ig, jewelSlots:ub,
    jewelAllowed:tx, qualityOfKey:na, jewelKey:f_, recipes:skillJewels, stones:fw,
    jewelName:Yn, jewelDescription:yi, jewelImage:j=>re.icons.get(_s[j.color].icon),
    jewelValues:hy, newGear:Lh, maxRefine:zs, legal:BL,
    title:kt, cardName:jt, cardImage:menuCard, image:Ee, gearTip:gl, cardTip:rd,
    items:re.manifest.items, materials:[...Object.values(Ut),...vi,...Fc,ku], hints:mb,
    supplies:Rs, supplySlots:Hi, supplyEffect:(x,v)=>so.itemText(x,[v]),
    supplyImage:x=>Li(x.slot,x.id), pets:Fo, petName:Aa, petData:Ln, petSave:ww, intimacy:D5,
    costumes:_a, owned:Jv, unlock:jE, read:Pt, write:Yo, character:st,
    ready:()=>isStandaloneGame()&&!W&&!en()&&xa(Ir)===Ir&&!Ve("charselect").classList.contains("hidden"),
    translate:d, jobName:id=>_e(id).name,
    preview(hero,item){
      const copy={...hero,inventory:[...hero.inventory,item],equipped:{...hero.equipped}};
      if(!X5(copy,item.uid))return null;
      return [K5(hero),K5(copy)];
    }
  };
}
`;
};

