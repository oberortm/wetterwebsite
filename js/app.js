/* ---------- Einstellungen und Orte ---------- */
const DEFAULTS = {
  theme: "system",
  layout: "klassisch",
  temp: "c",
  clock: "24",
  measure: "metrisch",
  places: [{ id: "klagenfurt", name: "Klagenfurt", region: "Kärnten, Österreich", lat: 46.6247, lon: 14.3053 }],
  active: "klagenfurt",
};
const state = loadState();

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem("wetter")) || {};
    const merged = { ...DEFAULTS, ...saved };
    if (!Array.isArray(merged.places) || !merged.places.length) merged.places = [...DEFAULTS.places];
    return merged;
  } catch {
    return { ...DEFAULTS, places: [...DEFAULTS.places] };
  }
}
function save() {
  try {
    localStorage.setItem("wetter", JSON.stringify(state));
  } catch {
    // Speicher gesperrt (z. B. privater Modus): die Auswahl gilt dann nur für diesen Besuch.
  }
}
const activePlace = () => state.places.find((p) => p.id === state.active) || state.places[0];
const HERE = "mein-standort";

/* ---------- Formatierung ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nf = (n, digits = 0) => n.toLocaleString("de-AT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const has = (n) => n !== null && n !== undefined;
const show = (n, fn) => (has(n) ? fn(n) : "Keine Daten");
// "+ 0" macht aus -0 eine 0.
const deg = (c) => `${Math.round(state.temp === "f" ? c * 1.8 + 32 : c) + 0}°`.replace("-", "−");
const degUnit = (c) => deg(c) + (state.temp === "f" ? "F" : "C");
const metric = () => state.measure === "metrisch";
const speed = (ms) => (metric() ? `${nf(ms, 1)} m/s` : `${nf(ms * 2.23694, 1)} mph`);
const rain = (mm) => (metric() ? `${nf(mm, 1)} mm` : `${nf(mm / 25.4, 2)} in`);
const distance = (m) => (metric() ? `${nf(m / 1000)} km` : `${nf(m / 1609.34)} mi`);

// Open-Meteo liefert Ortszeiten ohne Zone ("2026-12-23T11:15"). Als UTC gelesen und als UTC
// ausgegeben bleiben sie Ortszeit, egal wo der Browser steht.
const asDate = (iso) => new Date(iso.length === 10 ? `${iso}T00:00Z` : `${iso}Z`);
const fmt = (iso, options) => asDate(iso).toLocaleString("de-AT", { timeZone: "UTC", ...options });
function clock(iso, short = false) {
  const hour = Number(iso.slice(11, 13));
  const minute = iso.slice(14, 16);
  if (state.clock === "24") return short ? String(hour) : `${iso.slice(11, 13)}:${minute}`;
  const h12 = hour % 12 || 12;
  return `${h12}${short ? "" : `:${minute}`} ${hour < 12 ? "AM" : "PM"}`;
}
const weekday = (iso) => `${fmt(iso, { weekday: "short" }).replace(".", "")}.`;
const dateTime = (iso) => `${weekday(iso)}, ${fmt(iso, { day: "numeric", month: "short" })} ${clock(iso)}`;
const localNow = (data) => new Date(Date.now() + data.utc_offset_seconds * 1000).toISOString().slice(0, 16);
function currentHourIndex(data) {
  const i = data.hourly.time.indexOf(`${localNow(data).slice(0, 13)}:00`);
  return Math.max(i, 0);
}

const WIND = ["N", "NNO", "NO", "ONO", "O", "OSO", "SO", "SSO", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const windName = (d) => WIND[Math.round(d / 22.5) % 16];
const uvName = (v) => (v < 3 ? "Niedrig" : v < 6 ? "Mittel" : v < 8 ? "Hoch" : v < 11 ? "Sehr hoch" : "Extrem");

// WMO-Wettercodes, siehe https://open-meteo.com/en/docs
function weather(code, isDay = 1) {
  if (code === 0) return { text: "Klar", icon: isDay ? "sun" : "moon" };
  if (code === 1) return { text: "Überwiegend klar", icon: isDay ? "sunHorizon" : "moon" };
  if (code === 2) return { text: "Teils bewölkt", icon: "cloud" };
  if (code === 3) return { text: "Bedeckt", icon: "overcast" };
  if (code <= 48) return { text: "Nebel", icon: "fog" };
  if (code <= 55) return { text: "Nieselregen", icon: "drizzle" };
  if (code <= 57) return { text: "Gefrierender Nieselregen", icon: "drizzle" };
  if (code <= 65) return { text: ["Leichter Regen", "Regen", "Starker Regen"][(code - 61) >> 1], icon: "rain" };
  if (code <= 67) return { text: "Gefrierender Regen", icon: "rain" };
  if (code <= 77) return { text: "Schneefall", icon: "snow" };
  if (code <= 82) return { text: "Regenschauer", icon: "rain" };
  if (code <= 86) return { text: "Schneeschauer", icon: "snow" };
  return { text: "Gewitter", icon: "thunder" };
}

/* ---------- Bausteine ---------- */
const row = (label, value) => `<div class="row"><dt>${label}</dt><dd>${value}</dd></div>`;
const placeTitle = (sub = "") =>
  `<h1 class="place" tabindex="-1"><a href="#standorte" aria-label="${esc(activePlace().name)}, Standort wechseln">${esc(activePlace().name)}</a></h1>${sub}`;
const stickyBar = (right) =>
  `<div class="sticky-bar" aria-hidden="true"><span>${esc(activePlace().name)}</span><span>${right}</span></div>`;
const CREDIT_WEATHER =
  '<p class="credit"><a href="https://open-meteo.com/">Wetterdaten von Open-Meteo.com</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>, Werte gerundet</p>';
const CREDIT_AIR =
  '<p class="credit"><a href="https://ads.atmosphere.copernicus.eu/">CAMS ENSEMBLE</a>, Copernicus Atmosphere Monitoring Service, über <a href="https://open-meteo.com/">Open-Meteo.com</a>, <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>, Werte gerundet</p>';

/* ---------- Vorhersage ---------- */
function forecastPage(data) {
  return (state.layout === "modern" ? modernTop(data) : classicTop(data)) + detailsList(data) + CREDIT_WEATHER;
}

function classicTop(data) {
  const now = weather(data.current.weather_code, data.current.is_day);
  const start = currentHourIndex(data) + 1;
  const h = data.hourly;
  const hours = h.time
    .slice(start, start + 24)
    .map((time, n) => {
      const i = start + n;
      const w = weather(h.weather_code[i], h.is_day[i]);
      const p = h.precipitation_probability[i];
      return `<li><span>${clock(time, true)}</span>${icon(w.icon)}<span class="sr">${w.text}, Niederschlag</span><span class="percent">${has(p) ? `${p}<small>%</small>` : "–"}</span></li>`;
    })
    .join("");
  const d = data.daily;
  const days = d.time
    .map((day, i) => {
      const w = weather(d.weather_code[i]);
      return `<li><span>${weekday(day)}</span>${icon(w.icon)}<span class="sr">${w.text}</span><span class="range"><span class="low">${deg(d.temperature_2m_min[i])}</span> / ${deg(d.temperature_2m_max[i])}</span></li>`;
    })
    .join("");
  return `${stickyBar(dateTime(localNow(data)))}
    <div class="split">
      <section class="now" aria-label="Aktuell">
        ${placeTitle()}
        <p class="big-temp">${deg(data.current.temperature_2m)}</p>
        <p class="condition">${now.text}</p>
        <ul class="hours" tabindex="0" aria-label="Nächste 24 Stunden, Niederschlag">${hours}</ul>
      </section>
      <section class="days-wrap" aria-label="Nächste 7 Tage"><ul class="days">${days}</ul></section>
    </div>`;
}

function detailsList(data) {
  const c = data.current;
  const i = currentHourIndex(data);
  const h = data.hourly;
  return `<section aria-label="Details"><dl class="details">
    ${row("Zeit", dateTime(localNow(data)))}
    ${row("Wetter", weather(c.weather_code, c.is_day).text)}
    ${row("Temperatur", degUnit(c.temperature_2m))}
    ${row("Gefühlt", degUnit(c.apparent_temperature))}
    ${row("Niederschlag", show(h.precipitation_probability[i], (v) => `${v} %`))}
    ${row("Regen", rain(c.precipitation))}
    ${row("Luftfeuchte", `${c.relative_humidity_2m} %`)}
    ${row("UV-Index", show(h.uv_index[i], (v) => `${Math.round(v)} (${uvName(Math.round(v))})`))}
    ${row("Bewölkung", `${c.cloud_cover} %`)}
    ${row("Wind", speed(c.wind_speed_10m))}
    ${row("Böen", speed(c.wind_gusts_10m))}
    ${row("Windrichtung", `${c.wind_direction_10m}° / ${windName(c.wind_direction_10m)}`)}
    ${row("Sichtweite", show(h.visibility[i], distance))}
    ${row("Meeresdruck", `${nf(c.pressure_msl).replace(/\D/g, "")} hPa`)}
    ${row("Sonnenaufgang", clock(data.daily.sunrise[0]))}
    ${row("Sonnenuntergang", clock(data.daily.sunset[0]))}
  </dl></section>`;
}

/* Modernes Layout: ein Regler wählt die Stunde, Symbol und Kurve gehen mit. */
const SPAN = 24;
function modernTop(data) {
  const start = currentHourIndex(data);
  const temps = data.hourly.temperature_2m.slice(start, start + SPAN + 1);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const y = (t) => 100 - ((t - min) / (max - min || 1)) * 100;
  const points = temps.map((t, i) => `${(i / SPAN) * 1000},${y(t).toFixed(1)}`).join(" ");
  const ticks = temps.map((_, i) => `<i class="${i % 3 ? "" : "major"}"></i>`).join("");
  return `<section class="modern" aria-label="Stundenverlauf">
      ${placeTitle('<p class="modern-date"></p>')}
      <div class="stage"></div>
      <div class="scrub">
        <div class="ticks" aria-hidden="true">${ticks}</div>
        <input type="range" min="0" max="${SPAN}" value="0" step="1" aria-label="Stunde wählen">
      </div>
      <p class="scrub-label" aria-hidden="true"><span>Jetzt</span><span>+${SPAN} h</span></p>
      <div class="pair"></div>
      <div class="curve" role="img" aria-label="Temperatur in den nächsten ${SPAN} Stunden, zwischen ${deg(min)} und ${deg(max)}">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none"><polyline points="${points}"/></svg>
        <span class="dot"></span><span class="tip"></span>
      </div>
    </section>`;
}

function bindModern(root, data) {
  const start = currentHourIndex(data);
  const h = data.hourly;
  const input = root.querySelector(".scrub input");
  const temps = h.temperature_2m.slice(start, start + SPAN + 1);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const $ = (s) => root.querySelector(s);

  function slide(n, pos) {
    const i = start + n;
    if (n < 0 || n > SPAN) return "<span></span>";
    const w = weather(h.weather_code[i], h.is_day[i]);
    const p = h.precipitation_probability[i];
    return `<button type="button" data-hour="${n}" class="${pos === 2 ? "on" : ""}" aria-label="${n ? clock(h.time[i]) : "Jetzt"}, ${w.text}">
      <span>${n ? clock(h.time[i]) : "Jetzt"}</span>${icon(w.icon)}<span>${has(p) ? `${p}<small>%</small>` : "–"}</span></button>`;
  }

  function update() {
    const n = Number(input.value);
    const i = start + n;
    // Bei "Jetzt" gelten die gemessenen Werte, sonst die der Stunde.
    const temp = n ? h.temperature_2m[i] : data.current.temperature_2m;
    const w = n ? weather(h.weather_code[i], h.is_day[i]) : weather(data.current.weather_code, data.current.is_day);
    const p = h.precipitation_probability[i];
    $(".modern-date").textContent = `${weekday(h.time[i])}, ${fmt(h.time[i], { day: "numeric", month: "long" })}`;
    $(".stage").innerHTML = n
      ? `<div class="slides">${[-2, -1, 0, 1, 2].map((o, pos) => slide(n + o, pos)).join("")}</div>`
      : `<div class="hero">${icon(w.icon)}<p>${deg(temp)}</p></div>`;
    $(".pair").innerHTML = `<p>${icon("drop")}<span class="sr">Luftfeuchte</span>${n ? h.relative_humidity_2m[i] : data.current.relative_humidity_2m} %</p>
      <p>${icon("umbrella")}<span class="sr">Niederschlag</span>${show(p, (v) => `${v} %`)}</p>`;
    root.querySelectorAll(".ticks i").forEach((t, k) => t.classList.toggle("on", k === n));
    const left = (n / SPAN) * 100;
    const top = 100 - ((h.temperature_2m[i] - min) / (max - min || 1)) * 100;
    for (const el of [$(".dot"), $(".tip")]) {
      el.style.left = `${left}%`;
      el.style.top = `${top}%`;
    }
    $(".tip").classList.toggle("left", n > SPAN / 2);
    $(".tip").innerHTML = `<b>${deg(h.temperature_2m[i])}</b>${clock(h.time[i])}`;
    input.setAttribute("aria-valuetext", `${n ? clock(h.time[i]) : "Jetzt"}, ${deg(temp)}, ${w.text}`);
  }
  input.addEventListener("input", update);
  $(".stage").addEventListener("click", (e) => {
    const b = e.target.closest("[data-hour]");
    if (!b) return;
    input.value = b.dataset.hour;
    update();
    input.focus({ preventScroll: true });
  });
  update();
}

/* ---------- Luftqualität ---------- */
const AIR = [
  ["nitrogen_dioxide", "NO<sub>2</sub>", "Stickstoffdioxid"],
  ["ozone", "O<sub>3</sub>", "Ozon"],
  ["pm10", "PM<sub>10</sub>", "Partikel (PM10)"],
  ["pm2_5", "PM<sub>2,5</sub>", "Feinstaub (PM2,5)"],
  ["sulphur_dioxide", "SO<sub>2</sub>", "Schwefeldioxid"],
];
const aqiName = (v) =>
  v <= 20 ? "Gute Luftqualität"
  : v <= 40 ? "Ordentliche Luftqualität"
  : v <= 60 ? "Mäßige Luftqualität"
  : v <= 80 ? "Schlechte Luftqualität"
  : v <= 100 ? "Sehr schlechte Luftqualität"
  : "Extrem schlechte Luftqualität";

function airPage(data) {
  const c = data.current;
  if (!has(c.european_aqi)) return emptyPage("Für diesen Ort gibt es keine Daten zur Luftqualität.");
  const aqi = Math.round(c.european_aqi);
  const index = (key) => c[`european_aqi_${key}`] ?? 0;
  const main = AIR.reduce((a, b) => (index(b[0]) > index(a[0]) ? b : a));
  const bars = AIR.map(([key, short]) => {
    const v = index(key);
    return `<li><span class="bar"><i class="${v > 40 ? "warn" : ""}" style="--h:${Math.min(Math.max(v, 2), 100)}%"></i></span><span>${short}</span></li>`;
  }).join("");
  const amount = (v) => show(v, (x) => `${nf(x, x < 10 ? 1 : 0)} <small>µg/m³</small>`);
  return `${stickyBar(`${aqi} ${aqiName(aqi)}`)}
    <section class="air-top" aria-label="Luftqualitätsindex">
      ${placeTitle()}
      <svg class="waves" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30C120 60 260 70 400 20V160H0z"/><path d="M0 60C140 40 250 20 400 55V160H0z"/></svg>
      <p class="aqi">${aqi}</p><p class="aqi-name">${aqiName(aqi)}</p>
    </section>
    <section aria-label="Schadstoffe">
      <ul class="bars" aria-hidden="true">${bars}</ul>
      <div class="scale" aria-hidden="true"><i style="left:${Math.min(aqi, 100)}%"></i></div>
      <p class="hint">Europäischer Luftqualitätsindex: 0 ist sehr gut, ab 80 sehr schlecht.</p>
      <dl class="details single">
        ${row("Hauptschadstoff", main[2])}
        ${row("Kohlenmonoxid", amount(c.carbon_monoxide))}
        ${AIR.map(([key, , name]) => row(name, amount(c[key]))).join("")}
      </dl>
    </section>${CREDIT_AIR}`;
}

/* ---------- Pollen ---------- */
const POLLEN = [
  ["alder", "Erle"], ["birch", "Birke"], ["grass", "Gräser"],
  ["mugwort", "Beifuß"], ["olive", "Olive"], ["ragweed", "Ambrosia"],
];
function pollenPage(data) {
  const values = POLLEN.map(([key, name]) => [name, data.current[`${key}_pollen`]]);
  if (!values.some(([, v]) => has(v)))
    return emptyPage("Für diesen Ort gibt es gerade keine Pollendaten. Es gibt sie nur in Europa und nur während der Pollensaison.");
  const [name, top] = values.filter(([, v]) => has(v)).reduce((a, b) => (b[1] > a[1] ? b : a));
  return `<section class="air-top" aria-label="Pollen">
      ${placeTitle()}
      <p class="aqi">${Math.round(top)}</p>
      <p class="aqi-name">${top >= 0.5 ? `Pollen/m³, am meisten ${name}` : "Kein Pollenflug"}</p>
    </section>
    <dl class="details single">${values
      .map(([n, v]) => row(n, show(v, (x) => (x < 0.5 ? "Keine" : `${Math.round(x)} <small>Pollen/m³</small>`))))
      .join("")}</dl>${CREDIT_AIR}`;
}

/* ---------- Kleidung: einfache Regeln nach gefühlter Temperatur in °C ---------- */
function outfit(feels) {
  if (feels >= 20) return { icon: "tee", top: "T-Shirt", length: "Kurz", weight: "Leicht", jacket: "Nicht nötig" };
  if (feels >= 14) return { icon: "longsleeve", top: "Langarmshirt", length: "Lang", weight: "Leicht", jacket: "Leichte Jacke" };
  if (feels >= 8) return { icon: "longsleeve", top: "Pullover", length: "Lang", weight: "Mittel", jacket: "Empfohlen" };
  if (feels >= 0) return { icon: "sweater", top: "Rollkragenpullover", length: "Lang", weight: "Schwer", jacket: "Warme Jacke" };
  return { icon: "sweater", top: "Rollkragenpullover mit Thermounterwäsche", length: "Lang", weight: "Schwer", jacket: "Winterjacke" };
}
function clothesPage(data) {
  const feels = data.current.apparent_temperature;
  const o = outfit(feels);
  const h = data.hourly;
  const start = currentHourIndex(data);
  const next = (key) => Math.max(...h[key].slice(start, start + 12).map((v) => v ?? 0));
  const extras = [];
  if (feels < 3) extras.push("Haube und Handschuhe");
  if (next("precipitation_probability") >= 40) extras.push("Regenschirm");
  if (next("uv_index") >= 3) extras.push("Sonnenschutz");
  const item = (label, t) =>
    `<li><span>${label}</span>${icon(outfit(t).icon)}<span class="sr">${outfit(t).top}, gefühlt</span><span>${deg(t)}</span></li>`;
  const hours = [1, 2, 3, 4, 5, 6].map((n) => item(clock(h.time[start + n], true), h.apparent_temperature[start + n])).join("");
  const d = data.daily;
  const days = [0, 1, 2, 3, 4, 5].map((i) => item(weekday(d.time[i]), d.apparent_temperature_max[i])).join("");
  return `${stickyBar(`Gefühlt ${deg(feels)}`)}
    <section class="clothes-top" aria-label="Empfehlung">
      ${placeTitle()}${icon(o.icon, "huge")}<p class="condition">Gefühlt ${deg(feels)}</p>
    </section>
    <dl class="details single">
      ${row("Oberteil", o.top)}${row("Länge", o.length)}${row("Dicke", o.weight)}
      ${row("Jacke", o.jacket)}${row("Dazu", extras.join(", ") || "Nichts weiter")}
    </dl>
    <h2 class="mini">Nächste Stunden</h2><ul class="six">${hours}</ul>
    <h2 class="mini">Nächste Tage, wärmste Zeit</h2><ul class="six">${days}</ul>${CREDIT_WEATHER}`;
}

/* ---------- Menü und Einstellungen ---------- */
const MENU = [
  ["einstellungen", "Einstellungen"], ["vorhersage", "Vorhersage"], ["luft", "Luftqualität"],
  ["pollen", "Pollenindex"], ["kleidung", "Kleidungsvorschläge"],
];
const menuLinks = (current) =>
  MENU.map(([id, name]) => `<li><a href="#${id}" ${id === current ? 'aria-current="page"' : ""}>${name}</a></li>`).join("");

const head = (title) => `<h1 class="title" tabindex="-1">${title}</h1>`;
const closeBar = (to = "einstellungen") =>
  `<a class="close" href="#${to}"><span>Schließen</span><span class="round">${icon("check")}</span></a>`;
const settingsLink = (href, ic, name) => `<li><a href="${href}">${icon(ic)}<span>${name}</span></a></li>`;

function settingsPage() {
  return `${head("Einstellungen")}<ul class="list">
    ${settingsLink("#standorte", "pin", "Standorte")}
    ${settingsLink("#erscheinungsbild", "palette", "Erscheinungsbild")}
    ${settingsLink("#layout", "layout", "Wetter-Layout")}
    ${settingsLink("#einheit", "ruler", "Einheit")}
    ${settingsLink("#ortung", "locate", "Ortungsdienste")}
  </ul><hr><ul class="list">
    ${settingsLink("impressum.html", "info", "Impressum")}
    ${settingsLink("datenschutz.html", "info", "Datenschutz")}
  </ul>`;
}

function radios(name, options, legend, hideLegend = false) {
  return `<fieldset class="radios"><legend class="${hideLegend ? "sr" : ""}">${legend}</legend>${options
    .map(
      ([value, label]) =>
        `<label><input type="radio" name="${name}" value="${value}" ${state[name] === value ? "checked" : ""}><span class="radio">${icon("check")}</span><span class="label">${label}</span></label>`,
    )
    .join("")}</fieldset>`;
}
const swatch = (a, b, name) => `<span class="swatch" style="--a:${a};--b:${b}"></span>${name}`;
const appearancePage = () =>
  head("Erscheinungsbild") +
  radios("theme", [
    ["system", "System"], ["system-black", "System (Tiefschwarz)"],
    ["light", swatch("#f9f9f9", "#222222", "Hell")], ["dark", swatch("#222222", "#f9f9f9", "Dunkel")],
    ["black", swatch("#000000", "#888888", "Schwarz")], ["cream", swatch("#f3efe0", "#7f0019", "Creme")],
    ["navy", swatch("#001f3f", "#b6daf6", "Nachtblau")],
  ], "Erscheinungsbild", true) + closeBar();
const layoutPage = () =>
  head("Wetter-Layout") +
  radios("layout", [["modern", "Modern"], ["klassisch", "Klassisch"]], "Wetter-Layout", true) + closeBar();
const unitPage = () =>
  head("Einheit") +
  radios("temp", [["c", "Celsius °C"], ["f", "Fahrenheit °F"]], "Temperatur") +
  radios("clock", [["24", "24-Stunden-Format"], ["12", "12-Stunden-Format"]], "Uhrzeit") +
  radios("measure", [["metrisch", "Metrisch"], ["imperial", "Imperial"]], "Maße") + closeBar();

function placesPage() {
  const list = state.places
    .map((p, i) => {
      const on = p.id === activePlace().id;
      const n = esc(p.name);
      return `<li class="${on ? "on" : ""}">
        <button type="button" class="pick" data-pick="${esc(p.id)}" ${on ? 'aria-current="true"' : ""}><b>${n}</b><span>${esc(p.region)}${on ? " · ausgewählt" : ""}</span></button>
        <span class="tools">
          ${i ? `<button type="button" data-up="${i}" aria-label="${n} nach oben">${icon("up")}</button>` : ""}
          ${i < state.places.length - 1 ? `<button type="button" data-up="${i + 1}" aria-label="${n} nach unten">${icon("down")}</button>` : ""}
          ${state.places.length > 1 ? `<button type="button" data-del="${i}" aria-label="${n} entfernen">${icon("trash")}</button>` : ""}
        </span></li>`;
    })
    .join("");
  return `${head("Standorte")}
    <form class="search" role="search"><label for="q">Stadt suchen</label>
      <div>${icon("search")}<input id="q" type="search" autocomplete="off" minlength="2" required><button type="submit">Suchen</button></div>
    </form>
    <div class="results" aria-live="polite"></div>
    <ul class="places">${list}</ul>${closeBar("vorhersage")}`;
}

function geoPage() {
  const on = state.places.some((p) => p.id === HERE);
  return `${head("Ortungsdienste")}
    <fieldset class="radios"><legend class="sr">Ortungsdienste</legend>
      <label><input type="radio" name="geo" value="on" ${on ? "checked" : ""}><span class="radio">${icon("check")}</span><span class="label">Standort aktiviert</span></label>
      <label><input type="radio" name="geo" value="off" ${on ? "" : "checked"}><span class="radio">${icon("check")}</span><span class="label">Standort deaktiviert</span></label>
    </fieldset>
    <p class="note">Dein Standort wird auf etwa einen Kilometer gerundet, in diesem Browser gespeichert und an Open-Meteo gesendet, um das Wetter abzurufen.</p>
    <p class="error" role="alert"></p>${closeBar()}`;
}

function bindSettings(root, route) {
  root.querySelectorAll("input[type=radio]:not([name=geo])").forEach((el) =>
    el.addEventListener("change", () => {
      state[el.name] = el.value;
      save();
      if (el.name === "theme") applyTheme(el.value);
    }),
  );
  if (route === "ortung") bindGeo(root);
  if (route === "standorte") bindPlaces(root);
}

function addPlace(place) {
  const at = state.places.findIndex((p) => p.id === place.id);
  if (at >= 0) state.places[at] = place;
  else state.places.push(place);
  state.active = place.id;
  save();
}
function removePlace(i) {
  const [gone] = state.places.splice(i, 1);
  if (state.active === gone.id) state.active = state.places[0].id;
  save();
}

function bindGeo(root) {
  const error = root.querySelector(".error");
  const [on, off] = root.querySelectorAll("[name=geo]");
  const fail = (text) => {
    off.checked = true;
    error.textContent = text;
  };
  on.addEventListener("change", () => {
    error.textContent = "";
    if (!navigator.geolocation) return fail("Dieser Browser kann den Standort nicht bestimmen.");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!on.checked) return;
        addPlace({
          id: HERE,
          name: "Mein Standort",
          region: "Vom Gerät bestimmt",
          lat: Number(coords.latitude.toFixed(2)),
          lon: Number(coords.longitude.toFixed(2)),
        });
        if (currentRoute() === "ortung") location.hash = "vorhersage";
      },
      (e) =>
        fail(
          e.code === 1
            ? "Der Zugriff auf den Standort ist blockiert. Du kannst ihn in den Einstellungen des Browsers erlauben oder den Ort suchen."
            : "Der Standort konnte nicht bestimmt werden. Versuche es noch einmal oder suche den Ort.",
        ),
      { timeout: 15000, maximumAge: 600000 },
    );
  });
  off.addEventListener("change", () => {
    const i = state.places.findIndex((p) => p.id === HERE);
    if (i < 0) return;
    if (state.places.length === 1) state.places.push(...DEFAULTS.places);
    removePlace(i);
  });
}

function bindPlaces(root) {
  const results = root.querySelector(".results");
  let found = [];
  root.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = e.target.querySelector("button");
    button.disabled = true;
    results.innerHTML = "<p>Suche läuft …</p>";
    try {
      found = await api.search(root.querySelector("#q").value.trim());
      results.innerHTML = found.length
        ? `<ul>${found.map((p, i) => `<li><button type="button" data-add="${i}"><b>${esc(p.name)}</b><span>${esc(p.region)}</span></button></li>`).join("")}</ul>`
        : "<p>Kein Ort gefunden. Prüfe die Schreibweise.</p>";
    } catch (err) {
      results.innerHTML = `<p>${errorText(err)}</p>`;
    }
    button.disabled = false;
  });
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { add, pick, up, del } = b.dataset;
    if (add) addPlace(found[add]);
    if (pick) {
      state.active = pick;
      save();
    }
    if (add || pick) location.hash = "vorhersage";
    if (up) {
      const i = Number(up);
      [state.places[i - 1], state.places[i]] = [state.places[i], state.places[i - 1]];
      save();
      render();
    }
    if (del) {
      removePlace(Number(del));
      render();
    }
  });
}

/* ---------- Seitenwechsel ---------- */
const emptyPage = (text) => `<section class="empty">${placeTitle()}<p>${text}</p></section>`;
const errorText = (err) =>
  !navigator.onLine ? "Du bist offline. Sobald du wieder Internet hast, versuche es noch einmal."
  : err.message === "HTTP 429" ? "Open-Meteo bekommt gerade zu viele Anfragen aus deinem Netz. Versuche es später noch einmal."
  : err.name === "TimeoutError" ? "Open-Meteo antwortet gerade nicht. Versuche es in ein paar Minuten noch einmal."
  : "Die Daten konnten nicht geladen werden. Versuche es noch einmal.";

const DATA_PAGES = {
  vorhersage: ["Vorhersage", (p) => api.forecast(p), forecastPage],
  luft: ["Luftqualität", (p) => api.air(p), airPage],
  pollen: ["Pollenindex", (p) => api.air(p), pollenPage],
  kleidung: ["Kleidungsvorschläge", (p) => api.forecast(p), clothesPage],
};
const STATIC_PAGES = {
  menu: ["Menü", () => `<h1 class="sr" tabindex="-1">Menü</h1><nav class="menu" aria-label="Seiten"><ul>${menuLinks(lastPage)}</ul></nav>`],
  einstellungen: ["Einstellungen", settingsPage],
  standorte: ["Standorte", placesPage],
  erscheinungsbild: ["Erscheinungsbild", appearancePage],
  layout: ["Wetter-Layout", layoutPage],
  einheit: ["Einheit", unitPage],
  ortung: ["Ortungsdienste", geoPage],
};

const main = document.querySelector("main");
let lastPage = "vorhersage";
let run = 0;
const currentRoute = () => {
  const r = location.hash.slice(1);
  return DATA_PAGES[r] || STATIC_PAGES[r] ? r : "vorhersage";
};

async function render({ keepScroll = false } = {}) {
  const route = currentRoute();
  const mine = ++run;
  const isData = route in DATA_PAGES;
  if (isData) lastPage = route;
  document.body.dataset.kind = isData ? "data" : route === "menu" ? "menu" : "settings";
  document.querySelector(".side ul").innerHTML = menuLinks(isData ? route : "einstellungen");
  document.title = `${(DATA_PAGES[route] || STATIC_PAGES[route])[0]} – Wetter`;
  // Jede Ansicht bekommt ein frisches Element, damit keine alten Klick-Handler übrig bleiben.
  const view = document.createElement("div");
  view.className = `view view-${route}`;

  if (!isData) {
    view.innerHTML = STATIC_PAGES[route][1]();
    main.replaceChildren(view);
    bindSettings(view, route);
    return;
  }
  const [, load, page] = DATA_PAGES[route];
  if (!keepScroll) {
    view.innerHTML = `<section class="empty" aria-busy="true">${placeTitle()}<p role="status">Daten werden geladen …</p></section>`;
    main.replaceChildren(view);
  }
  try {
    const data = await load(activePlace());
    if (mine !== run) return;
    view.innerHTML = page(data);
    main.replaceChildren(view);
    if (route === "vorhersage" && state.layout === "modern") bindModern(view, data);
    watchHeader(view);
  } catch (err) {
    if (mine !== run || keepScroll) return;
    console.error(err);
    view.innerHTML = `<section class="empty">${placeTitle()}<p role="alert">${errorText(err)}</p><button type="button" class="retry">Noch einmal versuchen</button></section>`;
    view.querySelector(".retry").addEventListener("click", () => render());
  }
}

// Die schmale Kopfzeile erscheint, sobald der Ortsname aus dem Bild gescrollt ist.
let observer;
function watchHeader(view) {
  observer?.disconnect();
  const bar = view.querySelector(".sticky-bar");
  if (!bar) return;
  observer = new IntersectionObserver(([e]) => bar.classList.toggle("show", !e.isIntersecting));
  observer.observe(view.querySelector(".place"));
}

addEventListener("hashchange", async () => {
  await render();
  scrollTo(0, 0);
  main.querySelector("h1")?.focus({ preventScroll: true });
});
document.querySelector(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  main.querySelector("h1")?.focus();
});
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (currentRoute() in DATA_PAGES && Date.now() - hiddenAt > CACHE_MINUTES * 60000) render({ keepScroll: true });
});
render();
