// Local edition. Settings live outside all character, account and run snapshots.
const key = "private-solo.rates.v1";
const fields = {
  run: "局內經驗", base: "角色經驗（Base）", job: "職業經驗（Job）",
  zeny: "拾取金幣", gear: "一般與精英掉裝率", boss: "首領掉裝率",
  card: "卡片掉落率", egg: "寵物蛋掉落率", relic: "聖物品質權重"
};
const normalize = n => Number.isFinite(n) ? Math.max(1, Math.min(100, n)) : 1;
export function readRates() {
  let data;
  try { data = JSON.parse(localStorage.getItem(key)); } catch {}
  return Object.fromEntries(Object.keys(fields).map(k => [k, normalize(data?.[k])]));
}
export {key as rateKey};
export function checkRates(data) {
  return !!data && Object.keys(data).length === Object.keys(fields).length &&
    Object.keys(fields).every(k=>Number.isFinite(data[k]) && data[k]>=1 && data[k]<=100);
}
let rates = readRates();
window.addEventListener("ro-local-save-imported",()=>{ rates=readRates(); });
const enabled = new WeakSet();
export function enableSolo(game, online, replay, story) {
  if (!game.localStageLoot || online || replay || story || game.script?.story ||
      game.script?.arena || game.script?.season || game.serverDrops || game.serverLoot ||
      game.coop || game.standaloneParty || game.endless || game.stageId === "endless" ||
      game.guildWar || game.pvp || game.worldBoss || game.duel ||
      !document.documentElement.hasAttribute("data-private-solo") ||
      document.body.classList.contains("cloud-player")) return;
  enabled.add(game);
  enabled.add(game.charExp);
}
export function soloRate(obj, name) {
  return enabled.has(obj) ? rates[name] ?? 1 : 1;
}
export function showRates(body) {
  body.innerHTML = `<div class="solo-settings">
    <small>單人遠征與蟻后挑戰適用。可輸入 1～100 倍，立即生效。</small>
    ${Object.entries(fields).map(([id,label]) => `<div class="solo-line">
      <label for="solo-${id}">${label}</label>
      <input type="range" id="solo-${id}" min="1" max="100" step="0.1">
      <input type="number" min="1" max="100" step="any" inputmode="decimal" aria-label="${label}倍數"><span>倍</span>
    </div>`).join("")}
    <small>掉落率上限 100%。聖物倍率只影響原本能掉落聖物的關卡。</small>
    </div><div class="solo-actions"><button type="button" class="ro-btn small">全部恢復 1 倍</button><small role="status"></small></div>`;
  const rows = [...body.querySelectorAll(".solo-line")];
  const status = body.querySelector("[role=status]");
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(rates));
      status.textContent = "已自動儲存";
      window.dispatchEvent(new Event("solo-sync"));
    } catch { status.textContent = "無法儲存，僅本次生效"; }
  }
  function sync() {
    for (const row of rows) {
      const [slider, number] = row.querySelectorAll("input");
      slider.value = number.value = rates[slider.id.slice(5)];
    }
  }
  for (const row of rows) {
    const [slider, number] = row.querySelectorAll("input");
    const name = slider.id.slice(5);
    slider.oninput = () => {
      rates[name] = slider.valueAsNumber;
      number.value = slider.value;
      save();
    };
    number.oninput = () => {
      if (number.value === "" || !number.validity.valid) return;
      rates[name] = number.valueAsNumber;
      slider.value = number.value;
      save();
    };
    number.onchange = number.onblur = () => {
      if (number.value !== "") rates[name] = normalize(number.valueAsNumber);
      slider.value = rates[name];
      number.value = rates[name];
      save();
    };
  }
  body.querySelector("button").onclick = () => {
    for (const k of Object.keys(fields)) rates[k] = 1;
    sync();
    save();
  };
  sync();
}
