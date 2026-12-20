// Pulls visit statistics from GoatCounter and writes one small JSON file.
// Runs in GitHub Actions (see .github/workflows/stats.yml). Usage: node tools/fetch-stats.mjs out.json
import { writeFileSync } from 'node:fs';

const code = process.env.GOATCOUNTER_CODE;
const token = process.env.GOATCOUNTER_TOKEN;
const base = process.env.GC_BASE || `https://${code}.goatcounter.com`;
const out = process.argv[2] || 'stats.json';
if (!token || (!code && !process.env.GC_BASE)) { console.error('Set GOATCOUNTER_CODE and GOATCOUNTER_TOKEN.'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (d) => d.toISOString().slice(0, 10);
const ago = (n) => iso(new Date(Date.now() - n * 864e5));

// GoatCounter rejects parameters it does not know with HTTP 400. Parameters in `optional`
// are retried without if that happens, so a missing one does not break the whole run.
async function get(path, params, optional = []) {
  const url = `${base}/api/v0/${path}?` + new URLSearchParams(params);
  for (let i = 0; i < 6; i++) {
    await sleep(1300);                       // the API allows only a few requests per second
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    if (r.status === 429) { await sleep(3000 * (i + 1)); continue; }
    if (r.status === 400 && optional.some((k) => k in params)) {
      const rest = { ...params }; optional.forEach((k) => delete rest[k]);
      console.log(`${path}: HTTP 400, retrying without ${optional.join(', ')}`);
      return get(path, rest);
    }
    if (!r.ok) {
      const body = (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
      throw new Error(`${path} ${JSON.stringify(params)}: HTTP ${r.status} ${body}`);
    }
    return r.json();
  }
  throw new Error(`${path}: still rate limited`);
}
// full timestamps: date-only ranges are reported to return partial data
const from = (n) => ago(n) + 'T00:00:00Z';
const to = (n) => ago(n) + 'T23:59:59Z';

const dayVal = (s) => (typeof s.daily === 'number' ? s.daily
  : Array.isArray(s.hourly) ? s.hourly.reduce((a, x) => a + (Number(x && x.count !== undefined ? x.count : x) || 0), 0) : 0);
const names = (x) => ((x && x.stats) || []).map((r) => [r.name || r.id || '', Number(r.count) || 0]).slice(0, 6);

const tot = await get('stats/total', { start: from(89), end: to(0) });
const byDay = new Map((tot.stats || []).map((s) => [String(s.day).slice(0, 10), dayVal(s)]));
const days = [];
for (let i = 89; i >= 0; i--) { const d = ago(i); days.push([d, byDay.get(d) || 0]); }

const periods = {};
for (const n of [7, 28, 90]) {
  const cur = { start: from(n - 1), end: to(0) };
  const prev = await get('stats/total', { start: from(2 * n - 1), end: to(n) });
  const hits = await get('stats/hits', { ...cur, limit: 6 }, ['limit']);
  const refs = await get('stats/toprefs', { ...cur, limit: 6 }, ['limit']);
  const locs = await get('stats/locations', { ...cur, limit: 6 }, ['limit']);
  periods[n] = {
    before: Number(prev.total) || 0,
    pages: ((hits && hits.hits) || []).map((r) => [r.path, Number(r.count) || 0]).slice(0, 6),
    refs: names(refs),
    countries: names(locs),
  };
}
writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), days, periods }));
console.log('ok', days.reduce((a, d) => a + d[1], 0), 'views in 90 days');
