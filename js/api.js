// Alle Abrufe gehen direkt vom Browser zu Open-Meteo und GeoSphere Austria. Es gibt keinen Schlüssel.
const CACHE_MINUTES = 10;
const cache = new Map();

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getRadar(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(45000), referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return decodeRadar(await res.arrayBuffer());
}

async function cached(url, get = getJson) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MINUTES * 60000) return hit.data;
  const data = await get(url);
  cache.set(url, { at: Date.now(), data });
  return data;
}

const api = {
  forecast(place) {
    const q = new URLSearchParams({
      latitude: place.lat,
      longitude: place.lon,
      timezone: "auto",
      forecast_days: 7,
      wind_speed_unit: "ms",
      models: modelOf(place),
      current:
        "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day",
      hourly:
        "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code,is_day,visibility,uv_index",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset",
    });
    return cached(`https://api.open-meteo.com/v1/forecast?${q}`);
  },
  air(place) {
    const q = new URLSearchParams({
      latitude: place.lat,
      longitude: place.lon,
      timezone: "auto",
      current:
        "european_aqi,european_aqi_pm2_5,european_aqi_pm10,european_aqi_nitrogen_dioxide,european_aqi_ozone,european_aqi_sulphur_dioxide,carbon_monoxide,nitrogen_dioxide,ozone,pm10,pm2_5,sulphur_dioxide,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen",
    });
    return cached(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}`);
  },
  warnings(place) {
    const q = new URLSearchParams({ lon: place.lon, lat: place.lat, lang: "de" });
    return cached(`https://warnungen.zamg.at/wsapp/api/getWarningsForCoords?${q}`);
  },
  radar(place) {
    const q = new URLSearchParams({ parameters: "rr", bbox: radarBox(place).join(","), output_format: "netcdf" });
    return cached(`https://dataset.api.hub.geosphere.at/v1/grid/forecast/nowcast-v1-15min-1km?${q}`, getRadar);
  },
  async search(name) {
    const q = new URLSearchParams({ name, count: 8, language: "de" });
    const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${q}`);
    return (data.results || []).map((r) => ({
      id: String(r.id),
      name: r.name,
      region: [r.admin1, r.country].filter(Boolean).join(", "),
      lat: r.latitude,
      lon: r.longitude,
    }));
  },
};
