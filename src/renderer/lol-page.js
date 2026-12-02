// Ventana de LoL: pinta lo que manda lol.js (runas en selección; build, runas y consejos en la partida).
(() => {
  const LANG = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "es";
  const t = translator(LANG);
  const body = document.getElementById("body");
  const x = document.getElementById("x");
  x.title = t("Cerrar hasta la próxima partida");
  x.onclick = () => window.lol?.close();

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const list = (tag, items, cls) => { const e = el(tag, cls); for (const i of items) e.append(el(tag === "div" ? "b" : "li", "", i)); return e; };

  function render(s) {
    const out = [];
    if (s?.phase === "select") {
      const c = s.select;
      if (!c?.champ) {
        out.push(el("h1", "", t("Selección de campeones")), el("p", "sub", t("Elige tu campeón y te muestro las runas que recomienda Riot.")));
      } else {
        out.push(el("h1", "", c.champ + (c.pos ? ` · ${c.pos}` : "")), el("p", "sub", t("Runas que recomienda Riot")));
        out.push(c.runes?.length ? list("div", c.runes, "chips") : el("p", "sub", t("Riot no tiene runas recomendadas para este campeón.")));
        out.push(el("p", "sub", t("Cuando empiece la partida te doy la build contra tu rival.")));
      }
    } else if (s?.phase === "game" && s.game) {
      const g = s.game;
      out.push(el("h1", "", g.rival ? t("{0} contra {1}", g.champ, g.rival) : g.champ));
      const a = s.advice;
      if (a) {
        out.push(el("h2", "", t("Build")), list("ol", a.build));
        if (a.runes) out.push(el("h2", "", t("Runas")), el("p", "sub", a.runes));
        if (a.tips?.length) out.push(el("h2", "", t("Consejos")), list("ul", a.tips));
      } else if (s.error) {
        out.push(el("p", "sub err", s.error === "login" ? t("No pude pedirle el consejo de LoL a Claude: abre una terminal, escribe claude y vuelve a iniciar sesión.")
          : t("No pude armar el consejo de LoL para esta partida.")));
      } else {
        out.push(el("p", "sub wait", t("Pidiéndole la build a Claude (unos 30 segundos)")));
      }
    }
    body.replaceChildren(...out);
  }

  window.lol?.onState(render);
  if (!window.lol) render({ phase: "select", select: { champ: "Kai'Sa", pos: "ADC", runes: ["Ritmo letal", "Triunfo", "Leyenda: alacridad", "Golpe de gracia"] } }); // vista previa en un navegador
})();
