// Los widgets del escritorio: la página de la ventana que main/desk.js deja pegada al fondo. Cada ficha lleva una pieza de widgets.js
// (las mismas de la tarjeta de la pastilla «Widgets») o una de las de aquí: reloj de agujas, música y «día y año».
// Clic derecho en una ficha = organizar: se arrastran, cambian de tamaño (rueda del mouse o − +), se les quita el fondo o se quitan.
// También hay carpetas: fichas que agrupan lo que tienes en el escritorio de Windows; chiquitas asoman sus primeros iconos y un clic las despliega.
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
  const tilesBox = document.getElementById("tiles"), dock = document.getElementById("dock"), picker = document.getElementById("picker");
  const ZOOM = [0.8, 1, 1.3, 1.7]; // los cuatro tamaños de una ficha
  const GRID = 8, EDGE = 8; // se acomodan de a 8 px y no se pegan al borde
  // Carpetas: sus tamaños no son zoom. 0 y 1 = cerrada, asoma sus primeros iconos (2×2 o 3×3) y un clic la despliega;
  // 2 y 3 = siempre abierta (4 o 5 columnas, iconos más grandes).
  const FOLDER = /^folder-[a-z0-9]{1,12}$/, isFolder = (id) => FOLDER.test(String(id ?? ""));
  const MAX_FOLDERS = 12, MAX_APPS = 60, PEEK = [4, 9], COLS = [4, 4, 4, 5];
  const NAMES = [t("Juegos"), t("Trabajo"), t("Estudio"), t("Programas"), t("Herramientas"), t("Internet"), t("Música"), t("Diseño"), t("Código"), t("Otros")];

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
  let bare = false; // «despejado»: los iconos de Windows escondidos (lo hace main; aquí solo se prende y se apaga)
  let wall = "", still = false; // el fondo animado: qué estilo hay puesto (shared/walls.js) y si va sin movimiento
  function told(s) { // lo que dice main: iconos escondidos y fondo
    bare = s?.bare === true; still = s?.still === true;
    const w = wallOf(s?.wall), was = wall;
    wall = w?.id ?? "";
    document.body.classList.toggle("wall", !!w);
    if (w) { document.body.style.setProperty("--wall-c", w.c); document.body.style.setProperty("--wall-tint", w.tint); }
    if (wall !== was) report();
  }
  const tiles = new Map(); // id → { item, node, inner, less, more }
  const clamp = (v, max) => Math.max(EDGE, Math.min(Math.max(EDGE, max - EDGE), v));
  // Fuera de las fichas la ventana no recibe el mouse: main recorta la ventana a estos rectángulos
  let reporting = 0;
  function report() {
    clearTimeout(reporting);
    reporting = setTimeout(() => api.shape([...tiles.values()].map(({ node, item, folder }) => { const r = node.getBoundingClientRect(); return { x: Math.floor(r.left) - 1, y: Math.floor(r.top) - 1, width: Math.ceil(r.width) + 2, height: Math.ceil(r.height) + 2, glass: !item.clear && !!wall, r: folder ? 20 : 18 * (ZOOM[item.size] ?? 1) }; })), 30);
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
    node.classList.toggle("mid", Math.abs(px + node.offsetWidth / 2 - innerWidth / 2) < 24); // centrado en la pantalla: el reloj centra sus letras
    node.classList.toggle("low", py < 24); // arriba del todo, sus botones salen por debajo
  }
  function look(tile) {
    const { item, node, inner } = tile;
    inner.style.setProperty("--z", tile.folder ? 1 : ZOOM[item.size] ?? 1);
    node.classList.toggle("clear", item.clear === true);
    tile.less.disabled = item.size <= 0;
    tile.more.disabled = item.size >= ZOOM.length - 1;
    if (tile.folder) drawFolder(tile);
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
    if (tile === opened) opened = null;
    if (tile === picking) picking = null;
    sizes.unobserve(tile.node);
    tile.node.remove();
    tiles.delete(tile.item.id);
    items = items.filter((i) => i !== tile.item);
    changed();
    drawDock(); drawPicker();
  }
  // Quitar una carpeta con cosas pide un segundo clic: lo suyo sigue en tu escritorio, pero volver a armarla es trabajo
  function sure(tile) {
    const since = Date.now() - (tile.asked ?? 0);
    if (!tile.folder || !tile.item.apps.length || (since > 500 && since < 4000)) return true;
    if (since <= 500) return false; // el segundo clic de un doble clic no confirma
    tile.asked = Date.now();
    tile.x.classList.add("sure");
    tile.x.title = t("Otra vez para quitarla (lo que tiene sigue en tu escritorio)");
    setTimeout(() => { tile.x.classList.remove("sure"); tile.x.title = t("Quitar"); }, 4000);
    return false;
  }
  function add(item) {
    const folder = isFolder(item.id), kind = KINDS[item.id];
    const node = el("div", folder ? "dk-tile dk-folder" : `dk-tile dk-${item.id}`), inner = el("div", "dk-in wg"), tools = el("div", "dk-tools");
    const tile = { item, node, inner, folder };
    node.dataset.id = item.id;
    const tool = (cls, text, title, fn) => button(cls, text, title, (e) => { e.stopPropagation(); fn(); });
    tile.less = tool("", "−", t("Más pequeño"), () => resize(tile, -1));
    tile.more = tool("", "+", t("Más grande"), () => resize(tile, 1));
    tile.x = tool("x", "✕", t("Quitar"), () => { if (sure(tile)) remove(tile); });
    tools.append(tile.less, tile.more, tool("", "◐", t("Con fondo o sin fondo"), () => { item.clear = !item.clear; look(tile); changed(); }),
      ...(folder ? [tool("", "✎", t("Elegir qué va en esta carpeta"), () => pick(tile))] : []), tile.x);
    if (folder) inner.append(folderBox(tile)); else { inner.style.setProperty("--w", kind.w + "px"); inner.append(kind.make()); }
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
    if (folder) {
      // Sin organizar: un clic despliega la que está cerrada (otro la recoge), y al salir de ella con el mouse se recoge sola
      // (el segundo clic de un doble clic —la costumbre del escritorio— no cuenta: ni la recoge ni abre lo que quedó bajo el cursor)
      node.addEventListener("click", (e) => {
        if (editing || e.detail > 1 || Date.now() < (tile.quiet ?? 0)) return;
        if (!item.apps.length) { wanted = item.id; return api.edit(true); } // vacía: a llenarla
        if (item.size >= 2) return;
        if (tile === opened) collapse(); else expand(tile);
      });
      node.addEventListener("pointerleave", () => { if (tile === opened) { clearTimeout(closing); closing = setTimeout(collapse, 700); } });
      node.addEventListener("pointerenter", () => { if (tile === opened) clearTimeout(closing); });
    }
    return tile;
  }

  // --- Carpetas: lo que tienes en el escritorio de Windows, agrupado. Nada se mueve ni se borra: la carpeta solo guarda qué lleva ---
  let desktop = new Map(), desktopKey = "", loaded = false; // ruta → { path, name, icon }: lo que hay en tu escritorio ahora
  const base = (p) => p.slice(Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/")) + 1); // el nombre del archivo de una ruta
  let opened = null, closing = 0; // la carpeta desplegada con un clic (una a la vez) y el reloj que la recoge
  let picking = null, wanted = null; // la carpeta que se está llenando (organizando) · la que pidió llenarse antes de entrar a organizar
  let lastOpen = { path: "", at: 0 };
  const hasFolders = () => items.some((i) => isFolder(i.id));
  const folderName = (item) => item.name || t("Carpeta");
  const isOpen = (tile) => tile.item.size >= 2 || tile === opened;
  const icon = (f) => (f.icon ? Object.assign(el("img"), { src: f.icon, alt: "", draggable: false }) : el("i", "fd-noicon", ([...f.name.trim()][0] ?? "?").toUpperCase()));
  function folderBox(tile) {
    const b = el("section", "wg-box fd-box");
    tile.grid = el("div", "fd-grid");
    tile.label = el("b", "fd-name");
    b.append(tile.grid, tile.label);
    return b;
  }
  function drawFolder(tile) {
    const { item, node, grid } = tile, open = isOpen(tile);
    // Lo que ya no está en el escritorio no se pinta. Antes de saber qué hay (recién prendido), sale lo guardado con su inicial.
    const apps = item.apps.map((p) => desktop.get(p) ?? (loaded ? null : { path: p, name: base(p).replace(/\.(lnk|url|exe|appref-ms)$/i, ""), icon: "" })).filter(Boolean);
    node.dataset.size = item.size;
    node.classList.toggle("fd-open", open);
    node.classList.toggle("fd-pop", tile === opened);
    tile.label.textContent = folderName(item);
    grid.style.setProperty("--cols", Math.max(2, Math.min(COLS[item.size] ?? 4, apps.length)));
    if (!apps.length) return grid.replaceChildren(el("p", "fd-empty", editing ? t("Vacía: con ✎ eliges qué va aquí") : t("Vacía")));
    grid.replaceChildren(...(open ? apps.map((f) => {
      const b = button("fd-app", "", f.name, (e) => { e.stopPropagation(); if (e.detail <= 1) launch(tile, f.path, b); });
      b.append(icon(f), el("span", "", f.name));
      return b;
    }) : apps.slice(0, PEEK[item.size] ?? 4).map(icon)));
  }
  function expand(tile) {
    collapse();
    opened = tile;
    drawFolder(tile);
    place(tile, tile.item.x, tile.item.y, false); // desplegada es más grande: que quepa en la pantalla (su sitio guardado no cambia)
    report();
    loadDesktop(); // por si pusiste o quitaste algo del escritorio
  }
  function collapse() {
    clearTimeout(closing);
    const tile = opened;
    if (!tile) return;
    opened = null;
    drawFolder(tile);
    place(tile, tile.item.x, tile.item.y, false);
    report();
  }
  function launch(tile, file, b) {
    const now = Date.now();
    if (editing || (file === lastOpen.path && now - lastOpen.at < 1500)) return; // el doble clic de costumbre no lo abre dos veces
    lastOpen = { path: file, at: now };
    api.open(file);
    if (tile === opened) { tile.quiet = now + 600; collapse(); } // (ni ese segundo clic la vuelve a desplegar)
    else { b.classList.add("go"); setTimeout(() => b.classList.remove("go"), 700); } // la que queda abierta: que se note que sí lo tomó
  }
  async function loadDesktop() {
    const res = await api.desktop().catch(() => null);
    if (!Array.isArray(res?.list)) return;
    const list = res.list.filter((f) => typeof f?.path === "string").map((f) => ({ path: f.path, name: String(f.name ?? ""), icon: String(f.icon ?? "") }));
    const key = JSON.stringify(list.map((f) => [f.path, f.name, f.icon.length]));
    if (key === desktopKey) return;
    desktopKey = key;
    loaded = true;
    desktop = new Map(list.map((f) => [f.path, f]));
    // Lo que ya no está en tu escritorio sale de sus carpetas; solo si se pudo leer entero (un disco que no respondió no borra nada).
    // Si lo que cambió fue la carpeta del escritorio (OneDrive la muda al activar su copia), lo mismo se reconoce por su nombre.
    if (res.whole === true && desktop.size) {
      const byName = new Map(list.map((f) => [base(f.path).toLowerCase(), f.path]));
      let moved = false;
      for (const item of items) {
        if (!isFolder(item.id)) continue;
        const next = [...new Set(item.apps.map((p) => (desktop.has(p) ? p : byName.get(base(p).toLowerCase()))).filter(Boolean))];
        if (next.join("\n") !== item.apps.join("\n")) { item.apps = next; moved = true; }
      }
      if (moved) api.save(items);
    }
    for (const tile of tiles.values()) if (tile.folder) drawFolder(tile);
    drawPicker();
    report();
  }
  function addFolder() {
    const n = items.filter((i) => isFolder(i.id)).length;
    if (n >= MAX_FOLDERS) return;
    let id;
    do id = "folder-" + Math.floor(Math.random() * 36 ** 8).toString(36); while (tiles.has(id));
    // Nace a la izquierda de la lista con la que se llena (760 px, en el centro), para que se vea cómo queda mientras eliges
    const beside = Math.round(innerWidth / 2 - Math.min(760, innerWidth * 0.92) / 2) - 136;
    const item = { id, x: Math.max(EDGE, beside - 24 * (n % 4)), y: Math.round(innerHeight / 2 - 190) + 24 * (n % 4), size: 1, clear: false, name: t("Carpeta {0}", n + 1), apps: [] };
    items.push(item);
    const tile = add(item);
    changed();
    pick(tile); // de una vez a elegir qué lleva
  }
  // Organizando: elegir qué va en una carpeta. Sale todo lo de tu escritorio; se marca o se desmarca (algo puede ir en varias)
  function pick(tile) {
    picking = tile ?? null;
    if (picking) loadDesktop();
    drawDock(); drawPicker();
  }
  function drawPicker() {
    picker.classList.toggle("hidden", !picking);
    if (!picking) return picker.replaceChildren();
    const tile = picking, { item } = tile, others = new Map(); // ruta → otra carpeta que ya la tiene
    for (const i of items) if (isFolder(i.id) && i !== item) for (const p of i.apps) others.set(p, folderName(i));
    const title = el("h2"), names = el("div", "row"), grid = el("div", "pk-grid"), count = el("span"), foot = el("div", "foot");
    const head = () => {
      title.textContent = t("¿Qué va en «{0}»?", folderName(item));
      for (const c of names.querySelectorAll(".chip:not(.other)")) c.classList.toggle("on", c.textContent === item.name);
      const n = item.apps.filter((p) => desktop.has(p)).length;
      count.textContent = n === 1 ? t("1 elegido") : t("{0} elegidos", n);
    };
    // ponytail: si llegan iconos mientras eliges, la lista se vuelve a pintar entera (conserva dónde ibas); un clic justo en ese
    // instante se pierde. Si molesta: cambiar solo las imágenes.
    for (const n of NAMES) names.append(button("chip", n, "", () => { item.name = n; drawFolder(tile); changed(); head(); }));
    names.append(button("chip other", t("Escribir otro nombre…"), t("Se escribe en la tarjeta Widgets de Nimbo"), () => api.openCard(item.id)));
    for (const f of desktop.values()) {
      const mark = (on) => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); };
      const b = button("pk-app", "", f.name, () => {
        const at = item.apps.indexOf(f.path);
        if (at >= 0) item.apps.splice(at, 1); else if (item.apps.length < MAX_APPS) item.apps.push(f.path); else return;
        mark(at < 0);
        drawFolder(tile); changed(); head();
      });
      b.append(icon(f), el("span", "", f.name));
      if (others.has(f.path)) b.append(el("small", "", t("en {0}", others.get(f.path))));
      mark(item.apps.includes(f.path));
      grid.append(b);
    }
    if (!desktop.size) grid.append(el("p", "pk-none", t("No encontré nada en tu escritorio.")));
    foot.append(count, button("done", t("Listo"), "", () => pick(null)));
    head();
    const y = picker.querySelector(".pk-grid")?.scrollTop ?? 0; // repintar (cambió el escritorio) no devuelve la lista arriba
    picker.replaceChildren(title, names, grid, foot);
    grid.scrollTop = y;
  }
  // Le cambiaste el nombre a una carpeta en la isla (allá sí se escribe). main ya lo guardó; se le repite con todo lo demás de aquí
  // para que no le quede una copia vieja si justo se cruzó con otro cambio.
  let renamed = []; // los que llegaron mientras esto cargaba
  function applyNames(list) {
    let hit = false;
    for (const n of Array.isArray(list) ? list : []) {
      const tile = tiles.get(n?.id);
      if (!tile?.folder || typeof n.name !== "string") continue;
      tile.item.name = n.name.slice(0, 40);
      drawFolder(tile);
      hit = true;
    }
    if (hit) { api.save(items); drawPicker(); }
  }

  // --- Organizar: la franja de abajo con lo que falta por poner ---
  function drawDock() {
    dock.classList.toggle("hidden", !editing || !!picking);
    if (!editing) return dock.replaceChildren();
    const more = el("div", "row"), end = el("div", "row");
    if (items.filter((i) => isFolder(i.id)).length < MAX_FOLDERS) more.append(button("add folder", t("Carpeta"), t("Una carpeta para agrupar lo que tienes en el escritorio"), addFolder));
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
    // Despejar: sin los iconos de Windows solo se ve lo que pusiste en tus carpetas (lo demás sigue en su sitio, solo no se pinta)
    const walls = el("div", "row walls");
    for (const w of [{ id: "", name: "El de Windows", css: "rgba(255, 255, 255, .06)" }, ...WALLS]) {
      const b = button("wall" + (w.id === wall ? " on" : ""), "", t(w.name), () => api.wall(w.id)), show = el("i", "", w.id ? "" : "🪟");
      show.style.background = w.css;
      b.setAttribute("aria-pressed", String(w.id === wall));
      b.append(show, el("span", "", t(w.name)));
      walls.append(b);
    }
    walls.title = t("Tu fondo de Windows no se cambia: el animado va encima mientras Nimbo está abierto.");
    const tidy = button("bare", bare ? t("Mostrar los iconos de Windows") : t("Esconder los iconos de Windows"),
      t("Sin ellos solo se ve lo que pusiste en tus carpetas. No se borra ni se mueve nada: vuelven con este botón o al cerrar Nimbo."),
      (e) => { if (e.detail <= 1) api.bare(!bare); }); // (el segundo clic de un doble clic no lo deshace)
    // Con fondo animado los iconos siempre van escondidos (el fondo los taparía): ahí el botón no diría la verdad
    if (wall) end.append(button("still", still ? t("Con movimiento") : t("Fondo quieto (sin movimiento)"), "", (e) => { if (e.detail <= 1) api.still(!still); })); else end.append(tidy);
    end.append(button("off", t("Apagar los widgets del escritorio"), "", () => api.off()), button("done", t("Listo"), "", () => api.edit(false)));
    const help = t("Arrastra cada widget a su sitio. La rueda del mouse (o − +) le cambia el tamaño y ◐ le quita el fondo.") + " " + t("Una carpeta agrupa lo que tienes en el escritorio: con ✎ eliges qué lleva.")
      + (bare ? " " + t("Los iconos de Windows están escondidos: solo se ve lo de tus carpetas.") : "");
    const up = dock.classList.contains("up"), move = button("move", up ? "▼" : "▲", up ? t("Bajar este panel") : t("Subir este panel (para alcanzar lo que tapa)"), () => { dock.classList.toggle("up"); drawDock(); });
    dock.replaceChildren(move, el("h2", "", t("Organiza tu escritorio")), el("p", "", help), ...(more.children.length ? [more] : []), walls, end);
  }
  let ready = false; // las fichas ya están puestas
  function setEdit(on) {
    editing = on === true;
    document.body.classList.toggle("edit", editing); // el velo, de una vez: main ya le dio toda la pantalla a esta ventana
    if (!ready) return; // cargando: la franja y las fichas salen al terminar, con lo último que haya dicho main
    collapse();
    if (!editing) picking = null;
    else if (tiles.has(wanted)) picking = tiles.get(wanted); // se tocó una carpeta vacía: de una vez a llenarla
    wanted = null;
    if (editing && hasFolders()) loadDesktop();
    for (const tile of tiles.values()) if (tile.folder) drawFolder(tile);
    drawDock(); drawPicker();
    report();
  }

  async function init() {
    const state = (await api.state().catch(() => null)) ?? { items: null, edit: false };
    told(state);
    setEdit(state.edit === true);
    await W.refresh().catch(() => {}); // con el clima ya puesto las fichas miden lo que van a medir
    media = await api.media().catch(() => null);
    W.setPomo(await api.pomo().catch(() => null));
    if (Array.isArray(state.items)) {
      items = state.items.filter((i) => KINDS[i?.id] || isFolder(i?.id));
      for (const item of items) {
        if (isFolder(item.id)) { item.name = String(item.name ?? ""); item.apps = Array.isArray(item.apps) ? item.apps.filter((p) => typeof p === "string") : []; }
        add(item);
      }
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
    applyNames(renamed); renamed = [];
    if (!editing && hasFolders()) loadDesktop(); // los iconos de las carpetas (organizando ya los pidió setEdit)
    setTimeout(report, 500); // por si alguna ficha terminó de medirse después
  }

  api.onState((s) => { told(s); setEdit(s?.edit === true); });
  api.onNote((text) => W.setNote(text));
  api.onPomo((raw) => W.setPomo(raw));
  api.onData(() => W.refresh());
  api.onMedia((m) => { media = m; drawMusic(); });
  api.onNames((list) => { if (ready) applyNames(list); else renamed.push(...(Array.isArray(list) ? list : [])); });
  api.onDesktop(() => { if (ready) loadDesktop(); });
  // En la lista, el segundo clic de un doble clic no cuenta: no desmarca lo que acabas de marcar ni toca lo que apareció bajo el cursor
  picker.addEventListener("click", (e) => { if (e.detail > 1) { e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener("resize", () => { for (const tile of tiles.values()) place(tile, tile.item.x, tile.item.y, false); report(); });
  // Clic derecho en una ficha: organizar. Organizando, clic derecho o clic en el fondo: listo.
  addEventListener("contextmenu", (e) => { e.preventDefault(); if (editing || e.target.closest(".dk-tile")) api.edit(!editing); });
  // (sin organizar, un clic fuera de las fichas no debería llegar: la ventana está recortada a ellas. Si llega, main cree que se está
  // organizando y esta página no: se le dice que no, y la ventana vuelve a dejar pasar los clics)
  // Eligiendo qué va en una carpeta, el clic en el fondo solo cierra esa lista.
  addEventListener("pointerdown", (e) => { if (e.button !== 0 || e.target.closest(".dk-tile, #dock, #picker")) return; if (picking) pick(null); else api.edit(false); });
  // Tapada por tus programas la página queda en pausa (widgets.js apaga su reloj): al volver a verse, se pone al día.
  // Y una carpeta desplegada se recoge cuando deja de verse (abriste algo desde ella y ya la tapa).
  document.addEventListener("visibilitychange", () => { if (document.hidden) return collapse(); W.render(); drawMine(); report(); });
  setInterval(() => { if (document.hidden) return; const now = new Date(); drawAnalog(now); if (now.getSeconds() === 0) drawDay(now); }, 1000);
  setInterval(() => { if (!document.hidden) W.refresh(); }, 30 * 60_000);
  init();
})();
