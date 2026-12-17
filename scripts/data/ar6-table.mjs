// IPCC AR6 WGI headline scenario numbers, transcribed from the published Summary for Policymakers.
// Source: IPCC, 2021: Summary for Policymakers. In: Climate Change 2021: The Physical Science Basis.
//   Table SPM.1 (global surface temperature change vs 1850-1900, 20-year averages, best estimate and very likely range)
//   and section B.5.3 (likely global mean sea level rise by 2100 vs 1995-2014).
// Checked against the SPM text on 2026-12-16. SSP3-7.0 sea level is not stated in the SPM text, so it is left null, not filled from memory.

const t = (b1, l1, h1, b2, l2, h2, b3, l3, h3) => ({
  '2021-2040': { best: b1, low: l1, high: h1 },
  '2041-2060': { best: b2, low: l2, high: h2 },
  '2081-2100': { best: b3, low: l3, high: h3 },
});

export const AR6 = {
  baseline: '1850–1900',
  seaLevelBaseline: '1995–2014',
  periods: [
    { id: '2021-2040', label: 'Near term', from: 2021, to: 2040 },
    { id: '2041-2060', label: 'Mid-term', from: 2041, to: 2060 },
    { id: '2081-2100', label: 'Long term', from: 2081, to: 2100 },
  ],
  scenarios: [
    { id: 'ssp119', label: 'SSP1-1.9', name: 'very low emissions', featured: true, temperature: t(1.5, 1.2, 1.7, 1.6, 1.2, 2.0, 1.4, 1.0, 1.8), seaLevel2100: { low: 0.28, high: 0.55 } },
    { id: 'ssp126', label: 'SSP1-2.6', name: 'low emissions', featured: false, temperature: t(1.5, 1.2, 1.8, 1.7, 1.3, 2.2, 1.8, 1.3, 2.4), seaLevel2100: { low: 0.32, high: 0.62 } },
    { id: 'ssp245', label: 'SSP2-4.5', name: 'intermediate emissions', featured: true, temperature: t(1.5, 1.2, 1.8, 2.0, 1.6, 2.5, 2.7, 2.1, 3.5), seaLevel2100: { low: 0.44, high: 0.76 } },
    { id: 'ssp370', label: 'SSP3-7.0', name: 'high emissions', featured: false, temperature: t(1.5, 1.2, 1.8, 2.1, 1.7, 2.6, 3.6, 2.8, 4.6), seaLevel2100: null },
    { id: 'ssp585', label: 'SSP5-8.5', name: 'very high emissions', featured: true, temperature: t(1.6, 1.3, 1.9, 2.4, 1.9, 3.0, 4.4, 3.3, 5.7), seaLevel2100: { low: 0.63, high: 1.01 } },
  ],
  notes: [
    'These are scenarios, not forecasts: the IPCC is neutral on how likely each pathway is.',
    'Temperatures are 20-year averages against 1850–1900. The range is the very likely range (a 90% interval).',
    'Sea level ranges are the likely range (66%), against 1995–2014. Higher outcomes cannot be ruled out because of deep uncertainty about ice sheets.',
    'The temperature map layer uses a 1951–1980 baseline. These figures use 1850–1900, so the two are not on the same scale.',
  ],
  source: {
    name: 'IPCC AR6 WGI Summary for Policymakers, Table SPM.1 and section B.5.3',
    url: 'https://www.ipcc.ch/report/ar6/wg1/chapter/summary-for-policymakers/',
    citation: 'IPCC, 2021: Summary for Policymakers. In: Climate Change 2021: The Physical Science Basis. Contribution of Working Group I to the Sixth Assessment Report of the Intergovernmental Panel on Climate Change.',
    license: '© IPCC 2021. Reproduced with attribution for educational use; see the IPCC copyright policy.',
  },
};
