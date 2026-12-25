import "server-only";
import { hayVelorios } from "./velorio";
import { db } from "./db";
import { herramientaFe } from "./fe";
import { daTurnos } from "./turnos";
import { SERVICIO_VIVO, FILTROS_A_LA_VISTA } from "./visible-publico";
import {
  DONATIVO, HELP, LANG_FE, ayudaDiasTexto, ayudaHoyTexto, cortoFe, costoFe, horaFe, lineaFe, largoFe, cajaAlLeer, listaAl, listaTexto, llevaDespensa, DIA_FE, masDias, minIni, paisTexto, papelesFe, respuestaFe, serviciosPorFecha,
  type AyudaDiaFe, type AyudaHorFe, type FechaFe, type HelpFe, type HorarioFe, type KindFe, type PaisRep, type PregFe, type RespFe, type ServicioFe,
} from "./fe-comun";
import { fechaCorta, type Bi } from "./inscripciones-comun";
import { fechasFe } from "./inscripciones";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* La ficha de Iglesias y Religión (Fase 4 · 4id · fase4-iglesias-inmuebles-autos.md §1c, §3, §4id; neg-fe-kind.js faq L44–62, metaOf
   L98–102, btnOf L104, tabL L105, post L108–159). Todo sale de worship_times, fe_settings (lib/fe.ts herramientaFe) y los servicios; el
   servidor decide el próximo servicio con la hora de la ciudad. Iglesias no cobra nada en la app: el donativo es sugerido y la funeraria
   da el total por escrito; «Pedir información» de la funeraria es contacto (llamar o WhatsApp), sin presión. Los sellos (funeraria de PA,
   representante del DOJ, 501(c)(3)) salen solo de una licencia «valid»; su falta nunca se muestra. */
export type FormaPub = "gratis" | "don" | "tot" | "curso" | "pcaja" | "pieza";
export type GrupoFePub = { id: string; label: Bi; inicio: string; libres: number };
export type SvcFePub = { id: string; sec: string | null; name: Bi; desc: Bi; forma: FormaPub; don: boolean; cents: number; dur: Bi | null; inc: Bi[]; no: Bi[]; foto: string | null; grupos: GrupoFePub[] };
export type SelloPub = { kind: string; titulo: Bi; numero: string | null; etiqueta: string };
export type ProximoFe = ServicioFe;
export type FePublica = {
  negocio: { id: string; nombre: string; telefono: string | null; whatsapp: boolean; foto: string | null; radio: number | null };
  kind: KindFe; subs: string[]; otra: boolean; sobria: boolean; linea: Bi; pro: boolean;
  horarios: HorarioFe[]; proximo: ProximoFe | null;
  fechas: FechaFe[]; confirmado: string | null; viejo: boolean; transmision: string | null; ayudaHor: AyudaHorFe[]; ayudaDia: AyudaDiaFe | null; ahora: number; despensa: boolean; resp: RespFe; pideHasta: number;
  velorios: boolean; // Ig-7 · solo si hay: la ficha nunca recibe un nombre
  bil: boolean; esp: boolean; help: HelpFe[]; agotado: boolean; h24: boolean; paises: PaisRep[]; repatria: boolean; lista: string | null; hoy: string; // Ig-2: «precio claro» solo con su lista de precios
  catequesis: boolean;
  secciones: { id: string; name: Bi }[]; servicios: SvcFePub[]; sellos: SelloPub[];
  booking: boolean; // 4ie: «Pedir fecha» e «Inscribirme» se piden en la app (motor de inscripciones, $0).
  turnos: boolean; // Ig-6: aparta turno para su ayuda (interruptor iglesias.turnos y cupos encendidos)
  td?: { k: string; v: string }[]; // las columnas de la tarjeta de Hoy (las pone la página con hoyFe)
};

const SOBRIA = ["Salón de los Testigos de Jehová", "Capilla de los Santos", "Iglesia ortodoxa"];

export async function fePublica(negocio: string): Promise<FePublica | null> {
  const b = (await db().query<{ id: string; name: string; phone: string | null; wa: boolean; foto: string | null; radio: number | null; plan: string; off: Record<string, unknown> | null; fv: string[] }>(
    `select b.id, b.name, b.phone, b.whatsapp as wa, b.service_radius_mi as radio, b.modules_off as off, ${FILTROS_A_LA_VISTA("b")} as fv,
            (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            coalesce((select st.plan from business_stats_cache st where st.business_id = b.id), 'free') as plan
       from businesses b join cities ci on ci.id = b.city_id where b.id = $1 and b.status = 'active' and b.category_id = 'NEG-FE'`, [negocio])).rows[0];
  if (!b) return null;
  const h = (await herramientaFe(negocio))!;
  // Una consulta por cosa, sin N+1: secciones, servicios a la venta, grupos del catecismo y sellos verificados.
  const [S, I, L, turnos] = await Promise.all([
    db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]),
    (b.off ?? {}).svc ? Promise.resolve({ rows: [] as (Omit<SvcFePub, "grupos" | "forma" | "don"> & { k: string | null; fe: string | null; tipo: string | null })[] }) : db().query<Omit<SvcFePub, "grupos" | "forma" | "don"> & { k: string | null; fe: string | null; tipo: string | null }>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.svc_kind as k, i.svc_attrs->>'fe' as fe, case when i.svc_attrs->>'fe' = 'don' then fe_tipo_de(i.subcategory_id, i.template_id) end as tipo, i.price_cents as cents, i.is_free as gratis,
              i.svc_attrs->'dur' as dur, coalesce(i.svc_attrs->'inc', '[]'::jsonb) as inc, coalesce(i.svc_attrs->'no', '[]'::jsonb) as no, i.photos[1] as foto
         from items i where i.business_id = $1 and ${SERVICIO_VIVO("i")} order by i.sort, i.id`, [negocio]),
    db().query<{ kind: string; titulo: Bi; numero: string | null; etiqueta: string }>(
      `select l.kind, k.title as titulo, l.number as numero, k.number_label as etiqueta from licenses l join license_kinds k on k.key = l.kind
        where l.business_id = $1 and l.status = 'valid' and licencia_vale(l.id) and k.category_id = 'NEG-FE' order by k.sort, l.id`, [negocio]),
    daTurnos(negocio),
  ]);
  const cursos = I.rows.filter((x) => x.k === "curso").map((x) => x.id);
  const G = cursos.length ? (await db().query<GrupoFePub & { item: string }>(
    `select g.id::text, g.item_id::text as item, g.label, g.starts_on::text as inicio, greatest(0, g.seats_total - g.seats_outside - g.seats_booked) as libres
       from class_groups g join businesses b on b.id = g.business_id join cities ci on ci.id = b.city_id
      where g.item_id = any($1::bigint[]) and g.purpose = 'insc' and g.status = 'open' and (g.ends_on is null or g.ends_on >= (now() at time zone ci.timezone)::date)
      order by g.starts_on, g.id`, [cursos])).rows : [];
  const servicios: SvcFePub[] = I.rows.map(({ k, fe: fe0, tipo, ...x }) => { const fe = cajaAlLeer(h, { ...x, k, fe: fe0, tipo }) ? "pcaja" : fe0; return { ...x, forma: k === "curso" ? "curso" : fe === "don" || fe === "tot" || fe === "pcaja" || fe === "pieza" ? fe : "gratis", don: fe === "don", grupos: G.filter((g) => g.item === x.id).map(({ item: _i, ...g }) => g) }; });
  const usados = new Set(servicios.map((x) => x.sec));
  const fv = b.fv ?? [];
  return {
    negocio: { id: b.id, nombre: b.name, telefono: b.phone, whatsapp: b.wa, foto: b.foto, radio: b.radio },
    kind: h.kind, subs: h.subsVista, otra: h.subsVista.some((s) => s === "Mezquita" || s === "Sinagoga"), sobria: h.subsVista.some((s) => s === "Mezquita" || s === "Sinagoga" || SOBRIA.includes(s)),
    linea: lineaFe(h.kind, h.subsVista), pro: b.plan === "pro",
    horarios: h.horarios, proximo: proximoServicio(serviciosPorFecha(h.horarios, h.fechas, h.hoy, h.ahora, h.cerradoHasta, undefined, h.sinCulto), h.kind),
    // Lo especial de los próximos 60 días; un horario sin confirmar en 90 días lleva «llama antes de ir».
    fechas: h.fechas.filter((x) => x.ymd <= masDias(h.hoy, 60)), confirmado: h.confirmado, viejo: !h.confirmado || h.confirmado < masDias(h.hoy, -90), transmision: h.transmision,
    velorios: await hayVelorios(b.id),
    ayudaHor: h.ayudaViva, ayudaDia: h.ayudaDia, ahora: h.ahora, despensa: llevaDespensa(h), resp: h.resp, pideHasta: fechasFe(h.hoy).length + 1,
    bil: h.bil, esp: fv.includes("esp") || h.horarios.some((x) => x.lang === "es" || x.lang === "bil"), help: h.help, agotado: h.agotado, h24: h.h24,
    paises: h.paises, repatria: h.repatriaVista, lista: listaAl(h.preciosAl, servicios.filter((x) => x.forma === "tot" || x.forma === "pieza")), hoy: h.hoy, catequesis: h.catequesis,
    secciones: S.rows.filter((x) => usados.has(x.id)), servicios, sellos: L.rows, booking: true, turnos,
  };
}
/* nextCul (L34): el próximo servicio por fecha. En una parroquia, la próxima misa; en un culto, el próximo culto; en un grupo, la próxima reunión; si no hay
   de ese tipo, el próximo de todos. */
export function proximoServicio(L: ServicioFe[], k: KindFe): ProximoFe | null {
  const tipo = k === "misa" || k === "culto" || k === "grupo" || k === "oracion" ? k : null;
  return (tipo && L.find((x) => x.kind === tipo)) || L[0] || null;
}
export const proximoTexto = (n: ProximoFe | null, es: boolean) =>
  !n ? "" : n.dias === 0 ? `${es ? "Hoy" : "Today"} ${horaFe(n.min)}` : n.dias === 1 ? `${es ? "Mañana" : "Tomorrow"} ${horaFe(n.min)}`
    : n.dias > 7 ? `${fechaCorta(n.ymd, es)} · ${horaFe(n.min)}` : `${DIA_FE(es)[n.dow]![1].replace(/^./, (c) => c.toUpperCase())} ${horaFe(n.min)}`;

const lst = (L: string[], y: string) => (L.length <= 1 ? L.join("") : `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}`);
/* El idioma sale de lo que el lugar marcó o de sus horarios; sin nada, se dice que pregunten (antes decía «Inglés»). */
export function idiomaFe(p: Pick<FePublica, "bil" | "esp" | "horarios">, es: boolean) {
  const l = p.bil ? LANG_FE.bil : p.esp ? LANG_FE.es : p.horarios.some((x) => x.lang === "en") ? LANG_FE.en : p.horarios.length ? LANG_FE.otro : null;
  return l ? (es ? l.es : l.en) : es ? "Pregúntales" : "Ask them";
}
export const ayudaFe = (p: Pick<FePublica, "help">, es: boolean) => HELP(es).filter((x) => p.help.includes(x[0] as HelpFe) && x[0] !== "sinid").map((x) => x[1]).join(" · ");
const horariosTexto = (p: FePublica, es: boolean, H = p.horarios) => lst([...H].sort((a, b) => a.dow - b.dow || a.min - b.min).map((x) => `${largoFe(x.dow, x.min, es)}${x.fin ? ` ${es ? "a" : "to"} ${horaFe(x.fin % 1440)}` : ""}${x.lang === "en" ? (es ? " (inglés)" : " (English)") : ""}`), es ? "y" : "and");
const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
const tipoQue = (k: KindFe, es: boolean) => (k === "misa" ? (es ? "PRÓXIMA MISA" : "NEXT MASS") : k === "grupo" ? (es ? "PRÓXIMA REUNIÓN" : "NEXT MEETING") : es ? "PRÓXIMO SERVICIO" : "NEXT SERVICE");

/* Preguntas por tipo (faq L44–62). Ig-1: una respuesta sale SOLO si el lugar la contestó (respuestaFe) o si sale de un dato que él puso; lo demás dice que
   no está en su página y «Pregúntales». Primero las contestadas; hasta cuatro. La de Tu página gana (lo mezcla la página). */
export function faqFe(p: FePublica, es: boolean): { q: string; a: string }[] {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), cul = horariosTexto(p, es), ay = ayudaFe(p, es), idi = idiomaFe(p, es), may = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  type P = { q: string; a: string; si: boolean };
  const NO = E2("No lo dice en su página. Pregúntales.", "Their page does not say. Ask them.");
  const P = (q: string, a: string | null): P => ({ q, a: a ?? NO, si: !!a });
  const R = (q: string, k: PregFe, mas = "") => { const a = respuestaFe(p.resp, k, es); return P(q, a ? `${a}${mas}` : null); };
  const EST = respuestaFe(p.resp, "estatus", es), coste = costoFe(p, es);
  const MEM = R(E2("¿Tengo que ser miembro?", "Do I have to be a member?"), "miembro");
  const HLP = P(E2("¿Ayudan si lo necesito?", "Do you help if I need it?"), ay ? `${E2(`Sí, gratis: ${ay.toLowerCase()}.`, `Yes, free: ${ay.toLowerCase()}.`)}${EST ? ` ${EST}` : ""}` : null);
  const KIDS = P(E2("¿Hay algo para los niños?", "Is there something for kids?"), respuestaFe(p.resp, "ninos", es) ?? (p.help.includes("ninos") ? E2("Tienen escuela bíblica para niños. Pregunta a qué hora.", "They have kids Bible school. Ask what time.") : p.help.includes("jovenes") ? E2("Hay grupo de jóvenes.", "There is a youth group.") : null));
  const CUANTO = P(E2("¿Cuánto cuesta?", "How much does it cost?"), coste.si ? coste.a : null), IDI = P(E2("¿Es en español?", "Is it in Spanish?"), p.bil || p.esp || p.horarios.length ? `${idi}.` : null);
  const HORA = (q: string) => P(q, cul ? `${may(cul)}.` : null);
  const bau = p.servicios.find((x) => /^Bautizo/i.test(x.name.es)), charla = p.resp.charla === "si" ? respuestaFe(p.resp, "charla", es) : null;
  const esp = p.horarios.filter((x) => x.kind === "misa" && (x.lang === "es" || x.lang === "bil")), PAP = R(E2("¿Piden papeles o seguro social?", "Do you ask for papers or SSN?"), "papeles"), CADA = R(E2("¿Cada cuánto puedo venir?", "How often can I come?"), "freq");
  const dd = ayudaDiasTexto(p, "despensa", es), DESP = P(E2("¿Cuándo es la despensa?", "When is the food pantry?"), dd ? `${may(dd)}.` : null);
  const K: Record<KindFe, P[]> = {
    misa: [P(E2("¿Hay misa en español?", "Is there a Spanish mass?"), esp.length ? E2(`Sí: ${horariosTexto(p, es, esp)}.`, `Yes: ${horariosTexto(p, es, esp)}.`) : null),
      R(E2("¿Tengo que estar registrado en la parroquia?", "Do I have to be registered at the parish?"), "registro"),
      P(E2("¿Cómo bautizo a mi hijo?", "How do I baptize my child?"), bau ? [E2("Pides la fecha aquí y la oficina te la confirma.", "Ask for the date here and the office confirms it."), charla,
        bau.forma === "don" && bau.cents ? E2(`El donativo de ${usd(bau.cents)} es sugerido; si no puedes, no se cobra.`, `The ${usd(bau.cents)} donation is suggested; if you cannot, there is no charge.`) : ""].filter(Boolean).join(" ") : null),
      HLP, ...(p.despensa ? [DESP, PAP] : []), MEM, KIDS],
    culto: [HORA(E2("¿A qué hora es el servicio?", "When is the service?")), MEM, KIDS,
      p.help.includes("transporte") ? P(E2("¿Hay transporte?", "Are there rides?"), E2("Sí, gratis los días de servicio. Llama antes para ponerte de acuerdo.", "Yes, free on service days. Call ahead to arrange it.")) : HLP, ...(p.despensa ? [DESP, PAP] : [])],
    grupo: [R(E2("¿Tengo que ser miembro?", "Do I have to be a member?"), "miembro"), CUANTO, HORA(E2("¿Cuándo se reúnen?", "When do you meet?")), IDI],
    sacr: [P(E2("¿Cómo pido la fecha?", "How do I ask for a date?"), E2(`Aquí, hasta ${p.pideHasta} días antes. Para más adelante, habla con la oficina.`, `Here, up to ${p.pideHasta} days ahead. For later dates, talk to the office.`)), CUANTO,
      P(E2("¿Qué necesito para empezar?", "What do I need to start?"), charla ? `${charla} ${E2("Pregunta en la oficina qué papeles llevar.", "Ask the office which papers to bring.")}` : null), IDI],
    consejo: [P(E2("¿Es un terapeuta?", "Is it a therapist?"), E2("No. Es consejería de la iglesia, no terapia médica. Si piensas hacerte daño, llama o escribe al 988.", "No. It is church counseling, not medical therapy. If you think of hurting yourself, call or text 988.")),
      CUANTO, R(E2("¿Es privado?", "Is it private?"), "privado"), MEM],
    fun: [P(E2("¿Atienden a cualquier hora?", "Do you answer at any hour?"), p.h24 ? E2("Sí, las 24 horas, todos los días.", "Yes, 24 hours, every day.") : null),
      P(E2("¿Me dan el precio antes?", "Do I get the price first?"), p.lista ? `${E2("Sí. Aquí está su", "Yes. Here is their")} ${minIni(listaTexto(p.lista, p.hoy, es))}. ${E2("El total va por escrito antes de firmar, con lo que va aparte.", "The total is in writing before you sign, with anything extra.")}` : E2("No está en su página. Pregunta el precio: por teléfono te lo tienen que decir y en persona te dan la lista.", "It is not on their page. Ask for the price: they have to tell you by phone and give you the list in person.")),
      P(E2("¿Cuánto tarda la repatriación?", "How long does repatriation take?"), p.paises.length ? `${p.paises.map((x) => paisTexto(x, es)).join(" · ")}. ${E2("Los papeles pueden alargarlo.", "Paperwork can make it longer.")}` : null),
      P(E2("¿Hay plan de pagos?", "Is there a payment plan?"), null)],
    oracion: [P(E2("¿Cuesta?", "Does it cost?"), E2("No. Nunca se cobra por orar.", "No. Prayer is never charged.")),
      P(E2("¿A qué hora puedo llamar?", "When can I call?"), p.h24 ? E2("A cualquier hora.", "Any time.") : cul ? `${may(cul)}.` : null), R(E2("¿Visitan el hospital o la cárcel?", "Do you visit hospitals or jail?"), "visitas"), IDI],
    ayuda: [PAP, CADA, ...(dd ? [DESP] : []), MEM, R(E2("¿Puedo ayudar como voluntario?", "Can I volunteer?"), "voluntarios")],
    tienda: [P(E2("¿Hacen encargos?", "Do you take orders?"), null), P(E2("¿El precio es el de la caja?", "Is the price the one at the register?"), E2("Sí.", "Yes.")), IDI],
  };
  const T = K[p.kind] ?? K.culto, L = [...T.filter((x) => x.si), ...T.filter((x) => !x.si)].map(({ q, a }) => ({ q, a }));
  // Ayuda migratoria (§6 #18): sin sello del DOJ, «pregunta si tienen un representante acreditado»; nunca consejo legal.
  if (p.kind === "ayuda" && p.subs.includes("Ayuda migratoria de la iglesia")) {
    const doj = p.sellos.find((s) => s.kind === "fe_doj");
    L.splice(3, 1, { q: E2("¿Me ayudan con inmigración?", "Can you help with immigration?"), a: doj ? E2(`Con un representante acreditado del DOJ (${doj.etiqueta} ${doj.numero ?? ""}). No es consejo legal de un abogado.`.replace(" )", ")"), `With a DOJ-accredited representative (${doj.etiqueta} ${doj.numero ?? ""}). It is not legal advice from a lawyer.`.replace(" )", ")"))
      : E2("Orientan gratis, pero no es consejo legal. Pregunta si tienen un representante acreditado del DOJ.", "They guide you for free, but it is not legal advice. Ask whether they have a DOJ-accredited representative.") });
  }
  return L.slice(0, 4);
}

/* La tarjeta de Hoy por tipo (post L122–129): columnas con datos reales y la frase de cómo se llega + la línea fija. `hoy` = el horario
   de hoy que ya calculó la ficha («9 AM – 5 PM» o «Cerrado»). */
export function hoyFe(p: FePublica, es: boolean, hoy: string) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), k = p.kind, idi = idiomaFe(p, es), nx = proximoTexto(p.proximo, es), b = (t: Bi) => (es ? t.es : t.en);
  const cols: { k: string; v: string }[] = k === "fun" ? [{ k: E2("ATIENDE", "ANSWERS"), v: p.h24 ? E2("24 horas", "24 hours") : hoy }, { k: E2("PRECIO", "PRICE"), v: p.lista ? E2("Precio claro", "Clear price") : E2("Pregunta el precio", "Ask for the price") },
      p.paises[0] ? { k: E2("REPATRIACIÓN", "REPATRIATION"), v: `${paisTexto(p.paises[0], es)}${p.paises.length > 1 ? ` ${E2("y más", "and more")}` : ""}` } : { k: E2("LO QUE VA APARTE", "ANYTHING EXTRA"), v: E2("Se dice antes de firmar", "Stated before you sign") }]
    : k === "ayuda" ? [{ k: E2("HOY", "TODAY"), v: ayudaHoyTexto(p, es, p.ahora).v }, { k: E2("PAPELES", "PAPERS"), v: papelesFe(p, es) }, { k: E2("COSTO", "COST"), v: E2("Gratis", "Free") }]
    : k === "consejo" || k === "oracion" ? [{ k: E2("HOY", "TODAY"), v: p.h24 ? E2("24 horas", "24 hours") : hoy }, { k: E2("COSTO", "COST"), v: costoFe(p, es).v }, { k: E2("IDIOMA", "LANGUAGE"), v: idi }]
    : k === "tienda" ? [{ k: E2("HOY", "TODAY"), v: hoy }, { k: E2("PRECIO", "PRICE"), v: E2("El de la caja", "The register price") }, { k: E2("IDIOMA", "LANGUAGE"), v: idi }]
    : [{ k: tipoQue(k, es), v: nx || E2("Pregúntales", "Ask them") }, { k: E2("IDIOMA", "LANGUAGE"), v: idi }, { k: E2("AYUDA GRATIS", "FREE HELP"), v: ayudaFe(p, es) || E2("Pregúntales", "Ask them") }];
  const cita = p.servicios.some((x) => x.dur);
  const sub = !p.pro ? "" : k === "oracion" ? (p.h24 ? E2("Puedes llamar a cualquier hora. ", "You can call any time. ") : "")
    : k === "ayuda" ? (cita ? E2("Lo que dice «con cita» se pide a la oficina. ", "Anything marked «by appointment» is requested from the office. ") : "")
    : k === "fun" ? (p.h24 ? E2("Te atienden a cualquier hora. ", "They answer at any hour. ") : "")
    : k === "consejo" || k === "tienda" ? "" : E2("Para ir al servicio no hay que inscribirse. ", "No signup needed to go to the service. ");
  return { cols, sub: `${sub}${b(p.linea)}`, h24: p.h24 };
}
/* El donativo nunca se cobra: toda fila de donativo lo dice con estas palabras (guardián ayudaGratisIglesia). */
export const donativoTexto = (es: boolean) => (es ? DONATIVO.es : DONATIVO.en);
export { cortoFe };
