import { notaLinea } from "./nota-linea";

/* P-2 (DB; plan docs/diseno/plan/productos-p2.md) · Los encargos con fecha: lo que comparten la pantalla y el servidor. Pura (sin base ni cookies). La
   pantalla avisa con esto; el servidor lo vuelve a correr y decide (lib/encargos.ts). La base cierra la forma de los campos (encargo_campos_ok, 0543). */
type Bi = { es: string; en: string };
/* F-1 · Un pedido para otro día (clase 'apertura') vive en el motor de los encargos, pero nunca se le llama encargo: es un pedido, con su fecha. */
export type ClaseEncargo = "encargo" | "apertura" | "fogon" | "semana" | "parada"; // F-1 · un pedido para otro día · F-2 · el de una venta con fecha (Fogón) · C-10 · la comida de una semana · C-9 · el de una parada de un camión
/* Los dos se dicen «pedido»; solo el que se hace por encargo se dice «encargo». */
export const esPedido = (clase: string | null | undefined): boolean => clase === "apertura" || clase === "fogon" || clase === "semana" || clase === "parada";
export const deClase = (x: Bi, clase: string | null | undefined): Bi => (!esPedido(clase) ? x : { es: x.es.replace(/Encargo/g, "Pedido").replace(/encargo/g, "pedido").replace(/ENCARGO/g, "PEDIDO"),
  en: x.en.replace(/\bA special order/g, "An order").replace(/\ba special order/g, "an order").replace(/Special order/g, "Order").replace(/special order/g, "order").replace(/SPECIAL ORDER/g, "ORDER") });
/* Lo mismo para una frase ya en su idioma. */
/* El E2 de una pantalla (que ya pasa por dosIdiomas), diciendo pedido o encargo según la clase: const { E2 } = e2De(…, clase). */
export const e2De = (de: (a: string, b: string) => string, clase: string | null | undefined): { E2: (a: string, b: string) => string } => { const f = (a: string, b: string) => deClaseT(de(a, b), clase); return { E2: f }; };
export const deClaseT = (t: string, clase: string | null | undefined): string => (!esPedido(clase) ? t : deClase({ es: t, en: t }, clase)[/encargo/i.test(t) ? "es" : "en"]);
export const PAQUETES = [1, 6, 12, 24] as const;
export const CAMPOS_MAX = 2;
export const TOPE_TEXTO_MAX = 200;
/* Un campo que pide el producto: texto (con tope de letras) o foto. k es su nombre fijo; es/en, su etiqueta. */
export type CampoEncargo = { k: string; tipo: "texto" | "foto"; es: string; en: string; req: boolean; tope?: number };
export type ReglaItem = { lead: number; pack: number; min: number; campos: CampoEncargo[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type CampoLimpio = { k: string; etiqueta: Bi; texto: string | null; foto: string | null };
export type CamposLeidos = { ok: true; campos: CampoLimpio[] } | { ok: false; campo: string; msg: Bi };
/* Lo que escribió la persona contra lo que pide el producto. Un texto más largo que su tope se rechaza (cortarlo cambiaría lo que va en el pastel) y no
   lleva teléfonos, correos ni enlaces (la regla de la nota por línea). De la foto aquí solo se mira su forma: de quién es lo dice la base. */
export function leerCampos(def: CampoEncargo[], valores: unknown): CamposLeidos {
  const v = valores && typeof valores === "object" && !Array.isArray(valores) ? (valores as Record<string, unknown>) : {};
  const out: CampoLimpio[] = [];
  for (const k of Object.keys(v)) if (!def.some((d) => d.k === k)) return { ok: false, campo: k, msg: { es: "El producto cambió. Revisa lo que pediste.", en: "The product changed. Check what you asked for." } };
  for (const d of def) {
    const etiqueta = { es: d.es, en: d.en }, x = typeof v[d.k] === "string" ? (v[d.k] as string).trim() : "";
    if (!x) {
      if (d.req) return { ok: false, campo: d.k, msg: d.tipo === "foto" ? { es: `Falta la foto: «${d.es}».`, en: `The photo is missing: “${d.en}”.` } : { es: `Falta «${d.es}».`, en: `“${d.en}” is missing.` } };
      continue;
    }
    if (d.tipo === "foto") {
      if (!UUID.test(x)) return { ok: false, campo: d.k, msg: { es: `Sube otra vez la foto de «${d.es}».`, en: `Upload the photo for “${d.en}” again.` } };
      out.push({ k: d.k, etiqueta, texto: null, foto: x.toLowerCase() });
      continue;
    }
    const tope = Math.min(TOPE_TEXTO_MAX, d.tope ?? TOPE_TEXTO_MAX);
    if ([...x].length > tope) return { ok: false, campo: d.k, msg: { es: `«${d.es}» es de hasta ${tope} letras.`, en: `“${d.en}” can be up to ${tope} characters.` } };
    const n = notaLinea(x);
    if (!n.ok) return { ok: false, campo: d.k, msg: { es: `En «${d.es}» no van teléfonos, correos ni enlaces.`, en: `No phone numbers, emails or links in “${d.en}”.` } };
    if (n.nota) out.push({ k: d.k, etiqueta, texto: n.nota, foto: null });
    else if (d.req) return { ok: false, campo: d.k, msg: { es: `Falta «${d.es}».`, en: `“${d.en}” is missing.` } };
  }
  const F = out.filter((x) => x.foto);
  if (new Set(F.map((x) => x.foto)).size !== F.length) return { ok: false, campo: F[0]?.k ?? "", msg: { es: "Sube una foto distinta en cada campo.", en: "Upload a different photo in each field." } };
  return { ok: true, campos: out };
}

/* Las horas de recogida de un día (minutos desde su medianoche, cada 30): hoy son los rangos de ese día; ayer, los del día anterior (el que pasa de
   medianoche deja sus horas de madrugada en el día en que de verdad caen). Hasta 30 minutos antes de cerrar; si sigue abierto en la medianoche, hasta las 23:30. */
const hm = (x: string) => { const [h = 0, m = 0] = x.split(":").map(Number); return h * 60 + m; };
export function horasDeRecogida(hoy: [string, string][], ayer: [string, string][]): number[] {
  const out = new Set<number>(), poner = (a: number, z: number) => { for (let m = Math.ceil(a / 30) * 30; m <= z && m < 1440; m += 30) out.add(m); };
  for (const [a, b] of ayer) if (hm(b) <= hm(a)) poner(0, hm(b) - 30);
  for (const [a, b] of hoy) poner(hm(a), hm(b) <= hm(a) ? 1410 : hm(b) - 30);
  return [...out].sort((x, y) => x - y);
}
/* P-2b · Con entrega se promete una franja de una hora, no un minuto. Las horas en que puede empezar (cada 30): desde que abre más el viaje, y la franja cabe
   entera antes del último delivery (margen: los minutos antes de cerrar). Abierto 24 horas no tiene cierre: solo cuenta el día. */
export const FRANJA_MIN = 60;
export function horasDeEntrega(hoy: [string, string][], ayer: [string, string][], viaje: number, margen: number): number[] {
  const out = new Set<number>();
  const poner = (A: number, B: number) => { for (let m = Math.ceil(Math.max(0, A + viaje) / 30) * 30; m + FRANJA_MIN <= B - (B - A >= 1440 ? 0 : margen) && m < 1440; m += 30) out.add(m); };
  for (const [a, b] of ayer) if (hm(b) <= hm(a)) poner(hm(a) - 1440, hm(b));
  for (const [a, b] of hoy) poner(hm(a), hm(b) <= hm(a) ? hm(b) + 1440 : hm(b));
  return [...out].sort((x, y) => x - y);
}
export const horaTexto = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/* Una fecha del calendario más (o menos) días: sin reloj ni zona. */
export const masDias = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/* Cómo se dice la fecha de un encargo («sáb, 26 de dic» · «Sat, Dec 26») y su hora de pared («10:00 AM»), en los dos idiomas. Sin reloj ni zona: la fecha y la
   hora ya vienen en las del negocio. Lo usan las pantallas y los avisos. */
export const diaTexto = (ymd: string): Bi => {
  const d = new Date(`${ymd}T12:00:00Z`), f = (l: string) => new Intl.DateTimeFormat(l, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(d).replace(/\./g, "");
  return { es: f("es-US"), en: f("en-US") };
};
/* F-1 · «sáb 2 ene» / «Sat, Jan 2»: el corto de un botón, sin coma en español. */
export const diaBoton = (ymd: string): Bi => {
  const d = new Date(`${ymd}T12:00:00Z`), f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-US", { timeZone: "UTC", ...o }).format(d).replace(/\./g, "");
  return { es: `${f({ weekday: "short" })} ${f({ day: "numeric", month: "short" })}`, en: diaTexto(ymd).en };
};
/* F-1 · «sábado 2 de enero» / «Saturday, January 2». */
export const diaLargo = (ymd: string): Bi => {
  const d = new Date(`${ymd}T12:00:00Z`), f = (l: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(l, { timeZone: "UTC", ...o }).format(d);
  return { es: `${f("es-US", { weekday: "long" })} ${f("es-US", { day: "numeric", month: "long" })}`, en: f("en-US", { weekday: "long", day: "numeric", month: "long" }) };
};
export const horaPared = (h: string): string => { const m = hm(h), H = Math.floor(m / 60) % 24; return `${H % 12 || 12}:${String(m % 60).padStart(2, "0")} ${H < 12 ? "AM" : "PM"}`; };
/* «10:00» → «10:00 AM–11:00 AM»: la franja de una entrega. */
export const franjaTexto = (h: string): string => `${horaPared(h)}–${horaPared(horaTexto((hm(h) + FRANJA_MIN) % 1440))}`;
/* «AAAA-MM-DD HH:MM» → «vie, 25 de dic, 3:00 PM». */
export const momentoTexto = (x: string): Bi => { const [f = "", h = ""] = x.split(" "), d = diaTexto(f), t = horaPared(h); return { es: `${d.es}, ${t}`, en: `${d.en}, ${t}` }; };
