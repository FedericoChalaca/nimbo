// Los widgets de Nimbo (la pastilla «Widgets»): reloj y calendario, el clima de tu ciudad, los medidores del PC, un temporizador de
// enfoque y una nota. Solo declara `createWidgets`; app.js lo conecta con la pastilla, la tarjeta y los avisos.
// Con la tarjeta cerrada no corre nada, salvo el temporizador que TÚ echaste a andar (un reloj de 1 s que solo compara la hora).

// --- Lo que se puede probar sin navegador (`node src/renderer/widgets.js`) ---
const POMO_MINS = { focus: 25, break: 5, long: 15 }; // de fábrica; se cambian con − y +
const POMO_STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90];
const POMO_ROUNDS = 4; // enfoques antes de la pausa larga
/** Lo que sigue cuando se acaba (o se salta) una fase: { phase, round } (round = enfoques hechos de esta vuelta). */
function pomoAfter({ phase, round }) {
  if (phase === "focus") return round + 1 >= POMO_ROUNDS ? { phase: "long", round: POMO_ROUNDS } : { phase: "break", round: round + 1 };
  return { phase: "focus", round: phase === "long" ? 0 : round };
}
/** Milisegundos que le quedan a la fase: corriendo (endsAt), en pausa (left) o sin empezar (lo que dure la fase). */
const pomoLeft = (s, now) => (s.endsAt ? Math.max(0, s.endsAt - now) : s.left ?? (s.mins?.[s.phase] ?? POMO_MINS[s.phase]) * 60_000);
/** "24:59"; con una hora o más, "1:05:00". */
function clockText(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`;
}
/** Un mes para pintar: cuántas casillas vacías van antes del día 1 y cuántos días tiene. first = día en que empieza la semana (0 = domingo). */
const monthGrid = (y, m, first) => ({ offset: (new Date(y, m, 1).getDay() - first + 7) % 7, days: new Date(y, m + 1, 0).getDate() });
/** El estado guardado del temporizador, saneado (lo escribe la propia página, pero un valor raro no debe romper la tarjeta). */
function pomoLoad(raw) {
  let s = null;
  try { s = JSON.parse(raw); } catch {}
  const ok = (n, max) => Number.isFinite(n) && n > 0 && n <= max;
  const mins = {};
  for (const k of Object.keys(POMO_MINS)) mins[k] = POMO_STEPS.includes(s?.mins?.[k]) ? s.mins[k] : POMO_MINS[k];
  const phase = Object.keys(POMO_MINS).includes(s?.phase) ? s.phase : "focus";
  return { phase, round: Number.isInteger(s?.round) && s.round >= 0 && s.round <= POMO_ROUNDS ? s.round : 0,
    endsAt: ok(s?.endsAt, 8.64e15) ? s.endsAt : 0, left: ok(s?.left, 90 * 60_000) ? s.left : null, mins };
}

function createWidgets({ el, t, api, locale, eventDays = () => new Set(), onBadge = () => {}, onRing = () => {}, onPomo = () => {}, storage = localStorage, desk = false }) {
  const root = el("div", "wg");
  const btn = (cls, text, title, fn) => { const b = el("button", cls, text); b.type = "button"; if (title) { b.title = title; b.setAttribute("aria-label", title); } b.onclick = fn; return b; };
  const box = (cls, title) => { const b = el("section", "wg-box " + cls); if (title) b.append(el("h3", "", title)); return b; };
  let data = { city: "", weather: null, sys: null };

  // --- Reloj y calendario ---
  const clockBox = box("wg-clock");
  const time = el("div", "wg-time"), hm = el("b"), period = el("span"), date = el("div", "wg-date");
  time.append(hm, period);
  const calTitle = btn("wg-month", "", t("Volver a hoy"), () => { view = null; drawCal(true); });
  const calHead = el("div", "wg-calhead");
  calHead.append(calTitle, btn("wg-nav", "‹", t("Mes anterior"), () => moveMonth(-1)), btn("wg-nav", "›", t("Mes siguiente"), () => moveMonth(1)));
  const grid = el("div", "wg-grid");
  const clockHead = el("div", "wg-clockhead"), calPart = el("div", "wg-cal");
  clockHead.append(time, date);
  calPart.append(calHead, grid);
  clockBox.append(clockHead, calPart);
  let view = null, calKey = ""; // view: el mes a la vista ({ y, m }); null = el de hoy
  const weekInfo = (() => { try { const l = new Intl.Locale(locale); return l.getWeekInfo?.() ?? l.weekInfo; } catch { return null; } })();
  const FIRST = (weekInfo?.firstDay ?? 1) % 7; // 0 = domingo
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  function moveMonth(step) {
    const now = new Date(), v = view ?? { y: now.getFullYear(), m: now.getMonth() }, d = new Date(v.y, v.m + step, 1);
    view = { y: d.getFullYear(), m: d.getMonth() };
    drawCal(true);
  }
  function drawClock(now = new Date()) {
    const parts = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).formatToParts(now);
    const text = parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(), ap = parts.find((p) => p.type === "dayPeriod")?.value ?? "";
    if (hm.textContent !== text) hm.textContent = text;
    if (period.textContent !== ap) period.textContent = ap;
    const d = today();
    if (date.textContent !== d) { date.textContent = d; onBadge(); } // cambió el día
    drawCal(false);
  }
  function drawCal(force) {
    const now = new Date(), v = view ?? { y: now.getFullYear(), m: now.getMonth() }, marks = eventDays();
    const key = `${v.y}-${v.m}|${iso(now)}|${[...marks].join()}`;
    if (!force && key === calKey) return;
    calKey = key;
    calTitle.textContent = new Date(v.y, v.m, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
    const cells = [];
    for (let i = 0; i < 7; i++) cells.push(el("b", "", new Date(2023, 0, 1 + ((FIRST + i) % 7)).toLocaleDateString(locale, { weekday: "narrow" }))); // el 1-ene-2023 fue domingo
    const { offset, days } = monthGrid(v.y, v.m, FIRST);
    for (let i = 0; i < offset; i++) cells.push(el("i"));
    for (let d = 1; d <= days; d++) {
      const day = iso(new Date(v.y, v.m, d)), c = el("i", [day === iso(now) ? "today" : "", marks.has(day) ? "ev" : ""].join(" ").trim(), String(d));
      if (marks.has(day)) c.title = t("Tienes algo en la agenda");
      cells.push(c);
    }
    grid.replaceChildren(...cells);
  }

  // --- Clima (Open-Meteo, solo si escribiste tu ciudad) ---
  const SKY = { clear: ["☀️", t("Despejado")], partly: ["⛅", t("Algo nublado")], cloudy: ["☁️", t("Nublado")], fog: ["🌫️", t("Niebla")],
    drizzle: ["🌦️", t("Llovizna")], rain: ["🌧️", t("Lluvia")], snow: ["❄️", t("Nieve")], storm: ["⛈️", t("Tormenta")] };
  const skyIcon = (w) => (w.night && w.sky === "clear" ? "🌙" : w.night && w.sky === "partly" ? "☁️" : (SKY[w.sky] ?? SKY.cloudy)[0]);
  const deg = (n) => (n === null || n === undefined ? "–" : `${n}°`);
  const weatherBox = box("wg-weather");
  let cityEdit = false, cityBusy = false, cityError = "";
  function drawWeather() {
    const w = data.weather;
    // En el escritorio no se escribe (su ventana no toma el teclado): la ciudad se elige en la tarjeta de la pastilla
    if (desk && !data.city) { weatherBox.replaceChildren(el("h3", "", t("Clima")), btn("wg-link", t("Elige tu ciudad en la pastilla Widgets"), "", () => api.openCard())); return; }
    if (cityEdit || !data.city) {
      const form = el("form", "wg-city");
      const input = Object.assign(el("input"), { type: "text", maxLength: 60, placeholder: t("Tu ciudad"), value: cityEdit ? data.city.replace(/, [A-Z]{2}$/, "") : "", spellcheck: false, autocomplete: "off" });
      input.setAttribute("aria-label", t("Tu ciudad"));
      const go = el("button", "", cityBusy ? t("Buscando…") : t("Ver clima"));
      go.disabled = cityBusy;
      form.append(input, go);
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (cityBusy || (!input.value.trim() && !data.city)) return;
        cityBusy = true; cityError = ""; go.disabled = true; go.textContent = t("Buscando…");
        const r = await api.widgetsCity(input.value).catch(() => ({ error: "offline" }));
        cityBusy = false;
        if (!r || r.error) cityError = r?.error === "notfound" ? t("No encontré esa ciudad. Prueba con otro nombre.") : t("Sin conexión: no pude buscarla.");
        else { data.city = r.city; data.weather = r.weather; cityEdit = false; onBadge(); }
        input.blur(); // antes de quitarlo: un cuadro que desaparece con el foco no avisa, y la isla se quedaría con el teclado
        drawWeather();
      };
      const rows = [el("h3", "", t("Clima")), form, el("p", cityError ? "wg-note err" : "wg-note", cityError || t("Se consulta en Open-Meteo: solo viaja el nombre de la ciudad."))];
      if (cityEdit) rows.push(btn("wg-link", t("Cancelar"), "", () => { cityEdit = false; cityError = ""; drawWeather(); }));
      weatherBox.replaceChildren(...rows);
      return;
    }
    const head = el("div", "wg-whead");
    const name = btn("wg-link", data.city, t("Cambiar de ciudad (vacío = quitar el clima)"), () => { if (desk) return api.openCard(); cityEdit = true; drawWeather(); });
    if (!w) { head.append(name); weatherBox.replaceChildren(head, el("p", "wg-note", t("No pude traer el clima ahora. Se intenta de nuevo al abrir."))); return; }
    const now = el("div", "wg-now");
    const [, skyName] = SKY[w.sky] ?? SKY.cloudy;
    now.append(el("span", "wg-ico", skyIcon(w)), el("b", "", deg(w.temp)));
    head.append(now, name);
    const d0 = w.days[0];
    const line = [skyName, w.feels !== null && w.feels !== w.temp ? t("sensación {0}°", w.feels) : "", d0?.rain !== null && d0?.rain !== undefined ? t("lluvia {0} %", d0.rain) : ""].filter(Boolean).map((s) => s.replace(/ /g, "\u00a0")).join(" · "); // cada dato entero en su renglón
    const next = el("div", "wg-days");
    for (const d of w.days.slice(1, 4)) {
      const c = el("div");
      c.title = (SKY[d.sky] ?? SKY.cloudy)[1] + (d.rain !== null ? " · " + t("lluvia {0} %", d.rain) : "");
      c.append(el("span", "", new Date(d.date + "T12:00").toLocaleDateString(locale, { weekday: "short" }).replace(".", "")), el("span", "wg-ico", (SKY[d.sky] ?? SKY.cloudy)[0]), el("b", "", deg(d.max)), el("i", "", deg(d.min)));
      next.append(c);
    }
    weatherBox.replaceChildren(head, el("p", "wg-note", line), next);
  }

  // --- Sistema: procesador, memoria, gráfica, disco y batería ---
  const sysBox = box("wg-sys");
  const meter = (name) => {
    const row = el("div", "wg-m hidden"), val = el("b"), fill = el("u"), bar = el("i");
    bar.append(fill);
    row.append(el("span", "", name), val, bar);
    sysBox.append(row);
    return (pct, text, level = "") => {
      row.classList.remove("hidden");
      if (val.textContent !== text) val.textContent = text;
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      row.className = `wg-m ${level}`.trim();
    };
  };
  const mCpu = meter(t("Procesador")), mRam = meter(t("Memoria")), mGpu = meter(t("Gráfica")), mDisk = meter(t("Disco")), mBat = meter(t("Batería"));
  const gb = (bytes) => (bytes / 2 ** 30).toLocaleString(locale, { maximumFractionDigits: bytes >= 100 * 2 ** 30 ? 0 : 1 });
  const lvl = (n, warn, bad) => (n >= bad ? "bad" : n >= warn ? "warn" : "");
  let battery = null;
  navigator.getBattery?.().then((b) => { battery = b; const up = () => drawSys(); b.addEventListener("levelchange", up); b.addEventListener("chargingchange", up); up(); }).catch(() => {});
  function drawSys() {
    const s = data.sys;
    if (s) {
      mCpu(s.cpu, `${s.cpu} %`, lvl(s.cpu, 85, 95));
      const ram = Math.round((100 * s.ram.used) / s.ram.total);
      mRam(ram, `${gb(s.ram.used)} / ${gb(s.ram.total)} GB`, lvl(ram, 85, 95));
      if (s.gpu) mGpu(s.gpu.temp, s.gpu.util === null ? `${s.gpu.temp} °C` : `${s.gpu.temp} °C · ${s.gpu.util} %`, lvl(s.gpu.temp, 80, 88));
      if (s.disk?.total) { const used = Math.round(100 * (1 - s.disk.free / s.disk.total)); mDisk(used, t("{0} GB libres", gb(s.disk.free)), lvl(used, 90, 97)); }
    }
    // Un PC de mesa dice «100 % y cargando» sin tener batería: solo se pinta si alguna vez se descarga o no está llena
    if (battery && (battery.level < 1 || !battery.charging)) { const p = Math.round(battery.level * 100); mBat(p, `${p} %${battery.charging ? " ⚡" : ""}`, !battery.charging && p <= 20 ? "bad" : ""); }
  }

  // --- Temporizador de enfoque (pomodoro): enfoque → pausa, y cada 4 enfoques una pausa larga ---
  const PHASE = { focus: t("Enfoque"), break: t("Pausa"), long: t("Pausa larga") };
  const pomoBox = box("wg-pomo");
  let pomo = pomoLoad(storage.getItem("nimbo.pomo"));
  // onPomo: la isla y los widgets del escritorio comparten el temporizador; lo que cambia una página le llega a la otra (por main)
  const savePomo = () => { const raw = JSON.stringify(pomo); try { storage.setItem("nimbo.pomo", raw); } catch {} onPomo(raw); };
  const tabs = el("div", "wg-tabs"), dots = el("div", "wg-dots"), left = el("b", "wg-left");
  const tabEls = Object.keys(PHASE).map((k) => { const b = btn("", PHASE[k], "", () => setPhase(k)); tabs.append(b); return [k, b]; });
  const play = btn("wg-play", "", "", () => (pomo.endsAt ? pause() : start()));
  const less = btn("wg-step", "−", t("Menos minutos"), () => stepMins(-1)), more = btn("wg-step", "+", t("Más minutos"), () => stepMins(1));
  const reset = btn("wg-step", "↺", t("Volver a empezar esta fase"), () => { pomo.endsAt = 0; pomo.left = null; savePomo(); drawPomo(); onBadge(); ensureTick(); });
  const skip = btn("wg-step", "⏭", t("Saltar a la fase siguiente"), () => { Object.assign(pomo, pomoAfter(pomo), { endsAt: 0, left: null }); savePomo(); drawPomo(); onBadge(); });
  const ctl = el("div", "wg-ctl");
  ctl.append(less, left, more, play, reset, skip);
  const pomoTop = el("div", "wg-ptop");
  pomoTop.append(tabs, dots);
  pomoBox.append(pomoTop, ctl);
  function setPhase(k) { if (pomo.phase === k) return; pomo.phase = k; pomo.endsAt = 0; pomo.left = null; savePomo(); drawPomo(); onBadge(); }
  function stepMins(dir) {
    if (pomo.endsAt) return;
    const i = POMO_STEPS.indexOf(pomo.mins[pomo.phase]);
    pomo.mins[pomo.phase] = POMO_STEPS[Math.max(0, Math.min(POMO_STEPS.length - 1, i + dir))];
    pomo.left = null;
    savePomo(); drawPomo();
  }
  function start() { pomo.endsAt = Date.now() + pomoLeft(pomo, Date.now()); pomo.left = null; savePomo(); drawPomo(); onBadge(); ensureTick(); }
  function pause() { pomo.left = pomoLeft(pomo, Date.now()); pomo.endsAt = 0; savePomo(); drawPomo(); onBadge(); }
  let badgeMin = -1;
  function drawPomo() {
    const ms = pomoLeft(pomo, Date.now()), text = clockText(ms);
    if (left.textContent !== text) left.textContent = text;
    pomoBox.dataset.phase = pomo.phase;
    pomoBox.classList.toggle("run", !!pomo.endsAt);
    for (const [k, b] of tabEls) b.classList.toggle("on", k === pomo.phase);
    const label = pomo.endsAt ? t("Pausar") : pomo.left ? t("Seguir") : t("Iniciar");
    if (play.textContent !== label) play.textContent = label;
    less.disabled = more.disabled = !!pomo.endsAt;
    if (dots.children.length !== POMO_ROUNDS) dots.replaceChildren(...Array.from({ length: POMO_ROUNDS }, () => el("i")));
    [...dots.children].forEach((d, i) => d.classList.toggle("on", i < pomo.round));
    dots.title = t("{0} de {1} enfoques de esta vuelta", pomo.round, POMO_ROUNDS);
    const m = pomo.endsAt ? Math.ceil(ms / 60_000) : -1; // la pastilla muestra los minutos: solo se avisa cuando cambian
    if (m !== badgeMin) { badgeMin = m; onBadge(); }
  }
  function ring() {
    const done = pomo.phase, next = pomoAfter(pomo);
    Object.assign(pomo, next, { endsAt: 0, left: null });
    savePomo();
    const title = done === "focus" ? (next.phase === "long" ? t("Se acabó el enfoque: te ganaste la pausa larga ({0} min)", pomo.mins.long) : t("Se acabó el enfoque: descansa {0} min", pomo.mins.break))
      : t("Se acabó la pausa: a enfocarse otra vez");
    drawPomo();
    onRing({ title, phase: done });
  }

  // --- Nota rápida (se guarda sola en tu PC) ---
  const noteBox = box("wg-notebox");
  const note = Object.assign(el("textarea"), { rows: 2, maxLength: 20_000, placeholder: t("Anota algo rápido… se guarda solo en tu PC"), spellcheck: false });
  note.setAttribute("aria-label", t("Nota rápida"));
  let noteTimer = 0, noteLoaded = false;
  const saveNote = () => { clearTimeout(noteTimer); noteTimer = 0; if (noteLoaded) api.noteSet(note.value); };
  note.addEventListener("input", () => { clearTimeout(noteTimer); noteTimer = setTimeout(saveNote, 600); });
  note.addEventListener("blur", () => { if (noteTimer) saveNote(); });
  noteBox.append(note);
  if (desk) { note.readOnly = true; note.tabIndex = -1; note.placeholder = t("Tu nota rápida: tócala para escribir"); noteBox.onclick = () => api.openCard(); }
  const NOTE_HINT = note.placeholder;
  // `null` = hay nota pero no se pudo leer (otro programa la tiene abierta): no se deja escribir, para no guardarle encima.
  // Se vuelve a intentar cada vez que se pinta la tarjeta.
  function loadNote(text) {
    if (noteLoaded) return;
    const failed = text === null || text === undefined;
    note.disabled = failed;
    note.placeholder = failed ? t("No pude leer tu nota ahora mismo.") : NOTE_HINT;
    if (failed) return;
    note.value = String(text);
    noteLoaded = true;
  }

  // --- Carpetas del escritorio (Windows): aquí se les escribe el nombre, porque la ventana del escritorio no toma el teclado ---
  const foldersBox = box("wg-folders hidden");
  const folderRows = new Map(); // id → { input, busy() }
  async function drawFolders() {
    if (desk || !api.deskFolders) return;
    const res = await api.deskFolders().catch(() => null), list = Array.isArray(res?.list) ? res.list : [];
    foldersBox.classList.toggle("hidden", !list.length);
    if (list.map((f) => f.id).join() !== [...folderRows.keys()].join()) {
      folderRows.clear();
      foldersBox.replaceChildren(el("h3", "", t("Carpetas del escritorio")), ...list.map((f) => {
        const input = Object.assign(el("input"), { type: "text", maxLength: 40, value: f.name, placeholder: t("Nombre de la carpeta"), spellcheck: false, autocomplete: "off" });
        input.setAttribute("aria-label", t("Nombre de la carpeta"));
        let timer = 0;
        const send = () => { clearTimeout(timer); timer = 0; api.deskFolderName(f.id, input.value); };
        input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(send, 400); });
        input.addEventListener("blur", () => { if (timer) send(); });
        folderRows.set(f.id, { input, busy: () => timer !== 0 });
        return input;
      }));
    } else {
      // Mismas carpetas: solo se pone al día el nombre que cambió en otra parte (nunca el que estás escribiendo)
      for (const f of list) { const row = folderRows.get(f.id); if (row.input !== document.activeElement && !row.busy() && row.input.value !== f.name) row.input.value = f.name; }
    }
    // «Escribir otro nombre…» en el escritorio: se lleva a esa carpeta y se resalta (el teclado lo toma cuando la toques)
    const go = folderRows.get(res?.focus)?.input;
    if (go) { go.scrollIntoView({ block: "center" }); go.classList.remove("flash"); void go.offsetWidth; go.classList.add("flash"); }
  }

  const lay = el("div", "wg-lay");
  lay.append(clockBox, weatherBox, sysBox, pomoBox, noteBox, foldersBox);
  root.append(lay, el("div", "wg-more")); // .wg-more: la sombra de «hay más abajo» cuando la tarjeta no cabe

  // Un solo reloj de 1 s, vivo solo mientras la tarjeta se ve o hay un temporizador corriendo
  let timer = 0, ticks = 0, sysBusy = false;
  const visible = () => (desk ? !document.hidden : root.isConnected && root.offsetParent !== null);
  function tick() {
    const vis = visible();
    if (!desk && pomo.endsAt && Date.now() >= pomo.endsAt) ring(); // solo la isla avisa; el escritorio espera a que ella cambie de fase
    if (pomo.endsAt || vis) drawPomo();
    if (vis) {
      drawClock();
      if (++ticks % (desk ? 5 : 2) === 0 && !sysBusy && sysBox.isConnected) { sysBusy = true; api.widgetsSys().then((s) => { if (s) { data.sys = s; drawSys(); } }).catch(() => {}).finally(() => { sysBusy = false; }); }
      if (ticks % 2 === 0) drawFolders(); // con la tarjeta abierta: una carpeta nueva, o la que pidió nombre desde el escritorio
    }
    if (!vis && !pomo.endsAt) { clearInterval(timer); timer = 0; }
  }
  function ensureTick() { if (!timer) timer = setInterval(tick, 1000); }
  /** Trae el clima (main lo guarda 20 min) y los medidores. */
  async function refresh() {
    const d = await api.widgets().catch(() => null);
    if (!d) return;
    const had = data.weather?.temp, before = JSON.stringify([data.city, data.weather]);
    data = { city: String(d.city ?? ""), weather: d.weather ?? null, sys: d.sys ?? data.sys };
    // Solo si cambió: repintar crea un cuadro de ciudad nuevo, y sin ciudad puesta borraba lo que estabas escribiendo en él
    if (!cityEdit && !cityBusy && JSON.stringify([data.city, data.weather]) !== before) drawWeather();
    drawSys();
    if (had !== data.weather?.temp) onBadge();
  }
  if (pomo.endsAt) ensureTick(); // un temporizador que venía corriendo (Nimbo se reinició)

  return {
    root,
    /** Cada pieza suelta, para los widgets del escritorio (desk-page.js las reparte en sus fichas). */
    parts: { clock: clockHead, cal: calPart, weather: weatherBox, sys: sysBox, pomo: pomoBox, note: noteBox },
    setNote(text) { noteLoaded = false; loadNote(String(text ?? "")); },
    /** El temporizador tal como lo dejó la otra página (se guarda, pero no se le devuelve: sin eco). */
    setPomo(raw) { pomo = pomoLoad(raw); try { storage.setItem("nimbo.pomo", JSON.stringify(pomo)); } catch {} drawPomo(); onBadge(); if (pomo.endsAt) ensureTick(); },
    today,
    refresh,
    /** Lo que muestra la pastilla: los minutos del temporizador, la temperatura o el día del mes. */
    badge: () => (pomo.endsAt ? `${Math.max(1, Math.ceil(pomoLeft(pomo, Date.now()) / 60_000))}′` : data.weather ? `${data.weather.temp}°` : String(new Date().getDate())),
    /** La tarjeta (siempre el mismo elemento: lo que estés escribiendo no se pierde al repintar). */
    render() {
      drawClock(); drawWeather(); drawSys(); drawPomo();
      if (!noteLoaded) api.note().then(loadNote, () => loadNote(null));
      drawFolders();
      refresh();
      ensureTick();
      return root;
    },
  };
}

if (typeof module !== "undefined") {
  module.exports = { pomoAfter, pomoLeft, pomoLoad, clockText, monthGrid };
  // Autoprueba: `node src/renderer/widgets.js`
  if (require.main === module) {
    const assert = require("assert");
    // Una vuelta completa: 4 enfoques con pausas cortas, la pausa larga y vuelve a empezar
    let s = { phase: "focus", round: 0 };
    const seen = [];
    for (let i = 0; i < 9; i++) { s = pomoAfter(s); seen.push(`${s.phase}${s.round}`); }
    assert.deepStrictEqual(seen, ["break1", "focus1", "break2", "focus2", "break3", "focus3", "long4", "focus0", "break1"]);
    assert.strictEqual(pomoLeft({ phase: "focus", endsAt: 0, left: null, mins: { focus: 25 } }, 0), 25 * 60_000);
    assert.strictEqual(pomoLeft({ phase: "break", endsAt: 0, left: 90_000 }, 0), 90_000); // en pausa
    assert.strictEqual(pomoLeft({ phase: "break", endsAt: 5000 }, 2000), 3000); // corriendo
    assert.strictEqual(pomoLeft({ phase: "break", endsAt: 5000 }, 9000), 0);
    assert.strictEqual(pomoLeft({ phase: "long", endsAt: 0, left: null }, 0), 15 * 60_000); // sin minutos guardados: los de fábrica
    assert.deepStrictEqual([clockText(25 * 60_000), clockText(59_001), clockText(1000), clockText(0), clockText(65 * 60_000)], ["25:00", "01:00", "00:01", "00:00", "1:05:00"]);
    assert.deepStrictEqual(monthGrid(2026, 11, 0), { offset: 2, days: 31 }); // dic-2026 empieza martes; semana desde el domingo
    assert.deepStrictEqual(monthGrid(2026, 11, 1), { offset: 1, days: 31 }); // semana desde el lunes
    assert.deepStrictEqual(monthGrid(2028, 1, 1), { offset: 1, days: 29 }); // febrero bisiesto
    assert.deepStrictEqual(pomoLoad("basura"), { phase: "focus", round: 0, endsAt: 0, left: null, mins: { focus: 25, break: 5, long: 15 } });
    assert.deepStrictEqual(pomoLoad(JSON.stringify({ phase: "long", round: 9, endsAt: -5, left: 1e12, mins: { focus: 45, break: 7, long: "x" } })),
      { phase: "long", round: 0, endsAt: 0, left: null, mins: { focus: 45, break: 5, long: 15 } });
    assert.deepStrictEqual(pomoLoad(JSON.stringify({ phase: "break", round: 2, endsAt: 1e12, left: null, mins: { focus: 25, break: 10, long: 15 } })),
      { phase: "break", round: 2, endsAt: 1e12, left: null, mins: { focus: 25, break: 10, long: 15 } });
    console.log("widgets.js ok");
  }
}
