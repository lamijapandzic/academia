import type { OfficialLocation } from "./official-times";

export type CountryCode = "BA" | "TR";

export interface City {
  id: string;
  country: CountryCode;
  name: string;
  lat: number;
  lon: number;
  timeZone: string;
  /** Official timetable: IZ BiH (vaktija.ba location) or Diyanet (ilçe id). */
  official: OfficialLocation;
}

const BA = "Europe/Sarajevo";
const TR = "Europe/Istanbul";

export const CITIES: City[] = [
  { id: "sarajevo", country: "BA", name: "Sarajevo", lat: 43.8563, lon: 18.4131, timeZone: BA, official: { provider: "vaktija.ba", id: 77 } },
  { id: "banja-luka", country: "BA", name: "Banja Luka", lat: 44.7722, lon: 17.191, timeZone: BA, official: { provider: "vaktija.ba", id: 1 } },
  { id: "tuzla", country: "BA", name: "Tuzla", lat: 44.5384, lon: 18.6763, timeZone: BA, official: { provider: "vaktija.ba", id: 93 } },
  { id: "zenica", country: "BA", name: "Zenica", lat: 44.2034, lon: 17.9077, timeZone: BA, official: { provider: "vaktija.ba", id: 102 } },
  { id: "mostar", country: "BA", name: "Mostar", lat: 43.3438, lon: 17.8078, timeZone: BA, official: { provider: "vaktija.ba", id: 61 } },
  { id: "bihac", country: "BA", name: "Bihać", lat: 44.8169, lon: 15.8708, timeZone: BA, official: { provider: "vaktija.ba", id: 2 } },
  { id: "brcko", country: "BA", name: "Brčko", lat: 44.8728, lon: 18.8094, timeZone: BA, official: { provider: "vaktija.ba", id: 14 } },
  { id: "travnik", country: "BA", name: "Travnik", lat: 44.2264, lon: 17.6658, timeZone: BA, official: { provider: "vaktija.ba", id: 90 } },
  { id: "gorazde", country: "BA", name: "Goražde", lat: 43.667, lon: 18.976, timeZone: BA, official: { provider: "vaktija.ba", id: 33 } },
  { id: "srebrenica", country: "BA", name: "Srebrenica", lat: 44.1064, lon: 19.2969, timeZone: BA, official: { provider: "vaktija.ba", id: 81 } },
  { id: "cazin", country: "BA", name: "Cazin", lat: 44.9669, lon: 15.9431, timeZone: BA, official: { provider: "vaktija.ba", id: 19 } },
  { id: "visoko", country: "BA", name: "Visoko", lat: 43.9889, lon: 18.1781, timeZone: BA, official: { provider: "vaktija.ba", id: 97 } },
  { id: "konjic", country: "BA", name: "Konjic", lat: 43.6519, lon: 17.9611, timeZone: BA, official: { provider: "vaktija.ba", id: 50 } },
  { id: "bugojno", country: "BA", name: "Bugojno", lat: 44.0572, lon: 17.4508, timeZone: BA, official: { provider: "vaktija.ba", id: 16 } },
  { id: "gracanica", country: "BA", name: "Gračanica", lat: 44.7039, lon: 18.3086, timeZone: BA, official: { provider: "vaktija.ba", id: 35 } },
  { id: "zivinice", country: "BA", name: "Živinice", lat: 44.4497, lon: 18.6497, timeZone: BA, official: { provider: "vaktija.ba", id: 106 } },
  { id: "sanski-most", country: "BA", name: "Sanski Most", lat: 44.7667, lon: 16.6667, timeZone: BA, official: { provider: "vaktija.ba", id: 76 } },
  { id: "livno", country: "BA", name: "Livno", lat: 43.8269, lon: 17.0078, timeZone: BA, official: { provider: "vaktija.ba", id: 40 } },
  { id: "trebinje", country: "BA", name: "Trebinje", lat: 42.7119, lon: 18.3442, timeZone: BA, official: { provider: "vaktija.ba", id: 91 } },
  { id: "foca", country: "BA", name: "Foča", lat: 43.5064, lon: 18.7781, timeZone: BA, official: { provider: "vaktija.ba", id: 29 } },
  { id: "istanbul", country: "TR", name: "İstanbul", lat: 41.0082, lon: 28.9784, timeZone: TR, official: { provider: "diyanet", id: 9541 } },
  { id: "ankara", country: "TR", name: "Ankara", lat: 39.9334, lon: 32.8597, timeZone: TR, official: { provider: "diyanet", id: 9206 } },
  { id: "izmir", country: "TR", name: "İzmir", lat: 38.4237, lon: 27.1428, timeZone: TR, official: { provider: "diyanet", id: 9560 } },
  { id: "bursa", country: "TR", name: "Bursa", lat: 40.1885, lon: 29.061, timeZone: TR, official: { provider: "diyanet", id: 9335 } },
  { id: "antalya", country: "TR", name: "Antalya", lat: 36.8969, lon: 30.7133, timeZone: TR, official: { provider: "diyanet", id: 9225 } },
  { id: "konya", country: "TR", name: "Konya", lat: 37.8746, lon: 32.4932, timeZone: TR, official: { provider: "diyanet", id: 9676 } },
  { id: "adana", country: "TR", name: "Adana", lat: 37.0, lon: 35.3213, timeZone: TR, official: { provider: "diyanet", id: 9146 } },
  { id: "gaziantep", country: "TR", name: "Gaziantep", lat: 37.0662, lon: 37.3833, timeZone: TR, official: { provider: "diyanet", id: 9479 } },
  { id: "kayseri", country: "TR", name: "Kayseri", lat: 38.7312, lon: 35.4787, timeZone: TR, official: { provider: "diyanet", id: 9620 } },
  { id: "trabzon", country: "TR", name: "Trabzon", lat: 41.0027, lon: 39.7168, timeZone: TR, official: { provider: "diyanet", id: 9905 } },
  { id: "diyarbakir", country: "TR", name: "Diyarbakır", lat: 37.9144, lon: 40.2306, timeZone: TR, official: { provider: "diyanet", id: 9402 } },
  { id: "samsun", country: "TR", name: "Samsun", lat: 41.2867, lon: 36.33, timeZone: TR, official: { provider: "diyanet", id: 9819 } },
  { id: "eskisehir", country: "TR", name: "Eskişehir", lat: 39.7767, lon: 30.5206, timeZone: TR, official: { provider: "diyanet", id: 9470 } },
  { id: "erzurum", country: "TR", name: "Erzurum", lat: 39.9043, lon: 41.2679, timeZone: TR, official: { provider: "diyanet", id: 9451 } },
  { id: "sanliurfa", country: "TR", name: "Şanlıurfa", lat: 37.1591, lon: 38.7969, timeZone: TR, official: { provider: "diyanet", id: 9831 } },
  { id: "malatya", country: "TR", name: "Malatya", lat: 38.3552, lon: 38.3095, timeZone: TR, official: { provider: "diyanet", id: 9703 } },
  { id: "sakarya", country: "TR", name: "Sakarya", lat: 40.7569, lon: 30.3781, timeZone: TR, official: { provider: "diyanet", id: 9807 } },
  { id: "kocaeli", country: "TR", name: "Kocaeli", lat: 40.8533, lon: 29.8815, timeZone: TR, official: { provider: "diyanet", id: 9654 } },
  { id: "van", country: "TR", name: "Van", lat: 38.4891, lon: 43.4089, timeZone: TR, official: { provider: "diyanet", id: 9930 } },
  { id: "denizli", country: "TR", name: "Denizli", lat: 37.7765, lon: 29.0864, timeZone: TR, official: { provider: "diyanet", id: 9392 } },
];

export function cityById(id: string | null | undefined): City | undefined {
  return CITIES.find((c) => c.id === id);
}

/** Great-circle distance in km. */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(bLat - aLat);
  const dLon = r(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Nearest supported city, or null when the position is farther than `maxKm` from all of them. */
export function nearestCity(lat: number, lon: number, maxKm = 150): City | null {
  let best: City | null = null;
  let bestKm = Infinity;
  for (const c of CITIES) {
    const km = distanceKm(lat, lon, c.lat, c.lon);
    if (km < bestKm) {
      best = c;
      bestKm = km;
    }
  }
  return bestKm <= maxKm ? best : null;
}
