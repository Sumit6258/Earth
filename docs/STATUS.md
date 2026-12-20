# EARTH — acceptance ledger

**Rules.** A row is `PASS` only when (1) every listed test passes on **both** projects (desktop and mobile) in a recorded run, and (2) the evidence files exist in the repository at the commit shown. Everything else is `FAIL`, `BLOCKED` (state the reason and the unblock action) or `NOT STARTED`. Rows marked *human* additionally need a named reviewer's sign-off in the last column. "Skipped" is not "passed". The agent updates this file in the same commit as the work; a milestone report may only cite rows from here.

| Row | Requirement (owner's acceptance table) | Milestone | Tests | Status | Evidence | Commit | Sign-off |
|---|---|---|---|---|---|---|---|
| R0 | Gate 0 environment verified | M0 | `node scripts/preflight.mjs` | VERIFIED ON GITHUB ACTIONS | CI run (user-reported) | | Preflight passed on the runner in M0 |
| R0b | Test harness trustworthy | M0 | H-01 … H-05 | NOT STARTED | `docs/evidence/M0/` | | |
| R0c | GIBS catalog snapshot (layers, formats, matrix sets, date coverage) | M0 | `node scripts/gibs-catalog.mjs` | NOT STARTED | `docs/evidence/M0/gibs-catalog.json` | | |
| R1 | Three.js: actual running cinematic Earth scene | M1 | AC-01, AC-03 | NOT STARTED | | | |
| R2 | GLSL: actual custom atmospheric and planetary shaders | M1 | AC-02 | BUILT; SHADERS COMPILE AND LINK; LOOK SEEN ON THE LIVE SITE | scripts/dev/compile-check.mjs | | All four shaders compile and link in WebGL2 here; the atmosphere and limb were seen in your screenshot of build 729b841. The temperature overlay shader has not been seen on the live globe |
| R2b | Non-WebGL fallback keeps content and data readable | M1 | AC-04 | NOT STARTED | | | |
| R3 | CesiumJS: actual interactive geographic globe | M2 | AC-05, AC-06 | SPIKE ONLY | tests/spike/cesium.spec.ts S-01..S-03 | | /cesium.html exists and its tests are written, but they have never run (no network or Cesium here) and you have not confirmed the page loads. The in-page handoff is not built |
| R4 | NASA imagery: at least one real satellite layer displayed | M2, M4 | AC-05, AC-09 | BUILT; BLUE MARBLE SEEN LIVE | your screenshot of build 729b841 | | Blue Marble confirmed on the live site. Night lights and clouds were unavailable on that build; later fixes are unconfirmed |
| R5 | GSAP: actual implemented animation timelines | M5 | AC-11 | CODE COMPLETE, NOT YET RUN IN CI | `src/story/gsap-adapter.ts` | | One scrubbed GSAP timeline per chapter (text in/out) plus a master scrubbed trigger. The GSAP code path has never executed in my sandbox (no npm); S-05 fails in CI unless engine is gsap |
| R6 | ScrollTrigger: at least three working scroll-controlled scenes | M5 | AC-11 | CODE COMPLETE, NOT YET RUN IN CI | `tests/spike/cesium.spec.ts` S-05 | | Four chapters. S-05 requires at least 3 scrubbed ScrollTrigger scenes. The same controller was exercised with native scrolling in a real browser here (S-05 and S-06 passed on desktop and mobile) |
| R7 | Visual identity: entire interface redesigned | M1–M6 | *human review of screenshot pack* | NOT STARTED | `docs/evidence/M*/` | | *human* |
| R8 | Time experience changes meaningful dated visual data | M4 | AC-09 | PARTIAL | L-01, L-02 | | One shared year drives the CO2 and temperature layers. Dated imagery in the time machine is not built yet |
| R9 | Environmental layers: real data with source attribution | M3 | AC-07 (×6), AC-08 | PARTIAL: 2 of 6 layers | L-01, L-02, L-03 | | CO2 (NOAA) and surface temperature (NASA GISTEMP) done. Fires, forest loss, sea surface temperature, sea ice remain |
| R10 | Future scenarios: scientifically grounded and labelled | M4 | AC-10 (×3) | PARTIAL: headline numbers only | L-04, U-19..U-21 | | Three AR6 scenarios as labelled projections (IPCC SPM Table SPM.1 and B.5.3, checked against the SPM text 2026-12-16): global temperature and sea level ranges. NOT done: gridded regional change on the globe, so the planet does not yet change with the scenario |
| R11 | Sharing: working deep links and social metadata | M5 | AC-12, AC-13 | CODE COMPLETE, TESTED OFFLINE; CARD IMAGE NOT YET SEEN ON THE LIVE SITE | S-07, S-08, U-22..U-24 | | Links restore year, layer, scenario, camera and chapter, and drop anything invalid. Social tags are in the page; the card image (public/og.jpg) is rendered from the real Blue Marble during the build, so AC-13 can only pass on the deployed site. AC-12 as written expects a dated SST layer, which does not exist yet |
| R12 | Responsive, fast, accessible on desktop and mobile | M6 | AC-14, AC-15, AC-16 | OWN CHECKS PASS OFFLINE; AC-14, AC-15, AC-16 RUN ONLY IN CI | P-01..P-05 (desktop and mobile) | | Controls at least 24/44 px in every state, skip link, visible focus, measured reduced motion, landmarks, names and 4.5:1 contrast checked by my own tests. axe itself and the real performance budget could not run here |
| R13 | Real-GPU frame rate and look verified on the preview URL | M6 | *human, `?perf=1` overlay* | SELF-CHECK BUILT; NEEDS ONE RUN ON YOUR DEVICE | P-06; Data sources > Run self-check | | The page can now walk its own story on your device, check each chapter, time the frames on your real GPU and list load errors. I need that report pasted to mark this row verified |

## Change log
| Date (UTC) | Row | From → To | Why | Commit |
|---|---|---|---|---|
