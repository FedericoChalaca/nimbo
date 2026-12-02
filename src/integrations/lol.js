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

const DIRS = ["C:\\Riot Games\\League of Legends", "D:\\Riot Games\\League of Legends", "E:\\Riot Games\\League of Legends"];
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

/** GET a 127.0.0.1, verificando el certificado contra la autoridad de Riot. → { code, body } (code 0 = no respondió o el certificado no es de Riot) */
function get(port, p, pass, timeout = 4000) {
  return new Promise((resolve) => {
    const headers = pass ? { Authorization: "Basic " + Buffer.from("riot:" + pass).toString("base64") } : {};
    const r = https.request({ host: "127.0.0.1", port, path: p, ca: riotCa(), timeout, headers }, (s) => {
      let b = "";
      s.setEncoding("utf8");
      s.on("data", (d) => { if (b.length < 3_000_000) b += d; });
      s.on("end", () => { let body = null; try { body = JSON.parse(b); } catch {} resolve({ code: s.statusCode, body }); });
    });
    r.on("timeout", () => r.destroy(new Error("timeout")));
    r.on("error", () => resolve({ code: 0, body: null }));
    r.end();
  });
}

/** Ítems terminados de la Grieta del items.json del cliente → nombres únicos, ordenados. Legendarios (sin mejoras, ≥ 2200 de oro) y botas
 *  (nivel 2 y 3). Los ids ≥ 10000 son copias de otros modos (Arena…): fuera; también lo que no se vende o es de un campeón/aliado (Ornn). */
function finishedItems(items) {
  if (!Array.isArray(items)) return [];
  const names = items
    .filter((i) => i && typeof i.name === "string" && i.name.trim() && Number(i.id) < 10000 && i.inStore !== false && !i.requiredChampion && !i.requiredAlly
      && (((i.to ?? []).length === 0 && Number(i.priceTotal) >= 2200) || ((i.categories ?? []).includes("Boots") && Number(i.priceTotal) >= 900)))
    .map((i) => i.name.replace(/<[^>]*>/g, "").trim());
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "es"));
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
  type: "object", additionalProperties: false, required: ["build", "runes", "tips", "say"],
  properties: {
    build: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 7 },
    runes: { type: "string" },
    tips: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
    say: { type: "string" },
  },
});
const SYSTEM = "Eres un entrenador de League of Legends que habla español de Colombia, directo y breve. Te dan una partida que acaba de empezar: "
  + "el campeón del jugador, su rol, su rival de línea y los dos equipos, más la lista de ítems terminados que existen en su parche. "
  + "Devuelve: build = 5 o 6 ítems en orden de compra, SOLO con nombres exactos de esa lista (incluye unas botas), pensada contra ese rival y ese equipo; "
  + "runes = runas en una línea (principal y secundaria); tips = 3 consejos concretos para la línea y la partida (máx. 18 palabras cada uno); "
  + "say = lo más importante en una o dos frases cortas para decirlo en voz alta (máx. 35 palabras, sin listas ni símbolos). "
  + "Solo información que el jugador ve en pantalla: nada de temporizadores ni de seguir cooldowns enemigos.";

function buildUser(m, items) {
  return [
    `Mi campeón: ${m.champ}${m.pos ? ` (${POS_ES[m.pos]})` : ""}.`,
    m.rival ? `Rival de línea: ${m.rival}.` : "Rival de línea: no se sabe.",
    `Mi equipo: ${m.allies.join(", ") || "?"}.`,
    `Equipo enemigo: ${m.enemies.join(", ") || "?"}.`,
    `Modo: ${m.mode || "?"}.`,
    `Ítems terminados de este parche: ${items.join(" · ")}.`,
  ].join("\n");
}

/** Valida lo que devolvió el modelo: solo ítems que existen, textos acotados. null si no sirve. */
function cleanAdvice(out, items) {
  const str = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const known = new Map(items.map((n) => [n.toLowerCase(), n]));
  const build = (Array.isArray(out?.build) ? out.build : []).map((n) => known.get(str(n, 60).toLowerCase())).filter(Boolean).slice(0, 7);
  const tips = (Array.isArray(out?.tips) ? out.tips : []).map((s) => str(s, 160)).filter(Boolean).slice(0, 4);
  const say = str(out?.say, 280);
  if (build.length < 3 && !tips.length) return null;
  return { build: [...new Set(build)], runes: str(out?.runes, 160), tips, say };
}

/**
 * @param ask      ({ args, input }) => resultado de runClaude (orchestrator.js)
 * @param onState  ({ phase, select?, game?, advice?, error? }) => void — cuando cambia algo que mostrar
 * @param enabled  () => boolean
 * @param dirs     carpetas donde buscar el lockfile
 */
function createLol({ ask, onState = () => {}, enabled = () => true, dirs = DIRS, log = () => {}, model = () => "sonnet" }) {
  let timer = null, busy = false;
  let lastPhase = "", selKey = "", gameKey = "", advising = false;
  const tries = new Map(); // partida → reintentos de la consulta
  let champs = null, items = null; // del cliente: id → nombre de campeón; nombres de ítems terminados
  const lcu = () => {
    // El más reciente: puede haber dos instalaciones (C: y D:) con el mismo lockfile
    const found = dirs.map((d) => { try { const f = path.join(d, "lockfile"); return { t: fs.statSync(f).mtimeMs, v: parseLockfile(fs.readFileSync(f, "utf8")) }; } catch { return null; } })
      .filter((x) => x?.v).sort((a, b) => b.t - a.t)[0];
    return found?.v ?? null;
  };
  async function champName(c, id) {
    if (!champs) { const r = await get(c.port, "/lol-game-data/assets/v1/champion-summary.json", c.pass); if (Array.isArray(r.body)) champs = new Map(r.body.map((x) => [x.id, x.name])); }
    return champs?.get(id) ?? "";
  }
  async function itemList(c) {
    if (!items?.length) { const r = await get(c.port, "/lol-game-data/assets/v1/items.json", c.pass); items = finishedItems(r.body); }
    return items;
  }
  async function champSelect(c) {
    const s = (await get(c.port, "/lol-champ-select/v1/session", c.pass)).body;
    const me = s?.myTeam?.find((p) => p.cellId === s.localPlayerCellId);
    const id = me?.championId || me?.championPickIntent || 0;
    if (!id) return;
    const pos = POS[String(me.assignedPosition ?? "").toUpperCase()] ?? "";
    const key = `${id}|${pos}`;
    if (key === selKey) return;
    selKey = key;
    const champ = await champName(c, id);
    const pages = (await get(c.port, `/lol-perks/v1/recommended-pages/champion/${id}/position/${pos || "none"}/map/11`, c.pass)).body;
    const page = Array.isArray(pages) ? pages[0] : null;
    const runes = page ? [page.keystone?.name, ...(page.perks ?? []).map((p) => p.name)].filter(Boolean).map((n) => String(n).replace(/<[^>]*>/g, "")) : [];
    const uniq = [...new Set(runes)].slice(0, 6);
    log(`selección ${champ} (${POS_ES[pos] ?? "?"}) → ${uniq.length} runas`);
    onState({ phase: "select", select: { champ, pos: POS_ES[pos] ?? "", runes: uniq } });
  }
  async function inGame(c) {
    const r = await get(2999, "/liveclientdata/allgamedata", null, 3000);
    const m = r.code === 200 ? matchup(r.body) : null;
    if (!m) return;
    const sess = c ? (await get(c.port, "/lol-gameflow/v1/session", c.pass)).body : null;
    const key = `${sess?.gameData?.gameId ?? ""}|${m.champ}|${m.rival}`;
    if (key === gameKey || advising) return;
    gameKey = key;
    onState({ phase: "game", game: m });
    const list = c ? await itemList(c) : [];
    if (!list.length) return onState({ phase: "game", game: m, error: "sin-items" });
    advising = true;
    try {
      const args = ["-p", "--output-format", "json", "--json-schema", SCHEMA, "--model", model() || "sonnet", "--system-prompt", SYSTEM,
        "--tools", "", "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--effort", "low", "--max-budget-usd", "0.10"];
      const res = await ask({ args, input: buildUser(m, list) });
      let out = res?.structured_output;
      if (!out && res?.result) { try { out = JSON.parse(res.result); } catch {} }
      const advice = cleanAdvice(out, list);
      // claude.exe responde "is_error" con el texto del problema (p. ej. la sesión de Claude Code venció: hay que volver a entrar)
      const why = String(res?.error ?? (res?.is_error ? res?.result : "") ?? "");
      const error = advice ? "" : /authenticat|401|log ?in|expired/i.test(why) ? "login" : why ? "claude" : "vacio";
      log(`partida ${m.champ} vs ${m.rival || "?"} → ${advice ? "consejo listo" : "sin consejo (" + error + ")"}${res?.total_cost_usd ? ` (${res.total_cost_usd.toFixed(3)} USD)` : ""}`);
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
        if (p !== "ChampSelect") selKey = "";
        if (p === "ChampSelect") onState({ phase: "select", select: null }); // la ventana de LoL aparece apenas entras
        if (!["ChampSelect", "InProgress", "GameStart"].includes(p)) onState({ phase: p ? "client" : "off" });
      }
      if (p === "ChampSelect") await champSelect(c);
      else if (p === "InProgress" || (!c && gameKey === "")) await inGame(c);
    } catch (e) { log("error: " + String(e?.message ?? e).slice(0, 120)); }
    finally { busy = false; }
  }
  return {
    start() { if (!timer) { timer = setInterval(tick, 4000); tick(); } },
    stop() { clearInterval(timer); timer = null; },
    tick,
  };
}

module.exports = { createLol, parseLockfile, finishedItems, matchup, cleanAdvice, buildUser, POS_ES };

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
  assert.ok(buildUser(m, its).includes("Rival de línea: Vayne."));
  // El modelo no puede colar ítems que no existen; textos acotados
  const a = cleanAdvice({ build: ["filo infinito", "Espada del Rey Arruinado (vieja)", "Grebas de berserker", "Filo infinito"], runes: "Ritmo letal", tips: ["Juega por nivel 2", ""], say: "Tradea con la Q." }, its);
  assert.deepStrictEqual(a.build, ["Filo infinito", "Grebas de berserker"]);
  assert.deepStrictEqual(a.tips, ["Juega por nivel 2"]);
  assert.strictEqual(cleanAdvice({ build: [], tips: [] }, its), null);
  console.log("lol.js ok");
}
