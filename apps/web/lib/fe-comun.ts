/* Iglesias y Religión (Fase 4 · 4ia · fase4-iglesias-inmuebles-autos.md §1c, §2, §4ia y §5). Tipos y textos que también usa el
   navegador (sin consultas). Tipos (neg-fe-kind.js; desde CA-3 salen de la base, subcategories.business_type):
   misa · culto → «Horarios y ayuda» (MISA EN ESPAÑOL / TUS CULTOS DE LA SEMANA); ayuda → «La ayuda de hoy»; fun → «Precios y
   repatriación»; grupo, sacramentos, consejería y oración usan los horarios como el culto; tienda va por contacto (§6 #19).
   Iglesias no cobra nada en la app: el donativo es sugerido y la funeraria dice el total por escrito (§3, §6 #1). */
import { fechaCorta, horaInsc, type Bi } from "./inscripciones-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { tipoDe } from "./tipo-negocio-comun";

export type KindFe = "misa" | "culto" | "grupo" | "sacr" | "consejo" | "fun" | "oracion" | "ayuda" | "tienda";
export const KINDS_FE: KindFe[] = ["misa", "culto", "grupo", "sacr", "consejo", "fun", "oracion", "ayuda", "tienda"];
/* kind(b) del prototipo: el tipo forzado gana; si no, el de sus subcategorías (CA-3: subcategories.business_type, lo lee el servidor); si no, culto. */
export const kindFeDe = (tipo: string | null | undefined, override?: string | null): KindFe => tipoDe(KINDS_FE, tipo, override, "culto");
export const conHorarios = (k: KindFe) => k !== "ayuda" && k !== "fun" && k !== "tienda";
export const pideUnHorario = (k: KindFe) => k === "misa" || k === "culto"; // onboarding min 1 (L268): al menos una misa o un culto

/* Atajos del panel (dash2-cat.js MISA L132 y CULTO L133): [corto es, corto en, día, minuto, largo es, largo en]. La hora libre se
   escribe en «Otro horario». */
export type Atajo = [string, string, number, number, string, string];
export const MISA: Atajo[] = [["Sáb 6 PM", "Sat 6 PM", 6, 1080, "sábado 6 PM", "Saturday 6 PM"], ["Dom 8 AM", "Sun 8 AM", 0, 480, "domingo 8 AM", "Sunday 8 AM"],
  ["Dom 12 PM", "Sun 12 PM", 0, 720, "domingo 12 PM", "Sunday 12 PM"], ["Mié 7 PM", "Wed 7 PM", 3, 1140, "miércoles 7 PM", "Wednesday 7 PM"]];
export const CULTO: Atajo[] = [["Dom 10 AM", "Sun 10 AM", 0, 600, "domingo 10 AM", "Sunday 10 AM"], ["Dom 11 AM", "Sun 11 AM", 0, 660, "domingo 11 AM", "Sunday 11 AM"],
  ["Mié 7 PM", "Wed 7 PM", 3, 1140, "miércoles 7 PM", "Wednesday 7 PM"], ["Vie 7 PM", "Fri 7 PM", 5, 1140, "viernes 7 PM", "Friday 7 PM"], ["Sáb 9:30 AM", "Sat 9:30 AM", 6, 570, "sábado 9:30 AM", "Saturday 9:30 AM"]];
export const atajosDe = (k: KindFe) => (k === "misa" ? MISA : CULTO);
/* El nombre que lleva un horario puesto con un atajo. */
export const NOMBRE_ATAJO: Record<"misa" | "culto", Bi> = { misa: { es: "Misa en español", en: "Spanish mass" }, culto: { es: "Culto", en: "Service" } };

/* AYUDA GRATIS · SALE EN BUSCAR (dash2-cat.js AYUDA L134): cada una es un filtro de Buscar con el mismo nombre. */
export type HelpFe = "despensa" | "ropa" | "transporte" | "jovenes" | "ninos" | "bodas";
export const AYUDA: [HelpFe, string, string][] = [["despensa", "Despensa de comida", "Food pantry"], ["ropa", "Ropa", "Clothing"], ["transporte", "Transporte los días de servicio", "Rides on service days"],
  ["jovenes", "Grupo de jóvenes", "Youth group"], ["ninos", "Escuela bíblica para niños", "Kids Bible school"], ["bodas", "Bodas y quinceañeras", "Weddings and quinceañeras"]];
/* CADA CUÁNTO PUEDE VENIR UNA FAMILIA (FREQ L135). */
export type FreqFe = "semana" | "quince" | "mes";
export const FREQ: [FreqFe, string, string, string, string][] = [["semana", "Una vez por semana", "Once a week", "Una caja por familia a la semana.", "One box per family per week."],
  ["quince", "Cada 15 días", "Every 15 days", "Una caja por familia cada 15 días.", "One box per family every 15 days."], ["mes", "Una vez al mes", "Once a month", "Una caja por familia al mes.", "One box per family per month."]];
/* Ig-2 · A qué países repatría la funeraria y en cuántos días (de a a b). Los pone ella; de fábrica no hay ninguno. Clave ISO → nombre. */
export const PAISES_REP: Record<string, Bi> = {
  DO: { es: "República Dominicana", en: "Dominican Republic" }, PR: { es: "Puerto Rico", en: "Puerto Rico" }, MX: { es: "México", en: "Mexico" }, GT: { es: "Guatemala", en: "Guatemala" }, HN: { es: "Honduras", en: "Honduras" },
  SV: { es: "El Salvador", en: "El Salvador" }, NI: { es: "Nicaragua", en: "Nicaragua" }, CR: { es: "Costa Rica", en: "Costa Rica" },
  PA: { es: "Panamá", en: "Panama" }, CU: { es: "Cuba", en: "Cuba" }, HT: { es: "Haití", en: "Haiti" },
  CO: { es: "Colombia", en: "Colombia" }, VE: { es: "Venezuela", en: "Venezuela" }, EC: { es: "Ecuador", en: "Ecuador" }, PE: { es: "Perú", en: "Peru" }, BO: { es: "Bolivia", en: "Bolivia" }, CL: { es: "Chile", en: "Chile" },
  AR: { es: "Argentina", en: "Argentina" }, UY: { es: "Uruguay", en: "Uruguay" }, PY: { es: "Paraguay", en: "Paraguay" }, BR: { es: "Brasil", en: "Brazil" } };
export type PaisRep = { p: string; a: number; b: number };
export const DIAS_REP_MAX = 60;
const paisN = (p: string, es: boolean) => { const n = PAISES_REP[p]; return n ? (es ? n.es : n.en) : p; };
export const diasRep = (x: PaisRep, es: boolean) => (x.a === x.b ? `${x.a} ${x.a === 1 ? (es ? "día" : "day") : es ? "días" : "days"}` : `${x.a} ${es ? "a" : "to"} ${x.b} ${es ? "días" : "days"}`);
/* «República Dominicana: 5 a 7 días». */
export const paisTexto = (x: PaisRep, es: boolean) => `${paisN(x.p, es)}: ${diasRep(x, es)}`;
/* Lo que se guardó, revisado: solo países de la lista, sin repetir y con días posibles. */
export function paisesOk(v: unknown): PaisRep[] {
  const L = (Array.isArray(v) ? v : []) as PaisRep[];
  return L.filter((x, i) => !!x && Object.hasOwn(PAISES_REP, String(x.p)) && Number.isInteger(x.a) && Number.isInteger(x.b) && x.a >= 1 && x.b >= x.a && x.b <= DIAS_REP_MAX && L.findIndex((z) => z?.p === x.p) === i);
}
/* La lista de precios de la funeraria: hay lista si ella le puso fecha y tiene al menos un precio a la venta. Sin lista la página dice «Pregunta el precio». */
export const listaAl = (fecha: string | null, precios: { cents: number }[]): string | null => (fecha && precios.some((x) => x.cents > 0) ? fecha : null);
/* «Lista de precios al 23 dic» (con el año si no es el de hoy). */
/* La misma línea en medio de una frase: baja solo la primera letra (el mes en inglés va con mayúscula). */
export const minIni = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const listaTexto = (ymd: string, hoy: string, es: boolean) => `${es ? "Lista de precios al" : "Price list as of"} ${fechaCorta(ymd, es)}${ymd.slice(0, 4) === hoy.slice(0, 4) ? "" : es ? ` de ${ymd.slice(0, 4)}` : `, ${ymd.slice(0, 4)}`}`;
/* Etiquetas cortas de la ficha (neg-fe-kind.js HELP L38). */
export const HELP = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["despensa", E2("Despensa", "Food pantry")], ["ropa", E2("Ropa", "Clothing")], ["transporte", E2("Transporte", "Rides")], ["jovenes", E2("Jóvenes", "Youth")], ["ninos", E2("Niños", "Kids")], ["sinid", E2("Sin papeles", "No papers")]]; };

/* Líneas fijas (§1c, verbatim; nunca se suavizan). */
export const LINEA_FE: Bi = { es: "La ayuda de la iglesia es gratis; nunca se cobra por despensa, ropa ni oración.", en: "Church help is free; food, clothing and prayer are never charged." };
export const LINEA_FUN: Bi = { es: "El precio total va por escrito antes de firmar, con todo lo que va aparte.", en: "The total price is in writing before you sign, including anything extra." };
export const LINEA_TIENDA: Bi = { es: "El precio de aquí es el de la caja.", en: "The price here is the price at the register." };
export const LINEA_AYUDA: Bi = { es: "La ayuda aquí es gratis; nunca se cobra por comida, ropa ni oración.", en: "Help here is free; food, clothing and prayer are never charged." };
/* LINE (kind L40–41): «otra» = mezquita o sinagoga. */
export function lineaFe(k: KindFe, subs: string[]): Bi {
  const otra = subs.some((s) => s === "Mezquita" || s === "Sinagoga");
  return k === "fun" ? LINEA_FUN : k === "tienda" ? LINEA_TIENDA : otra || !(k === "misa" || k === "culto") ? LINEA_AYUDA : LINEA_FE;
}
/* El donativo nunca se cobra (§3): siempre con esta frase. */
export const DONATIVO: Bi = { es: "Donativo sugerido · si no puedes, no se cobra.", en: "Suggested donation · if you cannot, there is no charge." };
/* REGLAS · NO SE APAGAN (L488 y L501). */
export const REGLAS_FE: [Bi, Bi][] = [[{ es: "La ayuda es gratis", en: "Help is free" }, { es: "El donativo siempre es sugerido; si no puedes, no se cobra.", en: "Donations are always suggested; if you cannot, there is no charge." }],
  [{ es: "Nadie pregunta tu estatus", en: "Nobody asks your status" }, { es: "Ni para la despensa ni para los sacramentos.", en: "Not for the pantry nor for sacraments." }]];
export const REGLAS_FUN: [Bi, Bi][] = [[{ es: "El precio es el total", en: "The price is the total" }, { es: "Por escrito antes de firmar, con todo lo que va aparte.", en: "In writing before signing, including anything extra." }],
  [{ es: "Sin presión", en: "No pressure" }, { es: "La familia decide con calma; no se cobra por preguntar.", en: "The family decides calmly; asking is free." }]];

/* Formas de un servicio de Iglesias (neg-fe-listing.js fe; §4ia): gratis · donativo sugerido · precio total (solo funeraria) ·
   curso con grupos (catecismo; sin matrícula en la app).
   Ig-2 · precio de caja (solo tienda religiosa y botánica) · pieza suelta (solo funeraria): se pagan allá, sin depósito y sin pedir fecha. */
export type FormaFe = "gratis" | "don" | "tot" | "curso" | "pcaja" | "pieza";
export const FORMAS_FE: FormaFe[] = ["gratis", "don", "tot", "curso", "pcaja", "pieza"];
/* La familia que puede usar cada forma con precio de verdad. El servidor la revisa (limpiarFe) y la base también (1021, items_fe_forma). */
export const FAMILIA_DE_FORMA = { pcaja: "tienda", pieza: "fun" } as const satisfies Partial<Record<FormaFe, KindFe>>;
/* ¿El nombre es el de un sacramento, una ayuda o algo que se da? «Bautizo», «Intención de misa», «House blessing», «Ofrenda» y «Food pantry» sí: van gratis o con donativo. Un
   producto que solo los nombra no: «Vela de bautizo», «Recuerdos de primera comunión», «Baptism candle». Se mira lo que la cosa ES (lo de antes de «de», «para», «for»…), sin
   tildes, por palabra entera y en los dos idiomas; si es un acto o un paquete («Celebración de…», «Paquete de…»), manda lo que sigue. Si el nombre sirve para las dos cosas
   («Paquete de bautizo», «Oración de sanación»), no se le llama precio de caja: el mensaje dice cómo escribir el producto (limpiarFe). */
const W = (s: string) => new Set(s.split(" "));
const SACR_ES = W("bautizo bautizos bautismo bautismos bautizar boda bodas nupcias matrimonio matrimonios casamiento casamientos comunion comuniones confirmacion confirmaciones quinceanera quinceaneras quinceanero quinceaneros misa misas eucaristia confesion confesiones sacramento sacramentos uncion extremauncion exequias presentacion presentaciones dedicacion bendicion bendiciones responso responsos ofrenda ofrendas diezmo diezmos limosna limosnas donativo donativos donacion donaciones");
const SACR_EN = W("baptism baptisms christening christenings wedding weddings marriage marriages communion communions confirmation confirmations quince xv 15 mass masses eucharist confession confessions sacrament sacraments anointing blessing blessings dedication dedications votos vow vows funeral funerales funerals offering offerings tithe tithes donation donations bautismal bautismales baptismal prebautismal prebautismales prebaptismal prematrimonial prematrimoniales premarital prenupcial prenupciales matrimonial matrimoniales");
const AYUDA_ES = W("despensa despensas consejeria capellania");
const AYUDA_EN = W("pantry pantries counseling chaplaincy");
const TRAS_ACTO = W("catecismo catequesis catechism ropa clothing comida food alimentos oracion oraciones prayer prayers"); // sueltas son productos (un catecismo, una oración impresa); tras un acto, no
const SANAR = W("sanacion liberacion intercesion enfermos healing deliverance intercession sick");
const ACTO = W("ceremonia ceremonias celebracion celebraciones servicio servicios preparacion clase clases curso cursos taller talleres platica platicas charla charlas inscripcion inscripciones matricula cita citas reserva reservas entrega ayuda fecha derecho derechos cuota pago costo precio oficio intencion intenciones rito ritos ritual liturgia renovacion aniversario enlace culto cultos paquete paquetes salon iglesia templo parroquia capilla sacerdote padre pastor ceremony ceremonies celebration celebrations service services preparation prep class classes course registration enrollment appointment booking help fee payment cost price intention intentions rite rites liturgy renewal anniversary package packages church chapel priest");
const DE_PASO = W("el la los las un una unos unas mi tu su nuestra nuestro the a an our your my primera primeras primer 1ra 1a first 1st santa santo sagrada sagrado holy sacred catolica catolico catholic cristiana cristiano christian religiosa religioso religious comunitaria comunitario community food privada privado private grupal group individual familiar family nino ninos nina ninas bebe bebes adulto adultos kids children child baby babies adult adults infant anos year years casa casas hogar carro negocio house home car business");
const CORTE = W("de del para con por en al y e for of with and to at in on");
export function nombreSacro(n: Partial<Bi> | null | undefined): "sacr" | "ayuda" | null {
  const tipo = (x: string) => (SACR_ES.has(x) || SACR_EN.has(x) ? "sacr" as const : AYUDA_ES.has(x) || AYUDA_EN.has(x) ? "ayuda" as const : null);
  const uno = (P0: string[], tras: boolean): "sacr" | "ayuda" | null => {
    const i = P0.findIndex((x) => !CORTE.has(x)), P = i < 0 ? [] : P0.slice(i), c = P.findIndex((x) => CORTE.has(x)), H = c < 0 ? P : P.slice(0, c), R = c < 0 ? [] : P.slice(c + 1);
    const util = H.filter((x) => !DE_PASO.has(x)), p0 = util[0];
    if (!P.length) return null;
    if (p0 !== undefined) {
      if (/^ofrendas?$/.test(p0) && /^floral(es)?$/.test(util[1] ?? "")) return null; // «Ofrenda floral»: un arreglo de flores
      if (SACR_ES.has(p0) || AYUDA_ES.has(p0)) return tipo(p0); // en español la cosa va primero
      if (/^(oracion|oraciones|prayers?)$/.test(p0) && ((util.length === 1 && (c < 0 || P[c] === "por" || P[c] === "for")) || P.some((x) => SANAR.has(x)))) return "ayuda";
      if (!util.every((x) => ACTO.has(x) || TRAS_ACTO.has(x) || SANAR.has(x) || tipo(x))) return null; // hay otra cosa: es un producto
      const s = util.map(tipo).find(Boolean), acto = tras || util.some((x) => ACTO.has(x) || SANAR.has(x));
      if (s) return s;
      if (acto && util.some((x) => TRAS_ACTO.has(x))) return "ayuda";
      if (!util.some((x) => ACTO.has(x))) return null;
    }
    return uno(R, true); // un acto o un paquete «de…»: es lo que sigue
  };
  for (const v of [n?.es, n?.en]) for (const t of String(v ?? "").split("+")) {
    const r = uno(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), false);
    if (r) return r;
  }
  return null;
}
/* Lo que una tienda guardó como «donativo» antes de existir el precio de caja se enseña como lo que es: su precio. No se toca la fila (la guarda el dueño), y un sacramento
   o una ayuda siguen como donativo. `tipo` = el de la subcategoría del servicio, si la tiene: si es de tienda, es de la tienda. Escrito a mano, solo en un lugar que no es más que
   tienda: en uno que además es iglesia (`mixta`) no se sabe qué es, y se queda como lo escribió. Lo que aquí sigue como donativo, familiaFe lo deja guardar así. */
export const cajaAlLeer = (h: { kind: KindFe; mixta: boolean; conCaja: boolean }, x: { k: string | null; fe: string | null | undefined; cents: number; tipo: string | null; name: Bi }): boolean =>
  x.k !== "curso" && x.fe === "don" && x.cents > 0 && (x.tipo ? x.tipo === "tienda" && h.conCaja : h.kind === "tienda" && !h.mixta) && !nombreSacro(x.name);
export const PAGO_ALLA: Bi = { es: "Se paga allá, en el lugar. Este pago no pasa por la app.", en: "You pay there, at the place. This payment does not go through the app." };
export const FE_DE_ITEM = (k: string | null, fe: string | undefined): FormaFe => (k === "curso" ? "curso" : fe === "don" || fe === "tot" || fe === "pcaja" || fe === "pieza" ? fe : "gratis");

export const DIA_FE = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [[E2("Dom", "Sun"), E2("domingo", "Sunday")], [E2("Lun", "Mon"), E2("lunes", "Monday")], [E2("Mar", "Tue"), E2("martes", "Tuesday")], [E2("Mié", "Wed"), E2("miércoles", "Wednesday")], [E2("Jue", "Thu"), E2("jueves", "Thursday")], [E2("Vie", "Fri"), E2("viernes", "Friday")], [E2("Sáb", "Sat"), E2("sábado", "Saturday")]]; };
export const horaFe = horaInsc;
export const cortoFe = (dow: number, min: number, es: boolean) => `${DIA_FE(es)[dow]![0]} ${horaFe(min)}`;
export const largoFe = (dow: number, min: number, es: boolean) => `${DIA_FE(es)[dow]![1]} ${horaFe(min)}`;
export const LANG_FE: Record<"es" | "en" | "bil" | "otro", Bi> = { es: { es: "Español", en: "Spanish" }, bil: { es: "Español e inglés", en: "Spanish and English" }, en: { es: "Inglés", en: "English" }, otro: { es: "Otro idioma", en: "Other language" } };
export const QUE_FE: Record<"misa" | "culto" | "grupo" | "oracion", Bi> = { misa: { es: "Misa", en: "Mass" }, culto: { es: "Culto o servicio", en: "Service" }, grupo: { es: "Grupo", en: "Group" }, oracion: { es: "Oración", en: "Prayer" } };

export type HorarioFe = { id: string; dow: number; min: number; fin: number | null; label: Bi; lang: "es" | "en" | "bil" | "otro"; kind: "misa" | "culto" | "grupo" | "oracion" };
/* Ig-4 · Lo de una fecha (Semana Santa, Navidad): se suma a lo de siempre, lo reemplaza («solo») o dice que ese día no hay («sin»). */
export type ModoFechaFe = "suma" | "solo" | "sin";
export type FechaFe = { id: string; ymd: string; modo: ModoFechaFe; min: number | null; fin: number | null; label: Bi; lang: HorarioFe["lang"]; kind: HorarioFe["kind"] };
export const MODO_FE: Record<ModoFechaFe, Bi> = { suma: { es: "Además de lo de siempre", en: "On top of the usual" }, solo: { es: "Solo esto ese día", en: "Only this that day" }, sin: { es: "Ese día no hay", en: "None that day" } };
/* Cuándo se da la ayuda (despensa, ropa). Sin filas, un lugar de solo ayuda usa su horario de siempre. */
export type AyudaHorFe = { id: string; que: "despensa" | "ropa"; dow: number; min: number; fin: number };
/* La ayuda de hoy, por el día (no por la hora): «pregunta» = el lugar no ha dicho su horario. */
export type AyudaDiaFe = { hoy: [number, number][]; proxima: { ymd: string; dias: number; min: number; fin: number } | null; pregunta: boolean };
export type ServicioFe = { ymd: string; dias: number; dow: number; min: number; fin: number | null; label: Bi; lang: HorarioFe["lang"]; kind: HorarioFe["kind"]; especial: boolean };
export const masDias = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const DIAS_FECHAS_FE = 60; // hasta dónde se miran los próximos servicios
/* Los próximos servicios ya resueltos por fecha: lo de la semana, menos los días que no hay, más lo de cada fecha. `ahora` = minuto de la ciudad (lo de
   hoy que ya empezó no sale). `cerradoHasta` = el lugar está cerrado temporalmente; `sinCulto` = vacaciones o fuera de temporada. */
export function serviciosPorFecha(H: HorarioFe[], F: FechaFe[], hoy: string, ahora: number, cerradoHasta: string | null = null, dias = DIAS_FECHAS_FE, sinCulto: string[] = []): ServicioFe[] {
  const out: ServicioFe[] = [], dow0 = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  for (let i = 0; i <= dias; i++) {
    const ymd = masDias(hoy, i), dow = (dow0 + i) % 7, E = F.filter((x) => x.ymd === ymd), dia: ServicioFe[] = [];
    if ((cerradoHasta && ymd <= cerradoHasta) || sinCulto.includes(ymd)) continue;
    if (!E.some((x) => x.modo !== "suma")) for (const x of H) if (x.dow === dow) dia.push({ ymd, dias: i, dow, min: x.min, fin: x.fin, label: x.label, lang: x.lang, kind: x.kind, especial: false });
    if (!E.some((x) => x.modo === "sin")) for (const x of E) if (x.min !== null) dia.push({ ymd, dias: i, dow, min: x.min, fin: x.fin, label: x.label, lang: x.lang, kind: x.kind, especial: true });
    out.push(...dia.filter((x) => i > 0 || x.min > ahora).sort((a, b) => a.min - b.min));
  }
  return out;
}
/* Las fechas grandes del año (cristianas), para ponerlas con un toque: [clave, nombre, fecha que viene]. La Pascua, por el cómputo gregoriano. */
export function pascua(a: number) {
  const g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
  const i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11)), j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j;
  const m = 3 + Math.floor((l + 40) / 44), d = l + 28 - 31 * Math.floor(m / 4);
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
export function fechasGrandes(hoy: string): { ymd: string; n: Bi }[] {
  const L = [0, 1].flatMap((k) => { const a = Number(hoy.slice(0, 4)) + k, P = pascua(a); return [
    { ymd: `${a}-01-01`, n: { es: "Año Nuevo", en: "New Year" } }, { ymd: masDias(P, -46), n: { es: "Miércoles de Ceniza", en: "Ash Wednesday" } }, { ymd: masDias(P, -7), n: { es: "Domingo de Ramos", en: "Palm Sunday" } },
    { ymd: masDias(P, -3), n: { es: "Jueves Santo", en: "Holy Thursday" } }, { ymd: masDias(P, -2), n: { es: "Viernes Santo", en: "Good Friday" } }, { ymd: P, n: { es: "Pascua", en: "Easter" } },
    { ymd: `${a}-12-12`, n: { es: "Virgen de Guadalupe", en: "Our Lady of Guadalupe" } }, { ymd: `${a}-12-24`, n: { es: "Nochebuena", en: "Christmas Eve" } }, { ymd: `${a}-12-25`, n: { es: "Navidad", en: "Christmas" } }]; });
  return L.filter((x) => x.ymd >= hoy && x.ymd <= masDias(hoy, 365)).sort((a, b) => a.ymd.localeCompare(b.ymd)).slice(0, 9);
}

/* Ig-1 · LO QUE LA GENTE PREGUNTA. La página contesta SOLO lo que el lugar contestó aquí; lo demás dice «Pregúntales» (guardián respuestaSoloSiContesto).
   Cada opción trae la frase exacta que sale en la página. */
export type PregFe = "papeles" | "freq" | "miembro" | "registro" | "charla" | "ninos" | "estatus" | "privado" | "visitas" | "voluntarios";
export type RespFe = Partial<Record<PregFe, string>>;
export const PREGUNTAS_FE: { k: PregFe; de: KindFe[]; despensa?: true; q: Bi; op: { v: string; l: Bi; a: Bi }[] }[] = [
  { k: "papeles", de: ["ayuda"], despensa: true, q: { es: "¿Piden papeles para la ayuda?", en: "Do you ask for papers for the help?" }, op: [
    { v: "no", l: { es: "No pedimos", en: "We don’t ask" }, a: { es: "No piden papeles ni seguro social.", en: "They don’t ask for papers or SSN." } },
    { v: "id", l: { es: "Una identificación", en: "An ID" }, a: { es: "Piden una identificación.", en: "They ask for an ID." } }] },
  { k: "freq", de: ["ayuda"], despensa: true, q: { es: "¿Cada cuánto puede venir una familia?", en: "How often can a family come?" }, op: FREQ.map((f) => ({ v: f[0], l: { es: f[1], en: f[2] }, a: { es: f[3], en: f[4] } })) },
  { k: "miembro", de: ["misa", "culto", "grupo", "consejo", "ayuda"], q: { es: "¿Hay que ser miembro?", en: "Do people have to be members?" }, op: [
    { v: "no", l: { es: "No hace falta", en: "Not needed" }, a: { es: "No. Puedes venir sin ser miembro.", en: "No. You can come without being a member." } },
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Sí, es para miembros. Pregúntales cómo serlo.", en: "Yes, it is for members. Ask them how to become one." } }] },
  { k: "registro", de: ["misa"], q: { es: "¿Hay que estar registrado para bautizos y bodas?", en: "Must people be registered for baptisms and weddings?" }, op: [
    { v: "no", l: { es: "No", en: "No" }, a: { es: "No, tampoco para bautizos y bodas.", en: "No, not for baptisms and weddings either." } },
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Para bautizos y bodas piden que te registres en la parroquia.", en: "For baptisms and weddings they ask you to register at the parish." } }] },
  { k: "charla", de: ["misa", "sacr"], q: { es: "¿Hay charla antes del bautizo?", en: "Is there a talk before baptism?" }, op: [
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Padres y padrinos van a una charla antes.", en: "Parents and godparents attend a talk first." } },
    { v: "no", l: { es: "No", en: "No" }, a: { es: "No piden una charla antes.", en: "No talk is required first." } }] },
  { k: "ninos", de: ["misa", "culto", "grupo"], q: { es: "¿Hay algo para los niños durante el servicio?", en: "Is there something for kids during the service?" }, op: [
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Sí, durante el servicio hay algo para los niños.", en: "Yes, there is something for kids during the service." } },
    { v: "no", l: { es: "No", en: "No" }, a: { es: "No; los niños se quedan con su familia.", en: "No; kids stay with their family." } }] },
  { k: "estatus", de: ["misa", "culto", "grupo", "sacr", "consejo", "oracion", "ayuda"], q: { es: "¿Quieres que tu página diga que no preguntan el estatus?", en: "Should your page say you don’t ask about status?" }, op: [
    { v: "no", l: { es: "Sí, que lo diga", en: "Yes, say it" }, a: { es: "Aquí nadie pregunta tu estatus migratorio.", en: "Nobody here asks about your immigration status." } }] },
  { k: "privado", de: ["consejo"], q: { es: "¿Lo que se habla es privado?", en: "Is what people say private?" }, op: [
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Sí. La excepción: si alguien corre peligro o hay abuso de un menor, pueden tener que avisar.", en: "Yes. The exception: if someone is in danger or a child is being abused, they may have to report it." } },
    { v: "no", l: { es: "No del todo", en: "Not entirely" }, a: { es: "No del todo. Pregúntales con quién lo comparten antes de contar algo.", en: "Not entirely. Ask who they share it with before telling them something." } }] },
  { k: "visitas", de: ["oracion"], q: { es: "¿Visitan el hospital o la cárcel?", en: "Do you visit hospitals or jail?" }, op: [
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Sí. Pídelo con tiempo y ponte de acuerdo con ellos.", en: "Yes. Ask ahead and arrange it with them." } },
    { v: "no", l: { es: "No", en: "No" }, a: { es: "No hacen visitas.", en: "They don’t do visits." } }] },
  { k: "voluntarios", de: ["ayuda"], q: { es: "¿Reciben voluntarios?", en: "Do you take volunteers?" }, op: [
    { v: "si", l: { es: "Sí", en: "Yes" }, a: { es: "Sí. Llámales o escríbeles para ayudar.", en: "Yes. Call or message them to help." } },
    { v: "no", l: { es: "Ahora no", en: "Not now" }, a: { es: "Ahora no.", en: "Not right now." } }] },
];
const daDespensa = (h: { kind: KindFe; help: HelpFe[] }) => h.kind === "ayuda" || (conHorarios(h.kind) && h.help.includes("despensa"));
export const llevaDespensa = daDespensa;
/* Las preguntas que le tocan a un lugar (una iglesia con despensa contesta también las de la ayuda). */
export const preguntasDe = (h: { kind: KindFe; help: HelpFe[] }) => PREGUNTAS_FE.filter((p) => p.de.includes(h.kind) || (p.despensa && daDespensa(h)));
/* La frase que sale en la página; null = el lugar no lo contestó. */
export function respuestaFe(r: RespFe, k: PregFe, es: boolean): string | null {
  const o = PREGUNTAS_FE.find((p) => p.k === k)?.op.find((x) => x.v === r[k]);
  return o ? (es ? o.a.es : o.a.en) : null;
}

/* Ig-4 · El enlace a la transmisión: solo sitios de video, por https y nunca una página para dar dinero (GV 1). Devuelve la dirección limpia o null. */
const SITIOS_VIDEO = ["youtube.com", "youtu.be", "facebook.com", "fb.watch", "fb.com", "instagram.com", "twitch.tv", "tiktok.com", "vimeo.com"];
const PARA_DAR = /donat(e|ion|ivo)|donar|donac|ofrend|diezm|tith|(^|[^a-z])giv(e|ing)([^a-z]|$)|fundrais|recauda|offering|\/(redirect|l\.php|flx\/warn|link\/v2)/i;
export function enlaceTransmision(v: unknown): string | null {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t || t.length > 300) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (u.username || u.password || u.port || !SITIOS_VIDEO.includes(host)) return null;
  if ([...u.searchParams.values()].some((x) => /^\s*(https?:|\/\/)/i.test(x))) return null; // una dirección dentro de otra: redirige fuera del sitio de video
  u.protocol = "https:";
  let claro = u.href; try { claro = decodeURIComponent(u.href); } catch { return null; }
  return PARA_DAR.test(claro) || u.href.length > 300 ? null : u.href;
}

export type PrecioFe = { id: string; name: Bi; cents: number; vende: boolean };
export type HerrFe = {
  kind: KindFe; forzado: boolean; subs: string[]; subsVista: string[] /* S-106 · sus especialidades a la vista: las que lee la ficha */; horarios: HorarioFe[];
  bil: boolean; help: HelpFe[]; sinid: boolean; agotado: boolean; catequesis: boolean; hayCurso: boolean;
  resp: RespFe; fechas: FechaFe[]; ayudaHor: AyudaHorFe[]; ayudaViva: AyudaHorFe[]; sinCulto: string[]; ayudaDia: AyudaDiaFe | null; confirmado: string | null; transmision: string | null; cerradoHasta: string | null; ahora: number;
  h24: boolean; plan: boolean; paises: PaisRep[]; repatria: boolean; /* lo que ve el público */ repatriaVista: boolean; totales: PrecioFe[]; piezas: PrecioFe[]; preciosAl: string | null; hoy: string;
  turnos: boolean; // Ig-6: el interruptor iglesias.turnos de su ciudad
  conCaja: boolean; conPieza: boolean; mixta: boolean; // Ig-2: si puede usar cada forma, y si además de tienda es otra cosa
};

export function tituloFe(h: Pick<HerrFe, "kind">, es: boolean) {
  return h.kind === "fun" ? (es ? "Precios y repatriación" : "Prices and repatriation") : h.kind === "ayuda" ? (es ? "La ayuda de hoy" : "Today's help") : es ? "Horarios y ayuda" : "Schedule and help";
}
const lst = (L: string[], y: string) => (L.length <= 1 ? L.join("") : `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}`);
/* Tarjeta del buscador (apply L256–258): «Misa en español: domingo 12 PM y sábado 6 PM»; con varios nombres, «Culto: domingo 11 AM ·
   Jóvenes: viernes 7 PM» (hasta dos nombres y tres horas cada uno). */
export function etaHorarios(H: HorarioFe[], es: boolean) {
  const G: { l: string; d: string[] }[] = [];
  for (const x of [...H].sort((p, q) => p.dow - q.dow || p.min - q.min)) {
    const l = es ? x.label.es : x.label.en || x.label.es, g = G.find((z) => z.l === l);
    if (g) g.d.push(largoFe(x.dow, x.min, es)); else G.push({ l, d: [largoFe(x.dow, x.min, es)] });
  }
  return G.slice(0, 2).map((g) => `${g.l}: ${lst(g.d.slice(0, 3), es ? "y" : "and")}`).join(" · ");
}
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
/* Un día: «jueves 9 AM» y sus horas «de 9 AM a 12 PM». */
export const rangoFe = (min: number, fin: number, es: boolean) => fin - min >= 1440 ? (es ? "todo el día" : "all day") : (es ? `de ${horaFe(min)} a ${horaFe(fin % 1440)}` : `${horaFe(min)} to ${horaFe(fin % 1440)}`);
/* La ayuda de hoy en una frase corta (la tarjeta y la ficha). Por el día: `ahora` solo quita lo que ya cerró. */
export function ayudaHoyTexto(h: { agotado: boolean; ayudaDia: AyudaDiaFe | null }, es: boolean, ahora = -1): { v: string; s: string } {
  const d = h.ayudaDia, px = d?.proxima ? `${es ? "Próxima" : "Next"}: ${d.proxima.dias === 1 ? (es ? "mañana" : "tomorrow") : DIA_FE(es)[new Date(`${d.proxima.ymd}T12:00:00Z`).getUTCDay()]![1]} ${horaFe(d.proxima.min)}` : "";
  if (h.agotado) return { v: es ? "Se acabó por hoy" : "Out for today", s: px };
  if (!d || d.pregunta) return { v: es ? "Pregunta el horario" : "Ask for the hours", s: "" };
  const L = d.hoy.filter((x) => x[1] > ahora);
  if (L.length) return { v: `${es ? "Hoy" : "Today"} ${L.map((x) => rangoFe(x[0], x[1], es)).join(es ? " y " : " and ")}`, s: "" };
  return { v: d.hoy.length ? (es ? "Hoy ya cerró" : "Closed for today") : es ? "Hoy no abre" : "Not open today", s: px };
}
/* summary L315–317 (la fila de Tu herramienta y el Super Admin). */
export function resumenFe(h: HerrFe, es: boolean) {
  if (h.kind === "tienda") return es ? "Por contacto: la gente llama o escribe" : "By contact: people call or message";
  if (h.kind === "ayuda") {
    const f = FREQ.find((x) => x[0] === h.resp.freq), pap = h.resp.papeles === "no" ? (es ? "sin papeles" : "no papers") : h.resp.papeles === "id" ? (es ? "piden ID" : "ID required") : es ? "falta decir si piden papeles" : "papers not answered";
    return `${h.agotado ? (es ? "Se acabó por hoy · " : "Out for today · ") : ""}${pap} · ${f ? f[es ? 1 : 2].toLowerCase() : es ? "falta decir cada cuánto" : "how often not answered"}`;
  }
  if (h.kind === "fun") return [h.h24 ? (es ? "24 horas" : "24 hours") : es ? "Con horario" : "Set hours", h.totales.length ? h.totales.map((t) => usd(t.cents)).join(" / ") : es ? "sin precios totales" : "no total prices",
    h.piezas.length ? `${h.piezas.length} ${h.piezas.length === 1 ? (es ? "pieza" : "item") : es ? "piezas" : "items"}` : "",
    ((al) => (al ? listaTexto(al, h.hoy, es) : es ? "sin lista de precios" : "no price list"))(listaAl(h.preciosAl, [...h.totales, ...h.piezas].filter((x) => x.vende))),
    h.paises.length ? `${es ? "repatriación" : "repatriation"} ${h.paises.map((x) => paisTexto(x, es)).join(", ")}` : h.repatria ? (es ? "repatriación sin países" : "repatriation, no countries") : ""].filter(Boolean).join(" · ");
  const cl = h.horarios.map((x) => cortoFe(x.dow, x.min, es));
  return `${h.kind === "misa" ? (es ? "Misa en español: " : "Spanish mass: ") : es ? "Servicios: " : "Services: "}${cl.join(" · ") || (es ? "sin horario" : "no schedule")}${h.bil ? (es ? " · también en inglés" : " · also in English") : ""} · ${h.help.length}${h.help.length === 1 ? (es ? " ayuda gratis" : " free help program") : es ? " ayudas gratis" : " free help programs"}`;
}

/* D3 · «¿Cuesta?» sale de los servicios publicados: si alguno lleva donativo sugerido, se dice. */
export function costoFe(p: { servicios: { don: boolean; cents: number }[] }, es: boolean): { v: string; a: string; si: boolean } {
  const don = p.servicios.some((s) => s.don), gra = p.servicios.some((s) => !s.don && !s.cents);
  if (don) return { v: gra ? (es ? "Gratis o donativo sugerido" : "Free or suggested donation") : es ? "Donativo sugerido" : "Suggested donation", si: true,
    a: es ? "Cada servicio dice si es gratis o el donativo sugerido. Si no puedes, no se cobra." : "Each service says if it is free or the suggested donation. If you cannot, there is no charge." };
  if (gra) return { v: es ? "Gratis" : "Free", a: es ? "No. Es gratis." : "No. It is free.", si: true };
  return { v: es ? "Pregúntales" : "Ask them", a: es ? "No lo dice en su página. Pregúntales." : "Their page does not say. Ask them.", si: false };
}
/* Los días de la ayuda: su horario de ayuda, «lunes de 9 AM a 12 PM». */
export const ayudaDiasTexto = (p: { ayudaHor: AyudaHorFe[] }, que: "despensa" | "ropa", es: boolean) =>
  lst(p.ayudaHor.filter((x) => x.que === que).map((x) => `${DIA_FE(es)[x.dow]![1]} ${rangoFe(x.min, x.fin, es)}`), es ? "y" : "and");

export const papelesFe = (p: { resp: RespFe }, es: boolean) => (p.resp.papeles === "no" ? (es ? "No piden" : "Not asked") : p.resp.papeles === "id" ? (es ? "Una identificación" : "An ID") : es ? "Pregúntales" : "Ask them");
/* Lo de cada fecha, para la ficha: «Navidad · 25 dic · 10 AM» o «Ese día no hay». */
export const fechaFeTexto = (x: FechaFe, es: boolean) => `${es ? x.label.es : x.label.en || x.label.es} · ${fechaCorta(x.ymd, es)} · ${x.min === null ? (es ? MODO_FE.sin.es : MODO_FE.sin.en) : `${horaFe(x.min)}${x.fin ? ` ${es ? "a" : "to"} ${horaFe(x.fin % 1440)}` : ""}`}`;
