// Ventana de LoL: pinta lo que manda lol.js. En selección: equipos, qué campeón sacar, runas de Riot y la build con runas y su porqué.
// En la partida: build, runas y consejos contra tu rival.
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

  /** Build, runas y su porqué (selección y partida) */
  function advice(a, out) {
    out.push(el("h2", "", t("Build")));
    // Cada ítem con su foto (la manda el cliente de LoL) y su número en el orden de compra
    const grid = el("div", "items");
    a.build.forEach((n, i) => {
      const card = el("div", "item");
      card.title = n;
      const pic = el("div", "pic");
      const src = a.icons?.[n];
      if (src) { const img = el("img"); img.src = src; img.alt = ""; pic.append(img); }
      pic.append(el("span", "num", String(i + 1)));
      card.append(pic, el("span", "name", n));
      grid.append(card);
    });
    out.push(grid);
    if (a.buildWhy) out.push(el("p", "why", a.buildWhy));
    if (a.swaps?.length) out.push(el("h2", "", t("Si la partida cambia")), list("ul", a.swaps));
    if (a.runes) out.push(el("h2", "", t("Runas")), el("p", "", a.runes));
    if (a.runesWhy) out.push(el("p", "why", a.runesWhy));
    if (a.tips?.length) out.push(el("h2", "", t("Consejos")), list("ul", a.tips));
  }

  function render(s) {
    const out = [];
    if (s?.phase === "select") {
      const c = s.select;
      out.push(el("h1", "", c?.champ ? c.champ + (c.pos ? ` · ${c.pos}` : "") : t("Selección de campeones")));
      if (c?.allies?.length) out.push(el("p", "sub", t("Tu equipo: {0}", c.allies.join(", "))));
      if (c?.enemies?.length) out.push(el("p", "sub", t("Enemigos: {0}", c.enemies.join(", "))));
      if (c) {
        // Qué campeón sacar (consulta a Claude solo al pedirla)
        if (!c.locked) out.push(button(c.suggesting ? t("Pensando qué campeón te sirve") : t("¿Qué campeón saco?"), () => window.lol?.suggest(), c.suggesting));
        if (c.picks?.length) {
          out.push(el("h2", "", t("Te recomiendo")));
          const ol = el("ol");
          for (const p of c.picks) { const li = el("li"); li.append(el("b", "", p.champ), document.createTextNode(" — " + p.why)); ol.append(li); }
          out.push(ol);
        }
        if (c.champ) {
          if (c.advice) advice(c.advice, out);
          else out.push(button(c.building ? t("Armando la build y las runas") : t("Build y runas para {0}", c.champ), () => window.lol?.build(), c.building));
          if (c.runes?.length && !c.advice) out.push(el("h2", "", t("Runas que recomienda Riot")), list("div", c.runes, "chips"));
        } else if (!c.picks) {
          out.push(el("p", "sub", t("Elige tu campeón y te muestro las runas que recomienda Riot.")));
        }
        if (c.error) out.push(el("p", "sub err", errText(c.error)));
      } else {
        out.push(el("p", "sub", t("Elige tu campeón y te muestro las runas que recomienda Riot.")));
      }
    } else if (s?.phase === "game" && s.game) {
      const g = s.game;
      out.push(el("h1", "", g.rival ? t("{0} contra {1}", g.champ, g.rival) : g.champ));
      if (s.advice) advice(s.advice, out);
      else if (s.error) out.push(el("p", "sub err", errText(s.error)));
      else out.push(el("p", "sub wait", t("Pidiéndole la build a Claude (unos 30 segundos)")));
    }
    body.replaceChildren(...out);
  }

  window.lol?.onState(render);
  // Vista previa en un navegador
  if (!window.lol) render({ phase: "select", select: { champ: "Kai'Sa", pos: "ADC", allies: ["Thresh (support)", "Ahri (mid)"], enemies: ["Caitlyn", "Lux"], runes: ["Ritmo letal", "Triunfo"],
    picks: [{ champ: "Ezreal", why: "Pokea a Caitlyn desde lejos y esquiva el control de Lux." }], advice: { build: ["Filo del Infinito", "Grebas del Berserker"], buildWhy: "Daño sostenido contra tanques.", runes: "Ritmo letal + Brujería", runesWhy: "Peleas largas.", tips: ["Juega con Thresh"] } } });
})();
