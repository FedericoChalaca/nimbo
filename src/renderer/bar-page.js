// La barra de tareas de Nimbo (view=bar) y su menú de inicio (view=start). main: taskbar.js. La página nunca manda rutas:
// solo la clave de un programa de la lista que le dieron.
(() => {
  const P = new URLSearchParams(location.search);
  const LANG = P.get("lang") === "en" ? "en" : "es";
  const LOCALE = LANG === "en" ? "en-US" : "es-CO";
  const VIEW = P.get("view") === "start" ? "start" : "bar";
  const t = translator(LANG);
  const api = window.bar;
  const root = document.getElementById("root");
  document.body.className = VIEW;
  // El color de énfasis de Windows. Si es oscuro (un gris, un azul marino) no se vería sobre la barra negra ni sobre el menú oscuro:
  // se aclara hasta que contraste (lo mismo que hace Windows con su barra).
  const ACC = P.get("accent") ?? "";
  if (/^[0-9a-f]{6}$/i.test(ACC)) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(ACC.slice(i, i + 2), 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, dark = VIEW === "bar" || matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.style.setProperty("--accent", dark && lum < 0.5 ? `color-mix(in srgb, #${ACC} ${Math.round((32 / (1 - lum)))}%, white)` : "#" + ACC);
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const icon = (a) => (a.icon ? Object.assign(el("img"), { src: a.icon, alt: "" }) : el("span", "noicon", (a.name || "?").slice(0, 1).toUpperCase()));
  const svg = (d) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 16 16");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    s.append(p);
    return s;
  };
  let tasks = [];
  // Vista previa en un navegador (sin Nimbo): unos programas de ejemplo
  const DEMO = api ? null : ["Brave", "Explorador", "Spotify", "WhatsApp", "Code"].map((name, i) => ({ key: name, name, icon: "", pinned: i < 4, fg: i === 0, min: false, attn: i === 3, windows: i === 2 ? [] : [{ h: "1", fg: i === 0, min: false }] }));
  if (DEMO) tasks = DEMO;

  // Un clic sobre un programa (igual que en la isla): cerrado → se abre; al frente → se minimiza; si no, viene al frente.
  function taskClick(a) {
    if (!a.windows.length) return api.taskLaunch(a.key);
    const asks = a.windows.find((w) => w.attn);
    if (asks) return api.taskDo("focus", asks.h);
    const front = a.windows.find((w) => w.fg && !w.min);
    if (front) return api.taskDo("min", front.h);
    api.taskDo("focus", (a.windows.find((w) => !w.min) ?? a.windows[0]).h);
  }
  const taskTitle = (a) => {
    const s = a.windows.length > 1 ? t("{0} · {1} ventanas", a.name, a.windows.length) : a.windows.length ? a.name : t("{0} (anclado: clic para abrirlo)", a.name);
    return a.attn ? t("{0} · te pide atención", s) : s;
  };

  if (VIEW === "bar") {
    const bar = el("div"); bar.id = "bar";
    const gl = el("div", "grp"), gr = el("div", "grp"); // los íconos: un grupo, o dos si Nimbo queda en medio
    const sys = el("div"); sys.id = "sys";
    bar.append(gl, gr, sys);
    root.append(bar);

    const start = el("button", "tk"); start.id = "start"; start.type = "button";
    start.title = t("Inicio: todos tus programas");
    start.append(Object.assign(el("img"), { src: "/assets/icon.png", alt: "Nimbo" }));
    start.onclick = () => api.start();

    // Nimbo vive dentro de la barra (slot = su fila: él y sus pastillas) y es el botón de Inicio: con él adentro este botón no sale.
    // Si el grupo centrado le cae encima, los íconos se reparten a sus dos lados.
    const UNIT = 44;
    let slot = null, buttons = [start], sysW = 0;
    function place() {
      const list = slot ? buttons.filter((b) => b !== start) : buttons;
      const n = list.length, width = bar.clientWidth, sysL = width - sys.offsetWidth - 8;
      let left = list, right = [], lx = Math.max(8, Math.round((width - n * UNIT) / 2)), rx = 0;
      if (slot && lx + n * UNIT > slot.x - 4 && lx < slot.x + slot.w + 4) {
        const end = slot.x + slot.w;
        const cl = Math.max(0, Math.floor((slot.x - 12) / UNIT)), cr = Math.max(0, Math.floor((sysL - end - 4) / UNIT));
        const k = Math.max(Math.max(0, n - cr), Math.min(cl, Math.round((n * cl) / Math.max(1, cl + cr))));
        left = list.slice(0, Math.min(k, cl)); right = list.slice(left.length, left.length + cr); // ponytail: si no caben todos, los últimos no salen (mover a Nimbo a un lado)
        lx = slot.x - 4 - left.length * UNIT; rx = end + 4;
      }
      gl.replaceChildren(...left); gr.replaceChildren(...right);
      const sw = sys.offsetWidth + 12;
      if (sw > 12 && sw !== sysW) { sysW = sw; api?.sys?.(sw); } // main no deja que Nimbo se meta en la zona de la hora
      gl.style.left = lx + "px"; gr.style.left = rx + "px";
    }
    addEventListener("resize", place);
    api?.onSlot?.((s) => { slot = s && Number.isFinite(s.x) && Number.isFinite(s.w) ? s : null; place(); });

    let lastKey = "";
    function renderTasks() {
      const key = tasks.map((a) => a.key + a.fg + a.min + !!a.attn + !!a.icon + a.windows.length).join("|");
      if (key === lastKey && buttons.length > 1) return;
      lastKey = key;
      buttons = [start, ...tasks.map((a) => {
        const b = el("button", `tk${a.windows.length ? " run" : ""}${a.fg ? " fg" : ""}${a.attn ? " attn" : ""}`);
        b.type = "button";
        b.title = taskTitle(a);
        b.append(icon(a));
        b.onclick = () => taskClick(a);
        b.oncontextmenu = (e) => { e.preventDefault(); api.taskMenu(a.key); };
        return b;
      })];
      place();
    }

    // A la derecha, como en Windows: flecha (íconos del sistema), internet + sonido + batería (ajustes rápidos) y la hora
    const peek = el("button"); peek.type = "button";
    peek.title = t("Mostrar la barra de Windows (íconos del sistema)");
    peek.append(svg("M4 10l4-4 4 4"));
    peek.onclick = () => api.key("peek");

    const quick = el("button"); quick.type = "button";
    quick.title = t("Internet, sonido y batería · rueda del mouse: volumen");
    const net = svg("M1.5 6.2a9.5 9.5 0 0113 0M3.8 8.7a6.2 6.2 0 018.4 0M6.1 11.1a2.9 2.9 0 013.8 0M8 13.3h.01");
    const vol = svg("M2 6.3h2.3L7.5 3.5v9L4.3 9.7H2zM10 6a3 3 0 010 4M11.8 4a5.6 5.6 0 010 8");
    const bat = svg("M1.5 5.5h11v5h-11zM14 7v2M3.3 7.2h5.4v1.6H3.3z");
    bat.hidden = true;
    quick.append(net, vol, bat);
    quick.onclick = () => api.key("quick");
    quick.onauxclick = (e) => { if (e.button === 1) api.key("mute"); };
    let wheelAt = 0;
    quick.addEventListener("wheel", (e) => { if (Date.now() - wheelAt < 60) return; wheelAt = Date.now(); api.key(e.deltaY < 0 ? "volup" : "voldown"); }, { passive: true });
    const online = () => { net.style.opacity = navigator.onLine ? "1" : "0.35"; };
    addEventListener("online", online); addEventListener("offline", online); online();
    navigator.getBattery?.().then((b) => {
      const upd = () => {
        bat.hidden = b.charging && b.level === 1 && b.dischargingTime === Infinity; // un PC de mesa: sin batería que mostrar
        bat.style.opacity = b.level < 0.2 && !b.charging ? "0.5" : "1";
        quick.title = t("Internet, sonido y batería · rueda del mouse: volumen") + (bat.hidden ? "" : ` · ${Math.round(b.level * 100)} %`);
      };
      b.addEventListener("levelchange", upd); b.addEventListener("chargingchange", upd); upd();
    }).catch(() => {});

    const clock = el("button"); clock.id = "clock"; clock.type = "button";
    const hh = el("span"), dd = el("span");
    clock.append(hh, dd);
    clock.onclick = () => api.key("calendar");
    function tick() {
      const d = new Date();
      const a = d.toLocaleTimeString(LOCALE, { hour: "numeric", minute: "2-digit" }), b = d.toLocaleDateString(LOCALE, { day: "numeric", month: "numeric", year: "numeric" });
      if (hh.textContent !== a) hh.textContent = a;
      if (dd.textContent !== b) dd.textContent = b;
      clock.title = d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    }
    tick(); setInterval(tick, 5000);
    // En la esquina, como en Windows: mostrar el escritorio (minimiza todo; otro clic lo devuelve). Pegado al borde: se le atina sin mirar.
    const corner = el("button"); corner.id = "desktop"; corner.type = "button";
    corner.title = t("Mostrar el escritorio (minimiza todo; otro clic lo devuelve)");
    corner.setAttribute("aria-label", corner.title);
    corner.onclick = () => api.key("desktop");
    sys.append(peek, quick, clock, corner);
    if (DEMO && P.get("slot")) slot = { x: Number(P.get("slot")), w: 300 };

    renderTasks();
    api?.onTasks((list) => { tasks = Array.isArray(list) ? list : []; renderTasks(); });
    return;
  }

  // --- Menú de inicio: buscador, anclados y todos tus programas por letra ---
  const menu = el("div"); menu.id = "menu";
  const q = el("input"); q.id = "q"; q.type = "text"; q.spellcheck = false; q.placeholder = t("Buscar un programa");
  const list = el("div"); list.id = "list";
  const foot = el("div"); foot.id = "foot";
  const opts = el("button", "opts", t("Opciones de Nimbo")); opts.type = "button"; opts.onclick = () => api.options();
  foot.append(Object.assign(el("img"), { src: "/assets/icon.png", alt: "" }), el("span", "", "Nimbo"), opts);
  menu.append(q, list, foot);
  root.append(menu);
  let apps = [], loaded = false, pills = [];
  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/n\u0303/g, "ñ").replace(/\p{M}/gu, ""); // sin tildes, pero la ñ es una letra aparte

  const openApp = (a) => api.launch(a.id);
  const openPin = (a) => { if (a.windows.length) api.taskDo("focus", (a.windows.find((w) => !w.min) ?? a.windows[0]).h); else api.taskLaunch(a.key); api.close(); };
  const row = (a, onClick) => { const b = el("button", "row"); b.type = "button"; b.append(icon(a), el("span", "n", a.name)); b.onclick = onClick; return b; };

  let first = null; // lo que abre Enter
  function render() {
    const out = [];
    const term = norm(q.value.trim());
    first = null;
    if (term) {
      // «espan» encuentra «Español» (teclados sin ñ), pero «ñ» solo lo que tiene ñ
      const hay = (s) => (term.includes("ñ") ? norm(s) : norm(s).replace(/ñ/g, "n"));
      const hit = (a) => hay(a.name).includes(term);
      const starts = (a) => (hay(a.name).startsWith(term) ? 0 : 1);
      const found = [...tasks.filter((a) => a.pinned && hit(a)).map((a) => ({ a, go: () => openPin(a) })),
        ...apps.filter((a) => hit(a) && !tasks.some((p) => p.pinned && norm(p.name) === norm(a.name))).map((a) => ({ a, go: () => openApp(a) }))]
        .sort((x, y) => starts(x.a) - starts(y.a)).slice(0, 40);
      if (!found.length) out.push(el("p", "empty", loaded ? t("No encontré ese programa.") : t("Cargando tus programas…")));
      found.forEach((f, i) => { const r = row(f.a, f.go); if (!i) { r.classList.add("sel"); first = f.go; } out.push(r); });
    } else {
      // Lo de Nimbo: escribirle y sus pastillas (las mismas que van junto a él en la barra)
      out.push(el("h2", "", "Nimbo"));
      const pg = el("div", "pills");
      const chatB = el("button", "pill chat", t("Escribirle a Nimbo")); chatB.type = "button"; chatB.onclick = () => api.chat();
      pg.append(chatB);
      for (const p of pills) {
        const b = el("button", "pill"); b.type = "button"; b.title = p.name;
        if (p.color) b.style.setProperty("--c", p.color);
        b.append(el("i"), el("span", "n", p.name), el("b", "", p.badge));
        b.onclick = () => api.pill(p.id);
        pg.append(b);
      }
      out.push(pg);
      const pins = tasks.filter((a) => a.pinned);
      if (pins.length) {
        out.push(el("h2", "", t("Anclados")));
        const g = el("div", "grid");
        for (const a of pins) { const b = el("button", "app"); b.type = "button"; b.title = a.name; b.append(icon(a), el("span", "n", a.name)); b.onclick = () => openPin(a); g.append(b); }
        out.push(g);
      }
      out.push(el("h2", "", t("Todos los programas")));
      if (!apps.length) out.push(el("p", "empty", t("Cargando tus programas…")));
      let letter = "";
      for (const a of apps) {
        const l = /[a-z]/.test(norm(a.name)[0] ?? "") ? norm(a.name)[0].toUpperCase() : "#";
        if (l !== letter) { letter = l; out.push(el("div", "letter", l)); }
        out.push(row(a, () => openApp(a)));
      }
    }
    list.replaceChildren(...out);
  }
  q.oninput = () => { render(); list.scrollTop = 0; };
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") return api.close();
    // Flechas: bajar del buscador a la lista y moverse por ella (Enter abre el que tiene el foco; en el buscador, el primero)
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const items = [...list.querySelectorAll("button")], cur = items.indexOf(document.activeElement);
      const next = cur < 0 ? (e.key === "ArrowDown" ? (q.value.trim() && items.length > 1 ? 1 : 0) : -1) : cur + (e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault();
      list.querySelector(".sel")?.classList.remove("sel");
      if (next < 0 || !items.length) { if (first) items[0]?.classList.add("sel"); return q.focus(); } // de vuelta al buscador: Enter abre otra vez el primero
      const target = items[Math.min(next, items.length - 1)];
      target.focus();
      target.scrollIntoView({ block: "nearest" });
      return;
    }
    if (e.key === "Enter" && document.activeElement === q && first) return first();
    if (document.activeElement !== q && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) q.focus(); // escribir en cualquier parte busca
  });
  const reset = () => { q.value = ""; render(); list.scrollTop = 0; q.focus(); };
  api?.onTasks((l) => { tasks = Array.isArray(l) ? l : []; render(); });
  api?.onApps((l) => { apps = Array.isArray(l) ? l : []; loaded = true; render(); });
  api?.onOpen(reset);
  api?.onPills?.((l) => { pills = Array.isArray(l) ? l : []; if (!q.value.trim()) render(); });
  if (DEMO) { pills = [{ id: "chats", name: "Chats", color: "#d97757", badge: "2" }, { id: "github", name: "GitHub", color: "#a371f7", badge: "3" }, { id: "plan", name: "Plan", color: "#2dd4bf", badge: "3" }]; apps = ["Access", "Android Studio", "Brave", "Calculadora", "Cámara", "Discord", "Excel", "Spotify", "Steam", "Word"].map((name) => ({ id: name, name, icon: "" })); loaded = true; }
  reset();
})();
