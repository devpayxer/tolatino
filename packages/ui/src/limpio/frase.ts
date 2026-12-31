/* Los textos de siempre vienen en rótulo («0.4 MI», «QUEDAN 2 H», «LA MÁS VOTADA · 3 VOTOS»); el estilo Limpio los dice como frase. Solo cambia palabras TODO en mayúsculas;
   las horas, los estados y las siglas se quedan. Sin React: vale en el servidor y en el navegador. */
const SIGLAS = new Set(["AM", "PM", "PA", "NY", "NJ", "TV", "DJ", "ID", "ITIN", "CDL", "GED", "ESL", "EBT", "SNAP", "WIC", "VIP", "RSVP", "OK", "QR", "BYOB", "II", "III", "IV", "XL", "XXL", "USA"]);
export function bajito(s: string): string {
  return s.replace(/[\p{L}\p{M}'’]+/gu, (w) => (w.length < 2 || SIGLAS.has(w) || w !== w.toUpperCase() ? w : w.toLowerCase())).replace(/(\p{L}) (Y|O)(?= \p{Ll})/gu, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/(\d) H(?=$|[\s,.·])/g, "$1 h");
}
export const mayu = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/* Como frase, y con comas en vez de puntos medios (así habla el dibujo). */
export const enFrase = (s: string | null | undefined): string => mayu(bajito(s ?? "")).replace(/\s*·\s*/g, ", ");
/* La hora de un negocio abierto en una tarjeta: «Hasta 8 PM», «Abierto 24 horas». */
export const horaAbierto = (estado: string): string => enFrase(estado.replace(/^(Abierto|Open) · (?=24)/, "$1 ").replace(/^(Abierto|Open) · /, ""));
/* En español se dice «Recoger»: «Pickup» solo en inglés. */
export const recoger = (s: string, es: boolean): string => (es ? s.replace(/\bpick-?up\b/gi, (m) => (m.charAt(0) === "P" ? "Recoger" : "recoger")) : s);
/* Un nombre dentro de una frase («a 0.4 mi, barbería»): en español baja su primera letra; en inglés no («Dominican»), y las siglas tampoco. */
export const seguido = (s: string, es: boolean): string => (es && /^\p{Lu}(\p{Ll}| )/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/* Un dato suelto dentro de una línea, sin puntos medios: «Sáb · 8–10 AM» es una sola cosa («Sáb 8–10 AM»); lo demás, con coma. */
export const enLinea = (s: string | null | undefined): string => (s ?? "").replace(/^(\p{L}+(?: \d+)?) · (?=\d)/u, "$1 ").replace(/ · /g, ", ");
/* Los datos de un negocio en el orden del modelo: primero el delivery, con su precio y su tiempo en un solo dato («Delivery $5, 45 min»). */
export function deliveryPrimero(L: readonly string[]): string[] {
  const d = L.filter((x) => /delivery/i.test(x)), otros = L.filter((x) => !/delivery/i.test(x)), min = d.find((x) => /^delivery \d+ min$/i.test(x)), cobro = d.find((x) => /^(?:delivery )?\$[\d.]+(?: delivery)?$/i.test(x));
  if (!min || !cobro) return [...d, ...otros];
  return [`Delivery ${/\$[\d.]+/.exec(cobro)![0]}, ${/\d+ min/.exec(min)![0]}`, ...d.filter((x) => x !== min && x !== cobro), ...otros];
}
/* La última línea de una tarjeta: uno o dos datos enteros que quepan; lo demás está en su página. */
export function dosDatos(datos: readonly string[], es: boolean, cabe = 38): string {
  const L = datos.filter(Boolean), uno = L[0] ?? "", dos = L.slice(1).find((x) => uno.length + 2 + x.length <= cabe);
  return dos ? `${uno}, ${seguido(dos, es)}` : uno;
}
/* La línea del modelo, dicha siempre igual: «Delivery $5, 45 min»; sin tiempo de delivery, «Delivery $4, recoger 20 min»; y si solo es recoger, «Para recoger, 30 min». Vale también para la frase
   que el negocio escribió («Pickup en 30 min · envío $5.99»). */
const RECOGER = /^(?:para )?(?:pick-?up|recoger)(?: en| in)?,? (\d+ min)\b(?:, )?/i;
export function lineaNegocio(datos: readonly string[], es: boolean): string {
  let min = ""; const L: string[] = [];
  for (const d of datos) { const m = RECOGER.exec(d); if (!m) { if (d) L.push(d); continue; } min ||= m[1]!; const resto = d.slice(m[0].length); if (resto) L.push(...resto.split(", ").map((x) => mayu(x.replace(/^(?:env[ií]o|delivery)(?= (?:hoy |today )?\$)/i, "Delivery")))); }
  const D = deliveryPrimero(L), lleva = /^delivery\b|^free delivery|^\$[\d.]+ delivery/i.test(D[0] ?? "");
  if (min && !lleva) return es ? `Para recoger, ${min}` : `Pickup, ${min}`; // solo recoger: una sola forma; lo demás está en su página
  if (min && !/\d+ min\b/.test(D[0]!)) D.splice(1, 0, es ? `Recoger ${min}` : `Pickup ${min}`);
  return recoger(dosDatos(D, es), es).replace(/, Pickup (?=\d)/, ", pickup ");
}
/* «0.4 mi» dentro de una frase en español: «a 0.4 mi». */
export const aMillas = (s: string, es: boolean): string => (es ? s.replace(/^(?=\d[\d.,]*\+? mi\b)/, "a ") : s);
/* Un texto largo en pocas palabras ENTERAS, sin puntos suspensivos: hasta el primer corte natural o las palabras que quepan, y nunca termina en «de», «con», «la»… */
const SUELTAS = /(?:[\s,.:;·+&–—-]+(?:a|al|de|del|la|el|los|las|un|una|y|e|o|en|con|por|para|desde|solo|que|su|tu|at|for|from|the|an|and|or|of|in|on|with|only|to|your|don|doña))*[\s,.:;·+&–—-]*$/iu;
export function corto(s: string, cabe: number): string {
  const parte = s.split(/ · | – | — |: |\. |, /)[0]!.trim(), base = parte.length > 2 ? parte : s.trim();
  if (base.length <= cabe) return base;
  let r = ""; for (const w of base.split(/\s+/)) { if ((r ? r.length + 1 : 0) + w.length > cabe) break; r += (r ? " " : "") + w; }
  return r.replace(SUELTAS, "");
}
/* La etiqueta de una oferta sobre la foto: un nombre corto con su precio entero («Mofongo a $12»); si el nombre no cabe, solo la oferta («$12 hoy»). Nunca se corta.
   «$5 de descuento» no es un precio: se dice «$5 menos». El texto completo lo lleva quien la pinta (aria-label) y la página del negocio. */
const VALOR = /(?:\d+ ?[x×] ?)?\$\d+(?:,\d{3})*(?:\.\d+)?|\d+ ?%|\b\d ?[x×] ?\d\b|\bgratis\b|\bfree\b/giu;
const sinValor = (t: string, es: boolean): string => { const c = corto(t, 22); return c.includes(" ") || c === t.trim() ? c : es ? "Hoy" : "Today"; };
export function ofertaCorta(t: string, es: boolean, cabe = 18): string {
  const L = [...t.matchAll(VALOR)], m = L.find((x) => !/\b(?:antes|before|was|reg\.?|de)\s*$/iu.test(t.slice(0, x.index)) || L.length === 1);
  if (!m) return sinValor(t, es);
  const v = m[0], i = L.indexOf(m), previo = i > 0 ? L[i - 1]! : null, antes = t.slice(previo ? previo.index + previo[0].length : 0, m.index), luego = t.slice(m.index + v.length), dinero = v.includes("$");
  if (/%$/.test(v) || (dinero && /^\s*(?:de descuento|menos|off\b)/iu.test(luego))) return `${/\b(?:hasta|up to)\s*$/iu.test(antes) ? (es ? "Hasta " : "Up to ") : ""}${v} ${es ? "menos" : "off"}`;
  const con = /\b(a|por|for|at|desde|from)\s*$/iu.exec(antes)?.[1]?.toLowerCase() ?? "", a = dinero && con ? `${con} ` : "", desde = con === "desde" || con === "from";
  const nombre = previo ? "" : mayu(corto(antes.replace(/^[^:]{0,14}: /u, "").replace(SUELTAS, ""), cabe - v.length - a.length - 1).replace(/^\W+$/u, ""));
  // «gratis con tu seguro» tiene condición: no se promete gratis a secas.
  if (!dinero && /^\s*(?:con|si|al|por|with|if|when)\b/iu.test(luego) && /^\p{L}/u.test(v)) return sinValor(antes, es);
  if (nombre.length > 2) return `${nombre} ${a}${v}`;
  return desde ? mayu(`${a}${v}`) : dinero ? `${v} ${es ? "hoy" : "today"}` : mayu(v);
}
