// Ventana de LoL: pinta lo que manda lol.js. En selección: equipos, cuándo te toca, qué campeón sacar (se analiza solo antes de tu turno),
// runas de Riot y la build con runas y su porqué. En la partida: build, runas y consejos contra tu rival, y opciones para el próximo
// ítem según cómo va el marcador.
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

  /** Build, runas y su porqué (selección y partida) */
  function advice(a, out, owned = []) {
    out.push(el("h2", "", t("Build")));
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
        if (c.champ) {
          if (c.advice) advice(c.advice, out);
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
      if (s.update) { update(s.update, out); if (!s.quiet) say(`upd${g.champ}${s.update.n}${s.update.min}`, s.update.say); }
      if (s.advice) advice(s.advice, out, s.owned ?? []);
      else if (s.error) out.push(el("p", "sub err", errText(s.error)));
      else out.push(el("p", "sub wait", t("Pidiéndole la build a Claude (unos 30 segundos)")));
    }
    const top = body.scrollTop;
    body.replaceChildren(...out);
    body.scrollTop = s?.quiet ? top : 0;
  }

  window.lol?.onState(render);
  // Vista previa en un navegador
  if (!window.lol) render({ phase: "game", game: { champ: "Kai'Sa", rival: "Caitlyn" }, owned: ["Filo del Infinito"],
    update: { min: 14, n: 1, situation: "Van perdiendo; Darius 8/1 es la amenaza.", options: [{ item: "Filo del Infinito", why: "Daño para matar carries." }, { item: "Recordatorio Mortal", why: "Si Darius se pone tanque." }], say: "" },
    advice: { build: ["Filo del Infinito", "Grebas del Berserker"], buildWhy: "Daño sostenido contra tanques.", runes: "Cadencia Letal · Triunfo", runesWhy: "Peleas largas.", swaps: [], tips: ["Juega con Thresh"] } });
})();
