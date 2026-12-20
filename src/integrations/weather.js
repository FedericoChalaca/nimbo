// El clima de tu ciudad para la tarjeta de widgets, de Open-Meteo (open-meteo.com: gratis, sin cuenta ni clave).
// Solo se pide si escribiste una ciudad en el widget: viaja ese nombre una vez (para ubicarla) y después sus coordenadas
// redondeadas a ~1 km (ver PRIVACY.md). La respuesta la escribe un tercero: se valida número por número.

const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const API = "https://api.open-meteo.com/v1/forecast";

/** Código del tiempo de la OMM → uno de 8 cielos (la página pone el dibujo y el nombre). */
function sky(code) {
  const c = Number(code);
  if (c === 0) return "clear";
  if (c === 1 || c === 2) return "partly";
  if (c === 45 || c === 48) return "fog";
  if (c >= 51 && c <= 57) return "drizzle";
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return "rain";
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
  if (c >= 95 && c <= 99) return "storm";
  return "cloudy"; // 3 y cualquier código que no conozca
}
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x) : null);

/** Busca una ciudad por su nombre → { label, lat, lon }, o null si Open-Meteo no la conoce. */
async function findCity(name, { fetch: doFetch = fetch, lang = "es", api = GEO } = {}) {
  const q = String(name ?? "").trim().slice(0, 60);
  if (q.length < 2) return null;
  const r = await doFetch(`${api}?${new URLSearchParams({ name: q, count: "1", language: lang === "en" ? "en" : "es", format: "json" })}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`open-meteo ${r.status}`);
  const c = (await r.json())?.results?.[0];
  if (typeof c?.latitude !== "number" || typeof c?.longitude !== "number" || Math.abs(c.latitude) > 90 || Math.abs(c.longitude) > 180) return null;
  const label = [c.name, c.country_code].filter((s) => typeof s === "string" && s).join(", ").slice(0, 60);
  return { label: label || q, lat: Math.round(c.latitude * 100) / 100, lon: Math.round(c.longitude * 100) / 100 };
}

/**
 * El tiempo de ahora y de los próximos días.
 * → { temp, feels, sky, night, humidity, wind, days: [{ date: "AAAA-MM-DD", sky, max, min, rain }] } (°C, %, km/h; null lo que no vino)
 */
async function fetchWeather({ lat, lon }, { fetch: doFetch = fetch, api = API } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("sin coordenadas");
  const q = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: "auto", forecast_days: "4",
    current: "temperature_2m,apparent_temperature,weather_code,is_day,relative_humidity_2m,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
  const r = await doFetch(`${api}?${q}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`open-meteo ${r.status}`);
  const d = await r.json();
  const c = d?.current ?? {}, day = d?.daily ?? {};
  if (num(c.temperature_2m) === null) throw new Error("open-meteo sin temperatura");
  const days = (Array.isArray(day.time) ? day.time : []).slice(0, 4).map((date, i) => ({
    date: String(date).slice(0, 10), sky: sky(day.weather_code?.[i]), max: num(day.temperature_2m_max?.[i]), min: num(day.temperature_2m_min?.[i]),
    rain: num(day.precipitation_probability_max?.[i]),
  })).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.date));
  return { temp: num(c.temperature_2m), feels: num(c.apparent_temperature), sky: sky(c.weather_code), night: c.is_day === 0,
    humidity: num(c.relative_humidity_2m), wind: num(c.wind_speed_10m), days };
}

module.exports = { sky, findCity, fetchWeather };

// Autoprueba sin red: `node src/integrations/weather.js` (con "live Bogotá" le pregunta a Open-Meteo de verdad)
if (require.main === module) {
  const assert = require("assert");
  assert.deepStrictEqual([0, 2, 3, 48, 55, 63, 81, 75, 86, 96, 1234, undefined].map(sky),
    ["clear", "partly", "cloudy", "fog", "drizzle", "rain", "rain", "snow", "snow", "storm", "cloudy", "cloudy"]);
  (async () => {
    const fake = (status, body) => { const f = async (url) => { f.url = url; return { status, ok: status === 200, json: async () => body }; }; return f; };
    let f = fake(200, { results: [{ name: "Bogotá", latitude: 4.60971, longitude: -74.08175, country_code: "CO" }] });
    assert.deepStrictEqual(await findCity("  bogota ", { fetch: f }), { label: "Bogotá, CO", lat: 4.61, lon: -74.08 });
    assert.ok(f.url.includes("name=bogota") && f.url.includes("count=1") && f.url.includes("language=es"));
    assert.strictEqual(await findCity("zzzz", { fetch: fake(200, {}) }), null);
    assert.strictEqual(await findCity("x", { fetch: fake(200, {}) }), null); // muy corto: ni se pregunta
    assert.strictEqual(await findCity("raro", { fetch: fake(200, { results: [{ name: "Raro", latitude: "4", longitude: 1 }] }) }), null);
    await assert.rejects(findCity("bogota", { fetch: fake(500, {}) }));
    f = fake(200, { current: { temperature_2m: 20.4, apparent_temperature: 20.2, weather_code: 2, is_day: 0, relative_humidity_2m: 55, wind_speed_10m: 15.4 },
      daily: { time: ["2026-12-20", "2026-12-21", "malo"], weather_code: [3, 61], temperature_2m_max: [20.8, 20.1], temperature_2m_min: [12, "x"], precipitation_probability_max: [14, 96] } });
    const w = await fetchWeather({ lat: 4.61, lon: -74.08 }, { fetch: f });
    assert.deepStrictEqual(w, { temp: 20, feels: 20, sky: "partly", night: true, humidity: 55, wind: 15,
      days: [{ date: "2026-12-20", sky: "cloudy", max: 21, min: 12, rain: 14 }, { date: "2026-12-21", sky: "rain", max: 20, min: null, rain: 96 }] });
    assert.ok(f.url.includes("latitude=4.61") && f.url.includes("timezone=auto"));
    await assert.rejects(fetchWeather({ lat: 1, lon: 1 }, { fetch: fake(200, { current: {} }) })); // sin temperatura no hay clima
    await assert.rejects(fetchWeather({ lat: NaN, lon: 1 }, { fetch: f }));
    console.log("weather.js ok");
    if (process.argv[2] === "live") {
      const c = await findCity(process.argv[3] ?? "Bogotá");
      console.log(c, c && await fetchWeather(c));
    }
  })().catch((e) => { console.error(e); process.exit(1); });
}
