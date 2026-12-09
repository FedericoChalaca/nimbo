// Ventana de LoL: pinta lo que manda lol.js. En selección: equipos, cuándo te toca, qué campeón sacar (se analiza solo antes de tu turno),
// runas de Riot y la build con runas y su porqué. En la partida: build, runas y consejos contra tu rival, cómo vas (K/D/A, quién te mata)
// y opciones para el próximo ítem según cómo va el marcador. Las cifras son de OP.GG: cuánto gana tu campeón, contra tu rival y según
// lo que dure la partida, y lo que llevas tú con él.
(() => {
  const LANG = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "es";
  const t = translator(LANG);
  const body = document.getElementById("body");
  const x = document.getElementById("x");
  x.title = t("Cerrar hasta la próxima partida");
  x.onclick = () => window.lol?.close();

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const list = (tag, items, cls) => { const e = el(tag, cls); for (const i of items) e.append(el(tag === "div" ? "b" : "li", "", i)); return e; };
  const button = (text, onClick, busy) => { const b = el("button", "act" + (busy ? " wait" : ""), text); b.disabled = !!busy; b.onclick = onClick; return b; };
  const errText = (e) => e === "login" ? t("No pude pedirle el consejo de LoL a Claude: abre una terminal, escribe claude y vuelve a iniciar sesión.")
    : t("No pude armar el consejo de LoL para esta partida.");

  // Voz (la misma de Nimbo): solo lo nuevo, una vez
  let player = null;
  const spoken = new Set();
  function say(key, text) {
    if (!text || spoken.has(key) || !window.lol?.aloud) return;
    spoken.add(key);
    window.lol.aloud(text).then((bytes) => {
      if (!bytes) return;
      player?.pause();
      player = new Audio(URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })));
      player.play().catch(() => {});
    }).catch(() => {});
  }

  /** Un ítem con su foto (la manda el cliente de LoL), su número y, si ya lo tienes, un visto */
  function itemCard(name, icons, num, owned) {
    const card = el("div", "item" + (owned ? " own" : ""));
    card.title = name;
    const pic = el("div", "pic");
    const src = icons?.[name];
    if (src) { const img = el("img"); img.src = src; img.alt = ""; pic.append(img); }
    if (num) pic.append(el("span", "num", owned ? "✓" : String(num)));
    card.append(pic, el("span", "name", name));
    return card;
  }

  /** Las cifras de OP.GG de tu campeón: cuánto gana, contra tu rival, según la duración de la partida, y lo tuyo con él */
  function facts(f, champ, out) {
    if (!f) return;
    const lane = { "tú": t("la línea te favorece"), rival: t("la línea favorece al rival"), parejo: t("línea pareja") };
    const rows = [
      f.play ? t("{0} gana el {1} % de sus partidas en este parche", champ, f.wr) : "",
      f.rival ? t("Contra {0}: {1} % en {2} partidas, {3}", f.rival.name, f.rival.wr, f.rival.play, lane[f.rival.lane] ?? lane.parejo) : "",
      f.mine ? t("Tú con {0}: {1} partidas, {2} % de victorias, KDA {3}", champ, f.mine.play, f.mine.wr, f.mine.kda) : "",
      f.scaling ? t("Según lo que dure la partida: {0}", f.scaling) : "",
      f.skills ? t("Habilidades: {0}", f.skills) : "",
    ].filter(Boolean);
    if (!rows.length) return;
    const box = el("div", "facts");
    box.append(el("h2", "", "OP.GG"), list("ul", rows));
    out.push(box);
  }

  /** Cómo vas, del marcador (no gasta nada): tu K/D/A, tus súbditos por minuto, el oro de los equipos y quién te mata */
  function live(l, out) {
    if (!l) return;
    const parts = [t("Vas {0}/{1}/{2}", l.k, l.d, l.a), l.csMin ? t("{0} súbditos por minuto", l.csMin) : "",
      Math.abs(l.diff) >= 500 ? (l.diff > 0 ? t("tu equipo va {0} de oro arriba", l.diff) : t("tu equipo va {0} de oro abajo", -l.diff)) : t("oro parejo")].filter(Boolean);
    out.push(el("p", "live", parts.join(" · ")));
    if (l.killers?.length) out.push(el("p", "live", t("Quién te mata: {0}", l.killers.map((k) => `${k.champ} ×${k.n}`).join(", "))));
  }

  /** Build, runas y su porqué (selección y partida). tuning = Claude la está ajustando a este equipo */
  function advice(a, out, owned = [], tuning = false) {
    out.push(el("h2", "", a.source === "opgg" ? t("Build más usada") : t("Build")));
    if (a.source === "opgg" && tuning) out.push(el("p", "sub wait", t("Ajustándola contra este equipo")));
    const grid = el("div", "items");
    a.build.forEach((n, i) => grid.append(itemCard(n, a.icons, i + 1, owned.includes(n))));
    out.push(grid);
    if (a.buildWhy) out.push(el("p", "why", a.buildWhy));
    if (a.swaps?.length) out.push(el("h2", "", t("Si la partida cambia")), list("ul", a.swaps));
    if (a.runes) out.push(el("h2", "", t("Runas")), el("p", "", a.runes));
    if (a.runesWhy) out.push(el("p", "why", a.runesWhy));
    if (a.tips?.length) out.push(el("h2", "", t("Consejos")), list("ul", a.tips));
  }

  /** Según el marcador: cómo va la partida y opciones para el próximo ítem (tú decides) */
  function update(u, out) {
    const box = el("div", "upd");
    box.append(el("h2", "", t("Ahora · minuto {0}", u.min)));
    if (u.situation) box.append(el("p", "", u.situation));
    if (u.damage) box.append(el("p", "why", t("Para hacer más daño: {0}", u.damage)));
    if (u.plan) box.append(el("p", "why", t("Lo que queda: {0}", u.plan)));
    box.append(el("h2", "", t("Opciones para tu próximo ítem")));
    for (const o of u.options) {
      const row = el("div", "opt");
      const txt = el("div", "");
      txt.append(el("b", "", o.item), el("p", "why", o.why));
      row.append(itemCard(o.item, u.icons, 0, false).firstChild, txt);
      box.append(row);
    }
    out.push(box);
  }

  function render(s) {
    const out = [];
    if (s?.phase === "select") {
      const c = s.select;
      out.push(el("h1", "", c?.champ ? c.champ + (c.pos ? ` · ${c.pos}` : "") : t("Selección de campeones")));
      if (c?.turn && !c.locked) out.push(el("p", "turn" + (c.turn === "now" ? " now" : ""), c.turn === "now" ? t("¡Te toca elegir!") : t("Ya casi te toca elegir")));
      if (c?.allies?.length) out.push(el("p", "sub", t("Tu equipo: {0}", c.allies.join(", "))));
      if (c?.enemies?.length) out.push(el("p", "sub", t("Enemigos: {0}", c.enemies.join(", "))));
      if (c) {
        // Qué campeón sacar: se analiza solo antes de tu turno; el botón lo pide cuando quieras
        if (!c.locked) out.push(button(c.suggesting ? (c.picks?.length ? t("Actualizando con los últimos picks") : t("Pensando qué campeón te sirve")) : t("¿Qué campeón saco?"), () => window.lol?.suggest(), c.suggesting));
        if (c.picks?.length && !c.locked) {
          out.push(el("h2", "", t("Te recomiendo")));
          if (c.need) out.push(el("p", "why", c.need));
          const ol = el("ol");
          for (const p of c.picks) { const li = el("li"); li.append(el("b", "", p.champ), document.createTextNode(" — " + p.why)); ol.append(li); }
          out.push(ol);
          say("pick" + c.pickN, t("Te recomiendo {0}. {1}", c.picks.map((p) => p.champ).join(", "), c.picks[0].why));
        }
        if (c.mine?.length && !c.locked) out.push(el("p", "sub", t("Tus más jugados: {0}", c.mine.map((m) => `${m.name} ${m.play} (${m.wr} %)`).join(" · "))));
        if (c.champ) {
          if (c.advice) { facts(c.facts, c.champ, out); advice(c.advice, out, [], c.building); }
          else out.push(button(c.building ? t("Armando la build y las runas") : t("Build y runas para {0}", c.champ), () => window.lol?.build(), c.building));
          if (c.runes?.length && !c.advice) out.push(el("h2", "", t("Runas que recomienda Riot")), list("div", c.runes, "chips"));
        } else if (!c.picks) {
          out.push(el("p", "sub", t("Antes de tu turno te digo qué campeón te conviene.")));
        }
        if (c.error) out.push(el("p", "sub err", errText(c.error)));
      } else {
        out.push(el("p", "sub", t("Antes de tu turno te digo qué campeón te conviene.")));
      }
    } else if (s?.phase === "game" && s.game) {
      const g = s.game;
      out.push(el("h1", "", g.rival ? t("{0} contra {1}", g.champ, g.rival) : g.champ));
      live(s.live, out);
      if (s.update) { update(s.update, out); if (!s.quiet) say(`upd${g.champ}${s.update.n}${s.update.min}`, s.update.say); }
      if (s.advice) { advice(s.advice, out, s.owned ?? [], s.tuning); facts(g.facts, g.champ, out); }
      else if (s.error) out.push(el("p", "sub err", errText(s.error)));
      else out.push(el("p", "sub wait", t("Pidiéndole la build a Claude (unos 30 segundos)")));
    }
    const top = body.scrollTop;
    body.replaceChildren(...out);
    body.scrollTop = s?.quiet ? top : 0;
  }

  window.lol?.onState(render);
  // Vista previa en un navegador
  if (!window.lol) render({ phase: "game", owned: ["Filo del Infinito"], live: { k: 2, d: 5, a: 1, csMin: 6.1, diff: -2300, killers: [{ champ: "Darius", n: 3 }, { champ: "Vi", n: 2 }] },
    game: { champ: "Kai'Sa", rival: "Caitlyn", facts: { wr: 49, play: 2951, scaling: "0–25 min 46 % · 25–30 min 50 % · 30–35 min 51 % · 35–40 min 46 % · 40+ min 46 %", skills: "Q > E > W", rival: { name: "Caitlyn", wr: 55, play: 120, lane: "parejo" }, mine: { play: 20, wr: 60, kda: 3.2 } } },
    update: { min: 14, n: 1, situation: "Van perdiendo; Darius 8/1 es la amenaza.", options: [{ item: "Filo del Infinito", why: "Daño para matar carries." }, { item: "Recordatorio Mortal", why: "Si Darius se pone tanque." }],
      damage: "Darius y Vi compran armadura: Recordatorio Mortal y pégale primero a Soraka.", plan: "Kai'Sa gana más entre el 25 y el 35: no fuerces peleas sin tu tercer ítem.", say: "" },
    advice: { build: ["Filo del Infinito", "Grebas del Berserker"], buildWhy: "Daño sostenido contra tanques.", runes: "Cadencia Letal · Triunfo", runesWhy: "Peleas largas.", swaps: [], tips: ["Juega con Thresh"] } });
})();
