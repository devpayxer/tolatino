import "server-only";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { cerrarLlave, llaveCambiada } from "./llave-servidor"; // Seguridad · S-65
import { textoParteFuera } from "./partes-vivas";
import { contexto, fecha, gente, huecos, ocupadas, type Ctx, type Hueco, type Persona, type Q } from "./citas";
import { db } from "./db";
import { atiendeEnDestino, SIN_PERMISO_AHI } from "./estado-cliente";
import { EN, PLAZO_CITA } from "./plazo-negocio";
import { accesoDe, armarDias, DIAS_V, FALTA_ENTRAR, faltaEntrar, franjas, puedeVisita, type AccesoIn, type HorasVisita, type VisitaIn } from "./visitas";
import { copiarLugar, lugarMio } from "./lugar-auto";
import { mismoVehiculo } from "./vehiculos";
import { CONTROL_OK } from "./visible-publico";
import { anotarEstados } from "./deposito-comun";

/* 24 dic · La visita «que vuelva sin cargo» que el negocio aceptó en una ayuda (Auto y Hogar). La garantía es por el
   MISMO trabajo; lo demás es otro trabajo: se reserva en otra cita y se paga.
   Lo aceptado se cumple: la visita sale de la FOTO de la cita original (su servicio, opciones, extras, duración, vehículo o casa y dirección), no de la lista de precios de hoy. Vale aunque el
   servicio ya no se venda o la original fuera una emergencia, y no vuelve a poner nada a la venta: con una garantía solo se reserva esa visita, una vez, a $0 y sin depósito.
   visitaDeGarantia es LA puerta: quien reserve una visita sin cargo (menos la de un plan, que la pone el servidor: garantia-plan) pasa por ella. Prueba: pruebas/e2e/visita-garantia.cjs. */
type Bi = { es: string; en: string };
type Det = Record<string, unknown> & {
  svc?: Bi; svcId?: string; opts?: { g: Bi; o: Bi }[]; adds?: { name: Bi }[]; sel?: Record<string, number>; veh?: { size?: string }; w?: string; dom?: boolean; plan?: unknown;
  casa?: { id: string | null; dir: string; tenure: string }; area?: string | null; piezas?: boolean; luces?: string[];
};
export type FotoVisita = {
  id: string; num: string; de: string; opId: string; negocio: string; nombre: string; rubro: "auto" | "hogar"; svc: Bi; svcId: string | null; opts: { g: Bi; o: Bi }[]; adds: Bi[]; det: Det;
  dom: boolean; dur: number; veh: string | null; lugar: string | null; casa: { id: string | null; dir: string; tenure: string } | null;
};
type No = { ok: false; por: "no" | "usada" | "plan"; msg: Bi; cita?: string };
const NO: No = { ok: false, por: "no", msg: { es: "Esa visita sin cargo ya no está disponible (ya la reservaste o la solicitud cambió).", en: "That free visit is no longer available (you already booked it or the request changed)." } };
const DECIDIDA: No = { ok: false, por: "no", msg: { es: "To'Latino ya revisó y cerró esta solicitud: vale lo que se decidió ahí.", en: "To'Latino already reviewed and closed this request: what was decided there stands." } };
const lista = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

/* La garantía de una ayuda: suya, «que vuelva sin cargo» aceptado por el negocio, de una cita de Auto o Hogar ya cerrada y sin usar (la que no se dio por el negocio se reserva otra vez: 0586,
   garantia_perdida). Devuelve la foto de la cita original, o por qué no. `bloquear`: con la solicitud tomada (for update), dentro de la transacción que la usa. */
export async function visitaDeGarantia(c: Q, userId: string, num: string, o: { negocio?: string; bloquear?: boolean } = {}): Promise<{ ok: true; g: FotoVisita } | No> {
  if (!/^H-\d{1,12}$/.test(num)) return NO;
  // nosemgrep: tolatino-sql-con-texto-interpolado — lo único que se interpola es « for update of h», fijo aquí; los datos van en $1…$3
  const r = (await c.query<{ id: string; de: string; op: string; negocio: string; nombre: string; det: Det; dur: number; usada: string | null; perdida: boolean; decidida: boolean }>(
    `select h.id::text, o.number as de, o.id::text as op, o.business_id as negocio, b.name as nombre, o.details as det, coalesce(o.duration_min, 60) as dur,
            (select w.number from operations w where w.id = h.warranty_op_id) as usada, coalesce(garantia_perdida(h.warranty_op_id), false) as perdida, coalesce(h.closed_by = 'admin', false) as decidida
       from help_requests h join operations o on o.id = h.operation_id join businesses b on b.id = o.business_id
      where h.number = $1 and h.user_id = $2 and o.user_id = $2 and h.business_id = o.business_id and ($3::text is null or h.business_id = $3) and h.wants = 'reponer' and h.decision = 'ok'
        and h.status in ('answered', 'resolved') and o.kind = 'appointment' and o.status = 'done' and o.details->>'rubro' in ('auto', 'hogar')${o.bloquear ? " for update of h" : ""}`, [num, userId, o.negocio ?? null])).rows[0];
  if (!r) return NO;
  if (r.usada && !r.perdida) return { ok: false, por: "usada", cita: r.usada, msg: { es: "Esa visita sin cargo ya la reservaste.", en: "You already booked that free visit." } };
  // Si el equipo ya decidió el caso, vale lo que decidió: la visita sin cargo que faltaba no queda además pendiente (con dinero devuelto serían las dos cosas).
  if (r.decidida) return DECIDIDA;
  const d = r.det, rubro = d.rubro as "auto" | "hogar";
  // La visita de un plan no se reserva por aquí (HGR-3): la pone el servidor con su fecha, desde la solicitud (garantia-plan).
  if (d.plan) return { ok: false, por: "plan", msg: { es: `Esa visita fue de tu plan con ${r.nombre}: la visita sin cargo la pone la app. Abre tu solicitud de ayuda para ver la fecha.`, en: `That visit was part of your plan with ${r.nombre}: the app sets the free visit. Open your help request to see the date.` } };
  const dom = rubro === "hogar" || d.dom === true || d.w === "dom";
  return { ok: true, g: { id: r.id, num, de: r.de, opId: r.op, negocio: r.negocio, nombre: r.nombre, rubro, svc: d.svc ?? { es: "", en: "" }, svcId: /^\d{1,18}$/.test(String(d.svcId ?? "")) ? String(d.svcId) : null,
    opts: lista<{ g: Bi; o: Bi }>(d.opts).map((x) => ({ g: x.g, o: x.o })), adds: lista<{ name: Bi }>(d.adds).map((x) => x.name), det: d, dom, dur: dom ? 120 : Math.max(15, Math.min(600, r.dur)),
    veh: (d.veh as { t?: string } | undefined)?.t ?? null, lugar: rubro === "auto" && dom ? (await lugarMio(c, userId, { opId: r.op }))?.texto ?? null : null, casa: rubro === "hogar" && d.casa ? d.casa : null } };
}

/* La agenda del negocio para esa visita. Lo aceptado se cumple aunque el negocio ya no tome citas nuevas en línea o llegara a su tope del mes; si cerró, lo suspendieron, está en pausa o no le queda nadie, se dice. */
async function agenda(c: Q, g: FotoVisita): Promise<{ ok: true; x: Ctx; G: Persona[]; libres: (k: number) => Hueco[] } | { ok: false; msg: Bi }> {
  const x = await contexto(c, g.negocio, ["NEG-AUTO", "NEG-HOGAR"]); // con la página publicada: una visita nueva no se reserva con quien cerró o está suspendido (operations_partes)
  if (!x) {
    const cerro = (await c.query(`select 1 from businesses where id = $1 and status in ('closed', 'merged')`, [g.negocio])).rowCount;
    return { ok: false, msg: cerro ? { es: `${g.nombre} cerró, así que esta visita ya no se puede reservar aquí.`, en: `${g.nombre} closed, so this visit can no longer be booked here.` }
      : { es: `${g.nombre} no está recibiendo citas en To'Latino, así que esta visita no se puede reservar por ahora.`, en: `${g.nombre} is not taking bookings on To'Latino, so this visit cannot be booked for now.` } };
  }
  if ((await puedeVisita(c, x)) === "pausa") return { ok: false, msg: { es: `${x.name} tiene las citas en pausa, así que esta visita no se puede reservar por ahora.`, en: `${x.name} has paused bookings, so this visit cannot be booked for now.` } };
  // Un trabajo que pide un permiso (0532, 0792) no se agenda con quien hoy no lo tiene: se dice y queda pedir revisión.
  if (g.svcId && (await c.query(`select 1 from items i where i.id = $1::bigint and i.business_id = $2 and not ${CONTROL_OK("i")}`, [g.svcId, g.negocio])).rowCount)
    return { ok: false, msg: { es: `${x.name} no tiene hoy verificado el permiso que pide ese trabajo, así que esta visita no se puede reservar por ahora.`, en: `${x.name} does not have the permit that job needs verified today, so this visit cannot be booked for now.` } };
  const G = (await gente(c, x)).filter((p) => p.recibe);
  if (!G.length) return { ok: false, msg: { es: `${x.name} no tiene a nadie que reciba citas en línea por ahora.`, en: `${x.name} has no one taking online bookings right now.` } };
  const occ = await ocupadas(c, x);
  return { ok: true, x, G, libres: (k) => { const h = huecos(x, G, k, g.dur, 0, occ); return g.dom ? franjas(h) : h; } };
}
const SIN_HORAS = (n: string): Bi => ({ es: `A ${n} no le quedan horas libres en los próximos ${DIAS_V} días.`, en: `${n} has no open times in the next ${DIAS_V} days.` });

export type HorasGarantia = Pick<HorasVisita, "dias" | "sl" | "sig"> | { no: Bi };
/* Los días y las horas para ESA visita (solo lectura; null = no es suya o ya no vale). Si no se puede reservar, por qué. */
export async function horasGarantia(userId: string, num: string, i: number): Promise<HorasGarantia | null> {
  const c = db(), v = await visitaDeGarantia(c, userId, num);
  if (!v.ok) return v.por === "plan" ? { no: v.msg } : null;
  const A = await agenda(c, v.g);
  if (!A.ok) return { no: A.msg };
  const H = armarDias(A.x.hoy, A.libres, i);
  return H.dias.every((d) => d.off) ? { no: SIN_HORAS(A.x.name) } : H;
}
/* Por qué una visita ya aceptada no se puede reservar hoy (null = sí se puede). Con esto la ayuda ofrece «Pedir revisión» en vez de un botón que no lleva a nada. */
export async function garantiaSinSalida(userId: string, num: string): Promise<Bi | null> {
  const H = await horasGarantia(userId, num, 0);
  return !H ? NO.msg : "no" in H ? H.no : null;
}

type Res = { ok: true; numero: string; st: "pend" | "ok" } | { ok: false; msg: Bi; hora?: true };
const no = (es: string, en: string, x: { hora?: true } = {}): Res => ({ ok: false, msg: { es, en }, ...x });
const APARTE = (es: string, en: string) => no(`${es} Lo demás se reserva en otra cita y se paga aparte.`, `${en} Anything else goes in another booking and is paid separately.`);
const igual = (a: Bi, b: Bi) => a.es === b.es && a.en === b.en;
/* Lo que se pide tiene que ser lo que cubre: el mismo servicio, las mismas opciones y ningún extra que la cita original no llevara (por su nombre: la lista de hoy puede tener otro orden). */
async function fueraDeGarantia(c: Q, g: FotoVisita, f: VisitaIn): Promise<Res | null> {
  if (f.svc && String(f.svc) !== (g.svcId ?? "")) return APARTE("La visita sin cargo es por el mismo servicio de tu cita.", "The free visit is for the same service as your booking.");
  if (f.n != null && Number(f.n) !== 1) return no("La visita sin cargo es por una sola unidad.", "The free visit covers a single unit.");
  if (f.pre) return APARTE("La visita sin cargo va sola, sin una cotización.", "The free visit goes on its own, without a quote.");
  const sel = Object.entries(f.opts && typeof f.opts === "object" ? f.opts : {}), suyas = g.det.sel ?? {};
  if (sel.some(([k, v]) => suyas[k] !== v)) return APARTE("La visita sin cargo lleva las mismas opciones de tu cita.", "The free visit keeps the same options as your booking.");
  const pide = lista<unknown>(f.adds).map(Number);
  if (pide.length) {
    const hoy = lista<{ n: Bi }>((await c.query<{ x: unknown }>(`select i.svc_attrs->'x' as x from items i where i.id = $1::bigint and i.business_id = $2 and ${CONTROL_OK("i")}`, [g.svcId, g.negocio])).rows[0]?.x);
    if (pide.some((k) => !hoy[k] || !g.adds.some((a) => igual(a, hoy[k]!.n)))) return APARTE("La visita sin cargo cubre solo lo que llevaba tu cita: ese extra no estaba.", "The free visit covers only what your booking had: that extra was not in it.");
  }
  return null;
}

export type GarantiaIn = Pick<VisitaIn, "i" | "m" | "nota" | "sms" | "clave"> & AccesoIn & { warr: string };
export async function enviarGarantia(userId: string, negocio: string, f: GarantiaIn & Partial<VisitaIn>, entorno: string): Promise<Res> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(f?.clave))) return no("Revisa tu cita y vuelve a intentarlo.", "Check your booking and try again.");
  const nota = String(f.nota ?? "").trim().slice(0, 400), i = Math.floor(Number(f.i)), m = Math.floor(Number(f.m));
  if (/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(nota)) return no("Por seguridad, sin teléfonos en la nota.", "For safety, no phone numbers in the note.");
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS_V)) return no("Elige día y hora.", "Choose day and time.");
  const c = await db().connect();
  const mal = async (r: Res) => { await c.query("rollback"); return r; };
  try {
    await c.query("begin");
    // El mismo envío espera al suyo y mira si ya nació; después, un candado por negocio (el mismo de toda cita) y la solicitud: dos toques a la vez son una sola visita.
    await c.query(`select pg_advisory_xact_lock(hashtextextended('intento:' || $1::text || ':' || lower($2::text), 0))`, [userId, f.clave]); // Seguridad · S-65
    const ya = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`, [userId, f.clave])).rows[0];
    if (ya) return await mal({ ok: true, numero: ya.number, st: ya.status === "confirmed" ? "ok" : "pend" });
    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS
    { const cb = await llaveCambiada(c, userId, f.clave, "cita", negocio); if (cb) return await mal(no(cb.es, cb.en)); } // Seguridad · S-65
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    const v = await visitaDeGarantia(c, userId, String(f.warr), { negocio, bloquear: true });
    if (!v.ok) return await mal({ ok: false, msg: v.msg });
    const g = v.g, fuera = await fueraDeGarantia(c, g, f as VisitaIn);
    if (fuera) return await mal(fuera);
    const A = await agenda(c, g);
    if (!A.ok) return await mal({ ok: false, msg: A.msg });
    const { x } = A, inq = g.casa?.tenure === "inq";
    if (inq && !f.landlord) return await mal(no("Confirma que tienes el permiso de tu landlord.", "Confirm you have your landlord's permission."));
    if (g.casa && faltaEntrar(f)) return await mal(no(FALTA_ENTRAR.es, FALTA_ENTRAR.en));
    // El permiso del oficio en el estado de esa dirección se mira igual que al reservar (CA-7a).
    const dir = g.casa?.id ? { casa: g.casa.id } : g.dom && g.lugar ? { texto: g.lugar } : null;
    if (dir && g.svcId && !(await atiendeEnDestino(c, g.svcId, dir))) return await mal(no(SIN_PERMISO_AHI.es, SIN_PERMISO_AHI.en));
    const h = A.libres(i).find((z) => z.m === m);
    if (!h?.free || !h.who) return await mal(no(g.dom ? "Esa franja ya no está libre. Elige otra." : "Esa hora ya no está libre. Elige otra.", g.dom ? "That window is no longer open. Pick another." : "That time is no longer open. Pick another.", { hora: true }));
    const auto = x.pol.auto, ymd = fecha(x.hoy, i), d = g.det, numero = `C-${(await c.query<{ n: string }>(`select nextval('operations_appt_seq')::text as n`)).rows[0]!.n}`;
    // La foto de la original, a $0. k 'fijo': es el mismo trabajo, empieza sin estimado y no es una emergencia ni una grúa nueva.
    const det = {
      warr: g.num, garantiaDe: g.de, svc: g.svc, ...(g.svcId ? { svcId: g.svcId } : {}), k: "fijo", opts: g.opts.map((o) => ({ ...o, p: 0 })), adds: g.adds.map((name) => ({ name, cents: 0 })), sel: d.sel ?? {}, rubro: g.rubro, sms: f.sms !== false,
      ...(d.veh ? { veh: d.veh } : {}), ...(g.rubro === "auto" ? { w: g.dom ? "dom" : d.w ?? "espera", luces: d.luces ?? [], piezas: !!d.piezas } : {}), ...(g.rubro === "auto" && g.dom ? { dom: true } : {}),
      ...(g.casa ? { casa: g.casa, win: m + 120, area: d.area ?? null, ...accesoDe(f), landlord: inq ? true : null, piezas: !!d.piezas } : {}),
    };
    const op = (await c.query<{ id: string }>(
      `${PLAZO_CITA("$2", EN("$6", "$7", "$8"))}
       insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, customer_note, details, subtotal_cents, total_cents, deposit_cents, pay_mode,
                               respond_by, answer_from, answer_h, confirmed_at, answered_at, client_key, is_test, customer_plate, customer_vin)
       select $1, 'appointment', $3, $2, $4, $5, $9, ($6::date + make_interval(mins => $7::int)) at time zone $8, $10, 0, nullif($11, ''), $12::jsonb, 0, 0, 0, 'none',
              case when $9 = 'pending' then (select vence from z) end, case when $9 = 'pending' then (select abre from z) end, case when $9 = 'pending' then (select horas from z) end,
              case when $9 = 'confirmed' then now() end, case when $9 = 'confirmed' then now() end, $13, $14, a.customer_plate, a.customer_vin
         from operations a where a.id = $15::bigint returning id::text`,
      [numero, g.negocio, x.city, userId, h.who, ymd, m, x.tz, auto ? "confirmed" : "pending", g.dur, nota, JSON.stringify(det), f.clave, entorno !== "produccion", g.opId])).rows[0]!.id;
    await anotarEstados(c, op); // el tope del estado al aprobar mira los de este momento
    await copiarLugar(c, userId, g.opId, op);
    // La línea nombra el trabajo, con el artículo de la línea original si lo tenía (nada vuelve a la venta).
    await c.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, (select l.item_id from operation_lines l where l.operation_id = $2::bigint and l.item_id is not null order by l.id limit 1), $3::jsonb, 1, 0, 0, 0, $4::jsonb)`,
      [op, g.opId, JSON.stringify(g.svc), JSON.stringify(g.opts.map((o) => ({ ...o, cents: 0 })))]);
    for (const n of g.adds) await c.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1, $2::jsonb, 1, 0, 0, 0, '[]'::jsonb)`, [op, JSON.stringify(n)]);
    // La garantía queda usada (una sola por solicitud: la base lo impone con warranty_op_id único).
    if (!(await c.query(`update help_requests set warranty_op_id = $2::bigint, updated_at = now() where id = $1::bigint and (warranty_op_id is null or garantia_perdida(warranty_op_id))`, [g.id, op])).rowCount) return await mal(no("Esa visita sin cargo ya la reservaste.", "You already booked that free visit."));
    // La cita guarda SU vehículo (operations.vehicle_id) solo si sigue siendo de esta persona, comprobado en la misma consulta.
    await mismoVehiculo(c, userId, g.opId, op);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1, 'sent', 'user', $2)`, [op, userId]);
    if (auto) await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1, 'accepted', 'system', $2::jsonb)`, [op, JSON.stringify({ es: "Confirmada al instante", en: "Confirmed instantly" })]);
    await cerrarLlave(c, userId, f.clave, "cita", negocio, { numero }); // Seguridad · S-65
    await c.query("commit");
    return { ok: true, numero, st: auto ? "ok" : "pend" };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    const fuera = textoParteFuera(e, "cliente"); if (fuera) return { ok: false, msg: fuera }; // Decisión DE
    throw e;
  } finally {
    c.release();
  }
}
