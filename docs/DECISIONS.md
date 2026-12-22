# Decisions log

One entry per decision, newest first. Format: **D# — title** · date · decided by (owner / agent-default / spike) · evidence link · consequences.

| # | Decision | Status | Evidence |
|---|---|---|---|
| D1 | UI layer: vanilla TypeScript vs React | open (default: vanilla) | |
| D2 | GIBS projection per use: EPSG:4326 custom tiling scheme vs EPSG:3857 | in test: `cesium.html` uses the 4326 scheme; test S-02 proves or refutes the tile-bounds alignment | `tests/spike/cesium.spec.ts` |
| D3 | SSP1-1.9 regional grids: pattern-scaled vs SSP1-2.6 grid with SSP1-1.9 global numbers | open (default: pattern-scaled, labelled) | |
| D4 | Cloud texture source | open (default: dated MODIS Terra+Aqua composite) | |
| D5 | Terrain: Cesium ion token or none | open (default: none until M3 needs it) | |
| D6 | FIRMS sensors given the possible 2026-11-01 product cessation | open (default: NOAA-20/21 VIIRS, verify in M0) | |
| D7 | Preview host | open | |
| D8 | Serverless host for the FIRMS job | open (default: same vendor as D7) | |
| D9 | Texture format: JPEG tiers in M1a, KTX2/Basis in M1b (staged so real imagery is on screen first; AC-03 stays red until KTX2) | decided 2026-11-15 (agent) | `scripts/textures/build-earth-textures.mjs` |
| D10 | Starfield is decorative and labelled as such until a real star catalogue is integrated | decided 2026-11-15 (agent) | `src/render/three/EarthStage.ts` |
| D11 | Clouds are a real MODIS-derived mask (bands 7-2-1, Terra+Aqua, 2 days); no procedural fallback. Delivered in M1c; KTX2 compression still pending | decided 2026-11-15 (agent) | `scripts/textures/build-clouds.mjs` |
| D12 | NASA GISTEMP is read with an in-repo, dependency-free classic-netCDF reader, tested against files from an independent writer (scipy). The file is NetCDF-3 classic per NASA-derived metadata seen in the wild; if NASA ever ships NetCDF-4/HDF5 the build says so on the page | decided 2026-11-28 (agent) | `scripts/data/netcdf-classic.mjs` |
| D13 | The scroll story is engine-agnostic: `StoryController` turns scroll position into camera, year, layers and text; GSAP/ScrollTrigger is a thin adapter on top; native scroll events are the fallback and the offline test driver. Sticky CSS frames, not ScrollTrigger pinning. The data panels appear only in their own chapter, and in free exploration | decided 2026-12-15 (agent) | `src/story/` |
| D14 | The AR6 scenario numbers are a small published table, so they are transcribed into `scripts/data/ar6-table.mjs` (offline, deterministic) and checked in tests against a second independent transcription. Sea level for SSP3-7.0 stays empty because the SPM text does not give it. The timeline extends to 2100 but turns orange and says "projection" past the last observed year; the observed layers state that they have nothing for those years | decided 2026-12-16 (agent) | `src/data/ar6.ts`, `src/ui/scenario-panel.ts` |
| D15 | Share links carry only what is validated and nothing else: the chapter (story) or year, layer, scenario and camera (free exploration). Social tags are static because the site is static hosting, so every link shares the same card; that card is rendered at build time from the real Blue Marble texture, never from a stand-in. The Share button shows the link even when the clipboard is refused | decided 2026-12-16 (agent) | `src/app/share.ts`, `scripts/textures/build-og.mjs` |
| D16 | In the story, a drag or swipe scrolls the page (the canvas ignores the pointer); dragging rotates the planet only in free exploration. AC-14 was adapted to enter free exploration before dragging. Reduced motion is honoured by CSS (all transitions and smooth scrolling off) and the test hook now reports the measured longest transition, not a constant | decided 2026-12-16 (agent) | `index.html`, `src/ui/a11y.ts` |
| D17 | Verification on the visitor's own device is a feature, not a debugging aid: Data sources > Run self-check scrolls the story, checks every chapter against the camera and years the HTML declares, times real frames, and lists load errors. It sends nothing; the visitor copies the report. This replaces asking for screenshots | decided 2026-12-17 (agent) | `src/ui/selfcheck.ts`, `src/app/errlog.ts` |
| D18 | The temperature layer has two independent sources: NASA's published global-mean table (small, text, verified) for every number, and the 2x2 grid only for the map. The grid failing, including the case I could not rule out where NASA ships NetCDF-4/HDF5, costs only the map and says why on the page and in the CI summary. A Python/h5py reader for that case was deliberately not written, because it could not be tested here | decided 2026-12-17 (agent) | `scripts/data/build-gistemp.mjs`, `scripts/data/gistemp-global.mjs` |
