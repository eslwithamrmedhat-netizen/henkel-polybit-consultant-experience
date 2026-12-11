/**
 * Weather for the welcome page, from Open-Meteo (no key; data CC BY 4.0, "Weather data by
 * Open-Meteo.com"). The place comes from the phone's location when the person taps for it, or a
 * city they type. Nothing is asked for on load.
 */

export interface Place {
  lat: number;
  lon: number;
  label: string;
}

export interface Weather {
  at: number;
  place: string;
  tempC: number;
  feelsC: number;
  humidity: number;
  windKmh: number;
  uv: number;
  code: number;
  highC: number;
  lowC: number;
  uvMax: number;
}

/** WMO weather codes, as Open-Meteo returns them. */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed';
}

/** One plain training line for the conditions. Advice about timing and water only, never health claims. */
export function trainingNote(w: Pick<Weather, 'feelsC' | 'uvMax' | 'code' | 'windKmh' | 'humidity'>): string {
  if (w.feelsC >= 40) return 'Very hot. Train indoors, or outside before 8 am or after sunset, and drink more than usual.';
  if (w.feelsC >= 33) return w.humidity >= 60 ? 'Hot and humid. Outdoor work is best early or late; take water and slow your pace.' : 'Hot. Outdoor work is best early or late; take water.';
  if (w.code >= 95) return 'Thunderstorms. Keep it indoors today.';
  if ((w.code >= 61 && w.code <= 67) || (w.code >= 80 && w.code <= 82)) return 'Wet out. Indoor session, or shoes with grip.';
  if (w.windKmh >= 40) return 'Strong wind. Runs into the wind will feel harder; judge by effort, not pace.';
  if (w.uvMax >= 8) return 'High UV around midday. Train early or late outside, or cover up.';
  if (w.feelsC <= 5) return 'Cold. Take a few extra minutes to warm up.';
  return 'Good conditions to train outside.';
}

const CACHE = 'lockin.weather';
const TTL = 30 * 60 * 1000;

export function cachedWeather(place: Place, now = Date.now()): Weather | undefined {
  try {
    const w = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as (Weather & { key: string }) | null;
    if (w && w.key === `${place.lat.toFixed(2)},${place.lon.toFixed(2)}` && now - w.at < TTL) return w;
  } catch {
    /* no cache */
  }
  return undefined;
}

export function weatherUrl(p: Place): string {
  const q = new URLSearchParams({
    latitude: p.lat.toFixed(3),
    longitude: p.lon.toFixed(3),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,uv_index',
    daily: 'temperature_2m_max,temperature_2m_min,uv_index_max',
    timezone: 'auto',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

interface MeteoResponse {
  current?: { temperature_2m?: number; apparent_temperature?: number; relative_humidity_2m?: number; weather_code?: number; wind_speed_10m?: number; uv_index?: number };
  daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; uv_index_max?: number[] };
}

export function parseWeather(body: MeteoResponse, place: Place, now = Date.now()): Weather {
  const c = body.current;
  if (!c || typeof c.temperature_2m !== 'number') throw new Error('No weather in the answer.');
  const n = (v: number | undefined, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    at: now,
    place: place.label,
    tempC: Math.round(n(c.temperature_2m)),
    feelsC: Math.round(n(c.apparent_temperature, c.temperature_2m)),
    humidity: Math.round(n(c.relative_humidity_2m)),
    windKmh: Math.round(n(c.wind_speed_10m)),
    uv: Math.round(n(c.uv_index)),
    code: n(c.weather_code),
    highC: Math.round(n(body.daily?.temperature_2m_max?.[0], c.temperature_2m)),
    lowC: Math.round(n(body.daily?.temperature_2m_min?.[0], c.temperature_2m)),
    uvMax: Math.round(n(body.daily?.uv_index_max?.[0], c.uv_index)),
  };
}

export async function fetchWeather(place: Place, fetchImpl: typeof fetch = fetch): Promise<Weather> {
  const res = await fetchImpl(weatherUrl(place));
  if (!res.ok) throw new Error(`Weather service answered ${res.status}.`);
  const w = parseWeather((await res.json()) as MeteoResponse, place);
  try {
    localStorage.setItem(CACHE, JSON.stringify({ ...w, key: `${place.lat.toFixed(2)},${place.lon.toFixed(2)}` }));
  } catch {
    /* storage full or blocked */
  }
  return w;
}

/** City name → place, via Open-Meteo's geocoding. */
export async function findCity(name: string, fetchImpl: typeof fetch = fetch): Promise<Place | undefined> {
  const q = new URLSearchParams({ name: name.trim().slice(0, 60), count: '1', format: 'json' });
  const res = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?${q}`);
  if (!res.ok) throw new Error(`City search answered ${res.status}.`);
  const r = ((await res.json()) as { results?: { latitude: number; longitude: number; name: string; country_code?: string }[] }).results?.[0];
  return r ? { lat: r.latitude, lon: r.longitude, label: r.country_code ? `${r.name}, ${r.country_code}` : r.name } : undefined;
}

/** The phone's location, rounded to about 1 km (enough for weather, kept on the device). */
export function locate(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This device can’t share its location.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100, label: 'Your location' }),
      (e) => reject(new Error(e.code === 1 ? 'Location is off for LOCK IN. Type your city instead.' : 'Couldn’t find your location. Type your city instead.')),
      { maximumAge: 60 * 60 * 1000, timeout: 10000, enableHighAccuracy: false },
    );
  });
}

export function greeting(hour: number): string {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
