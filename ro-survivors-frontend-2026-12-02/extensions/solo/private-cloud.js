import {database, decide, digest, encode, decode, nextVersion} from "./sync-core.js";
import {readRates, checkRates, rateKey} from "./rates.js";
import {saveHistory} from "../../save-history.js";

const sessionKey="private-solo.google.v1";
const date=t=>t?new Date(t).toLocaleString("zh-TW",{hour12:false}):"尚無紀錄";
const summary=x=>x?.data["ro-survivors.characters.v1"].map(c=>c.name+" Lv."+(c.level??1)).join("、")||"無角色";
const sort=data=>Object.fromEntries(Object.entries(data).sort(([a],[b])=>a<b?-1:a>b?1:0));
const textOf=x=>JSON.stringify({data:sort(x.data),rates:x.rates});
const hasValue=x=>x&&typeof x==="object"?Object.values(x).some(hasValue):Boolean(x);
const empty=x=>!hasValue(x.data)&&Object.values(x.rates).every(n=>n===1);

async function google(config) {
  const [{initializeApp},authLib]=await Promise.all([
    import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js")
  ]);
  const auth=authLib.initializeAuth(initializeApp(config,"solo"),{
    persistence:authLib.browserSessionPersistence,
    popupRedirectResolver:authLib.browserPopupRedirectResolver
  });
  await auth.authStateReady();
  const provider=new authLib.GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  return {current:()=>auth.currentUser,login:async()=>(await authLib.signInWithPopup(auth,provider)).user,
    logout:()=>authLib.signOut(auth)};
}

export function mountPrivateCloud(api, factory=google) {
  const entry=document.getElementById("save-cloud");
  entry.id="private-cloud-open";entry.hidden=false;entry.textContent="私人雲端";
  const panel=document.createElement("dialog");
  panel.id="private-cloud";
  panel.innerHTML='<div class="ro-title">私人雲端存檔</div><div class="ro-body"><p data-user></p><p role="status"></p><p data-last></p><div data-controls></div><div data-history></div><p class="privacy">登入只在此分頁生效。登出後本機角色仍保留，共用電腦建議使用無痕視窗。換裝置前請先確認同步成功。</p><button class="ro-btn" data-close>關閉</button></div>';
  document.body.append(panel);
  const el=s=>panel.querySelector(s),controls=el("[data-controls]"),history=el("[data-history]");
  panel.addEventListener("keydown",e=>e.stopPropagation());
  el("[data-close]").onclick=()=>panel.close();
  const status=message=>{el("[role=status]").textContent=message};
  function button(label,action,host=controls){
    const b=document.createElement("button");b.type="button";b.className="ro-btn small";b.textContent=label;
    b.onclick=action;host.append(b);return b;
  }
  let auth,config,user,db,metaKey,remote,etag,rows=[],busy=false,conflict=false,loading=false,lastCheck=0;
  const validate=x=>{
    if(!x||!checkRates(x.rates))throw Error("invalid");
    api.validate(x.data);
    return x;
  };
  const local=()=>validate({data:api.read(),rates:readRates()});
  const meta=()=>JSON.parse(localStorage.getItem(metaKey)||"null");
  const safe=()=>api.safe()&&!api.writing();
  function record(row) {
    const last=Date.now();
    localStorage.setItem(metaKey,JSON.stringify({rev:row.rev,hash:row.hash,last}));
    entry.textContent="私人雲端";
    el("[data-last]").textContent="最後成功同步　"+date(last);
    conflict=false;
  }
  function draw(){
    el("[data-user]").textContent=user?.email||"本機遊玩";
    controls.replaceChildren();history.replaceChildren();
    if(!user){
      el("[data-last]").textContent="";
      if(auth)button("使用 Google 登入",login);
      else if(config?.apiKey&&!loading)button("重新連線",init);
      return;
    }
    el("[data-last]").textContent="最後成功同步　"+date(meta()?.last);
    if(busy)return;
    button("立即同步",()=>sync(true));button("登出",logout);
    if(conflict&&rows.length){
      const p=document.createElement("p");
      p.textContent="本機　"+summary(local())+"\n雲端　"+summary(rows[0])+"（"+date(remote.items[0].time)+"）";
      controls.append(p);
      button("載入雲端",()=>sync(true,"pull"));
      button("保留本機為新版",()=>sync(true,"push"));
    }
    if(rows.length>1){
      const h=document.createElement("p");h.textContent="雲端歷史存檔（最近 5 次）";history.append(h);
      rows.slice(1).forEach((item,i)=>{
        const row=remote.items[i+1];
        button("還原第 "+row.rev+" 版 · "+date(row.time)+" · "+summary(item),()=>sync(true,"restore",i+1),history);
      });
    }
  }
  async function logout(){
    if(busy)return;
    sessionStorage.removeItem(sessionKey);
    user=db=remote=etag=null;rows=[];conflict=false;
    entry.textContent="私人雲端";status("已停止同步，保留本機進度。");draw();
    await auth.logout().catch(()=>status("已停止同步，請關閉分頁結束登入。"));
  }
  async function login(){
    if(busy)return;
    busy=true;status("等待 Google 授權…");
    try { user=await auth.login(); }
    catch {status("登入未完成，請允許彈出視窗後再試。");}
    finally {busy=false;}
    if(user)await connect();
  }
  async function connect(){
    db=database(config.databaseURL,user);
    metaKey="private-solo.base."+config.projectId+"."+user.uid;
    sessionStorage.setItem(sessionKey,"1");
    draw();await sync(true);
  }
  async function init(){
    if(loading||auth)return;
    loading=true;status("正在準備私人雲端…");
    try {
      config=await (await fetch(new URL("./firebase-config.json",import.meta.url))).json();
      if(!config.apiKey){status("尚未設定 Firebase。你仍可使用本機存檔和 JSON 備份。");return;}
      auth=await factory(config);
      if(sessionStorage.getItem(sessionKey)&&auth.current()){user=auth.current();await connect();}
      else status("使用指定的 Google 帳號同步角色、未完成關卡與倍率。");
    }catch {status("無法連接 Google，請確認網路後重試。");}
    finally {loading=false;draw();}
  }
  async function loadRemote(){
    const result=await db.read(), value=result.data;
    let checked=[];
    if(value!==null){
      if(!Array.isArray(value.items)||value.items.length!==Math.min(6,value.rev))throw Error("damaged");
      for(const [i,row] of value.items.entries()){
        if(row.rev!==value.rev-i)throw Error("damaged");
        checked.push(await decode(row,validate));
      }
    }
    remote=value;etag=result.etag;rows=checked;
  }
  async function apply(value,head,before){
    if(!safe())throw Error("playing");
    await saveHistory(api.snapshot());
    if(!safe()||textOf(local())!==before)throw Error("race");
    const previous=localStorage.getItem(rateKey);
    localStorage.setItem(rateKey,JSON.stringify(value.rates));
    try {api.replace(value.data);}
    catch(e){if(previous===null)localStorage.removeItem(rateKey);else localStorage.setItem(rateKey,previous);throw e;}
    record(head);api.refresh();
  }
  async function sync(force=false,choice="",index=0){
    if(!user||busy||(!force&&document.hidden))return;
    if(choice&&!confirm(choice==="push"?"將本機進度設為雲端新版？舊版會列入歷史。":"將選取的雲端存檔載入本機？目前本機角色會先備份。"))return;
    busy=true;draw();
    try{
      if(document.hidden)api.checkpoint();
      const before=textOf(local()),hash=await digest(before),base=meta(),expected=remote?.items[0];
      if(!force&&!conflict&&base?.hash===hash&&Date.now()-lastCheck<60000)return;
      status("正在核對雲端版本…");
      lastCheck=Date.now();
      if(!force&&base?.hash===hash&&await db.revision()===base.rev){
        entry.textContent="私人雲端";status("已同步至第 "+base.rev+" 版。");return;
      }
      await loadRemote();
      if(choice&&(!expected||expected.rev!==remote?.rev||expected.hash!==remote?.items[0].hash))throw Error("race");
      if(before!==textOf(local()))throw Error("race");
      const head=remote?.items[0];
      let action=choice||decide(hash,head,base,empty(local()));
      if(!choice&&api.imported()&&head&&hash!==head.hash)action="conflict";
      if(action==="idle"){status("尚無遊戲進度，建立角色後會自動同步。");return;}
      if(action==="conflict"){
        conflict=true;entry.textContent="雲端待確認";
        status(head?"兩邊進度不同，已暫停同步。請選擇要保留的版本。":"找不到先前的雲端版本，已暫停同步。");return;
      }
      if(action==="pull")await apply(rows[0],head,before);
      else if(action==="equal")record(head);
      else {
        const restoring=action==="restore";
        if(restoring&&!safe())throw Error("playing");
        const value=restoring?rows[index]:JSON.parse(before);
        const text=textOf(value),body=await encode(text);
        if(body.length>10*1024*1024)throw Error("oversize");
        const next=nextVersion(remote,await digest(text),body);
        if(textOf(local())!==before)throw Error("race");
        const saved=await db.write(etag,next);
        remote=saved.data;etag=saved.etag;rows=[value,...rows.slice(0,5)];
        if(restoring)await apply(value,remote.items[0],before);
        else record(remote.items[0]);
      }
      api.clearImport();status("已同步至第 "+remote.rev+" 版。");
    } catch(e) {
      if(e.message==="denied"){
        busy=false;await logout();status("此帳號無權存取私人存檔。請確認 Google 帳號及資料庫規則。");return;
      }
      entry.textContent="雲端待同步";
      status(({race:"進度剛有變更，未覆蓋另一份存檔。請重新同步。",playing:"雲端有新進度，請回選角畫面同步。",oversize:"存檔過大，請先匯出 JSON。",damaged:"雲端資料驗證失敗，未覆蓋存檔。",invalid:"存檔格式不相容，請先匯出 JSON。"})[e.message]||"同步未完成，保留本機進度。請檢查網路或存檔，稍後再試。");
    } finally {busy=false;draw();}
  }
  entry.onclick=()=>{panel.showModal();if(!auth)void init();else if(user)void sync(true);else draw()};
  setInterval(()=>{if(!conflict)void sync()},30000);
  window.addEventListener("online",()=>sync(true));
  document.addEventListener("visibilitychange",()=>{if(!conflict)void sync(true)});
  let delayed;
  function queue(){clearTimeout(delayed);delayed=setTimeout(()=>{ if(!conflict)void sync(true); },1800);}
  window.addEventListener("solo-sync",queue);
  window.addEventListener("ro-local-save-replaced",queue);
  new MutationObserver(()=>{if(user&&safe())queue();}).observe(document.getElementById("charselect"),{attributes:true,attributeFilter:["class"]});
  try{if(sessionStorage.getItem(sessionKey))void init();}catch{status("瀏覽器已停用工作階段儲存。");}
}
