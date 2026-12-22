/** Dua model: categories, entry type and the helper that fills defaults. */
import type { EvidenceType, L10n, Verification } from "./types";

export const DUA_CATEGORIES = [
  "morning",
  "evening",
  "after_prayer",
  "sleep",
  "waking",
  "home",
  "toilet_wudu",
  "mosque",
  "prayer",
  "witr",
  "istikhara",
  "food",
  "travel",
  "weather",
  "illness",
  "death",
  "distress",
  "debt",
  "family",
  "parents",
  "social",
  "forgiveness",
  "istighfar",
  "guidance",
  "patience",
  "protection",
  "dhikr",
  "salawat",
  "ramadan",
  "iftar",
  "hajj",
  "quranic",
  "sunnah",
] as const;
export type DuaCategory = (typeof DUA_CATEGORIES)[number];

export const DUA_CATEGORY_NAMES: Record<DuaCategory, L10n> = {
  morning: { bs: "Jutarnje dove", tr: "Sabah duaları" },
  evening: { bs: "Večernje dove", tr: "Akşam duaları" },
  after_prayer: { bs: "Zikr nakon namaza", tr: "Namaz sonrası zikir" },
  quranic: { bs: "Kur’anske dove", tr: "Kur’anî dualar" },
  sunnah: { bs: "Dove iz Sunneta", tr: "Sünnetteki dualar" },
  parents: { bs: "Dove za roditelje", tr: "Anne baba için dualar" },
  family: { bs: "Dove za porodicu", tr: "Aile için dualar" },
  forgiveness: { bs: "Dove za oprost", tr: "Bağışlanma duaları" },
  guidance: { bs: "Dove za uputu", tr: "Hidayet duaları" },
  patience: { bs: "Dove za strpljenje", tr: "Sabır duaları" },
  protection: { bs: "Dove za zaštitu", tr: "Korunma duaları" },
  sleep: { bs: "Prije spavanja", tr: "Uyumadan önce" },
  waking: { bs: "Nakon buđenja", tr: "Uyanınca" },
  ramadan: { bs: "Ramazanske dove", tr: "Ramazan duaları" },
  iftar: { bs: "Dova za iftar", tr: "İftar duası" },
  istighfar: { bs: "Istigfar", tr: "İstiğfar" },
  salawat: { bs: "Salavati", tr: "Salavatlar" },
  home: { bs: "Kuća, odjeća i pijaca", tr: "Ev, elbise ve çarşı" },
  toilet_wudu: { bs: "Abdest i nužda", tr: "Abdest ve tuvalet" },
  mosque: { bs: "Ezan i džamija", tr: "Ezan ve mescit" },
  prayer: { bs: "Dove u namazu", tr: "Namazdaki dualar" },
  witr: { bs: "Vitr i kunut", tr: "Vitir ve kunut" },
  istikhara: { bs: "Istihara", tr: "İstihare" },
  food: { bs: "Jelo, piće i gost", tr: "Yemek, içecek ve misafir" },
  travel: { bs: "Putovanje", tr: "Yolculuk" },
  weather: { bs: "Kiša, vjetar i mlađak", tr: "Yağmur, rüzgâr ve hilal" },
  illness: { bs: "Bolest i posjeta bolesniku", tr: "Hastalık ve hasta ziyareti" },
  death: { bs: "Smrt, dženaza i mezarje", tr: "Ölüm, cenaze ve kabir" },
  distress: { bs: "Briga i nevolja", tr: "Sıkıntı ve keder" },
  debt: { bs: "Dug i opskrba", tr: "Borç ve rızık" },
  social: { bs: "Lijepe riječi i druženje", tr: "Güzel sözler ve sohbet" },
  dhikr: { bs: "Zikr", tr: "Zikir" },
  hajj: { bs: "Hadž i umra", tr: "Hac ve umre" },
};

export interface DuaEntry {
  id: string;
  kind: "quran" | "sunnah";
  categories: DuaCategory[];
  arabic: string;
  transliteration: L10n;
  meaning: L10n;
  context: L10n | null;
  ref: string;
  evidence: EvidenceType;
  /** How many times the Sunnah mentions reciting it, if specified. */
  repeat: number | null;
  verification: Verification;
}

const pending: Verification = { status: "awaiting_verification", reviewer: null, verifiedAt: null };

type Def = Omit<DuaEntry, "verification" | "categories" | "context" | "repeat" | "evidence"> & {
  categories: DuaCategory[];
  context?: L10n;
  repeat?: number;
  evidence?: EvidenceType;
};

export function d(def: Def): DuaEntry {
  const categories = [...def.categories];
  const kindCat: DuaCategory = def.kind === "quran" ? "quranic" : "sunnah";
  if (!categories.includes(kindCat)) categories.push(kindCat);
  return {
    ...def,
    categories,
    context: def.context ?? null,
    repeat: def.repeat ?? null,
    evidence: def.evidence ?? (def.kind === "quran" ? "quran" : "sahih"),
    verification: pending,
  };
}
