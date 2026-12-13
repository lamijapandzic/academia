/** Lower-case and strip diacritics, so "dzennet" finds "džennet" and "sukur" finds "şükür". */
export function fold(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[̀-ͯ’‘'`-]/g, "");
}
