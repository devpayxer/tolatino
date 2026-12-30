/* Los textos de siempre vienen en rótulo («0.4 MI», «QUEDAN 2 H», «LA MÁS VOTADA · 3 VOTOS»); el estilo Limpio los dice como frase. Solo cambia palabras TODO en mayúsculas;
   las horas, los estados y las siglas se quedan. Sin React: vale en el servidor y en el navegador. */
const SIGLAS = new Set(["AM", "PM", "PA", "NY", "NJ", "TV", "DJ", "ID", "ITIN", "CDL", "EBT", "SNAP", "WIC", "VIP", "RSVP", "OK", "QR", "BYOB", "II", "III", "IV", "XL", "XXL", "USA"]);
export function bajito(s: string): string {
  return s.replace(/[\p{L}\p{M}'’]+/gu, (w) => (w.length < 2 || SIGLAS.has(w) || w !== w.toUpperCase() ? w : w.toLowerCase())).replace(/(\d) H(?=$|[\s,.·])/g, "$1 h");
}
export const mayu = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/* Como frase, y con comas en vez de puntos medios (así habla el dibujo). */
export const enFrase = (s: string | null | undefined): string => mayu(bajito(s ?? "")).replace(/\s*·\s*/g, ", ");
/* En español se dice «Recoger»: «Pickup» solo en inglés. */
export const recoger = (s: string, es: boolean): string => (es ? s.replace(/\bpick-?up\b/gi, (m) => (m.charAt(0) === "P" ? "Recoger" : "recoger")) : s);
