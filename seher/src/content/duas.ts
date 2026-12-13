/**
 * Dua & dhikr library. Arabic texts from the Qur'an and recognised hadith
 * collections, with exact references. Translations and transliterations were
 * prepared for this app and are AWAITING VERIFICATION (see CONTENT_MODE).
 * Qur'anic translations are translations of meaning, not the Qur'an itself.
 */
import type { EvidenceType, L10n, Verification } from "./types";

export const DUA_CATEGORIES = [
  "morning",
  "evening",
  "after_prayer",
  "quranic",
  "sunnah",
  "parents",
  "family",
  "forgiveness",
  "guidance",
  "patience",
  "protection",
  "sleep",
  "waking",
  "ramadan",
  "iftar",
  "istighfar",
  "salawat",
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

function d(def: Def): DuaEntry {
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

export const DUAS: DuaEntry[] = [
  d({
    id: "rabbana-atina", kind: "quran", categories: ["guidance"], ref: "El-Bekare, 2:201; Buhari, 6389",
    arabic: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
    transliteration: { bs: "Rabbena atina fid-dunja haseneten ve fil-ahireti haseneten ve kina azaben-nar.", tr: "Rabbenâ âtinâ fi’d-dünyâ haseneten ve fi’l-âhireti haseneten ve kınâ azâbe’n-nâr." },
    meaning: { bs: "Gospodaru naš, podaj nam dobro i na ovom i na budućem svijetu i sačuvaj nas kazne vatre.", tr: "Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver ve bizi ateş azabından koru." },
    context: { bs: "Kur’anska dova koju je Poslanik, a.s., najčešće učio (Buhari, 6389).", tr: "Peygamberimizin (s.a.v.) en çok yaptığı Kur’anî dua (Buhârî, 6389)." },
  }),
  d({
    id: "parents-mercy", kind: "quran", categories: ["parents"], ref: "El-Isra, 17:24",
    arabic: "رَّبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا",
    transliteration: { bs: "Rabbi-rhamhuma kema rebbejani sagira.", tr: "Rabbi’rhamhümâ kemâ rabbeyânî sağîrâ." },
    meaning: { bs: "Gospodaru moj, smiluj se njima oboma kao što su oni mene odgojili kad sam malen bio.", tr: "Rabbim! Onlar beni küçükken nasıl yetiştirdilerse, Sen de onlara öyle merhamet et." },
  }),
  d({
    id: "parents-forgive", kind: "quran", categories: ["parents", "forgiveness"], ref: "Ibrahim, 14:41",
    arabic: "رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ",
    transliteration: { bs: "Rabbenagfir li ve li validejje ve lil-mu’minine jevme jekumul-hisab.", tr: "Rabbenâ’ğfir lî ve li-vâlideyye ve li’l-mü’minîne yevme yekûmü’l-hisâb." },
    meaning: { bs: "Gospodaru naš, oprosti meni i roditeljima mojim i vjernicima na Dan kada će se račun polagati.", tr: "Rabbimiz! Hesabın görüleceği gün beni, anne babamı ve mü’minleri bağışla." },
  }),
  d({
    id: "family-joy", kind: "quran", categories: ["family"], ref: "El-Furkan, 25:74",
    arabic: "رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا",
    transliteration: { bs: "Rabbena heb lena min ezvadžina ve zurrijjatina kurrate a’junin vedž’alna lil-muttekine imama.", tr: "Rabbenâ heb lenâ min ezvâcinâ ve zürriyyâtinâ kurrate a’yunin ve’c’alnâ li’l-müttekîne imâmâ." },
    meaning: { bs: "Gospodaru naš, učini da nam supruge naše i djeca naša budu radost očiju naših i učini nas uzorom onima koji se boje Allaha.", tr: "Rabbimiz! Bize eşlerimizden ve çocuklarımızdan göz aydınlığı olacak kimseler bağışla ve bizi takva sahiplerine önder kıl." },
  }),
  d({
    id: "steadfast-hearts", kind: "quran", categories: ["guidance"], ref: "Ali Imran, 3:8",
    arabic: "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً إِنَّكَ أَنتَ الْوَهَّابُ",
    transliteration: { bs: "Rabbena la tuzig kulubena ba’de iz hedejtena ve heb lena min ledunke rahmeh, inneke entel-vehhab.", tr: "Rabbenâ lâ tüziğ kulûbenâ ba’de iz hedeytenâ ve heb lenâ min ledünke rahmeh, inneke ente’l-vehhâb." },
    meaning: { bs: "Gospodaru naš, ne dopusti srcima našim da skrenu nakon što si nas uputio i daruj nam Svoju milost, jer Ti si, zaista, Onaj Koji mnogo daruje.", tr: "Rabbimiz! Bizi doğru yola ilettikten sonra kalplerimizi kaydırma; bize katından rahmet bağışla. Şüphesiz Sen çok bağışlayansın." },
  }),
  d({
    id: "pour-patience", kind: "quran", categories: ["patience"], ref: "El-Bekare, 2:250",
    arabic: "رَبَّنَا أَفْرِغْ عَلَيْنَا صَبْرًا وَثَبِّتْ أَقْدَامَنَا وَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ",
    transliteration: { bs: "Rabbena efrig alejna sabren ve sebbit akdamena vensurna alel-kavmil-kafirin.", tr: "Rabbenâ efriğ aleynâ sabran ve sebbit akdâmenâ ve’nsurnâ ale’l-kavmi’l-kâfirîn." },
    meaning: { bs: "Gospodaru naš, obaspi nas strpljenjem, učvrsti korake naše i pomozi nam protiv naroda koji ne vjeruje.", tr: "Rabbimiz! Üzerimize sabır yağdır, ayaklarımızı sabit kıl ve kâfirler topluluğuna karşı bize yardım et." },
  }),
  d({
    id: "adam", kind: "quran", categories: ["forgiveness"], ref: "El-A‘raf, 7:23",
    arabic: "رَبَّنَا ظَلَمْنَا أَنفُسَنَا وَإِن لَّمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ",
    transliteration: { bs: "Rabbena zalemna enfusena ve in lem tagfir lena ve terhamna lenekunenne minel-hasirin.", tr: "Rabbenâ zalemnâ enfüsenâ ve in lem tağfir lenâ ve terhamnâ le-nekûnenne mine’l-hâsirîn." },
    meaning: { bs: "Gospodaru naš, sami smo sebi nepravdu učinili, pa ako nam ne oprostiš i ne smiluješ nam se, bit ćemo sigurno od izgubljenih.", tr: "Rabbimiz! Biz kendimize zulmettik. Eğer bizi bağışlamaz ve bize merhamet etmezsen mutlaka hüsrana uğrayanlardan oluruz." },
    context: { bs: "Dova Adema, a.s., i njegove supruge.", tr: "Hz. Âdem’in ve eşinin duası." },
  }),
  d({
    id: "more-knowledge", kind: "quran", categories: ["guidance"], ref: "Ta-Ha, 20:114",
    arabic: "رَّبِّ زِدْنِي عِلْمًا",
    transliteration: { bs: "Rabbi zidni ilma.", tr: "Rabbi zidnî ilmâ." },
    meaning: { bs: "Gospodaru moj, povećaj mi znanje.", tr: "Rabbim! İlmimi artır." },
  }),
  d({
    id: "hasbunallah", kind: "quran", categories: ["patience", "protection"], ref: "Ali Imran, 3:173; Buhari, 4563",
    arabic: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ",
    transliteration: { bs: "Hasbunallahu ve ni’mel-vekil.", tr: "Hasbünallâhu ve ni’me’l-vekîl." },
    meaning: { bs: "Dovoljan nam je Allah, a divan je On zaštitnik.", tr: "Allah bize yeter, O ne güzel vekildir." },
    context: { bs: "Ove riječi su izgovorili Ibrahim, a.s., i Muhammed, a.s., u teškim trenucima (Buhari, 4563).", tr: "Bu sözleri Hz. İbrahim ve Hz. Muhammed zor anlarda söylemiştir (Buhârî, 4563)." },
  }),
  d({
    id: "yunus", kind: "quran", categories: ["forgiveness", "patience"], ref: "El-Enbija, 21:87; Tirmizi, 3505",
    arabic: "لَا إِلَهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ",
    transliteration: { bs: "La ilahe illa ente subhaneke inni kuntu minez-zalimin.", tr: "Lâ ilâhe illâ ente sübhâneke innî küntü mine’z-zâlimîn." },
    meaning: { bs: "Nema boga osim Tebe, slavljen neka si! Ja sam, zaista, bio od onih koji su sami sebi nepravdu činili.", tr: "Senden başka ilah yoktur. Seni tenzih ederim. Gerçekten ben zalimlerden oldum." },
    context: { bs: "Dova Junusa, a.s., u utrobi ribe.", tr: "Hz. Yûnus’un balığın karnındaki duası." },
  }),
  d({
    id: "open-chest", kind: "quran", categories: ["guidance"], ref: "Ta-Ha, 20:25–26",
    arabic: "رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي",
    transliteration: { bs: "Rabbišrah li sadri ve jessir li emri.", tr: "Rabbi’şrah lî sadrî ve yessir lî emrî." },
    meaning: { bs: "Gospodaru moj, raširi mi prsa moja i olakšaj mi posao moj.", tr: "Rabbim! Göğsümü genişlet, işimi kolaylaştır." },
    context: { bs: "Dova Musaa, a.s.", tr: "Hz. Mûsâ’nın duası." },
  }),
  d({
    id: "sayyid-istighfar", kind: "sunnah", categories: ["istighfar", "forgiveness", "morning", "evening"], ref: "Buhari, 6306",
    arabic:
      "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
    transliteration: {
      bs: "Allahumme ente Rabbi, la ilahe illa ente, halekteni ve ene abduke, ve ene ala ahdike ve va’dike mesteta’tu, e’uzu bike min šerri ma sana’tu, ebu’u leke bi ni’metike alejje, ve ebu’u leke bi zenbi, fagfir li, fe innehu la jagfiruz-zunube illa ente.",
      tr: "Allâhümme ente Rabbî, lâ ilâhe illâ ente, halaktenî ve ene abdüke, ve ene alâ ahdike ve va’dike mesteta’tü, eûzü bike min şerri mâ sana’tü, ebûü leke bi-ni’metike aleyye, ve ebûü leke bi-zenbî, fağfir lî, fe-innehû lâ yağfiru’z-zünûbe illâ ente.",
    },
    meaning: {
      bs: "Allahu moj, Ti si moj Gospodar, nema boga osim Tebe. Ti si me stvorio i ja sam Tvoj rob. Držim se zavjeta i obećanja Tebi koliko mogu. Utječem Ti se od zla onoga što sam učinio. Priznajem Tvoju blagodat prema meni i priznajem svoj grijeh, pa mi oprosti, jer grijehe ne oprašta niko osim Tebe.",
      tr: "Allah’ım! Sen benim Rabbimsin. Senden başka ilah yoktur. Beni Sen yarattın, ben Senin kulunum. Gücüm yettiğince Sana verdiğim söz ve ahdin üzerindeyim. Yaptıklarımın şerrinden Sana sığınırım. Bana verdiğin nimetleri ikrar eder, günahımı itiraf ederim. Beni bağışla; çünkü günahları ancak Sen bağışlarsın.",
    },
    context: {
      bs: "Najodabraniji istigfar (sejjidul-istigfar). Ko ga s uvjerenjem prouči danju pa umre prije večeri, ili noću pa umre prije jutra, bit će od stanovnika Dženneta.",
      tr: "Seyyidü’l-istiğfar. Kim inanarak gündüz okur da akşam olmadan ölürse, ya da gece okur da sabah olmadan ölürse cennet ehlindendir.",
    },
  }),
  d({
    id: "after-salam", kind: "sunnah", categories: ["after_prayer", "istighfar"], ref: "Muslim, 591",
    arabic: "أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ، أَسْتَغْفِرُ اللَّهَ. اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ",
    transliteration: { bs: "Estagfirullah (3×). Allahumme entes-selamu ve minkes-selamu, tebarekte ja zel-dželali vel-ikram.", tr: "Estağfirullah (3 defa). Allâhümme ente’s-selâmü ve minke’s-selâm, tebârekte yâ ze’l-celâli ve’l-ikrâm." },
    meaning: { bs: "Tražim oprost od Allaha (tri puta). Allahu moj, Ti si Mir i od Tebe je mir. Uzvišen si, o Ti Koji posjeduješ veličanstvo i plemenitost.", tr: "Allah’tan bağışlanma dilerim (üç defa). Allah’ım! Sen selamsın, selamet Sendendir. Ey celal ve ikram sahibi, Sen ne yücesin." },
    context: { bs: "Poslanik, a.s., je ovo učio odmah po završetku obaveznog namaza.", tr: "Peygamberimiz (s.a.v.) bunu farz namazı bitirir bitirmez söylerdi." },
  }),
  d({
    id: "tasbih-after-prayer", kind: "sunnah", categories: ["after_prayer"], ref: "Muslim, 597",
    arabic: "سُبْحَانَ اللَّهِ (٣٣)، الْحَمْدُ لِلَّهِ (٣٣)، اللَّهُ أَكْبَرُ (٣٣)، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
    transliteration: { bs: "Subhanallah (33×), Elhamdulillah (33×), Allahu ekber (33×), La ilahe illallahu vahdehu la šerike leh, lehul-mulku ve lehul-hamdu ve huve ala kulli šej’in kadir.", tr: "Sübhânallah (33), Elhamdülillah (33), Allâhu ekber (33), Lâ ilâhe illallâhu vahdehû lâ şerîke leh, lehü’l-mülkü ve lehü’l-hamdü ve hüve alâ külli şey’in kadîr." },
    meaning: { bs: "Slavljen neka je Allah; hvala Allahu; Allah je najveći. Nema boga osim Allaha, Jedinog, Koji nema sudruga; Njemu pripada vlast i hvala i On sve može.", tr: "Allah’ı tenzih ederim; hamd Allah’a mahsustur; Allah en büyüktür. Allah’tan başka ilah yoktur, O tektir, ortağı yoktur; mülk O’nundur, hamd O’na mahsustur ve O her şeye kadirdir." },
    context: { bs: "Ko ovo prouči nakon svakog namaza, oprošteni su mu grijesi makar ih bilo koliko morske pjene.", tr: "Her namazdan sonra bunu söyleyenin günahları deniz köpüğü kadar olsa bile bağışlanır." },
  }),
  d({
    id: "ayat-al-kursi", kind: "quran", categories: ["after_prayer", "sleep", "protection"], ref: "El-Bekare, 2:255; Buhari, 2311",
    arabic:
      "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ",
    transliteration: {
      bs: "Allahu la ilahe illa huvel-hajjul-kajjum, la te’huzuhu sinetun ve la nevm, lehu ma fis-semavati ve ma fil-erd, men zellezi ješfe’u indehu illa bi iznih, ja’lemu ma bejne ejdihim ve ma halfehum, ve la juhitune bi šej’in min ilmihi illa bima šae, vesi’a kursijjuhus-semavati vel-erd, ve la je’uduhu hifzuhuma, ve huvel-alijjul-azim.",
      tr: "Allâhu lâ ilâhe illâ hüve’l-hayyü’l-kayyûm, lâ te’huzühû sinetün ve lâ nevm, lehû mâ fi’s-semâvâti ve mâ fi’l-ard, men ze’llezî yeşfeu indehû illâ bi-iznih, ya’lemü mâ beyne eydîhim ve mâ halfehüm, ve lâ yuhîtûne bi-şey’in min ilmihî illâ bimâ şâ’, vesia kürsiyyühü’s-semâvâti ve’l-ard, ve lâ yeûdühû hıfzuhümâ, ve hüve’l-aliyyü’l-azîm.",
    },
    meaning: {
      bs: "Allah je – nema boga osim Njega – Živi i Vječni Održavatelj. Ne obuzima Ga ni drijemež ni san. Njegovo je ono što je na nebesima i ono što je na Zemlji. Ko se može pred Njim zauzimati, osim s Njegovim dopuštenjem? On zna šta je bilo prije njih i šta će biti poslije njih, a oni od Njegovog znanja obuhvataju samo onoliko koliko On hoće. Njegova Kursija obuhvata nebesa i Zemlju i Njemu ne dosađuje čuvanje njihovo. On je Svevišnji, Veličanstveni.",
      tr: "Allah, O’ndan başka ilah yoktur; diridir, her şeyi ayakta tutandır. O’nu ne uyuklama tutar ne de uyku. Göklerdeki ve yerdeki her şey O’nundur. İzni olmadan O’nun katında kim şefaat edebilir? O, kullarının önlerindekini ve arkalarındakini bilir. Onlar O’nun ilminden, kendisinin dilediği kadarından başka bir şey kavrayamazlar. O’nun kürsüsü gökleri ve yeri kaplar; onları korumak O’na ağır gelmez. O yücedir, büyüktür.",
    },
    context: { bs: "Ajetul-kursijja. Ko je prouči pred spavanje, nad njim će bdjeti čuvar od Allaha do jutra (Buhari, 2311).", tr: "Âyetü’l-kürsî. Uyumadan önce okuyanı sabaha kadar Allah’tan bir koruyucu korur (Buhârî, 2311)." },
  }),
  d({
    id: "bika-asbahna", kind: "sunnah", categories: ["morning"], ref: "Tirmizi, 3391; Ebu Davud, 5068", evidence: "hasan",
    arabic: "اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ",
    transliteration: { bs: "Allahumme bike asbahna, ve bike emsejna, ve bike nahja, ve bike nemutu, ve ilejken-nušur.", tr: "Allâhümme bike asbahnâ ve bike emseynâ ve bike nahyâ ve bike nemûtü ve ileyke’n-nüşûr." },
    meaning: { bs: "Allahu moj, s Tobom smo osvanuli i s Tobom omrknuli, s Tobom živimo i s Tobom umiremo, i Tebi je proživljenje.", tr: "Allah’ım! Seninle sabaha ulaştık, Seninle akşama ulaştık; Seninle yaşar, Seninle ölürüz. Dönüş Sanadır." },
  }),
  d({
    id: "bika-amsayna", kind: "sunnah", categories: ["evening"], ref: "Tirmizi, 3391; Ebu Davud, 5068", evidence: "hasan",
    arabic: "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ",
    transliteration: { bs: "Allahumme bike emsejna, ve bike asbahna, ve bike nahja, ve bike nemutu, ve ilejkel-mesir.", tr: "Allâhümme bike emseynâ ve bike asbahnâ ve bike nahyâ ve bike nemûtü ve ileyke’l-masîr." },
    meaning: { bs: "Allahu moj, s Tobom smo omrknuli i s Tobom osvanuli, s Tobom živimo i s Tobom umiremo, i Tebi je povratak.", tr: "Allah’ım! Seninle akşama ulaştık, Seninle sabaha ulaştık; Seninle yaşar, Seninle ölürüz. Varış Sanadır." },
  }),
  d({
    id: "bismillah-protection", kind: "sunnah", categories: ["protection", "morning", "evening"], ref: "Ebu Davud, 5088; Tirmizi, 3388", evidence: "hasan", repeat: 3,
    arabic: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ",
    transliteration: { bs: "Bismillahillezi la jedurru me’asmihi šej’un fil-erdi ve la fis-semai ve huves-semi’ul-alim.", tr: "Bismillâhillezî lâ yedurru mea’smihî şey’ün fi’l-ardı ve lâ fi’s-semâi ve hüve’s-semîu’l-alîm." },
    meaning: { bs: "U ime Allaha, uz Čije ime ništa ne može nauditi ni na Zemlji ni na nebu, a On sve čuje i sve zna.", tr: "Adıyla birlikte yerde ve gökte hiçbir şeyin zarar veremeyeceği Allah’ın adıyla. O her şeyi işitendir, bilendir." },
    context: { bs: "Uči se tri puta ujutro i tri puta navečer.", tr: "Sabah üç, akşam üç defa okunur." },
  }),
  d({
    id: "perfect-words", kind: "sunnah", categories: ["protection", "evening"], ref: "Muslim, 2708",
    arabic: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
    transliteration: { bs: "E’uzu bi kelimatillahit-tammati min šerri ma halek.", tr: "Eûzü bi-kelimâtillâhi’t-tâmmâti min şerri mâ halak." },
    meaning: { bs: "Utječem se Allahovim savršenim riječima od zla onoga što je stvorio.", tr: "Yarattıklarının şerrinden Allah’ın eksiksiz kelimelerine sığınırım." },
    context: { bs: "Ko odsjedne na nekom mjestu i ovo izgovori, ništa mu neće nauditi dok s tog mjesta ne ode.", tr: "Bir yere konaklayıp bunu söyleyene, oradan ayrılıncaya kadar hiçbir şey zarar vermez." },
  }),
  d({
    id: "subhanallah-wa-bihamdihi", kind: "sunnah", categories: ["morning", "evening"], ref: "Muslim, 2692", repeat: 100,
    arabic: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
    transliteration: { bs: "Subhanallahi ve bihamdihi.", tr: "Sübhânallâhi ve bi-hamdihî." },
    meaning: { bs: "Slavljen neka je Allah i hvala Njemu.", tr: "Allah’ı hamd ile tesbih ederim." },
    context: { bs: "Ko ovo izgovori stotinu puta ujutro i navečer, na Sudnjem danu niko neće donijeti ništa bolje, osim onoga ko je rekao isto ili više.", tr: "Sabah ve akşam yüz defa söyleyenden daha üstün bir şeyle kıyamet günü kimse gelemez; ancak aynısını veya fazlasını söyleyen müstesna." },
  }),
  d({
    id: "before-sleep", kind: "sunnah", categories: ["sleep"], ref: "Buhari, 6324",
    arabic: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
    transliteration: { bs: "Bismikallahumme emutu ve ahja.", tr: "Bismike’llâhümme emûtü ve ahyâ." },
    meaning: { bs: "S Tvojim imenom, Allahu moj, umirem i oživljavam.", tr: "Allah’ım! Senin adınla ölür ve dirilirim." },
  }),
  d({
    id: "upon-waking", kind: "sunnah", categories: ["waking"], ref: "Buhari, 6312",
    arabic: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ",
    transliteration: { bs: "Elhamdu lillahillezi ahjana ba’de ma ematena ve ilejhin-nušur.", tr: "Elhamdü lillâhillezî ahyânâ ba’de mâ emâtenâ ve ileyhi’n-nüşûr." },
    meaning: { bs: "Hvala Allahu Koji nas je oživio nakon što nas je usmrtio, i Njemu je proživljenje.", tr: "Bizi öldürdükten sonra dirilten Allah’a hamd olsun. Dönüş O’nadır." },
  }),
  d({
    id: "iftar", kind: "sunnah", categories: ["iftar", "ramadan"], ref: "Ebu Davud, 2357", evidence: "hasan",
    arabic: "ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ",
    transliteration: { bs: "Zehebez-zameu vebtelletil-uruku ve sebetel-edžru inšallah.", tr: "Zehebe’z-zameü ve’btelleti’l-urûku ve sebete’l-ecru inşâallah." },
    meaning: { bs: "Otišla je žeđ, ovlažile su se žile i nagrada je potvrđena, ako Allah da.", tr: "Susuzluk gitti, damarlar ıslandı, Allah dilerse sevap da sabit oldu." },
    context: { bs: "Poslanik, a.s., je ovo govorio kada bi iftario.", tr: "Peygamberimiz (s.a.v.) iftar ettiğinde bunu söylerdi." },
  }),
  d({
    id: "afw", kind: "sunnah", categories: ["ramadan", "forgiveness"], ref: "Tirmizi, 3513",
    arabic: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
    transliteration: { bs: "Allahumme inneke afuvvun tuhibbul-afve fa’fu anni.", tr: "Allâhümme inneke afüvvün tühibbü’l-afve fa’fü annî." },
    meaning: { bs: "Allahu moj, Ti si Onaj Koji prašta i voliš praštanje, pa oprosti mi.", tr: "Allah’ım, Sen affedicisin, affetmeyi seversin; beni affet." },
    context: { bs: "Dova koju je Poslanik, a.s., podučio Aišu, r.a., za Noć kadra.", tr: "Peygamberimizin (s.a.v.) Kadir Gecesi için Hz. Âişe’ye öğrettiği dua." },
  }),
  d({
    id: "arafah", kind: "sunnah", categories: ["guidance"], ref: "Tirmizi, 3585", evidence: "hasan",
    arabic: "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
    transliteration: { bs: "La ilahe illallahu vahdehu la šerike leh, lehul-mulku ve lehul-hamdu, ve huve ala kulli šej’in kadir.", tr: "Lâ ilâhe illallâhu vahdehû lâ şerîke leh, lehü’l-mülkü ve lehü’l-hamdü ve hüve alâ külli şey’in kadîr." },
    meaning: { bs: "Nema boga osim Allaha, Jedinog, Koji nema sudruga. Njemu pripada vlast i Njemu pripada hvala, i On sve može.", tr: "Allah’tan başka ilah yoktur; O tektir, ortağı yoktur. Mülk O’nundur, hamd O’na mahsustur ve O her şeye kadirdir." },
    context: { bs: "Najbolje što su Poslanik, a.s., i poslanici prije njega rekli na Dan Arefata.", tr: "Arefe günü Peygamberimizin ve önceki peygamberlerin söylediği en hayırlı söz." },
  }),
  d({
    id: "worry-grief", kind: "sunnah", categories: ["patience", "protection"], ref: "Buhari, 6369",
    arabic: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ",
    transliteration: { bs: "Allahumme inni e’uzu bike minel-hemmi vel-hazen, vel-adžzi vel-kesel, vel-buhli vel-džubn, ve dale’id-dejni ve galebetir-ridžal.", tr: "Allâhümme innî eûzü bike mine’l-hemmi ve’l-hazen, ve’l-aczi ve’l-kesel, ve’l-buhli ve’l-cübn, ve dala’i’d-deyni ve ğalebeti’r-ricâl." },
    meaning: { bs: "Allahu moj, utječem Ti se od brige i tuge, od nemoći i lijenosti, od škrtosti i kukavičluka, od tereta duga i od nasilja ljudi.", tr: "Allah’ım! Kaygıdan ve hüzünden, acizlikten ve tembellikten, cimrilikten ve korkaklıktan, borcun ağırlığından ve insanların baskısından Sana sığınırım." },
  }),
  d({
    id: "guidance-taqwa", kind: "sunnah", categories: ["guidance"], ref: "Muslim, 2721",
    arabic: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى",
    transliteration: { bs: "Allahumme inni es’elukel-huda vet-tuka vel-afafe vel-gina.", tr: "Allâhümme innî es’elüke’l-hüdâ ve’t-tükâ ve’l-afâfe ve’l-ğınâ." },
    meaning: { bs: "Allahu moj, molim Te za uputu, bogobojaznost, čednost i neovisnost od ljudi.", tr: "Allah’ım! Senden hidayet, takva, iffet ve gönül zenginliği isterim." },
  }),
  d({
    id: "turner-of-hearts", kind: "sunnah", categories: ["guidance"], ref: "Tirmizi, 2140", evidence: "hasan",
    arabic: "يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ",
    transliteration: { bs: "Ja mukallibel-kulub, sebbit kalbi ala dinik.", tr: "Yâ mukallibe’l-kulûb, sebbit kalbî alâ dînik." },
    meaning: { bs: "O Ti Koji srca okrećeš, učvrsti moje srce u Tvojoj vjeri.", tr: "Ey kalpleri halden hale çeviren! Kalbimi dinin üzere sabit kıl." },
  }),
  d({
    id: "istighfar-tawba", kind: "sunnah", categories: ["istighfar", "forgiveness"], ref: "Buhari, 6307",
    arabic: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ",
    transliteration: { bs: "Estagfirullahe ve etubu ilejh.", tr: "Estağfirullâhe ve etûbü ileyh." },
    meaning: { bs: "Tražim oprost od Allaha i Njemu se kajem.", tr: "Allah’tan bağışlanma diler, O’na tövbe ederim." },
    context: { bs: "Poslanik, a.s., je rekao da traži oprost i kaje se Allahu više od sedamdeset puta dnevno.", tr: "Peygamberimiz (s.a.v.), günde yetmiş defadan fazla Allah’tan bağışlanma dileyip tövbe ettiğini söylemiştir." },
  }),
  d({
    id: "salawat-ibrahimiyya", kind: "sunnah", categories: ["salawat"], ref: "Buhari, 3370",
    arabic:
      "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ",
    transliteration: {
      bs: "Allahumme salli ala Muhammedin ve ala ali Muhammed, kema sallejte ala Ibrahime ve ala ali Ibrahim, inneke hamidun medžid. Allahumme barik ala Muhammedin ve ala ali Muhammed, kema barekte ala Ibrahime ve ala ali Ibrahim, inneke hamidun medžid.",
      tr: "Allâhümme salli alâ Muhammedin ve alâ âli Muhammed, kemâ salleyte alâ İbrâhîme ve alâ âli İbrâhîm, inneke hamîdün mecîd. Allâhümme bârik alâ Muhammedin ve alâ âli Muhammed, kemâ bârakte alâ İbrâhîme ve alâ âli İbrâhîm, inneke hamîdün mecîd.",
    },
    meaning: {
      bs: "Allahu moj, blagoslovi Muhammeda i porodicu Muhammedovu kao što si blagoslovio Ibrahima i porodicu Ibrahimovu; Ti si, zaista, Hvaljeni i Slavljeni. Allahu moj, daj berićet Muhammedu i porodici Muhammedovoj kao što si dao berićet Ibrahimu i porodici Ibrahimovoj; Ti si, zaista, Hvaljeni i Slavljeni.",
      tr: "Allah’ım! İbrahim’e ve İbrahim’in ailesine salât ettiğin gibi Muhammed’e ve Muhammed’in ailesine de salât et. Şüphesiz Sen övülmeye layık ve şanı yüce olansın. Allah’ım! İbrahim’e ve İbrahim’in ailesine bereket verdiğin gibi Muhammed’e ve Muhammed’in ailesine de bereket ver. Şüphesiz Sen övülmeye layık ve şanı yüce olansın.",
    },
    context: { bs: "Salavat kojem je Poslanik, a.s., podučio ashabe kada su ga pitali kako da donose salavat na njega.", tr: "Peygamberimizin (s.a.v.), kendisine nasıl salavat getireceklerini soran sahabilere öğrettiği salavat." },
  }),
  d({
    id: "salawat-short", kind: "sunnah", categories: ["salawat"], ref: "El-Ahzab, 33:56; Muslim, 408",
    arabic: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
    transliteration: { bs: "Allahumme salli ala Muhammed.", tr: "Allâhümme salli alâ Muhammed." },
    meaning: { bs: "Allahu moj, blagoslovi Muhammeda.", tr: "Allah’ım! Muhammed’e salât et." },
    context: { bs: "Ko donese jedan salavat na Poslanika, a.s., Allah ga za to blagoslovi deset puta (Muslim, 408).", tr: "Peygamberimize bir salavat getirene Allah on rahmet eder (Müslim, 408)." },
  }),
];

export function duaById(id: string): DuaEntry | undefined {
  return DUAS.find((x) => x.id === id);
}
