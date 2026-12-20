/* Admin "Статистика": reads visit counts from GoatCounter (a cookieless, privacy-friendly
   counter that site.js loads on every page). Read-only API token, kept in this browser only. */

const CFG_KEY = 'wl_stats_cfg2';
let period = 28;
let cache = null;
let busy = false;
let host = null, navHtml = () => '', notify = () => {};

const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('uk-UA');

function cfg() { try { return { code: '', token: '', ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; } catch (e) { return { code: '', token: '' }; } }
function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) { /* private mode */ } }

/* ------------------------------------------------------------- data */

const iso = (d) => d.toISOString().slice(0, 10);
const ago = (n) => iso(new Date(Date.now() - n * 864e5));

async function get(c, path, params) {
  const url = `https://${encodeURIComponent(c.code)}.goatcounter.com/api/v0/${path}?` + new URLSearchParams(params);
  let r;
  try { r = await fetch(url, { headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/json' } }); }
  catch (e) { throw new Error('Не вдалося з\'єднатися з GoatCounter. Перевірте код сайту, інтернет і чи токен має право «Read statistics».'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(r.status === 401 ? 'GoatCounter не прийняв токен. Створіть новий (Username → API) і вставте в налаштуваннях.' : (j.error || 'Помилка ' + r.status));
    e.status = r.status; throw e;
  }
  return j;
}

const dayVal = (s) => (typeof s.daily === 'number' ? s.daily
  : Array.isArray(s.hourly) ? s.hourly.reduce((a, x) => a + (Number(x && x.count !== undefined ? x.count : x) || 0), 0) : 0);

async function load(c, days) {
  const cur = { start: ago(days - 1), end: ago(0) };
  const old = { start: ago(days * 2 - 1), end: ago(days) };
  const [tot, prev, pages, refs, locs] = await Promise.all([
    get(c, 'stats/total', { ...cur, daily: 'true' }),
    get(c, 'stats/total', { ...old }),
    get(c, 'stats/hits', { ...cur, limit: 6 }),
    get(c, 'stats/toprefs', { ...cur, limit: 6 }),
    get(c, 'stats/locations', { ...cur, limit: 6 }),
  ]);
  const byDay = new Map((tot.stats || []).map((s) => [String(s.day).slice(0, 10), dayVal(s)]));
  const daily = [];
  for (let i = days - 1; i >= 0; i--) { const d = ago(i); daily.push([d, byDay.get(d) || 0]); }
  const list = (x) => ((x && x.stats) || []).map((r) => [r.name || r.id || '—', Number(r.count) || 0]).slice(0, 6);
  return {
    views: Number(tot.total) || daily.reduce((a, d) => a + d[1], 0),
    before: Number(prev.total) || 0,
    daily,
    pages: ((pages && pages.hits) || []).map((r) => [r.path, Number(r.count) || 0]).slice(0, 6),
    refs: list(refs).map((r) => [r[0] || 'Прямий захід', r[1]]),
    countries: list(locs),
  };
}

/* ------------------------------------------------------------- view */

function delta(cur, old) {
  if (!old) return '';
  const p = Math.round(((cur - old) / old) * 100);
  if (!p) return '<span class="st-d">без змін</span>';
  return `<span class="st-d ${p > 0 ? 'up' : 'down'}">${p > 0 ? '↑' : '↓'} ${Math.abs(p)}%</span>`;
}
const tile = (label, v, extra = '') => `<div class="st-tile"><span class="st-l">${label}</span><strong>${v}</strong>${extra}</div>`;

function chart(daily) {
  if (daily.length < 2) return '<p class="muted">Недостатньо даних для графіка.</p>';
  const W = 800, H = 170, P = 6;
  const max = Math.max(4, ...daily.map((x) => x[1]));
  const nice = Math.ceil(max / 4) * 4;
  const x = (i) => P + (i * (W - P * 2)) / (daily.length - 1);
  const y = (v) => H - P - (v / nice) * (H - P * 2);
  const pts = daily.map((d, i) => `${x(i).toFixed(1)},${y(d[1]).toFixed(1)}`).join(' ');
  const grid = [0, 0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${y(nice * f).toFixed(1)}" y2="${y(nice * f).toFixed(1)}"/>`).join('');
  const lab = (d) => d.slice(8) + '.' + d.slice(5, 7);
  const mid = daily[Math.floor(daily.length / 2)][0];
  return `<svg class="st-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Перегляди по днях">
    <g class="grid">${grid}</g><polygon class="area" points="${P},${H - P} ${pts} ${W - P},${H - P}"/><polyline class="line" points="${pts}"/></svg>
    <div class="st-axis"><span>${lab(daily[0][0])}</span><span>${lab(mid)}</span><span>${lab(daily[daily.length - 1][0])}</span></div>`;
}

function list(title, rows) {
  const body = rows.length ? rows.map((r) => `<li><span class="st-k">${h(r[0])}</span><span class="st-v">${fmt(r[1])}</span></li>`).join('')
    : '<li class="muted">Поки немає даних</li>';
  return `<section class="st-list"><h3>${title}</h3><ul>${body}</ul></section>`;
}

function settings(c, open) {
  return `<details class="st-set" ${open ? 'open' : ''}><summary>Налаштування підключення</summary>
    <label>Код сайту в GoatCounter (те, що перед .goatcounter.com)<input id="st-code" type="text" value="${h(c.code)}" placeholder="whitelakeviz" autocomplete="off"></label>
    <label>API-токен (лише читання статистики)<input id="st-token" type="text" value="${h(c.token)}" autocomplete="off" spellcheck="false"></label>
    <button class="small" data-act="st-save">Зберегти</button></details>`;
}

function setupView(c) {
  return `${navHtml()}<div class="toolbar"><h1>Статистика</h1></div>
  <p class="muted">Сайт рахує відвідування сам, без Google і без cookies, тож банер згоди не потрібен. Для цього використовується безкоштовний сервіс GoatCounter. Підключення, один раз:</p>
  <ol class="st-steps">
    <li>Зареєструйтеся на <a href="https://www.goatcounter.com/signup" target="_blank" rel="noopener">goatcounter.com/signup</a>. Оберіть код сайту, наприклад <code>whitelakeviz</code>.</li>
    <li>Впишіть цей код у файл <code>site.js</code> на початку, у рядок <code>var GOATCOUNTER = '';</code>, і закомітьте. Відтоді сайт почне рахувати візити.</li>
    <li>У GoatCounter: ваше ім'я вгорі → API → створіть токен із правом <b>Read statistics</b>.</li>
    <li>Вставте код сайту й токен нижче.</li>
  </ol>${settings(c, true)}`;
}

function dataView(c, s) {
  const per = [7, 28, 90].map((n) => `<button class="small" data-act="st-period" data-days="${n}" aria-pressed="${period === n}">${n} днів</button>`).join('');
  const best = s.daily.reduce((m, d) => (d[1] > m[1] ? d : m), ['', 0]);
  const tiles = tile('Перегляди сторінок', fmt(s.views), delta(s.views, s.before))
    + tile('У середньому за день', fmt(s.views / period))
    + tile('Найкращий день', fmt(best[1]), best[0] ? `<span class="st-d">${best[0].slice(8)}.${best[0].slice(5, 7)}</span>` : '');
  return `${navHtml()}
  <div class="toolbar"><h1>Статистика</h1><div class="actions st-per">${per}<button class="small" data-act="st-reload">Оновити</button></div></div>
  <div class="st-tiles">${tiles}</div>
  <section class="st-box"><h3>Перегляди по днях</h3>${chart(s.daily)}</section>
  <div class="st-cols">${list('Популярні сторінки', s.pages)}${list('Звідки прийшли', s.refs)}${list('Країни', s.countries)}</div>
  <p class="muted st-foot">Порівняння — з попередніми ${period} днями. Рахуються лише візити після підключення лічильника. Власні візити можна виключити в налаштуваннях GoatCounter.</p>
  ${settings(c, false)}`;
}

/* ------------------------------------------------------------- controller */

export function initStats(opts) { host = opts.app; navHtml = opts.nav; notify = opts.toast; }

export async function renderStats() {
  const c = cfg();
  if (!c.code || !c.token) { host.innerHTML = setupView(c); return; }
  if (cache && cache.days === period) { host.innerHTML = dataView(c, cache.data); return; }
  host.innerHTML = `${navHtml()}<div class="toolbar"><h1>Статистика</h1></div><p class="muted">Завантаження…</p>`;
  if (busy) return;
  busy = true;
  try {
    const data = await load(c, period);
    cache = { days: period, data };
    host.innerHTML = dataView(c, data);
  } catch (e) {
    host.innerHTML = `${navHtml()}<div class="toolbar"><h1>Статистика</h1></div><p class="st-warn">${h(e.message)}</p>
      <button data-act="st-reload">Спробувати ще раз</button>${settings(c, true)}`;
  } finally { busy = false; }
}

export async function statsAction(act, b) {
  if (act === 'st-save') {
    const v = (id) => host.querySelector(id).value.trim();
    saveCfg({ code: v('#st-code').replace(/^https?:\/\//, '').replace(/\.goatcounter\.com.*$/, ''), token: v('#st-token') });
    cache = null; notify('Збережено', 'ok', 2500); renderStats(); return true;
  }
  if (act === 'st-period') { period = Number(b.dataset.days); cache = null; renderStats(); return true; }
  if (act === 'st-reload') { cache = null; renderStats(); return true; }
  return false;
}
