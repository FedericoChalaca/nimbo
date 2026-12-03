// League of Legends, estilo "profesor": SOLO las APIs locales oficiales de Riot, de solo lectura. Nunca la memoria del juego (Vanguard
// la bloquea desde oct-2026 y Riot lo prohíbe) ni nada que el jugador no vea en pantalla (nada de temporizadores de hechizos o definitivas
// enemigas, ni avisos de "picos de poder": lo prohíbe la política de Riot de 2025).
//   · Cliente (LCU): https://127.0.0.1:<puerto> con la clave del archivo `lockfile` de la carpeta de LoL. De aquí: en qué fase está
//     (selección de campeón, partida…), tu campeón y rol, y las runas que el propio cliente recomienda.
//   · Partida en curso: https://127.0.0.1:2999/liveclientdata/allgamedata (sin clave). De aquí: tu campeón, tu rival de línea y los dos equipos.
// Una partida = UNA consulta a Claude (al empezar), con los ítems que existen en tu parche (los da el cliente, así no inventa ítems viejos).
// Sin Electron, para poder probarlo: `node src/integrations/lol.js`.
const fs = require("fs");
const https = require("https");
const path = require("path");

const DIRS = ["C:\\Riot Games\\League of Legends", "D:\\Riot Games\\League of Legends", "D:\\juegos\\Riot Games\\League of Legends", "E:\\Riot Games\\League of Legends"];
// La autoridad que firma los certificados de las APIs locales de LoL (pública: https://static.developer.riotgames.com/docs/lol/riotgames.pem).
// Se verifica contra ella: así la clave del cliente solo viaja a un servidor de Riot en este PC.
let RIOT_CA = null;
const riotCa = () => (RIOT_CA ??= fs.readFileSync(path.join(__dirname, "..", "..", "assets", "riotgames.pem"), "utf8"));
const POS = { TOP: "top", JUNGLE: "jungle", MIDDLE: "middle", MID: "middle", BOTTOM: "bottom", ADC: "bottom", UTILITY: "utility", SUPPORT: "utility" };
const POS_ES = { top: "top", jungle: "jungla", middle: "mid", bottom: "ADC", utility: "support" };

/** "LeagueClient:pid:puerto:clave:https" → { port, pass } o null */
function parseLockfile(text) {
  const p = String(text ?? "").trim().split(":");
  const port = Number(p[2]);
  return p.length >= 5 && Number.isInteger(port) && port > 0 && port < 65536 && p[3] ? { port, pass: p[3] } : null;
}

/** GET a 127.0.0.1, verificando el certificado contra la autoridad de Riot. → { code, body } (code 0 = no respondió o el certificado no es de Riot).
 *  raw = true: body es un Buffer (los íconos de los ítems). */
function get(port, p, pass, timeout = 4000, raw = false) {
  return new Promise((resolve) => {
    const headers = pass ? { Authorization: "Basic " + Buffer.from("riot:" + pass).toString("base64") } : {};
    const r = https.request({ host: "127.0.0.1", port, path: p, ca: riotCa(), timeout, headers }, (s) => {
      const chunks = [];
      let n = 0;
      s.on("data", (d) => { if (n < 3_000_000) { chunks.push(d); n += d.length; } });
      s.on("end", () => {
        const buf = Buffer.concat(chunks);
        if (raw) return resolve({ code: s.statusCode, body: buf });
        let body = null; try { body = JSON.parse(buf.toString("utf8")); } catch {}
        resolve({ code: s.statusCode, body });
      });
    });
    r.on("timeout", () => r.destroy(new Error("timeout")));
    r.on("error", () => resolve({ code: 0, body: null }));
    r.end();
  });
}

/** Ítems terminados de la Grieta del items.json del cliente → nombres únicos, ordenados. Legendarios (sin mejoras, ≥ 2200 de oro) y botas
 *  (nivel 2 y 3). Los ids ≥ 10000 son copias de otros modos (Arena…): fuera; también lo que no se vende o es de un campeón/aliado (Ornn). */
function finishedItems(items) {
  return [...itemInfo(items).keys()];
}

/** Lo mismo, con lo que hace cada ítem en ESTE parche (estadísticas y pasivas, en texto corto) y su ícono: nombre → { desc, icon } */
function itemInfo(items) {
  const out = new Map();
  if (!Array.isArray(items)) return out;
  const plain = (s) => String(s ?? "").replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").replace(/( ,)+/g, ",").replace(/^[ ,]+|[ ,]+$/g, "");
  items
    .filter((i) => i && typeof i.name === "string" && i.name.trim() && Number(i.id) < 10000 && i.inStore !== false && !i.requiredChampion && !i.requiredAlly
      && (((i.to ?? []).length === 0 && Number(i.priceTotal) >= 2200) || ((i.categories ?? []).includes("Boots") && Number(i.priceTotal) >= 900)))
    .map((i) => [plain(i.name), { desc: plain(i.description).slice(0, 130), icon: typeof i.iconPath === "string" ? i.iconPath : "", price: Number(i.priceTotal) || 0 }])
    .sort((a, b) => a[0].localeCompare(b[0], "es"))
    .forEach(([n, v]) => { if (!out.has(n)) out.set(n, v); });
  return out;
}

/** De allgamedata: tú, tu rival de línea (misma posición en el otro equipo) y los dos equipos. null si falta algo. */
function matchup(d) {
  const all = Array.isArray(d?.allPlayers) ? d.allPlayers : [];
  const me = d?.activePlayer;
  const myName = me?.riotId ?? me?.riotIdGameName ?? me?.summonerName;
  const mine = all.find((p) => (p.riotId ?? p.riotIdGameName ?? p.summonerName) === myName)
    ?? all.find((p) => p.riotIdGameName && p.riotIdGameName === me?.riotIdGameName);
  if (!mine?.championName) return null;
  const pos = POS[String(mine.position ?? "").toUpperCase()] ?? "";
  const enemies = all.filter((p) => p.team !== mine.team);
  const allies = all.filter((p) => p.team === mine.team && p !== mine);
  const rival = pos ? enemies.find((p) => POS[String(p.position ?? "").toUpperCase()] === pos) : null;
  return {
    champ: mine.championName, pos, rival: rival?.championName ?? "",
    allies: allies.map((p) => p.championName), enemies: enemies.map((p) => p.championName),
    mode: String(d?.gameData?.gameMode ?? ""),
  };
}

const SCHEMA = JSON.stringify({
  type: "object", additionalProperties: false, required: ["build", "buildWhy", "runes", "runesWhy", "swaps", "tips", "say"],
  properties: {
    build: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 7 },
    buildWhy: { type: "string" },
    runes: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 6 },
    runesWhy: { type: "string" },
    swaps: { type: "array", items: { type: "string" }, maxItems: 3 },
    tips: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
    say: { type: "string" },
  },
});
const SYSTEM = "Eres un entrenador de League of Legends de nivel Challenger que habla español de Colombia, directo y breve. "
  + "Te dan una partida (en selección de campeones o recién empezada): el campeón del jugador, su rol, su rival de línea si se sabe y los dos equipos, "
  + "Abajo tienes el parche, los ítems terminados de ESE parche con lo que hace cada uno y las runas por rama. Confía en esa lista y no en lo que recuerdes de parches viejos. "
  + "Antes de elegir, analiza el equipo enemigo: cuánto daño físico y mágico trae, si tiene tanques o mucha vida, curación o escudos, control de masas y quién es la amenaza principal. "
  + "Si no te dan el rival de línea, dedúcelo de los campeones enemigos según su rol habitual. "
  + "Devuelve: build = 6 ítems en orden de compra (primer ítem, botas, núcleo y situacionales), SOLO con nombres exactos de la lista, pensada para ESTA partida y no la build genérica del campeón; "
  + "buildWhy = por qué esa build contra este equipo (máx. 35 palabras, nombra a los enemigos que la justifican); "
  + "runes = 6 runas en orden: la clave y 3 de su rama principal, luego 2 de OTRA rama (filas distintas), con nombres exactos de la lista; runesWhy = por qué esas runas contra este equipo (máx. 30 palabras); "
  + "swaps = hasta 3 cambios situacionales del tipo «Si X se pone fuerte, cambia A por B» (A y B de la lista); "
  + "tips = 3 consejos concretos para la línea y las peleas (máx. 18 palabras cada uno); "
  + "say = lo más importante en una o dos frases cortas para decirlo en voz alta (máx. 35 palabras, sin listas ni símbolos). "
  + "Solo información que el jugador ve en pantalla: nada de temporizadores ni de seguir cooldowns enemigos.";

// Recomendación de campeón en la selección: 3 de los que el jugador puede elegir, según los picks de los dos equipos
const PICK_SCHEMA = JSON.stringify({
  type: "object", additionalProperties: false, required: ["picks"],
  properties: { picks: { type: "array", minItems: 1, maxItems: 3, items: { type: "object", additionalProperties: false, required: ["champ", "why"], properties: { champ: { type: "string" }, why: { type: "string" } } } } },
});
const PICK_SYSTEM = "Eres un entrenador de League of Legends que habla español de Colombia, directo y breve. El jugador está en selección de campeones. "
  + "Te dan su rol, los campeones de su equipo, los del enemigo que ya se ven, los baneados y la lista de campeones que puede elegir. "
  + "Recomienda 3 campeones de ESA lista (nombres exactos) para su rol, que contrarresten al equipo enemigo y combinen con el suyo, del mejor al peor. "
  + "why = por qué, en máx. 25 palabras, nombrando contra quién o con quién combina.";

/** La partida: campeón, rol, rival y equipos (lo que cambia en cada consulta). */
function buildUser(m) {
  return [
    m.select ? "Fase: selección de campeones (la partida no ha empezado)." : "Fase: la partida acaba de empezar.",
    `Mi campeón: ${m.champ}${m.pos ? ` (${POS_ES[m.pos]})` : ""}.`,
    m.rival ? `Rival de línea: ${m.rival}.` : "Rival de línea: no se sabe.",
    `Mi equipo: ${m.allies.join(", ") || "?"}.`,
    `Equipo enemigo: ${m.enemies.join(", ") || "?"}.`,
    m.mode ? `Modo: ${m.mode}.` : "",
  ].filter(Boolean).join("\n");
}

/** Lo fijo del parche (ítems con lo que hacen y runas por rama). Va al final de las instrucciones: igual en cada consulta,
 *  así Claude lo guarda en caché y las siguientes consultas salen más rápido y más baratas. */
function catalog(info, runeTree, patch) {
  const items = [...info].map(([n, v]) => `- ${n}${v.desc ? `: ${v.desc}` : ""}`).join("\n");
  return [`Parche: ${patch || "?"}.`, "Ítems terminados:", items, runeTree ? "Runas por rama (la primera fila de cada rama son las claves):\n" + runeTree : ""].filter(Boolean).join("\n");
}

/** /lol-perks/v1/styles + perks → "Precisión: clave: A, B | fila: C, D…" por rama, y la lista de nombres válidos */
function runeTreeOf(styles, perks) {
  const name = new Map((Array.isArray(perks) ? perks : []).map((x) => [x.id, String(x.name ?? "").replace(/<[^>]*>/g, "").trim()]));
  const lines = [], names = new Set();
  for (const st of Array.isArray(styles) ? styles : []) {
    if (!(st.id >= 8000 && st.id < 9000)) continue;
    const rows = (st.slots ?? []).filter((sl) => sl.type !== "kStatMod").map((sl) => (sl.perks ?? []).map((id) => name.get(id)).filter(Boolean));
    rows.flat().forEach((n) => names.add(n));
    if (rows.length) lines.push(`${st.name}: ` + rows.map((r, i) => (i === 0 ? "clave: " : "fila: ") + r.join(", ")).join(" | "));
  }
  return { text: lines.join("\n"), names: [...names] };
}

function buildPickUser(sel, pickable) {
  return [
    `Mi rol: ${POS_ES[sel.pos] ?? "no asignado"}.`,
    `Mi equipo: ${sel.allies.join(", ") || "nadie ha elegido"}.`,
    `Equipo enemigo: ${sel.enemies.join(", ") || "nadie ha elegido"}.`,
    `Baneados: ${sel.bans.join(", ") || "ninguno"}.`,
    `Campeones que puedo elegir: ${pickable.join(" · ")}.`,
  ].join("\n");
}

/** Solo campeones que de verdad puede elegir; textos acotados. null si no sirve. */
function cleanPicks(out, pickable) {
  const known = new Map(pickable.map((n) => [n.toLowerCase(), n]));
  const picks = (Array.isArray(out?.picks) ? out.picks : [])
    .map((p) => ({ champ: known.get(String(p?.champ ?? "").trim().toLowerCase()), why: String(p?.why ?? "").replace(/\s+/g, " ").trim().slice(0, 200) }))
    .filter((p) => p.champ);
  const uniq = picks.filter((p, i) => picks.findIndex((q) => q.champ === p.champ) === i).slice(0, 3);
  return uniq.length ? uniq : null;
}

/** Valida lo que devolvió el modelo: solo ítems que existen, textos acotados. null si no sirve. */
function cleanAdvice(out, items, runeNames = []) {
  const str = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const known = new Map(items.map((n) => [n.toLowerCase(), n]));
  const build = (Array.isArray(out?.build) ? out.build : []).map((n) => known.get(str(n, 60).toLowerCase())).filter(Boolean).slice(0, 7);
  const tips = (Array.isArray(out?.tips) ? out.tips : []).map((s) => str(s, 160)).filter(Boolean).slice(0, 4);
  const say = str(out?.say, 280);
  if (build.length < 3 && !tips.length) return null;
  const swaps = (Array.isArray(out?.swaps) ? out.swaps : []).map((s) => str(s, 160)).filter(Boolean).slice(0, 3);
  // Runas: solo nombres que existen (si se conoce la lista)
  const okRune = new Map(runeNames.map((n) => [n.toLowerCase(), n]));
  const runeList = Array.isArray(out?.runes) ? out.runes.map((r) => str(r, 40)).map((r) => (okRune.size ? okRune.get(r.toLowerCase()) : r)).filter(Boolean) : [];
  const runes = runeList.length ? [...new Set(runeList)].join(" · ") : typeof out?.runes === "string" ? str(out.runes, 160) : "";
  return { build: [...new Set(build)], buildWhy: str(out?.buildWhy, 280), runes, runesWhy: str(out?.runesWhy, 240), swaps, tips, say };
}

/**
 * @param ask      ({ args, input, schema, system }) => resultado de runClaude (orchestrator.js) o { structured_output } de la API
 * @param onState  ({ phase, select?, game?, advice?, error? }) => void — cuando cambia algo que mostrar
 * @param enabled  () => boolean
 * @param dirs     carpetas donde buscar el lockfile
 */
function createLol({ ask, onState = () => {}, enabled = () => true, dirs = DIRS, log = () => {}, model = () => "sonnet" }) {
  let timer = null, busy = false;
  let lastPhase = "", gameKey = "", advising = false;
  const tries = new Map(); // partida → reintentos de la consulta
  let champs = null, items = null, info = null, perks = null, patch = ""; // del cliente: campeones, ítems terminados (y qué hace cada uno), runas, parche
  const icons = new Map(); // ícono de cada ítem (data: URL), para la ventana de LoL
  let lastAdvice = null; // la build de la selección: { champ, enemies, advice } (se reusa al empezar la partida si nada cambió)
  const riotRunes = new Map(); // campeón|rol → runas que recomienda el cliente
  let sel = null, selKey = "", lastC = null; // la selección de campeones en curso
  const lcu = () => {
    // El más reciente: puede haber dos instalaciones (C: y D:) con el mismo lockfile
    const found = dirs.map((d) => { try { const f = path.join(d, "lockfile"); return { t: fs.statSync(f).mtimeMs, v: parseLockfile(fs.readFileSync(f, "utf8")) }; } catch { return null; } })
      .filter((x) => x?.v).sort((a, b) => b.t - a.t)[0];
    return found?.v ?? null;
  };
  async function champMap(c) {
    if (!champs) { const r = await get(c.port, "/lol-game-data/assets/v1/champion-summary.json", c.pass); if (Array.isArray(r.body)) champs = new Map(r.body.filter((x) => x.id > 0).map((x) => [x.id, x.name])); }
    return champs ?? new Map();
  }
  async function itemList(c) {
    if (!items?.length) {
      const r = await get(c.port, "/lol-game-data/assets/v1/items.json", c.pass);
      info = itemInfo(r.body); items = [...info.keys()];
      const v = (await get(c.port, "/lol-patch/v1/game-version", c.pass)).body;
      patch = typeof v === "string" ? v.split(".").slice(0, 2).join(".") : "";
    }
    return items;
  }
  /** Le pone a la build los íconos de sus ítems (del propio cliente, con su clave: la ventana no los puede pedir sola). */
  async function withIcons(advice, c) {
    if (!advice || !c) return advice;
    const out = {};
    for (const n of advice.build) {
      const p = info?.get(n)?.icon;
      if (!p) continue;
      if (!icons.has(p)) {
        const r = await get(c.port, p, c.pass, 4000, true);
        icons.set(p, r.code === 200 && r.body?.length ? "data:image/png;base64," + r.body.toString("base64") : "");
      }
      if (icons.get(p)) out[n] = icons.get(p);
    }
    return { ...advice, icons: out };
  }
  const sameTeam = (a, b) => a.length > 0 && [...a].sort().join("|") === [...b].sort().join("|");
  /** Runas por rama del cliente → { text, names } */
  async function runeTree(c) {
    if (!perks?.names?.length) {
      const [st, pk] = await Promise.all([get(c.port, "/lol-perks/v1/styles", c.pass), get(c.port, "/lol-perks/v1/perks", c.pass)]);
      perks = runeTreeOf(st.body, pk.body);
    }
    return perks;
  }
  /** Las instrucciones + lo fijo del parche (va en caché) */
  async function systemFor(c) {
    await itemList(c);
    return SYSTEM + "\n\n" + catalog(info, (await runeTree(c)).text, patch);
  }
  /** Pregunta a Claude con un esquema JSON. → { out, kind (login | claude | vacio), cost } */
  async function askJson(schema, system, input) {
    const args = ["-p", "--output-format", "json", "--json-schema", schema, "--model", model() || "sonnet", "--system-prompt", system,
      "--tools", "", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--effort", "low", "--max-budget-usd", "0.15"];
    const res = await ask({ args, input, schema, system });
    let out = res?.structured_output;
    if (!out && res?.result) { try { out = JSON.parse(res.result); } catch {} }
    // claude.exe responde "is_error" con el texto del problema (p. ej. la sesión de Claude Code venció: hay que volver a entrar)
    const why = String(res?.error ?? (res?.is_error ? res?.result : "") ?? "");
    return { out, kind: /authenticat|401|log ?in|expired/i.test(why) ? "login" : why ? "claude" : "vacio", cost: res?.total_cost_usd ? ` (${res.total_cost_usd.toFixed(3)} USD)` : "" };
  }
  const emitSel = () => { if (sel) onState({ phase: "select", select: { ...sel } }); };

  async function champSelect(c) {
    lastC = c;
    const s = (await get(c.port, "/lol-champ-select/v1/session", c.pass)).body;
    const me = s?.myTeam?.find((p) => p.cellId === s.localPlayerCellId);
    if (!me) return;
    const names = await champMap(c);
    const name = (id) => names.get(id) ?? "";
    const id = me.championId || me.championPickIntent || 0;
    const pos = POS[String(me.assignedPosition ?? "").toUpperCase()] ?? "";
    const actions = (s.actions ?? []).flat();
    const locked = actions.some((a) => a.actorCellId === me.cellId && a.type === "pick" && a.completed && a.championId);
    const allies = (s.myTeam ?? []).filter((p) => p !== me).map((p) => {
      const n = name(p.championId || p.championPickIntent);
      const ps = POS_ES[POS[String(p.assignedPosition ?? "").toUpperCase()]];
      return n ? n + (ps ? ` (${ps})` : "") : "";
    }).filter(Boolean);
    const enemies = (s.theirTeam ?? []).map((p) => name(p.championId)).filter(Boolean);
    const bans = [...new Set(actions.filter((a) => a.type === "ban" && a.completed && a.championId).map((a) => name(a.championId)).filter(Boolean))];
    const champ = name(id);
    const final = s.timer?.phase === "FINALIZATION"; // todos eligieron: faltan ~30 s para la pantalla de carga
    const key = JSON.stringify([champ, pos, allies, enemies, bans, locked, final]);
    if (key === selKey) return;
    selKey = key;
    // Otro campeón: la build anterior ya no sirve
    if (sel && sel.champ !== champ) { sel.advice = null; sel.buildFor = ""; sel.builtVs = null; }
    let runes = [];
    if (id) {
      const rk = `${id}|${pos}`;
      if (!riotRunes.has(rk)) {
        const pages = (await get(c.port, `/lol-perks/v1/recommended-pages/champion/${id}/position/${pos || "none"}/map/11`, c.pass)).body;
        const page = Array.isArray(pages) ? pages[0] : null;
        const list = page ? [page.keystone?.name, ...(page.perks ?? []).map((p) => p.name)].filter(Boolean).map((n) => String(n).replace(/<[^>]*>/g, "")) : [];
        riotRunes.set(rk, [...new Set(list)].slice(0, 6));
        log(`selección ${champ} (${POS_ES[pos] ?? "?"}) → ${riotRunes.get(rk).length} runas`);
      }
      runes = riotRunes.get(rk);
    }
    sel = { picks: null, suggesting: false, advice: null, building: false, buildFor: "", error: "", ...sel, champ, pos: POS_ES[pos] ?? "", rawPos: pos, runes, allies, enemies, bans, locked };
    emitSel();
    // Al fijar tu campeón: la build y las runas para este equipo. Y otra vez al final si el enemigo eligió más campeones desde entonces,
    // así llega la build contra el equipo completo antes de la pantalla de carga.
    const stale = final && sel.builtVs && !sameTeam(sel.builtVs, enemies) && enemies.length > sel.builtVs.length;
    if (locked && champ && (sel.buildFor !== champ || stale) && !sel.building) buildNow().catch((e) => log("error: " + String(e?.message ?? e).slice(0, 120)));
  }

  /** Build, runas y su porqué para el campeón de la selección (al fijarlo, o con el botón). */
  async function buildNow() {
    const c = lastC;
    if (!sel?.champ || sel.building || !c) return;
    const champ = sel.champ;
    sel.building = true; sel.buildFor = champ; sel.error = ""; emitSel();
    try {
      const list = await itemList(c);
      const vs = [...sel.enemies];
      const m = { select: true, champ, pos: sel.rawPos, rival: "", allies: sel.allies, enemies: vs, mode: "" };
      const t0 = Date.now();
      const { out, kind, cost } = await askJson(SCHEMA, await systemFor(c), buildUser(m));
      const advice = await withIcons(cleanAdvice(out, list, perks?.names), c);
      log(`selección: build para ${champ} vs ${vs.length} enemigos → ${advice ? "lista" : "sin build (" + kind + ")"} en ${Math.round((Date.now() - t0) / 1000)} s${cost}`);
      if (advice) lastAdvice = { champ, enemies: vs, advice };
      if (sel?.champ === champ) { sel.advice = advice ?? sel.advice; sel.builtVs = advice ? vs : sel.builtVs; sel.error = advice ? "" : kind; if (!advice && !sel.advice) sel.buildFor = ""; }
    } finally { if (sel) { sel.building = false; emitSel(); } }
  }

  /** Qué campeón sacar según los picks de los dos equipos (con el botón). */
  async function suggest() {
    const c = lastC;
    if (!sel || sel.suggesting || !c) return;
    sel.suggesting = true; sel.error = ""; emitSel();
    try {
      const names = await champMap(c);
      const ids = (await get(c.port, "/lol-champ-select/v1/pickable-champion-ids", c.pass)).body;
      const taken = new Set([...sel.enemies, ...sel.bans, ...sel.allies.map((a) => a.replace(/ \(.*\)$/, ""))]);
      const pickable = (Array.isArray(ids) && ids.length ? ids.map((i) => names.get(i)) : [...names.values()])
        .filter((n) => n && !taken.has(n)).sort((a, b) => a.localeCompare(b, "es"));
      const { out, kind, cost } = await askJson(PICK_SCHEMA, PICK_SYSTEM, buildPickUser({ ...sel, pos: sel.rawPos }, pickable));
      const picks = cleanPicks(out, pickable);
      log(`selección: recomendar campeón → ${picks ? picks.map((p) => p.champ).join(", ") : "nada (" + kind + ")"}${cost}`);
      if (sel) { sel.picks = picks; sel.error = picks ? "" : kind; }
    } finally { if (sel) { sel.suggesting = false; emitSel(); } }
  }

  async function inGame(c) {
    const r = await get(2999, "/liveclientdata/allgamedata", null, 3000);
    const m = r.code === 200 ? matchup(r.body) : null;
    if (!m) return;
    const sess = c ? (await get(c.port, "/lol-gameflow/v1/session", c.pass)).body : null;
    const key = `${sess?.gameData?.gameId ?? ""}|${m.champ}|${m.rival}`;
    if (key === gameKey || advising) return;
    gameKey = key;
    // La build de la selección ya era contra este mismo equipo: se muestra al instante, sin otra consulta
    if (lastAdvice && lastAdvice.champ === m.champ && sameTeam(lastAdvice.enemies, m.enemies)) {
      log(`partida ${m.champ} vs ${m.rival || "?"} → build de la selección`);
      return onState({ phase: "game", game: m, advice: lastAdvice.advice });
    }
    onState({ phase: "game", game: m });
    const list = c ? await itemList(c) : [];
    if (!list.length) return onState({ phase: "game", game: m, error: "sin-items" });
    advising = true;
    try {
      const { out, kind, cost } = await askJson(SCHEMA, await systemFor(c), buildUser(m));
      const advice = await withIcons(cleanAdvice(out, list, perks?.names), c);
      const error = advice ? "" : kind;
      log(`partida ${m.champ} vs ${m.rival || "?"} → ${advice ? "consejo listo" : "sin consejo (" + error + ")"}${cost}`);
      onState(advice ? { phase: "game", game: m, advice } : { phase: "game", game: m, error });
      // Si falló, se reintenta en 1 min (p. ej. ya volviste a iniciar sesión), hasta 3 veces por partida
      if (!advice && (tries.get(key) ?? 0) < 2) { tries.set(key, (tries.get(key) ?? 0) + 1); setTimeout(() => { if (gameKey === key) gameKey = ""; }, 60_000); }
    } finally { advising = false; }
  }
  async function tick() {
    if (busy || !enabled()) return;
    busy = true;
    try {
      const c = lcu();
      const phase = c ? (await get(c.port, "/lol-gameflow/v1/gameflow-phase", c.pass)).body : null;
      const p = typeof phase === "string" ? phase : "";
      if (p !== lastPhase) {
        lastPhase = p;
        if (p !== "ChampSelect") { sel = null; selKey = ""; }
        if (p === "ChampSelect") { lastAdvice = null; onState({ phase: "select", select: null }); } // la ventana de LoL aparece apenas entras
        if (!["ChampSelect", "InProgress", "GameStart"].includes(p)) onState({ phase: p ? "client" : "off" });
      }
      if (p === "ChampSelect") await champSelect(c);
      else if (p === "InProgress" || (!c && gameKey === "")) await inGame(c);
    } catch (e) { log("error: " + String(e?.message ?? e).slice(0, 120)); }
    finally { busy = false; }
  }
  const safe = (fn) => () => fn().catch((e) => log("error: " + String(e?.message ?? e).slice(0, 120)));
  return {
    start() { if (!timer) { timer = setInterval(tick, 4000); tick(); } },
    stop() { clearInterval(timer); timer = null; },
    tick,
    suggest: safe(suggest), // botón «¿Qué campeón saco?»
    build: safe(buildNow), // botón «Build y runas» (también sale sola al fijar el campeón)
  };
}

module.exports = { createLol, parseLockfile, finishedItems, itemInfo, matchup, cleanAdvice, cleanPicks, buildUser, catalog, runeTreeOf, POS_ES };

// Autoprueba (sin red): `node src/integrations/lol.js`
if (require.main === module) {
  const assert = require("assert");
  assert.deepStrictEqual(parseLockfile("LeagueClient:1234:63570:abcXYZ:https"), { port: 63570, pass: "abcXYZ" });
  assert.strictEqual(parseLockfile("basura"), null);
  assert.strictEqual(parseLockfile("a:b:99999:x:https"), null);
  const its = finishedItems([
    { id: 3031, name: "Filo infinito", priceTotal: 3450, to: [], categories: [] },
    { id: 1036, name: "Espada larga", priceTotal: 350, to: [3031], categories: [] },
    { id: 3006, name: "Grebas de berserker", priceTotal: 1100, to: [3172], categories: ["Boots"] }, // nivel 2 (se mejora): sí
    { id: 1001, name: "Botas", priceTotal: 300, to: [3006], categories: ["Boots"] },
    { id: 3031, name: "Filo infinito", priceTotal: 3450, to: [], categories: [] },
    { id: 3999, name: "Ítem viejo", priceTotal: 3000, to: [], inStore: false },
    { id: 223031, name: "Filo infinito (Arena)", priceTotal: 3450, to: [], categories: [] },
    { id: 7001, name: "Obra maestra de Ornn", priceTotal: 3000, to: [], requiredAlly: "Ornn" },
  ]);
  assert.deepStrictEqual(its, ["Filo infinito", "Grebas de berserker"]);
  const d = {
    activePlayer: { riotId: "Fede#LAN" },
    gameData: { gameMode: "CLASSIC" },
    allPlayers: [
      { riotId: "Fede#LAN", championName: "Kai'Sa", position: "BOTTOM", team: "CHAOS" },
      { riotId: "a", championName: "Rell", position: "UTILITY", team: "CHAOS" },
      { riotId: "b", championName: "Vayne", position: "BOTTOM", team: "ORDER" },
      { riotId: "c", championName: "Mel", position: "UTILITY", team: "ORDER" },
    ],
  };
  const m = matchup(d);
  assert.deepStrictEqual([m.champ, m.pos, m.rival, m.allies, m.enemies], ["Kai'Sa", "bottom", "Vayne", ["Rell"], ["Vayne", "Mel"]]);
  assert.strictEqual(matchup({ allPlayers: [] }), null);
  assert.ok(buildUser(m).includes("Rival de línea: Vayne."));
  // El modelo no puede colar ítems que no existen; textos acotados
  const a = cleanAdvice({ build: ["filo infinito", "Espada del Rey Arruinado (vieja)", "Grebas de berserker", "Filo infinito"], runes: "Ritmo letal", tips: ["Juega por nivel 2", ""], say: "Tradea con la Q." }, its);
  assert.deepStrictEqual(a.build, ["Filo infinito", "Grebas de berserker"]);
  assert.deepStrictEqual(a.tips, ["Juega por nivel 2"]);
  assert.strictEqual(cleanAdvice({ build: [], tips: [] }, its), null);
  // Solo campeones que se pueden elegir, sin repetir
  assert.deepStrictEqual(cleanPicks({ picks: [{ champ: "jinx", why: "Escala" }, { champ: "Campeón inventado", why: "x" }, { champ: "Jinx", why: "otra vez" }] }, ["Jinx", "Ezreal"]), [{ champ: "Jinx", why: "Escala" }]);
  assert.strictEqual(cleanPicks({ picks: [] }, ["Jinx"]), null);
  const tree = runeTreeOf([{ id: 8000, name: "Precisión", slots: [{ type: "kKeyStone", perks: [8008] }, { type: "kMixedRegularSplashable", perks: [9111] }, { type: "kStatMod", perks: [5008] }] }],
    [{ id: 8008, name: "Cadencia Letal" }, { id: 9111, name: "Triunfo" }, { id: 5008, name: "Fuerza adaptable" }]);
  assert.deepStrictEqual(tree, { text: "Precisión: clave: Cadencia Letal | fila: Triunfo", names: ["Cadencia Letal", "Triunfo"] });
  assert.strictEqual(cleanAdvice({ build: ["Filo infinito", "Grebas de berserker", "Filo infinito"], runes: ["cadencia letal", "Runa inventada", "Triunfo"], tips: ["x"] }, its, tree.names).runes, "Cadencia Letal · Triunfo");
  assert.ok(catalog(itemInfo([{ id: 3031, name: "Filo infinito", priceTotal: 3450, to: [], description: "<stats>75 de Daño</stats>" }]), tree.text, "16.23").includes("- Filo infinito: 75 de Daño"));
  console.log("lol.js ok");
}
