// NASA's published global means: https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv
// Layout (verified against NASA-linked copies): a title line "Land-Ocean: Global Means", a blank line, then
//   Year,Jan,Feb,...,Dec,J-D,D-N,DJF,MAM,JJA,SON
// values in degrees C against 1951-1980 written like -.17 or 1.17, "***" where missing. J-D is the January-December annual mean.
export function parseGlobalMeans(text) {
  const out = [];
  let jd = 13;
  for (const raw of text.split(/\r?\n/)) {
    const cells = raw.split(',').map((c) => c.trim());
    if (cells[0] === 'Year') { const i = cells.indexOf('J-D'); if (i > 0) jd = i; continue; }
    if (!/^\d{4}$/.test(cells[0] ?? '')) continue;          // title, blank lines and anything else
    const v = cells[jd];
    if (!v || v.includes('*')) continue;                    // the current year has no annual mean yet
    const n = Number(v);
    if (Number.isFinite(n)) out.push({ year: Number(cells[0]), anomaly: n });
  }
  return out;
}
