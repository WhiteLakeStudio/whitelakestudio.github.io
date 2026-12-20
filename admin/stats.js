/* Admin "Статистика": shows visit counts from GoatCounter.
   A GitHub Action (.github/workflows/stats.yml) copies them every few hours into stats.json
   on the "stats" branch; this tab reads that file with the admin's own GitHub access. */

let period = 28;
let cache = null;
let host = null, navHtml = () => '', notify = () => {}, readFile = null, repo = () => '';

const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('uk-UA');

export function initStats(opts) { host = opts.app; navHtml = opts.nav; notify = opts.toast; readFile = opts.read; repo = opts.repo; }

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

function list(title, rows, empty) {
  const body = rows.length ? rows.map((r) => `<li><span class="st-k">${h(r[0] || 'Прямий захід')}</span><span class="st-v">${fmt(r[1])}</span></li>`).join('')
    : `<li class="muted">${empty || 'Поки немає даних'}</li>`;
  return `<section class="st-list"><h3>${title}</h3><ul>${body}</ul></section>`;
}

function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 2) return 'щойно';
  if (m < 90) return `${m} хв тому`;
  return `${Math.round(m / 60)} год тому`;
}

function setupView(reason) {
  const r = repo();
  return `${navHtml()}<div class="toolbar"><h1>Статистика</h1></div>
  <p class="muted">${h(reason)}</p>
  <p class="muted">Щоб дані з'явилися, один раз зробіть:</p>
  <ol class="st-steps">
    <li>У GoatCounter: ваше ім'я вгорі → API → створіть токен із правом <b>Read statistics</b> і скопіюйте його.</li>
    <li>На GitHub відкрийте <a href="https://github.com/${h(r)}/settings/secrets/actions/new" target="_blank" rel="noopener">Settings → Secrets and variables → Actions → New repository secret</a>. Назва: <code>GOATCOUNTER_TOKEN</code>, значення: ваш токен.</li>
    <li>Відкрийте <a href="https://github.com/${h(r)}/actions/workflows/stats.yml" target="_blank" rel="noopener">вкладку Actions → Update stats</a> і натисніть <b>Run workflow</b>. Через хвилину оновіть цю сторінку.</li>
  </ol>
  <p><button data-act="st-reload">Перевірити ще раз</button></p>`;
}

function dataView(d) {
  const p = d.periods[period];
  const daily = d.days.slice(-period);
  const views = daily.reduce((a, x) => a + x[1], 0);
  const best = daily.reduce((m, x) => (x[1] > m[1] ? x : m), ['', 0]);
  const per = [7, 28, 90].map((n) => `<button class="small" data-act="st-period" data-days="${n}" aria-pressed="${period === n}">${n} днів</button>`).join('');
  const tiles = tile('Перегляди сторінок', fmt(views), delta(views, p.before))
    + tile('У середньому за день', fmt(views / period))
    + tile('Найкращий день', fmt(best[1]), best[0] ? `<span class="st-d">${best[0].slice(8)}.${best[0].slice(5, 7)}</span>` : '');
  return `${navHtml()}
  <div class="toolbar"><h1>Статистика</h1><div class="actions st-per">${per}<button class="small" data-act="st-reload">Оновити</button></div></div>
  <div class="st-tiles">${tiles}</div>
  <section class="st-box"><h3>Перегляди по днях</h3>${chart(daily)}</section>
  <div class="st-cols">${list('Популярні сторінки', p.pages)}${list('Звідки прийшли', p.refs)}${list('Країни', p.countries)}</div>
  <p class="muted st-foot">Порівняння — з попередніми ${period} днями. Дані оновлюються кожні 3 години (останнє оновлення: ${ago(d.generated)}). Рахуються лише візити після підключення лічильника.</p>`;
}

export async function renderStats() {
  if (cache) { host.innerHTML = dataView(cache); return; }
  host.innerHTML = `${navHtml()}<div class="toolbar"><h1>Статистика</h1></div><p class="muted">Завантаження…</p>`;
  try {
    const text = await readFile(`/repos/${repo()}/contents/stats.json?ref=stats`);
    cache = JSON.parse(text);
    host.innerHTML = dataView(cache);
  } catch (e) {
    host.innerHTML = setupView(e.status === 404 ? 'Статистики ще немає: її збирає GitHub Action, який ще жодного разу не запускався.' : 'Не вдалося прочитати статистику: ' + e.message);
  }
}

export async function statsAction(act, b) {
  if (act === 'st-period') { period = Number(b.dataset.days); renderStats(); return true; }
  if (act === 'st-reload') { cache = null; renderStats(); return true; }
  return false;
}
