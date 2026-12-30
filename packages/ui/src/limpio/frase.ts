/* Los textos de siempre vienen en rótulo («0.4 MI», «QUEDAN 2 H», «LA MÁS VOTADA · 3 VOTOS»); el estilo Limpio los dice como frase. Solo cambia palabras TODO en mayúsculas;
   las horas, los estados y las siglas se quedan. Sin React: vale en el servidor y en el navegador. */
const SIGLAS = new Set(["AM", "PM", "PA", "NY", "NJ", "TV", "DJ", "ID", "ITIN", "CDL", "GED", "ESL", "EBT", "SNAP", "WIC", "VIP", "RSVP", "OK", "QR", "BYOB", "II", "III", "IV", "XL", "XXL", "USA"]);
export function bajito(s: string): string {
  return s.replace(/[\p{L}\p{M}'’]+/gu, (w) => (w.length < 2 || SIGLAS.has(w) || w !== w.toUpperCase() ? w : w.toLowerCase())).replace(/(\p{L}) (Y|O)(?= \p{Ll})/gu, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/(\d) H(?=$|[\s,.·])/g, "$1 h");
}
export const mayu = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/* Como frase, y con comas en vez de puntos medios (así habla el dibujo). */
export const enFrase = (s: string | null | undefined): string => mayu(bajito(s ?? "")).replace(/\s*·\s*/g, ", ");
/* En español se dice «Recoger»: «Pickup» solo en inglés. */
export const recoger = (s: string, es: boolean): string => (es ? s.replace(/\bpick-?up\b/gi, (m) => (m.charAt(0) === "P" ? "Recoger" : "recoger")) : s);
/* Un nombre dentro de una frase («a 0.4 mi, barbería»): en español baja su primera letra; en inglés no («Dominican»), y las siglas tampoco. */
export const seguido = (s: string, es: boolean): string => (es && /^\p{Lu}(\p{Ll}| )/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/* Un dato suelto dentro de una línea, sin puntos medios: «Sáb · 8–10 AM» es una sola cosa («Sáb 8–10 AM»); lo demás, con coma. */
export const enLinea = (s: string): string => s.replace(/^(\p{L}+(?: \d+)?) · (?=\d)/u, "$1 ").replace(/ · /g, ", ");
/* La última línea de una tarjeta: uno o dos datos enteros que quepan; lo demás está en su página. */
export function dosDatos(datos: readonly string[], cabe = 38): string {
  const L = datos.filter(Boolean), uno = L[0] ?? "", dos = L.slice(1).find((x) => uno.length + 2 + x.length <= cabe);
  return dos ? `${uno}, ${dos}` : uno;
}
/* «0.4 mi» dentro de una frase en español: «a 0.4 mi». */
export const aMillas = (s: string, es: boolean): string => (es ? s.replace(/^(?=\d[\d.,]*\+? mi\b)/, "a ") : s);
