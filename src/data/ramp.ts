/** One colour ramp, used by the globe shader (as uniforms) and by the legend (as CSS): they cannot drift apart. Diverging, blue = colder, red = warmer. */
export const RAMP_RANGE = 5; // degrees C either side of the 1951-1980 baseline
export const RAMP: [number, string][] = [[-5, '#2166ac'], [-2.5, '#67a9cf'], [-1, '#d1e5f0'], [0, '#f7f7f7'], [1, '#fddbc7'], [2.5, '#ef8a62'], [5, '#b2182b']];
export const rampCss = () => `linear-gradient(90deg, ${RAMP.map(([v, c]) => `${c} ${(((v + RAMP_RANGE) / (2 * RAMP_RANGE)) * 100).toFixed(1)}%`).join(', ')})`;
