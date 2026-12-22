// Los fondos animados del escritorio: qué estilos hay y con qué color combinan los widgets. Lo usan main (el menú), la página de los
// widgets (la franja de organizar y sus colores) y la del fondo. Cómo se dibuja cada uno está en renderer/wall-scenes.js.
// c: el color que toman los widgets · tint: el vidrio de sus fichas · css: la muestra del botón (y lo que se ve si no hay WebGL)
const WALLS = [
  { id: "aurora", name: "Aurora", c: "#6ff0c0", tint: "8, 20, 32", css: "linear-gradient(180deg, #050b1f 0%, #0c3a4a 38%, #37d79a 56%, #0a2434 70%, #050a14 100%)" },
  { id: "cumbres", name: "Cumbres (sigue la hora)", c: "#ffc48a", tint: "26, 22, 40", css: "linear-gradient(180deg, #35406f 0%, #c9707a 45%, #ffb878 60%, #4b3f63 74%, #1c1a30 100%)" },
  { id: "nebulosa", name: "Nebulosa", c: "#c9a6ff", tint: "16, 12, 34", css: "radial-gradient(circle at 62% 42%, #ff9ec7 0%, #7a3fc0 30%, #23225f 62%, #07061a 100%)" },
  { id: "lluvia", name: "Lluvia en la ventana", c: "#8fd0ff", tint: "10, 18, 30", css: "radial-gradient(circle at 25% 72%, #ffb45e 0 9%, transparent 11%), radial-gradient(circle at 68% 62%, #6fc3ff 0 11%, transparent 13%), linear-gradient(180deg, #0b1626, #1d3450)" },
  { id: "seda", name: "Seda", c: "#ffb3a0", tint: "30, 14, 40", css: "linear-gradient(125deg, #1c1450 0%, #7a2f8f 34%, #ff7a6b 58%, #5a2a86 76%, #14103c 100%)" },
  { id: "luciernagas", name: "Luciérnagas", c: "#ffe08a", tint: "8, 22, 20", css: "radial-gradient(circle at 30% 64%, #ffe99a 0 4%, transparent 7%), radial-gradient(circle at 70% 48%, #ffe99a 0 3%, transparent 6%), linear-gradient(180deg, #12383a, #0a201f 60%, #04100f)" },
];
const wallOf = (id) => WALLS.find((w) => w.id === id) ?? null;

if (typeof module !== "undefined") module.exports = { WALLS, wallOf };

// Autoprueba: `node src/shared/walls.js` — cada estilo tiene su dibujo, su nombre en inglés y colores que sirven
if (typeof module !== "undefined" && require.main === module) {
  const assert = require("assert");
  const fs = require("fs"), path = require("path");
  const { NIMBO_EN } = require("./i18n.js");
  const scenes = fs.readFileSync(path.join(__dirname, "..", "renderer", "wall-scenes.js"), "utf8");
  assert.strictEqual(new Set(WALLS.map((w) => w.id)).size, WALLS.length);
  for (const w of WALLS) {
    assert.ok(w.name in NIMBO_EN, `sin traducción: ${w.name}`);
    assert.ok(new RegExp(`^  ${w.id}: \\{`, "m").test(scenes), `sin dibujo: ${w.id}`);
    assert.ok(/^#[0-9a-f]{6}$/.test(w.c) && /^\d+, \d+, \d+$/.test(w.tint), w.id);
  }
  assert.strictEqual(wallOf("no-existe"), null);
  console.log("walls.js ok");
}
