// Todos tus programas, para el menú de inicio de la barra de Nimbo: los accesos directos del menú Inicio de Windows (los de todos
// los usuarios y los tuyos) más las apps de la Tienda (Get-StartApps). Solo lectura. Sin Electron: `node src/integrations/startapps.js`.
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { AUMID } = require("./windows");

const NOISE = /uninstall|desinstal|readme|license|licencia|release notes|website|sitio web|documentation|documentaci|manual|help\b|ayuda/i;

/** Los .lnk de una carpeta del menú Inicio (hasta 4 niveles), sin desinstaladores ni manuales. */
function walk(dir, out = [], depth = 0) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (e.isDirectory()) { if (depth < 4) walk(path.join(dir, e.name), out, depth + 1); }
    else if (/\.lnk$/i.test(e.name) && !NOISE.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
}

const STORE = String.raw`
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$pk = Get-AppxPackage
$out = Get-StartApps | Where-Object { $_.AppID -like '*!*' } | ForEach-Object {
  $fam = $_.AppID.Split('!')[0]
  [pscustomobject]@{ aumid = $_.AppID; name = $_.Name; dir = ($pk | Where-Object { $_.PackageFamilyName -eq $fam } | Select-Object -First 1).InstallLocation }
}
@($out) | ConvertTo-Json -Compress
`;
/** Las apps de la Tienda: [{ aumid, name, dir }] ([] si PowerShell falla). */
const storeApps = () => new Promise((resolve) => {
  if (process.platform !== "win32") return resolve([]);
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", STORE], { windowsHide: true, timeout: 60_000, maxBuffer: 4 << 20 }, (err, out) => {
    if (err) return resolve([]);
    try { resolve([].concat(JSON.parse(String(out).trim() || "[]"))); } catch { resolve([]); }
  });
});

/**
 * Una sola lista, sin repetidos (gana el acceso directo) y en orden alfabético.
 * → [{ id, name, lnk } | { id, name, aumid, file }]  (file: de dónde sale el ícono; id: lo único que manda la página para abrirlo)
 */
function mergeApps(lnks, store) {
  const seen = new Map();
  for (const lnk of lnks) {
    const name = path.basename(lnk, path.extname(lnk)).trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), { name, lnk });
  }
  for (const s of store) {
    const name = String(s?.name ?? "").trim().slice(0, 80);
    if (!name || !AUMID.test(String(s?.aumid ?? "")) || seen.has(name.toLowerCase())) continue;
    seen.set(name.toLowerCase(), { name, aumid: s.aumid, file: s.dir ? path.join(String(s.dir), "AppxManifest.xml") : "" });
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" })).map((a) => ({ id: a.lnk ?? a.aumid, ...a }));
}

async function listStartApps(dirs) {
  return mergeApps(dirs.flatMap((d) => walk(d)), await storeApps());
}

module.exports = { listStartApps, mergeApps, walk, storeApps };

// Autoprueba: `node src/integrations/startapps.js` (con "ver" lista los programas de verdad de este PC)
if (require.main === module) (async () => {
  const assert = require("assert");
  const m = mergeApps(["C:/a/Zeta.lnk", "C:/a/alfa.lnk", "C:/b/Alfa.lnk"], [{ aumid: "Pkg_1!App", name: "Beta", dir: "C:/Program Files/WindowsApps/Pkg_1" }, { aumid: "malo", name: "X" }, { aumid: "Pkg_2!App", name: "zeta" }]);
  assert.deepStrictEqual(m.map((a) => a.name), ["alfa", "Beta", "Zeta"]);
  assert.deepStrictEqual([m[0].id, m[0].lnk, m[1].aumid, m[1].file.endsWith("AppxManifest.xml")], ["C:/a/alfa.lnk", "C:/a/alfa.lnk", "Pkg_1!App", true]);
  if (process.argv[2] === "ver") {
    const t0 = Date.now();
    const all = await listStartApps([path.join(process.env.ProgramData, "Microsoft", "Windows", "Start Menu", "Programs"), path.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs")]);
    console.log(all.length, "programas en", Date.now() - t0, "ms:", all.slice(0, 12).map((a) => a.name).join(", "));
  }
  console.log("startapps.js ok");
})();
