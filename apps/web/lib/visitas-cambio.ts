import "server-only";
import { db } from "./db";
import { contexto, fecha, gente, hm2m, horaL, huecos, ocupadas, type Ctx, type Hueco, type Persona, type Q } from "./citas";
import { vencerCitas } from "./citas-flujo";
import { filtroHoy } from "./citas-salud";
import { enteroONulo } from "./llave-sql";
import { frenoPorReclamo } from "./ayuda-etapa";
import { moverHora, propuestaAbierta, YA_HAY_PROPUESTA } from "./citas-salidas";
import { armarDias, DIAS_V, franjas, puedeVisita, type HorasVisita } from "./visitas";
import { EN, noCabeMover, PLAZO_CAMBIO } from "./plazo-negocio";
import { cambioTarde, noCambia, noCambiaTxt, type NoCambia } from "./cambio-cita";

/* 22 dic · Cambiar la hora de una cita de Auto, Hogar o Doctores (DO-3, S8) ya hecha, con las mismas reglas que Belleza (lib/citas.ts enviarCita con `cambiar`):
   · pendiente = la misma solicitud con la hora nueva (y su plazo para responder empieza otra vez);
   · confirmada = el negocio acepta o no (citas-flujo › citaCambio) y mientras tanto la hora de antes sigue guardada; si el negocio confirma al instante, cambia ya;
   · una sola petición abierta por cita; su propia hora no cuenta como ocupada; la misma persona del equipo.
   Solo se mueven el día y la hora. La duración, la persona, el lugar, el vehículo y el dinero salen de la CITA (lo que se reservó): no se vuelve a leer el servicio, así
   que cambia igual aunque hoy tenga un control o ya no se venda, y aquí no se calcula ni se guarda ningún total. Prueba: pruebas/e2e/visita-cambiar.cjs. */
type Bi = { es: string; en: string };
type Fila = { id: string; numero: string; biz: string; status: string; detail: string | null; mid: string | null; dur: number; buf: number; det: Record<string, unknown>; ymd: string; hm: string; start: string; mins: number; viva: boolean; dos: boolean; flota: boolean };
export type ResCambio = { ok: true; numero: string; st: "pend" | "ok"; cambio?: "pend" } | { ok: false; msg: Bi; hora?: true };
const no = (es: string, en: string, x: { hora?: true } = {}): ResCambio => ({ ok: false, msg: { es, en }, ...x });
const NUM = /^C-\d{1,10}$/, NEG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const YA = no("Esa cita ya no se puede cambiar desde aquí.", "That booking can no longer be changed here.");

/* La cita SUYA, de ese negocio y de Auto, Hogar o Doctores. `bloquear`: con la fila tomada (for update), dentro de la transacción que la cambia. */
async function suya(c: Q, userId: string, negocio: string, numero: string, bloquear: boolean): Promise<Fila | null> {
  // nosemgrep: tolatino-sql-con-texto-interpolado — lo único que se interpola es « for update of o», fijo aquí; los datos van en $1…$3
  return (await c.query<Fila>(
    `select o.id::text, o.number as numero, o.business_id as biz, o.status, o.status_detail as detail, o.member_id::text as mid, coalesce(o.duration_min, 120) as dur, o.buffer_min as buf, o.details as det,
            (o.scheduled_at at time zone ci.timezone)::date::text as ymd, to_char(o.scheduled_at at time zone ci.timezone, 'HH24:MI') as hm, o.scheduled_at::text as start, floor(extract(epoch from o.scheduled_at - now()) / 60)::int as mins,
            ((o.status = 'pending' and (o.respond_by is null or o.respond_by > now())) or (o.status = 'confirmed' and o.scheduled_at > now())) and coalesce(o.status_detail, '') = '' as viva,
            exists (select 1 from service_requests r where r.number = o.details #>> '{pre,num}' and r.user_id = o.user_id and r.mode = 'tr') as dos,
            exists (select 1 from service_requests r where r.number = o.details #>> '{pre,num}' and r.user_id = o.user_id and r.form ? 'flota') as flota
       from operations o join cities ci on ci.id = o.city_id
      where o.number = $1 and o.user_id = $2 and o.business_id = $3 and o.kind = 'appointment' and o.details->>'rubro' in ('auto', 'hogar', 'salud')${bloquear ? " for update of o" : ""}`, [numero, userId, negocio])).rows[0] ?? null;
}
const porque = (o: Fila): NoCambia | null => noCambia(o.det, { dos: o.dos, flota: o.flota });
const aDom = (o: Fila) => o.det.rubro === "hogar" || o.det.dom === true;

/* El negocio de esa cita puede mover horas y la persona que la tiene sigue recibiendo. El tope del mes de Free no cuenta: la cita ya se contó al reservarla. */
async function agenda(c: Q, o: Fila): Promise<{ ok: true; x: Ctx; per: Persona; libres: (k: number) => Hueco[] } | { ok: false; msg: Bi }> {
  const x = await contexto(c, o.biz, ["NEG-AUTO", "NEG-HOGAR", "NEG-SALUD"], { loAceptado: o.status === "confirmed" }); // Decisión DE · lo aceptado se termina
  const off = x ? await puedeVisita(c, x) : "apagado";
  if (!x || (off && off !== "tope")) return { ok: false, msg: { es: "Este negocio no cambia citas en línea por ahora. Llama o escríbele.", en: "This business is not changing bookings online right now. Call or message them." } };
  // Doctores · la misma regla que al pedirla (citas-salud › preparar): quien tiene la cita tiene que poder atender ese servicio; hasta qué día, lo corta huecos (S-58).
  const salud = o.det.rubro === "salud";
  const per = (await gente(c, x, salud ? enteroONulo(o.det.svcId) : null)).find((p) => p.id === o.mid && p.recibe && (p.lic == null || p.lic > 0));
  if (!per) return { ok: false, msg: { es: `Quien tiene tu cita ya no recibe citas en línea. Llama o escríbele a ${x.name} para cambiarla.`, en: `Whoever has your booking no longer takes online bookings. Call or message ${x.name} to change it.` } };
  const occ = await ocupadas(c, x, o.id), dom = aDom(o);
  return { ok: true, x, per, libres: (k) => { const h = huecos(x, [per], k, o.dur, o.buf, occ); return dom ? franjas(h) : salud ? h.filter(filtroHoy(x, k, o.det.tele === true)) : h; } };
}

export type HorasCambio = (Pick<HorasVisita, "dias" | "sl" | "sig"> & { auto: boolean }) | { no: Bi };
/* Los días y las horas para SU cita (solo lectura; si no es suya, null). */
export async function horasCambio(userId: string, negocio: string, numero: string, i: number): Promise<HorasCambio | null> {
  if (!NUM.test(numero) || !NEG.test(negocio)) return null;
  const c = db(), o = await suya(c, userId, negocio, numero, false);
  if (!o || !o.viva || porque(o)) return null;
  const A = await agenda(c, o);
  return A.ok ? { ...armarDias(A.x.hoy, A.libres, i), auto: A.x.pol.auto && !cambioTarde(o, A.x.pol.cxh) } : { no: A.msg };
}

export async function cambiarVisita(userId: string, negocio: string, numero: string, f: { i: number; m: number }): Promise<ResCambio> {
  if (!NUM.test(numero) || !NEG.test(negocio)) return YA;
  const i = Math.floor(Number(f?.i)), m = Math.floor(Number(f?.m));
  if (!(m >= 0 && m < 1440 && i >= 0 && i < DIAS_V)) return no("Elige día y hora.", "Choose day and time.");
  await vencerCitas({ userId, numero }); // lo que ya venció (la solicitud o un cambio sin respuesta) se cierra antes de mirar
  const c = await db().connect();
  try {
    await c.query("begin");
    // Un candado por negocio (el mismo que al reservar y al responder): la hora se mira y se toma sin que otra cita se cruce; y la fila, tomada.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
    const o = await suya(c, userId, negocio, numero, true);
    const K = o ? porque(o) : null;
    const mal = async (r: ResCambio) => { await c.query("rollback"); return r; };
    if (!o || !o.viva) return await mal(YA);
    if (K) return await mal({ ok: false, msg: noCambiaTxt(K, (await c.query<{ name: string }>(`select name from businesses where id = $1`, [negocio])).rows[0]!.name) });
    const A = await agenda(c, o);
    if (!A.ok) return await mal({ ok: false, msg: A.msg });
    const freno = await frenoPorReclamo(c, o.id, "cliente"); if (freno) return await mal({ ok: false, msg: freno }); // S-85
    const abierta = await propuestaAbierta(c, o.id); // una sola, de cualquiera de los dos lados
    if (abierta) return await mal({ ok: false, msg: YA_HAY_PROPUESTA[abierta] });
    const ymd = fecha(A.x.hoy, i), dom = aDom(o);
    if (ymd === o.ymd && m === hm2m(o.hm)) return await mal(no("Esa es la hora que ya tienes. Elige otra.", "That is the time you already have. Pick another."));
    if (!A.libres(i).some((h) => h.m === m && h.free)) return await mal(no(dom ? "Esa franja ya no está libre. Elige otra." : "Esa hora ya no está libre. Elige otra.", dom ? "That window is no longer open. Pick another." : "That time is no longer open. Pick another.", { hora: true }));
    const tarde = await noCabeMover(c, o.id);
    if (tarde) return await mal({ ok: false, msg: tarde });
    if (o.status === "pending" || (A.x.pol.auto && !cambioTarde(o, A.x.pol.cxh))) {
      if (!(await moverHora(c, { id: o.id, ymd, m, tz: A.x.tz, por: { evento: "changed", actor: "user", id: userId, nota: { es: `Cambió a ${horaL(m)}`, en: `Moved to ${horaL(m)}` } } }))) return await mal(YA);
      await c.query("commit");
      return { ok: true, numero, st: o.status === "pending" ? "pend" : "ok" };
    }
    // Confirmada: la petición vence con el plazo del negocio (con el local abierto), siempre antes de la hora de antes y de la nueva.
    await c.query(`insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
                   values ($1::bigint, 'time', $2::jsonb, $3, 'customer', ${PLAZO_CAMBIO("$8", "$4::timestamptz", EN("$5", "$6", "$7"))})`,
      [o.id, JSON.stringify({ ymd, m, member: o.mid }), userId, o.start, ymd, m, A.x.tz, negocio]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id) values ($1::bigint, 'change_requested', 'user', $2)`, [o.id, userId]);
    await c.query("commit");
    return { ok: true, numero, st: "ok", cambio: "pend" };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}
