// Radarkarte: Niederschlag von GeoSphere Austria auf einer selbst gezeichneten Karte
const RADAR_BOUNDS = { south: 45.51, west: 8.1, north: 49.47, east: 17.74 };
const RADAR_KM = 150; // Breite und Höhe des Ausschnitts
const KM_PER_DEGREE = 111.2;
// Ab wie vielen Millimetern pro Stunde welche Farbe gilt
const RAIN_STEPS = [
  [0.1, "#a5cdf5", "Leicht"],
  [1, "#4f94e8", "Mäßig"],
  [4, "#2a53c4", "Stark"],
  [10, "#8a2fb8", "Sehr stark"],
  [30, "#d11f6d", "Extrem"],
];
const CITIES = [
  ["Wien", 16.37, 48.21], ["Graz", 15.44, 47.07], ["Linz", 14.29, 48.31], ["Salzburg", 13.04, 47.8],
  ["Innsbruck", 11.39, 47.27], ["Klagenfurt", 14.31, 46.62], ["Villach", 13.85, 46.61], ["Bregenz", 9.75, 47.5],
  ["St. Pölten", 15.63, 48.2], ["München", 11.58, 48.14], ["Zürich", 8.54, 47.38], ["Ljubljana", 14.51, 46.05],
  ["Zagreb", 15.98, 45.81], ["Bratislava", 17.11, 48.15], ["Brno", 16.61, 49.2], ["Bozen", 11.35, 46.5],
  ["Udine", 13.24, 46.06], ["Triest", 13.77, 45.65], ["Maribor", 15.65, 46.56], ["Passau", 13.46, 48.57],
  ["Regensburg", 12.1, 49.01], ["Lienz", 12.77, 46.83], ["Zell am See", 12.8, 47.32], ["Leoben", 15.09, 47.38],
  ["Landeck", 10.57, 47.14], ["Budweis", 14.47, 48.97], ["Wiener Neustadt", 16.24, 47.81], ["Győr", 17.63, 47.68],
  ["Verona", 10.99, 45.44], ["Augsburg", 10.9, 48.37], ["Ulm", 9.99, 48.4], ["Stuttgart", 9.18, 48.78],
  ["Wels", 14.03, 48.16], ["Bad Ischl", 13.62, 47.71], ["Rosenheim", 12.13, 47.86], ["Wolfsberg", 14.84, 46.84],
  ["Spittal", 13.5, 46.8], ["Friesach", 14.41, 46.95], ["Tamsweg", 13.81, 47.13], ["Kempten", 10.32, 47.73],
  ["Chur", 9.53, 46.85], ["Bludenz", 9.82, 47.15], ["Bischofshofen", 13.22, 47.42], ["Zwettl", 15.17, 48.61],
  ["Oberwart", 16.21, 47.29], ["Liezen", 14.24, 47.57], ["Kufstein", 12.17, 47.58], ["Mürzzuschlag", 15.67, 47.61],
];
const inRadar = ({ lat, lon }) =>
  lat > RADAR_BOUNDS.south && lat < RADAR_BOUNDS.north && lon > RADAR_BOUNDS.west && lon < RADAR_BOUNDS.east;

// Ausschnitt um den Ort, auf das Gebiet der Daten begrenzt
function radarBox({ lat, lon }) {
  const dLat = RADAR_KM / 2 / KM_PER_DEGREE;
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  return [
    Math.max(lat - dLat, RADAR_BOUNDS.south),
    Math.max(lon - dLon, RADAR_BOUNDS.west),
    Math.min(lat + dLat, RADAR_BOUNDS.north),
    Math.min(lon + dLon, RADAR_BOUNDS.east),
  ].map((n) => n.toFixed(2));
}

const viennaTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});
const viennaIso = (time) => viennaTime.format(new Date(time)).replace(" ", "T");

// GeoSphere liefert NetCDF, das ist rund vierzigmal kleiner als GeoJSON. Der Leser dafür wird erst hier geladen.
let reader;
const loadReader = () =>
  (reader ||= new Promise((done, fail) => {
    const script = document.createElement("script");
    script.src = "vendor/jsfive.js";
    script.onload = () => done(hdf5);
    script.onerror = () => {
      reader = undefined;
      fail(new Error("Radar-Leser nicht geladen"));
    };
    document.head.append(script);
  }));

// jsfive kann den Umrechnungsfaktor nicht lesen. Er steht als Kommazahl 53 Bytes nach seinem Namen.
function scaleFactor(buffer) {
  const at = new TextDecoder("latin1").decode(buffer).indexOf("scale_factor\0");
  const factor = at < 0 ? NaN : new DataView(buffer).getFloat64(at + 53, true);
  if (!(factor >= 0.0001 && factor <= 1)) throw new Error("Radar-Umrechnung nicht lesbar");
  return factor;
}

const UNIT_MS = { seconds: 1000, minutes: 60000, hours: 3600000 };
async function decodeRadar(buffer) {
  const file = new (await loadReader()).File(buffer, "radar.nc");
  const rain = file.get("rr");
  const time = file.get("time");
  const scale = scaleFactor(buffer);
  const [, unit, day, hour] = time.attrs.units.match(/^(\w+) since (\S+)[ T]?(\S*)/);
  const start = Date.parse(`${day}T${hour || "00:00:00"}Z`);
  return {
    ends: Array.from(time.value, (t) => start + Number(t) * UNIT_MS[unit]),
    lat: file.get("lat").value,
    lon: file.get("lon").value,
    raw: rain.value,
    // Summe aus 15 Minuten in Millimeter pro Stunde, negative Werte stehen für „keine Daten“
    toRain: (v) => Math.max(v, 0) * scale * 4,
  };
}

// Macht daraus Punkte in Kilometern rund um den Ort und Millimeter pro Stunde je Zeitschritt.
function readRadar({ ends, lat, lon, raw, toRain }, place) {
  const kmPerLon = KM_PER_DEGREE * Math.cos((place.lat * Math.PI) / 180);
  const first = Math.max(ends.findIndex((t) => t > Date.now()), 0);
  const times = ends.slice(first);
  let nearest = { distance: Infinity, rain: [] };
  const cells = [];
  for (let i = 0; i < lat.length; i++) {
    const x = (lon[i] - place.lon) * kmPerLon;
    const y = (place.lat - lat[i]) * KM_PER_DEGREE;
    const rain = times.map((_, step) => toRain(raw[(first + step) * lat.length + i]));
    const distance = Math.hypot(x, y);
    if (distance < nearest.distance) nearest = { distance, rain };
    if (rain.some((v) => v >= RAIN_STEPS[0][0])) cells.push({ x, y, rain });
  }
  return { times: times.map(viennaIso), cells, here: nearest.rain };
}

function radarSummary({ times, cells, here }) {
  const wet = here.map((v) => v >= RAIN_STEPS[0][0]);
  if (wet[0]) {
    const end = wet.indexOf(false);
    return end < 0 ? "Niederschlag, auch in den nächsten Stunden" : `Niederschlag bis etwa ${clock(times[end - 1])}`;
  }
  const start = wet.indexOf(true);
  if (start > 0) return `Niederschlag ab etwa ${clock(times[start - 1])}`;
  return cells.length ? `Hier trocken bis ${clock(times.at(-1))}` : "Kein Niederschlag in der Umgebung";
}

function mapLines(lines, place) {
  const kmPerLon = KM_PER_DEGREE * Math.cos((place.lat * Math.PI) / 180);
  let d = "";
  for (const line of lines) {
    let lon = 0;
    let lat = 0;
    let near = false;
    let part = "";
    for (let i = 0; i < line.length; i += 2) {
      lon += line[i] / 1000;
      lat += line[i + 1] / 1000;
      const x = (lon - place.lon) * kmPerLon;
      const y = (place.lat - lat) * KM_PER_DEGREE;
      near ||= Math.abs(x) < RADAR_KM && Math.abs(y) < RADAR_KM;
      part += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    if (near) d += part;
  }
  return d;
}

function radarMap(place) {
  const half = RADAR_KM / 2;
  const kmPerLon = KM_PER_DEGREE * Math.cos((place.lat * Math.PI) / 180);
  const taken = [[0, 0]];
  const labels = CITIES.map(([name, lon, lat]) => [name, (lon - place.lon) * kmPerLon, (place.lat - lat) * KM_PER_DEGREE])
    .filter(([, x, y]) => {
      const free = Math.abs(x) < half - 14 && Math.abs(y) < half - 6 && taken.every(([a, b]) => Math.abs(a - x) > 28 || Math.abs(b - y) > 10);
      if (free) taken.push([x, y]);
      return free;
    })
    .map(([name, x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="0.9"/><text x="${x.toFixed(1)}" y="${(y - 2.6).toFixed(1)}">${name}</text>`)
    .join("");
  const svg = (content) => `<svg viewBox="${-half} ${-half} ${RADAR_KM} ${RADAR_KM}" aria-hidden="true">${content}</svg>`;
  // Der Regen liegt über den Seen, aber unter den Grenzen und Namen.
  return `${svg(`<path class="lake" d="${mapLines(MAP.lakes, place)}"/>`)}<canvas aria-hidden="true"></canvas>
      ${svg(`<path class="state" d="${mapLines(MAP.states, place)}"/>
      <path class="country" d="${mapLines(MAP.countries, place)}"/>${labels}<circle class="here" r="2"/>`)}`;
}

const RADAR_AWAY = "Radarkarten gibt es nur für Österreich und die nahe Umgebung.";
const creditRadar = () => `<p class="credit"><a href="https://doi.org/10.60669/ahad-4y43">GeoSphere Austria, Nowcast</a><small>${LICENSE}, umgerechnet. Karte: Natural Earth</small></p>`;

function radarPage(data) {
  const place = activePlace();
  if (!data) return emptyPage(RADAR_AWAY);
  const radar = readRadar(data, place);
  return `<section class="radar" aria-label="Radarkarte">${placeTitle()}
      <div class="frame"><i></i><i></i><i></i><i></i>${radarMap(place)}</div>
      <p class="frame-date">${radarSummary(radar)}</p>
      <div class="radar-time"><div class="radar-ticks" aria-hidden="true">${radar.times.map(() => "<i></i>").join("")}</div>
        <input type="range" min="0" max="${radar.times.length - 1}" value="0" aria-label="Zeitpunkt"></div>
      <p class="radar-now"><span></span><button type="button"></button></p>
      <ul class="radar-legend" aria-label="Stärke des Niederschlags">${RAIN_STEPS.map(([from, color, name], i) => {
        const to = RAIN_STEPS[i + 1]?.[0];
        return `<li>${info(name, [`${to ? `${from} bis ${to}` : `Ab ${from}`} mm Niederschlag pro Stunde`], `<i style="background:${color}"></i>${name}`)}</li>`;
      }).join("")}</ul>
    </section>${creditRadar()}`;
}

function bindRadar(root, data) {
  const canvas = root.querySelector("canvas");
  if (!canvas) return;
  const { times, cells } = readRadar(data, activePlace());
  const input = root.querySelector("input");
  const button = root.querySelector("button");
  const ticks = root.querySelectorAll(".radar-ticks i");
  const context = canvas.getContext("2d");
  const size = 960;
  const scale = size / RADAR_KM;
  canvas.width = canvas.height = size;
  let timer;

  const draw = () => {
    const step = Number(input.value);
    const label = step ? clock(times[step]) : "Jetzt";
    context.clearRect(0, 0, size, size);
    for (const { x, y, rain } of cells) {
      const color = RAIN_STEPS.findLast(([from]) => rain[step] >= from)?.[1];
      if (!color) continue;
      context.fillStyle = color;
      // Etwas größer als ein Kilometer, damit zwischen den Feldern keine Lücken bleiben.
      context.fillRect((x + RADAR_KM / 2 - 0.6) * scale, (y + RADAR_KM / 2 - 0.6) * scale, 1.2 * scale, 1.2 * scale);
    }
    ticks.forEach((el, i) => el.classList.toggle("on", i === step));
    root.querySelector(".radar-now span").textContent = label;
    input.setAttribute("aria-valuetext", label);
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    button.textContent = "Abspielen";
  };
  const next = () => {
    if (!canvas.isConnected) return stop();
    input.value = (Number(input.value) + 1) % times.length;
    draw();
  };
  input.addEventListener("input", () => {
    stop();
    draw();
  });
  button.addEventListener("click", () => {
    if (timer) return stop();
    timer = setInterval(next, 600);
    button.textContent = "Anhalten";
    next();
  });
  stop();
  draw();
}
