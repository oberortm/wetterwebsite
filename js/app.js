/* ---------- Einstellungen und Orte ---------- */
const DEFAULTS = {
  theme: "light",
  layout: "klassisch",
  temp: "c",
  clock: "24",
  measure: "metrisch",
  // Bausteine im Layout "Benutzerdefiniert"
  showHours: true,
  showDays: true,
  showDetails: true,
  image: "",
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
const MODELS = {
  best_match: "Automatisch (Open-Meteo)",
  geosphere_seamless: "GeoSphere Austria",
  icon_seamless: "DWD ICON",
  ecmwf_ifs025: "ECMWF IFS",
  gfs_seamless: "NOAA GFS",
};
const modelOf = (place) => (MODELS[place.model] ? place.model : "best_match");

/* ---------- Formatierung ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Punkt als Dezimalzeichen, wie im Design.
const nf = (n, digits = 0) => n.toFixed(digits);
const has = (n) => n !== null && n !== undefined;
const show = (n, fn) => (has(n) ? fn(n) : "Keine Daten");
// "+ 0" macht aus -0 eine 0.
const deg = (c) => `${Math.round(state.temp === "f" ? c * 1.8 + 32 : c) + 0}°`.replace("-", "−");
const degUnit = (c) => deg(c) + (state.temp === "f" ? "F" : "C");
const metric = () => state.measure === "metrisch";
const speed = (ms) => (metric() ? `${nf(ms, 1)} m/s` : `${nf(ms * 2.23694, 1)} mph`);
const rain = (mm) => (metric() ? `${nf(mm, 2)} mm` : `${nf(mm / 25.4, 2)} in`);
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
const month = (iso) => `${fmt(iso, { month: "short" }).replace(".", "").replace("Jän", "Jan").slice(0, 3)}.`;
const dateTime = (iso) => `${weekday(iso)}, ${month(iso)} ${Number(iso.slice(8, 10))} ${clock(iso)}`;
const dayMonth = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}`;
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
const stickyBar = (right, upper = false) =>
  `<div class="sticky-bar" aria-hidden="true"><span class="${upper ? "upper" : ""}">${esc(activePlace().name)}</span><span>${right}</span></div>`;
const LICENSE = '<a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>';
const CREDIT_WEATHER = `<p class="credit"><a href="https://open-meteo.com/">Wetterdaten von Open-Meteo.com</a><small>${LICENSE}, Werte gerundet</small></p>`;
const CREDIT_AIR = `<p class="credit"><a href="https://ads.atmosphere.copernicus.eu/">Copernicus Atmosphere Monitoring Service</a><small>CAMS ENSEMBLE über <a href="https://open-meteo.com/">Open-Meteo.com</a>, ${LICENSE}, umgerechnet</small></p>`;
const CREDIT_WARN = `<p class="credit"><a href="https://warnungen.zamg.at/">GeoSphere Austria</a><small>${LICENSE}</small></p>`;
const percent = (v) => (has(v) ? `${v}<small>%</small>` : "–");
const longDay = (iso) => fmt(iso, { weekday: "long" });
const hourInfo = (h, i) => [
  `Temperatur ${deg(h.temperature_2m[i])}, gefühlt ${deg(h.apparent_temperature[i])}`,
  has(h.precipitation_probability[i]) && `Niederschlag zu ${h.precipitation_probability[i]}% wahrscheinlich`,
  has(h.relative_humidity_2m?.[i]) && `Luftfeuchte ${h.relative_humidity_2m[i]}%`,
];

/* ---------- Vorhersage ---------- */
function forecastPage(data) {
  if (state.layout === "modern") return modernTop(data) + detailsList(data) + CREDIT_WEATHER;
  const custom = state.layout === "eigen";
  const c = data.current;
  return `${stickyBar(dateTime(localNow(data)))}
    <section class="now" aria-label="Aktuell">
      ${placeTitle()}
      <p class="big-temp">${deg(c.temperature_2m)}</p>
      <p class="condition">${weather(c.weather_code, c.is_day).text}</p>
    </section>
    ${!custom || state.showHours ? hoursList(data) : ""}
    ${!custom || state.showDays ? daysList(data) : ""}
    ${!custom || state.showDetails ? detailsList(data) : ""}
    ${CREDIT_WEATHER}`;
}

function hoursList(data) {
  const h = data.hourly;
  const start = currentHourIndex(data) + 1;
  const items = h.time
    .slice(start, start + 24)
    .map((time, n) => {
      const i = start + n;
      const w = weather(h.weather_code[i], h.is_day[i]);
      return `<li><span>${clock(time, true)}</span>${info(`${clock(time)}, ${w.text}`, hourInfo(h, i), `${icon(w.icon)}<span class="sr">${w.text}, mehr Infos</span>`)}<span class="sr">Niederschlag</span><b>${percent(h.precipitation_probability[i])}</b></li>`;
    })
    .join("");
  return `<ul class="hours" tabindex="0" aria-label="Nächste 24 Stunden, Niederschlag">${items}</ul>`;
}

function daysList(data) {
  const d = data.daily;
  const items = d.time
    .map((day, i) => {
      const w = weather(d.weather_code[i]);
      const lines = [
        `Tiefstwert ${deg(d.temperature_2m_min[i])}, gefühlt ${deg(d.apparent_temperature_min[i])}`,
        `Höchstwert ${deg(d.temperature_2m_max[i])}, gefühlt ${deg(d.apparent_temperature_max[i])}`,
        `Sonne von ${clock(d.sunrise[i])} bis ${clock(d.sunset[i])}`,
      ];
      return `<li><span>${weekday(day)}</span>${info(`${longDay(day)}, ${w.text}`, lines, `${icon(w.icon)}<span class="sr">${w.text}, mehr Infos</span>`)}<span class="range"><span class="low">${deg(d.temperature_2m_min[i])}</span> / ${deg(d.temperature_2m_max[i])}</span></li>`;
    })
    .join("");
  return `<ul class="days" aria-label="Nächste 7 Tage">${items}</ul>`;
}

function detailsList(data) {
  const c = data.current;
  const i = currentHourIndex(data);
  const h = data.hourly;
  return `<dl class="details">
    ${row("Zeit", dateTime(localNow(data)))}
    ${row("Wetter", weather(c.weather_code, c.is_day).text)}
    ${row("Temperatur", degUnit(c.temperature_2m))}
    ${row("Gefühlt", degUnit(c.apparent_temperature))}
    ${row("Niederschlag", show(h.precipitation_probability[i], (v) => `${v}%`))}
    ${row("Regen", rain(c.precipitation))}
    ${row("Luftfeuchte", `${c.relative_humidity_2m}%`)}
    ${row("UV-Index", show(h.uv_index[i], (v) => `${Math.round(v)} (${uvName(Math.round(v))})`))}
    ${row("Bewölkung", `${c.cloud_cover}%`)}
    ${row("Wind", speed(c.wind_speed_10m))}
    ${row("Böen", speed(c.wind_gusts_10m))}
    ${row("Windrichtung", `${c.wind_direction_10m}° / ${windName(c.wind_direction_10m)}`)}
    ${row("Sichtweite", show(h.visibility[i], distance))}
    ${row("Meeresdruck", `${nf(c.pressure_msl)} hPa`)}
    ${row("Sonnenaufgang", clock(data.daily.sunrise[0]))}
    ${row("Sonnenuntergang", clock(data.daily.sunset[0]))}
  </dl>`;
}

/* Modernes Layout. Die gewählte Stunde steht immer in der Mitte, Striche und Symbole
   schieben sich darunter durch. Ziehen, Klicken und Pfeiltasten wählen die Stunde. */
const HOURS = 48;
const TICK = 41; // Abstand der Striche in px
const SLIDE = 103; // Abstand der Symbole
const STEP = 25.4; // Breite einer Stunde in der Kurve
const CURVE_HEIGHT = 140;

function modernTop(data) {
  const start = currentHourIndex(data);
  const h = data.hourly;
  const range = [...Array(HOURS).keys()];
  const label = (n) => {
    if (n % 3) return "";
    const time = h.time[start + n];
    const newDay = n && Number(time.slice(11, 13)) < 3;
    return `<span>${n ? (newDay ? `${dayMonth(time)} ` : "") + clock(time) : "JETZT"}</span>`;
  };
  const slides = range
    .map((n) => {
      const i = start + n;
      const w = weather(h.weather_code[i], h.is_day[i]);
      const p = h.precipitation_probability[i];
      return `<button type="button" tabindex="-1" data-hour="${n}" data-title="${clock(h.time[i])}, ${w.text}" data-lines="${hourInfo(h, i).filter(Boolean).join("\n")}" style="left:${n * SLIDE}px">
        <span class="when">${n ? clock(h.time[i]) : "JETZT"}</span>${icon(w.icon)}<span class="sr">${w.text}, Niederschlag</span>
        <span class="chance"><i style="height:${5 + (p || 0) * 0.33}px"></i>${percent(p)}</span></button>`;
    })
    .join("");
  const ticks = range.map((n) => `<li class="${n % 3 ? "" : "major"}" style="left:${n * TICK}px"><i></i>${label(n)}</li>`).join("");
  return `<section class="modern" aria-label="Stundenverlauf">
      ${placeTitle('<p class="modern-date"></p>')}
      <div class="hero"></div>
      <div class="slides"><div>${slides}</div></div>
      <div class="ticks" role="slider" tabindex="0" aria-label="Stunde wählen" aria-valuemin="0" aria-valuemax="${HOURS - 1}"><ul>${ticks}</ul></div>
      <div class="pair"></div>
      <div class="curve" aria-hidden="true"><div>
        <svg width="${HOURS * STEP}" height="${CURVE_HEIGHT}"><path/></svg><span class="dot"></span></div><span class="tip"></span>
      </div>
    </section>`;
}

function bindModern(root, data) {
  const start = currentHourIndex(data);
  const h = data.hourly;
  const c = data.current;
  const $ = (s) => root.querySelector(s);
  const section = $(".modern");
  const temps = h.temperature_2m.slice(start, start + HOURS).map((t) => Number(deg(t).replace("−", "-").replace("°", "")));
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const y = (n) => CURVE_HEIGHT - 4 - ((temps[n] - min) / (max - min || 1)) * (CURVE_HEIGHT - 8);
  let line = `M0 ${y(0)}`;
  for (let n = 1; n < HOURS; n++) {
    const x = n * STEP;
    line += `C${x - STEP * 0.6} ${y(n - 1)} ${x - STEP * 0.4} ${y(n)} ${x} ${y(n)}`;
  }
  $(".curve path").setAttribute("d", line);
  const slides = [...root.querySelectorAll(".slides button")];
  const ticks = [...root.querySelectorAll(".ticks li")];
  let hour = 0;

  function select(n) {
    hour = Math.max(0, Math.min(HOURS - 1, n));
    const i = start + hour;
    const w = hour ? weather(h.weather_code[i], h.is_day[i]) : weather(c.weather_code, c.is_day);
    section.classList.toggle("is-now", hour === 0);
    $(".modern-date").textContent = `${dayMonth(h.time[i])}, ${weekday(h.time[i]).slice(0, 2).toUpperCase()}`;
    const nowLines = [
      `Temperatur ${deg(c.temperature_2m)}, gefühlt ${deg(c.apparent_temperature)}`,
      `Bewölkung ${c.cloud_cover}%, Wind ${speed(c.wind_speed_10m)}`,
    ];
    $(".hero").innerHTML = `${info(`Jetzt, ${w.text}`, nowLines, `${icon(w.icon)}<span class="sr">${w.text}, mehr Infos</span>`)}<p>${deg(c.temperature_2m)}</p>`;
    const humidity = "So viel Wasserdampf enthält die Luft, verglichen mit dem Höchstwert bei dieser Temperatur.";
    const chance = "So wahrscheinlich regnet oder schneit es in dieser Stunde.";
    $(".pair").innerHTML = `<p>${info("Luftfeuchte", [humidity], `${icon("drop")}<span class="sr">Luftfeuchte, mehr Infos</span>`)}<span>${percent(c.relative_humidity_2m)}</span></p>
      <p>${info("Niederschlag", [chance], `${icon("umbrella")}<span class="sr">Niederschlag, mehr Infos</span>`)}<span>${percent(h.precipitation_probability[i])}</span></p>`;
    $(".slides div").style.transform = `translateX(${-hour * SLIDE}px)`;
    $(".ticks ul").style.transform = `translateX(${-hour * TICK}px)`;
    slides.forEach((el, k) => el.classList.toggle("on", k === hour));
    ticks.forEach((el, k) => el.classList.toggle("on", k === hour));
    // Die Kurve steht zuerst still und schiebt sich erst mit, wenn der Punkt rechts ankommt.
    const width = $(".curve").clientWidth;
    const shift = Math.min(-4, width * 0.69 - hour * STEP);
    $(".curve div").style.transform = `translateX(${shift}px)`;
    $(".dot").style.translate = `${hour * STEP}px ${y(hour)}px`;
    const tip = $(".tip");
    tip.innerHTML = `<b>${temps[hour]}</b><sup>°</sup><br>${clock(h.time[i])}`.replace("-", "−");
    tip.style.translate = `${Math.max(47, Math.min(width - 88, shift + hour * STEP - 36))}px ${y(hour) - 78}px`;
    const slider = $(".ticks");
    slider.setAttribute("aria-valuenow", hour);
    slider.setAttribute("aria-valuetext", `${hour ? clock(h.time[i]) : "Jetzt"}, ${hour ? deg(h.temperature_2m[i]) : deg(c.temperature_2m)}, ${w.text}`);
  }

  $(".ticks").addEventListener("keydown", (e) => {
    if (e.key === "Enter") return openPopup(hour ? slides[hour] : $(".hero .info"));
    const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6, Home: -HOURS, End: HOURS }[e.key];
    if (!move) return;
    e.preventDefault();
    select(hour + move);
  });

  let drag = null;
  section.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("a")) return;
    drag = { x: e.clientX, hour, moved: false, size: e.target.closest(".slides") ? SLIDE : TICK, sign: 1 };
    if (e.target.closest(".curve")) Object.assign(drag, { size: STEP, sign: -1 });
  });
  section.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) section.setPointerCapture(e.pointerId);
    drag.moved = true;
    const n = drag.hour - Math.round((dx / drag.size) * drag.sign);
    if (n !== hour) select(n);
  });
  section.addEventListener("pointerup", (e) => {
    const wasDrag = drag?.moved;
    drag = null;
    if (wasDrag) return;
    const slide = e.target.closest("[data-hour]");
    if (slide) {
      const n = Number(slide.dataset.hour);
      if (n !== hour) select(n);
      else setTimeout(() => openPopup(slide)); // erst nach dem Klick, sonst schließt er das Fenster wieder
      return;
    }
    const box = $(".ticks").getBoundingClientRect();
    if (e.target.closest(".ticks")) select(hour + Math.round((e.clientX - box.left - box.width / 2) / TICK));
  });
  section.addEventListener("pointercancel", () => (drag = null));
  select(0);
}

/* ---------- Luftqualität ---------- */
// µg/m³ in ppb bei 20 °C: Molvolumen 24.055 l geteilt durch die Molmasse.
const ppb = (mass) => (v) => (v * 24.055) / mass;
const AIR = [
  ["carbon_monoxide", "CO", "Kohlenmonoxid", (v) => ppb(28.01)(v) / 1000, "ppm", 2],
  ["nitrogen_dioxide", "NO<sub>2</sub>", "Stickstoffdioxid", ppb(46.01), "ppb"],
  ["ozone", "O<sub>3</sub>", "Ozon", ppb(48), "ppb"],
  ["pm10", "PM<sub>10</sub>", "Partikel", (v) => v, "µg/m³"],
  ["pm2_5", "PM<sub>2.5</sub>", "Feinstaub", (v) => v, "µg/m³"],
  ["sulphur_dioxide", "SO<sub>2</sub>", "Schwefeldioxid", ppb(64.07), "ppb"],
];
const aqiName = (v) =>
  v <= 20 ? "Gute Luftqualität"
  : v <= 40 ? "Ordentliche Luftqualität"
  : v <= 60 ? "Mäßige Luftqualität"
  : v <= 80 ? "Schlechte Luftqualität"
  : v <= 100 ? "Sehr schlechte Luftqualität"
  : "Extrem schlechte Luftqualität";
// Drei Wellen, die unabhängig voneinander hin und her treiben. Jede ist drei Wellenlängen breit.
const wave = (crest, trough, start) => {
  let d = `M${start} ${crest}`;
  for (let half = 0, y = crest; half < 6; half++) {
    const next = y === crest ? trough : crest;
    d += `c146 0 256 ${next - y} 402 ${next - y}`;
    y = next;
  }
  return `<path d="${d}V200H${start}z"/>`;
};
const WAVES = `<svg class="waves" viewBox="0 0 402 200" preserveAspectRatio="none" aria-hidden="true">${
  wave(0, 110, -1390)}${wave(24, 63, -1300)}${wave(14, 80, -1590)}</svg>`;

function airPage(data) {
  const c = data.current;
  if (!has(c.european_aqi)) return emptyPage("Für diesen Ort gibt es keine Daten zur Luftqualität.");
  const aqi = Math.round(c.european_aqi);
  // Für Kohlenmonoxid gibt es keinen Teilindex: Balken nach dem EU-Grenzwert von 10 mg/m³.
  const index = (key) => (key === "carbon_monoxide" ? (c[key] ?? 0) / 100 : (c[`european_aqi_${key}`] ?? 0));
  const main = AIR.slice(1).reduce((a, b) => (index(b[0]) > index(a[0]) ? b : a));
  const bars = AIR.map(([key, short, name, convert, unit, digits], i) => {
    const v = index(key);
    const x = has(c[key]) && convert(c[key]);
    const lines = [
      has(c[key]) ? `${nf(x, digits ?? (x < 10 ? 1 : 0))} ${unit}${key === "carbon_monoxide" ? "" : `, Index ${Math.round(v)}`}` : "Keine Daten",
      AIR_INFO[key],
    ];
    const bar = `<span class="bar"><i class="${v > 40 ? "warn" : ""}" style="height:${Math.min(Math.max(v, 2), 100)}%"></i></span>`;
    return `<li style="--i:${i}">${info(name, lines, `${bar}<span aria-hidden="true">${short}</span><span class="sr">${name}, mehr Infos</span>`)}</li>`;
  }).join("");
  const rows = AIR.map(([key, , name, convert, unit, digits]) =>
    row(name, show(c[key], (v) => {
      const x = convert(v);
      return `${nf(x, digits ?? (x < 10 ? 1 : 0))} <small>${unit}</small>`;
    })),
  ).join("");
  return `${stickyBar(`${aqi} <small>${aqiName(aqi)}</small>`, true)}
    <section class="air-top" aria-label="Europäischer Luftqualitätsindex, niedriger ist besser">
      ${placeTitle()}${WAVES}<p class="aqi">${aqi}</p><p class="aqi-name">${aqiName(aqi)}</p>
    </section>
    <ul class="bars" aria-label="Schadstoffe">${bars}</ul>
    <div class="scale" aria-hidden="true"><i style="left:${Math.min(aqi, 100)}%"></i></div>
    <dl class="details">${row("Hauptschadstoff", main[2])}${rows}</dl>${CREDIT_AIR}`;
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
  return `<section class="air-top pollen" aria-label="Pollen">
      ${placeTitle()}${WAVES}<p class="aqi">${Math.round(top)}</p>
      <p class="aqi-name">${top >= 0.5 ? `Am meisten: ${name}` : "Kein Pollenflug"}</p>
    </section>
    <dl class="details">${values
      .map(([n, v]) => row(n, show(v, (x) => (x < 0.5 ? "Keine" : `${Math.round(x)} <small>Pollen/m³</small>`))))
      .join("")}</dl>${CREDIT_AIR}`;
}

/* ---------- Kleidung ---------- */
// Einfache Regeln nach gefühlter Temperatur in °C, erste passende Zeile gilt.
const OUTFITS = [
  { from: 22, icon: "tee", top: "T-Shirt", length: "Kurz", weight: "Leicht", fabric: ["cotton", "linen"] },
  { from: 16, icon: "longsleeve", top: "Langarmshirt", length: "Lang", weight: "Leicht", fabric: ["cotton"] },
  { from: 10, icon: "longsleeve", top: "Pullover", length: "Lang", weight: "Mittel", fabric: ["cotton", "yarn"], coat: { weight: "Leicht", fabric: ["cotton"] } },
  { from: 7, icon: "sweater", top: "Rollkragenpullover", length: "Lang", weight: "Mittel", fabric: ["wool", "yarn"], coat: { weight: "Mittel", fabric: ["wool"] } },
  { from: -99, icon: "sweater", top: "Rollkragenpullover mit Thermounterwäsche", length: "Lang", weight: "Schwer", fabric: ["wool", "fleece", "yarn"], coat: { weight: "Schwer", fabric: ["feathers", "wool"] } },
];
const FABRICS = { cotton: "Baumwolle", linen: "Leinen", wool: "Wolle", fleece: "Fleece", yarn: "Strick", feathers: "Daunen" };
const outfit = (feels) => OUTFITS.find((o) => feels >= o.from);
const fabrics = (list) =>
  `<span class="fabrics">${list
    .map((f) => info(FABRICS[f], [FABRIC_INFO[f]], `${icon(f)}<span class="sr">${FABRICS[f]}, mehr Infos</span>`))
    .join("")}</span>`;
const outfitInfo = (t) => {
  const o = outfit(t);
  const names = (list) => list.map((f) => FABRICS[f]).join(", ");
  return [
    `Gefühlt ${deg(t)}`,
    `${o.length}, ${o.weight.toLowerCase()}: ${names(o.fabric)}`,
    o.coat ? `Jacke, ${o.coat.weight.toLowerCase()}: ${names(o.coat.fabric)}` : "Keine Jacke nötig",
  ];
};

function clothesPage(data) {
  const feels = data.current.apparent_temperature;
  const o = outfit(feels);
  const h = data.hourly;
  const start = currentHourIndex(data);
  const item = (label, t) =>
    `<li><span>${label}</span>${info(outfit(t).top, outfitInfo(t), `${icon(outfit(t).icon.replace("sweater", "sweaterSmall"))}<span class="sr">${outfit(t).top}, mehr Infos</span>`)}<span class="sr">Gefühlt</span><span>${deg(t)}</span></li>`;
  const hours = [1, 2, 3, 4, 5, 6].map((n) => item(clock(h.time[start + n], true), h.apparent_temperature[start + n])).join("");
  const d = data.daily;
  const days = [0, 1, 2]
    .map((i) => {
      const day = weekday(d.time[i])[0];
      return item(`${day}<i>.T</i>`, d.apparent_temperature_max[i]) + item(`${day}<i>.N</i>`, d.apparent_temperature_min[i]);
    })
    .join("");
  return `${stickyBar(dateTime(localNow(data)))}
    <section class="clothes-top" aria-label="Empfehlung">
      ${placeTitle()}${info(o.top, outfitInfo(feels), `${icon(o.icon, "huge")}<span class="sr">${o.top}, mehr Infos</span>`)}<p class="condition">Gefühlt ${deg(feels)}</p>
    </section>
    <dl class="details tight">
      ${row("Oberteil", `<span class="wrap">${o.top}</span>`)}${row("Länge", o.length)}${row("Dicke", o.weight)}${row("Material", fabrics(o.fabric))}
    </dl>
    <dl class="details tight last">
      ${row("Oberbekleidung", o.coat ? "Empfohlen" : "Nicht nötig")}
      ${o.coat ? row("Dicke", o.coat.weight) + row("Material", fabrics(o.coat.fabric)) : ""}
    </dl>
    <ul class="six" aria-label="Nächste Stunden">${hours}</ul>
    <ul class="six days-six" aria-label="Nächste Tage, T ist der Tag, N die Nacht">${days}</ul>${CREDIT_WEATHER}`;
}

/* ---------- Wetterwarnungen ---------- */
const plain = (text) => esc(text || "").replace(/\*\s*/g, "").split(/\r?\n/).filter(Boolean).map((t) => `<p>${t}</p>`).join("");
function warningsPage(data) {
  const list = data.properties.warnings.map((w) => w.properties);
  const now = new Date().toLocaleTimeString("sv-SE", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit" });
  const items = list
    .map((w) => `<details><summary>${esc(w.text)}</summary>${plain(w.meteotext)}${plain(w.auswirkungen)}${plain(w.empfehlungen)}</details>`)
    .join("");
  return `<section class="warnings" aria-label="Wetterwarnungen">
      ${placeTitle()}
      <p class="warn-count ${list.length ? "some" : ""}">${list.length}</p>
      <p class="warn-word">${list.length === 1 ? "Warnung" : "Warnungen"}</p>
      ${info(list.length ? "Aktive Warnungen" : "Keine aktiven Warnungen", ["GeoSphere Austria warnt in drei Stufen: Gelb ist die niedrigste, Orange die mittlere und Rot die höchste."], `${icon(list.length ? "bell" : "bellCheck")}<span class="sr">Mehr Infos zu den Warnstufen</span>`)}
    </section>
    ${list.length ? `<div class="warn-list">${items}</div>` : `<p class="warn-none"><span>Keine aktiven Warnungen</span><time>${clock(`2000-01-01T${now}`)}</time></p>`}
    ${CREDIT_WARN}`;
}

/* ---------- Wetterbilder ---------- */
function imagesPage() {
  const local = new Date();
  const iso = new Date(local - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const host = state.image ? new URL(state.image).host : "";
  return `<h1 class="sr" tabindex="-1">Wetterbilder</h1>
    <div class="frame"><i></i><i></i><i></i><i></i>${state.image ? `<img src="${esc(state.image)}" alt="Wetterbild von ${esc(host)}" referrerpolicy="no-referrer">` : "<p>Nicht konfiguriert</p>"}</div>
    <p class="frame-date">${dayMonth(iso)} ${clock(iso)}</p><div class="frame-mark" aria-hidden="true"></div>
    <p class="frame-info"><span>${esc(host) || "--"}</span><span>${host ? clock(iso) : "--"}</span></p>
    <a class="frame-settings" href="#bildquelle"><span>Einstellungen</span><span class="bubble">Wetterbilder einstellen</span>${icon("sliders")}</a>`;
}
function bindImage(root) {
  root.querySelector(".frame img")?.addEventListener("error", (e) => {
    e.target.outerHTML = "<p>Das Bild konnte nicht geladen werden</p>";
  });
}
/* ---------- Menü und Einstellungen ---------- */
const MENU = [
  ["einstellungen", "Einstellungen"], ["vorhersage", "Vorhersage"], ["luft", "Luftqualität"],
  ["pollen", "Pollenindex"], ["kleidung", "Kleidungsvorschläge"], ["warnungen", "Wetterwarnungen"],
  ["bilder", "Wetterbilder"], ["radar", "Radarkarten"],
];
const menuPage = () => `<h1 class="sr" tabindex="-1">Menü</h1><nav class="menu" aria-label="Seiten"><ul>${MENU.map(
  ([id, name], i) => `<li style="--i:${i}"><a href="#${id}" ${id === lastPage ? 'aria-current="page"' : ""}>${name}</a></li>`,
).join("")}</ul></nav>`;

const head = (title) => `<h1 class="title" tabindex="-1">${title}</h1>`;
const closeBar = (to = "einstellungen") =>
  `<a class="close" href="#${to}"><span>Schließen</span><span class="round">${icon("check")}</span></a>`;
const line = (href, ic, name) => `<li><a href="${href}">${icon(ic)}<span>${name}</span></a></li>`;

const settingsPage = () => `${head("Einstellungen")}<ul class="list">
    ${line("#standorte", "pinLine", "Standorte / Modelle")}
    ${line("#erscheinungsbild", "palette", "Erscheinungsbild")}
    ${line("#layout", "layout", "Wetter-Layout")}
    ${line("#einheit", "ruler", "Einheit")}
    ${line("#ortung", "locate", "Ortungsdienste")}
  </ul><hr><ul class="list">
    ${line("#fragen", "question", "Häufig gestellte Fragen")}
    ${line("https://github.com/oberortm/wetterwebsite/issues/new", "mail", "Feedback")}
    ${line("#ueber", "info", "Über")}
    ${line("impressum.html", "info", "Impressum")}
    ${line("datenschutz.html", "shield", "Datenschutz")}
  </ul>`;

const option = (type, name, value, label, on) =>
  `<label><input type="${type}" name="${name}" value="${value}" ${on ? "checked" : ""}><span class="radio">${icon("check")}</span><span class="label">${label}</span></label>`;
const radios = (name, options, legend, current = state[name]) =>
  `<fieldset class="radios radios-${name}"><legend class="sr">${legend}</legend>${options
    .map(([value, label]) => option("radio", name, value, label, current === value))
    .join("")}</fieldset>`;

const swatch = (a, b, name) => `<span class="swatch" style="--a:${a};--b:${b}"></span><span class="sr">${name}</span>`;
const appearancePage = () =>
  head("Erscheinungsbild") +
  radios("theme", [
    ["system", "System"], ["system-black", "System (Tiefschwarz)"],
    ["light", swatch("#f9f9f9", "#222222", "Hell")], ["dark", swatch("#222222", "#f9f9f9", "Dunkel")],
    ["black", swatch("#000000", "#888888", "Schwarz")], ["cream", swatch("#f3efe0", "#7f0019", "Creme")],
    ["navy", swatch("#001f3f", "#b6daf6", "Nachtblau")],
  ], "Erscheinungsbild") + closeBar();
const layoutPage = () =>
  head("Wetter-Layout") +
  radios("layout", [["modern", "Modern"], ["klassisch", "Klassisch"], ["eigen", "Benutzerdefiniert"]], "Wetter-Layout") +
  `<fieldset class="radios parts" ${state.layout === "eigen" ? "" : "hidden"}><legend class="sr">Was angezeigt wird</legend>
    ${option("checkbox", "showHours", "1", "Stunden", state.showHours)}
    ${option("checkbox", "showDays", "1", "Tage", state.showDays)}
    ${option("checkbox", "showDetails", "1", "Details", state.showDetails)}
  </fieldset>` + closeBar();

const UNITS = {
  temp: ["thermometer", "Temperatur", { c: "Celsius °C", f: "Fahrenheit °F" }],
  clock: ["clock", "Uhrzeit", { 24: "24-Stunden-Format", 12: "12-Stunden-Format" }],
  measure: ["ruler", "Maße", { metrisch: "Metrisch", imperial: "Imperial" }],
};
const unitPage = () =>
  `${head("Einheit")}<ul class="list">${Object.entries(UNITS)
    .map(
      ([key, [ic, name, values]]) =>
        `<li><button type="button" data-unit="${key}">${icon(ic)}<span><span class="sr">${name}: </span><span class="value">${values[state[key]]}</span><span class="sr">, ändern</span></span>${icon("pencil", "end")}</button></li>`,
    )
    .join("")}</ul><p class="sr" role="status"></p>${closeBar()}`;

const placesPage = () => `${head("Standorte")}<ul class="list">
    ${line("#suche", "plus", "Weitere Standorte")}${line("#ordnen", "pencil", "Ordnen")}</ul>
    <ul class="places">${state.places
      .map(
        (p) => `<li><button type="button" class="pick" data-pick="${esc(p.id)}" ${p.id === activePlace().id ? 'aria-current="true"' : ""}>
          <b>${esc(p.name)}</b><span>${esc([p.name, p.region].filter(Boolean).join(", "))}</span><span>${MODELS[modelOf(p)]}</span></button>
          <a class="tool" href="#modell/${encodeURIComponent(p.id)}" aria-label="Wettermodell für ${esc(p.name)}">${icon("sliders")}</a></li>`,
      )
      .join("")}</ul>${closeBar("vorhersage")}`;

const orderPage = () => `${head("Ordnen")}<ul class="places order">${state.places
  .map((p, i) => {
    const n = esc(p.name);
    const tool = (data, label, ic, on) => (on ? `<button type="button" class="tool" ${data} aria-label="${n} ${label}">${icon(ic)}</button>` : "");
    return `<li><span class="pick"><b>${n}</b><span>${esc(p.region)}</span></span>
      ${tool(`data-up="${i}"`, "nach oben", "up", i > 0)}
      ${tool(`data-up="${i + 1}"`, "nach unten", "down", i < state.places.length - 1)}
      ${tool(`data-del="${i}"`, "entfernen", "trash", state.places.length > 1)}</li>`;
  })
  .join("")}</ul>${closeBar("standorte")}`;

const searchPage = () => `${head("Standorte")}
    <form class="search" role="search">${icon("listSearch")}<label class="sr" for="q">Stadt suchen</label>
      <input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Stadt suchen" required>
      <a class="tool" href="#standorte" aria-label="Suche schließen">${icon("close")}</a></form>
    <div class="results" aria-live="polite"></div>`;

const modelPlace = () => state.places.find((p) => p.id === decodeURIComponent(location.hash.split("/")[1] || "")) || activePlace();
const modelPage = () =>
  head(esc(modelPlace().name)) + radios("model", Object.entries(MODELS), "Wettermodell", modelOf(modelPlace())) + closeBar("standorte");

function geoPage() {
  const on = state.places.some((p) => p.id === HERE);
  return `${head("Ortungsdienste")}
    ${radios("geo", [["on", "Standort aktiviert"], ["off", "Standort deaktiviert"]], "Ortungsdienste", on ? "on" : "off")}
    <p class="note">Aktiviert: Dein Standort wird auf etwa einen Kilometer gerundet, in diesem Browser gespeichert und an die Wetterdienste gesendet.</p>
    <p class="error" role="alert"></p>${closeBar()}`;
}

const imageSourcePage = () => `${head("Wetterbilder")}
  <form class="image-form"><label for="img">Adresse eines Bildes, zum Beispiel einer Webcam</label>
    <input id="img" type="url" inputmode="url" placeholder="https://" value="${esc(state.image)}" aria-describedby="img-error">
    <p class="error" id="img-error" role="alert"></p>
    <p class="note">Das Bild wird direkt von dieser Adresse geladen. Der Betreiber sieht dabei deine IP-Adresse.</p>
    <button type="submit" class="text-button">Speichern</button></form>${closeBar("bilder")}`;

const faqPage = () => `${head("Häufig gestellte Fragen")}<div class="faq">
  <details><summary>Woher kommen die Daten?</summary><p>Das Wetter kommt von Open-Meteo, Luftqualität und Pollen von Copernicus und die Warnungen und Radarkarten von GeoSphere Austria.</p></details>
  <details><summary>Was bedeutet die Zahl bei der Luftqualität?</summary><p>Das ist der europäische Luftqualitätsindex. Bis 20 ist die Luft gut, über 80 sehr schlecht. Eine niedrige Zahl ist also besser.</p></details>
  <details><summary>Wie entstehen die Kleidungsvorschläge?</summary><p>Nach festen Regeln aus der gefühlten Temperatur. T steht für den Tag, N für die Nacht.</p></details>
  <details><summary>Was ist ein Wettermodell?</summary><p>Eine Berechnung des Wetters durch einen Wetterdienst. Du kannst es bei jedem Standort über das Regler-Symbol wechseln. „Automatisch“ wählt für den Ort das passendste.</p></details>
  <details><summary>Für welche Orte gibt es Warnungen?</summary><p>Nur für Orte in Österreich.</p></details>
  </div>${closeBar()}`;

const aboutPage = () => `${head("Über")}<div class="faq">
  <p>Private Wetterwebsite ohne Werbung und ohne Tracking.</p>
  <p>Wetter: <a href="https://open-meteo.com/">Open-Meteo.com</a><br>Luft und Pollen: <a href="https://ads.atmosphere.copernicus.eu/">CAMS, Copernicus</a><br>Warnungen und Radar: <a href="https://warnungen.zamg.at/">GeoSphere Austria</a><br>Ortssuche: <a href="https://www.geonames.org/">GeoNames</a><br>Karte: <a href="https://www.naturalearthdata.com/">Natural Earth</a><br>Schrift: <a href="fonts/INTER-LICENSE.txt">Inter</a><br>Radar-Leser: <a href="vendor/LICENSES.txt">jsfive</a></p>
  <p><a href="https://github.com/oberortm/wetterwebsite">Quellcode auf GitHub</a></p>
  <p><a href="impressum.html">Impressum</a><br><a href="datenschutz.html">Datenschutz</a></p></div>${closeBar()}`;

function bindSettings(root, route) {
  root.querySelectorAll("[name=theme], [name=layout]").forEach((el) =>
    el.addEventListener("change", () => {
      state[el.name] = el.value;
      save();
      if (el.name === "theme") applyTheme(el.value);
      else root.querySelector(".parts").hidden = el.value !== "eigen";
    }),
  );
  root.querySelectorAll(".parts input").forEach((el) =>
    el.addEventListener("change", () => {
      state[el.name] = el.checked;
      save();
    }),
  );
  root.querySelectorAll("[data-unit]").forEach((el) =>
    el.addEventListener("click", () => {
      const [, name, values] = UNITS[el.dataset.unit];
      state[el.dataset.unit] = Object.keys(values).find((v) => v !== state[el.dataset.unit]);
      save();
      el.querySelector(".value").textContent = values[state[el.dataset.unit]];
      root.querySelector("[role=status]").textContent = `${name}: ${values[state[el.dataset.unit]]}`;
    }),
  );
  root.querySelectorAll("[name=model]").forEach((el) =>
    el.addEventListener("change", () => {
      modelPlace().model = el.value;
      save();
    }),
  );
  if (route === "ortung") bindGeo(root);
  if (["standorte", "ordnen", "suche"].includes(route)) bindPlaces(root);
  if (route === "bildquelle") bindImageForm(root);
}

function bindImageForm(root) {
  const input = root.querySelector("#img");
  root.querySelector("form").noValidate = true;
  root.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const value = input.value.trim();
    if (value && !(URL.canParse(value) && value.startsWith("https://"))) {
      root.querySelector(".error").textContent = "Die Adresse muss mit https:// beginnen.";
      input.focus();
      return;
    }
    state.image = value;
    save();
    location.hash = "bilder";
  });
}

function addPlace(place) {
  const at = state.places.findIndex((p) => p.id === place.id);
  if (at >= 0) state.places[at] = { ...state.places[at], ...place };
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
  root.querySelector("form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    results.innerHTML = "<p>Suche läuft …</p>";
    try {
      found = await api.search(root.querySelector("#q").value.trim());
      results.innerHTML = found.length
        ? `<ul class="places">${found.map((p, i) => `<li><button type="button" class="pick" data-add="${i}"><b>${esc(p.name)}</b><span>${esc(p.region)}</span></button></li>`).join("")}</ul>`
        : "<p>Kein Ort gefunden. Prüfe die Schreibweise.</p>";
    } catch (err) {
      results.innerHTML = `<p>${errorText(err)}</p>`;
    }
  });
  root.querySelector("#q")?.focus();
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
  : err.message === "HTTP 429" ? "Der Wetterdienst bekommt gerade zu viele Anfragen aus deinem Netz. Versuche es später noch einmal."
  : err.name === "TimeoutError" ? "Der Wetterdienst antwortet gerade nicht. Versuche es in ein paar Minuten noch einmal."
  : "Die Daten konnten nicht geladen werden. Versuche es noch einmal.";

const DATA_PAGES = {
  vorhersage: ["Vorhersage", (p) => api.forecast(p), forecastPage],
  luft: ["Luftqualität", (p) => api.air(p), airPage],
  pollen: ["Pollenindex", (p) => api.air(p), pollenPage],
  kleidung: ["Kleidungsvorschläge", (p) => api.forecast(p), clothesPage],
  warnungen: ["Wetterwarnungen", (p) => api.warnings(p), warningsPage],
  bilder: ["Wetterbilder", async () => null, imagesPage],
  radar: ["Radarkarten", (p) => (inRadar(p) ? api.radar(p) : null), radarPage],
};
const STATIC_PAGES = {
  menu: ["Menü", menuPage],
  einstellungen: ["Einstellungen", settingsPage],
  standorte: ["Standorte", placesPage],
  suche: ["Stadt suchen", searchPage],
  ordnen: ["Standorte ordnen", orderPage],
  modell: ["Wettermodell", modelPage],
  erscheinungsbild: ["Erscheinungsbild", appearancePage],
  layout: ["Wetter-Layout", layoutPage],
  einheit: ["Einheit", unitPage],
  ortung: ["Ortungsdienste", geoPage],
  bildquelle: ["Wetterbilder einstellen", imageSourcePage],
  fragen: ["Häufig gestellte Fragen", faqPage],
  ueber: ["Über", aboutPage],
};

const main = document.querySelector("main");
let lastPage = "vorhersage";
let run = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const currentRoute = () => {
  const r = location.hash.slice(1).split("/")[0];
  return DATA_PAGES[r] || STATIC_PAGES[r] ? r : "vorhersage";
};

/* Übergänge beim Menü: Die alte Ansicht bleibt als stehendes Bild liegen und wird ausgeblendet. */
const LOADING_MS = 1200; // so lange dauert der Wechsel aus dem Menü mindestens
let shownRoute;
let behind; // Ansicht, über der das Menü geöffnet wurde: { route, view }
function freeze(view, name) {
  observer?.disconnect();
  const { left, top, width, height } = view.getBoundingClientRect();
  Object.assign(view.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  view.classList.remove("enter", "fade");
  view.classList.add("ghost", name);
  view.inert = true;
  document.body.append(view);
}
document.addEventListener("animationend", (e) => {
  if (e.target.matches(".ghost, .dim")) e.target.remove();
  // Beim Menü bewegen sich die Einträge; der oberste ist als letzter fertig.
  else if (e.animationName === "slide-out" && e.target.matches(":first-child")) e.target.closest(".ghost")?.remove();
});
// Gibt zurück, wie die neue Ansicht erscheint und wie lange sie mindestens auf sich warten lässt.
function transition(route) {
  document.querySelectorAll(".ghost, .dim").forEach((el) => el.remove());
  const from = shownRoute;
  shownRoute = route;
  const old = main.querySelector(".view");
  if (calm.matches || !old || from === route) return { delay: 0 };
  if (route === "menu") {
    freeze(old, "out");
    behind = { route: from, view: old };
    return { delay: 0 };
  }
  if (from !== "menu") return { delay: 0 };
  old.querySelector("[aria-current]")?.removeAttribute("aria-current");
  old.querySelector(`a[href="#${route}"]`)?.setAttribute("aria-current", "page");
  freeze(old, "leaving");
  if (!behind || behind.route === route || !(route in DATA_PAGES)) return { delay: 0, fade: true };
  const { view } = behind;
  view.classList.remove("out");
  view.classList.add("flash");
  const dim = document.createElement("div");
  dim.className = "dim";
  document.body.append(view, dim);
  return { delay: LOADING_MS };
}

async function render({ keepScroll = false } = {}) {
  const route = currentRoute();
  const mine = ++run;
  const isData = route in DATA_PAGES;
  if (isData) lastPage = route;
  const { delay, fade } = keepScroll ? { delay: 0 } : transition(route);
  document.body.dataset.route = route;
  document.title = `${(DATA_PAGES[route] || STATIC_PAGES[route])[0]} – Wetter`;
  // Jede Ansicht bekommt ein frisches Element, damit keine alten Klick-Handler übrig bleiben.
  const view = document.createElement("div");
  view.className = `view view-${route}${keepScroll ? "" : " enter"}${fade ? " fade" : ""}`;

  if (!isData) {
    view.innerHTML = STATIC_PAGES[route][1]();
    main.replaceChildren(view);
    bindSettings(view, route);
    if (route === "einstellungen") lastPage = route;
    return;
  }
  const [, load, page] = DATA_PAGES[route];
  if (!keepScroll) {
    const loading = document.createElement("div");
    loading.className = `loading${delay ? " late" : ""}`;
    loading.innerHTML = '<p class="sr" role="status">Daten werden geladen …</p><i></i>';
    main.replaceChildren(loading);
  }
  try {
    const [data] = await Promise.all([load(activePlace()), wait(delay)]);
    if (mine !== run) return;
    view.innerHTML = page(data);
    main.replaceChildren(view);
    if (route === "vorhersage" && state.layout === "modern") bindModern(view, data);
    if (route === "bilder") bindImage(view);
    if (route === "radar") bindRadar(view, data);
    watchHeader(view);
  } catch (err) {
    if (mine !== run || keepScroll) return;
    main.replaceChildren(view);
    if (route === "warnungen" && err.message === "HTTP 404") {
      view.innerHTML = emptyPage("Wetterwarnungen gibt es nur für Orte in Österreich.");
      return;
    }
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
  const done = render();
  scrollTo(0, 0);
  await done;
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
