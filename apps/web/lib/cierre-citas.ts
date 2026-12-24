import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "./acceso-db";
import { avisar, avisarMesa, avisarNegocio } from "./avisos";
import { horaL } from "./citas";
import { citaCambio, citaPaso } from "./citas-flujo";
import { cancelarCitaNegocio, retirarHora } from "./citas-negocio";
import { cuantas, diaFuera, type FueraVista, type ListaFuera, type Salida } from "./cierre-txt";
import { db, tx } from "./db";
import { candados, fueraDeHorario, huellaDe, type Fuera } from "./fuera-de-horario";
import { LIMITE_SQL } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";
import { MOTIVOS_CX_MESA, retirarMesa, rsvCambio, rsvPaso } from "./reservas";
import { cancelarVisita, responderVisita, retirarVisita } from "./visitas-inm";

/* 24 dic (CIT-3; docs/diseno/plan/cierre-con-citas.md) · Qué hace el negocio con lo que le quedó dentro de un cierre. Aquí no se cancela, se devuelve ni se confirma nada: cada salida es la
   función de su motor (cita, mesa o visita), con sus candados, su dinero y su aviso. Una por una: la que falla se queda en la lista con su motivo. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
export type Auditar = (c: PoolClient, accion: string, despues: Record<string, unknown>) => Promise<void>;
const YA = no("Esta reserva ya cambió. Actualiza la pantalla.", "This booking already changed. Refresh the screen.");

/* Qué cierra cada una, en palabras de su motor. */
export function salidaDe(x: Fuera): Salida {
  if (x.cual === "suya") return "rechazar";
  if (x.st !== "ok") return "nopuedo";
  return x.cual === "tuya" ? "retirar" : "cancelar";
}
export const vista = (L: Fuera[]): FueraVista[] => L.map((x) => ({
  numero: x.numero, motor: x.motor, st: x.st, cual: x.cual, ymd: x.ymd, dia: diaFuera(x.ymd), hora: horaL(x.m), quien: x.quien, que: x.que, personas: x.personas, dep: x.dep, espera: x.espera, clave: x.clave, salida: salidaDe(x),
  // Con una propuesta en pie primero se espera o se retira; el paciente que elige por su seguro no recibe otra hora.
  proponer: x.cual === "hora" && !x.espera && x.st !== "seg", atender: x.cual !== "suya" && x.st !== "seg" && !x.espera,
}));
export const listaDe = (L: Fuera[]): ListaFuera => ({ n: cuentaDe(L), lista: vista(L), huella: huellaDe(L) });
export const cuentaDe = (L: Fuera[]) => ({
  citas: L.filter((x) => x.motor === "cita" && x.st === "ok").length, mesas: L.filter((x) => x.motor === "mesa" && x.st === "ok").length, visitas: L.filter((x) => x.motor === "visita" && x.st === "ok").length,
  solicitudes: L.filter((x) => x.st !== "ok").length,
});

/* La tarea de Hoy: lo que sigue sin salida. Las que dijo que atiende igual ya la tienen. */
export async function porResolver(negocio: string): Promise<Fuera[]> {
  return (await txAcceso({ negocio }, (c) => fueraDeHorario(c, negocio))).filter((x) => !x.igual);
}

/* Lo que lee la persona cuando una confirmada queda en un cierre y el negocio la atiende igual: una vez por hora y cierre. En lo delicado, sin el nombre del negocio. */
const SIGUE = { cita: [{ es: "cita", en: "booking" }, "/cita/", "appointment"], mesa: [{ es: "mesa", en: "table" }, "/reserva/", "table"], visita: [{ es: "visita", en: "visit" }, "/vis/", "visit"] } as const;
async function avisarSigue(x: Fuera): Promise<void> {
  const o = (await db().query<{ uid: string; negocio: string; delicado: boolean }>(
    `select o.user_id as uid, b.name as negocio, coalesce(o.details->>'rubro', '') in ('salud', 'pro') as delicado from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint and o.status = 'confirmed'`, [x.id])).rows[0];
  const [que, href, ref] = SIGUE[x.motor];
  if (o) await avisar(o.uid, o.delicado ? "sal_reserva_sigue" : "reserva_sigue", { negocio: o.negocio, que, dia: diaFuera(x.ymd), hora: horaL(x.m) }, { href: `${href}${x.numero}`, ref: [ref, x.numero], unaVez: `reserva_sigue:${x.clave}` });
}

/* «La atiendo igual»: se anota la excepción, atada a esa hora y a ese cierre. Una solicitud, además, se confirma (con su aviso de siempre); a la confirmada se le avisa que sigue en pie. */
export async function atenderIgual(negocio: string, numero: string, clave: string, actorId: string, aud: Auditar): Promise<{ ok: true } | No> {
  const r = await tx(async (c): Promise<{ ok: true; x: Fuera | null } | No> => {
    await candados(c, negocio);
    const x = (await fueraDeHorario(c, negocio)).find((z) => z.numero === numero && z.clave === clave);
    if (!x) return YA;
    if (x.igual) return { ok: true, x: null }; // ya lo dijo: ni otro aviso ni otra auditoría
    if (x.espera) return no("Ya le propusiste otra hora. Retírala primero.", "You already proposed another time. Withdraw it first.");
    if (x.cual === "suya" || x.st === "seg") return no("Esa no se puede atender igual desde aquí.", "That one cannot be kept from here.");
    await c.query(`update operations set details = details || jsonb_build_object('igual', $2::jsonb), updated_at = now() where id = $1::bigint and business_id = $3 and status in ('pending', 'change_proposed', 'confirmed')`,
      [x.id, JSON.stringify({ ymd: x.ymd, m: x.m, causa: x.causa }), negocio]);
    await aud(c, "cierre.atender_igual", { reserva: numero, hora: `${x.ymd} ${horaL(x.m)}` });
    return { ok: true, x };
  });
  if (!r.ok) return r;
  const x = r.x;
  if (!x || x.cual !== "hora") return { ok: true };
  if (x.st === "ok") { await avisarSigue(x); return { ok: true }; }
  const z = await confirmar(negocio, x, actorId, aud);
  // Si no se pudo confirmar, la excepción se quita: la solicitud vuelve a pedir una salida en Hoy.
  if (!z.ok) await db().query(`update operations set details = details - 'igual' where id = $1::bigint and business_id = $2 and status = 'pending'`, [x.id, negocio]);
  return z;
}
async function confirmar(negocio: string, x: Fuera, actorId: string, aud: Auditar): Promise<{ ok: true } | No> {
  const numero = x.numero;
  if (x.motor === "cita") { const z = await citaPaso(negocio, numero, "confirmar", actorId, (c) => aud(c, "cita.confirmar", { cita: numero, estado: "Confirmada" })); return z.ok ? { ok: true } : z; }
  if (x.motor === "visita") { const z = await responderVisita(negocio, numero, "confirmar", actorId); return z.ok ? { ok: true } : z; }
  const z = await rsvPaso(negocio, numero, "confirmar", actorId, (c) => aud(c, "reserva.confirmar", { reservacion: numero, paso: "Confirmada" }));
  if (!z.ok) return z;
  await avisarMesa(numero, "rsv_ok");
  await (await import("./correo/recibos")).reciboMesa(numero);
  return { ok: true };
}

/* «Cancelar y avisar» (o su equivalente), una o todas. `claves`: las que la persona vio; la que ya no está igual no se toca. */
export type Resultado = { numero: string; ok: boolean; msg?: Bi };
export async function cancelarDentro(negocio: string, claves: string[], motivo: string, actorId: string, pagar: boolean, aud: Auditar): Promise<Resultado[]> {
  const quiere = new Set(claves), L = (await porResolver(negocio)).filter((x) => quiere.has(x.clave)), out: Resultado[] = [];
  for (const x of L) {
    try {
      const r = await una(negocio, x, motivo, actorId, pagar, aud);
      out.push(r.ok ? { numero: x.numero, ok: true } : { numero: x.numero, ok: false, msg: r.msg });
    } catch (e) {
      console.error("cierre.cancelar", x.motor, e);
      out.push({ numero: x.numero, ok: false, msg: { es: "No se pudo. Inténtalo otra vez.", en: "It did not work. Try again." } });
    }
  }
  return out;
}
async function una(negocio: string, x: Fuera, motivo: string, yo: string, pagar: boolean, aud: Auditar): Promise<{ ok: true } | No> {
  const n = x.numero, s = salidaDe(x);
  if (x.motor === "cita") {
    if (s === "rechazar") return citaCambio(negocio, n, "rechazar", yo, (c) => aud(c, "cita.cambio.rechazar", { cita: n, cambio: "No se pudo" }));
    if (s === "retirar") return retirarHora(negocio, n, yo, (c) => aud(c, "cita.retirar", { cita: n }));
    if (s === "nopuedo") return citaPaso(negocio, n, "nopuedo", yo, (c) => aud(c, "cita.nopuedo", { cita: n, estado: "No se pudo" }));
    const r = await cancelarCitaNegocio(negocio, n, motivo, yo, pagar, (c) => aud(c, "cita.cancelar", { cita: n, por: "Cierre" }));
    return r.ok ? { ok: true } : r;
  }
  if (x.motor === "mesa") {
    if (s === "rechazar") { const r = await rsvCambio(negocio, n, "rechazar", yo, (c) => aud(c, "reserva.cambio.rechazar", { reservacion: n, cambio: "No se pudo" })); if (r.ok) await avisarMesa(n, "rsv_chg_no"); return r.ok ? { ok: true } : r; }
    if (s === "retirar") return retirarMesa(negocio, n, yo, (c) => aud(c, "reserva.retirar", { reservacion: n }));
    if (s === "nopuedo") { const r = await rsvPaso(negocio, n, "nohay", yo, (c) => aud(c, "reserva.nohay", { reservacion: n, paso: "Sin mesa" })); if (r.ok) await avisarMesa(n, "rsv_no"); return r.ok ? { ok: true } : r; }
    // Una mesa se cancela con un motivo de su lista: aquí siempre es que ese día o a esa hora no abren.
    const r = await rsvPaso(negocio, n, "cancelar", yo, (c) => aud(c, "reserva.cancelar", { reservacion: n, motivo: "cierre" }), "cierre");
    if (r.ok) { await (await import("./mesa-garantia")).seguirNumero(n); await avisarMesa(n, "rsv_biz_cx", undefined, MOTIVOS_CX_MESA.cierre); }
    return r.ok ? { ok: true } : r;
  }
  const r = s === "retirar" ? await retirarVisita(negocio, n, yo) : s === "cancelar" ? await cancelarVisita({ negocio, actorId: yo }, n, motivo) : await responderVisita(negocio, n, "nopuede", yo);
  return r.ok ? { ok: true } : r;
}

/* Regla 13 · El plazo de una solicitud de cita que se alargó porque el negocio cambió su horario (0614 anota el último que se le dijo). Un aviso por fecha nueva, si cambió 30 minutos o más; la que
   quedó fuera del horario espera a que el negocio decida, y no recibe este aviso. */
const PLAZO_MIN = 30;
export async function avisarPlazos(): Promise<number> {
  const R = (await db().query<{ id: string; biz: string; uid: string; numero: string; salud: boolean; negocio: string; ymd: string; hora: string; k: string; hasta: Limite }>(
    `select o.id::text, o.business_id as biz, o.user_id as uid, o.number as numero, coalesce(o.details->>'rubro', '') in ('salud', 'pro') as salud, b.name as negocio, (o.scheduled_at at time zone ci.timezone)::date::text as ymd,
            trim(to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM')) as hora, extract(epoch from o.respond_by)::bigint::text as k, ${LIMITE_SQL("o.respond_by", "ci.timezone")} as hasta
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = o.city_id
      where o.kind = 'appointment' and o.status = 'pending' and o.details ? 'plazoAntes' and coalesce(o.status_detail, '') <> 'seg' and o.respond_by > now()
        and extract(epoch from o.respond_by) - (o.details->>'plazoAntes')::bigint >= $1::int * 60
      order by o.respond_by limit 500`, [PLAZO_MIN])).rows;
  const F = new Map<string, Set<string>>();
  let n = 0;
  for (const x of R) {
    if (!F.has(x.biz)) F.set(x.biz, new Set((await txAcceso({ negocio: x.biz }, (c) => fueraDeHorario(c, x.biz))).map((z) => z.id)));
    if (F.get(x.biz)!.has(x.id)) continue;
    await avisar(x.uid, x.salud ? "sal_cita_plazo" : "cita_plazo", { negocio: x.negocio, dia: diaFuera(x.ymd), hora: x.hora, hasta: { es: `${/^1:/.test(x.hasta.h) ? "la" : "las"} ${limiteAviso(x.hasta).es}`, en: limiteAviso(x.hasta).en } }, { href: `/cita/${x.numero}`, ref: ["appointment", x.numero], unaVez: `cita_plazo:${x.id}:${x.k}` });
    await db().query(`update operations set details = details - 'plazoAntes' where id = $1::bigint and kind = 'appointment' and extract(epoch from respond_by)::bigint = $2::bigint`, [x.id, x.k]);
    n++;
  }
  return n;
}

/* Lo cerró To'Latino (Super Admin): el negocio recibe un aviso con cuántas tiene dentro. */
export async function avisarCierreDentro(negocio: string, unaVez: string): Promise<number> {
  const L = await porResolver(negocio);
  if (L.length) await avisarNegocio(negocio, "biz_cierre_dentro", { cuantas: cuantas(cuentaDe(L)) }, { href: `/panel/${negocio}/hoy`, unaVez });
  return L.length;
}
