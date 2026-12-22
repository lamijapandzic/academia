# Changelog

## Unreleased

- Vercel preview deployments (every branch except main, private behind Vercel's login by default) build in
  preview content mode automatically, so reviewers can see texts awaiting verification on a phone. Production
  is unchanged, and notifications from a preview deployment always use production mode.
- Dua library grows from 31 to 198 duas in 33 categories, arranged by occasion: morning and evening, sleep and
  waking, home and clothes, wudu, adhan and mosque, duas in the prayer, witr and qunut, istikhara, food and
  guests, travel, rain, wind and the new moon, illness, death and janaza, distress, debt, family, social
  courtesies, dhikr and hajj. 47 Qur'anic duas (Tanzil text) and 120 from the Sunnah (Buhari, Muslim, Tirmizi,
  Ebu Davud, Ibn Madže), each a verbatim excerpt of the cited hadith; hadiths graded weak (e.g. Tirmizi 3389,
  Ebu Davud 5081) and duas without a source in the Qur'an or these collections were left out. Translations
  and transliterations were written for the app and await review like the rest. *Rabbišrah li sadri* now
  covers Ta-Ha 20:25–28.
- The library (`duas-all.ts`, `duas-library.ts`) loads only on the dua page and, on demand, in the tesbih;
  the daily dua on the home screen and in notifications comes from the 31 general duas. The active category
  chip scrolls into view.
- All 81 Turkish provincial centres (was 20), each with its own Diyanet timetable; coordinates from the
  turkiye-api datasets (MIT). Migration `0004` adds the locations and stores every city's vaktija.ba / Diyanet id.
- Official prayer times. Bosnia and Herzegovina: IZ BiH vaktija from vaktija.ba; Türkiye: Diyanet İşleri
  Başkanlığı (namazvakitleri.diyanet.gov.tr). New `/api/vakat`, server cache in `prayer_days`, device cache for
  offline use with automatic refresh; clock changes come from the source. The vaktija, home, Ramadan timetable
  and notifications use them; the MWL estimate is only a labelled fallback, and prayer reminders are never
  planned at estimated times.
- Calendar (dark theme): Hijri day number of the selected cell now meets contrast requirements.
- Arabic texts of all 31 hadiths and 31 duas compared word for word with the cited originals (hadith-api,
  public domain; Tanzil Quran Text) and replaced with verbatim excerpts. Corrections: evening dua
  (Tirmizi 3391) ends with *en-nušur*; *worry-grief* (Buhari 6369) has *el-džubn* before *el-buhl*; *afw*
  (Tirmizi 3513) includes *kerimun*; *after-salam* and *tasbih-after-prayer* now contain only the wording
  quoted in Muslim 591/597, with the istighfar and the 33× counts in the note; Qur'anic duas use the Tanzil
  text. References reordered so the source with the exact wording comes first.
- Original texts vendored in `src/content/sources/` with a unit test that re-checks every text offline.
- Settings: "Izvori arapskih tekstova" with attribution to Tanzil Project and hadith-api.
