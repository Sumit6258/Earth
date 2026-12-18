// The social-card globe: an orthographic render of the equirectangular Blue Marble. Pure maths on raw pixels, so it is testable without a browser.
// Orientation: the point at the centre of the disc is (lon0, lat0); east is to the right, north is up.
export function renderGlobe(tex, o) {
  const { data, width: tw, height: th, channels: tc } = tex;
  const { w, h, cx, cy, R, lon0, lat0, flat = false } = o;
  const l0 = (lon0 * Math.PI) / 180, p0 = (lat0 * Math.PI) / 180, sinP0 = Math.sin(p0), cosP0 = Math.cos(p0);
  const sun = [-0.55, 0.5, 0.67]; const sn = Math.hypot(...sun); sun[0] /= sn; sun[1] /= sn; sun[2] /= sn;
  const out = Buffer.alloc(w * h * 3);
  const px = (ix, iy, c) => data[(Math.min(th - 1, Math.max(0, iy)) * tw + ((ix % tw) + tw) % tw) * tc + c];
  const sample = (u, v, c) => { // bilinear, wrapping in longitude
    const x = u * tw - 0.5, y = v * th - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    return (px(x0, y0, c) * (1 - fx) + px(x0 + 1, y0, c) * fx) * (1 - fy) + (px(x0, y0 + 1, c) * (1 - fx) + px(x0 + 1, y0 + 1, c) * fx) * fy;
  };
  const rim = [90, 150, 255];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - cx) / R, ny = (cy - (y + 0.5)) / R, r2 = nx * nx + ny * ny, r = Math.sqrt(r2), o3 = (y * w + x) * 3;
      let col = [0, 0, 0];
      if (r <= 1.0) {
        const z = Math.sqrt(Math.max(0, 1 - r2));
        const lat = Math.asin(Math.max(-1, Math.min(1, z * sinP0 + ny * cosP0)));
        const lon = l0 + Math.atan2(nx, z * cosP0 - ny * sinP0);
        const u = (((lon + Math.PI) / (2 * Math.PI)) % 1 + 1) % 1, v = (Math.PI / 2 - lat) / Math.PI;
        col = [sample(u, v, 0), sample(u, v, 1), sample(u, v, 2 % tc)];
        if (!flat) {
          const lam = nx * sun[0] + ny * sun[1] + z * sun[2];
          const shade = 0.07 + 0.93 * Math.pow(Math.max(0, Math.min(1, (lam + 0.12) / 1.12)), 0.85);
          const glow = Math.pow(1 - z, 3) * 0.55 * (0.35 + 0.65 * Math.max(0, lam + 0.3));
          col = col.map((c, i) => c * shade * (1 - glow) + rim[i] * glow * shade);
        }
        const cover = Math.max(0, Math.min(1, (1 - r) * R)); // one pixel of edge antialiasing
        col = col.map((c) => c * cover);
      } else if (!flat && r < 1.09) {
        const t = 1 - (r - 1) / 0.09, ang = Math.max(0, (nx / r) * sun[0] + (ny / r) * sun[1]);
        const a = Math.pow(t, 3) * 0.5 * (0.25 + 0.75 * ang);
        col = rim.map((c) => c * a);
      }
      out[o3] = Math.max(0, Math.min(255, Math.round(col[0]))); out[o3 + 1] = Math.max(0, Math.min(255, Math.round(col[1]))); out[o3 + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
    }
  }
  return out;
}
