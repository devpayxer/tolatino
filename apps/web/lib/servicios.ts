import "server-only";
import type { HerrTrans } from "./transporte-comun";
import { fueraDeTope } from "./dinero-comun";
import { cadaSilla, type PrecioSilla } from "./modelo-precios";
import { valor } from "./config";
import { ANUNCIO_EN, ANUNCIO_ES, lenguaDe, motivoNegocioSql, motivoParaNegocio } from "./motivo-seguridad";
import { db } from "./db";
import { CONTROL_OK } from "./visible-publico";
import { ESTADOS } from "./estados";
import { KINDS_INSC_RUB, PLANES } from "./inscripciones-comun";
import { herramientaSP } from "./salud-pro";
import type { HerrSP } from "./salud-pro-comun";
import { usd } from "./dinero-comun";
import { qAcceso } from "./acceso-db";
import { BELL } from "./cobro/bell";
import { FE } from "./cobro/fe";
import { FIESTA } from "./cobro/fiesta";
import { NOCHE } from "./cobro/noche";
import { PRO } from "./cobro/pro";
import { SALUD } from "./cobro/salud";
import { admiteEscala, admiteFases, fasesCuadran, MAX_FASES, traeValido } from "./salud-compat";
import { TRANS } from "./cobro/trans";
import { FAMILIA_DE_FORMA, cajaAlLeer, type KindFe } from "./fe-comun";

/* Servicios y reglas de citas (Fase 3 · 3a). Los servicios son `items` con module 'svc' (como el menú): categoría en
   item_sections, duración, tiempo entre citas (el cliente no lo ve), «desde · varía», opciones que cambian precio y
   tiempo (máx. 3 grupos) y extras. Quién hace cada uno (y su precio en una silla rentada) va en staff_services.
   El negocio trabaja con empleados, a comisión o renta sillas; las reglas de citas son del negocio y, si renta sillas,
   cada silla decide si confirma al instante, cuánto tarda en contestar y el depósito. */
export type Bi = { es: string; en: string };
export type OpcionSvc = { t: Bi; o: { n: Bi; p: number; m: number }[] };
/* Doctores y Profesionales (4h · fase4-salud-pro.md §2): cada servicio con su forma de cobrar (svc_kind) y lo propio en
   svc_attrs. Salud: consulta · por video · sin cita · gratis con tu seguro · precio fijo (esc = «según tus ingresos»).
   Pro: consulta (cred = se descuenta si lo contratas) · honorario fijo (gov = tarifa del gobierno aparte; mes = por mes) ·
   por hora (hrs = horas estimadas) · % solo si ganas (price_cents = % × 100, nunca dinero; unit = de qué) · sin cita ·
   se cotiza. rem = por video o teléfono. no = «IMPORTANTE» / lo que no hacen (hasta 2 líneas). Se valida AQUÍ. */
export type RubroSP = "salud" | "pro";
export const rubroSP = (cat: string): RubroSP | null => (cat === "NEG-SALUD" ? "salud" : cat === "NEG-PRO" ? "pro" : null);
/* Las formas de cobro de cada motor viven en lib/cobro/<categoría>.ts (guardián formaConMotor); una nueva trae su regla de precio al validador de abajo. */
export const KINDS_SP: Record<RubroSP, readonly string[]> = { salud: SALUD.kinds, pro: PRO.kinds };
export type AttrsSP = { esc?: boolean; ses?: number /* Doctores · sesiones del paquete */; seg?: string[] /* Doctores · con qué seguros dice el consultorio que no cuesta */; fases?: { es: string; en: string; cents: number }[] /* Doctores · en cuántas visitas va (lib/salud-compat.ts · fasesDe) */; trae?: string[] /* Doctores · qué traer (TRAE, lib/salud-compat.ts) */; gov?: number; /* la tarifa del gobierno va aparte y no se sabe cuánto */ gx?: boolean; cred?: boolean; rem?: boolean; hrs?: string; mes?: boolean; unit?: "cheque" | "fianza" | "carga" | "caso"; no?: Bi[];
  // Fiestas (4t · neg-fiesta-listing.js): horas del paquete, lo que incluye, invitados, montaje incluido, unidad e invitados por
  // unidad, mínimo (horas o unidades).
  h?: number; inc?: Bi[]; cap?: number; mont?: boolean; u?: Bi; per?: number; min?: number; dias?: number[]; // dias: 0 domingo … 6 sábado; sin marcar, todos
  // Transporte (4w · neg-trans-listing.js): horas de salida (0–23), de dónde sale y a dónde va, cuánto dura, asientos o personas,
  // precio de niño y espera incluida (min).
  sal?: number[]; from?: Bi; to?: Bi; dmin?: number; pax?: number; child?: number; wait?: number;
  st?: string; // S-37 · a dónde va: la sigla del estado o 'XX' (otro país)
  // Noche (4na · neg-noche-listing.js): lista hasta (min desde las 12 PM), cuántas mesas de ese tipo hay, por hora (billar),
  // noches en que vale (0 = domingo; vacío = todas las que abre) y el depósito de la mesa (también en items.deposit_cents).
  until?: number; tables?: number; hr?: boolean; cov?: boolean; dows?: number[]; dep?: number;
  // 6b · Noche especial (k evento): el evento de To'Latino al que lleva (la página del evento; sale solo si el evento está en vivo).
  event_id?: string;
  // Inscripciones (4ea · neg-edu-listing.js): semanas y horas del curso, el certificado y quién lo da (oficial o constancia de la
  // escuela), el plan de pagos sin intereses (0, 3, 6 o 12), primera clase gratis (nunca en un curso) y si pide el nivel.
  sem?: number; horas?: number; cert?: Bi; certBy?: Bi; oficial?: boolean; plan_n?: number; g1?: boolean; lvl?: boolean;
  // Deporte (4ec): la temporada de la liga, por equipo o por jugador; la cancha por hora se cobra por la cancha, no por persona.
  team?: boolean; per_field?: boolean;
  // Iglesias (4ia · neg-fe-listing.js): gratis · donativo sugerido · precio total (funeraria); cuándo y cuánto dura («Con cita · 1 hora»).
  fe?: "gratis" | "don" | "tot" | "pcaja" | "pieza"; dur?: Bi };
/* Fiestas usa el mismo editor de servicios con sus formas de cobrar. */
export type RubroSvc = RubroSP | "fiesta" | "trans" | "noche" | "edu" | "ninos" | "dep" | "fe";
export const rubroSvc = (cat: string): RubroSvc | null => (cat === "NEG-FIESTA" ? "fiesta" : cat === "NEG-TRANS" ? "trans" : cat === "NEG-NOCHE" ? "noche" : cat === "NEG-EDU" ? "edu" : cat === "NEG-NINOS" ? "ninos" : cat === "NEG-DEPORTE" ? "dep" : cat === "NEG-FE" ? "fe" : rubroSP(cat));
/* Iglesias (4ia · fase4-iglesias-inmuebles-autos.md §2 y §3): la forma es gratis (precio 0: misas, cultos, grupos, despensa, oración,
   consejería) · donativo sugerido (> 0; «si no puedes, no se cobra») · precio total por escrito (> 0; solo funerarias) · curso con
   grupos (catecismo: semanas; gratis o con donativo; sin matrícula). Iglesias NUNCA cobra en la app: sin depósito siempre (la base lo
   impide con items_fe_sin_deposito y aquí se rechaza). El servidor valida; lo que no cuadra no se guarda.
   Ig-2 · Precio de caja (solo tienda religiosa y botánica) y pieza suelta (solo funeraria): precio de verdad, con centavos, pagado allá. `familia` es la de lo
   que se guarda (lib/fe.ts familiaFe) y el panel la manda SIEMPRE; solo el alta del catálogo no la manda, porque ahí la forma la trae la plantilla de su
   subcategoría (y la base no deja entrar una que no va: 1021, items_fe_forma). */
export function limpiarFe(forma0: unknown, cents: number, a0: unknown, funeraria: boolean, familia?: KindFe | null): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const forma = String(forma0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!Object.hasOwn(FE.formas, forma)) return { ok: false, es: "Elige cómo se da.", en: "Pick how it is offered." };
  if (Number(x.dep) > 0) return { ok: false, es: "Las iglesias no cobran depósito en la app: el donativo siempre es sugerido.", en: "Churches do not take deposits in the app: donations are always suggested." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const bi = (v: unknown, m: number): Bi | null => { const es = t((v as Bi)?.es, m); return es.length >= 2 ? { es, en: t((v as Bi)?.en, m) || es } : null; };
  const lista = (v: unknown, max: number, m: number) => (Array.isArray(v) ? v : []).slice(0, max).map((z) => bi(z, m)).filter((z): z is Bi => !!z);
  if (forma === "pcaja" || forma === "pieza") {
    if (familia === "sacr" || familia === "ayuda") return { ok: false, es: "Un sacramento o una ayuda no lleva precio. Ponlo con «Donativo sugerido» o «Gratis». Si es un producto, agrégalo con su nombre: «Vela de bautizo».", en: "A sacrament or community help has no price. Set it as “Suggested donation” or “Free”. If it is a product, add it by its name: “Baptism candle”." };
    if (familia !== undefined && familia !== FAMILIA_DE_FORMA[forma]) return forma === "pcaja" ? { ok: false, es: "El precio de caja es de las tiendas religiosas y botánicas. Aquí es gratis o con donativo sugerido.", en: "Register price is for religious goods stores and botánicas. Here it is free or a suggested donation." }
      : { ok: false, es: "Las piezas sueltas son de las funerarias.", en: "Single items are for funeral homes." };
    if (forma === "pcaja" && funeraria && familia === undefined) return { ok: false, es: "Una funeraria usa piezas sueltas.", en: "A funeral home uses single items." };
    const max = forma === "pcaja" ? 500000 : 3000000;
    if (!Number.isInteger(cents) || cents < 25 || cents > max) return { ok: false, es: `Ponle el precio: de ${usd(25)} a ${usd(max)}.`, en: `Set the price: from ${usd(25)} to ${usd(max)}.` };
    const inc = lista(x.inc, 8, 60);
    if (inc.length) a.inc = inc;
    a.fe = forma; return { ok: true, k: FE.formas[forma], a, cents };
  }
  // En una tienda nada se da con «donativo sugerido» (D1).
  if (familia === "tienda" && forma !== "gratis") return { ok: false, es: "En tu tienda el precio es el de la caja.", en: "In your store the price is the register price." };
  const tope = fueraDeTope({ es: "El precio", en: "The price" }, cents, 5000000);
  if (tope) return { ok: false, ...tope };
  if (cents % 100) return { ok: false, es: "El precio va en dólares enteros.", en: "The price goes in whole dollars." };
  const inc = lista(x.inc, 8, 60), no = lista(x.no, 6, 120), dur = bi(x.dur, 40);
  if (inc.length) a.inc = inc;
  if (no.length) a.no = no;
  if (dur) a.dur = dur;
  if (forma === "gratis") { if (cents) return { ok: false, es: "Si es gratis, el precio es $0.", en: "If it is free, the price is $0." }; a.fe = "gratis"; return { ok: true, k: "clase", a, cents: 0 }; }
  if (forma === "don") { if (!cents) return { ok: false, es: "Pon el donativo sugerido o márcalo gratis.", en: "Set the suggested donation or mark it free." }; a.fe = "don"; return { ok: true, k: "clase", a, cents }; }
  if (forma === "tot") {
    if (!funeraria) return { ok: false, es: "El precio total es de las funerarias. Aquí es gratis o con donativo sugerido.", en: "Total price is for funeral homes. Here it is free or a suggested donation." };
    if (cents < 50000 || cents > 3000000) return { ok: false, es: "El precio total va de $500 a $30,000.", en: "The total price goes from $500 to $30,000." };
    a.fe = "tot"; return { ok: true, k: "fijo", a, cents };
  }
  // Curso (catecismo, preparación de sacramentos): semanas; el grupo con fecha y cupo se abre aparte. Sin matrícula.
  const sem = Math.round(Number(x.sem));
  if (!(sem >= 1 && sem <= 104)) return { ok: false, es: "¿Cuántas semanas dura?", en: "How many weeks does it last?" };
  a.sem = sem; a.fe = cents ? "don" : "gratis";
  return { ok: true, k: "curso", a, cents };
}
/* Inscripciones (4ea · fase4-edu-ninos-deporte.md §2): curso (semanas, horas, matrícula ≤ precio, certificado, incluye / va aparte, plan
   0·3·6·12 solo en curso) · mes · semana · clase · hora (primera clase gratis: nunca en un curso). La matrícula va en
   items.deposit_cents (la copia a.dep). El servidor valida; lo que no cuadra no se guarda. */
export function limpiarInsc(k0: unknown, cents: number, a0: unknown, rub: "edu" | "ninos" | "dep" = "edu"): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!KINDS_INSC_RUB[rub].includes(k)) return { ok: false, es: "Elige cómo lo cobras.", en: "Pick how you charge for it." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const n = (v: unknown, lo: number, hi: number) => { const z = Math.round(Number(v)); return Number.isFinite(z) && z >= lo && z <= hi ? z : null; };
  const bi = (v: unknown, m: number): Bi | null => { const es = t((v as Bi)?.es, m); return es.length >= 2 ? { es, en: t((v as Bi)?.en, m) || es } : null; };
  const lista = (v: unknown, max: number, m: number) => (Array.isArray(v) ? v : []).slice(0, max).map((z) => bi(z, m)).filter((z): z is Bi => !!z);
  // Niños: $0 = «Gratis si calificas» (Head Start, evaluaciones); un curso o temporada siempre tiene precio.
  if (cents < (rub === "ninos" && k !== "curso" ? 0 : 100) || cents % 100 || cents > 5000000) return { ok: false, es: "Ponle el precio en dólares enteros.", en: "Set the price in whole dollars." };
  const inc = lista(x.inc, 8, 60), no = lista(x.no, 6, 120);
  if (inc.length) a.inc = inc;
  if (no.length) a.no = no;
  if (x.lvl === true) a.lvl = true;
  if (k === "curso") {
    const sem = n(x.sem, 1, 104), hrs = n(x.horas ?? x.hrs, 1, 2000);
    if (!sem) return { ok: false, es: "¿Cuántas semanas dura el curso?", en: "How many weeks is the course?" };
    if (!hrs && rub === "edu") return { ok: false, es: "¿Cuántas horas son en total?", en: "How many hours in total?" };
    a.sem = sem; if (hrs) a.horas = hrs;
    const dep = n(x.dep, 0, 5000000);
    if (dep == null || dep % 100) return { ok: false, es: "La matrícula va en dólares enteros.", en: "The registration fee goes in whole dollars." };
    if (dep >= cents) return { ok: false, es: "La matrícula aparta el cupo y se descuenta del total: tiene que ser menos que el precio.", en: "The registration fee holds the seat and comes off the total: it must be less than the price." };
    if (dep) a.dep = dep;
    const plan = rub !== "edu" ? 0 : n(x.plan_n, 0, 12); // Niños y Deporte no llevan plan de pagos (NIK, L460)
    if (rub === "dep") a.team = x.team === true; // la temporada: por equipo o por jugador (explícito; nunca adivinado por el nombre)
    if (plan == null || !(PLANES as readonly number[]).includes(plan)) return { ok: false, es: "El plan de pagos es de 3, 6 o 12 pagos.", en: "The payment plan is 3, 6 or 12 payments." };
    if (plan) a.plan_n = plan;
    const cert = bi(x.cert, 80);
    if (cert) { a.cert = cert; const by = bi(x.certBy, 60); if (by) a.certBy = by; a.oficial = x.oficial === true; }
    return { ok: true, k, a, cents };
  }
  if (x.g1 === true) a.g1 = true;
  if (rub === "dep" && k === "hora" && x.per_field === true) a.per_field = true;
  return { ok: true, k, a, cents };
}
/* Noche (4na · neg-noche-listing.js k; fase4-noche.md §2): la entrada (sigue al cover de «Esta noche», se paga en la puerta), la
   lista (hasta qué hora y su precio por persona; $0 = gratis; anotarse nunca cobra), la mesa (personas, cuántas hay, mínimo de
   consumo, depósito ≤ mínimo, o por hora), el VIP (lo mismo + lo que incluye), la noche especial (boleto: se vende en Eventos, no
   sale hasta que abra) y por fecha (DJ, promotor, salón: «desde»). La app no vende tragos, botellas ni hookah: aquí no hay
   forma de cobrar un trago (guardián alcoholNoSeVende). El servidor valida; un precio que no cuadra no se guarda. */
export const KINDS_NOCHE: readonly string[] = NOCHE.kinds;
export function limpiarNoche(k0: unknown, cents: number, a0: unknown): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!KINDS_NOCHE.includes(k)) return { ok: false, es: "Elige qué es.", en: "Pick what it is." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const n = (v: unknown, lo: number, hi: number) => { const z = Math.round(Number(v)); return Number.isFinite(z) && z >= lo && z <= hi ? z : null; };
  if (cents < 0 || cents % 100) return { ok: false, es: "El precio va en dólares enteros.", en: "The price goes in whole dollars." };
  const dows = [...new Set((Array.isArray(x.dows) ? x.dows : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((p, q) => p - q);
  if (dows.length && dows.length < 7 && k !== "fecha") a.dows = dows;
  const inc = (Array.isArray(x.inc) ? x.inc : []).slice(0, 6).map((z) => ({ es: t((z as Bi)?.es, 60), en: t((z as Bi)?.en, 60) })).filter((z) => z.es.length >= 2);
  if (inc.length && (k === "vip" || k === "mesa" || k === "fecha" || k === "evento")) a.inc = inc.map((z) => ({ es: z.es, en: z.en || z.es }));
  if (k === "cover") return { ok: true, k, a: {}, cents: 0 }; // el precio lo pone «Esta noche» (el servidor lo copia)
  if (k === "lista") {
    const u = n(x.until, 540, 780); if (u == null || u % 60) return { ok: false, es: "Marca hasta qué hora vale la lista.", en: "Pick until what time the list is valid." };
    if (cents > 5000) return { ok: false, es: "El precio de la lista va hasta $50 por persona.", en: "The list price goes up to $50 per person." };
    a.until = u; return { ok: true, k, a, cents };
  }
  if (k === "mesa" || k === "vip") {
    const pax = n(x.pax, 1, 50); if (!pax) return { ok: false, es: "¿Para cuántas personas es?", en: "How many people is it for?" };
    a.pax = pax;
    a.tables = n(x.tables, 1, 50) ?? 1;
    if (k === "mesa" && x.hr === true) { if (cents <= 0) return { ok: false, es: "Ponle el precio por hora.", en: "Set the hourly price." }; a.hr = true; }
    if (typeof x.cov === "boolean") a.cov = x.cov; // No-1 · el cover va dentro del mínimo o del precio por hora (sí) o aparte (no); sin contestar no se guarda y no se dice nada
    const dep = n(x.dep, 0, 50000);
    if (dep == null || dep % 100) return { ok: false, es: "El depósito va en dólares enteros, hasta $500.", en: "The deposit goes in whole dollars, up to $500." };
    if (dep && !a.hr && cents > 0 && dep > cents) return { ok: false, es: "El depósito no puede ser más que el mínimo: se descuenta de la cuenta.", en: "The deposit can't be more than the minimum: it comes off the bill." };
    if (dep) a.dep = dep;
    if (k === "vip" && cents <= 0 && !dep) return { ok: false, es: "Ponle el mínimo o el depósito del VIP.", en: "Set the VIP minimum or deposit." };
    return { ok: true, k, a, cents };
  }
  if (k === "evento" && cents <= 0) return { ok: false, es: "Ponle el precio del boleto.", en: "Set the ticket price." };
  if (k === "evento") { const e = typeof x.event_id === "string" && /^\d{1,18}$/.test(x.event_id) ? x.event_id : null; if (e) a.event_id = e; }
  if (k === "fecha") { const pax = n(x.pax, 1, 2000); if (pax) a.pax = pax; }
  return { ok: true, k, a, cents };
}
/* Transporte (4w · neg-trans-listing.js k): por asiento con salidas fijas, vehículo completo, caja o envío, precio cerrado con
   fotos. El servidor valida: un asiento sin salidas o sin asientos no se guarda. */
export const KINDS_TRANS: readonly string[] = TRANS.kinds;
export function limpiarTrans(k0: unknown, cents: number, a0: unknown): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!KINDS_TRANS.includes(k)) return { ok: false, es: "Elige cómo lo vendes.", en: "Pick how you sell it." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const n = (v: unknown, lo: number, hi: number) => { const z = Math.round(Number(v)); return Number.isFinite(z) && z >= lo && z <= hi ? z : null; };
  const inc = (Array.isArray(x.inc) ? x.inc : []).slice(0, 6).map((z) => ({ es: t((z as Bi)?.es, 60), en: t((z as Bi)?.en, 60) })).filter((z) => z.es.length >= 2);
  if (inc.length) a.inc = inc.map((z) => ({ es: z.es, en: z.en || z.es }));
  const bi = (v: unknown) => { const e = t((v as Bi)?.es, 40); return e.length >= 2 ? { es: e, en: t((v as Bi)?.en, 40) || e } : undefined; };
  const from = bi(x.from), to = bi(x.to);
  // S-37 · A dónde va: la sigla del estado o 'XX' (otro país, solo una caja). De ahí sale el permiso que pide (viaje_permiso, 0870).
  if (x.st === "XX" ? k === "caja" || k === "unid" || k === "fijo" : typeof x.st === "string" && !!ESTADOS[x.st]) a.st = x.st as string;
  if (from) a.from = from;
  if (to) a.to = to;
  if (cents <= 0) return { ok: false, es: k === "cotiza" ? "Pon el «desde»: el precio más bajo." : "Ponle el precio.", en: k === "cotiza" ? "Set the “from” price." : "Set the price." };
  if (k === "asiento") {
    const sal = [...new Set((Array.isArray(x.sal) ? x.sal : []).map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))].sort((p, q) => p - q).slice(0, 12);
    if (!sal.length) return { ok: false, es: "Marca a qué hora sale.", en: "Mark the departure times." };
    a.sal = sal;
    const pax = n(x.pax, 1, 56); if (!pax) return { ok: false, es: "¿Cuántos asientos tiene?", en: "How many seats?" };
    a.pax = pax;
    if (!to) return { ok: false, es: "Escribe a dónde va.", en: "Write where it goes." };
    const ch = n(x.child, 0, 1_000_000); if (ch && ch < cents) a.child = ch;
    const dm = n(x.dmin, 10, 1440); if (dm) a.dmin = dm;
  }
  if (k === "priv") {
    const pax = n(x.pax, 1, 56); if (!pax) return { ok: false, es: "¿Hasta cuántas personas?", en: "Up to how many people?" };
    a.pax = pax;
    const w = n(x.wait, 0, 240); if (w) a.wait = w;
  }
  if (k === "unid") { // TR-2 · «$5 por parada», «$3 por libra»
    const u = x.u as Bi | undefined, ue = t(u?.es, 20);
    if (ue.length < 2) return { ok: false, es: "Escribe la unidad (parada, libra, milla…).", en: "Write the unit (stop, pound, mile…)." };
    a.u = { es: ue, en: t(u?.en, 20) || ue };
  }
  return { ok: true, k, a, cents };
}
export const KINDS_FIESTA: readonly string[] = FIESTA.kinds;
export function limpiarFiesta(k0: unknown, cents: number, a0: unknown): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!KINDS_FIESTA.includes(k)) return { ok: false, es: "Elige cómo lo cobras.", en: "Pick how you charge." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const n = (v: unknown, lo: number, hi: number) => { const z = Math.round(Number(v)); return Number.isFinite(z) && z >= lo && z <= hi ? z : null; };
  const inc = (Array.isArray(x.inc) ? x.inc : []).slice(0, 6).map((z) => ({ es: t((z as Bi)?.es, 60), en: t((z as Bi)?.en, 60) })).filter((z) => z.es.length >= 2);
  if (inc.length) a.inc = inc.map((z) => ({ es: z.es, en: z.en || z.es }));
  const cap = n(x.cap, 1, 2000); if (cap) a.cap = cap;
  if (x.mont === true) a.mont = true;
  const dias = [...new Set((Array.isArray(x.dias) ? x.dias : []).map(Number).filter((z) => Number.isInteger(z) && z >= 0 && z <= 6))].sort(); if (k !== "visita" && dias.length && dias.length < 7) a.dias = dias;
  if (k === "pack") { const h = n(x.h, 0, 24); a.h = h ?? 0; if (cents <= 0) return { ok: false, es: "Ponle el precio del paquete.", en: "Set the package price." }; }
  if (k === "hora") { const m = n(x.min, 1, 12); a.min = m ?? 1; if (cents <= 0) return { ok: false, es: "Ponle el precio por hora.", en: "Set the hourly price." }; }
  if (k === "unid") {
    const u = x.u as Bi | undefined, ue = t(u?.es, 20);
    if (ue.length < 2) return { ok: false, es: "Escribe la unidad (juego, mantel, porción…).", en: "Write the unit (set, linen, slice…)." };
    a.u = { es: ue, en: t(u?.en, 20) || ue };
    const per = n(x.per, 1, 100); if (per) a.per = per;
    const m = n(x.min, 1, 1000); if (m) a.min = m;
    if (cents <= 0) return { ok: false, es: "Ponle el precio por unidad.", en: "Set the unit price." };
  }
  if (k === "fijo" && cents <= 0) return { ok: false, es: "Ponle el precio.", en: "Set the price." };
  if (k === "visita") cents = 0;
  if (k === "cotiza" && cents < 0) cents = 0;
  return { ok: true, k, a, cents };
}
/* Belleza (S-1) · Su motor (lib/citas.ts) cobra el precio del servicio, por persona si hay sillas, más opciones y extras: aquí solo se decide la forma y que lleve
   precio. «desde» es un rótulo (items.price_from), «extra» se suma a otro servicio (items.is_extra) y la consulta es una cita con su precio. Sin datos propios. */
export const KINDS_BELL: readonly string[] = BELL.kinds;
export function limpiarBell(k0: unknown, cents: number, _a0: unknown): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? "");
  if (!KINDS_BELL.includes(k)) return { ok: false, es: "Elige cómo lo cobras.", en: "Pick how you charge." };
  if (!(cents > 0)) return { ok: false, es: "Ponle precio.", en: "Set a price." };
  return { ok: true, k, a: {}, cents };
}
export function limpiarSP(rubro: RubroSP, k0: unknown, cents: number, a0: unknown): { ok: true; k: string; a: AttrsSP; cents: number } | { ok: false; es: string; en: string } {
  const k = String(k0 ?? ""), x = (a0 && typeof a0 === "object" ? a0 : {}) as Record<string, unknown>, a: AttrsSP = {};
  if (!KINDS_SP[rubro].includes(k)) return { ok: false, es: "Elige cómo lo cobras.", en: "Pick how you charge." };
  const t = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const no = (Array.isArray(x.no) ? x.no : []).slice(0, 2).map((z) => ({ es: t((z as Bi)?.es, 90), en: t((z as Bi)?.en, 90) })).filter((z) => z.es.length >= 3);
  if (no.length) a.no = no.map((z) => ({ es: z.es, en: z.en || z.es }));
  if (rubro === "salud") {
    if (x.esc === true && admiteEscala(k)) a.esc = true;
    if (k === "free" && Array.isArray(x.seg)) { const z = [...new Set(x.seg.map(String))].filter((s) => /^[a-z0-9_]{2,40}$/.test(s)).slice(0, 60); if (z.length) a.seg = z; }
    const trae = traeValido(x.trae); if (trae.length) a.trae = trae;
    if (admiteFases(k) && Array.isArray(x.fases) && x.fases.length) {
      if (x.fases.length < 2 || x.fases.length > MAX_FASES) return { ok: false, es: `Las visitas van de 2 a ${MAX_FASES}.`, en: `Visits go from 2 to ${MAX_FASES}.` };
      const F = x.fases.map((z) => { const f = (z ?? {}) as Record<string, unknown>, es = t(f.es, 60); return { es, en: t(f.en, 60) || es, cents: Number(f.cents ?? 0) }; });
      if (F.some((f) => f.es.length < 3)) return { ok: false, es: "Di qué se hace en cada visita.", en: "Say what is done at each visit." };
      if (F.some((f) => !Number.isInteger(f.cents) || f.cents < 0 || f.cents > 5_000_000)) return { ok: false, es: "Revisa el precio de cada visita.", en: "Check the price of each visit." };
      if (!fasesCuadran(F, cents, k, a.esc === true)) return { ok: false, es: "Lo que cuestan las visitas no cuadra con el precio del servicio.", en: "The visit prices do not add up to the service price." };
      a.fases = F;
    }
    if (k === "pack" && x.ses != null) { const n = Number(x.ses); if (!Number.isInteger(n) || n < 2 || n > 60) return { ok: false, es: "Las sesiones van de 2 a 60.", en: "Sessions go from 2 to 60." }; a.ses = n; }
    // «Gratis con tu seguro» lleva, si el consultorio lo dice, lo que cuesta sin seguro; «se cotiza», desde cuánto. Los dos son opcionales.
    if (k === "free" || k === "cotiza") { if (!(cents >= 0)) return { ok: false, es: "Ponle precio, o déjalo en 0.", en: "Set a price, or leave it at 0." }; }
    else if (cents <= 0 && k !== "cons" && k !== "walk") return { ok: false, es: "Ponle el precio sin seguro.", en: "Set the price without insurance." };
  } else {
    if (x.rem === true) a.rem = true;
    if (k === "cons" && x.cred === true) a.cred = true;
    if (k === "fijo") {
      const g = Math.round(Number(x.gov ?? 0));
      if (g) { if (!(g >= 100 && g <= 5_000_000 && g % 100 === 0)) return { ok: false, es: "La tarifa del gobierno va en dólares enteros.", en: "The government fee goes in whole dollars." }; a.gov = g; }
      else if (x.gx === true) a.gx = true;
      if (x.mes === true) a.mes = true;
      if (cents <= 0) return { ok: false, es: "Ponle el honorario.", en: "Set the fee." };
    }
    if (k === "hora") { const h = t(x.hrs, 10); if (h && !/^\d{1,3}(–\d{1,3})?$/.test(h.replace("-", "–"))) return { ok: false, es: "Las horas estimadas van así: 8–15.", en: "Estimated hours go like this: 8–15." }; if (h) a.hrs = h.replace("-", "–"); if (x.gx === true) a.gx = true; if (cents <= 0) return { ok: false, es: "Ponle el precio por hora.", en: "Set the hourly price." }; }
    if (k === "pct") {
      if (!(cents >= 100 && cents <= 5000 && cents % 100 === 0)) return { ok: false, es: "El porcentaje va de 1 a 50.", en: "The percentage goes from 1 to 50." };
      if (x.gov) return { ok: false, es: "Un servicio por porcentaje no lleva tarifa del gobierno.", en: "A percentage service has no government fee." };
      a.unit = (["cheque", "fianza", "carga", "caso"] as const).find((u) => u === x.unit) ?? "caso";
    }
    if (k === "cotiza") {
      if (cents < 0) cents = 0;
      if (x.gx === true) a.gx = true;
      // S-2 · «Desde $X por página»: la unidad es un rótulo del «desde» (el total sigue yendo por escrito); sin precio se guarda (el alta) y no se enseña.
      const u = x.u as Bi | undefined, ue = t(u?.es, 20);
      if (ue.length >= 2) a.u = { es: ue, en: t(u?.en, 20) || ue };
    }
  }
  return { ok: true, k, a, cents };
}

export type Servicio = {
  id: string; sec: string | null; name: Bi; desc: Bi; cents: number; dur: number; buf: number; desde: boolean; opts: OpcionSvc[]; k: string | null; a: AttrsSP;
  extra: boolean; /* 0536 · el negocio lo marcó «Gratis» */ gratis: boolean; /* su sugerido lleva siempre tarifa del gobierno (marca del catálogo) */ gx: boolean; foto: string | null; oculto: boolean; adm: string | null; sort: number; hacen: { id: string; cents: number | null }[];
  sub?: string | null; permiso?: "ok" | "llama" | "review" | "no" | null; // S-37 · Transporte: qué es y si su permiso está vigente (viaje_permiso, 0870)
};
export type Persona = { id: string; nombre: string; kind: "owner" | "staff" | "renter"; silla: number | null; auto: boolean; resp: number | null; dep: number | null; recibe: boolean; mostrar: boolean; foto: string | null;
  cobro: "none" | "pending" | "restricted" | "enabled"; banco: string | null; invitado: boolean; usuario: boolean }; // cuenta de cobro propia (sillas rentadas, 3d)
export type Politica = { auto: boolean; resp: number; dep: number; cxh: number; tol: number; pick: boolean; exp: number; corte: number };
export type SvcPanel = {
  porPasar: { id: string; name: Bi; cents: number }[]; // TIE-1b · servicios que una tienda tiene en sus productos y puede pasar a cita
  rubro: RubroSvc | null;
  model: "emp" | "comm" | "chair"; rent: number | null; comm: number | null;
  preciosSilla?: PrecioSilla[]; // solo para «Cómo trabaja tu negocio»: qué precios cambian al pasar de un modelo a otro (lib/modelo-precios.ts)
  dijoSilla?: boolean; // B-0 · en el alta dijo «Rentan su silla» y quedó como Empleados: el panel se lo dice hasta que elija
  secciones: { id: string; name: Bi; sort: number }[]; servicios: Servicio[]; gente: Persona[]; pol: Politica; plazoMin: number; // 23 dic · en un plazo de 24 h o más, las horas que siempre tiene con el local abierto (Configuración)
  on: boolean; off: { svc: string | null; citas: string | null };
  sinQuien?: string[] | null; // PR-2a · Profesionales: los servicios de la página que nadie puede tomar (quienToma); null = con las citas apagadas no aplica
  sp: HerrSP | null; // Tu herramienta de Doctores y Profesionales (4h-2)
  fiesta: import("./fiestas-comun").HerrFiesta | null; // Tu herramienta de Fiestas (4t)
  trans: (HerrTrans & { falta: Array<import("./onb/alta-auto-comun").Sigue> }) | null; // Tu herramienta de Transporte (4w)
  viaje?: { st: string; subs: { id: string; name: Bi }[]; formas: string[] } | null; // S-37 · Transporte: el estado del negocio y lo que hace (sus subcategorías)
  noche: import("./noche-comun").HerrNoche | null; // «Esta noche» (4na)
  edu: import("./inscripciones-comun").HerrEdu | null; // «Grupos y cupos» (4ea)
  ninos: import("./ninos-comun").HerrNinos | null; // «Cupos y licencia» o «Grupos y cupos» de Niños (4eb)
  dep: import("./deporte-comun").HerrDep | null; // «Membresías y contrato» o «Liga e inscripciones» (4ec)
  fe: import("./fe-comun").HerrFe | null; // «Horarios y ayuda» · «La ayuda de hoy» · «Precios y repatriación» (4ia)
  feEdu: import("./inscripciones-comun").HerrEdu | null; // los grupos del catecismo (4ia)
  velorio?: import("./velorio-comun").VelPanel | null; // los avisos de velorio (Ig-7); null con su interruptor apagado
  inm: import("./inmuebles-comun").HerrInm | null; // «Propiedades y visitas» y sus variantes (4ib)
  autos: import("./autos-comun").HerrAutos | null; // «Inventario del lote» (4ic)
  eventos?: { id: string; t: Bi; dia: string; vivo: boolean }[]; // 6b · Noche especial → su evento
  sug?: import("./onb/alta-catalogo").SugPanel | null; // CA-5 · «Sugeridos para tu negocio» de una categoría con catalog_on (no Auto ni Hogar)
};
export const POL_DEF: Politica = { auto: false, resp: 30, dep: 0, cxh: 2, tol: 15, pick: true, exp: 2, corte: 0 };

export async function serviciosPanel(negocio: string): Promise<SvcPanel> {
  const lang = await lenguaDe();
  const [b, S, I, H, G, P] = await Promise.all([
    db().query<{ model: SvcPanel["model"]; rent: number | null; comm: number | null; mods: string[]; off: Record<string, { reason?: string }> | null; cat: string; silla: boolean }>(
      `select category_id = 'NEG-BELL' and svc_model = 'emp' and coalesce(category_attrs #>> '{onb,own,team}' = 'chair', false) as silla, svc_model as model, svc_rent_cents as rent, svc_comm_pct as comm, modules_on as mods, modules_off as off, category_id as cat from businesses where id = $1`, [negocio]),
    db().query<{ id: string; name: Bi; sort: number }>(`select id::text, name, sort from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]),
    db().query<Omit<Servicio, "hacen"> & { tipo: string | null }>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.price_cents as cents, coalesce(i.duration_min, 30) as dur, i.buffer_min as buf,
              i.price_from as desde, i.svc_opts as opts, i.svc_kind as k, coalesce(i.svc_attrs, '{}'::jsonb) as a, case when i.svc_attrs->>'fe' = 'don' then fe_tipo_de(i.subcategory_id, i.template_id) end as tipo, i.is_extra as extra, i.is_free as gratis, exists (select 1 from service_templates tg where tg.id = i.template_id and 'gobierno' = any(tg.marks)) as gx, i.photos[1] as foto, not i.sell as oculto,
              i.subcategory_id as sub, case when i.svc_kind is not null and not i.is_extra and (select b.category_id from businesses b where b.id = i.business_id) = 'NEG-TRANS' then viaje_permiso(i.id) end as permiso, case when i.status = 'hidden' then coalesce(${motivoNegocioSql("i.hidden_reason", "i.hidden_cause", lang === "en" ? ANUNCIO_EN : ANUNCIO_ES)}, '') end as adm, i.sort
         from items i where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and coalesce(i.svc_kind, '') not in ('renta', 'venta', 'auto') order by i.is_extra, i.sort, i.id`, [negocio]),
    db().query<{ item: string; member: string; cents: number | null }>(
      `select s.item_id::text as item, s.member_id::text as member, s.price_cents as cents from staff_services s join items i on i.id = s.item_id where i.business_id = $1`, [negocio]),
    qAcceso<Persona>({ negocio }, 
      `select m.id::text, m.display_name as nombre, m.kind, m.chair_seat as silla, m.chair_auto as auto, m.chair_response_min as resp, m.chair_deposit_cents as dep,
              m.takes_bookings as recibe, m.show_on_page and m.hidden_by_admin is null as mostrar, m.photo_url as foto,
              coalesce(mp.estado, 'none') as cobro, mp.banco, m.payout_invited_at is not null as invitado, m.user_id is not null as usuario
         from business_members m left join sillas_cobro_estado($1) mp on mp.miembro = m.id where m.business_id = $1 and m.status = 'active' order by (m.kind = 'owner') desc, m.chair_seat nulls last, m.sort, m.id`, [negocio]),
    db().query<{ auto: boolean; resp: number; dep: number; cxh: number; tol: number; pick: boolean; exp: number; corte: number }>(
      `select auto_approve as auto, response_min as resp, deposit_cents as dep, cancel_free_h as cxh, tolerance_min as tol, staff_pick as pick, expires_h as exp, close_cut_min as corte from booking_policies where business_id = $1`, [negocio]),
  ]);
  const x = b.rows[0]!, off = x.off ?? {}, rub = rubroSP(x.cat);
  // TIE-1b · Tiendas: los servicios que están en sus productos y se pueden pasar a cita (servicioConCita).
  const porPasar = x.cat !== "NEG-TIENDA" ? [] : (await db().query<{ id: string; name: Bi; cents: number }>(
    `select i.id::text, i.name, i.price_cents as cents from items i where i.business_id = $1 and i.module = 'shop' and i.shop_kind = 'serv' and i.age_min = 0 and i.restricted is null and i.alcohol_class is null and i.removed_at is null and ${CONTROL_OK("i")} order by i.sort, i.id limit 60`, [negocio])).rows;
  const toman = x.cat === "NEG-PRO" ? await (await import("./citas-salud")).tomanSP(negocio, "NEG-PRO") : null;
  const hacen = (id: string) => H.rows.filter((h) => h.item === id).map((h) => h.member);
  const fe = x.cat === "NEG-FE" ? await (await import("./fe")).herramientaFe(negocio) : null;
  return {
    sinQuien: toman ? I.rows.filter((s) => !s.extra && !s.oculto && s.adm == null && s.k !== "walk" && !toman(s.id, hacen(s.id)).length).map((s) => s.id) : null,
    porPasar, rubro: rubroSvc(x.cat), sp: rub ? await herramientaSP(negocio, rub) : null, fiesta: x.cat === "NEG-FIESTA" ? await (await import("./fiestas")).herramientaFiesta(negocio) : null, trans: x.cat === "NEG-TRANS" ? await (async () => { const h = await (await import("./transporte")).herramientaTrans(negocio); return h && { ...h, falta: (await (await import("./viajes-falta")).faltaViajes(negocio)) ?? [] }; })() : null,
    viaje: x.cat === "NEG-TRANS" ? (await db().query<{ st: string; subs: { id: string; name: Bi }[]; formas: string[] }>(
      `select c.state as st, coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by array_position(b.subcategory_ids, s.id)) from subcategorias_vivas s where s.id = any (b.subcategory_ids) and s.category_id = 'NEG-TRANS'), '[]') as subs,
              array(select distinct k from subcategory_profiles p, unnest(p.kinds) k where p.subcategory_id = any (b.subcategory_ids) order by k) as formas
         from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio])).rows[0] ?? null : null,
    noche: x.cat === "NEG-NOCHE" ? await (await import("./noche")).herramientaNochePanel(negocio) : null, edu: x.cat === "NEG-EDU" ? await (await import("./edu")).herramientaEdu(negocio) : null,
    ninos: x.cat === "NEG-NINOS" ? await (await import("./ninos")).herramientaNinos(negocio) : null,
    dep: x.cat === "NEG-DEPORTE" ? await (await import("./deporte")).herramientaDeporte(negocio) : null,
    fe, feEdu: x.cat === "NEG-FE" ? await (await import("./edu")).herramientaEdu(negocio) : null,
    velorio: x.cat === "NEG-FE" ? await (await import("./velorio")).velorioPanel(negocio) : null,
    // Bienes Raíces (4ib): las propiedades viven en property_listings (no salen en Servicios) y «Tu herramienta».
    inm: x.cat === "NEG-INMUEBLE" ? await (await import("./inmuebles")).herramientaInm(negocio) : null,
    // Venta de Autos (4ic): los vehículos viven en vehicle_listings (no salen en Servicios) y «Inventario del lote».
    autos: x.cat === "NEG-DEALER" ? await (await import("./autos")).herramientaAutos(negocio) : null, model: x.model, rent: x.rent, comm: x.comm, dijoSilla: x.silla, secciones: S.rows,
    // Ig-2 · Lo que una tienda guardó como donativo se abre como precio de caja, igual que en su página; queda así cuando lo guarda.
    servicios: I.rows.map(({ tipo, ...s }) => ({ ...s, ...(fe && cajaAlLeer(fe, { k: s.k, fe: s.a?.fe, cents: s.cents, tipo, name: s.name }) ? { k: "fijo", a: { ...s.a, fe: "pcaja" as const } } : {}), hacen: H.rows.filter((h) => h.item === s.id).map((h) => ({ id: h.member, cents: cadaSilla(x.model) ? h.cents : null })) })),
    preciosSilla: x.cat === "NEG-BELL" ? H.rows.map((h) => ({ ...h, base: I.rows.find((i) => i.id === h.item)?.cents ?? null })).filter((h): h is PrecioSilla => h.base !== null) : [],
    gente: G.rows, pol: P.rows[0] ?? POL_DEF, plazoMin: await valor("plazo_min_abierto_h"), on: (x.mods ?? []).includes("citas"),
    // 6b · Noche especial: los eventos del negocio a los que puede llevar (la página pública sale solo si están en vivo).
    eventos: x.cat === "NEG-NOCHE" ? (await db().query<{ id: string; t: Bi; dia: string; vivo: boolean }>(
      `select e.id::text, e.title as t, e.start_date::text as dia, exists (select 1 from event_dates d where d.event_id = e.id and d.listable) as vivo
         from events e where e.business_id = $1 and e.status not in ('cancelled', 'rejected', 'done') order by e.start_date, e.id limit 60`, [negocio])).rows : [],
    off: { svc: off.svc ? motivoParaNegocio("anuncio", off.svc.reason ?? "", null, lang) : null, citas: off.citas ? off.citas.reason ?? "" : null },
    sug: await (await import("./onb/alta-catalogo")).sugeridosPanel(negocio, "svc"),
  };
}

