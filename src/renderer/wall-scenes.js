// Cómo se dibuja cada fondo animado (los estilos están en shared/walls.js; quien los pone en pantalla es wall-page.js).
// Cada uno tiene hasta tres capas, de atrás hacia adelante:
//   pre    (opcional) otro shader más pequeño que se dibuja antes y que `frag` lee como la textura P; `table()`, lo mismo con números fijos.
//   frag   un shader (WebGL2) con lo que se mueve entero: cielo, niebla, telas. Se calcula a `scale` del tamaño real y se estira: lo
//          suave no pierde nada y la gráfica trabaja varias veces menos.
//   still  un dibujo quieto y nítido (siluetas), que se pinta una sola vez.
//   fx     lo pequeño que se mueve (estrellas, luciérnagas), en cada cuadro.
// Uniformes de todos: R tamaño · T segundos · y los que agregue `uniforms(hora)`.
const WALL_SCENES = (() => {
  "use strict";
  // --- Lo común de los shaders ---
  const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 R; uniform float T; out vec4 O;
float h1(uint n){ n = (n << 13U) ^ n; n = n * (n * n * 15731U + 789221U) + 1376312589U; return float(n & 0x7fffffffU) / float(0x7fffffff); }
float h2(vec2 p){ ivec2 i = ivec2(floor(p)); return h1(uint(i.x) * 1597U + uint(i.y) * 51749U + 7U); }
float ns(vec2 p){ vec2 f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(p), h2(p + vec2(1, 0)), f.x), mix(h2(p + vec2(0, 1)), h2(p + vec2(1, 1)), f.x), f.y); }
const mat2 M = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p, int o){ float a = .5, s = 0.; for (int i = 0; i < o; i++) { s += a * ns(p); p = M * p + 3.7; a *= .5; } return s; }
void done(vec3 c){ c += (h2(gl_FragCoord.xy + fract(T) * 91.) - .5) / 200.; O = vec4(c, 1.); }
`;
  // Azar que siempre da lo mismo: el dibujo no cambia cada vez que se abre
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  // Una cordillera: alturas 0…1 por desplazamiento del punto medio
  function ridge(rand, rough, n = 1024) {
    const h = new Float32Array(n + 1);
    h[0] = rand(); h[n] = rand();
    for (let step = n, amp = 1; step > 1; step /= 2, amp *= rough) for (let i = step / 2; i < n; i += step) h[i] = (h[i - step / 2] + h[i + step / 2]) / 2 + (rand() - 0.5) * amp;
    const lo = Math.min(...h), hi = Math.max(...h);
    return h.map((v) => (v - lo) / (hi - lo));
  }
  // Picos de verdad: varios triángulos de distinto alto, con el filo quebrado
  function peaks(rand, count, n = 1024) {
    const rough = ridge(rand, 0.6, n), list = Array.from({ length: count }, (_, i) => ({ u: (i + 0.5 + (rand() - 0.5) * 0.8) / count, y: 0.42 + rand() * 0.58, l: 3 + rand() * 3.4, r: 3 + rand() * 3.4 }));
    const h = rough.map((v, i) => { const u = i / n; let top = 0.12; for (const p of list) top = Math.max(top, p.y - Math.abs(u - p.u) * (u < p.u ? p.l : p.r)); return top + (v - 0.5) * 0.24; });
    const lo = Math.min(...h), hi = Math.max(...h);
    return h.map((v) => (v - lo) / (hi - lo));
  }
  const at = (h, u) => { const x = Math.max(0, Math.min(0.99999, u)) * (h.length - 1), i = Math.floor(x); return h[i] + (h[i + 1] - h[i]) * (x - i); };
  function pine(c, x, y, s, rand) { // un pino: la base en (x, y), s de alto
    const w = s * 0.2, tiers = Math.max(6, Math.round(s / 9));
    c.beginPath(); c.moveTo(x, y - s);
    for (let i = 1; i <= tiers; i++) { const k = i / tiers, r = w * k * (0.75 + rand() * 0.45); c.lineTo(x + r, y - s * (1 - k) + s * 0.03); c.lineTo(x + r * 0.45, y - s * (1 - k)); }
    for (let i = tiers; i >= 1; i--) { const k = i / tiers, r = w * k * (0.75 + rand() * 0.45); c.lineTo(x - r * 0.45, y - s * (1 - k)); c.lineTo(x - r, y - s * (1 - k) + s * 0.03); }
    c.closePath(); c.fill();
  }
  function glow(size, stops) { // un punto de luz ya pintado, para repetirlo barato
    const s = document.createElement("canvas"); s.width = s.height = size;
    const c = s.getContext("2d"), g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g; c.fillRect(0, 0, size, size);
    return s;
  }
  // Estrellas que titilan; `free(u, v)` dice si ahí hay cielo (u, v de 0 a 1) y `drift` cuánto se corren
  function stars({ n, seed, free = () => true, drift = 0, alpha = () => 1 }) {
    const rand = rng(seed), list = [];
    while (list.length < n) { const u = rand(), v = rand(), size = 0.45 + rand() ** 5 * 1.9; list.push({ u, v, size, sp: 0.4 + rand() * 1.8, ph: rand() * 7, hue: rand() }); }
    let dot = null;
    return (c, w, h, time) => {
      dot ??= glow(32, [[0, "rgba(255,255,255,1)"], [0.12, "rgba(235,242,255,.95)"], [0.3, "rgba(190,210,255,.28)"], [1, "rgba(160,190,255,0)"]]);
      const all = alpha();
      if (all <= 0.01) return;
      for (const s of list) {
        const u = (((s.u + time * drift * s.size) % 1) + 1) % 1;
        if (!free(u, s.v)) continue;
        c.globalAlpha = all * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.sp + s.ph)) ** 1.5) * Math.min(1, 0.4 + s.size * 0.5);
        const r = s.size * 4.2 * (h / 1000);
        c.drawImage(dot, u * w - r, s.v * h - r, r * 2, r * 2);
      }
      c.globalAlpha = 1;
    };
  }

  // --- Aurora: cortinas de luz sobre una cordillera y su reflejo en el lago ---
  const HORIZON = 0.27; // desde abajo
  function auroraRidges() { const r = rng(21); return [peaks(r, 8), ridge(r, 0.5), ridge(r, 0.48)]; }
  const AUR = { far: [0.075, 0.2], mid: [0.045, 0.12], near: [0.0, 0.06] }; // [mínimo, alto extra] sobre el horizonte, en alturas de pantalla

  // --- Cumbres: los colores de cada hora ---
  // [hora, cielo arriba, cielo abajo, montaña lejana, montaña cercana, sol o luna, estrellas]
  const DAY = [
    [0, [8, 12, 34], [28, 40, 82], [38, 52, 96], [7, 10, 24], [190, 210, 255], 1],
    [4.8, [12, 18, 48], [52, 58, 108], [58, 66, 116], [10, 13, 32], [200, 210, 255], 0.9],
    [5.9, [52, 66, 124], [255, 158, 120], [150, 112, 142], [32, 28, 56], [255, 190, 140], 0.15],
    [7.2, [88, 142, 204], [255, 214, 168], [154, 164, 192], [38, 52, 76], [255, 236, 196], 0],
    [10, [58, 132, 208], [184, 220, 240], [138, 174, 204], [30, 62, 82], [255, 250, 232], 0],
    [15.5, [62, 126, 200], [214, 222, 224], [146, 168, 194], [34, 56, 78], [255, 244, 214], 0],
    [17.3, [66, 82, 150], [255, 178, 112], [178, 118, 128], [44, 34, 62], [255, 206, 138], 0],
    [18.2, [40, 38, 96], [240, 106, 104], [128, 72, 118], [28, 20, 48], [255, 150, 110], 0.2],
    [19.2, [16, 20, 58], [92, 66, 122], [70, 58, 112], [14, 13, 34], [210, 214, 255], 0.8],
    [24, [8, 12, 34], [28, 40, 82], [38, 52, 96], [7, 10, 24], [190, 210, 255], 1],
  ];
  function dayAt(hour) {
    const i = Math.max(0, DAY.findIndex((d) => d[0] > hour) - 1), a = DAY[i], b = DAY[i + 1] ?? DAY[0];
    let k = Math.max(0, Math.min(1, (hour - a[0]) / (b[0] - a[0] || 1))); k = k * k * (3 - 2 * k);
    const mix = (p, q) => p.map((v, j) => (v + (q[j] - v) * k) / 255);
    const sun = hour > 5.4 && hour < 18.6; // el sol cruza de izquierda a derecha; de noche, la luna
    const arc = sun ? (hour - 5.4) / 13.2 : ((hour + 24 - 18.6) % 24) / 10.8;
    return { top: mix(a[1], b[1]), low: mix(a[2], b[2]), far: mix(a[3], b[3]), near: mix(a[4], b[4]), orb: mix(a[5], b[5]), stars: a[6] + (b[6] - a[6]) * k,
      pos: [-0.72 + 1.44 * arc, 0.36 + 0.29 * Math.sin(Math.PI * arc)], moon: sun ? 0 : 1 };
  }
  let cumbresNight = 0;

  return {
  aurora: {
    scale: 0.42,
    frag: HEAD + `
vec3 sky(vec2 p){
  vec3 c = mix(vec3(.018, .085, .125), vec3(.010, .018, .062), smoothstep(0., .55, p.y));
  c += vec3(.02, .10, .09) * exp(-p.y * 7.);
  for (int i = 0; i < 3; i++) {
    float f = float(i), x = p.x * (1.05 + f * .22) + f * 3.1;
    float base = .215 + f * .085 + .075 * sin(x * 1.9 + T * .055 + f * 2.) + .10 * (ns(vec2(x * 1.3 - T * .035, f * 9.)) - .5) + .028 * sin(x * 6. - T * .11 + f);
    float d = p.y - base;
    float body = smoothstep(-.014, .022, d) * exp(-max(d, 0.) * (6.2 - f * 1.2));
    float fold = x * 22. + 5. * ns(vec2(x * 3.5 + T * .06, f * 3.));
    float rays = .34 + .42 * ns(vec2(fold, T * .16 + f)) + .42 * ns(vec2(fold * 2.7 + 4., T * .28)) ;
    float on = smoothstep(.22, .72, ns(vec2(x * .85 - T * .022 + f * 5., T * .018 + f)));
    vec3 tone = mix(vec3(.10, .98, .56), vec3(.10, .62, .95), smoothstep(.02, .20, d));
    tone = mix(tone, vec3(.56, .22, .98), smoothstep(.12, .42, d));
    c += tone * body * rays * on * (1.02 - f * .24);
    c += vec3(.05, .34, .26) * exp(-abs(d) * 7.) * on * .17;
  }
  return c;
}
void main(){
  vec2 q = gl_FragCoord.xy / R; vec2 p = vec2((q.x - .5) * R.x / R.y, q.y - ${HORIZON});
  vec3 c;
  if (p.y >= 0.) c = sky(p);
  else {
    float d = -p.y, k = d / ${HORIZON};
    float w = (ns(vec2(p.x * 5., d * 90. / (.35 + k) - T * .5)) - .5) * (.012 + .05 * k);
    c = sky(vec2(p.x + w, d * 1.28 + w * .8)) * mix(.62, .30, k) + vec3(.004, .018, .030);
    c += vec3(.10, .32, .28) * smoothstep(.80, 1., ns(vec2(p.x * 7. + w * 20., d * 150. / (.3 + k) - T * .35))) * .10 * (1. - k);
  }
  done(1. - exp(-c * 1.35));
}`,
    still(c, w, h) {
      const [far, mid, near] = auroraRidges(), y0 = h * (1 - HORIZON), rand = rng(5);
      const top = (line, [lo, hi], u) => (lo + hi * at(line, u)) * h;
      const fill = (line, range, color, flip) => {
        c.beginPath(); c.moveTo(0, y0);
        for (let x = 0; x <= w; x += 2) c.lineTo(x, y0 + (flip ? 0.52 : -1) * top(line, range, x / w));
        c.lineTo(w, y0); c.closePath(); c.fillStyle = color; c.fill();
      };
      const grad = (a, b, y1) => { const g = c.createLinearGradient(0, y0 - y1 * h, 0, y0); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
      // el reflejo, primero y más tenue
      c.globalAlpha = 0.5; fill(far, AUR.far, "#0a2230", true); c.globalAlpha = 0.62; fill(mid, AUR.mid, "#071823", true); c.globalAlpha = 0.7; fill(near, AUR.near, "#040e16", true); c.globalAlpha = 1;
      fill(far, AUR.far, grad("#1b4a56", "#0f2f3f", 0.27));
      // nieve en las cumbres: un manto que baja más donde la montaña es más alta, con el borde quebrado
      const edge = ridge(rng(77), 0.8, 2048);
      for (let i = 1; i <= 12; i++) { const depth = 0.105 * (i / 12), alpha = 0.042; // muchas capas tenues: se desvanece hacia abajo
        c.beginPath();
        for (let x = 0; x <= w; x += 2) c.lineTo(x, y0 - top(far, AUR.far, x / w));
        for (let x = w; x >= 0; x -= 2) { const u = x / w, high = Math.max(0, at(far, u) - 0.3) * 1.5; c.lineTo(x, y0 - top(far, AUR.far, u) + high * depth * h * (0.25 + 1.1 * at(edge, u))); }
        c.closePath(); c.fillStyle = `rgba(190, 240, 232, ${alpha})`; c.fill();
      }
      fill(mid, AUR.mid, grad("#0d2c3a", "#0a2230", 0.165));
      fill(near, AUR.near, grad("#071a24", "#05131b", 0.06));
      // la orilla: una franja de pinos lejanos
      c.fillStyle = "#04111a";
      for (let x = -10; x < w + 10; x += h * (0.004 + rand() * 0.008)) pine(c, x, y0 + 2, h * (0.010 + 0.030 * at(near, Math.max(0, Math.min(1, x / w))) * (0.4 + rand())), rand);
      c.fillRect(0, y0 - 1, w, h * 0.004);
      const mist = c.createLinearGradient(0, y0 - h * 0.05, 0, y0 + h * 0.04); mist.addColorStop(0, "rgba(120, 230, 205, 0)"); mist.addColorStop(0.55, "rgba(110, 200, 215, .05)"); mist.addColorStop(1, "rgba(120, 230, 205, 0)");
      c.fillStyle = mist; c.fillRect(0, y0 - h * 0.05, w, h * 0.09);
      // los pinos de cerca, en las dos esquinas de abajo
      c.fillStyle = "#02080d";
      for (const side of [0, 1]) for (let i = 0; i < 15; i++) { const k = i / 15, x = side ? w - k * w * 0.27 : k * w * 0.27; pine(c, x + (rand() - 0.5) * h * 0.02, h * (1.03 + k * 0.05), h * (0.36 - 0.27 * k) * (0.72 + rand() * 0.45), rand); }
      const floor = c.createLinearGradient(0, h * 0.93, 0, h); floor.addColorStop(0, "rgba(2, 8, 13, 0)"); floor.addColorStop(1, "rgba(2, 8, 13, .92)"); c.fillStyle = floor; c.fillRect(0, h * 0.93, w, h * 0.07);
    },
    fx() {
      const [far, mid] = auroraRidges();
      const free = (u, v) => 1 - v > HORIZON + Math.max(AUR.far[0] + AUR.far[1] * at(far, u), AUR.mid[0] + AUR.mid[1] * at(mid, u)) + 0.006;
      return stars({ n: 260, seed: 9, free });
    },
  },

  cumbres: {
    scale: 0.75,
    table() { // 5 filas (de la más lejana a la más cercana) × 2048: a qué altura de la pantalla va su filo
      const W = 2048, data = new Float32Array(W * 5);
      for (let i = 0; i < 5; i++) {
        const rand = rng(300 + i * 7), knots = Array.from({ length: 512 }, rand), k = i / 4, zoom = 2.7 - 0.8 * k, low = 0.3 - 0.265 * k ** 0.85, high = 0.31 - 0.08 * k;
        const noise = (x) => { const n = Math.floor(x), f = x - n, e = f * f * (3 - 2 * f); return knots[n & 511] + (knots[(n + 1) & 511] - knots[n & 511]) * e; };
        for (let x = 0; x < W; x++) { let u = (x / W) * zoom + 0.37, a = 0.5, h = 0; for (let o = 0; o < 8; o++) { h += a * (1 - Math.abs(2 * noise(u) - 1)); u = u * 2.03 + 11.7; a *= 0.47; } data[i * W + x] = low + high * h; }
      }
      return { w: W, h: 5, data };
    },
    uniforms(hour) { const d = dayAt(hour); cumbresNight = d.stars; return { uTop: d.top, uLow: d.low, uFar: d.far, uNear: d.near, uOrb: d.orb, uPos: d.pos, uMoon: [d.moon] }; },
    frag: HEAD + `
uniform vec3 uTop, uLow, uFar, uNear, uOrb; uniform vec2 uPos; uniform float uMoon;
uniform highp sampler2D P; // el perfil de cada cordillera (table): se calcula una vez, no en cada punto de cada cuadro
float rid(float x, int row){ x = clamp(x, 0., .9999) * 2047.; int k = int(x); return mix(texelFetch(P, ivec2(k, row), 0).r, texelFetch(P, ivec2(k + 1, row), 0).r, fract(x)); }
void main(){
  vec2 q = gl_FragCoord.xy / R; vec2 p = vec2((q.x - .5) * R.x / R.y, q.y);
  float up = smoothstep(.30, 1., p.y);
  vec3 c = mix(uLow, uTop, pow(up, .72));
  vec2 s = p - vec2(uPos.x, uPos.y); float r = length(s);
  c += uOrb * (exp(-r * 4.2) * .34 + exp(-r * 13.) * .30) * mix(1., .45, uMoon);
  float disc = smoothstep(.0352, .0335, r);
  float marks = mix(1., .80 + .20 * ns(s * 70. + 5.), uMoon);
  c = mix(c, mix(max(c, uOrb), uOrb * marks, uMoon), disc);
  // De la cordillera más cercana a la más lejana: donde una ya tapa, no se calcula lo de atrás
  vec3 land = vec3(0.); float open = 1.;
  for (int i = 4; i >= 0 && open > .004; i--) {
    float f = float(i), k = f / 4., y = rid(q.x, i), e = 1.2 / R.y;
    float m = smoothstep(e, -e, p.y - y);
    if (m <= 0.) continue;
    vec3 col = mix(uFar, uNear, pow(k, .8));
    // cada una se hunde en su propia niebla, que se mueve
    float fog = smoothstep(y + .004, y - .20 + k * .05, p.y);
    float drift = fbm(vec2(p.x * 2.2 + T * .012 * (1. + f * .5) + f * 4., p.y * 5. - T * .004), 3);
    col = mix(col, mix(uLow, uFar, .35 + k * .35), fog * smoothstep(.12, .74, drift) * mix(1., .34, k));
    land += open * m * col; open *= 1. - m;
  }
  if (open > .004 && p.y > .40) { // nubes altas, alargadas por el viento
    float cl = fbm(vec2(p.x * 1.5 - T * .006, p.y * 6.5 + T * .002), 5);
    cl = smoothstep(.50, .86, cl) * smoothstep(.40, .62, p.y) * smoothstep(1.05, .74, p.y);
    c = mix(c, mix(uLow, uOrb, .45), cl * .55);
  }
  c = land + open * c;
  c *= 1. - .22 * smoothstep(.55, 1.25, length((q - .5) * vec2(1.25, 1.1)));
  done(c);
}`,
    fx() { return stars({ n: 210, seed: 33, free: (_u, v) => v < 0.46, alpha: () => cumbresNight }); },
  },

  nebulosa: {
    scale: 0.34,
    frag: HEAD + `
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * R) / R.y; float t = T * .011;
  float a = .32; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
  vec2 q = p * 1.55 + vec2(3.2, 1.4);
  vec2 w = vec2(fbm(q + t, 4), fbm(q + vec2(5.2, 1.3) - t * .8, 4));
  vec2 v = vec2(fbm(q + 2.4 * w + vec2(1.7, 9.2) + t * .6, 5), fbm(q + 2.4 * w + vec2(8.3, 2.8) - t * .5, 5));
  float n = fbm(q + 2.6 * v, 6);
  float band = exp(-pow(p.y * 2.1 + .55 * (w.x - .5), 2.) * 2.1);
  float gas = smoothstep(.26, .80, n) * band;
  vec3 c = vec3(.010, .010, .034) + vec3(.022, .018, .075) * smoothstep(.9, 0., length(p));
  c += vec3(.16, .13, .62) * gas * 1.05;
  c += vec3(.86, .20, .62) * pow(smoothstep(.42, .92, v.x + .14), 1.7) * gas * 1.25;
  c += vec3(.12, .62, .92) * pow(smoothstep(.46, .92, v.y + .12), 2.) * band * .62;
  c += vec3(1., .72, .55) * pow(smoothstep(.50, .84, n), 3.) * band * 1.15;
  float dust = smoothstep(.46, .66, fbm(q * 1.9 + 3. * w + 11., 6)) * band;
  c *= 1. - .74 * dust;
  float core = length(p - vec2(.20, -.02));
  c += vec3(1., .66, .60) * exp(-core * 6.5) * .24;
  c = 1. - exp(-c * 1.7);
  c *= 1. - .35 * smoothstep(.45, 1.1, length(p));
  done(c);
}`,
    fx() {
      const small = stars({ n: 420, seed: 71, drift: 0.00016 }), rand = rng(Date.now() & 0xffff);
      const big = Array.from({ length: 7 }, () => ({ u: 0.06 + rng(rand() * 1e6)() * 0.88, v: 0.05 + rand() * 0.8, s: 0.6 + rand() * 0.8, ph: rand() * 7 }));
      const halo = glow(128, [[0, "rgba(255,255,255,1)"], [0.05, "rgba(230,225,255,.8)"], [0.18, "rgba(170,150,255,.18)"], [1, "rgba(120,110,255,0)"]]);
      let next = 6, shot = null; // una estrella fugaz de vez en cuando
      return (c, w, h, time) => {
        small(c, w, h, time);
        for (const b of big) {
          const x = b.u * w, y = b.v * h, r = b.s * h * 0.02 * (0.9 + 0.1 * Math.sin(time * 0.9 + b.ph));
          c.globalAlpha = 0.85; c.drawImage(halo, x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
          c.globalAlpha = 0.5; c.drawImage(halo, x - r * 3, y - r * 0.09, r * 6, r * 0.18); c.drawImage(halo, x - r * 0.09, y - r * 3, r * 0.18, r * 6);
        }
        c.globalAlpha = 1;
        if (!shot && time > next) shot = { at: time, x: 0.15 + rand() * 0.6, y: 0.05 + rand() * 0.3, dx: 0.24 + rand() * 0.1, dy: 0.10 + rand() * 0.08 };
        if (!shot) return;
        const k = (time - shot.at) / 0.9;
        if (k >= 1) { shot = null; next = time + 14 + rand() * 26; return; }
        const x = (shot.x + shot.dx * k) * w, y = (shot.y + shot.dy * k) * h, tx = x - shot.dx * w * 0.32, ty = y - shot.dy * h * 0.32;
        const g = c.createLinearGradient(x, y, tx, ty); g.addColorStop(0, `rgba(255,255,255,${Math.sin(Math.PI * k) * 0.9})`); g.addColorStop(1, "rgba(190,180,255,0)");
        c.strokeStyle = g; c.lineWidth = h * 0.0018; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();
      };
    },
  },

  lluvia: {
    scale: 0.6,
    // la ciudad va aparte y en pequeño (está desenfocada): el vidrio la mira dos veces por punto, directa y a través de las gotas
    pre: { scale: 0.26, frag: HEAD + `
// La ciudad desenfocada detrás del vidrio: discos de luz en tres distancias
vec3 city(vec2 p){
  vec3 c = mix(vec3(.050, .070, .115), vec3(.020, .036, .072), smoothstep(-.4, .5, p.y));
  c += vec3(.20, .105, .05) * exp(-abs(p.y + .30) * 5.) + vec3(.03, .09, .16) * exp(-abs(p.y + .08) * 3.2);
  for (int l = 0; l < 3; l++) {
    float f = float(l), z = 4.2 + f * 3.1;
    vec2 g = p * z + vec2(f * 7.7 + T * (l == 0 ? .035 : .0), f * 3.3); vec2 id = floor(g);
    for (int k = 0; k < 9; k++) {
      vec2 o = id + vec2(k % 3 - 1, k / 3 - 1); float a = h2(o + f * 40.), b = h2(o + f * 40. + 90.);
      vec2 ctr = o + .5 + (vec2(a, b) - .5) * .8; float y = (ctr.y - f * 3.3) / z;
      float dens = smoothstep(.34, -.12, y) * smoothstep(-.62, -.30, y + .06);
      if (h2(o + f * 40. + 17.) > dens * .85) continue;
      float r = .26 + .20 * b, d = length(g - ctr);
      float disc = smoothstep(r, r - .07, d) * (.62 + .38 * smoothstep(r * .55, r, d));
      vec3 tone = a < .42 ? vec3(1., .60, .24) : a < .62 ? vec3(1., .30, .22) : a < .84 ? vec3(.38, .72, 1.) : vec3(.88, .95, 1.);
      float blink = .80 + .20 * sin(T * (.25 + a) + b * 40.);
      c += tone * disc * blink * (.40 - f * .08);
    }
  }
  return c;
}
void main(){ vec2 p = (gl_FragCoord.xy - .5 * R) / R.y; O = vec4(sqrt(min(city(p * 1.25) * .5, 1.)), 1.); }` },
    frag: HEAD + `
uniform sampler2D P;
vec3 city(vec2 p){ vec3 c = texture(P, p / 1.25 * vec2(R.y / R.x, 1.) + .5).rgb; return c * c * 2.; }
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * R) / R.y;
  vec2 off = vec2(0.); float wet = 0., rim = 0.;
  // gotas quietas que nacen y se secan
  for (int l = 0; l < 2; l++) {
    float z = l == 0 ? 17. : 34.; vec2 g = p * z + float(l) * 5.3, id = floor(g), f = fract(g) - .5;
    float a = h2(id + float(l) * 60.), b = h2(id + 31. + float(l) * 60.);
    float life = fract(T * (.018 + .03 * b) + a * 9.), r = (.10 + .22 * b * b) * smoothstep(0., .08, life) * smoothstep(1., .72, life) * step(.42, a);
    vec2 d = f - (vec2(b, fract(a * 17.)) - .5) * .5; d.y *= .88; float e = length(d);
    float m = smoothstep(r, r * .72, e) * step(.02, r);
    off += -d / max(r, .02) * m * (l == 0 ? .30 : .20); wet = max(wet, m);
    rim += m * smoothstep(.25, 1., dot(normalize(d + 1e-4), normalize(vec2(-.5, .85)))) * smoothstep(r * .35, r * .9, e);
  }
  // gotas que bajan a tirones y dejan su rastro
  for (int l = 0; l < 2; l++) {
    float z = l == 0 ? 7. : 11.5; float cx = floor(p.x * z + float(l) * 3.7), fx = fract(p.x * z + float(l) * 3.7) - .5;
    float a = h2(vec2(cx, 3. + float(l) * 9.)), b = h2(vec2(cx, 71. + float(l) * 9.));
    if (a < .30) continue;
    float per = 9. + 13. * b, ph = T / per + a * 13., n = floor(ph), t = fract(ph);
    float go = t + .030 * sin(t * 38.) + .012 * sin(t * 91.); // baja, se frena, sigue
    float y0 = .62 - go * 1.35, sway = (h2(vec2(cx, n)) - .5) * .55;
    float wx = sway + .09 * sin(p.y * 21. + a * 30.) + .04 * sin(p.y * 47. + b * 9.);
    vec2 d = vec2((fx - sway - .09 * sin(y0 * 21. + a * 30.) - .04 * sin(y0 * 47. + b * 9.)) / z, p.y - y0);
    float r = (.0105 + .0075 * b) * (l == 0 ? 1.25 : .9);
    d.y *= d.y > 0. ? .62 : 1.; float e = length(d), m = smoothstep(r, r * .74, e);
    off += -d / r * m * .34; wet = max(wet, m);
    rim += m * smoothstep(.25, 1., dot(normalize(d + 1e-5), normalize(vec2(-.5, .85)))) * smoothstep(r * .35, r * .9, e);
    // el rastro: gotitas que se van secando
    float up = p.y - y0, col = abs(fx - wx) / z;
    float beadY = floor(p.y * 70.), bs = h2(vec2(cx * 3. + beadY, n + 5.)); vec2 bd = vec2((fx - wx) / z, (fract(p.y * 70.) - .5) / 70.);
    float br = .0052 * bs * smoothstep(.48, .0, up) * step(.012, up), bm = smoothstep(br, br * .6, length(bd)) * step(.0012, br);
    off += -bd / max(br, .001) * bm * .22; wet = max(wet, bm);
    wet = max(wet, smoothstep(.0055, .001, col) * step(.0, up) * smoothstep(.40, .0, up) * .22);
  }
  vec3 fog = city(p * .92) * .74 + vec3(.020, .032, .050);
  fog *= .88 + .24 * fbm(p * 3. + 4., 3);
  vec3 c = fog;
  if (wet > .001) c = mix(fog, city(p + off * .62) * 1.45 + .012, wet);
  c += vec3(.62, .78, .95) * rim * .17;
  c = 1. - exp(-c * 1.95); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.42); c = c * c * .55 + c * .55;
  c *= 1. - .30 * smoothstep(.45, 1.05, length(p));
  done(c);
}`,
  },

  seda: {
    scale: 0.5,
    frag: HEAD + `
// Una tela que ondula: su altura, y con ella la luz en cada pliegue
float cloth(vec2 p, float t){
  p += .34 * vec2(sin(p.y * 1.25 + t * .62), cos(p.x * 1.05 - t * .48));
  p += .20 * vec2(sin(p.y * 2.5 - t * .41 + 1.7), sin(p.x * 2.1 + t * .53));
  float d = p.x * .72 + p.y * 1.10;
  return sin(d * 2.5 + 1.15 * sin(p.x * 1.1 - t * .32)) * .52 + sin(d * 5.3 - p.x * 1.6 + t * .27) * .17 + sin(d * 9.5 + p.x * 2.4 - t * .20) * .045;
}
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * R) / R.y * 1.42; float t = T * .19; vec2 e = vec2(.006, 0.);
  float h = cloth(p, t); vec3 n = normalize(vec3((cloth(p - e.xy, t) - cloth(p + e.xy, t)) / .012, (cloth(p - e.yx, t) - cloth(p + e.yx, t)) / .012, 2.1));
  vec3 L = normalize(vec3(-.52, .62, .58)), V = vec3(0., 0., 1.);
  float dif = clamp(dot(n, L), 0., 1.), spec = pow(clamp(dot(reflect(-L, n), V), 0., 1.), 16.), sheen = pow(1. - clamp(n.z, 0., 1.), 2.2);
  float m = clamp(.52 + .46 * sin(p.x * .95 + p.y * .8 + h * .7 - t * .22), 0., 1.);
  vec3 a = vec3(.17, .11, .56), b = vec3(.66, .17, .60), d = vec3(1., .44, .32);
  vec3 base = m < .52 ? mix(a, b, smoothstep(0., .52, m)) : mix(b, d, smoothstep(.52, 1., m));
  vec3 c = base * (.24 + 1.42 * dif * dif) + mix(vec3(.75, .45, 1.), vec3(1., .74, .60), m) * spec * .40 + base * sheen * .62;
  c *= .74 + .26 * smoothstep(-.7, .5, h);
  c = 1. - exp(-c * 1.42);
  c *= 1. - .30 * smoothstep(.75, 1.7, length(p));
  done(c);
}`,
  },

  luciernagas: {
    scale: 0.38,
    frag: HEAD + `
void main(){
  vec2 q = gl_FragCoord.xy / R; vec2 p = vec2((q.x - .5) * R.x / R.y, q.y);
  vec2 s = p - vec2(.18, .80);
  vec3 c = mix(vec3(.012, .050, .052), vec3(.085, .275, .265), exp(-dot(s, s) * 2.1));
  c += vec3(.36, .56, .48) * exp(-dot(s, s) * 9.) * .34;
  // tres filas de troncos que se pierden en la niebla
  for (int i = 0; i < 3; i++) {
    float f = float(i), z = 13. - f * 3.8, x = p.x * z + f * 5.7 + .16 * sin(p.y * 2.6 + f * 2.), id = floor(x), a = h2(vec2(id, f + 3.));
    float w = (.085 + .15 * a * a) * (1. + .75 * exp(-p.y * 8.)), d = abs(fract(x) - .5 - (h2(vec2(id, f + 20.)) - .5) * .5);
    float tr = smoothstep(w + .022, w - .01, d) * step(.18, a);
    vec3 col = mix(vec3(.050, .172, .168), vec3(.012, .050, .050), f / 2.);
    c = mix(c, col, tr * (.52 + .20 * f));
    float mist = fbm(vec2(p.x * 1.9 + T * .016 * (1. + f) + f * 9., p.y * 3.4 - T * .006), 4);
    c = mix(c, vec3(.090, .255, .238), smoothstep(.60, .02, p.y) * smoothstep(.28, .78, mist) * (.52 - f * .10));
  }
  // rayos de luna entre las copas
  float an = atan(s.x, -s.y + .35);
  float ray = smoothstep(.46, .86, ns(vec2(an * 13. + T * .018, 2.))) * .7 + smoothstep(.5, .9, ns(vec2(an * 27. - T * .025, 8.))) * .3;
  c += vec3(.32, .58, .50) * ray * smoothstep(1.05, .08, length(s)) * smoothstep(-.1, .5, p.y) * .24;
  c *= mix(1., .42, smoothstep(.80, 1.02, p.y + .10 * fbm(p * 6., 4)));
  done(c);
}`,
    still(c, w, h) {
      const rand = rng(48);
      // los árboles de cerca: troncos que se abren en la raíz, con ramas
      const trunk = (x, r, lean, color) => {
        c.fillStyle = color; c.beginPath(); c.moveTo(x - r * 2.5, h);
        c.bezierCurveTo(x - r * 1.15, h * 0.93, x - r, h * 0.82, x - r * 0.82 + lean, -10); c.lineTo(x + r * 0.82 + lean, -10);
        c.bezierCurveTo(x + r, h * 0.82, x + r * 1.15, h * 0.93, x + r * 2.8, h); c.closePath(); c.fill();
        c.strokeStyle = color; c.lineCap = "round";
        for (let i = 0; i < 5; i++) { const y = h * (0.05 + rand() * 0.42), dir = rand() < 0.5 ? -1 : 1, L = h * (0.07 + rand() * 0.14), bx = x + lean * (1 - y / h);
          c.lineWidth = Math.min(r * 0.2, h * 0.0055) * (0.6 + rand() * 0.7); c.beginPath(); c.moveTo(bx, y); c.quadraticCurveTo(bx + dir * L * 0.5, y - L * 0.1, bx + dir * L, y - L * (0.35 + rand() * 0.4)); c.stroke();
          c.lineWidth *= 0.5; c.beginPath(); c.moveTo(bx + dir * L * 0.55, y - L * 0.14); c.lineTo(bx + dir * L * 0.9, y + L * 0.12); c.stroke(); }
      };
      trunk(w * 0.265, h * 0.021, h * 0.03, "#05201f"); trunk(w * 0.735, h * 0.024, -h * 0.02, "#05201f"); trunk(w * 0.86, h * 0.017, h * 0.02, "#06231f");
      trunk(w * 0.045, h * 0.050, h * 0.045, "#020d0d"); trunk(w * 0.965, h * 0.056, -h * 0.05, "#020d0d");
      // el suelo: helechos y pasto
      const bed = c.createLinearGradient(0, h * 0.86, 0, h); bed.addColorStop(0, "rgba(2, 12, 12, 0)"); bed.addColorStop(0.75, "rgba(2, 11, 11, .95)"); bed.addColorStop(1, "#010707"); c.fillStyle = bed; c.fillRect(0, h * 0.86, w, h * 0.14);
      for (const [n, color, H] of [[520, "#06211e", 0.075], [680, "#020f0e", 0.058]]) { c.strokeStyle = color;
        for (let i = 0; i < n; i++) { const x = rand() * w, L = h * H * (0.35 + rand() * 0.8), b = (rand() - 0.5) * L * 1.3; c.lineWidth = h * (0.001 + rand() * 0.0018); c.beginPath(); c.moveTo(x, h * 1.0); c.quadraticCurveTo(x + b * 0.15, h - L * 0.75, x + b, h - L); c.stroke(); } }
      const fern = (x, y, L, dir) => { c.strokeStyle = "#020f0e"; c.lineWidth = h * 0.0022;
        for (let i = 0; i <= 22; i++) { const k = i / 22, px = x + dir * L * k, py = y - L * 0.95 * Math.sin(k * 2.1), s = L * 0.24 * Math.sin(Math.PI * (0.12 + k * 0.88)); if (i) { c.beginPath(); c.moveTo(px, py); c.lineTo(px + dir * s * 0.35, py + s); c.moveTo(px, py); c.lineTo(px + dir * s * 0.75, py - s * 0.62); c.stroke(); } } };
      for (let i = 0; i < 16; i++) { const x = rand() * w, L = h * (0.05 + rand() * 0.07); for (const d of [-1, 1]) fern(x, h * (0.985 + rand() * 0.02), L * (0.8 + rand() * 0.4), d); }
    },
    fx() {
      const rand = rng(15), bug = glow(96, [[0, "rgba(255,252,214,1)"], [0.07, "rgba(255,238,150,.95)"], [0.2, "rgba(236,224,96,.30)"], [0.5, "rgba(170,210,80,.08)"], [1, "rgba(120,190,80,0)"]]);
      const list = Array.from({ length: 46 }, () => ({ u: rand(), v: 0.34 + rand() * 0.58, d: 0.35 + rand() ** 2 * 1.0, a: rand() * 7, b: rand() * 7, s: 0.5 + rand(), blink: 3 + rand() * 6, ph: rand() * 10 }));
      return (c, w, h, time) => {
        c.globalCompositeOperation = "lighter";
        for (const f of list) {
          const x = (f.u + 0.035 * Math.sin(time * 0.13 * f.s + f.a) + 0.012 * Math.sin(time * 0.47 * f.s + f.b)) * w, y = (f.v + 0.05 * Math.sin(time * 0.10 * f.s + f.b) + 0.012 * Math.cos(time * 0.55 * f.s + f.a)) * h;
          const k = 0.5 + 0.5 * Math.sin((time / f.blink) * 6.283 + f.ph), r = h * 0.030 * f.d;
          c.globalAlpha = (0.06 + 0.94 * k * k * k) * Math.min(1, 0.45 + f.d * 0.6);
          c.drawImage(bug, x - r, y - r, r * 2, r * 2);
        }
        c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
      };
    },
  },
  };
})();
