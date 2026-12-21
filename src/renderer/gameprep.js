// La tarjeta «Preparar para jugar» (pastilla «Jugar»): lo que tienes abierto con la memoria que usa, y el botón que lo cierra antes de
// abrir el juego. Solo declara `createGamePrep`; app.js lo conecta con la pastilla, y main (integrations/gameprep.js) lee y cierra.
// Nada se cierra sin que toques el botón: la lista con sus casillas ES la confirmación. Y a lo que tiene ventana solo se le pide:
// si pregunta algo o se esconde junto al reloj, la tarjeta lo dice y terminarlo queda para otro botón.

// --- Lo que se puede probar sin navegador (`node src/renderer/gameprep.js`) ---
const SURE_MS = 700; // «Forzar cierre» pide dos toques, y un doble clic no cuenta como dos: el segundo solo vale pasado este rato
/** "2,1 GB" · "350 MB" (menos de 1 GB va en MB, sin decimales) */
function memText(bytes, locale) {
  const gb = bytes / 2 ** 30;
  return gb >= 1 ? `${gb.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 2 ** 20)} MB`;
}
/** Lo marcado: { keys, mem } (lo que no se deja cerrar no cuenta; `on` = Map clave → marcado; wsl = { mem } si se apaga Linux) */
function chosen(rows, on, wsl) {
  const picked = rows.filter((r) => !r.locked && on.get(r.key) === true);
  return { keys: picked.map((r) => r.key), mem: picked.reduce((n, r) => n + r.mem, 0) + (wsl?.mem ?? 0) };
}
/** Tras «forzar» uno: lo que ya se sabía de los demás se conserva y lo nuevo reemplaza lo suyo. */
function mergeOutcome(prev, next) {
  if (!prev) return next;
  const fresh = new Map(next.results.map((r) => [r.key, r]));
  return { freed: prev.freed + next.freed, wslDone: next.wslDone ?? prev.wslDone, failed: next.failed === true,
    results: [...prev.results.map((r) => fresh.get(r.key) ?? r), ...next.results.filter((r) => !prev.results.some((p) => p.key === r.key))] };
}

/**
 * @param working () => cuántos chats de Claude están trabajando ahora (para avisar antes de cerrarle el programa)
 */
function createGamePrep({ el, t, api, locale, working = () => 0, onChange = () => {} }) {
  const root = el("div", "gp");
  let view = "idle"; // idle (sin cargar) · loading · list · closing · done · error
  let data = null, outcome = null, wslOn = false;
  let seen = false; // el resultado del último cierre ya se te mostró (si terminó con la tarjeta cerrada, te espera)
  const on = new Map(); // clave → marcado (lo que se ve en las casillas)
  const btn = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
  const ramLine = (ram) => t("Memoria en uso: {0} de {1}", memText(ram.total - ram.free, locale), memText(ram.total, locale));

  function take(d) {
    data = d;
    on.clear();
    for (const r of d.rows) on.set(r.key, r.on === true);
    wslOn = d.wsl?.on === true;
  }
  async function load() {
    view = "loading"; draw();
    const d = await Promise.resolve().then(() => api.prepList()).catch(() => null);
    if (d?.rows) { take(d); view = "list"; } else view = "error";
    draw();
  }
  async function close(keys, wsl, force) {
    const prev = force ? outcome : null;
    view = "closing"; draw(); onChange();
    const r = await Promise.resolve().then(() => api.prepClose({ keys, wsl, force })).catch(() => null);
    if (r?.rows) { outcome = mergeOutcome(prev, { freed: r.freed ?? 0, results: r.results ?? [], wslDone: r.wslDone ?? null, failed: r.failed === true }); take(r); view = "done"; }
    else view = "error";
    seen = root.getClientRects().length > 0; // ¿tenías la tarjeta a la vista cuando terminó?
    draw(); onChange();
  }

  function row(r, refresh) {
    const line = el("label", "gp-row" + (r.locked ? " off" : ""));
    const box = el("input");
    box.type = "checkbox"; box.checked = on.get(r.key) === true; box.disabled = r.locked;
    box.onchange = () => { on.set(r.key, box.checked); api.prepPick(r.key, box.checked); refresh(); };
    const icon = r.icon ? el("img") : el("span", "gp-noicon");
    if (r.icon) { icon.src = r.icon; icon.alt = ""; }
    line.append(box, icon, el("span", "gp-name", r.locked ? t("{0} · corre como administrador: no se deja cerrar", r.name) : r.name), el("b", "", memText(r.mem, locale)));
    return line;
  }
  const title = (name, hint) => { const h = el("h4", "", name); h.append(el("small", "", hint)); return h; };

  function drawList() {
    const out = [el("p", "gp-ram", ramLine(data.ram))];
    // En un portátil sin cargador el juego va más lento por más memoria que quede libre
    if (data.battery === true) out.push(el("p", "gp-warn", t("Estás con batería: conecta el cargador, que sin él el juego va más lento.")));
    if (working() > 0) out.push(el("p", "gp-warn", t("Claude está trabajando ahora: si cierras su programa, se queda a medias.")));
    const go = btn("gp-go", "", () => { const c = chosen(data.rows, on, null); close(c.keys, !!data.wsl && wslOn, false); });
    const refresh = () => {
      const c = chosen(data.rows, on, data.wsl && wslOn ? data.wsl : null), any = c.keys.length > 0 || (!!data.wsl && wslOn);
      go.disabled = !any;
      go.textContent = any ? t("Cerrar lo marcado · {0}", memText(c.mem, locale)) : t("Nada marcado");
    };
    const open = data.rows.filter((r) => r.kind === "open"), bg = data.rows.filter((r) => r.kind === "bg");
    out.push(title(t("Abiertos"), t("se les pide cerrar, como con la X")));
    if (open.length) out.push(...open.map((r) => row(r, refresh))); else out.push(el("p", "gp-note", t("No tienes ningún programa abierto.")));
    if (bg.length || data.wsl) out.push(title(t("En segundo plano"), t("sin ventana: se cierran de una, sin preguntar")));
    out.push(...bg.map((r) => row(r, refresh)));
    if (data.wsl) {
      const line = el("label", "gp-row"), box = el("input"), name = el("span", "gp-name", t("Linux (WSL) y Docker"));
      box.type = "checkbox"; box.checked = wslOn;
      box.onchange = () => { wslOn = box.checked; api.prepPick("wsl", wslOn); refresh(); };
      name.append(el("small", "", t("se apaga como un computador: lo que corra ahí se detiene")));
      line.append(box, el("span", "gp-noicon", "🐧"), name, el("b", "", memText(data.wsl.mem, locale)));
      out.push(line);
    }
    const foot = el("div", "gp-foot");
    const again = btn("gp-again", "↻", load);
    again.title = t("Volver a mirar"); again.setAttribute("aria-label", again.title);
    foot.append(go, again);
    // El botón va de último y pegado abajo: con muchos programas la lista se desplaza y él sigue a la mano
    out.push(el("p", "gp-note", t("Si alguno pregunta si guardas, se queda abierto esperándote. Si no sabes qué es algo, déjalo sin marcar.")), foot);
    refresh();
    root.replaceChildren(...out);
  }

  function drawDone() {
    const left = outcome.results.filter((r) => r.state !== "closed");
    // «Ya puedes abrir el juego» solo si de verdad no quedó nada pendiente
    const head = outcome.failed ? t("No pude terminar de cerrar. Mira qué quedó abierto.")
      : left.length ? t("Cerré lo que se dejó. Esto quedó pendiente:")
      : outcome.freed >= 50 * 2 ** 20 ? t("Listo: {0} más libres. Ya puedes abrir el juego.", memText(outcome.freed, locale)) : t("Listo. Ya puedes abrir el juego.");
    const out = [el("p", outcome.failed ? "gp-res" : "gp-done", head)];
    for (const r of left) {
      if (r.state === "hidden") continue; // van juntos, abajo
      const line = el("p", "gp-res");
      if (r.state === "open") {
        line.append(el("span", "", t("{0}: sigue abierto. Mira si te está preguntando algo.", r.name)));
        // «Forzar» pide un segundo toque (y no vale el de un doble clic): lo que no se guardó se pierde
        let armed = 0;
        const force = btn("gp-force", t("Forzar cierre"), () => {
          if (force.dataset.sure) { if (Date.now() - armed >= SURE_MS) close([r.key], false, true); return; }
          armed = Date.now(); force.dataset.sure = "1"; force.textContent = t("¿Seguro? Se pierde lo que no guardaste");
          setTimeout(() => { if (force.isConnected) { delete force.dataset.sure; force.textContent = t("Forzar cierre"); } }, 4000 + SURE_MS);
        });
        line.append(force);
      } else line.append(el("span", "", r.state === "denied" ? t("{0}: no se deja cerrar (corre como administrador).", r.name) : t("{0}: se cerró y volvió a abrirse solo.", r.name)));
      out.push(line);
    }
    // Los que cerraron su ventana pero siguen encendidos (junto al reloj): ya tuvieron cómo preguntar si guardabas, así que
    // terminarlos es un solo toque, para todos a la vez. Pero lo decides tú: puede que alguno siga guardando.
    const hidden = left.filter((r) => r.state === "hidden");
    if (hidden.length) {
      const line = el("p", "gp-res"), names = hidden.map((r) => r.name).join(", ");
      line.append(el("span", "", hidden.length === 1 ? t("{0}: cerró su ventana pero sigue encendido (se escondió junto al reloj).", names)
        : t("{0}: cerraron su ventana pero siguen encendidos (se escondieron junto al reloj).", names)));
      line.append(btn("gp-force", hidden.length === 1 ? t("Cerrarlo del todo") : t("Cerrarlos del todo"), () => close(hidden.map((r) => r.key), false, true)));
      out.push(line);
    }
    if (outcome.wslDone === "error") out.push(el("p", "gp-res", t("No pude apagar Linux (WSL).")));
    if (left.length && !outcome.failed && outcome.freed >= 50 * 2 ** 20) out.push(el("p", "gp-note", t("Por ahora hay {0} más libres.", memText(outcome.freed, locale))));
    out.push(el("p", "gp-ram", ramLine(data.ram)));
    const foot = el("div", "gp-foot");
    foot.append(btn("gp-go quiet", t("Ver qué quedó abierto"), () => { outcome = null; view = "list"; draw(); }));
    out.push(foot);
    root.replaceChildren(...out);
  }

  function draw() {
    root.dataset.view = view;
    if (view === "list") return drawList();
    if (view === "done") return drawDone();
    if (view === "closing") return root.replaceChildren(el("p", "gp-done", t("Cerrando…")), el("p", "gp-note", t("Les estoy pidiendo cerrar. Puede tardar unos segundos.")));
    if (view === "error") return root.replaceChildren(el("p", "gp-res", t("No pude mirar tus programas abiertos.")), btn("gp-go quiet", t("Reintentar"), load));
    root.replaceChildren(el("p", "gp-note", t("Mirando qué tienes abierto…")));
  }

  return {
    root,
    /**
     * Lo que va en la tarjeta, cada vez que se ABRE (app.js no la rehace mientras está a la vista). Se mira de nuevo qué hay: una
     * lista de hace un rato ya no sirve. Un cierre en marcha sigue, y su resultado se muestra una vez aunque terminara sin ti.
     */
    render() {
      if (view === "done") { if (seen) { outcome = null; view = "idle"; } else { seen = true; draw(); } }
      else if (view === "list") view = "idle";
      if (view === "idle" || view === "error") load();
      return root;
    },
    /** Cerrando programas, o con un resultado que aún no viste: la pastilla sigue a la vista aunque cierres la tarjeta. */
    busy: () => view === "closing" || (view === "done" && !seen),
  };
}

if (typeof module !== "undefined") {
  module.exports = { memText, chosen, mergeOutcome, createGamePrep };
  if (require.main === module) {
    const assert = require("assert");
    const MB = 2 ** 20;
    assert.deepStrictEqual([memText(350 * MB, "es-CO"), memText(2150 * MB, "es-CO"), memText(1024 * MB, "en-US"), memText(0, "es-CO"), memText(1023.6 * MB, "es-CO")], ["350 MB", "2,1 GB", "1.0 GB", "0 MB", "1024 MB"]);
    const rows = [{ key: "a", mem: 100 * MB }, { key: "b", mem: 50 * MB, locked: true }, { key: "c", mem: 30 * MB }];
    assert.deepStrictEqual(chosen(rows, new Map([["a", true], ["b", true], ["c", false]]), null), { keys: ["a"], mem: 100 * MB });
    assert.deepStrictEqual(chosen(rows, new Map([["c", true]]), { mem: 1000 * MB }), { keys: ["c"], mem: 1030 * MB });
    const first = { freed: 10, wslDone: "ok", results: [{ key: "a", name: "A", state: "closed" }, { key: "b", name: "B", state: "open" }] };
    assert.strictEqual(mergeOutcome(null, first), first);
    assert.deepStrictEqual(mergeOutcome(first, { freed: 5, wslDone: null, results: [{ key: "b", name: "B", state: "closed" }] }),
      { freed: 15, wslDone: "ok", failed: false, results: [{ key: "a", name: "A", state: "closed" }, { key: "b", name: "B", state: "closed" }] });
    // Si «forzar» falla a medias, se dice, y lo que ya se sabía de los demás no se pierde
    assert.deepStrictEqual(mergeOutcome(first, { freed: 0, wslDone: null, failed: true, results: [] }), { freed: 10, wslDone: "ok", failed: true, results: first.results });
    console.log("gameprep.js (tarjeta) ok");
  }
}
