// Annual time series that need no special format: one number per year. Each source says where it comes from, how to read it, and what it is NOT.
import { curlText } from '../lib/http.mjs';

/** NSIDC monthly extent CSV: "year, mo, data-type, region, extent, area" (header words are matched by name; -9999 means missing). */
export function parseNsidcMonthly(text) {
  const rows = [];
  let iy = 0, ie = 4;
  for (const raw of text.split(/\r?\n/)) {
    const c = raw.split(',').map((s) => s.trim());
    if ((c[0] ?? '').toLowerCase() === 'year') { iy = 0; const e = c.findIndex((x) => /^extent$/i.test(x)); if (e >= 0) ie = e; continue; }
    if (!/^\d{4}$/.test(c[iy] ?? '')) continue;
    const v = Number(c[ie]);
    if (Number.isFinite(v) && v >= 0 && v !== -9999) rows.push({ year: Number(c[iy]), value: v });
  }
  return rows;
}

/** The newest N_09_extent_vX.Y.csv named in a directory listing, so a new data version does not break the build. */
export function pickNsidcFile(html, month = '09') {
  let best = null;
  for (const m of html.matchAll(new RegExp(`N_${month}_extent_v(\\d+)\\.(\\d+)\\.csv`, 'g'))) {
    const v = [Number(m[1]), Number(m[2])];
    if (!best || v[0] > best.v[0] || (v[0] === best.v[0] && v[1] > best.v[1])) best = { v, name: m[0] };
  }
  return best ? best.name : null;
}

/** World Bank API v2 JSON: [ {paging}, [ {date:"2021", value: 4.06e7 | null}, ... ] ], newest first. */
export function parseWorldBank(json) {
  const rows = Array.isArray(json) && Array.isArray(json[1]) ? json[1] : [];
  return rows
    .filter((r) => r && r.value !== null && r.value !== undefined && /^\d{4}$/.test(String(r.date)))
    .map((r) => ({ year: Number(r.date), value: Number(r.value) }))
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => a.year - b.year);
}

/** HadSST annual CSV: columns are found by name ("year", "anomaly", in kelvin = degrees C of change). The year still being measured is left out. */
export function parseHadsst(text, { before = new Date().getUTCFullYear() } = {}) {
  const rows = [];
  let iy = -1, ia = -1;
  for (const raw of text.split(/\r?\n/)) {
    const c = raw.split(',').map((x) => x.trim());
    if (iy < 0 && c.some((x) => /^year$/i.test(x))) { iy = c.findIndex((x) => /^year$/i.test(x)); ia = c.findIndex((x) => /^anomaly$/i.test(x)); continue; }
    if (iy < 0 || ia < 0 || !/^\d{4}$/.test(c[iy] ?? '')) continue;
    const year = Number(c[iy]), v = Number(c[ia]);
    if (Number.isFinite(v) && year < before) rows.push({ year, value: v });
  }
  return rows;
}

/** The newest annual global file linked from the Met Office download page. The file name AND its folder have changed between versions, so read the link instead of guessing it. */
export function pickHadsstLink(html, pageUrl) {
  let best = null;
  for (const m of html.matchAll(/href\s*=\s*["']([^"']*HadSST\.(\d+)\.(\d+)\.(\d+)\.(\d+)_annual_GLOBE\.csv)["']/gi)) {
    const v = [m[2], m[3], m[4], m[5]].map(Number);
    const newer = (a, b) => { for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
    if (!best || newer(v, best.v)) best = { v, href: m[1] };
  }
  return best ? new URL(best.href, pageUrl).href : null;
}

const get = (url, what) => {
  const r = curlText(url, { timeout: 60 });
  if (r.status !== 200) throw new Error(`${what}: HTTP ${r.status || 'no response'}${r.error ? ` (${r.error.slice(0, 80)})` : ''}`);
  return r.text;
};

export const SOURCES = [
  {
    id: 'seaice', title: 'Arctic sea ice · NSIDC', label: 'Arctic sea ice in September', unit: 'million km²', decimals: 2, extreme: 'min',
    note: 'The monthly average extent for September, the month when the ice is at its yearly smallest. Extent is the area of ocean with at least 15% ice cover.',
    source: { name: 'NSIDC Sea Ice Index, version 3 or later (NOAA@NSIDC, G02135)', url: 'https://nsidc.org/data/g02135/', citation: 'Fetterer, F., K. Knowles, W. N. Meier, M. Savoie, A. K. Windnagel, and T. Stafford. Sea Ice Index. National Snow and Ice Data Center.', license: 'NSIDC data are free to use; cite as requested on the data page' },
    async load(env) {
      const base = env.NSIDC_BASE ?? 'https://noaadata.apps.nsidc.org/NOAA/G02135/north/monthly/data/';
      let name = null, why = '';
      try { name = pickNsidcFile(get(base, 'directory listing')); } catch (e) { why = e.message; }
      for (const n of name ? [name] : ['N_09_extent_v4.0.csv', 'N_09_extent_v3.0.csv']) {
        try {
          const rows = parseNsidcMonthly(get(base + n, n));
          if (rows.length >= 30) return { rows, file: base + n };
          why = `${n} has only ${rows.length} usable rows (format changed?)`;
        } catch (e) { why = e.message; }
      }
      throw new Error(why || 'no September extent file found');
    },
  },
  {
    id: 'ocean', title: 'Sea surface temperature · Met Office', label: 'Global sea surface temperature', unit: '°C', decimals: 2, extreme: 'max', signed: true, baseline: '1961–1990',
    note: 'The average change of the sea surface, 20 cm down, where ships and buoys measured, against 1961–1990. Early years have large gaps in coverage, and this is the surface, not the deep ocean.',
    source: { name: 'Met Office Hadley Centre HadSST4 (annual global series)', url: 'https://www.metoffice.gov.uk/hadobs/hadsst4/', citation: 'Kennedy, J.J., Rayner, N.A., Atkinson, C.P., and Killick, R.E. (2019). An ensemble data set of sea surface temperature change from 1850: the Met Office Hadley Centre HadSST.4.0.0.0 data set. Journal of Geophysical Research: Atmospheres, 124.', license: '© British Crown Copyright, Met Office, provided under the Open Government Licence v3' },
    async load(env) {
      const page = env.HADSST_PAGE ?? 'https://www.metoffice.gov.uk/hadobs/hadsst4/data/download.html';
      let link = null, why = '';
      try { link = pickHadsstLink(get(page, 'download page'), page); if (!link) why = 'the download page names no annual global file'; } catch (e) { why = e.message; }
      for (const url of link ? [link] : (env.HADSST_FALLBACKS ? env.HADSST_FALLBACKS.split(',') : ['https://www.metoffice.gov.uk/hadobs/hadsst4/data/data/HadSST.4.2.0.0_annual_GLOBE.csv', 'https://www.metoffice.gov.uk/hadobs/hadsst4/data/csv/HadSST.4.0.1.0_annual_GLOBE.csv'])) {
        try {
          const rows = parseHadsst(get(url, url.split('/').pop()));
          if (rows.length >= 100) return { rows, file: url };
          why = `${url.split('/').pop()} has only ${rows.length} usable years (format changed?)`;
        } catch (e) { why = e.message; }
      }
      throw new Error(why || 'no HadSST file found');
    },
  },
  {
    id: 'forest', title: 'World forest area · FAO', label: 'World forest area', unit: 'million km²', decimals: 2, extreme: 'min',
    note: 'Net forest area: forest cleared minus forest that has regrown or been planted. It is not the same as deforestation, which is larger. Values between the FAO assessment years are interpolated by the World Bank.',
    source: { name: 'FAO Forest Resources Assessment, via the World Bank (indicator AG.LND.FRST.K2)', url: 'https://data.worldbank.org/indicator/AG.LND.FRST.K2', citation: 'Food and Agriculture Organization, Global Forest Resources Assessment; World Bank, World Development Indicators.', license: 'CC BY 4.0 (World Bank Open Data)' },
    async load(env) {
      const base = env.WB_BASE ?? 'https://api.worldbank.org/v2';
      const url = `${base}/country/WLD/indicator/AG.LND.FRST.K2?format=json&per_page=200&date=1990:2040`;
      const rows = parseWorldBank(JSON.parse(get(url, 'World Bank API'))).map((r) => ({ year: r.year, value: r.value / 1e6 }));
      if (rows.length < 20) throw new Error(`only ${rows.length} years of forest area returned (indicator changed?)`);
      return { rows, file: url };
    },
  },
];
