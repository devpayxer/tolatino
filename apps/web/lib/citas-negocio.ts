import "server-only";
import { cadaSilla } from "./modelo-precios";
import { esDuenoHoy, MARCA_VIVA } from "./cita-por-asignar";
import { frenoPorReclamo } from "./ayuda-etapa";
import { ponerAcceso, txAcceso } from "./acceso-db";
import { noCambia, type NoCambia } from "./cambio-cita";
import { contexto, fecha, gente, hm2m, horaL, huecos, ocupadas, trabaja, CON_LICENCIA, DIAS, type Ctx, type Hueco, type Persona, type Q } from "./citas";
import { AVISOS, citaDelNegocio, porAsignar, ev, horaLibre, sigueLibre, vencerCitas, type Op } from "./citas-flujo";
import { abrirPropuesta, aDom, cambiarPersona, deberDevolucion, LIMITE_SQL, llegadaPuede, LLEGUE_ANTES_MIN, negocioCancela, propuestaAbierta } from "./citas-salidas";
import { repararEstimados } from "./estimados";
import { llaveCita } from "./cita-razones";
import { txAuditada, type AlGuardar } from "./db";
import { avisar } from "./avisos";
import { contar, sinDevoluciones, usdTxt, type DevCuenta } from "./devolucion-cancelar";
import { dicho, dineroCliente, saldar } from "./devolucion-sola";
import { enteroONulo, uuidONulo } from "./llave-sql";
import { primerNombre } from "./nombre";
import { notaLinea } from "./nota-linea";
import { avisoAusente, llamoAlCliente } from "./no-pude-entrar";
import { diaBi } from "./dos-idiomas";
import { laHora, limiteAviso, type Limite } from "./plazo-txt";
import { armarDias, franjas, type HorasVisita } from "./visitas";
import { soloLectura } from "./vista-equipo";
import { OPERACION_DELICADA } from "./operacion-delicada";

/* 23 dic (Citas · salidas, B4 de docs/diseno/plan/citas-dinero-salidas.md; reglas 8, 9 y 10) · El negocio con una cita CONFIRMADA que no empezó. Vale para Auto, Hogar, Belleza,
   Doctores y Profesionales. El permiso (ord; cancelar con dinero, además pay) lo mira la acción (app/panel/acciones-citas.ts) y llega aquí ya resuelto.
   - pasarCita: a otra persona del equipo que recibe citas, hace ese servicio, trabaja a esa hora y la tiene libre con su margen; en Doctores y Profesionales, con su licencia verificada y
     sin vencer. Con sillas rentadas, un depósito ya está en la cuenta de una silla: esa cita no se pasa, se cancela con devolución. La hora no cambia.
   - proponerHora: la cita SIGUE confirmada a su hora, con una sola propuesta abierta (change_proposals, de cualquiera de los dos lados) que vence sola. La contesta el cliente en
     citas-flujo › citaCliente (aceptar / nogracias): al aceptar se vuelven a mirar la persona y la hora, y se mueve con moverHora. El plazo: citas-salidas › abrirPropuesta.
     A domicilio, también desde que termina la franja si nadie llegó (Seguridad · S-87); mientras tanto el cliente conserva su «No llegó».
   - retirarHora: el negocio la retira mientras el cliente no contesta; la cita sigue igual y la hora propuesta queda libre. Si el aviso de la propuesta ya le llegó, se le avisa.
   - cancelarCitaNegocio: con motivo; vuelve todo lo pagado aunque sea tarde (deberDevolucion), la hora queda libre, y la visita de un plan se repone. También con el
     negocio ya en camino o ya en la casa, mientras el cliente no aprobó nada (citas-salidas › negocioCancela): si no se da, el cliente no pierde nada.
   Cada una, dentro del candado del negocio y con la cita bloqueada; el dinero y los avisos, después. Guardián citaDelNegocioConfirmada. Prueba: pruebas/e2e/cita-negocio-salidas.cjs. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
export type ResN = { ok: true } | No;
const bi = (es: string, en: string): Bi => ({ es, en });
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const NUM = /^C-\d{1,10}$/, CATS = ["NEG-BELL", "NEG-TIENDA", "NEG-AUTO", "NEG-HOGAR", "NEG-SALUD", "NEG-PRO"];
const NO_ES = no("Esa cita no existe.", "That booking does not exist."), YA = no("Esta cita ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");
const ASIGNA = no("Está por asignar: primero ponle a alguien.", "It needs someone: assign it first.");
const CERRADO = bi("Tu negocio no está activo: no se pueden mover citas.", "Your business is not active: bookings cannot be moved.");
const HAY_CAMBIO: Record<"business" | "customer", Bi> = {
  business: bi("Hay un cambio de hora sin responder. Espera la respuesta del cliente o retira tu propuesta.", "There is a time change waiting for a reply. Wait for the client’s answer or withdraw your proposal."),
  customer: bi("Hay un cambio de hora sin responder. Contéstalo primero.", "There is a time change waiting for a reply. Answer it first."),
};
/* Con menos de estos minutos por delante no da tiempo a contestar otra hora. */
const PROPONER_MIN = 15;
/* Cada una le llega al cliente al teléfono: tantas propuestas y tantos cambios de persona por cita, y no más. */
const VECES = 3;
const yaVarias = async (c: Q, opId: string, que: "reassigned" | "change_proposed"): Promise<boolean> =>
  (await c.query<{ n: number }>(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2 and actor = 'member'`, [opId, que])).rows[0]!.n >= VECES;

const sinEmpezar = (o: Op) => o.status === "confirmed" && !o.detail;
/* Pasada la franja de una visita a domicilio en la que nadie llegó, el negocio todavía puede proponer otra hora, también si ya iba en camino: la cita sigue a la suya hasta el sí del cliente. */
const tardia = (o: Op) => o.status === "confirmed" && aDom(o.det) && (!o.detail || o.detail === "road") && o.fin >= 0;
/* CIT-3 · Otra hora se propone también en una solicitud sin contestar: deja su hora y pasa a esperar al cliente, como «Otra hora» (citas-flujo › citaPaso). */
const porContestar = (o: Op) => o.status === "pending" && !o.detail;
const proponible = (o: Op) => sinEmpezar(o) || tardia(o);
/* Hay dinero del cliente de por medio: retenido, o cobrado y todavía sin devolver del todo. */
const conDinero = (o: Pick<Op, "pay" | "amount" | "dep" | "refunded">) => o.pay === "held" || ((o.pay === "captured" || o.pay === "partially_refunded") && (o.amount ?? o.dep) > (o.refunded ?? 0));
const diaDe = (x: Ctx, ymd: string) => Math.round((Date.parse(ymd) - Date.parse(x.hoy)) / 864e5);
const diaCorto = (ymd: string): Bi => { const d = Number(ymd.slice(8)), m = Number(ymd.slice(5, 7)); return { es: `${d}/${m}`, en: `${m}/${d}` }; };

/* ── Pasarla a otra persona ── */
/* Lo que hace falta saber del equipo, leído una vez: vale para una cita o para toda una lista (CIT-3, sin una consulta por cita). `items` y `dias`: los servicios y los días de esas citas. */
export type Equipo = { x: Ctx; g: Persona[]; occ: Awaited<ReturnType<typeof ocupadas>>; kinds: Map<string, string>; dueno: Persona | null; hacen: { item: string; id: string; si: boolean; va: boolean }[]; lic: { id: string; ymd: string; svc: string | null }[] };
export async function leerEquipo(c: Q, biz: string, items: (string | null)[], dias: string[], sinOp: string | null = null, desde: string | null = null): Promise<Equipo | null> {
  const x = await contexto(c, biz, CATS, { loAceptado: true });
  if (!x) return null;
  const I = [...new Set(items.filter((z): z is string => !!z))];
  const M = (await c.query<{ id: string; kind: string; nombre: string; foto: string | null; si: boolean }>(`select id::text, kind, display_name as nombre, photo_url as foto, status = 'active' as si from business_members where business_id = $1`, [biz])).rows, d = M.find((m) => m.kind === "owner" && m.si);
  return {
    x, g: await gente(c, x, I.length === 1 ? I[0]! : null), occ: await ocupadas(c, desde && diaDe(x, desde) >= DIAS ? { ...x, hoy: desde } : x, sinOp), // `desde`: el relevo de una cita lejana mira la agenda de ese día
    kinds: new Map(M.map((r) => [r.id, r.kind])),
    dueno: d ? { id: d.id, nombre: d.nombre, corto: primerNombre(d.nombre), kind: "owner", silla: null, foto: d.foto, auto: false, resp: x.pol.resp, dep: 0, recibe: false, mismo: true, wk: null, cuenta: null, lic: null } : null, // aunque no reciba citas ni salga en la página
    hacen: I.length ? (await c.query<{ item: string; id: string; si: boolean; va: boolean }>(
      `select s.item_id::text as item, s.member_id::text as id, not ($3::boolean and (i.subcategory_id is not null or i.template_id is not null) and s.price_cents is not distinct from 0 and not i.is_free) as si, m.leaving is not null as va
         from staff_services s join items i on i.id = s.item_id join business_members m on m.id = s.member_id where ${MARCA_VIVA} and s.item_id = any($1::bigint[]) and i.business_id = $2`, [I, biz, cadaSilla(x.model)])).rows : [], // el precio de una silla solo cuenta con sillas rentadas
    // S-58 · Doctores y Profesionales: quién puede ESE día y para ESE servicio, con la misma regla que al reservar (puede_atender). items y dias van en parejas, uno por cita.
    lic: CON_LICENCIA.includes(x.cat) ? (await c.query<{ id: string; ymd: string; svc: string | null }>(
      `select m.id::text as id, d.ymd, d.svc::text as svc from (select distinct z.svc, z.ymd, (z.ymd::date + time '12:00') at time zone $4 as at from unnest($2::bigint[], $3::text[]) as z(svc, ymd)) d cross join business_members m
        where m.business_id = $1 and m.status = 'active' and (trabaja_con_licenciados($1) or cardinality(clases_del_articulo(d.svc, d.at)) > 0) and puede_atender($1, d.svc, m.id, d.at)`, [biz, items, dias, x.tz])).rows : [],
  };
}
export const svcDe = (o: Pick<Op, "det">): string | null => { const s = enteroONulo(o.det?.svcId); return s == null ? null : String(s); };
export type ParaPasar = Pick<Op, "id" | "biz" | "mid" | "ymd" | "hm" | "dur" | "buf" | "fin" | "det" | "pay" | "amount" | "dep" | "refunded">;
/* Quién puede tomarla, sin mirar la hora: recibe citas, hace ese servicio, su licencia y el depósito. `conElla`: si quien la tiene todavía puede, es ella; si no, las demás. */
function pueden(E: Equipo, o: ParaPasar, conElla = false): { no: Bi | null; L: Persona[]; fijo?: true } {
  const nadie = (es: string, en: string, fijo?: true) => ({ no: { es, en }, L: [], ...(fijo ? { fijo } : {}) }); // fijo: ni el dueño (el dinero está en una silla)
  const svc = svcDe(o), marcados = svc ? E.hacen.filter((h) => h.item === svc) : [], hacen = marcados.filter((h) => !h.va); // quien ya está saliendo no toma nada nuevo
  const ella = conElla ? E.g.find((p) => p.id === o.mid && p.recibe && (p.lic == null || p.lic > 0) && (!marcados.length || marcados.some((h) => h.id === p.id))) : null;
  if (ella) return { no: null, L: [ella] };
  const pagada = conDinero(o), sillas = E.x.model === "chair", de = o.mid ? E.kinds.get(o.mid) : null;
  // El depósito está donde quedó el día que se pidió, aunque hoy trabajen de otra forma; sin ese dato (citas de antes), manda la silla de esa persona.
  if (sillas && pagada && de === "renter") return nadie("El depósito está en la cuenta de esa silla. Cancela la cita: se devuelve completo.", "The deposit is in that chair’s account. Cancel the booking: it is refunded in full.", true);
  if (pagada && (o.det?.cuenta ?? (de === "renter" ? "silla" : "negocio")) === "silla") return nadie("El depósito está en la cuenta de esa silla. Cancela la cita: se devuelve completo.", "The deposit is in that chair’s account. Cancel the booking: it is refunded in full.", true);
  let L = E.g.filter((p) => p.recibe && p.id !== o.mid && !(sillas && pagada && p.kind === "renter"));
  // Quién hace ese servicio: los marcados (en lo del catálogo, con su precio); sin nadie marcado, cualquiera que recibe citas.
  if (hacen.length) L = L.filter((p) => hacen.some((h) => h.id === p.id && h.si));
  if (!L.length) return nadie("No hay otra persona en tu equipo que haga este servicio y reciba citas.", "Nobody else on your team does this service and takes bookings.");
  if (o.det?.rubro === "salud" || o.det?.rubro === "pro") {
    L = L.filter((p) => E.lic.some((l) => l.id === p.id && l.ymd === o.ymd && l.svc === svc)); // S-58 · su licencia vale el día de la cita, para ese servicio
    if (!L.length) return nadie("Nadie más en tu equipo tiene su licencia verificada para esta cita.", "Nobody else on your team has a verified license for this booking.");
  }
  return { no: null, L };
}
/* De ellas, quién trabaja a esa hora y la tiene libre con su margen. */
/* `relevo` (E-4, citas-relevo): quien la llevaba se va; vale también lejana o ya empezada (esa, para cualquiera que haga el servicio: el trabajo está en curso). */
export function libresPara(E: Equipo, o: ParaPasar & Partial<Pick<Op, "detail">>, relevo = false): { no: Bi | null; L: Persona[] } {
  const nadie = (es: string, en: string) => ({ no: { es, en }, L: [] });
  const x = E.x, i = diaDe(x, o.ymd), m = hm2m(o.hm);
  if (i >= DIAS && !relevo) return nadie(`Podrás pasarla cuando falten menos de ${DIAS} días.`, `You can hand it over once it is less than ${DIAS} days away.`);
  const q = pueden(E, o);
  // Empezada, o su hora ya pasó: se dice quién la atiende o la atendió. El dueño siempre puede tomarla, aunque no reciba citas ni haga ese servicio: así la termina y la cobra. Dos excepciones: el
  // dinero que está en la cuenta de una silla (se cancela) y lo que pide licencia (Salud y Profesionales).
  if (relevo && ((!!o.detail && o.detail !== "seg") || o.fin >= 0)) {
    const D = E.dueno, vale = D && D.id !== o.mid && !q.fijo && o.det?.rubro !== "salud" && o.det?.rubro !== "pro" && !q.L.some((p) => p.id === D.id);
    return vale ? { no: null, L: [...q.L, D] } : q;
  }
  if (q.no) return q;
  const L = q.L.map((p) => ({ ...p, lic: null })).filter((p) => trabaja(x, p, i, m, o.dur) /* su licencia ya se miró para ese día, también lejano */ && !E.occ.some((z) => z.m === p.id && z.ymd === o.ymd && m < z.e && z.s < m + o.dur + o.buf));
  return L.length ? { no: null, L } : nadie("Nadie más está libre a esa hora. Propón otra hora o cancélala.", "Nobody else is free at that time. Propose another time or cancel it.");
}
/* A quién se le puede pasar. `no`: por qué a nadie. La misma cuenta la usan la lista del panel y la acción, que la repite dentro del candado. */
export async function aQuien(c: Q, o: Op, relevo = false): Promise<{ no: Bi | null; L: Persona[] }> {
  if (o.fin >= 0 && !relevo) return { no: bi("Esta cita ya pasó.", "This booking is already over."), L: [] };
  const abierta = await propuestaAbierta(c, o.id);
  if (abierta) return { no: HAY_CAMBIO[abierta], L: [] };
  const E = await leerEquipo(c, o.biz, [svcDe(o)], [o.ymd], o.id, relevo ? o.ymd : null);
  return E ? libresPara(E, o, relevo) : { no: CERRADO, L: [] };
}

export async function pasarCita(negocio: string, numero: string, miembro: string, actorId: string, alGuardar?: AlGuardar<{ ok: true; de: string | null; a: string }>): Promise<ResN> {
  const a = uuidONulo(miembro);
  if (!NUM.test(numero)) return NO_ES;
  if (!a) return no("Elige a quién se la pasas.", "Choose who takes it.");
  await vencerCitas({ negocio, numero });
  let con = "", cita = null as Op | null;
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true; de: string | null; a: string } | No> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await citaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    if (!(sinEmpezar(o) || porContestar(o)) || o.mid === a) return YA;
    const freno = await frenoPorReclamo(c, o.id, "pasar"); if (freno) return { ok: false, msg: freno }; // S-85
    if (await porAsignar(c, o)) return ASIGNA; // E-4 · eso es «Asignar» (citas-relevo), que no gasta estos cambios
    if (await yaVarias(c, o.id, "reassigned")) return no(`Ya cambiaste ${VECES} veces a quien atiende esta cita. Llama al cliente o cancélala.`, `You already changed who takes this booking ${VECES} times. Call the client or cancel it.`);
    const q = await aQuien(c, o);
    if (q.no) return { ok: false, msg: q.no };
    const p = q.L.find((z) => z.id === a);
    if (!p || (await sigueLibre(c, o, o.ymd, hm2m(o.hm), a))) return no("Esa persona no puede tomar esta cita: no hace el servicio, no trabaja a esa hora o ya la tiene ocupada. Elige a otra.", "That person cannot take this booking: they do not do the service, do not work at that time or are already booked. Choose someone else.");
    const de = o.mid ? (await c.query<{ n: string }>(`select display_name as n from business_members where id = $1::uuid`, [o.mid])).rows[0]?.n ?? null : null;
    if (!(await cambiarPersona(c, { id: o.id, a, por: { evento: "reassigned", actor: "member", id: actorId, nota: { es: `Ahora atiende ${p.nombre}${de ? ` (antes, ${de})` : ""}`, en: `Now with ${p.nombre}${de ? ` (before, ${de})` : ""}` } } }))) return YA;
    con = primerNombre(p.nombre); cita = o;
    return { ok: true, de, a: p.nombre };
  });
  if (!r.ok) return r;
  // En lo delicado, el aviso neutro: sin el negocio ni la persona.
  const o = cita!;
  if (o.det?.rubro === "salud") await avisar(o.uid, "sal_cita_pasada_libre", { dia: diaBi(o.ymd), hora: horaL(hm2m(o.hm)) }, { href: `/cita/${numero}`, ref: ["appointment", numero] });
  else await AVISOS.cliente(numero, "cita_pasada_libre", { con });
  return { ok: true };
}

/* ── Proponer otra hora ── */
const NO_MUEVE: Record<NoCambia, Bi> = {
  plan: bi("Una visita de plan no cambia de hora. Si no puedes ir, cancélala: se repone una semana después.", "A plan visit does not change time. If you cannot go, cancel it: it is replaced one week later."),
  urgencia: bi("Una urgencia no cambia de hora: pásala a otra persona o cancélala.", "An emergency does not change time: hand it over or cancel it."),
  traslado: bi("La hora de un traslado se acuerda con el cliente, porque son dos lugares. Llámalo o cancela.", "A transport time is agreed with the customer, because there are two places. Call them or cancel."),
  flota: bi("La hora de una visita de flota se acuerda con el cliente, porque son varios vehículos. Llámalo o cancela.", "A fleet visit time is agreed with the customer, because there are several vehicles. Call them or cancel."),
};
/* La agenda de quien tiene la cita, para elegir la hora nueva. Con la misma cuenta que al reservar; su propia hora no cuenta como ocupada, pero tampoco se ofrece. Si quien la tiene ya no está, no recibe
   citas o no hace ese servicio, la de las demás personas que sí pueden (cada hora dice con quién: `who`). `E0`: el equipo ya leído, para una lista. */
async function agenda(c: Q, o: Op, E0?: Equipo): Promise<{ no: Bi } | { no: null; x: Ctx; libres: (k: number) => Hueco[] }> {
  const f = (await c.query<{ dos: boolean; flota: boolean }>(
    `select exists (select 1 from service_requests r where r.number = $1 and r.user_id = $2 and r.mode = 'tr') as dos, exists (select 1 from service_requests r where r.number = $1 and r.user_id = $2 and r.form ? 'flota') as flota`,
    [(o.det?.pre as { num?: string } | undefined)?.num ?? null, o.uid])).rows[0]!;
  const K = noCambia(o.det, f);
  if (K) return { no: NO_MUEVE[K] };
  if (o.mins_to < PROPONER_MIN && !tardia(o)) {
    if (!aDom(o.det) || o.mins_to > 0) return { no: bi("Falta muy poco para esta cita. Llama al cliente o cancélala.", "This booking is about to start. Call the customer or cancel it.") };
    const fin = horaL(hm2m(o.hm) + o.pasan - o.fin);
    return { no: bi(`La franja ya empezó. Si no llegas, podrás proponer otra hora desde ${laHora(fin)}.`, `The window already started. If you cannot make it, you can propose another time from ${fin}.`) };
  }
  const abierta = await propuestaAbierta(c, o.id);
  if (abierta) return { no: HAY_CAMBIO[abierta] };
  const E = E0 ?? (await leerEquipo(c, o.biz, [svcDe(o)], [o.ymd], o.id));
  if (!E) return { no: CERRADO };
  const { x, occ } = E, q = pueden(E, o, true);
  // S-58 · Quien la tiene no puede por su licencia y nadie más puede: se dice eso, que es lo que se arregla.
  if (q.no) { const suya = E.g.find((p) => p.id === o.mid && p.recibe); return { no: suya?.lic != null && suya.lic <= 0 ? bi("Quien tiene esta cita no tiene su licencia al día: no puede tomar otra hora. Renuévala o pásala a otra persona.", "The license of whoever has this booking is not current: they cannot take another time. Renew it or hand the booking over.") : q.no }; }
  const otra = !!o.mid && q.L[0]!.id !== o.mid;
  // Una confirmada que acepta otra hora se vuelve a mirar con quien la tenía (citas-flujo › sigueLibre): si ya salió del equipo, se pasa o se cancela; si no, la hora tiene que estar libre para las dos.
  if (otra && o.status === "confirmed" && !E.g.some((p) => p.id === o.mid)) return { no: bi("Quien tiene esta cita ya no está en tu equipo. Pásala a otra persona o cancélala.", "Whoever has this booking is no longer on your team. Hand it over or cancel it.") };
  const i0 = diaDe(x, o.ymd), m0 = hm2m(o.hm);
  return { no: null, x, libres: (k) => {
    const ymd = fecha(x.hoy, k), suyas = otra && o.status === "confirmed" ? occ.filter((z) => z.m === o.mid && z.ymd === ymd) : [];
    const h = huecos(x, q.L, k, o.dur, o.buf, occ).filter((z) => k !== i0 || z.m !== m0).map((z) => (suyas.some((s) => z.m < s.e && s.s < z.m + o.dur + o.buf) ? { ...z, free: false } : z));
    return aDom(o.det) ? franjas(h) : h;
  } };
}
export type HorasNegocio = Pick<HorasVisita, "dias" | "sl" | "sig"> | { no: Bi };
export async function horasNegocio(negocio: string, numero: string, i: number): Promise<HorasNegocio | null> {
  if (!NUM.test(numero) || soloLectura()) return null;
  return txAcceso({ negocio }, async (c) => {
    const o = await citaDelNegocio(c, negocio, numero, false);
    if (!o || !(proponible(o) || porContestar(o))) return null;
    const A = await agenda(c, o);
    return A.no ? { no: A.no } : armarDias(A.x.hoy, A.libres, Number(i));
  });
}

export async function proponerHora(negocio: string, numero: string, f: { i: number; m: number }, actorId: string, alGuardar?: AlGuardar<{ ok: true; ymd: string; hora: string }>): Promise<ResN> {
  if (!NUM.test(numero)) return NO_ES;
  const i = Number(f?.i), m = Number(f?.m);
  if (!(Number.isInteger(i) && Number.isInteger(m) && m >= 0 && m < 1440 && i >= 0 && i < DIAS)) return no("Elige día y hora.", "Choose day and time.");
  await vencerCitas({ negocio, numero }); // la propuesta que ya venció se cierra antes de mirar
  let hasta = null as Limite | null, solicitud = false, con = "", delicada = false;
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true; ymd: string; hora: string } | No> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await citaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    const nueva = porContestar(o);
    if (!proponible(o) && !nueva) return YA;
    const freno = await frenoPorReclamo(c, o.id, "cambio"); if (freno) return { ok: false, msg: freno }; // S-85
    if (await porAsignar(c, o)) return ASIGNA;
    if (await yaVarias(c, o.id, "change_proposed")) return no(`Ya propusiste ${VECES} horas para esta cita. Llama al cliente o cancélala.`, `You already proposed ${VECES} times for this booking. Call the client or cancel it.`);
    const A = await agenda(c, o);
    if (A.no) return { ok: false, msg: A.no };
    const h = A.libres(i).find((z) => z.m === m && z.free);
    if (!h) return no("Esa hora no está libre en tu agenda. Elige otra.", "That time is not open in your schedule. Pick another.");
    const ymd = fecha(A.x.hoy, i);
    // Con otra persona: en una solicitud pasa ya (su hora queda libre); en una confirmada, cuando el cliente acepte (citas-salidas › moverHora). Por eso la confirmada sigue con quien la tenía.
    const a = h.who ?? o.mid, otra = a && a !== o.mid ? a : null;
    if (otra) con = primerNombre((await c.query<{ n: string }>(`select display_name as n from business_members where id = $1::uuid`, [otra])).rows[0]?.n ?? "");
    if (otra && nueva && !(await cambiarPersona(c, { id: o.id, a: otra, conHora: true, por: { evento: "reassigned", actor: "member", id: actorId, nota: { es: `Ahora atiende ${con}`, en: `Now with ${con}` } } }))) return YA;
    hasta = await abrirPropuesta(c, { id: o.id, ymd, m, member: a, tz: o.tz, actorId });
    const d = diaCorto(ymd), hora = `${horaL(m)}${otra ? ` · ${con}` : ""}`;
    delicada = o.det?.rubro === "salud" || (await c.query<{ si: boolean }>(`select ${OPERACION_DELICADA("o")} as si from operations o where o.id = $1::bigint`, [o.id])).rows[0]?.si !== false; // S-99
    if (nueva) await c.query(`update operations set status = 'change_proposed', answered_at = now(), updated_at = now() where id = $1::bigint`, [o.id]);
    solicitud = nueva;
    await ev(c, o.id, "change_proposed", "member", actorId, nueva ? { es: `Propuso el ${d.es} a las ${hora}`, en: `Proposed ${d.en} at ${hora}` } : { es: `Propuso el ${d.es} a las ${hora}; la cita sigue a su hora`, en: `Proposed ${d.en} at ${hora}; the booking keeps its time` });
    return { ok: true, ymd, hora };
  });
  if (!r.ok) return r;
  const h = limiteAviso(hasta!);
  const quien = con && !delicada ? { es: ` Te atendería ${con}.`, en: ` ${con} would see you.` } : { es: "", en: "" };
  if (solicitud) await AVISOS.cliente(numero, "cita_alt", { dev: { es: `${quien.es} Tienes hasta las ${h.es}.`, en: `${quien.en} You have until ${h.en}.` } });
  else if (con && !delicada) await AVISOS.cliente(numero, "cita_prop_con", { hasta: h, con });
  else await AVISOS.cliente(numero, "cita_prop", { hasta: h });
  return { ok: true };
}

/* Pieza A · La primera hora libre de cada una, de la suya en adelante, sin que dos caigan a la vez con la misma persona. Solo mira: al proponer, proponerHora lo vuelve a comprobar todo. */
export type Primera = { numero: string; ymd: string; m: number; con: { id: string; nombre: string } | null } | { numero: string; no: Bi };
export async function primerasHoras(negocio: string, numeros: string[]): Promise<Primera[]> {
  const L = numeros.filter((n) => NUM.test(n)).slice(0, 60);
  if (!L.length || soloLectura()) return [];
  return txAcceso({ negocio }, async (c) => {
    const O: Op[] = [], out: Primera[] = [];
    for (const n of L) { const o = await citaDelNegocio(c, negocio, n, false); if (o && (sinEmpezar(o) || porContestar(o))) O.push(o); else out.push({ numero: n, no: YA.msg }); }
    const E = await leerEquipo(c, negocio, O.map(svcDe), O.map((o) => o.ymd));
    for (const o of O.sort((a, b) => `${a.ymd} ${a.hm}`.localeCompare(`${b.ymd} ${b.hm}`))) {
      const A = E ? await agenda(c, o, E) : { no: CERRADO };
      if (A.no || !E) { out.push({ numero: o.number, no: A.no ?? CERRADO }); continue; }
      const i0 = diaDe(E.x, o.ymd), m0 = hm2m(o.hm);
      let v: { k: number; h: Hueco } | null = null;
      for (let k = Math.max(0, i0); k < DIAS && !v; k++) { const h = A.libres(k).find((z) => z.free && (k > i0 || z.m > m0)); if (h) v = { k, h }; }
      if (!v) { out.push({ numero: o.number, no: bi(`No hay una hora libre en los próximos ${DIAS} días.`, `There is no open time in the next ${DIAS} days.`) }); continue; }
      const ymd = fecha(E.x.hoy, v.k), a = v.h.who ?? o.mid, p = E.g.find((z) => z.id === a);
      if (a) E.occ.push({ m: a, ymd, s: v.h.m, e: v.h.m + o.dur + o.buf });
      out.push({ numero: o.number, ymd, m: v.h.m, con: p && a !== o.mid ? { id: p.id, nombre: p.corto } : null });
    }
    return out;
  });
}

/* Retirarla: solo la suya, solo mientras nadie la contestó, y solo en una cita confirmada (la solicitud nueva no tiene otra hora a la que volver: ahí está «No puedo», citas-flujo › citaPaso). */
export async function retirarHora(negocio: string, numero: string, actorId: string, alGuardar?: AlGuardar<{ ok: true; ymd: string; hora: string }>): Promise<ResN> {
  if (!NUM.test(numero)) return NO_ES;
  await vencerCitas({ negocio, numero });
  let avisada = false; // el cliente ya tiene el aviso de esa propuesta
  const r = await txAuditada(alGuardar, async (c): Promise<{ ok: true; ymd: string; hora: string } | No> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await citaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    if (!proponible(o)) return YA;
    const p = (await c.query<{ ymd: string; m: number; avisada: boolean }>(
      `update change_proposals p set status = 'declined', answered_at = now() where p.operation_id = $1::bigint and p.kind = 'time' and p.side = 'business' and p.status = 'open'
       returning p.proposed->>'ymd' as ymd, (p.proposed->>'m')::int as m,
                 exists (select 1 from notifications n where n.ref_kind = 'appointment' and n.ref_id = $2 and n.user_id = $3::uuid and n.tpl in ('cita_prop', 'cita_prop_con', 'sal_cita_prop') and n.created_at >= p.created_at) as avisada`, [o.id, numero, o.uid])).rows[0];
    if (!p) return no("Esa propuesta ya no está abierta. Actualiza la pantalla.", "That proposal is no longer open. Refresh the screen.");
    const d = diaCorto(p.ymd), hora = horaL(p.m);
    await ev(c, o.id, "change_withdrawn", "member", actorId, { es: `Retiró la hora propuesta (${d.es}, ${hora}); la cita sigue a su hora`, en: `Withdrew the proposed time (${d.en}, ${hora}); the booking keeps its time` });
    avisada = p.avisada;
    return { ok: true, ymd: p.ymd, hora };
  });
  if (!r.ok) return r;
  if (avisada) await AVISOS.cliente(numero, "cita_prop_ret");
  return { ok: true };
}

/* ── Cancelarla ── */
/* `pagar`: quien cancela tiene el permiso de Cobros (pay). Sin él, una cita con dinero de por medio no se cancela. */
export async function cancelarCitaNegocio(negocio: string, numero: string, motivo: string, actorId: string | null, pagar: boolean, alGuardar?: AlGuardar): Promise<{ ok: true; devolucion: DevCuenta; repuesta: string | null } | No> {
  const mot = String(motivo ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 200);
  if (!NUM.test(numero)) return NO_ES;
  if (mot.length < 4) return no("Escribe el motivo: el cliente lo ve.", "Write the reason: the client sees it.");
  const limpio = notaLinea(mot, 200);
  if (!limpio.ok) return limpio;
  await vencerCitas({ negocio, numero });
  let suelta = 0, cita = null as Op | null, deuda = null as string | null, rep = null as import("./planes").Reposicion | null;
  const r = await txAuditada(alGuardar, async (c): Promise<ResN> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    await ponerAcceso(c, { negocio });
    const o = await citaDelNegocio(c, negocio, numero, true);
    if (!o) return NO_ES;
    // E-4 · Lo cancela el sistema porque quien la llevaba se fue: también si ya había empezado (nadie la va a terminar).
    // Y el dueño, con un trabajo empezado o aprobado que quedó sin nadie: se cancela, vuelve todo lo cobrado y se suelta lo retenido por lo aprobado.
    const deQuienSeFue = sinTerminar(o) && (await porAsignar(c, o)) && (actorId === null || (await esDuenoHoy(c, negocio, actorId)));
    if (!negocioCancela(o) && !deQuienSeFue) return o.status === "confirmed" && ["auto", "hogar"].includes(String(o.det?.rubro)) && o.aprobado ? APROBADA : YA;
    if (conDinero(o) && pagar !== true) return SIN_COBROS;
    const puesto = await (await import("./cita-cierre")).mostradorPuesto(c, o.id); if (puesto) return puesto;
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'business', cancelled_at = now(), cancel_reason = 'negocio', details = details || $2::jsonb, updated_at = now() where id = $1::bigint`, [o.id, JSON.stringify({ perdio: false, motivoNeg: mot })]);
    // Lo aprobado y retenido de un trabajo que no se terminó: va también, con la misma llave que la devolución de abajo (la primera que se escribe vale: nunca dos veces).
    if (deQuienSeFue && (actorId === null || !negocioCancela(o))) await (await import("./devolucion-sola")).seDebe(c, { opId: o.id, idem: llaveCita("negocio", numero), motivo: { es: "Quien la atendía se fue", en: "Whoever had it left" }, por: "business", actorId, kinds: ["full", "deposit"] });
    if (deQuienSeFue) suelta = await retenidoTrabajo(c, o.id);
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    deuda = await deberDevolucion(c, { opId: o.id, razon: "negocio", actorId }); // lo que se debe, en la misma transacción
    // La visita de su plan se repone una semana después.
    rep = typeof o.det?.plan === "string" ? await (await import("./planes")).reponerVisita(c, o.id, "negocio") : null;
    await (await import("./citas-no-atendida")).cerrarNoAtendida(c, o.id, "El negocio canceló la cita: se devuelve lo pagado.");
    await (await import("./urgencia-otra")).cayoEm(c, o.id, "cancelled"); // una urgencia sale en el momento a los demás
    await (await import("./solicitudes")).reabrirPresupuesto(c, o.id, negocio); // HGR-20 · y un presupuesto se puede dar a otro
    await ev(c, o.id, "cancelled", actorId ? "member" : "system", actorId, o.det?.rubro === "salud" ? bi("Canceló el consultorio", "Cancelled by the clinic") : o.det?.rubro === "pro" ? bi("Canceló la oficina", "Cancelled by the office") : { es: `Canceló el negocio: ${mot}`, en: `Cancelled by the business: ${mot}` });
    cita = o;
    return { ok: true };
  });
  if (!r.ok) return r;
  // Lo que de verdad pasó con el dinero, en el aviso y en lo que ve el panel; nunca «te devolvimos» sin mirar.
  const o = cita!, D = await saldar(deuda!), t = dineroCliente(D);
  // Nada aprobado, nada que cobrar: si el estimado dejó algo retenido se suelta ya; si no, en el barrido (estimados › repararEstimados).
  if (suelta || o.detail === "in" || o.detail === "est") await repararEstimados(negocio).catch((e) => console.error(`[estimado] ${numero}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  const reten = suelta ? { es: ` Pedimos soltar la retención de ${usdTxt(suelta)} de tu tarjeta.`, en: ` We asked to release the ${usdTxt(suelta)} hold on your card.` } : { es: "", en: "" };
  const dinero = D.length || suelta ? { es: `${D.length ? ` ${t.es}` : ""}${reten.es}`, en: `${D.length ? ` ${t.en}` : ""}${reten.en}` } : "" as const;
  if (rep) await (await import("./planes")).avisarReposicion(numero, rep, "negocio", dinero);
  else if (!(await (await import("./urgencia-otra")).avisarCaida(numero, dinero))) await AVISOS.cliente(numero, "cita_biz_cx", { dinero });
  await dicho(deuda!);
  if (o.mins_to > 0) await horaLibre(numero);
  const cuenta = D.reduce(contar, sinDevoluciones());
  // Lo del trabajo aprobado, como quedó de verdad: soltado, todavía retenido o, si la pasarela ya lo había cobrado, cobrado (lo tiene el equipo de dinero).
  if (suelta) for (const p of await txAcceso({ negocio }, async (c) => (await c.query<{ st: string }>(`select status as st from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status in ('held', 'released', 'captured')`, [o.id])).rows))
    if (p.st === "held") cuenta.retenidas++; else if (p.st === "captured") cuenta.cobradas = (cuenta.cobradas ?? 0) + 1; else cuenta.liberadas++;
  return { ok: true, devolucion: cuenta, repuesta: rep?.dia ?? null };
}
/* Lo retenido por el trabajo aprobado (estimado y «algo más»), que se suelta al cancelar. */
const retenidoTrabajo = async (c: Q, op: string): Promise<number> => (await c.query<{ n: number }>(`select coalesce(sum(coalesce(held_cents, amount_cents)), 0)::int as n from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held'`, [op])).rows[0]!.n;
/* Confirmada y sin cerrar: lo ya terminado o «no llegó» no se cancela por aquí. */
const sinTerminar = (o: Pick<Op, "status" | "detail">) => o.status === "confirmed" && !["done", "noshow"].includes(o.detail ?? "");
const SOLO_DUENO = bi("El trabajo ya empezó y quien lo llevaba no está en tu equipo. Asígnalo a alguien; cancelarlo, solo el dueño.", "The work already started and whoever had it is no longer on your team. Assign it to someone; only the owner can cancel it.");
const APROBADA = no("El cliente ya aprobó trabajo en esta visita: termínala o acuérdalo con él en la Ayuda.", "The client already approved work on this visit: finish it or settle it with them in Help.");
const SIN_COBROS = no("Esta cita tiene un depósito que hay que devolver. Pídele a quien tiene el permiso de Cobros que la cancele.", "This booking has a deposit to refund. Ask someone with the Payments permission to cancel it.");

/* ── Lo que el panel ofrece en una cita ── */
export type SalidasNegocio = {
  pasar: { puede: boolean; no: Bi | null; personas: { id: string; nombre: string; corto: string; foto: string | null }[] };
  hora: { puede: boolean; no: Bi | null };
  propuesta: { de: "negocio" | "cliente"; ymd: string; m: number; hasta: Limite | null } | null; // la única abierta: hasta cuándo se contesta
  cancelar: { puede: boolean; no: Bi | null; vuelve: number; retenido: number; banco: boolean }; // centavos: lo cobrado que se devuelve y lo retenido que se suelta; banco: hay una disputa abierta y no sale nada hasta que cierre
  camino: { puede: boolean; min: number } | null; // «Voy en camino»: solo a domicilio y sin empezar; desde cuántos minutos antes
  llegue: { puede: boolean; min: number } | null; // «Llegué»: solo a domicilio y sin llegar; la misma cuenta que lo acepta en citas-flujo. null: ya no se puede marcar
  nadie: { puede: boolean; no: Bi | null; ausente: { llamo: boolean } | null } | null; // ausente: el cliente avisó que no estaría, y hay que decir por qué no se pudo entrar (no-pude-entrar) · «No había nadie»: solo a domicilio y ya en la casa; por qué todavía no
};
/* E-6 · Lo mismo de `nadie`, solo eso, para «Mis citas» (quien la atiende no lee nada más de aquí). null: no se ofrece. */
export async function nadieAusente(negocio: string, numero: string): Promise<{ puede: boolean; no: Bi | null; llamo: boolean } | null> {
  if (!NUM.test(numero) || soloLectura()) return null;
  return txAcceso({ negocio }, async (c) => {
    const o = await citaDelNegocio(c, negocio, numero, false);
    if (!o || !negocioCancela(o) || !aDom(o.det) || sinEmpezar(o) || !avisoAusente(o.det)) return null;
    const falta = llegadaPuede(o, "nadie");
    return { puede: !falta, no: falta, llamo: await llamoAlCliente(c, o.id) };
  });
}
/* null: la cita no está confirmada, el cliente ya aprobó el trabajo, o la mira el equipo de To'Latino (solo lectura: no ofrece nada). No escribe. */
export async function salidasNegocio(negocio: string, numero: string, pagar: boolean, yo: string | null = null): Promise<SalidasNegocio | null> {
  if (!NUM.test(numero) || soloLectura()) return null;
  return txAcceso({ negocio }, async (c) => {
    const o = await citaDelNegocio(c, negocio, numero, false);
    if (!o) return null;
    if (!negocioCancela(o)) {
      // E-4 · Empezada o aprobada y sin nadie: el dueño la cancela con todo devuelto; para terminarla y cobrarla, alguien la toma (citas-relevo).
      if (!sinTerminar(o) || !(await porAsignar(c, o))) return null;
      const m = (await c.query<{ vuelve: number; retenido: number; banco: boolean }>(
        `select coalesce(sum(amount_cents - coalesce(refunded_cents, 0)) filter (where status in ('captured', 'partially_refunded')), 0)::int as vuelve, coalesce(sum(amount_cents) filter (where status = 'held'), 0)::int as retenido,
                coalesce(bool_or(cobro_en_disputa(id)), false) as banco from payments where operation_id = $1::bigint and kind in ('full', 'deposit')`, [o.id])).rows[0]!, soy = await esDuenoHoy(c, negocio, yo);
      m.retenido += await retenidoTrabajo(c, o.id);
      if (!pagar) Object.assign(m, { vuelve: 0, retenido: 0, banco: false }); // S-148 · sin Cobros, tampoco cuánto vuelve
      return { pasar: { puede: false, no: ASIGNA.msg, personas: [] }, hora: { puede: false, no: ASIGNA.msg }, propuesta: null, cancelar: { puede: soy, no: soy ? null : SOLO_DUENO, ...m }, camino: null, llegue: null, nadie: null };
    }
    const quieta = sinEmpezar(o), dom = aDom(o.det), llega = dom && (quieta || o.detail === "road") && o.fin < o.lleg_tope, enCamino = o.detail === "road" ? bi("Ya marcaste que vas en camino.", "You already marked that you are on the way.") : dom ? bi("Ya marcaste «Llegué».", "You already marked “I arrived”.") : bi("Ya recibiste el carro.", "You already received the car.");
    const q = quieta ? await aQuien(c, o) : { no: enCamino, L: [] }, h = proponible(o) ? (await agenda(c, o)).no : enCamino, nadie = dom && !quieta ? llegadaPuede(o, "nadie") : null, dinero = conDinero(o);
    const p = (await c.query<{ side: string; ymd: string; m: number; hasta: Limite | null }>(
      `select side, proposed->>'ymd' as ymd, (proposed->>'m')::int as m, ${LIMITE_SQL("respond_by", "$2")} as hasta from change_proposals where operation_id = $1::bigint and kind = 'time' and status = 'open' order by change_proposals.id desc limit 1`, [o.id, o.tz])).rows[0];
    const banco = !!o.pid && !!(await c.query<{ d: boolean }>(`select cobro_en_disputa($1::bigint) as d`, [o.pid])).rows[0]?.d;
    return {
      pasar: { puede: !q.no, no: q.no, personas: q.L.map(({ id, nombre, corto, foto }) => ({ id, nombre, corto, foto })) }, hora: { puede: !h, no: h },
      propuesta: p ? { de: p.side === "business" ? "negocio" : "cliente", ymd: p.ymd, m: p.m, hasta: p.hasta } : null,
      cancelar: { puede: !dinero || pagar, no: dinero && !pagar ? SIN_COBROS.msg : null, vuelve: !pagar ? 0 : dinero && o.pay !== "held" ? (o.amount ?? o.dep) - (o.refunded ?? 0) : 0, retenido: pagar && o.pay === "held" ? o.amount ?? o.dep : 0, banco: pagar && banco },
      camino: llega && quieta ? { puede: !llegadaPuede(o, "camino"), min: o.cam_min } : null,
      llegue: llega ? { puede: !llegadaPuede(o, "llegue"), min: LLEGUE_ANTES_MIN } : null,
      nadie: dom ? { puede: !quieta && !nadie, no: nadie, ausente: avisoAusente(o.det) ? { llamo: await llamoAlCliente(c, o.id) } : null } : null,
    };
  });
}
