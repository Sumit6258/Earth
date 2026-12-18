#!/usr/bin/env node
/**
 * The social-preview card (public/og.jpg, 1200 x 630): a globe rendered from the real Blue Marble texture plus the title.
 * Never fails the build: if the texture is missing or anything goes wrong, it says so and exits 0 (links then simply have no picture).
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { renderGlobe } from './og-render.mjs';

const SRC = 'public/textures/earth_day_2k.jpg', OUT = 'public/og.jpg';
try {
  if (!fs.existsSync(SRC)) { console.log(`og: skipped, ${SRC} is not there`); process.exit(0); }
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = 1200, H = 630;
  const rgb = renderGlobe({ data, width: info.width, height: info.height, channels: info.channels }, { w: W, h: H, cx: 925, cy: 315, R: 255, lon0: 25, lat0: 18 });
  const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <g fill="#e8ebed" font-family="Georgia, 'Times New Roman', 'DejaVu Serif', serif">
      <text x="70" y="270" font-size="96" letter-spacing="30" font-weight="300">EARTH</text>
      <text x="74" y="330" font-size="34" font-style="italic" fill="#c3cace">A Living Planet. A Changing Future.</text>
    </g>
    <g fill="#9aa4ab" font-family="'DejaVu Sans Mono', Menlo, Consolas, monospace" font-size="20">
      <text x="74" y="400">Real NASA, NOAA and IPCC data:</text>
      <text x="74" y="430">temperature since 1880, CO₂ since 1958,</text>
      <text x="74" y="460">and three possible futures.</text>
      <text x="74" y="560" font-size="18" fill="#6b757c">earth.sumitsuman.com</text>
    </g></svg>`);
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: text }]).jpeg({ quality: 86, mozjpeg: true }).toFile(OUT);
  console.log(`og: wrote ${OUT} (${(fs.statSync(OUT).size / 1000).toFixed(0)} kB)`);
} catch (e) {
  console.log(`og: skipped (${e instanceof Error ? e.message : String(e)})`);
}
process.exit(0);
