/**
 * Notification texts (bs/tr). Religious reminder texts are AWAITING
 * VERIFICATION and are only sent in preview mode until a reviewer publishes
 * them. Pure time information (prayer, sehur, iftar) carries no religious
 * claim and is marked published.
 */
import type { EventId } from "@/lib/domain/events";
import type { NotificationCategory } from "@/lib/domain/notification-prefs";
import type { Lang, VerificationStatus } from "./types";

type Text = { title: string; body: string };
type Tpl = { status: VerificationStatus; bs: Text; tr: Text };

/** Declined forms used inside sentences. bs: nominative + genitive. */
export const EVENT_FORMS: Record<EventId, { bs: { nom: string; gen: string }; tr: string }> = {
  "hijri-new-year": { bs: { nom: "Nova hidžretska godina", gen: "Nove hidžretske godine" }, tr: "Hicrî Yılbaşı" },
  ashura: { bs: { nom: "Ašura", gen: "Ašure" }, tr: "Aşure Günü" },
  raghaib: { bs: { nom: "Lejletul-regaib", gen: "Lejletul-regaiba" }, tr: "Regaip Kandili" },
  miraj: { bs: { nom: "Lejletul-mi‘radž", gen: "Lejletul-mi‘radža" }, tr: "Miraç Kandili" },
  baraah: { bs: { nom: "Lejletul-berat", gen: "Lejletul-berata" }, tr: "Berat Kandili" },
  "ramadan-start": { bs: { nom: "mjesec ramazan", gen: "mjeseca ramazana" }, tr: "Ramazan ayı" },
  "laylat-al-qadr": { bs: { nom: "Lejletul-kadr", gen: "Lejletul-kadra" }, tr: "Kadir Gecesi" },
  "eid-al-fitr": { bs: { nom: "Ramazanski bajram", gen: "Ramazanskog bajrama" }, tr: "Ramazan Bayramı" },
  "dhul-hijjah-ten": { bs: { nom: "period prvih deset dana zul-hidždže", gen: "perioda prvih deset dana zul-hidždže" }, tr: "Zilhicce’nin ilk on günü" },
  arafah: { bs: { nom: "Dan Arefata", gen: "Dana Arefata" }, tr: "Arefe Günü" },
  "eid-al-adha": { bs: { nom: "Kurban-bajram", gen: "Kurban-bajrama" }, tr: "Kurban Bayramı" },
  "white-days": { bs: { nom: "bijeli dani", gen: "bijelih dana" }, tr: "Eyyâm-ı bîz" },
};

const AWAIT: VerificationStatus = "awaiting_verification";
const TIME_ONLY: VerificationStatus = "published";

export const TEMPLATES: Record<string, Tpl> = {
  // Blessed nights (the night begins on the evening before the event day).
  "night.7": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Približava se {nom}. Upoznaj se s njenim značajem i pripremi se za dane koji dolaze." },
    tr: { title: "{tr}", body: "{tr} yaklaşıyor. Önemini öğren ve önümüzdeki günlere hazırlan." },
  },
  "night.3": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Još tri dana do {gen}. Izdvoji vrijeme za dovu i dobrovoljni ibadet." },
    tr: { title: "{tr}", body: "{tr} için son üç gün. Dua ve nafile ibadete vakit ayır." },
  },
  "night.1": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Večeras nastupa {nom}. Pročitaj više o njenom značaju." },
    tr: { title: "{tr}", body: "Bu gece {tr}. Önemi hakkında daha fazlasını oku." },
  },
  "night.0": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Danas je {nom}. Posjeti aplikaciju i pročitaj relevantne informacije." },
    tr: { title: "{tr}", body: "{tr} mübarek olsun. İlgili bilgileri okumak için uygulamayı aç." },
  },
  // Single days (Ashura, Arafah, Hijri new year).
  "day.7": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Za sedam dana je {nom}. Upoznaj se sa značajem ovog dana i pripremi se." },
    tr: { title: "{tr}", body: "{tr} için bir hafta kaldı. Bu günün önemini öğren ve hazırlan." },
  },
  "day.3": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Još tri dana do {gen}. Pripremi se na vrijeme." },
    tr: { title: "{tr}", body: "{tr} için son üç gün. Şimdiden hazırlan." },
  },
  "day.1": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Sutra je {nom}. Pročitaj više o značaju i preporučenom ibadetu." },
    tr: { title: "{tr}", body: "Yarın {tr}. Önemini ve tavsiye edilen ibadetleri oku." },
  },
  "day.0": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Danas je {nom}. Posjeti aplikaciju i pročitaj relevantne informacije." },
    tr: { title: "{tr}", body: "Bugün {tr}. İlgili bilgileri okumak için uygulamayı aç." },
  },
  // Seasons (Ramadan, first ten days of Dhul-Hijjah).
  "season.7": {
    status: AWAIT,
    bs: { title: "{Nom}", body: "Za sedam dana počinje {nom}. Pripremi se na vrijeme." },
    tr: { title: "{tr}", body: "{tr} bir hafta sonra başlıyor. Şimdiden hazırlan." },
  },
  "season.3": {
    status: AWAIT,
    bs: { title: "{Nom}", body: "Još tri dana do {gen}." },
    tr: { title: "{tr}", body: "{tr} üç gün sonra başlıyor." },
  },
  "season.1": {
    status: AWAIT,
    bs: { title: "{Nom}", body: "Sutra počinje {nom}. Pročitaj šta preporučuje Sunnet." },
    tr: { title: "{tr}", body: "{tr} yarın başlıyor. Sünnette tavsiye edilenleri oku." },
  },
  "season.0": {
    status: AWAIT,
    bs: { title: "{Nom}", body: "Danas počinje {nom}. Neka je hajirli!" },
    tr: { title: "{tr}", body: "{tr} bugün başladı. Hayırlı olsun!" },
  },
  // Eids.
  "holiday.7": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Za sedam dana je {nom}." },
    tr: { title: "{tr}", body: "{tr} için bir hafta kaldı." },
  },
  "holiday.3": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Još tri dana do {gen}." },
    tr: { title: "{tr}", body: "{tr} için son üç gün." },
  },
  "holiday.1": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Sutra je {nom}. Pročitaj o bajram-namazu i bajramskim sunnetima." },
    tr: { title: "{tr}", body: "Yarın {tr}. Bayram namazı ve bayram sünnetleri hakkında oku." },
  },
  "holiday.0": {
    status: AWAIT,
    bs: { title: "{nom}", body: "Bajram šerif mubarek olsun! Danas je {nom}." },
    tr: { title: "{tr}", body: "Bayramınız mübarek olsun! Bugün {tr}." },
  },
  custom: {
    status: AWAIT,
    bs: { title: "{nom}", body: "Podsjetnik: {nom} – {when}." },
    tr: { title: "{tr}", body: "Hatırlatma: {tr} – {when}." },
  },
  friday: {
    status: AWAIT,
    bs: { title: "Džuma", body: "Danas je petak – džuma. Donesi salavat na Poslanika, a.s., i pripremi se za džuma-namaz." },
    tr: { title: "Cuma", body: "Bugün cuma. Peygamberimize (s.a.v.) salavat getir ve cuma namazına hazırlan." },
  },
  white_days: {
    status: AWAIT,
    bs: { title: "Bijeli dani", body: "Sutra počinju bijeli dani (13., 14. i 15. {month}). Sunnet je postiti ove dane." },
    tr: { title: "Eyyâm-ı bîz", body: "Yarın eyyâm-ı bîz başlıyor ({month} ayının 13, 14 ve 15. günleri). Bu günlerde oruç tutmak sünnettir." },
  },
  mon_thu: {
    status: AWAIT,
    bs: { title: "Dobrovoljni post", body: "Sutra je {weekday}. Sunnet je dobrovoljno postiti ponedjeljkom i četvrtkom." },
    tr: { title: "Nafile oruç", body: "Yarın {weekday}. Pazartesi ve perşembe nafile oruç tutmak sünnettir." },
  },
  ramadan_countdown: {
    status: AWAIT,
    bs: { title: "Ramazan", body: "Do ramazana je ostalo još {n} dana." },
    tr: { title: "Ramazan", body: "Ramazan’a {n} gün kaldı." },
  },
  sehur: {
    status: TIME_ONLY,
    bs: { title: "Sehur", body: "Zora nastupa za {min} minuta, u {time} (izračunato vrijeme)." },
    tr: { title: "Sahur", body: "İmsak vaktine {min} dakika kaldı: {time} (hesaplanmış vakit)." },
  },
  iftar: {
    status: TIME_ONLY,
    bs: { title: "Iftar", body: "Akšam je nastupio u {time} (izračunato vrijeme)." },
    tr: { title: "İftar", body: "Akşam vakti girdi: {time} (hesaplanmış vakit)." },
  },
  "prayer.before": {
    status: TIME_ONLY,
    bs: { title: "{prayer}", body: "{prayer} nastupa za {min} minuta, u {time} (izračunato vrijeme)." },
    tr: { title: "{prayer}", body: "{prayer} vaktine {min} dakika kaldı: {time} (hesaplanmış vakit)." },
  },
  "prayer.at": {
    status: TIME_ONLY,
    bs: { title: "{prayer}", body: "{prayer} – {time}. Nastupilo je vrijeme (izračunato vrijeme)." },
    tr: { title: "{prayer}", body: "{prayer} vakti girdi: {time} (hesaplanmış vakit)." },
  },
  daily_hadith: {
    status: AWAIT,
    bs: { title: "Hadis dana", body: "{text}" },
    tr: { title: "Günün hadisi", body: "{text}" },
  },
  daily_dua: {
    status: AWAIT,
    bs: { title: "Dova dana", body: "{text}" },
    tr: { title: "Günün duası", body: "{text}" },
  },
  morning_adhkar: {
    status: AWAIT,
    bs: { title: "Jutarnji zikr", body: "Vrijeme je za jutarnje dove i zikr." },
    tr: { title: "Sabah zikirleri", body: "Sabah duaları ve zikir vakti." },
  },
  evening_adhkar: {
    status: AWAIT,
    bs: { title: "Večernji zikr", body: "Vrijeme je za večernje dove i zikr prije akšama." },
    tr: { title: "Akşam zikirleri", body: "Akşamdan önce akşam duaları ve zikir vakti." },
  },
};

export type TemplateId = keyof typeof TEMPLATES;

export function renderTemplate(id: string, lang: Lang, vars: Record<string, string | number>): Text {
  const tpl = TEMPLATES[id];
  if (!tpl) throw new Error(`unknown template ${id}`);
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
  return { title: fill(tpl[lang].title), body: fill(tpl[lang].body) };
}

export function templateCategory(id: string): NotificationCategory {
  if (/^(night|day|season|holiday)\.|^custom$/.test(id)) return "event";
  if (id.startsWith("prayer.")) return "prayer";
  return id as NotificationCategory;
}
