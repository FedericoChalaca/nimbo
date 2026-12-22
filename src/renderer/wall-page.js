// El fondo animado del escritorio: la página de la ventana que main/desk.js pone debajo de los widgets. No recibe el mouse ni pide datos:
// main le dice qué estilo va, a cuántos cuadros por segundo, si se queda quieto y dónde están las fichas (para el vidrio).
// Gasta solo cuando se ve: tapada por un programa maximizado o un juego, Chromium la marca oculta y aquí no se dibuja nada.
(() => {
  "use strict";
  const api = window.wall;
  const stages = document.getElementById("stages"), glass = document.getElementById("glass");
  const VERT = "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }";
  const calm = matchMedia("(prefers-reduced-motion: reduce)"); // «Efectos de animación» apagados en Windows: un cuadro quieto
  let state = { id: "", fps: 30, still: false }, stage = null;
  let time = 40, last = 0, raf = 0; // `time` solo corre mientras se dibuja: al volver sigue donde iba (y no arranca en cero, donde todo está alineado)
  const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const canvas = (box, scale) => { const c = document.createElement("canvas"), k = devicePixelRatio * scale; c.width = Math.max(1, Math.round(innerWidth * k)); c.height = Math.max(1, Math.round(innerHeight * k)); box.append(c); return c; };

  function shader(scene, box) {
    const cv = canvas(box, scene.scale), gl = cv.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return null;
    const lost = () => gl.isContextLost();
    const program = (frag) => {
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !lost()) console.error("fondo: " + gl.getShaderInfoLog(s)); }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      const at = {};
      return { use: () => gl.useProgram(prog), loc: (n) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(prog, n))) };
    };
    const main = program(scene.frag), pre = scene.pre ? program(scene.pre.frag) : null;
    if (!main || (scene.pre && !pre)) return null;
    // La textura P: lo que dibuja `pre` en cada cuadro, o los números de `table`
    let small = null;
    if (pre || scene.table) {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      if (scene.table) { const d = scene.table(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, d.w, d.h, 0, gl.RED, gl.FLOAT, d.data); }
      else { small = { w: Math.round(cv.width * scene.pre.scale / scene.scale), h: Math.round(cv.height * scene.pre.scale / scene.scale), fb: gl.createFramebuffer() }; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, small.w, small.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, small ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (small) { gl.bindFramebuffer(gl.FRAMEBUFFER, small.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0); }
    }
    const pass = (p, w, h, fb) => { p.use(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.uniform2f(p.loc("R"), w, h); gl.uniform1f(p.loc("T"), time); };
    // La gráfica se reinició (un controlador nuevo, volver de suspender): se arma otra vez
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (stage?.box === box) setTimeout(() => { if (stage?.box === box) show(true); }, 1500); });
    return {
      draw() {
        if (pre) { pass(pre, small.w, small.h, small.fb); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        pass(main, cv.width, cv.height, null);
        for (const [n, v] of Object.entries(scene.uniforms?.(state.hour ?? hourNow()) ?? {})) gl[`uniform${v.length}fv`](main.loc(n), v);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      free() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  }
  function build(id) {
    const scene = WALL_SCENES[id], box = document.createElement("div");
    box.className = "stage";
    box.style.background = wallOf(id).css; // si no hay WebGL queda la muestra, quieta
    stages.append(box);
    const gl = shader(scene, box);
    if (!gl) box.replaceChildren();
    if (gl && scene.still) { const c = canvas(box, 1); scene.still(c.getContext("2d"), c.width, c.height); }
    const fx = gl && scene.fx ? scene.fx() : null, top = fx ? canvas(box, 1) : null, ctx = top?.getContext("2d");
    return { id, box, draw() { gl?.draw(); if (fx) { ctx.clearRect(0, 0, top.width, top.height); fx(ctx, top.width, top.height, time); } }, free() { gl?.free(); box.remove(); } };
  }
  function show(again) {
    if (!wallOf(state.id) || (!again && stage?.id === state.id)) return;
    const old = stage;
    stage = build(state.id);
    stage.draw();
    const now = stage;
    requestAnimationFrame(() => requestAnimationFrame(() => now.box.classList.add("on"))); // aparece encima del anterior
    if (old) setTimeout(() => old.free(), document.hidden ? 0 : 1300);
  }
  const moving = () => !!stage && !state.still && !calm.matches && !document.hidden;
  function frame(now) {
    raf = 0;
    if (!moving()) { last = 0; return; }
    raf = requestAnimationFrame(frame);
    const dt = now - last, each = 1000 / state.fps;
    if (last && dt < each - 3) return;
    if (last) time += Math.min(dt, 200) / 1000;
    last = now;
    stage.draw();
  }
  function wake() { if (stage && !document.hidden) stage.draw(); if (!raf && moving()) raf = requestAnimationFrame(frame); }

  function apply(s) {
    if (!s) return;
    state = { ...state, ...s };
    show();
    wake();
  }
  function panes(list) {
    glass.replaceChildren(...(Array.isArray(list) ? list : []).map((r) => { const d = document.createElement("div"); d.className = "pane"; Object.assign(d.style, { left: r.x + "px", top: r.y + "px", width: r.width + "px", height: r.height + "px", borderRadius: r.r + "px" }); return d; }));
  }
  let sized = 0;
  addEventListener("resize", () => { clearTimeout(sized); sized = setTimeout(() => { show(true); wake(); }, 300); });
  document.addEventListener("visibilitychange", wake);
  calm.addEventListener("change", wake);
  setInterval(() => { if (!moving()) wake(); }, 60_000); // quieto también sigue la hora (Cumbres)
  api.onState(apply);
  api.onGlass(panes);
  api.state().then((s) => { apply(s); panes(s?.glass); }).catch(() => {});
})();
