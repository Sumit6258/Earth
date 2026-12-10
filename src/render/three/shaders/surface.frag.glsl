uniform sampler2D dayMap; uniform sampler2D nightMap; uniform vec3 sunDir; uniform float hasNight;
uniform sampler2D tempMap; uniform float tempOn; uniform vec3 rampColor[7];
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
// Diverging ramp: the same seven stops (-5, -2.5, -1, 0, 1, 2.5, 5 degrees C) as the legend; colours come from src/data/ramp.ts.
vec3 anomalyRamp(float a) {
  a = clamp(a, -5.0, 5.0);
  float s[7] = float[7](-5.0, -2.5, -1.0, 0.0, 1.0, 2.5, 5.0);
  for (int i = 0; i < 6; i++) {
    if (a <= s[i + 1]) return mix(rampColor[i], rampColor[i + 1], (a - s[i]) / (s[i + 1] - s[i]));
  }
  return rampColor[6];
}

void main() {
  vec3 N = normalize(vN), S = normalize(sunDir);
  vec3 albedo = texture2D(dayMap, vUv).rgb;
  if (tempOn > 0.001) {
    float raw = texture2D(tempMap, vUv).r * 255.0;          // 0 = no data, else (value * 10) + 128
    if (raw > 0.5) albedo = mix(albedo, anomalyRamp((raw - 128.0) / 10.0), 0.8 * tempOn);
  }
  float d = dot(N, S);
  float day = smoothstep(-0.06, 0.20, d);
  vec3 twilight = mix(vec3(1.0), vec3(1.0, 0.72, 0.52), exp(-d * d * 40.0) * 0.5);
  vec3 col = albedo * (0.045 + 1.05 * day) * twilight;
  if (hasNight > 0.5) {
    vec3 nl = texture2D(nightMap, vUv).rgb;
    float l = dot(nl, vec3(0.299, 0.587, 0.114));
    col += nl * smoothstep(0.03, 0.25, l) * (1.0 - day) * 1.6 * vec3(1.0, 0.82, 0.58);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
