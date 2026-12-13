/**
 * Religious texts for calendar events.
 *
 * Every item below is `awaiting_verification`: it was prepared from the cited
 * primary sources but has NOT yet been reviewed by a qualified reviewer. The
 * UI shows that state. Summaries are summaries, not quotations.
 */
import type { EventId } from "@/lib/domain/events";
import type { Dua, Evidence, L10n, Verification } from "./types";

export interface EventContent {
  name: L10n;
  short: L10n;
  about: L10n;
  evidence: Evidence[];
  worship: L10n[];
  fasting: L10n | null;
  duas: string[];
  verification: Verification;
}

const pending: Verification = { status: "awaiting_verification", reviewer: null, verifiedAt: null };

export const DUAS: Record<string, Dua> = {
  "afw": {
    id: "afw",
    arabic: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
    transliteration: "Allāhumme inneke ‘afuwwun tuḥibbu-l-‘afwe fa‘fu ‘annī",
    meaning: {
      bs: "Allahu moj, Ti si Onaj Koji prašta i voliš praštanje, pa oprosti mi.",
      tr: "Allah’ım, Sen affedicisin, affetmeyi seversin; beni affet.",
    },
    ref: "Tirmizi, 3513",
    evidence: "sahih",
    verification: pending,
  },
  "arafah": {
    id: "arafah",
    arabic:
      "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ",
    transliteration:
      "Lā ilāhe illallāhu waḥdehū lā šerīke leh, lehu-l-mulku we lehu-l-ḥamd, we huwe ‘alā kulli šej’in kadīr",
    meaning: {
      bs: "Nema boga osim Allaha, Jedinog, Koji nema sudruga. Njemu pripada vlast i Njemu pripada hvala, i On sve može.",
      tr: "Allah’tan başka ilah yoktur; O tektir, ortağı yoktur. Mülk O’nundur, hamd O’na mahsustur ve O her şeye kadirdir.",
    },
    ref: "Tirmizi, 3585",
    evidence: "hasan",
    verification: pending,
  },
};

export const EVENT_CONTENT: Record<EventId, EventContent> = {
  "hijri-new-year": {
    name: { bs: "Nova hidžretska godina", tr: "Hicrî Yılbaşı" },
    short: { bs: "Prvi dan mjeseca muharrema", tr: "Muharrem ayının ilk günü" },
    about: {
      bs: "Hidžretski kalendar počinje Poslanikovom, a.s., seobom iz Mekke u Medinu. Računanje godina od Hidžre uveo je halifa Omer, r.a. Muharrem je jedan od četiri sveta mjeseca.",
      tr: "Hicrî takvim, Peygamberimizin (s.a.v.) Mekke’den Medine’ye hicretiyle başlar. Yılların hicretten itibaren sayılmasını Hz. Ömer başlatmıştır. Muharrem, dört haram aydan biridir.",
    },
    evidence: [
      {
        type: "quran",
        ref: "Et-Tevba, 9:36",
        summary: {
          bs: "Kod Allaha je dvanaest mjeseci, od kojih su četiri sveta.",
          tr: "Allah katında aylar on ikidir; bunlardan dördü haram aylardır.",
        },
      },
      {
        type: "quran",
        ref: "Et-Tevba, 9:40",
        summary: {
          bs: "Ajet govori o Hidžri i Allahovoj pomoći Poslaniku i njegovom drugu u pećini.",
          tr: "Ayet, hicreti ve mağarada Peygamber’e ve arkadaşına Allah’ın yardımını anlatır.",
        },
      },
    ],
    worship: [
      {
        bs: "Za sam prvi dan Sunnet ne propisuje poseban ibadet; prigoda je za razmišljanje o Hidžri i lijepe namjere za novu godinu.",
        tr: "Sünnette yılın ilk günü için özel bir ibadet bildirilmemiştir; hicreti düşünmek ve yeni yıl için güzel niyetler için bir vesiledir.",
      },
    ],
    fasting: null,
    duas: [],
    verification: pending,
  },
  ashura: {
    name: { bs: "Ašura", tr: "Aşure Günü" },
    short: { bs: "10. muharrem", tr: "10 Muharrem" },
    about: {
      bs: "Deseti dan muharrema. Poslanik, a.s., postio je ovaj dan i podsticao na post, a namjeravao je postiti i deveti dan.",
      tr: "Muharrem ayının onuncu günü. Peygamberimiz (s.a.v.) bu günü oruçlu geçirmiş, oruç tutmaya teşvik etmiş ve dokuzuncu günü de tutmayı niyet etmiştir.",
    },
    evidence: [
      {
        type: "sahih",
        ref: "Muslim, 1162",
        summary: {
          bs: "Za post Ašure Poslanik, a.s., je rekao da se nada da briše grijehe prethodne godine.",
          tr: "Peygamberimiz (s.a.v.), Aşure orucunun bir önceki yılın günahlarına kefaret olmasını Allah’tan umduğunu bildirmiştir.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 2004",
        summary: {
          bs: "Poslanik, a.s., je u Medini zatekao post na Ašuru u spomen na Musaovo, a.s., spašavanje i naredio da se posti.",
          tr: "Peygamberimiz (s.a.v.), Medine’de Hz. Musa’nın kurtuluşunun anısına tutulan Aşure orucunu görmüş ve tutulmasını emretmiştir.",
        },
      },
      {
        type: "sahih",
        ref: "Muslim, 1134",
        summary: {
          bs: "Poslanik, a.s., je rekao da će, ako doživi narednu godinu, postiti i deveti dan.",
          tr: "Peygamberimiz (s.a.v.), gelecek yıla ulaşırsa dokuzuncu günü de oruçlu geçireceğini söylemiştir.",
        },
      },
    ],
    worship: [
      { bs: "Dobrovoljni post 10. muharrema, uz 9. dan.", tr: "9. günle birlikte 10 Muharrem’de nafile oruç." },
    ],
    fasting: {
      bs: "Pohvalan (sunnet) post. Preporučuje se postiti i deveti dan.",
      tr: "Nafile (sünnet) oruçtur. Dokuzuncu günün de tutulması tavsiye edilir.",
    },
    duas: [],
    verification: pending,
  },
  raghaib: {
    name: { bs: "Lejletul-regaib", tr: "Regaip Kandili" },
    short: { bs: "Noć uoči prvog petka u mjesecu redžebu", tr: "Recep ayının ilk cumasını bağlayan gece" },
    about: {
      bs: "U Bosni i Hercegovini i Turskoj ova noć se tradicionalno obilježava kao početak tri mubarek mjeseca: redžeba, ša‘bana i ramazana. Redžeb je jedan od svetih mjeseci; samo obilježavanje ove noći je lokalna tradicija.",
      tr: "Türkiye’de ve Bosna-Hersek’te bu gece, Recep, Şaban ve Ramazan’dan oluşan üç ayların başlangıcı olarak geleneksel olarak idrak edilir. Recep haram aylardandır; bu gecenin ihyası ise yerel bir gelenektir.",
    },
    evidence: [
      {
        type: "quran",
        ref: "Et-Tevba, 9:36",
        summary: {
          bs: "Četiri mjeseca su sveta.",
          tr: "Aylardan dördü haram aylardır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 3197",
        summary: {
          bs: "Poslanik, a.s., je redžeb naveo među četiri sveta mjeseca.",
          tr: "Peygamberimiz (s.a.v.), Recep’i dört haram ay arasında saymıştır.",
        },
      },
      {
        type: "local",
        ref: "Tradicija IZ u BiH i Diyaneta",
        summary: {
          bs: "Za ovu noć nema vjerodostojnog hadisa koji joj propisuje posebnu vrijednost; obilježava se kao lijepa tradicija.",
          tr: "Bu gecenin özel faziletini bildiren sahih bir hadis bulunmamaktadır; güzel bir gelenek olarak idrak edilir.",
        },
      },
      {
        type: "scholarly",
        ref: "En-Nevevi, El-Medžmu‘; Ibnul-Dževzi, El-Mevdu‘at",
        summary: {
          bs: "Učenjaci su predaju o posebnom „namazu regaib“ s utvrđenim brojem rekata ocijenili neutemeljenom.",
          tr: "Âlimler, belirli rekâtlı özel “Regaip namazı” rivayetini asılsız kabul etmişlerdir.",
        },
      },
    ],
    worship: [
      {
        bs: "Opći dobrovoljni ibadet koji je inače pohvalan: dova, istigfar, dobrovoljni namaz, učenje Kur’ana.",
        tr: "Her zaman güzel olan genel nafile ibadetler: dua, istiğfar, nafile namaz, Kur’an okumak.",
      },
    ],
    fasting: null,
    duas: [],
    verification: pending,
  },
  miraj: {
    name: { bs: "Lejletul-mi‘radž", tr: "Miraç Kandili" },
    short: { bs: "Noć uoči 27. redžeba", tr: "27 Recep gecesi" },
    about: {
      bs: "Spomen na Isra i Mi‘radž, Poslanikovo, a.s., noćno putovanje do Mesdžidul-Aksaa i uzdizanje na nebesa, kada je propisan namaz. Datum 27. redžeba je široko prihvaćen u tradiciji, ali učenjaci se razilaze oko tačnog datuma.",
      tr: "Peygamberimizin (s.a.v.) Mescid-i Aksâ’ya gece yolculuğu (İsrâ) ve göklere yükselişi (Miraç) anılır; namaz bu gecede farz kılınmıştır. 27 Recep tarihi gelenekte yaygındır, ancak âlimler kesin tarih konusunda farklı görüşlere sahiptir.",
    },
    evidence: [
      {
        type: "quran",
        ref: "El-Isra, 17:1",
        summary: {
          bs: "Allah je Svog roba noću preveo od Mesdžidul-Harama do Mesdžidul-Aksaa.",
          tr: "Allah, kulunu bir gece Mescid-i Haram’dan Mescid-i Aksâ’ya yürütmüştür.",
        },
      },
      {
        type: "quran",
        ref: "En-Nedžm, 53:13–18",
        summary: {
          bs: "Ajeti opisuju Poslanikovo viđenje kod Sidretul-muntehaa.",
          tr: "Ayetler, Peygamber’in Sidretü’l-Müntehâ’daki müşahedesini anlatır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 349; Muslim, 163",
        summary: {
          bs: "Hadis opisuje Mi‘radž i propisivanje namaza.",
          tr: "Hadis, Miraç’ı ve namazın farz kılınışını anlatır.",
        },
      },
      {
        type: "disputed",
        ref: "Datum događaja",
        summary: {
          bs: "Vjerodostojni izvori ne utvrđuju tačan datum; 27. redžeb je jedno od mišljenja.",
          tr: "Sahih kaynaklar kesin tarihi belirlemez; 27 Recep görüşlerden biridir.",
        },
      },
    ],
    worship: [
      {
        bs: "Namaz na vrijeme i razmišljanje o njegovoj vrijednosti; dova i dobrovoljni ibadet. Sunnet ne propisuje poseban namaz ili post za ovu noć.",
        tr: "Namazı vaktinde kılmak ve önemini düşünmek; dua ve nafile ibadet. Sünnette bu gece için özel bir namaz veya oruç bildirilmemiştir.",
      },
    ],
    fasting: null,
    duas: [],
    verification: pending,
  },
  baraah: {
    name: { bs: "Lejletul-berat", tr: "Berat Kandili" },
    short: { bs: "Noć uoči 15. ša‘bana", tr: "15 Şaban gecesi" },
    about: {
      bs: "Noć sredine ša‘bana. O njenoj vrijednosti prenosi se hadis o Allahovom oprostu, čiju vjerodostojnost učenjaci različito ocjenjuju. Ša‘ban je mjesec u kojem je Poslanik, a.s., najviše dobrovoljno postio.",
      tr: "Şaban ayının ortasındaki gece. Faziletine dair Allah’ın mağfiretini bildiren bir hadis rivayet edilir; âlimler bu hadisin sıhhatini farklı değerlendirmiştir. Şaban, Peygamberimizin (s.a.v.) en çok nafile oruç tuttuğu aydır.",
    },
    evidence: [
      {
        type: "disputed",
        ref: "Ibn Madže, 1390",
        summary: {
          bs: "Allah u noći polovine ša‘bana oprašta svima osim mušriku i onome ko je u svađi. Neki učenjaci ga smatraju dobrim (hasen) zbog više lanaca, drugi slabim.",
          tr: "Allah, Şaban’ın yarısı gecesinde müşrik ve kin besleyen dışındaki herkesi bağışlar. Bazı âlimler birden fazla rivayet yolu sebebiyle hasen, bazıları zayıf saymıştır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 1969; Muslim, 1156",
        summary: {
          bs: "Poslanik, a.s., nijedan mjesec osim ramazana nije postio više nego ša‘ban.",
          tr: "Peygamberimiz (s.a.v.) Ramazan dışında hiçbir ayda Şaban’dan daha çok oruç tutmamıştır.",
        },
      },
      {
        type: "scholarly",
        ref: "En-Nevevi, El-Medžmu‘",
        summary: {
          bs: "Poseban namaz od stotinu rekata za ovu noć učenjaci smatraju neutemeljenim.",
          tr: "Bu geceye mahsus yüz rekâtlık özel namazı âlimler asılsız kabul etmiştir.",
        },
      },
    ],
    worship: [
      {
        bs: "Istigfar, dova, izmirenje s ljudima s kojima smo u svađi, dobrovoljni ibadet.",
        tr: "İstiğfar, dua, küs olunan kimselerle barışmak, nafile ibadet.",
      },
    ],
    fasting: {
      bs: "Dobrovoljni post u ša‘banu je sunnet; poseban post 15. ša‘bana je predmet razilaženja učenjaka.",
      tr: "Şaban’da nafile oruç sünnettir; 15 Şaban’a özel oruç âlimler arasında ihtilaflıdır.",
    },
    duas: [],
    verification: pending,
  },
  "ramadan-start": {
    name: { bs: "Početak ramazana", tr: "Ramazan’ın başlangıcı" },
    short: { bs: "1. ramazan — prvi dan posta", tr: "1 Ramazan — orucun ilk günü" },
    about: {
      bs: "Mjesec u kojem je objavljen Kur’an i u kojem je post obavezan za svakog punoljetnog i zdravog muslimana. Teravih-namaz klanja se od noći uoči prvog dana.",
      tr: "Kur’an’ın indirildiği ve ergen, sağlıklı her Müslümana orucun farz olduğu aydır. Teravih namazı ilk günü bağlayan geceden itibaren kılınır.",
    },
    evidence: [
      {
        type: "quran",
        ref: "El-Bekare, 2:183–185",
        summary: {
          bs: "Post vam je propisan; ramazan je mjesec u kojem je objavljen Kur’an.",
          tr: "Oruç size farz kılındı; Ramazan, Kur’an’ın indirildiği aydır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 38; Muslim, 760",
        summary: {
          bs: "Ko posti ramazan iz vjerovanja i nadajući se nagradi, oprošteni su mu prethodni grijesi.",
          tr: "Ramazan orucunu inanarak ve sevabını umarak tutanın geçmiş günahları bağışlanır.",
        },
      },
    ],
    worship: [
      { bs: "Post, teravih, učenje Kur’ana, sadaka.", tr: "Oruç, teravih, Kur’an okumak, sadaka." },
    ],
    fasting: { bs: "Obavezan (farz) post cijelog mjeseca.", tr: "Ayın tamamında farz oruç." },
    duas: [],
    verification: pending,
  },
  "laylat-al-qadr": {
    name: { bs: "Lejletul-kadr", tr: "Kadir Gecesi" },
    short: { bs: "Noć uoči 27. ramazana", tr: "27 Ramazan gecesi" },
    about: {
      bs: "Noć u kojoj je počela objava Kur’ana, bolja od hiljadu mjeseci. Poslanik, a.s., je savjetovao da se traži u neparnim noćima zadnje desetine ramazana; u BiH i Turskoj tradicionalno se obilježava noć uoči 27. ramazana, što je jedno od poznatih mišljenja.",
      tr: "Kur’an’ın indirilmeye başlandığı, bin aydan hayırlı gece. Peygamberimiz (s.a.v.) Ramazan’ın son on gecesinin tek gecelerinde aranmasını tavsiye etmiştir; Türkiye’de ve Bosna-Hersek’te geleneksel olarak 27. gece idrak edilir, bu da bilinen görüşlerden biridir.",
    },
    evidence: [
      {
        type: "quran",
        ref: "El-Kadr, 97:1–5",
        summary: {
          bs: "Kur’an je objavljen u Noći kadra, koja je bolja od hiljadu mjeseci.",
          tr: "Kur’an Kadir Gecesi’nde indirilmiştir; o gece bin aydan hayırlıdır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 1901; Muslim, 760",
        summary: {
          bs: "Ko provede Noć kadra u ibadetu iz vjerovanja i nadajući se nagradi, oprošteni su mu prethodni grijesi.",
          tr: "Kadir Gecesi’ni inanarak ve sevabını umarak ibadetle geçirenin geçmiş günahları bağışlanır.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 2017",
        summary: {
          bs: "Tražite Noć kadra u neparnim noćima posljednjih deset noći ramazana.",
          tr: "Kadir Gecesi’ni Ramazan’ın son on gecesinin tek gecelerinde arayın.",
        },
      },
      {
        type: "sahih",
        ref: "Muslim, 762",
        summary: {
          bs: "Ubejj ibn Ka‘b je smatrao da je to 27. noć.",
          tr: "Übey b. Kâ‘b, bu gecenin 27. gece olduğu görüşündeydi.",
        },
      },
    ],
    worship: [
      {
        bs: "Noćni namaz, učenje Kur’ana, dova — posebno dova koju je Poslanik, a.s., podučio Aišu, r.a.",
        tr: "Gece namazı, Kur’an okumak, dua — özellikle Peygamberimizin Hz. Âişe’ye öğrettiği dua.",
      },
    ],
    fasting: null,
    duas: ["afw"],
    verification: pending,
  },
  "eid-al-fitr": {
    name: { bs: "Ramazanski bajram", tr: "Ramazan Bayramı" },
    short: { bs: "1. ševval", tr: "1 Şevval" },
    about: {
      bs: "Praznik po završetku ramazana. Klanja se bajram-namaz, a sadekatul-fitr se daje prije namaza. Post na dan bajrama nije dozvoljen.",
      tr: "Ramazan’ın bitişiyle gelen bayram. Bayram namazı kılınır; fıtır sadakası namazdan önce verilir. Bayram günü oruç tutulmaz.",
    },
    evidence: [
      {
        type: "quran",
        ref: "El-Bekare, 2:185",
        summary: {
          bs: "Da biste upotpunili broj dana i veličali Allaha što vas je uputio.",
          tr: "Sayıyı tamamlamanız ve sizi doğru yola ilettiği için Allah’ı yüceltmeniz için.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 1503",
        summary: {
          bs: "Poslanik, a.s., je propisao zekatul-fitr i naredio da se da prije izlaska na bajram-namaz.",
          tr: "Peygamberimiz (s.a.v.) fıtır sadakasını farz kılmış ve bayram namazına çıkmadan önce verilmesini emretmiştir.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 1990; Muslim, 1137",
        summary: {
          bs: "Poslanik, a.s., je zabranio post na dan Ramazanskog i Kurban-bajrama.",
          tr: "Peygamberimiz (s.a.v.) Ramazan ve Kurban bayramı günlerinde oruç tutmayı yasaklamıştır.",
        },
      },
    ],
    worship: [
      { bs: "Bajram-namaz, tekbiri, posjeta rodbini.", tr: "Bayram namazı, tekbir, akraba ziyareti." },
    ],
    fasting: { bs: "Post na dan bajrama je zabranjen.", tr: "Bayram günü oruç tutmak yasaktır." },
    duas: [],
    verification: pending,
  },
  "dhul-hijjah-ten": {
    name: { bs: "Prvih deset dana zul-hidžde", tr: "Zilhicce’nin ilk on günü" },
    short: { bs: "1.–10. zul-hidžde", tr: "1–10 Zilhicce" },
    about: {
      bs: "Dani u kojima su dobra djela Allahu najdraža. Obuhvataju Dan Arefata i prvi dan Kurban-bajrama.",
      tr: "Salih amellerin Allah’a en sevimli olduğu günlerdir. Arefe gününü ve Kurban Bayramı’nın ilk gününü kapsar.",
    },
    evidence: [
      {
        type: "sahih",
        ref: "Buhari, 969",
        summary: {
          bs: "Nema dana u kojima su dobra djela vrijednija nego u ovim danima.",
          tr: "Salih amellerin bu günlerdekinden daha faziletli olduğu günler yoktur.",
        },
      },
      {
        type: "scholarly",
        ref: "El-Fedžr, 89:1–2 (tefsir Ibn Abbasa)",
        summary: {
          bs: "Mnogi mufessiri „deset noći“ tumače kao prvih deset dana zul-hidžde.",
          tr: "Birçok müfessir “on gece”yi Zilhicce’nin ilk on günü olarak yorumlamıştır.",
        },
      },
      {
        type: "disputed",
        ref: "Ebu Davud, 2437",
        summary: {
          bs: "Predaja o postu prvih devet dana; učenjaci se razilaze o njenoj vjerodostojnosti.",
          tr: "İlk dokuz günün orucuna dair rivayet; âlimler sıhhati konusunda farklı görüştedir.",
        },
      },
    ],
    worship: [
      {
        bs: "Zikr (tekbir, tehlil, tahmid), dobrovoljni post do 9. dana, sadaka, kurban.",
        tr: "Zikir (tekbir, tehlil, tahmid), 9. güne kadar nafile oruç, sadaka, kurban.",
      },
    ],
    fasting: {
      bs: "Dobrovoljni post od 1. do 9. zul-hidžde; 10. dan (bajram) se ne posti.",
      tr: "1–9 Zilhicce nafile oruç; 10. gün (bayram) oruç tutulmaz.",
    },
    duas: [],
    verification: pending,
  },
  arafah: {
    name: { bs: "Dan Arefata", tr: "Arefe Günü" },
    short: { bs: "9. zul-hidžde", tr: "9 Zilhicce" },
    about: {
      bs: "Dan kada hadžije stoje na Arefatu, središnji obred hadža. Za one koji nisu na hadžu post ovog dana je posebno vrijedan.",
      tr: "Hacıların Arafat’ta vakfe yaptığı, haccın temel rüknü olan gün. Hacda olmayanlar için bu günün orucu çok faziletlidir.",
    },
    evidence: [
      {
        type: "sahih",
        ref: "Muslim, 1162",
        summary: {
          bs: "Poslanik, a.s., se nadao da post Dana Arefata briše grijehe prethodne i naredne godine.",
          tr: "Peygamberimiz (s.a.v.), Arefe orucunun geçmiş ve gelecek yılın günahlarına kefaret olmasını ummuştur.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 45",
        summary: {
          bs: "Ajet „Danas sam vam vjeru vašu usavršio“ (El-Maide, 5:3) objavljen je na Dan Arefata.",
          tr: "“Bugün dininizi kemale erdirdim” ayeti (Mâide, 5:3) Arefe günü inmiştir.",
        },
      },
      {
        type: "hasan",
        ref: "Tirmizi, 3585",
        summary: {
          bs: "Najbolja dova je dova na Dan Arefata.",
          tr: "Duaların en hayırlısı Arefe günü yapılan duadır.",
        },
      },
    ],
    worship: [
      { bs: "Post (za one koji nisu na hadžu), dova, zikr.", tr: "Oruç (hacda olmayanlar için), dua, zikir." },
    ],
    fasting: {
      bs: "Pohvalan (sunnet) post za one koji nisu na hadžu.",
      tr: "Hacda olmayanlar için nafile (sünnet) oruç.",
    },
    duas: ["arafah"],
    verification: pending,
  },
  "eid-al-adha": {
    name: { bs: "Kurban-bajram", tr: "Kurban Bayramı" },
    short: { bs: "10.–13. zul-hidžde", tr: "10–13 Zilhicce" },
    about: {
      bs: "Praznik kurbana, u spomen na Ibrahimovu, a.s., pokornost. Klanja se bajram-namaz i kolje kurban. Dani bajrama i dani tešrika nisu dani posta.",
      tr: "Hz. İbrahim’in teslimiyetini anan kurban bayramı. Bayram namazı kılınır ve kurban kesilir. Bayram ve teşrik günleri oruç günleri değildir.",
    },
    evidence: [
      {
        type: "quran",
        ref: "El-Kevser, 108:2",
        summary: { bs: "Zato se Gospodaru svome moli i kurban kolji.", tr: "Rabbin için namaz kıl ve kurban kes." },
      },
      {
        type: "quran",
        ref: "El-Hadždž, 22:37",
        summary: {
          bs: "Allahu ne dopiru meso i krv kurbana, nego vaša bogobojaznost.",
          tr: "Kurbanların etleri ve kanları değil, sizin takvanız Allah’a ulaşır.",
        },
      },
      {
        type: "sahih",
        ref: "Muslim, 1141",
        summary: {
          bs: "Dani tešrika su dani jela, pića i spominjanja Allaha.",
          tr: "Teşrik günleri yeme, içme ve Allah’ı anma günleridir.",
        },
      },
    ],
    worship: [
      { bs: "Bajram-namaz, kurban, tekbiri, posjeta rodbini.", tr: "Bayram namazı, kurban, teşrik tekbirleri, akraba ziyareti." },
    ],
    fasting: { bs: "Post u danima bajrama je zabranjen.", tr: "Bayram günlerinde oruç tutmak yasaktır." },
    duas: [],
    verification: pending,
  },
  "white-days": {
    name: { bs: "Bijeli dani", tr: "Eyyâm-ı bîz" },
    short: { bs: "13., 14. i 15. dan svakog hidžretskog mjeseca", tr: "Her hicrî ayın 13, 14 ve 15. günleri" },
    about: {
      bs: "Dani punog mjeseca, kada je Poslanik, a.s., preporučivao dobrovoljni post. Tri dana posta mjesečno porede se s postom cijelog mjeseca.",
      tr: "Dolunay günleri; Peygamberimiz (s.a.v.) bu günlerde nafile oruç tutmayı tavsiye etmiştir. Her ay üç gün oruç, bütün ayı oruçlu geçirmeye denk sayılmıştır.",
    },
    evidence: [
      {
        type: "hasan",
        ref: "Tirmizi, 761; Nesai, 2424",
        summary: {
          bs: "Ako postiš tri dana u mjesecu, posti 13., 14. i 15.",
          tr: "Ayda üç gün oruç tutacaksan 13, 14 ve 15. günleri tut.",
        },
      },
      {
        type: "sahih",
        ref: "Buhari, 1981",
        summary: {
          bs: "Poslanik, a.s., je oporučio Ebu Hurejri post tri dana svakog mjeseca.",
          tr: "Peygamberimiz (s.a.v.), Ebû Hüreyre’ye her ay üç gün oruç tutmayı tavsiye etmiştir.",
        },
      },
    ],
    worship: [{ bs: "Dobrovoljni post.", tr: "Nafile oruç." }],
    fasting: {
      bs: "Pohvalan (sunnet) post. Izuzetak: 13. zul-hidždže je dan tešrika i ne posti se.",
      tr: "Nafile (sünnet) oruçtur. İstisna: 13 Zilhicce teşrik günüdür, oruç tutulmaz.",
    },
    duas: [],
    verification: pending,
  },
};

/** Monday/Thursday fasting — shown as a recurring marker, not a list event. */
export const MON_THU: Pick<EventContent, "name" | "about" | "evidence" | "verification"> = {
  name: { bs: "Post ponedjeljkom i četvrtkom", tr: "Pazartesi ve perşembe orucu" },
  about: {
    bs: "Poslanik, a.s., je redovno dobrovoljno postio ponedjeljkom i četvrtkom.",
    tr: "Peygamberimiz (s.a.v.) pazartesi ve perşembe günleri düzenli olarak nafile oruç tutardı.",
  },
  evidence: [
    {
      type: "hasan",
      ref: "Tirmizi, 747",
      summary: {
        bs: "Djela se predočavaju ponedjeljkom i četvrtkom, i volim da moje djelo bude predočeno dok postim.",
        tr: "Ameller pazartesi ve perşembe arz edilir; amelimin oruçluyken arz edilmesini severim.",
      },
    },
    {
      type: "sahih",
      ref: "Muslim, 1162",
      summary: {
        bs: "Upitan o postu ponedjeljkom, rekao je da je to dan kada je rođen i kada mu je počela objava.",
        tr: "Pazartesi orucu sorulunca, o gün doğduğunu ve kendisine vahyin başladığını söylemiştir.",
      },
    },
  ],
  verification: pending,
};
