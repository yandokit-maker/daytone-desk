// 天気の地域設定。初期値はここで変更できます（端末ごとの変更は「外観」→「天気の地域」）。
import {WEATHER_AREAS} from "./weather-areas.mjs";
import {day} from "./model.mjs";

export const DEFAULT_WEATHER = {office:"400000", area:"400020", name:"北九州"};
const storageKey = "desk-weather";
const $ = id => document.getElementById(id);
let loadedAt = 0, requestId = 0;

const findOffice = code => WEATHER_AREAS.find(o => o[0] === code);
const findArea = (office, code) => office?.[2].find(a => a[0] === code);
const valid = w => Boolean(w && findArea(findOffice(w.office), w.area));

export function autoName(officeCode, areaCode) {
  const office = findOffice(officeCode), area = findArea(office, areaCode);
  if (!office || !area) return "";
  const pref = office[1].replace(/(県|府|都)$/, "");
  if (area[1] === office[1]) return office[1].endsWith("地方") ? office[1].replace(/地方$/, "") : pref;
  if (/地方$/.test(area[1])) return area[1].replace(/地方$/, "");
  if (/(県|府|都)$/.test(office[1])) return pref + area[1];
  return area[1];
}
export function getWeather() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (valid(saved)) return {...saved, name: String(saved.name || "").trim() || autoName(saved.office, saved.area)};
  } catch {}
  return {...DEFAULT_WEATHER};
}
function saveWeather(w) {
  try { localStorage.setItem(storageKey, JSON.stringify(w)); } catch {}
}
export const forecastLink = w => "https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=" + w.office;
const shortText = desc => desc.startsWith("晴") ? "晴れ" : desc.startsWith("くも") ? "くもり" : desc.startsWith("雨") ? "雨" : desc.startsWith("雪") ? "雪" : desc.slice(0, 5);

function showFallback(w) {
  const link = $("weather");
  link.textContent = w.name + "の天気 ↗";
  link.title = "気象庁で予報を確認";
}
export async function loadWeather() {
  const w = getWeather(), link = $("weather"), id = ++requestId;
  link.href = forecastLink(w);
  try {
    const res = await fetch("https://www.jma.go.jp/bosai/forecast/data/forecast/" + w.office + ".json", {signal: AbortSignal.timeout(10000), cache: "no-store"});
    if (!res.ok) throw Error();
    const series = (await res.json())[0].timeSeries[0];
    const index = series.timeDefines.findIndex(v => day(v) === day());
    const area = series.areas.find(a => a.area.code === w.area);
    if (id !== requestId) return;
    if (index < 0 || !area?.weathers?.[index]) { showFallback(w); return; }
    const desc = area.weathers[index].replace(/\s+/g, "");
    link.textContent = w.name + "　" + shortText(desc);
    link.title = "気象庁予報 · " + desc;
    link.setAttribute("aria-label", w.name + "の天気 " + desc + "（気象庁の予報ページを開く）");
    loadedAt = Date.now();
  } catch {
    if (id === requestId) showFallback(w);
  }
}
export const weatherAge = () => Date.now() - loadedAt;

// 「外観」ダイアログ内の設定欄
function fillAreas(officeCode, areaCode) {
  const office = findOffice(officeCode);
  $("wxArea").replaceChildren(...office[2].map(([code, name]) => new Option(name, code)));
  $("wxArea").value = findArea(office, areaCode) ? areaCode : office[2][0][0];
}
export function setupWeatherSettings() {
  const officeSel = $("wxOffice"), areaSel = $("wxArea"), nameInput = $("wxName");
  if (!officeSel) return;
  officeSel.replaceChildren(...WEATHER_AREAS.map(([code, name]) => new Option(name, code)));
  const sync = () => {
    const w = getWeather();
    officeSel.value = w.office; fillAreas(w.office, w.area);
    nameInput.value = w.name; nameInput.placeholder = autoName(w.office, w.area);
    $("wxLink").href = forecastLink(w);
  };
  const apply = (keepName) => {
    const office = officeSel.value, area = areaSel.value;
    const name = keepName ? nameInput.value.trim() : "";
    saveWeather({office, area, name});
    nameInput.value = name || autoName(office, area); nameInput.placeholder = autoName(office, area);
    $("wxLink").href = forecastLink({office});
    loadWeather();
  };
  officeSel.onchange = () => { fillAreas(officeSel.value, ""); apply(false); };
  areaSel.onchange = () => apply(false);
  nameInput.onchange = () => apply(true);
  $("wxReset").onclick = () => { try { localStorage.removeItem(storageKey); } catch {} sync(); loadWeather(); };
  $("appearance").addEventListener("click", sync);
  sync();
}
