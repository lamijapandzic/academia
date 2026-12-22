/**
 * Short dhikr phrases offered by the tasbih counter. Only the wording is given
 * here (no claims of virtue), so the counter does not depend on reviewed text.
 */
import type { L10n } from "./types";

export interface Dhikr {
  id: string;
  arabic: string;
  transliteration: L10n;
}

export const DHIKR: Dhikr[] = [
  { id: "subhanallah", arabic: "سُبْحَانَ اللَّهِ", transliteration: { bs: "Subhanallah", tr: "Sübhânallah" } },
  { id: "alhamdulillah", arabic: "الْحَمْدُ لِلَّهِ", transliteration: { bs: "Elhamdulillah", tr: "Elhamdülillah" } },
  { id: "allahu-akbar", arabic: "اللَّهُ أَكْبَرُ", transliteration: { bs: "Allahu ekber", tr: "Allâhu ekber" } },
  { id: "tahlil", arabic: "لَا إِلَٰهَ إِلَّا اللَّهُ", transliteration: { bs: "La ilahe illallah", tr: "Lâ ilâhe illallah" } },
  { id: "istighfar", arabic: "أَسْتَغْفِرُ اللَّهَ", transliteration: { bs: "Estagfirullah", tr: "Estağfirullah" } },
  { id: "subhanallahi-wa-bihamdihi", arabic: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", transliteration: { bs: "Subhanallahi ve bi hamdihi", tr: "Sübhânallâhi ve bi-hamdihî" } },
  { id: "subhanallahil-azim", arabic: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ", transliteration: { bs: "Subhanallahi ve bi hamdihi, subhanallahil-azim", tr: "Sübhânallâhi ve bi-hamdihî, sübhânallâhi’l-azîm" } },
  { id: "la-hawla", arabic: "لاَ حَوْلَ وَلاَ قُوَّةَ إِلاَّ بِاللَّهِ", transliteration: { bs: "La havle ve la kuvvete illa billah", tr: "Lâ havle ve lâ kuvvete illâ billâh" } },
  { id: "istighfar-tawba", arabic: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", transliteration: { bs: "Estagfirullahe ve etubu ilejh", tr: "Estağfirullâhe ve etûbü ileyh" } },
  { id: "hasbunallah", arabic: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ", transliteration: { bs: "Hasbunallahu ve ni’mel-vekil", tr: "Hasbünallâhu ve ni’me’l-vekîl" } },
  { id: "salawat", arabic: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", transliteration: { bs: "Allahumme salli ala Muhammed", tr: "Allâhümme salli alâ Muhammed" } },
];
