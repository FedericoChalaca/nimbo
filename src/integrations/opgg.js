// Estadísticas de OP.GG (su servidor MCP oficial, https://mcp-api.op.gg/mcp, sin clave): qué build, runas y orden de habilidades ganan
// más con tu campeón, contra quién le va bien o mal, cómo le va según lo que dure la partida, la meta de tu rol y tus campeones más
// jugados. Es la BASE de las recomendaciones de LoL: datos de miles de partidas del parche actual en vez de la memoria de un modelo.
// Solo lectura. Lo único tuyo que sale es tu Riot ID (público, el que se ve en cualquier partida) para leer tu perfil.
// Sin Electron: `node src/integrations/opgg.js` (con "ver" hace consultas reales de un campeón).
const https = require("https");

const HOST = "mcp-api.op.gg";
const POS = { top: "top", jungle: "jungle", middle: "mid", mid: "mid", bottom: "adc", adc: "adc", utility: "support", support: "support" };
const TTL = 6 * 3600_000;

/** Una llamada a una herramienta del servidor → el texto de la respuesta, o null (sin red, error, tiempo). IPv4: su DNS falla por IPv6. */
async function rpc(name, args, timeout = 9000) {
  // Su DNS falla de vez en cuando: un segundo intento
  return (await rpcOnce(name, args, timeout)) ?? rpcOnce(name, args, timeout);
}
function rpcOnce(name, args, timeout) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { client_app: "Nimbo", ...args } } });
    const req = https.request({ host: HOST, path: "/mcp", method: "POST", family: 4, timeout, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "content-length": Buffer.byteLength(body) } }, (res) => {
      let buf = "";
      res.setEncoding("utf8");
      res.on("data", (d) => { buf += d; if (buf.length > 2_000_000) req.destroy(); });
      res.on("end", () => {
        try {
          const line = buf.split("\n").filter((l) => l.startsWith("data:")).pop(); // por si un día responde como flujo de eventos
          const j = JSON.parse(line ? line.slice(5) : buf);
          resolve(j.error ? null : j.result?.content?.[0]?.text ?? null);
        } catch { resolve(null); }
      });
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
    req.end(body);
  });
}

/**
 * El formato compacto de OP.GG: líneas «class Nombre: campo1,campo2», una línea en blanco y una sola expresión
 * Nombre(valor, [..], Otro(..)). → objetos normales, o null si no se entiende.
 */
function parseCompact(text) {
  const classes = new Map();
  const src = String(text ?? "");
  const at = src.indexOf("\n\n");
  if (at < 0) return null;
  for (const line of src.slice(0, at).split("\n")) {
    const m = /^class (\w+): (.*)$/.exec(line.trim());
    if (m) classes.set(m[1], m[2].split(",").map((f) => f.trim()));
  }
  const s = src.slice(at).trim();
  let i = 0;
  const ws = () => { while (/\s/.test(s[i] ?? "")) i++; };
  function value() {
    ws();
    const c = s[i];
    if (c === '"') { const end = closeQuote(i); const v = JSON.parse(s.slice(i, end + 1)); i = end + 1; return v; }
    if (c === "[") { i++; const arr = list("]"); return arr; }
    const m = /^[\w.+-]+/.exec(s.slice(i));
    if (!m) throw new Error("valor");
    i += m[0].length;
    if (s[i] === "(") {
      i++;
      const args = list(")");
      const fields = classes.get(m[0]) ?? [];
      return Object.fromEntries(args.map((v, k) => [fields[k] ?? `_${k}`, v]));
    }
    if (m[0] === "null") return null;
    if (m[0] === "true") return true;
    if (m[0] === "false") return false;
    const n = Number(m[0]);
    if (!Number.isFinite(n)) throw new Error("número");
    return n;
  }
  function closeQuote(from) { for (let k = from + 1; k < s.length; k++) { if (s[k] === "\\") k++; else if (s[k] === '"') return k; } throw new Error("comillas"); }
  function list(close) {
    const out = [];
    ws();
    if (s[i] === close) { i++; return out; }
    for (;;) {
      out.push(value());
      ws();
      if (s[i] === ",") { i++; continue; }
      if (s[i] === close) { i++; return out; }
      throw new Error("lista");
    }
  }
  try { const v = value(); ws(); return i >= s.length ? v : null; } catch { return null; }
}

const rate = (win, play) => (play > 0 ? Math.round((win / play) * 100) : 0);
const arr = (v) => (Array.isArray(v) ? v : []);
const set = (x) => (x && arr(x.ids).length ? { ids: x.ids.map(Number), names: arr(x.ids_names).map(String), play: x.play || 0, win: x.win || 0 } : null);
const withWr = (x) => ({ ...x, wr: rate(x.win, x.play) });

/** lol_get_champion_analysis (formato compacto): lo MÁS usado con el campeón, sobre todas sus partidas del parche.
 *  → { wr, play, core, boots, items: [{ id, name, play, win }], runes: { primary, secondary, play, wr } | null, skills } */
function analysisView(text) {
  const d = parseCompact(text)?.data;
  if (!d) return null;
  const st = d.summary?.average_stats ?? {}, r = d.runes;
  return {
    wr: Math.round((st.win_rate ?? 0) * 100), play: st.play || 0, core: set(d.core_items), boots: set(d.boots),
    items: arr(d.last_items).map(set).filter((x) => x?.ids.length === 1).map((x) => ({ id: x.ids[0], name: x.names[0] ?? "", play: x.play, win: x.win })),
    runes: r && arr(r.primary_rune_names).length ? { primary: r.primary_rune_names.map(String), secondary: arr(r.secondary_rune_names).map(String), play: r.play || 0, wr: rate(r.win, r.play) } : null,
    skills: arr(d.skill_masteries?.ids).join(" > "),
  };
}

/** lol_get_lane_matchup_guide (JSON) de un campeón contra otro en un rol. Contra sí mismo solo trae lo que no depende del rival
 *  (cuánto juega ese rol, cómo le va según la duración y contra quién); contra un rival de verdad, además, lo que se compra en ese cruce.
 *  → { me, role (0–1), lengths, counters, cores, boots, items, lane, kill } */
function guideView(json, pos) {
  const d = json?.data;
  if (!d) return null;
  const me = String(json.my_champion ?? "");
  const who = (v) => (!v || /^even$/i.test(v) ? "parejo" : v === me ? "tú" : "rival");
  return {
    me,
    role: arr(d.summary?.positions).find((x) => String(x.name).toLowerCase() === pos)?.stats?.role_rate ?? 0,
    lengths: arr(d.game_lengths).filter((x) => Number.isFinite(x.rate)).map((x) => ({ from: Number(x.game_length) || 0, wr: Math.round(x.rate * 100) })),
    counters: arr(d.counters).filter((x) => x.play >= 20).map((x) => ({ id: Number(x.champion_id), name: String(x.champion_name ?? ""), play: x.play, wr: rate(x.win, x.play) })),
    cores: arr(d.core_items).map(set).filter(Boolean), boots: arr(d.boots).map(set).filter(Boolean),
    items: arr(d.last_items).map(set).filter((x) => x?.ids.length === 1).map((x) => ({ id: x.ids[0], name: x.names[0] ?? "", play: x.play, win: x.win })),
    lane: who(d.lane_advantage_champion), kill: who(d.lane_solo_kill_advantage_champion),
  };
}

/**
 * Todo lo de un campeón en un rol: lo más usado (analysis), lo que no depende del rival (lane) y, sumando sus cruces más comunes
 * (guides), TODOS los ítems que se le compran con su % de victorias: de ahí salen las opciones según cómo vaya la partida.
 * → { wr, play, core, cores, boots, items: [{ id, name, play, wr }], runes, skills, lengths, counters } o null
 */
function champJoin(a, lane, guides = []) {
  const sum = (lists, key) => {
    const m = new Map();
    for (const x of lists.flat()) { const k = key(x); const o = m.get(k); if (o) { o.play += x.play; o.win += x.win; } else m.set(k, { ...x }); }
    return [...m.values()].sort((x, y) => y.play - x.play);
  };
  // ponytail: «partidas» = el ítem más comprado de cada cruce (OP.GG no da el total); sirve para cortar el ruido, no para estadística fina
  const games = guides.reduce((t, g) => t + Math.max(0, ...g.items.map((x) => x.play)), 0);
  const pool = sum([guides.map((g) => g.items), a?.items ?? []].flat(), (x) => x.id).filter((x) => x.play >= Math.max(3, games * 0.015)).slice(0, 26).map(withWr);
  const cores = sum(guides.map((g) => g.cores), (x) => x.ids.join("-")).filter((x) => x.play >= 5).slice(0, 4).map(withWr);
  const boots = sum(guides.map((g) => g.boots), (x) => x.ids.join("-")).filter((x) => x.play >= 5).slice(0, 2).map(withWr);
  const core = a?.core ? withWr(a.core) : cores[0] ?? null;
  if (!core && !pool.length) return null;
  return { wr: a?.wr ?? 0, play: a?.play ?? 0, core, cores, boots: a?.boots ? [withWr(a.boots), ...boots.filter((b) => b.ids[0] !== a.boots.ids[0])].slice(0, 2) : boots,
    items: pool, runes: a?.runes ?? null, skills: a?.skills ?? "", lengths: lane?.lengths ?? [], counters: lane?.counters ?? [] };
}

/** Contra un rival concreto. → { wr, play, lane, kill, items: [{ id, name, play, wr }] (lo que más se compra en ese cruce) } o null */
function rivalView(g, rivalId) {
  if (!g) return null;
  const c = g.counters.find((x) => x.id === Number(rivalId));
  return { wr: c?.wr ?? 0, play: c?.play ?? 0, lane: g.lane, kill: g.kill, items: g.items.filter((x) => x.play >= 3).slice(0, 10).map(withWr) };
}

/** Tu perfil (formato compacto). → { tier, champs: [{ id, name, play, wr, kda }] } con tus campeones más jugados de la temporada */
function profileView(text) {
  const s = parseCompact(text)?.data?.summoner;
  if (!s) return null;
  const solo = arr(s.league_stats).find((l) => l?.game_type === "SOLORANKED")?.tier_info;
  const champs = arr(s.most_champions?.champion_stats).filter((c) => c?.play >= 3 && c.champion_name).map((c) => ({
    id: Number(c.id) || 0, name: String(c.champion_name), play: c.play, wr: rate(c.win, c.play), kda: c.death > 0 ? Math.round(((c.kill + c.assist) / c.death) * 10) / 10 : 0,
  })).slice(0, 12);
  return { tier: solo?.tier ? `${solo.tier} ${solo.division ?? ""}`.trim() : "", champs };
}

/** La meta de un rol. → [{ name, wr, pick, tier }] (tier 1 = OP … 5 = flojo), del mejor al peor */
function metaView(text, pos) {
  const list = arr(parseCompact(text)?.data?.positions?.[pos]);
  const top = Math.max(0, ...list.map((c) => c?.play || 0));
  return list.filter((c) => c?.champion && c.play >= 50 && c.play >= top * 0.05).map((c) => ({ name: String(c.champion), wr: Math.round(c.win_rate * 100), pick: Math.round(c.pick_rate * 100), tier: c.tier }))
    .sort((a, b) => a.tier - b.tier || b.wr - a.wr);
}

/** Cómo le va al campeón según lo que dure la partida, en una línea. [{ from, wr }] → "0–25 min 46 % · 25–30 min 50 % · … · 40+ min 46 %" */
function scalingText(lengths) {
  const l = arr(lengths);
  return l.map((x, i) => `${l[i + 1] ? `${x.from}–${l[i + 1].from}` : `${x.from}+`} min ${x.wr} %`).join(" · ");
}

/**
 * @param enabled () => ¿se puede consultar?
 * @param lang    () => "es_MX" | "en_US"… (el idioma del cliente de LoL: así los nombres coinciden con los suyos)
 * @param call    para pruebas
 */
function createOpgg({ enabled = () => true, lang = () => "es_MX", log = () => {}, call = rpc } = {}) {
  const cache = new Map(); // clave → { at, value }
  // what = lo que va al registro (nunca el Riot ID)
  async function cached(key, what, load) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return hit.value;
    if (!enabled()) return null;
    const t0 = Date.now();
    const value = await load().catch(() => null);
    log(`opgg ${what} → ${value ? "ok" : "sin datos"} en ${Date.now() - t0} ms`);
    if (value) cache.set(key, { at: Date.now(), value }); // lo que falló se vuelve a pedir la próxima vez
    return value;
  }
  const json = (t) => { try { return JSON.parse(t); } catch { return null; } };
  const guide = async (id, opp, pos) => guideView(json(await call("lol_get_lane_matchup_guide", { position: pos, my_champion: String(id), opponent_champion: String(opp), lang: lang() })), pos);
  const ok = (pos, ...ids) => POS[pos] && ids.every((i) => i > 0);
  const api = {
    /** Lo que no depende del rival: cuánto juega ese rol, cómo le va según la duración y contra quién. */
    lane: (id, pos) => (ok(pos, id) ? cached(`línea|${id}|${POS[pos]}`, `línea ${id} ${POS[pos]}`, () => guide(id, id, POS[pos])) : Promise.resolve(null)),
    /** Todo lo del campeón (id numérico de Riot) en su rol: 5 consultas la primera vez, después sale de la caché. */
    champ: (id, pos) => (ok(pos, id) ? cached(`campeón|${id}|${POS[pos]}`, `campeón ${id} ${POS[pos]}`, async () => {
      const [a, lane] = await Promise.all([call("lol_get_champion_analysis", {
        game_mode: "ranked", champion: String(id), position: POS[pos], lang: lang(),
        desired_output_fields: ["data.summary.average_stats.{play,win_rate}", "data.core_items.{ids,ids_names,play,win}", "data.boots.{ids,ids_names,play,win}", "data.last_items[].{ids,ids_names,play,win}",
          "data.runes.{primary_rune_names,secondary_rune_names,play,win}", "data.skill_masteries.{ids}"],
      }).then(analysisView), api.lane(id, pos)]);
      const common = [...(lane?.counters ?? [])].sort((x, y) => y.play - x.play).slice(0, 3);
      const guides = (await Promise.all(common.map((o) => guide(id, o.id, POS[pos])))).filter(Boolean);
      return champJoin(a, lane, guides);
    }) : Promise.resolve(null)),
    /** Ese campeón contra su rival de línea. */
    rival: (id, opp, pos) => (ok(pos, id, opp) ? cached(`rival|${id}|${opp}|${POS[pos]}`, `rival ${id} vs ${opp}`, async () => rivalView(await guide(id, opp, POS[pos]), opp)) : Promise.resolve(null)),
    /** Tus campeones más jugados. region: la de tu cliente (LA1, LA2, NA1…). */
    profile: (gameName, tagLine, region) => (gameName && tagLine && region ? cached(`perfil|${region}|${gameName}#${tagLine}`.toLowerCase(), "perfil", async () => profileView(await call("lol_get_summoner_profile", {
      game_name: gameName, tag_line: tagLine, region, lang: lang(),
      desired_output_fields: ["data.summoner.league_stats[].{game_type,win,lose}", "data.summoner.league_stats[].tier_info.{tier,division}", "data.summoner.most_champions.champion_stats[].{id,champion_name,play,win,lose,kill,death,assist}"],
    }))) : Promise.resolve(null)),
    /** Los campeones que mejor van en un rol en este parche. */
    meta: (pos) => (POS[pos] ? cached(`meta|${POS[pos]}`, `meta ${POS[pos]}`, async () => { const m = metaView(await call("lol_list_lane_meta_champions", { position: POS[pos], lang: lang(), desired_output_fields: [`data.positions.${POS[pos]}[].{champion,play,win_rate,pick_rate,tier}`] }), POS[pos]); return m.length ? m : null; }) : Promise.resolve(null)),
  };
  return api;
}

module.exports = { createOpgg, parseCompact, analysisView, guideView, champJoin, rivalView, profileView, metaView, scalingText, POS };

// Autoprueba: `node src/integrations/opgg.js` · con "ver" consulta de verdad un campeón (Kai'Sa, 145) y la meta de tiradores
if (require.main === module) (async () => {
  const assert = require("assert");
  const sample = 'class LolGetSummonerProfile: data\nclass Data: summoner\nclass Summoner: league_stats,most_champions\nclass LeagueStat: game_type,tier_info,win,lose\nclass TierInfo: tier,division\n'
    + 'class MostChampions: champion_stats\nclass ChampionStat: id,play,win,lose,kill,death,assist,champion_name\n\n'
    + 'LolGetSummonerProfile(Data(Summoner([LeagueStat("SOLORANKED",TierInfo("EMERALD",2),40,30),LeagueStat("FLEXRANKED",TierInfo(null,null),null,null)],MostChampions([ChampionStat(145,20,12,8,100,50,150,"Kai\'Sa"),ChampionStat(222,2,2,0,9,1,3,"Jinx"),ChampionStat(21,10,4,6,40,60,50,"Miss \\"MF\\" Fortune")]))))';
  assert.strictEqual(parseCompact(sample).data.summoner.league_stats[1].tier_info.tier, null);
  assert.deepStrictEqual(profileView(sample), { tier: "EMERALD 2", champs: [{ id: 145, name: "Kai'Sa", play: 20, wr: 60, kda: 5 }, { id: 21, name: 'Miss "MF" Fortune', play: 10, wr: 40, kda: 1.5 }] });
  assert.strictEqual(parseCompact("basura"), null);
  assert.strictEqual(parseCompact("class A: x\n\nA(1"), null);
  const meta = 'class L: data\nclass Data: positions\nclass Positions: adc\nclass Adc: champion,play,win_rate,pick_rate,tier\n\nL(Data(Positions([Adc("Jhin",3253,0.5,0.26,1),Adc("Raro",10,0.9,0.01,1),Adc("Vayne",335,0.56,0.03,1),Adc("Ezreal",2634,0.47,0.21,2)])))';
  assert.deepStrictEqual(metaView(meta, "adc").map((c) => c.name), ["Vayne", "Jhin", "Ezreal"]);
  assert.deepStrictEqual(metaView(meta.replace('"Vayne",335', '"Vayne",120'), "adc").map((c) => c.name), ["Jhin", "Ezreal"]);
  // Lo más usado (compacto): un campo sin datos desaparece de la cabecera y no descuadra los demás
  const an = analysisView('class A: data\nclass Data: summary,core_items,boots,last_items,runes,skill_masteries\nclass Summary: average_stats\nclass AverageStats: play,win_rate\nclass CoreItems: ids,ids_names,play,win\n'
    + 'class Runes: primary_rune_names,secondary_rune_names,play,win\nclass SkillMasteries: ids\n\n'
    + 'A(Data(Summary(AverageStats(2951,0.49)),CoreItems([1,2,3],["A","B","C"],1196,654),CoreItems([9],["Botas"],2211,1072),[CoreItems([1],["A"],2300,1163)],Runes(["K","a","b","c"],["d","e"],978,445),SkillMasteries(["Q","E","W"])))');
  assert.deepStrictEqual([an.wr, an.play, an.core.ids, an.boots.names, an.items, an.runes.wr, an.skills], [49, 2951, [1, 2, 3], ["Botas"], [{ id: 1, name: "A", play: 2300, win: 1163 }], 46, "Q > E > W"]);
  const raw = (opp, items) => ({ my_champion: "Kai'Sa", data: { summary: { positions: [{ name: "ADC", stats: { role_rate: 0.98 } }] },
    core_items: [{ ids: [1, 2, 3], ids_names: ["A", "B", "C"], play: 54, win: 31 }, { ids: [1, 2, 4], ids_names: ["A", "B", "D"], play: 2, win: 2 }], boots: [{ ids: [9], ids_names: ["Botas"], play: 100, win: 51 }],
    last_items: items, game_lengths: [{ game_length: 0, rate: 0.4636 }, { game_length: 25, rate: 0.499 }, { game_length: 40, rate: 0.46 }],
    counters: [{ champion_id: 51, champion_name: "Caitlyn", play: 120, win: 66 }, { champion_id: 5, champion_name: "Poco", play: 3, win: 3 }],
    lane_advantage_champion: opp, lane_solo_kill_advantage_champion: "Kai'Sa" } });
  const g1 = guideView(raw("EVEN", [{ ids: [1], ids_names: ["A"], play: 100, win: 55 }, { ids: [7], ids_names: ["Raro"], play: 1, win: 1 }, { ids: [4], ids_names: ["D"], play: 10, win: 7 }]), "adc");
  const g2 = guideView(raw("Caitlyn", [{ ids: [1], ids_names: ["A"], play: 50, win: 20 }, { ids: [4], ids_names: ["D"], play: 10, win: 5 }]), "adc");
  assert.deepStrictEqual([g1.role, g1.lane, g1.kill, g2.lane, g1.counters], [0.98, "parejo", "tú", "rival", [{ id: 51, name: "Caitlyn", play: 120, wr: 55 }]]);
  assert.strictEqual(guideView({}, "adc"), null);
  const v = champJoin(an, g1, [g1, g2]);
  // Los ítems se suman entre cruces (y con lo más usado); lo que casi nadie compra queda fuera
  assert.deepStrictEqual(v.items, [{ id: 1, name: "A", play: 2450, win: 1238, wr: 51 }, { id: 4, name: "D", play: 20, win: 12, wr: 60 }]);
  assert.deepStrictEqual([v.wr, v.core.wr, v.cores.length, v.cores[0].play, v.boots.length, v.runes.primary[0], v.skills], [49, 55, 1, 108, 1, "K", "Q > E > W"]);
  assert.strictEqual(scalingText(v.lengths), "0–25 min 46 % · 25–40 min 50 % · 40+ min 46 %");
  assert.deepStrictEqual(rivalView(g2, 51), { wr: 55, play: 120, lane: "rival", kill: "tú", items: [{ id: 1, name: "A", play: 50, win: 20, wr: 40 }, { id: 4, name: "D", play: 10, win: 5, wr: 50 }] });
  assert.strictEqual(champJoin(null, null, []), null);
  // Caché, apagado y fallos: lo que falla no se guarda; el registro nunca lleva el Riot ID
  let calls = 0, on = true;
  const logs = [];
  const og = createOpgg({ enabled: () => on, log: (l) => logs.push(l), call: async (name) => { calls++; return name.includes("profile") ? (calls === 1 ? null : sample) : null; } });
  assert.strictEqual(await og.profile("Alguien", "TAG", "LA1"), null);
  assert.strictEqual((await og.profile("Alguien", "TAG", "LA1")).tier, "EMERALD 2");
  await og.profile("alguien", "tag", "LA1");
  assert.strictEqual(calls, 2);
  assert.ok(!logs.join(" ").toLowerCase().includes("alguien"));
  on = false;
  assert.strictEqual(await og.champ(1, "top"), null);
  assert.strictEqual(await og.champ(145, "ninguno"), null);
  if (process.argv[2] === "ver") {
    const real = createOpgg({ log: console.log });
    const c = await real.champ(145, "bottom");
    console.log(JSON.stringify({ wr: c?.wr, play: c?.play, core: c?.core, cores: c?.cores, boots: c?.boots, runes: c?.runes, skills: c?.skills, counters: c?.counters?.length }).slice(0, 1400));
    console.log("ítems:", c?.items.map((x) => `${x.name} ${x.wr}% (${x.play})`).join(", "));
    console.log("escalado:", scalingText(c?.lengths));
    console.log("rival Caitlyn:", JSON.stringify(await real.rival(145, 51, "bottom")).slice(0, 500));
    console.log("meta:", (await real.meta("bottom"))?.slice(0, 8).map((x) => `${x.name} ${x.wr}%`).join(", "));
  }
  console.log("opgg.js ok");
})();
