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
  // Other provincial centres (coordinates: turkiye-api datasets, MIT; ilçe ids: Diyanet).
  { id: "adiyaman", country: "TR", name: "Adıyaman", lat: 37.7603, lon: 38.2773, timeZone: TR, official: { provider: "diyanet", id: 9158 } },
  { id: "afyonkarahisar", country: "TR", name: "Afyonkarahisar", lat: 38.7569, lon: 30.5387, timeZone: TR, official: { provider: "diyanet", id: 9167 } },
  { id: "aksaray", country: "TR", name: "Aksaray", lat: 38.3705, lon: 34.0269, timeZone: TR, official: { provider: "diyanet", id: 9193 } },
  { id: "amasya", country: "TR", name: "Amasya", lat: 40.6503, lon: 35.8329, timeZone: TR, official: { provider: "diyanet", id: 9198 } },
  { id: "ardahan", country: "TR", name: "Ardahan", lat: 41.1103, lon: 42.7036, timeZone: TR, official: { provider: "diyanet", id: 9238 } },
  { id: "artvin", country: "TR", name: "Artvin", lat: 41.1831, lon: 41.8287, timeZone: TR, official: { provider: "diyanet", id: 9246 } },
  { id: "aydin", country: "TR", name: "Aydın", lat: 37.8484, lon: 27.8436, timeZone: TR, official: { provider: "diyanet", id: 9252 } },
  { id: "agri", country: "TR", name: "Ağrı", lat: 39.7191, lon: 43.0505, timeZone: TR, official: { provider: "diyanet", id: 9185 } },
  { id: "balikesir", country: "TR", name: "Balıkesir", lat: 39.6474, lon: 27.888, timeZone: TR, official: { provider: "diyanet", id: 9270 } },
  { id: "bartin", country: "TR", name: "Bartın", lat: 41.635, lon: 32.3366, timeZone: TR, official: { provider: "diyanet", id: 9285 } },
  { id: "batman", country: "TR", name: "Batman", lat: 37.8836, lon: 41.1278, timeZone: TR, official: { provider: "diyanet", id: 9288 } },
  { id: "bayburt", country: "TR", name: "Bayburt", lat: 40.2552, lon: 40.2205, timeZone: TR, official: { provider: "diyanet", id: 9295 } },
  { id: "bilecik", country: "TR", name: "Bilecik", lat: 40.1435, lon: 29.9753, timeZone: TR, official: { provider: "diyanet", id: 9297 } },
  { id: "bingol", country: "TR", name: "Bingöl", lat: 38.8861, lon: 40.4972, timeZone: TR, official: { provider: "diyanet", id: 9303 } },
  { id: "bitlis", country: "TR", name: "Bitlis", lat: 38.4021, lon: 42.1085, timeZone: TR, official: { provider: "diyanet", id: 9311 } },
  { id: "bolu", country: "TR", name: "Bolu", lat: 40.7333, lon: 31.611, timeZone: TR, official: { provider: "diyanet", id: 9315 } },
  { id: "burdur", country: "TR", name: "Burdur", lat: 37.7248, lon: 30.2887, timeZone: TR, official: { provider: "diyanet", id: 9327 } },
  { id: "canakkale", country: "TR", name: "Çanakkale", lat: 40.1463, lon: 26.4029, timeZone: TR, official: { provider: "diyanet", id: 9352 } },
  { id: "cankiri", country: "TR", name: "Çankırı", lat: 40.5972, lon: 33.6213, timeZone: TR, official: { provider: "diyanet", id: 9359 } },
  { id: "corum", country: "TR", name: "Çorum", lat: 40.5499, lon: 34.9537, timeZone: TR, official: { provider: "diyanet", id: 9370 } },
  { id: "duzce", country: "TR", name: "Düzce", lat: 40.8392, lon: 31.1595, timeZone: TR, official: { provider: "diyanet", id: 9414 } },
  { id: "edirne", country: "TR", name: "Edirne", lat: 41.6759, lon: 26.5587, timeZone: TR, official: { provider: "diyanet", id: 9419 } },
  { id: "elazig", country: "TR", name: "Elazığ", lat: 38.6747, lon: 39.2227, timeZone: TR, official: { provider: "diyanet", id: 9432 } },
  { id: "erzincan", country: "TR", name: "Erzincan", lat: 39.7468, lon: 39.491, timeZone: TR, official: { provider: "diyanet", id: 9440 } },
  { id: "giresun", country: "TR", name: "Giresun", lat: 40.9174, lon: 38.3848, timeZone: TR, official: { provider: "diyanet", id: 9494 } },
  { id: "gumushane", country: "TR", name: "Gümüşhane", lat: 40.4618, lon: 39.4757, timeZone: TR, official: { provider: "diyanet", id: 9501 } },
  { id: "hakkari", country: "TR", name: "Hakkari", lat: 37.5767, lon: 43.7378, timeZone: TR, official: { provider: "diyanet", id: 9507 } },
  { id: "hatay", country: "TR", name: "Hatay", lat: 36.2025, lon: 36.1603, timeZone: TR, official: { provider: "diyanet", id: 20089 } },
  { id: "isparta", country: "TR", name: "Isparta", lat: 37.7637, lon: 30.5551, timeZone: TR, official: { provider: "diyanet", id: 9528 } },
  { id: "igdir", country: "TR", name: "Iğdır", lat: 39.9219, lon: 44.0468, timeZone: TR, official: { provider: "diyanet", id: 9522 } },
  { id: "kahramanmaras", country: "TR", name: "Kahramanmaraş", lat: 37.5813, lon: 36.9275, timeZone: TR, official: { provider: "diyanet", id: 9577 } },
  { id: "karabuk", country: "TR", name: "Karabük", lat: 41.1955, lon: 32.6231, timeZone: TR, official: { provider: "diyanet", id: 9581 } },
  { id: "karaman", country: "TR", name: "Karaman", lat: 37.1809, lon: 33.2195, timeZone: TR, official: { provider: "diyanet", id: 9587 } },
  { id: "kars", country: "TR", name: "Kars", lat: 40.6071, lon: 43.0948, timeZone: TR, official: { provider: "diyanet", id: 9594 } },
  { id: "kastamonu", country: "TR", name: "Kastamonu", lat: 41.3765, lon: 33.777, timeZone: TR, official: { provider: "diyanet", id: 9609 } },
  { id: "kilis", country: "TR", name: "Kilis", lat: 36.7166, lon: 37.1146, timeZone: TR, official: { provider: "diyanet", id: 9629 } },
  { id: "kutahya", country: "TR", name: "Kütahya", lat: 39.4199, lon: 29.9858, timeZone: TR, official: { provider: "diyanet", id: 9689 } },
  { id: "kirklareli", country: "TR", name: "Kırklareli", lat: 41.737, lon: 27.2236, timeZone: TR, official: { provider: "diyanet", id: 9638 } },
  { id: "kirikkale", country: "TR", name: "Kırıkkale", lat: 39.841, lon: 33.5059, timeZone: TR, official: { provider: "diyanet", id: 9635 } },
  { id: "kirsehir", country: "TR", name: "Kırşehir", lat: 39.1461, lon: 34.1606, timeZone: TR, official: { provider: "diyanet", id: 9646 } },
  { id: "manisa", country: "TR", name: "Manisa", lat: 38.6126, lon: 27.4334, timeZone: TR, official: { provider: "diyanet", id: 9716 } },
  { id: "mardin", country: "TR", name: "Mardin", lat: 37.3133, lon: 40.7354, timeZone: TR, official: { provider: "diyanet", id: 9726 } },
  { id: "mersin", country: "TR", name: "Mersin", lat: 36.7978, lon: 34.6298, timeZone: TR, official: { provider: "diyanet", id: 9737 } },
  { id: "mugla", country: "TR", name: "Muğla", lat: 37.2152, lon: 28.3637, timeZone: TR, official: { provider: "diyanet", id: 9747 } },
  { id: "mus", country: "TR", name: "Muş", lat: 38.7322, lon: 41.4899, timeZone: TR, official: { provider: "diyanet", id: 9755 } },
  { id: "nevsehir", country: "TR", name: "Nevşehir", lat: 38.625, lon: 34.7151, timeZone: TR, official: { provider: "diyanet", id: 9760 } },
  { id: "nigde", country: "TR", name: "Niğde", lat: 37.9698, lon: 34.6764, timeZone: TR, official: { provider: "diyanet", id: 9766 } },
  { id: "ordu", country: "TR", name: "Ordu", lat: 40.9852, lon: 37.8798, timeZone: TR, official: { provider: "diyanet", id: 9782 } },
  { id: "osmaniye", country: "TR", name: "Osmaniye", lat: 37.0734, lon: 36.2508, timeZone: TR, official: { provider: "diyanet", id: 9788 } },
  { id: "rize", country: "TR", name: "Rize", lat: 41.0248, lon: 40.5199, timeZone: TR, official: { provider: "diyanet", id: 9799 } },
  { id: "siirt", country: "TR", name: "Siirt", lat: 37.9274, lon: 41.9422, timeZone: TR, official: { provider: "diyanet", id: 9839 } },
  { id: "sinop", country: "TR", name: "Sinop", lat: 42.0266, lon: 35.1512, timeZone: TR, official: { provider: "diyanet", id: 9847 } },
  { id: "sivas", country: "TR", name: "Sivas", lat: 39.7504, lon: 37.0145, timeZone: TR, official: { provider: "diyanet", id: 9868 } },
  { id: "sirnak", country: "TR", name: "Şırnak", lat: 37.522, lon: 42.457, timeZone: TR, official: { provider: "diyanet", id: 9854 } },
  { id: "tekirdag", country: "TR", name: "Tekirdağ", lat: 40.9781, lon: 27.5108, timeZone: TR, official: { provider: "diyanet", id: 9879 } },
  { id: "tokat", country: "TR", name: "Tokat", lat: 40.3234, lon: 36.5522, timeZone: TR, official: { provider: "diyanet", id: 9887 } },
  { id: "tunceli", country: "TR", name: "Tunceli", lat: 39.1061, lon: 39.5483, timeZone: TR, official: { provider: "diyanet", id: 9914 } },
  { id: "usak", country: "TR", name: "Uşak", lat: 38.674, lon: 29.4058, timeZone: TR, official: { provider: "diyanet", id: 9919 } },
  { id: "yalova", country: "TR", name: "Yalova", lat: 40.6583, lon: 29.27, timeZone: TR, official: { provider: "diyanet", id: 9935 } },
  { id: "yozgat", country: "TR", name: "Yozgat", lat: 39.8222, lon: 34.8081, timeZone: TR, official: { provider: "diyanet", id: 9949 } },
  { id: "zonguldak", country: "TR", name: "Zonguldak", lat: 41.4527, lon: 31.7876, timeZone: TR, official: { provider: "diyanet", id: 9955 } },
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
