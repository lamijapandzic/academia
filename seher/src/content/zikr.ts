/**
 * Zikr after the prayer, in the order taught in Bosnia and Herzegovina
 * (Islamic Community in BiH: "Namaz u islamskoj tradiciji Bošnjaka", 2020).
 * Each step says where it comes from: wording from the Qur'an or the hadith
 * collections is copied verbatim and checked by zikr.test.ts; what is a local
 * custom (the connecting phrases, the order, the closing dua) is labelled
 * "local" and has no Arabic that would pass as a quotation.
 * Translations, transliterations and notes await review like the other texts.
 */
import { coreDuaById } from "./duas";
import type { EvidenceType, L10n, Verification } from "./types";

export interface ZikrStep {
  id: string;
  /** Short name for the list of steps. */
  title: L10n;
  /** Verbatim Arabic from the first reference, or null for a local custom. */
  arabic: string | null;
  transliteration: L10n;
  meaning: L10n;
  /** How many times it is said. */
  count: number;
  ref: string;
  evidence: EvidenceType;
  /** Phrase said before it in BiH (local custom, transliteration only). */
  lead: L10n | null;
  note: L10n | null;
  optional: boolean;
  verification: Verification;
}

const pending: Verification = { status: "awaiting_verification", reviewer: null, verifiedAt: null };

type Def = Omit<ZikrStep, "verification" | "lead" | "note" | "optional" | "count"> & { count?: number; lead?: L10n; note?: L10n; optional?: boolean };
const z = (def: Def): ZikrStep => ({ count: 1, lead: null, note: null, optional: false, ...def, verification: pending });

const kursi = coreDuaById("ayat-al-kursi")!;
const tahlil = coreDuaById("tasbih-after-prayer")!;
const selam = coreDuaById("after-salam")!;

export const ZIKR_AFTER_PRAYER: ZikrStep[] = [
  z({
    id: "istighfar", title: { bs: "Istigfar", tr: "İstiğfar" }, count: 3, ref: "Muslim, 591", evidence: "sahih",
    arabic: "أَسْتَغْفِرُ اللَّهَ",
    transliteration: { bs: "Estagfirullah.", tr: "Estağfirullah." },
    meaning: { bs: "Tražim oprost od Allaha.", tr: "Allah’tan bağışlanma dilerim." },
    note: {
      bs: "Odmah nakon selama farza. Poslanik, a.s., kad bi završio namaz, tri puta bi tražio oprost. Nakon podne, akšama i jacije u BiH se zatim klanjaju sunneti, pa se tek onda uči zikr.",
      tr: "Farzın selamından hemen sonra. Peygamberimiz namazı bitirince üç kez istiğfar ederdi. Bosna-Hersek’te öğle, akşam ve yatsıdan sonra önce sünnetler kılınır, zikir ondan sonra yapılır.",
    },
  }),
  z({
    id: "entes-selam", title: { bs: "Allahumme entes-selam", tr: "Allahümme ente’s-selâm" }, ref: selam.ref, evidence: "sahih", arabic: selam.arabic, transliteration: selam.transliteration, meaning: selam.meaning,
    note: { bs: "Uči se nakon istigfara, odmah poslije farza.", tr: "İstiğfardan sonra, farzın hemen ardından okunur." },
  }),
  z({
    id: "salawat", title: { bs: "Salavat", tr: "Salavat" }, ref: "Buhari, 3370", evidence: "sahih",
    arabic: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ، وَعَلَى آلِ مُحَمَّدٍ",
    transliteration: { bs: "Allahumme salli ala Muhammedin ve ala ali Muhammed.", tr: "Allahümme salli alâ Muhammedin ve alâ âli Muhammed." },
    meaning: { bs: "Allahu moj, blagoslovi Muhammeda i porodicu Muhammedovu.", tr: "Allah’ım! Muhammed’e ve Muhammed’in ailesine salât et." },
    lead: { bs: "Ala resulina salavat.", tr: "Alâ resûlinâ salavât." },
    note: {
      bs: "U BiH zikr počinje salavatom (mujezin kaže „Ala resulina salavat“, a svi uče salavat u sebi); to je mjesni običaj. Riječi salavata su s početka salavata kojem je Poslanik, a.s., podučio ashabe.",
      tr: "Bosna-Hersek’te zikir salavatla başlar (müezzin „Alâ resûlinâ salavât“ der, herkes içinden salavat getirir); bu yerel bir gelenektir. Salavatın sözleri Peygamberimizin sahabilere öğrettiği salavatın başından alınmıştır.",
    },
  }),
  z({
    id: "four-words", title: { bs: "Četiri riječi", tr: "Dört söz" }, ref: "Muslim, 2137", evidence: "sahih",
    arabic: "سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ وَلاَ إِلَهَ إِلاَّ اللَّهُ وَاللَّهُ أَكْبَرُ",
    transliteration: { bs: "Subhanallahi vel-hamdu lillahi ve la ilahe illallahu vallahu ekber.", tr: "Sübhânallâhi ve’l-hamdü lillâhi ve lâ ilâhe illallâhu vallâhu ekber." },
    meaning: { bs: "Slavljen neka je Allah, hvala Allahu, nema boga osim Allaha, Allah je najveći.", tr: "Allah her türlü eksiklikten münezzehtir, hamd Allah’adır, Allah’tan başka ilah yoktur, Allah en büyüktür." },
    note: { bs: "Allahu najdraže četiri riječi.", tr: "Allah’a en sevimli dört söz." },
  }),
  z({
    id: "la-hawla", title: { bs: "La havle", tr: "Lâ havle" }, ref: "Ibn Madže, 3878", evidence: "sahih",
    arabic: "لاَ حَوْلَ وَلاَ قُوَّةَ إِلاَّ بِاللَّهِ الْعَلِيِّ الْعَظِيمِ",
    transliteration: { bs: "Ve la havle ve la kuvvete illa billahil-alijjil-azim.", tr: "Ve lâ havle ve lâ kuvvete illâ billâhi’l-aliyyi’l-azîm." },
    meaning: { bs: "Nema snage ni moći osim s Allahom, Uzvišenim, Veličanstvenim.", tr: "Güç ve kuvvet ancak yüce ve büyük Allah’ladır." },
  }),
  z({
    id: "ayat-al-kursi", title: { bs: "Ajetul-kursi", tr: "Âyetü’l-kürsî" }, ref: "El-Bekare, 2:255", evidence: "quran", arabic: kursi.arabic,
    transliteration: { bs: `E’uzu billahi mineš-šejtanir-redžim. Bismillahir-rahmanir-rahim. ${kursi.transliteration.bs}`, tr: `E’ûzü billâhi mine’ş-şeytâni’r-racîm. Bismillâhi’r-rahmâni’r-rahîm. ${kursi.transliteration.tr}` },
    meaning: kursi.meaning,
    note: {
      bs: "Prije Ajetul-kursije kaže se E’uzu i Bismilla. Hadis o vrijednosti učenja Ajetul-kursije poslije svakog farza bilježe En-Nesai (Es-Sunen el-kubra) i Et-Taberani; on nije u zbirkama koje aplikacija automatski provjerava.",
      tr: "Âyetü’l-kürsî’den önce eûzü besmele çekilir. Her farzdan sonra Âyetü’l-kürsî okumanın fazileti hakkındaki hadisi Nesâî (es-Sünenü’l-kübrâ) ve Taberânî rivayet eder; bu hadis uygulamanın otomatik kontrol ettiği koleksiyonlarda yer almaz.",
    },
  }),
  z({
    id: "subhanallah", title: { bs: "Subhanallah", tr: "Sübhânallah" }, count: 33, ref: "Muslim, 2137; Muslim, 597", evidence: "sahih",
    arabic: "سُبْحَانَ اللَّهِ",
    transliteration: { bs: "Subhanallah.", tr: "Sübhânallah." },
    meaning: { bs: "Slavljen neka je Allah.", tr: "Allah her türlü eksiklikten münezzehtir." },
    lead: { bs: "Ja Rabbi zel-dželali subhanallah.", tr: "Yâ Rabbî ze’l-celâli sübhânallah." },
    note: {
      bs: "Riječi su iz hadisa o četiri Allahu najdraže riječi (Muslim, 2137), a broj od po 33 iz hadisa o tesbihu poslije namaza (Muslim, 597; Buhari, 843).",
      tr: "Sözler Allah’a en sevimli dört söz hadisinden (Müslim, 2137), otuz üçer sayısı ise namaz sonrası tesbih hadisinden alınmıştır (Müslim, 597; Buhârî, 843).",
    },
  }),
  z({
    id: "alhamdulillah", title: { bs: "Elhamdulillah", tr: "Elhamdülillah" }, count: 33, ref: "Muslim, 2137; Muslim, 597", evidence: "sahih",
    arabic: "الْحَمْدُ لِلَّهِ",
    transliteration: { bs: "Elhamdu lillah.", tr: "Elhamdülillah." },
    meaning: { bs: "Hvala Allahu.", tr: "Hamd Allah’adır." },
    lead: { bs: "Subhanel-baki da’imen elhamdu lillah. (Druga verzija: Ve bi hamdihi elhamdu lillah.)", tr: "Sübhâne’l-bâkî dâimen elhamdülillah. (Diğer şekli: Ve bi hamdihî elhamdülillah.)" },
  }),
  z({
    id: "allahu-akbar", title: { bs: "Allahu ekber", tr: "Allâhu ekber" }, count: 33, ref: "Muslim, 2137; Muslim, 597", evidence: "sahih",
    arabic: "اللَّهُ أَكْبَرُ",
    transliteration: { bs: "Allahu ekber.", tr: "Allâhu ekber." },
    meaning: { bs: "Allah je najveći.", tr: "Allah en büyüktür." },
    lead: { bs: "Rabbil-alemine teala še’nuhu, Allahu ekber.", tr: "Rabbi’l-âlemîne teâlâ şânühû, Allâhu ekber." },
  }),
  z({
    id: "tahlil", title: { bs: "Tehlil", tr: "Tehlil" }, ref: "Muslim, 597", evidence: "sahih", arabic: tahlil.arabic, transliteration: tahlil.transliteration, meaning: tahlil.meaning,
    note: {
      bs: "Ko poslije svakog namaza izgovori po 33 puta subhanallah, elhamdulillah i Allahu ekber, a stotinu upotpuni ovim riječima, oprošteni su mu grijesi makar ih bilo koliko morske pjene.",
      tr: "Her namazdan sonra otuz üçer kez sübhânallah, elhamdülillah ve Allâhu ekber deyip yüzü bu sözle tamamlayanın günahları deniz köpüğü kadar olsa bile bağışlanır.",
    },
  }),
  z({
    id: "rahmeten", title: { bs: "Ve ma erselnake", tr: "Ve mâ erselnâke" }, ref: "El-Enbija, 21:107", evidence: "quran",
    arabic: "وَمَا أَرْسَلْنَاكَ إِلَّا رَحْمَةً لِلْعَالَمِينَ",
    transliteration: { bs: "Ve ma erselnake illa rahmeten lil-alemin.", tr: "Ve mâ erselnâke illâ rahmeten li’l-âlemîn." },
    meaning: { bs: "A tebe smo poslali samo kao milost svjetovima.", tr: "Biz seni ancak âlemlere rahmet olarak gönderdik." },
    note: { bs: "Kur’anski ajet koji se u BiH dodaje na kraju zikra (mjesni običaj).", tr: "Bosna-Hersek’te zikrin sonuna eklenen ayet (yerel gelenek)." },
  }),
  z({
    id: "falaq", title: { bs: "Sura El-Felek", tr: "Felak suresi" }, optional: true, ref: "El-Felek, 113:1–5; Ebu Davud, 1523", evidence: "quran",
    arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ مِنْ شَرِّ مَا خَلَقَ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ",
    transliteration: { bs: "Kul e’uzu bi Rabbil-felek. Min šerri ma halak. Ve min šerri gasikin iza vekab. Ve min šerrin-neffasati fil-ukad. Ve min šerri hasidin iza hased.", tr: "Kul e’ûzü bi-Rabbi’l-felak. Min şerri mâ halak. Ve min şerri ğâsikın izâ vekab. Ve min şerri’n-neffâsâti fi’l-ukad. Ve min şerri hâsidin izâ hased." },
    meaning: { bs: "Reci: ‘Utječem se Gospodaru svitanja, od zla onoga što je stvorio, od zla noći kada se spusti tama, od zla onih koji pušu u čvorove i od zla zavidnika kada zavidi.’", tr: "De ki: Yarattığı şeylerin şerrinden, karanlığı çöktüğünde gecenin şerrinden, düğümlere üfleyenlerin şerrinden ve haset ettiğinde hasetçinin şerrinden sabahın Rabbine sığınırım." },
    note: { bs: "Poslanik, a.s., naredio je Ukbi b. Amiru da poslije svakog namaza uči sure zaštite (Ebu Davud, 1523). Nisu dio zikra koji predvodi mujezin.", tr: "Peygamberimiz Ukbe b. Âmir’e her namazdan sonra koruma surelerini okumasını emretmiştir (Ebû Dâvûd, 1523). Müezzinin yönettiği zikrin parçası değildir." },
  }),
  z({
    id: "nas", title: { bs: "Sura En-Nas", tr: "Nâs suresi" }, optional: true, ref: "En-Nas, 114:1–6; Ebu Davud, 1523", evidence: "quran",
    arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ قُلْ أَعُوذُ بِرَبِّ النَّاسِ مَلِكِ النَّاسِ إِلَٰهِ النَّاسِ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ مِنَ الْجِنَّةِ وَالنَّاسِ",
    transliteration: { bs: "Kul e’uzu bi Rabbin-nas. Melikin-nas. Ilahin-nas. Min šerril-vesvasil-hannas. Ellezi juvesvisu fi sudurin-nas. Minel-džinneti ven-nas.", tr: "Kul e’ûzü bi-Rabbi’n-nâs. Meliki’n-nâs. İlâhi’n-nâs. Min şerri’l-vesvâsi’l-hannâs. Ellezî yüvesvisü fî sudûri’n-nâs. Mine’l-cinneti ve’n-nâs." },
    meaning: { bs: "Reci: ‘Utječem se Gospodaru ljudi, Vladaru ljudi, Bogu ljudi, od zla šejtana napasnika koji se povlači, koji zle misli unosi u grudi ljudi, od džina i od ljudi.’", tr: "De ki: İnsanların Rabbine, insanların Melik’ine, insanların İlah’ına sığınırım; sinsi vesvesecinin şerrinden, o ki insanların göğüslerine vesvese verir; cinlerden ve insanlardan." },
  }),
  z({
    id: "closing-dua", title: { bs: "Namaska dova", tr: "Namaz duası" }, ref: "Praksa u BiH: Namaz u islamskoj tradiciji Bošnjaka (2020); El-Bekare, 2:201; Ibrahim, 14:40–41; Es-Saffat, 37:180–182", evidence: "local",
    arabic: null,
    transliteration: {
      bs: "E’uzu billahi mineš-šejtanir-redžim. Bismillahir-rahmanir-rahim. Elhamdu lillahi Rabbil-alemin, ves-salatu ves-selamu ala sejjidina Muhammedin ve ala alihi ve sahbihi edžme’in. Allahumme Rabbena tekabbel minna hazihis-salate kema tekabbelte min ibadikes-salihin. Allahumme habbib ilejnel-imane vel-islame vel-ihsan, ve kerrih ilejnel-kufre vel-fusuka vel-isjan. Rabbena atina fid-dunja haseneten ve fil-ahireti haseneten ve kina azaben-nar. Rabbidž’alni mukimes-salati ve min zurrijjeti, Rabbena ve tekabbel du’a. Rabbenagfir li ve li validejje ve lil-mu’minine jevme jekumul-hisab. Amin. Bi rahmetike ja erhamer-rahimin. Ve selamun alel-murselin, vel-hamdu lillahi Rabbil-alemin. El-Fatiha.",
      tr: "E’ûzü billâhi mine’ş-şeytâni’r-racîm. Bismillâhi’r-rahmâni’r-rahîm. Elhamdü lillâhi Rabbi’l-âlemîn, ve’s-salâtü ve’s-selâmü alâ seyyidinâ Muhammedin ve alâ âlihî ve sahbihî ecmaîn. Allahümme Rabbenâ tekabbel minnâ hâzihi’s-salâte kemâ tekabbelte min ibâdike’s-sâlihîn. Allahümme habbib ileyne’l-îmâne ve’l-islâme ve’l-ihsân, ve kerrih ileyne’l-küfre ve’l-füsûka ve’l-isyân. Rabbenâ âtinâ fi’d-dünyâ haseneten ve fi’l-âhireti haseneten ve kınâ azâbe’n-nâr. Rabbi’c’alnî mukîme’s-salâti ve min zürriyyetî, Rabbenâ ve tekabbel duâ. Rabbenâ’ğfir lî ve li-vâlideyye ve li’l-mü’minîne yevme yekûmü’l-hisâb. Âmîn. Bi-rahmetike yâ erhame’r-râhimîn. Ve selâmün ale’l-mürselîn, ve’l-hamdü lillâhi Rabbi’l-âlemîn. El-Fâtiha.",
    },
    meaning: {
      bs: "Utječem se Allahu od prokletog šejtana. U ime Allaha, Milostivog, Samilosnog. Hvala Allahu, Gospodaru svjetova, a blagoslov i mir na našeg prvaka Muhammeda, njegovu porodicu i sve njegove drugove. Allahu, Gospodaru naš, primi od nas ovaj namaz kao što primaš od Svojih dobrih robova. Allahu moj, učini nam dragim vjerovanje, islam i dobročinstvo, a mrskim nevjerovanje, grijeh i nepokornost. Gospodaru naš, podaj nam dobro i na ovom i na budućem svijetu i sačuvaj nas kazne vatre. Gospodaru moj, učini da ja i moji potomci redovno obavljamo namaz; Gospodaru naš, primi moju dovu. Gospodaru naš, oprosti meni, mojim roditeljima i vjernicima na Dan kada će se račun polagati. Amin. Tvojom milošću, o Najmilostiviji. Mir poslanicima, i hvala Allahu, Gospodaru svjetova. (Prouči se El-Fatiha.)",
      tr: "Kovulmuş şeytandan Allah’a sığınırım. Rahman ve Rahim olan Allah’ın adıyla. Hamd âlemlerin Rabbi Allah’adır; salât ve selam efendimiz Muhammed’e, ailesine ve bütün ashabına olsun. Allah’ım, Rabbimiz! Salih kullarından kabul ettiğin gibi bu namazı bizden de kabul et. Allah’ım! Bize imanı, İslam’ı ve ihsanı sevdir; küfrü, günahı ve isyanı çirkin göster. Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver ve bizi ateş azabından koru. Rabbim! Beni ve soyumdan gelenleri namazı dosdoğru kılanlardan eyle; Rabbimiz, duamı kabul et. Rabbimiz! Hesabın görüleceği gün beni, anne babamı ve müminleri bağışla. Âmin. Rahmetinle, ey merhametlilerin en merhametlisi. Selam peygamberlere olsun; hamd âlemlerin Rabbi Allah’adır. (Fâtiha okunur.)",
    },
    note: {
      bs: "Namaska dova kako se uči u BiH, podignutih ruku, a nakon nje se prouči El-Fatiha. Sastavljena je; doslovno iz Kur’ana su dove iz sura El-Bekare (2:201) i Ibrahim (14:40–41) i završne riječi (Es-Saffat, 37:180–182). Dova se može učiti i vlastitim riječima.",
      tr: "Bosna-Hersek’te eller kaldırılarak okunan namaz duası; ardından Fâtiha okunur. Derlenmiş bir duadır; Bakara (2:201) ve İbrâhim (14:40–41) surelerindeki dualar ile kapanış sözleri (Sâffât, 37:180–182) Kur’an’dan aynen alınmıştır. Dua kişinin kendi sözleriyle de yapılabilir.",
    },
  }),
];

export function zikrSteps(includeOptional: boolean): ZikrStep[] {
  return ZIKR_AFTER_PRAYER.filter((s) => includeOptional || !s.optional);
}
