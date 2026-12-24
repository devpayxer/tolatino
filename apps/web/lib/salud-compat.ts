import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "./dinero-comun";
/* ¿Aceptan tu seguro y qué precio se dice? (DO-1, decisión GL · docs/diseno/plan/doctores-do1.md). Sin acceso a la base: la usan el servidor (ficha,
   Booking) y el cliente para un seguro «solo esta visita» de quien no entró. Las reglas:
   - La app nunca calcula cuánto cubre un seguro. «Sin costo» sale solo en un servicio que el consultorio marcó «gratis con tu seguro», y dice que lo confirma él.
   - «Gratis» sale solo si el consultorio marcó el servicio gratis (CZ). Un precio que nadie puso se dice «Pregunta el precio», nunca $0 ni un número de fábrica.
   - Si no aceptan el seguro se dice antes de pedir la cita; si además no atienden sin seguro, no se puede pedir (`puede`). El servidor lo repite al enviar.
   Guardián saludPrecioDeclarado. To'Latino no da consejo médico. */
export type Bi = { es: string; en: string };
export type SeguroRef = { kind: "medicaid" | "medicare" | "chip" | "priv" | "none"; insurer: string | null; plan: string | null; st?: string | null; nombre?: Bi | null }; // nombre: el de su propio estado, para cuando este consultorio no tiene ese seguro en su lista
export type CatSeguro = { key: string; kind: "pub" | "priv"; name: Bi; plans: { key: string; name: Bi; hidden?: boolean }[] };
export type Clinica = { st?: string | null; ins: string[]; sin: boolean; cash: number | null; escala: boolean };
export type SvcSalud = { k: string; cents: number; esc: boolean; gratis?: boolean; ses?: number | null; seg?: string[]; mascota?: boolean };

/* Medicaid y CHIP son de un estado: con el de otro, este consultorio no lo acepta aunque tome el suyo. Medicare y las compañías privadas se comparan por su clave. */
const deOtroEstado = (st: string | null | undefined, x: SeguroRef) => (x.kind === "medicaid" || x.kind === "chip") && !!st && !!x.st && x.st !== st;

export function nombreSeguro(x: SeguroRef, cat: CatSeguro[], es: boolean, st?: string | null): string {
  if (x.kind === "none") return es ? "Sin seguro" : "No insurance";
  const c = cat.find((z) => z.key === x.insurer), n = c ? (es ? c.name.es : c.name.en) : (x.nombre ? (es ? x.nombre.es : x.nombre.en) : x.insurer) ?? "";
  if (x.kind === "priv") return n;
  if (deOtroEstado(st, x)) return `${n.replace(/ \(.*\)$/, "")} (${x.st})`; // sus planes no están en este catálogo
  const p = c?.plans.find((z) => z.key === x.plan);
  return p && x.kind !== "chip" ? `${n.replace(/ \(.*\)$/, "")} · ${es ? p.name.es : p.name.en}` : n.replace(/ \(.*\)$/, "");
}
export const aceptan = (c: Clinica, x: SeguroRef) => x.kind !== "none" && !deOtroEstado(c.st, x) && (x.kind === "priv" ? !!x.insurer && c.ins.includes(x.insurer) : c.ins.includes(x.kind));

/* «Sin costo» lo dice el consultorio, servicio por servicio y seguro por seguro (GL-5). Un seguro que acepta pero no marcó aquí: «Pregunta tu copago». */
export const sinCostoCon = (it: SvcSalud, c: Clinica, x: SeguroRef | null): boolean => !!x && aceptan(c, x) && it.k === "free" && (it.seg ?? []).includes(x.kind === "priv" ? x.insurer ?? "" : x.kind);

/* sinSeguro: la persona dijo «no tengo seguro». puede: si se puede pedir la cita (con el seguro, o pagando el precio sin seguro). */
export type Compat = { ok: boolean; sinSeguro: boolean; puede: boolean; t: string };
export function compat(c: Clinica, x: SeguroRef | null, cat: CatSeguro[], es: boolean, declarado = false): Compat | null {
  if (!x) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), esc = c.escala ? E2(" · o según tus ingresos", " · or income-based") : "";
  if (x.kind === "none") return c.sin
    ? { ok: true, sinSeguro: true, puede: true, t: (c.cash ? E2(`Sin seguro: consulta ${usd(c.cash)}`, `No insurance: visit ${usd(c.cash)}`) : E2("Sin seguro: pregunta el precio", "No insurance: ask the price")) + esc }
    : { ok: false, sinSeguro: true, puede: false, t: E2("Aquí no atienden sin seguro", "They do not see uninsured patients here") };
  const n = nombreSeguro(x, cat, es, c.st);
  if (aceptan(c, x)) return { ok: true, sinSeguro: false, puede: true, t: `${E2("Aceptan tu ", "They take your ")}${n}${declarado ? "" : E2(" · pregunta tu copago", " · ask about your copay")}` }; // declarado: el consultorio dice que ese servicio no cuesta con ese seguro (el precio ya lo dice)
  return { ok: false, sinSeguro: false, puede: c.sin, t: `${E2("No aceptan ", "They do not take ")}${n}${c.sin ? `${c.cash ? E2(` · sin seguro ${usd(c.cash)}`, ` · uninsured ${usd(c.cash)}`) : ""}${esc}` : E2(" y no atienden sin seguro", " and do not see uninsured patients")}` };
}

/* Lo que se paga sin seguro por un servicio, en centavos; null = el consultorio no lo dijo. Un servicio «gratis con tu seguro» sin
   precio propio no toma el de la consulta (una vacuna no cuesta lo que una consulta): se pregunta. */
export const sinSeguroDe = (it: SvcSalud): number | null => (it.gratis ? 0 : it.cents || null);

/* El precio es un «desde», no el total. */
export const esDesde = (it: SvcSalud): boolean => !it.gratis && (it.esc || it.k === "desde" || it.k === "cotiza");

/* Cómo se dice el precio sin seguro (el que puso el consultorio): exacto, «desde», de un paquete o «se dice en la consulta». La cita guarda esta frase, así
   que nadie la vuelve a armar. Nada se cobra en la app, sea cual sea la forma. */
export function precioSinSeguro(it: SvcSalud, es: boolean): { l: string; s: string } {
  if (it.mascota) { const N = precioSinSeguro({ ...it, mascota: false }, es); return { l: N.l, s: N.s.replace(/^(?:SIN SEGURO|UNINSURED)(?: · )?/, "") }; } // DO-2 · en el veterinario no hay seguro de salud
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), cents = sinSeguroDe(it), D = cents ? `${E2("Desde ", "From ")}${usd(cents)}` : "";
  if (it.gratis === true) return { l: E2("Gratis", "Free"), s: "" };
  if (it.k === "cotiza") return D ? { l: D, s: E2("SE COTIZA EN LA CITA", "QUOTED AT THE VISIT") } : { l: E2("Pregunta el precio", "Ask the price"), s: E2("SE COTIZA EN LA CITA", "QUOTED AT THE VISIT") };
  if (!cents) return { l: E2("Pregunta el precio", "Ask the price"), s: E2("SIN SEGURO", "UNINSURED") };
  if (it.esc) return { l: D, s: E2("SEGÚN TUS INGRESOS", "INCOME-BASED") };
  if (it.k === "desde") return { l: D, s: E2("SIN SEGURO · EL TOTAL SE DICE EN LA CITA", "UNINSURED · THE TOTAL IS GIVEN AT THE VISIT") };
  if (it.k === "pack") return { l: usd(cents), s: it.ses ? E2(`SIN SEGURO · ${it.ses} SESIONES`, `UNINSURED · ${it.ses} SESSIONS`) : E2("SIN SEGURO · EL PAQUETE", "UNINSURED · THE PACKAGE") };
  return { l: usd(cents), s: E2("SIN SEGURO", "UNINSURED") };
}

/* El precio que se dice de un servicio: l, lo grande; s, la aclaración. */
export function precioSalud(it: SvcSalud, c: Clinica, x: SeguroRef | null, es: boolean): { l: string; s: string; copago?: boolean; declarado?: boolean } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (it.gratis) return { l: E2("Gratis", "Free"), s: "" };
  if (it.mascota) return precioSinSeguro(it, es);
  const cents = sinSeguroDe(it), N = precioSinSeguro(it, es), vago = esDesde(it);
  if (x && aceptan(c, x)) {
    if (sinCostoCon(it, c, x)) return { l: E2("Sin costo", "No cost"), s: E2("NORMALMENTE, CON TU SEGURO · CONFÍRMALO ANTES DE IR", "USUALLY, WITH YOUR INSURANCE · CONFIRM BEFORE YOU GO"), declarado: true };
    if (it.k === "proc" && cents) return { l: usd(cents), s: E2("PREGUNTA SI TU SEGURO LO CUBRE", "ASK IF YOUR INSURANCE COVERS IT") };
    return { l: E2("Pregunta tu copago", "Ask your copay"), s: cents && c.sin ? `${E2(`SIN SEGURO ${vago ? "DESDE " : ""}${usd(cents)}`, `UNINSURED ${vago ? "FROM " : ""}${usd(cents)}`)}${it.k !== "pack" ? "" : it.ses ? E2(` · ${it.ses} SESIONES`, ` · ${it.ses} SESSIONS`) : E2(" · EL PAQUETE", " · THE PACKAGE")}` : "", copago: true };
  }
  if (!c.sin) return { l: E2("Con seguro", "With insurance"), s: E2("NO ATIENDEN SIN SEGURO", "NO UNINSURED VISITS") };
  return !cents && !x && it.k !== "cotiza" ? { l: N.l, s: "" } : N;
}

/* Nadie dijo cuánto cuesta (KE): ni gratis ni sin costo con ese seguro. También con un seguro que aceptan («Pregunta tu copago»). La reserva lo dice antes de confirmar. */
export const precioSePregunta = (it: SvcSalud, P: { declarado?: boolean }): boolean => !it.gratis && !P.declarado && sinSeguroDe(it) == null;

/* Qué llevar (dentro de la app; nunca en un aviso): por video, nada; sin seguro, sin tarjeta; donde no piden papeles, sin identificación. */
export function queLlevar(o: { tele: boolean; seguro: boolean; sinid: boolean }, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (o.tele) return E2("Escríbeles en Mensajes para acordar el enlace del video.", "Message them to agree on the video link.");
  const con = o.seguro && !o.sinid ? E2(" con tu tarjeta del seguro y una identificación", " with your insurance card and an ID") : o.seguro ? E2(" con tu tarjeta del seguro", " with your insurance card") : !o.sinid ? E2(" con una identificación", " with an ID") : "";
  return E2(`Llega 15 minutos antes${con}.`, `Arrive 15 minutes early${con}.`);
}

/* DO-3 · Qué traer o cómo venir, por servicio: el consultorio marca de una lista cerrada (svc_attrs.trae, sin texto libre) y se lee solo dentro de la app: en el servicio, antes de
   enviar y en la cita viva. Nunca en un aviso ni en la cita guardada (se lee del servicio). Sirve igual para una persona y para una mascota. Guardián saludPrecioDeclarado (6). */
export const TRAE = [["orden", "La orden del doctor", "The doctor’s order"], ["estudios", "Estudios o resultados de antes", "Earlier tests or results"], ["meds", "La lista de medicinas", "The list of medicines"], ["vacunas", "La cartilla de vacunas", "The vaccine record"],
  ["papeles", "Los papeles que hay que llenar", "The forms that need filling out"], ["lentes", "Los lentes que usas o su receta", "Your current glasses or their prescription"], ["acomp", "Alguien que te acompañe", "Someone to come with you"],
  // DO-4 · Laboratorio, imagen, vacunas y el examen DOT. Nunca dice qué dejar de tomar ni cuántas horas: eso lo dice el consultorio.
  ["licencia", "Tu licencia de manejar", "Your driver’s license"], ["formdot", "El formulario médico del DOT, si ya lo llenaste", "The DOT medical form, if you already filled it out"], ["informes", "Informes de tu doctor si te tratan por algo", "Reports from your doctor if you are being treated for something"], ["oir", "Tus aparatos para oír", "Your hearing aids"],
  ["ayuno", "Venir en ayunas: pregunta desde qué hora", "Come fasting: ask from what time"], ["vejiga", "Venir con la vejiga llena: pregunta cuánta agua tomar", "Come with a full bladder: ask how much water to drink"], ["manga", "Ropa con mangas fáciles de subir", "Clothes with sleeves that roll up easily"], ["metal", "Sin joyas ni ropa con metal", "No jewelry or clothes with metal"],
  ["piel", "Sin desodorante, talco ni crema", "No deodorant, powder or lotion"], ["implante", "Llámales antes si llevas un marcapasos, un implante o metal en el cuerpo", "Call them first if you have a pacemaker, an implant or metal in your body"], ["embarazo", "Llámales antes si hay o puede haber embarazo", "Call them first if there is or could be a pregnancy"], ["alergia", "Llámales antes si tienes alergias", "Call them first if you have allergies"]] as const;
/* Lo que se hace antes de ir; lo demás de TRAE se lleva en la mano. */
export const COMO_VENIR: ReadonlySet<string> = new Set(["ayuno", "vejiga", "manga", "metal", "piel", "implante", "embarazo", "alergia"]);
export const traeValido = (v: unknown): string[] => (Array.isArray(v) ? TRAE.map((x) => x[0]).filter((k) => v.includes(k)) : []);
export const traeTxt = (v: unknown, es: boolean, como: boolean): string[] => TRAE.filter((x) => traeValido(v).includes(x[0]) && COMO_VENIR.has(x[0]) === como).map((x) => dosIdiomas(es, x[1], x[2]));

/* «Según tus ingresos» solo vale en lo que tiene un precio propio: no en lo gratis con seguro, lo que se cotiza (ya es un «desde») ni el paquete. */
export const admiteEscala = (k: string): boolean => k !== "free" && k !== "cotiza" && k !== "pack";

/* DO-7 · En cuántas visitas va el servicio (svc_attrs.fases): lo declara el consultorio en una consulta o en lo que se cotiza, con precio en las que quiera. La app no lo calcula: solo cuida que
   las visitas no digan otra cosa que el precio del servicio. Con precio exacto, todas suman ese precio (o menos, si a alguna le falta); con «desde», no menos que el «desde»; sin precio en el servicio, ninguna. */
export type Fase = Bi & { cents: number };
export const MAX_FASES = 6;
export const admiteFases = (k: string): boolean => k === "cons" || k === "cotiza";
export function fasesCuadran(f: { cents: number }[], cents: number, k: string, esc: boolean): boolean {
  const todas = f.every((x) => x.cents > 0), suma = f.reduce((n, x) => n + x.cents, 0);
  if (cents <= 0) return f.every((x) => x.cents === 0); // «Pregunta el precio»: las visitas no dicen otro
  if (k === "cotiza" || esc) return !todas || suma >= cents;
  return todas ? suma === cents : suma < cents;
}
/* Lo guardado, listo para enseñar. Si el precio cambió por otro lado (subir todos, un cambio aprobado) y ya no cuadra, o si es gratis o no atienden sin seguro, salen las visitas sin precio: nunca dos precios que se contradicen. */
export function fasesDe(v: unknown, cents: number, k: string, esc: boolean, sinPrecio: boolean): Fase[] {
  if (!admiteFases(k) || !Array.isArray(v)) return [];
  const L = v.filter((x) => x && typeof x.es === "string" && x.es).slice(0, MAX_FASES).map((x) => ({ es: String(x.es), en: String(x.en || x.es), cents: Number.isInteger(x.cents) && x.cents > 0 ? Number(x.cents) : 0 }));
  if (L.length < 2) return [];
  return !sinPrecio && fasesCuadran(L, cents, k, esc) ? L : L.map((x) => ({ ...x, cents: 0 }));
}
