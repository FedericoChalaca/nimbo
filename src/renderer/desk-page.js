// Los widgets del escritorio: la página de la ventana que main/desk.js deja pegada al fondo. Cada ficha lleva una pieza de widgets.js
// (las mismas de la tarjeta de la pastilla «Widgets») o una de las de aquí: reloj de agujas, música y «día y año».
// Clic derecho en una ficha = organizar: se arrastran, cambian de tamaño (rueda del mouse o − +), se les quita el fondo o se quitan.
(() => {
  "use strict";
  const api = window.desk;
  const LANG = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "es";
  const LOCALE = LANG === "en" ? "en-US" : "es-CO";
  const t = translator(LANG);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs ?? {})) e.setAttribute(k, v); return e; };
  const button = (cls, text, title, fn) => { const b = el("button", cls, text); b.type = "button"; if (title) { b.title = title; b.setAttribute("aria-label", title); } b.onclick = fn; return b; };
  const box = (...kids) => { const b = el("section", "wg-box"); b.append(...kids); return b; };
  const tilesBox = document.getElementById("tiles"), dock = document.getElementById("dock");
  const ZOOM = [0.8, 1, 1.3, 1.7]; // los cuatro tamaños de una ficha
  const GRID = 8, EDGE = 8; // se acomodan de a 8 px y no se pegan al borde

  // El temporizador de enfoque es de la isla (ella lo guarda y avisa cuando termina): aquí llega por main y lo que se toque vuelve a ella
  const W = createWidgets({ el, t, api, locale: LOCALE, desk: true, storage: { getItem: () => null, setItem() {} }, onPomo: (raw) => api.pomoSet(raw) });

  // --- Reloj de agujas ---
  let hands = null;
  function analog() {
    const s = svg("svg", { viewBox: "0 0 100 100", role: "img", "aria-label": t("Reloj de agujas") });
    s.append(svg("circle", { class: "face", cx: 50, cy: 50, r: 48 }));
    for (let i = 0; i < 12; i++) s.append(svg("line", { class: i % 3 ? "tick" : "tick big", x1: 50, y1: 6, x2: 50, y2: i % 3 ? 10 : 13, transform: `rotate(${i * 30} 50 50)` }));
    hands = { h: svg("line", { class: "h", x1: 50, y1: 50, x2: 50, y2: 27 }), m: svg("line", { class: "m", x1: 50, y1: 50, x2: 50, y2: 15 }), s: svg("line", { class: "s", x1: 50, y1: 59, x2: 50, y2: 11 }) };
    s.append(hands.h, hands.m, hands.s, svg("circle", { class: "hub", cx: 50, cy: 50, r: 2.6 }));
    return box(s);
  }
  function drawAnalog(now) {
    if (!hands?.h.isConnected) return;
    const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
    hands.h.setAttribute("transform", `rotate(${h * 30} 50 50)`);
    hands.m.setAttribute("transform", `rotate(${m * 6} 50 50)`);
    hands.s.setAttribute("transform", `rotate(${s * 6} 50 50)`);
  }

  // --- Música: lo que suena (lo mismo que ve la isla) y sus tres botones ---
  let media = null, mu = null;
  function music() {
    const meta = el("div", "meta"), ctl = el("div", "ctl");
    mu = { art: el("div", "noart", "🎵"), src: "", title: el("b"), artist: el("span"),
      prev: button("", "⏮\uFE0E", t("Anterior"), () => api.mediaDo("prev")), play: button("main", "▶\uFE0E", t("Pausar o seguir"), () => api.mediaDo("toggle")), next: button("", "⏭\uFE0E", t("Siguiente"), () => api.mediaDo("next")) };
    ctl.append(mu.prev, mu.play, mu.next);
    meta.append(mu.title, mu.artist, ctl);
    return box(mu.art, meta);
  }
  function drawMusic() {
    if (!mu?.title.isConnected) return;
    const on = !!media?.title;
    mu.title.textContent = on ? media.title : t("Nada sonando");
    mu.artist.textContent = on ? media.artist || media.app || "" : t("Pon música y aparece aquí");
    for (const b of [mu.prev, mu.play, mu.next]) b.disabled = !on;
    mu.play.textContent = on && media.playing ? "⏸\uFE0E" : "▶\uFE0E";
    const src = on && media.art ? media.art : "";
    if (src === mu.src) return;
    const next = src ? Object.assign(el("img"), { src, alt: "" }) : el("div", "noart", "🎵");
    mu.art.replaceWith(next);
    mu.art = next; mu.src = src;
  }

  // --- Día y año: cuánto va de cada uno ---
  let day = null;
  function dayBox() {
    const row = () => { const r = el("div", "wg-m"), name = el("span"), val = el("b"), bar = el("i"), fill = el("u"); bar.append(fill); r.append(name, val, bar); return { r, name, val, fill }; };
    day = { today: row(), year: row(), note: el("p", "wg-note") };
    return box(day.today.r, day.year.r, day.note);
  }
  function drawDay(now) {
    if (!day?.note.isConnected) return;
    const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), y0 = new Date(now.getFullYear(), 0, 1), y1 = new Date(now.getFullYear() + 1, 0, 1);
    const left = Math.ceil((y1 - now) / 864e5);
    const set = (row, name, pct) => { row.name.textContent = name; row.val.textContent = `${Math.floor(pct)} %`; row.fill.style.width = `${pct}%`; };
    set(day.today, t("Hoy"), ((now - d0) / 864e5) * 100);
    set(day.year, String(now.getFullYear()), ((now - y0) / (y1 - y0)) * 100);
    day.note.textContent = left <= 1 ? t("Mañana empieza {0}", now.getFullYear() + 1) : t("Faltan {0} días para {1}", left, now.getFullYear() + 1);
  }
  const drawMine = () => { const now = new Date(); drawAnalog(now); drawDay(now); drawMusic(); };

  // w: el ancho de la ficha en su tamaño normal (casi todas igual: apiladas quedan parejas)
  const KINDS = {
    clock: { name: t("Reloj"), w: 260, make: () => box(W.parts.clock) },
    analog: { name: t("Reloj de agujas"), w: 150, make: analog },
    cal: { name: t("Calendario"), w: 260, make: () => box(W.parts.cal) },
    weather: { name: t("Clima"), w: 260, make: () => W.parts.weather },
    sys: { name: t("Tu PC"), w: 260, make: () => W.parts.sys },
    pomo: { name: t("Enfoque"), w: 300, make: () => W.parts.pomo },
    note: { name: t("Nota"), w: 260, make: () => W.parts.note },
    music: { name: t("Música"), w: 260, make: music },
    day: { name: t("Día y año"), w: 260, make: dayBox },
  };
  const FACTORY = [{ id: "clock", size: 2, clear: true }, { id: "weather", size: 1 }, { id: "cal", size: 1 }, { id: "music", size: 1 }]; // al prenderlos por primera vez, a la derecha

  // --- Las fichas ---
  let items = [], editing = false;
  const tiles = new Map(); // id → { item, node, inner, less, more }
  const clamp = (v, max) => Math.max(EDGE, Math.min(Math.max(EDGE, max - EDGE), v));
  // Fuera de las fichas la ventana no recibe el mouse: main recorta la ventana a estos rectángulos
  let reporting = 0;
  function report() {
    clearTimeout(reporting);
    reporting = setTimeout(() => api.shape([...tiles.values()].map(({ node }) => { const r = node.getBoundingClientRect(); return { x: Math.floor(r.left) - 1, y: Math.floor(r.top) - 1, width: Math.ceil(r.width) + 2, height: Math.ceil(r.height) + 2 }; })), 30);
  }
  const sizes = new ResizeObserver(report);
  const changed = () => { api.save(items); report(); };
  // keep: false = solo se acomoda a la vista (la pantalla se encogió, la ficha creció): su sitio guardado no cambia y vuelve a él cuando quepa
  function place(tile, x, y, keep = true) {
    const { item, node } = tile;
    const px = Math.round(clamp(x, innerWidth - node.offsetWidth)), py = Math.round(clamp(y, innerHeight - node.offsetHeight));
    if (keep) { item.x = px; item.y = py; }
    node.style.left = px + "px";
    node.style.top = py + "px";
    node.classList.toggle("low", py < 24); // arriba del todo, sus botones salen por debajo
  }
  function look(tile) {
    const { item, node, inner } = tile;
    inner.style.setProperty("--z", ZOOM[item.size] ?? 1);
    node.classList.toggle("clear", item.clear === true);
    tile.less.disabled = item.size <= 0;
    tile.more.disabled = item.size >= ZOOM.length - 1;
  }
  function resize(tile, step) {
    const next = Math.max(0, Math.min(ZOOM.length - 1, tile.item.size + step));
    if (next === tile.item.size) return;
    tile.item.size = next;
    look(tile);
    place(tile, tile.item.x, tile.item.y, false);
    changed();
  }
  function remove(tile) {
    sizes.unobserve(tile.node);
    tile.node.remove();
    tiles.delete(tile.item.id);
    items = items.filter((i) => i !== tile.item);
    changed();
    drawDock();
  }
  function add(item) {
    const kind = KINDS[item.id], node = el("div", `dk-tile dk-${item.id}`), inner = el("div", "dk-in wg"), tools = el("div", "dk-tools");
    const tile = { item, node, inner };
    node.dataset.id = item.id;
    const tool = (cls, text, title, fn) => button(cls, text, title, (e) => { e.stopPropagation(); fn(); });
    tile.less = tool("", "−", t("Más pequeño"), () => resize(tile, -1));
    tile.more = tool("", "+", t("Más grande"), () => resize(tile, 1));
    tools.append(tile.less, tile.more, tool("", "◐", t("Con fondo o sin fondo"), () => { item.clear = !item.clear; look(tile); changed(); }), tool("x", "✕", t("Quitar"), () => remove(tile)));
    inner.style.setProperty("--w", kind.w + "px");
    inner.append(kind.make());
    node.append(inner, tools);
    tilesBox.append(node);
    tiles.set(item.id, tile);
    look(tile);
    place(tile, item.x, item.y, false);
    sizes.observe(node);

    // Organizando: se arrastra (de a 8 px) y la rueda del mouse le cambia el tamaño
    node.addEventListener("pointerdown", (e) => {
      if (!editing || e.button !== 0 || e.target.closest(".dk-tools")) return;
      e.preventDefault();
      const from = { x: node.offsetLeft - e.clientX, y: node.offsetTop - e.clientY }; // desde donde se ve, no desde donde quedó guardada
      const move = (ev) => { if (ev.pointerId === e.pointerId) place(tile, Math.round((from.x + ev.clientX) / GRID) * GRID, Math.round((from.y + ev.clientY) / GRID) * GRID); };
      const drop = (ev) => { if (ev.pointerId !== e.pointerId) return; node.classList.remove("drag"); node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", drop); node.removeEventListener("pointercancel", drop); changed(); };
      node.setPointerCapture(e.pointerId);
      node.classList.add("drag");
      node.addEventListener("pointermove", move);
      node.addEventListener("pointerup", drop);
      node.addEventListener("pointercancel", drop);
    });
    node.addEventListener("wheel", (e) => { if (!editing) return; e.preventDefault(); resize(tile, e.deltaY < 0 ? 1 : -1); }, { passive: false });
    return tile;
  }

  // --- Organizar: la franja de abajo con lo que falta por poner ---
  function drawDock() {
    dock.classList.toggle("hidden", !editing);
    if (!editing) return dock.replaceChildren();
    const more = el("div", "row"), end = el("div", "row");
    for (const [id, kind] of Object.entries(KINDS)) {
      if (tiles.has(id)) continue;
      more.append(button("add", kind.name, t("Poner este widget en el escritorio"), () => {
        const item = { id, x: Math.round(innerWidth / 2 - kind.w / 2) + 24 * (items.length % 5), y: Math.round(innerHeight / 2 - 120) + 24 * (items.length % 5), size: 1, clear: false };
        items.push(item);
        add(item);
        W.render(); drawMine();
        changed();
        drawDock();
      }));
    }
    end.append(button("off", t("Apagar los widgets del escritorio"), "", () => api.off()), button("done", t("Listo"), "", () => api.edit(false)));
    dock.replaceChildren(el("h2", "", t("Organiza tu escritorio")), el("p", "", t("Arrastra cada widget a su sitio. La rueda del mouse (o − +) le cambia el tamaño y ◐ le quita el fondo.")), ...(more.children.length ? [more] : []), end);
  }
  let ready = false; // las fichas ya están puestas
  function setEdit(on) {
    editing = on === true;
    document.body.classList.toggle("edit", editing); // el velo, de una vez: main ya le dio toda la pantalla a esta ventana
    if (!ready) return; // cargando: la franja y las fichas salen al terminar, con lo último que haya dicho main
    drawDock();
    report();
  }

  async function init() {
    const state = (await api.state().catch(() => null)) ?? { items: null, edit: false };
    setEdit(state.edit === true);
    await W.refresh().catch(() => {}); // con el clima ya puesto las fichas miden lo que van a medir
    media = await api.media().catch(() => null);
    W.setPomo(await api.pomo().catch(() => null));
    if (Array.isArray(state.items)) {
      items = state.items.filter((i) => KINDS[i?.id]);
      for (const item of items) add(item);
      W.render(); drawMine();
    } else {
      // La primera vez: una columna a la derecha (a la izquierda suelen estar tus iconos)
      items = FACTORY.map((f) => ({ x: 0, y: 0, clear: false, ...f }));
      const made = items.map(add);
      W.render(); drawMine();
      let y = 28;
      for (const tile of made) { place(tile, innerWidth - tile.node.offsetWidth - 32, y); y = tile.item.y + tile.node.offsetHeight + 16; }
      api.save(items);
    }
    ready = true;
    setEdit(editing); // no `state.edit`: mientras cargaba pudo llegar «organizar» (o «listo»), y main se queda con lo último
    setTimeout(report, 500); // por si alguna ficha terminó de medirse después
  }

  api.onState((s) => setEdit(s?.edit === true));
  api.onNote((text) => W.setNote(text));
  api.onPomo((raw) => W.setPomo(raw));
  api.onData(() => W.refresh());
  api.onMedia((m) => { media = m; drawMusic(); });
  addEventListener("resize", () => { for (const tile of tiles.values()) place(tile, tile.item.x, tile.item.y, false); report(); });
  // Clic derecho en una ficha: organizar. Organizando, clic derecho o clic en el fondo: listo.
  addEventListener("contextmenu", (e) => { e.preventDefault(); if (editing || e.target.closest(".dk-tile")) api.edit(!editing); });
  // (sin organizar, un clic fuera de las fichas no debería llegar: la ventana está recortada a ellas. Si llega, main cree que se está
  // organizando y esta página no: se le dice que no, y la ventana vuelve a dejar pasar los clics)
  addEventListener("pointerdown", (e) => { if (e.button === 0 && !e.target.closest(".dk-tile, #dock")) api.edit(false); });
  // Tapada por tus programas la página queda en pausa (widgets.js apaga su reloj): al volver a verse, se pone al día
  document.addEventListener("visibilitychange", () => { if (document.hidden) return; W.render(); drawMine(); report(); });
  setInterval(() => { if (document.hidden) return; const now = new Date(); drawAnalog(now); if (now.getSeconds() === 0) drawDay(now); }, 1000);
  setInterval(() => { if (!document.hidden) W.refresh(); }, 30 * 60_000);
  init();
})();
