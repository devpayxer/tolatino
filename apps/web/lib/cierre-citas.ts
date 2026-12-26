import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "./acceso-db";
import { avisar, avisarMesa, avisarNegocio } from "./avisos";
import { horaL } from "./citas";
import { citaCambio, citaPaso } from "./citas-flujo";
import { cancelarCitaNegocio, leerEquipo, libresPara, pasarCita, primerasHoras, proponerHora, retirarHora, svcDe, type ParaPasar } from "./citas-negocio";
import { cuantas, diaFuera, type FueraVista, type ListaFuera, type Que, type Salida } from "./cierre-txt";
import { db, tx } from "./db";
import { candados, frenoPersona, fueraDeHorario, type Fuera } from "./fuera-de-horario";
import { Fallos } from "./barrido-uno";
import { LIMITE_SQL } from "./plazo-negocio";
import { limiteAviso, type Limite } from "./plazo-txt";
import { MOTIVOS_CX_MESA, primeraMesa, proponerMesa, retirarMesa, rsvCambio, rsvPaso, type MesaDada } from "./reservas";
import { cancelarVisita, horasVisNegocio, proponerVisita, responderVisita, retirarVisita } from "./visitas-inm";
import { slotDe } from "./visitas-inm-comun";

/* 24 dic (CIT-3; docs/diseno/plan/cierre-con-citas.md) · Qué hace el negocio con lo que le quedó dentro de un cierre. Aquí no se cancela, se devuelve ni se confirma nada: cada salida es la
   función de su motor (cita, mesa o visita), con sus candados, su dinero y su aviso. Una por una: la que falla se queda en la lista con su motivo.
   24 dic (Belleza, pieza A; belleza-cierre.md) · Las decisiones (atenderla igual, pasarla, proponer otra hora, cancelar) se guardan primero (booking_decisions, 0619) y se cumplen después. Si se corta a
   la mitad, el barrido la termina (barrerDecisiones); antes de cumplirla se mira que esa causa siga en pie, así que repetir no repite avisos ni devoluciones. A quien se quita del equipo se le da la
   baja cuando no le queda ninguna cita (terminarSalidas). Quien decide lo que se puede en cada una es salidasDe: lo que enseña la pantalla es lo que acepta el servidor. */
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
/* Qué se puede decidir en cada una, sin contar a quién se le pasa (eso lo dice el equipo). */
const SIN_ESO: Bi = { es: "Eso no se puede hacer con esta reserva. Actualiza la pantalla.", en: "That cannot be done with this booking. Refresh the screen." };
const bloqueoDe = (x: Fuera): Bi | null => x.reclamo ? { es: "Tiene una ayuda abierta: se decide cuando eso termine.", en: "It has an open help request: it is decided when that ends." }
  : x.tipo !== "hora" && x.st === "seg" ? { es: "El paciente está eligiendo por su seguro. Espera su respuesta.", en: "The patient is choosing because of their insurance. Wait for their answer." } : null;
export function salidasDe(x: Fuera, pagar: boolean): Que[] {
  if (x.espera || bloqueoDe(x)) return [];
  const out: Que[] = [], libre = !x.abierta && x.cual === "hora", persona = ["ida", "norecibe", "nohace", "quitado", "oculto"].includes(x.tipo);
  if (persona && libre && x.motor === "cita") out.push("pasar");
  if ((persona || x.tipo === "hora") && libre && x.st !== "seg" && !(x.st === "ok" && x.sinFicha)) out.push("mover");
  if (x.tipo === "hora" ? x.cual !== "suya" && x.st !== "seg" : ["norecibe", "oculto", "apagada", "modelo", "pausa", "cerrado", "categoria"].includes(x.tipo)) out.push("igual");
  if (!faltaCobros(x, pagar)) out.push("cancelar");
  return out;
}
/* Regla 9 · Cancelar una confirmada con depósito pide el permiso de Cobros; las otras salidas siguen. */
const faltaCobros = (x: Fuera, pagar: boolean) => !pagar && x.st === "ok" && x.dep > 0 && salidaDe(x) === "cancelar";
type Extra = { pagar?: boolean; aQuien?: Map<string, { id: string; nombre: string }[]> };
export const vista = (L: Fuera[], e: Extra = {}): FueraVista[] => L.map((x) => {
  const a = e.aQuien?.get(x.clave) ?? [], salidas = salidasDe(x, e.pagar !== false).filter((q) => q !== "pasar" || a.length > 0);
  return {
    numero: x.numero, motor: x.motor, st: x.st, cual: x.cual, ymd: x.ymd, dia: diaFuera(x.ymd), hora: horaL(x.m), quien: x.quien, que: x.que, personas: x.personas, dep: x.dep, espera: x.espera, clave: x.clave, salida: salidaDe(x),
    proponer: salidas.includes("mover"), atender: salidas.includes("igual"),
    tipo: x.tipo, salidas, aQuien: a, sinCobros: faltaCobros(x, e.pagar !== false), bloqueo: bloqueoDe(x), error: x.error,
  };
});
export const listaDe = (L: Fuera[], e: Extra = {}): ListaFuera => ({ n: cuentaDe(L), lista: vista(L, e) });
/* La lista para la pantalla, con los nombres de a quién se le puede pasar cada cita. El equipo se lee una vez para todas. */
export async function listaCompleta(negocio: string, L: Fuera[], pagar: boolean): Promise<ListaFuera> {
  const P = L.filter((x) => salidasDe(x, pagar).includes("pasar")), aQuien = new Map<string, { id: string; nombre: string }[]>();
  if (P.length) await txAcceso({ negocio }, async (c) => {
    const E = await leerEquipo(c, negocio, P.map((x) => svcDe(x)), P.map((x) => x.ymd));
    if (E) for (const x of P) aQuien.set(x.clave, libresPara(E, paraPasar(negocio, x)).L.map((p) => ({ id: p.id, nombre: p.corto })));
  });
  return listaDe(L, { pagar, aQuien });
}
const paraPasar = (biz: string, x: Fuera): ParaPasar => ({ id: x.id, biz, mid: x.mid, ymd: x.ymd, hm: `${String(Math.floor(x.m / 60)).padStart(2, "0")}:${String(x.m % 60).padStart(2, "0")}`, dur: x.dur, buf: x.buf, fin: -1, det: x.det, pay: x.dep > 0 ? "held" : null, amount: x.dep, dep: x.dep, refunded: 0 });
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
    const x = (await fueraDeHorario(c, negocio)).find((z) => z.numero === numero && z.clave === clave && z.tipo === "hora");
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
/* Lanzado dentro de la transacción de la cita: deshace todo y dice por qué. */
export class Freno extends Error { constructor(readonly msg: Bi) { super(msg.es); } }
export const alFreno = (e: unknown): No => { if (e instanceof Freno) return { ok: false, msg: e.msg }; throw e; };
async function confirmar(negocio: string, x: Fuera, actorId: string, aud: Auditar): Promise<{ ok: true } | No> {
  const numero = x.numero;
  if (x.motor === "cita") { const z = await citaPaso(negocio, numero, "confirmar", actorId, async (c) => { const f = await frenoPersona(c, negocio, numero); if (f) throw new Freno(f); await aud(c, "cita.confirmar", { cita: numero, estado: "Confirmada" }); }).catch(alFreno); return z.ok ? { ok: true } : z; }
  if (x.motor === "visita") { const z = await responderVisita(negocio, numero, "confirmar", actorId, undefined, undefined, slotDe(x.ymd, x.m)); return z.ok ? { ok: true } : z; }
  const z = await rsvPaso(negocio, numero, "confirmar", actorId, (c) => aud(c, "reserva.confirmar", { reservacion: numero, paso: "Confirmada" }));
  if (!z.ok) return z;
  await avisarMesa(numero, "rsv_ok");
  await (await import("./correo/recibos")).reciboMesa(numero);
  return { ok: true };
}

/* ── Decidir ── */
export type Resultado = { numero: string; clave: string; ok: boolean; msg?: Bi };
/* `a`: a quién se le pasa. `hora`: la que se propone (citas y mesas: día y minuto; visitas: el id de la hora de su agenda). */
export type Destino = { ymd: string; m: number } | { h: string };
export type Decision = { clave: string; que: Que; a?: string | null; hora?: Destino | null };
const OTRA_VEZ: Bi = { es: "No se pudo. Inténtalo otra vez.", en: "It did not work. Try again." };
const ESPERA_MIN = 5, INTENTOS = 5; // lo que se le da a un intento antes de que otro lo retome, y cuántos

/* Guarda todas las decisiones y las cumple una por una. `pagar`: quien decide tiene el permiso de Cobros. */
export async function decidir(negocio: string, D: Decision[], motivo: string, actorId: string, pagar: boolean, aud: Auditar): Promise<Resultado[]> {
  const Q = new Map(D.map((d) => [d.clave, d])), out: Resultado[] = [];
  const van = await txAcceso({ negocio }, async (c) => {
    const V: { id: string; numero: string; clave: string }[] = [];
    for (const x of (await fueraDeHorario(c, negocio)).filter((z) => !z.igual && Q.has(z.clave))) {
      const d = Q.get(x.clave)!; Q.delete(x.clave);
      if (!salidasDe(x, pagar).includes(d.que) || (d.que === "pasar" && !d.a) || (d.que === "mover" && !d.hora)) { out.push({ numero: x.numero, clave: x.clave, ok: false, msg: bloqueoDe(x) ?? (d.que === "cancelar" && faltaCobros(x, pagar) ? { es: "Tiene un depósito: la cancela quien tiene el permiso de Cobros.", en: "It has a deposit: someone with the Payments permission cancels it." } : SIN_ESO) }); continue; }
      const r = (await c.query<{ id: string }>(
        `insert into booking_decisions (business_id, operation_id, clave, tipo, what, member_id, target, reason, by_user, can_pay, decided_at, next_at)
         select $1::text, $2::bigint, $3::text, $4::text, $5::text, (select m.id from business_members m where m.id = $6::uuid and m.business_id = $1), $7::jsonb, $8::text, $9::uuid, $10::boolean, now(), now()
          where $5::text <> 'pasar' or exists (select 1 from business_members m where m.id = $6::uuid and m.business_id = $1)
         on conflict (operation_id, clave) do update set what = excluded.what, member_id = excluded.member_id, target = excluded.target, reason = excluded.reason, by_user = excluded.by_user, can_pay = excluded.can_pay,
           decided_at = now(), next_at = now(), done_at = null, error = null, tries = 0
          where booking_decisions.next_at is null returning id::text`, // con next_at, otra decisión sobre la misma ya está en marcha
        [negocio, x.id, x.clave, x.tipo, d.que, d.que === "pasar" ? d.a : null, d.que === "mover" ? JSON.stringify(d.hora) : null, motivo.slice(0, 200), actorId, pagar])).rows[0];
      if (r) V.push({ id: r.id, numero: x.numero, clave: x.clave }); else out.push({ numero: x.numero, clave: x.clave, ok: false, msg: { es: "Ya se está resolviendo. Espera un momento.", en: "It is already being sorted out. Wait a moment." } });
    }
    return V;
  });
  for (const k of Q.keys()) out.push({ numero: "", clave: k, ok: false, msg: YA.msg });
  for (const v of van) { const r = await cumplir(v.id, aud); out.push({ numero: v.numero, clave: v.clave, ok: r.ok, ...(r.ok ? {} : { msg: r.msg }) }); }
  await terminarSalidas(negocio);
  return out;
}

/* Una decisión guardada. La toma con un plazo: dos a la vez no la cumplen dos veces, y si esto se corta, el barrido la retoma cuando el plazo pasa. */
type Fila = { id: string; biz: string; op: string; clave: string; que: Que; a: string | null; hora: Destino | null; motivo: string | null; yo: string; pagar: boolean; tries: number; cuando: string };
const YA_SIN_COBROS: Bi = { es: "Quien la canceló ya no tiene el permiso de Cobros: no se devolvió nada. Decide de nuevo.", en: "The person who cancelled it no longer has the Payments permission: nothing was refunded. Decide again." };
const sigueCobrando = async (f: Fila): Promise<boolean> => (await db().query<{ ok: boolean }>(
  `select equipo_hoy_puede($1, $2::uuid, array['pay']) or exists (select 1 from staff_members m join users u on u.id = m.user_id join role_permissions p on p.role = m.role and p.section = 'neg' and p.action = 'retirar' and p.allowed join businesses b on b.id = $1
            where m.user_id = $2::uuid and m.status = 'active' and cuenta_estado(u.status, u.status_until) in ('active', 'muted') and (cardinality(m.cities) = 0 or b.city_id = any(m.cities))) as ok`, [f.biz, f.yo])).rows[0]?.ok === true;
async function cumplir(id: string, aud: Auditar): Promise<{ ok: true } | No> {
  const f = (await db().query<Fila>(
    `update booking_decisions set tries = tries + 1, next_at = now() + make_interval(mins => $2) where id = $1::bigint and done_at is null and what is not null and next_at <= now()
     returning id::text, business_id as biz, operation_id::text as op, clave, what as que, member_id::text as a, target as hora, reason as motivo, by_user::text as yo, can_pay as pagar, tries, extract(epoch from decided_at)::bigint::text as cuando`, [id, ESPERA_MIN])).rows[0];
  if (!f) return no("Ya se está resolviendo. Espera un momento.", "It is already being sorted out. Wait a moment.");
  let r: { ok: true } | No;
  try {
    const x = (await porResolver(f.biz)).find((z) => z.clave === f.clave);
    // S-118 · Entre que lo decidió y ahora pudieron quitarle Cobros (o el puesto): se mira otra vez, justo antes de mover el dinero. Sin él no se devuelve nada y vuelve a quien pueda.
    const paga = f.pagar && (await sigueCobrando(f));
    r = !x || x.espera ? { ok: true } : salidasDe(x, paga).includes(f.que) ? await hacerla({ ...f, pagar: paga }, x, aud) : { ok: false, msg: f.pagar && !paga && f.que === "cancelar" ? YA_SIN_COBROS : SIN_ESO }; // sin esa causa en pie, ya no hace falta
    if (!r.ok && r.msg === YA_SIN_COBROS && x) await avisarPorDecidir(f.biz, [x], `sin_cobros:${f.id}:${f.cuando}`);
  } catch (e) {
    console.error("cierre.decidir", f.que, e);
    if (f.tries >= INTENTOS) await db().query(`update booking_decisions set next_at = null, error = $2::jsonb where id = $1::bigint and done_at is null`, [f.id, JSON.stringify(OTRA_VEZ)]);
    return { ok: false, msg: f.tries >= INTENTOS ? OTRA_VEZ : { es: "Tarda más de lo normal. Lo seguimos intentando y, si no se puede, vuelve a salir en Hoy.", en: "It is taking longer than usual. We keep trying and, if it cannot be done, it shows again in Today." } };
  }
  // Una hora propuesta no cierra la causa: mientras espera respuesta no pide nada y, si la rechazan o vence, vuelve a pedir una decisión.
  if (!r.ok) await db().query(`update booking_decisions set next_at = null, error = $2::jsonb where id = $1::bigint and done_at is null`, [f.id, JSON.stringify(r.msg)]);
  else if (f.que === "mover") await db().query(`update booking_decisions set next_at = null, error = null, what = null, target = null where id = $1::bigint and done_at is null`, [f.id]);
  // «La atiendo igual» vale para todas sus causas de ahora; las demás, para la suya.
  else await db().query(`update booking_decisions set next_at = null, error = null, done_at = now() where done_at is null and (id = $1::bigint or ($2 and operation_id = $3::bigint and what is null))`, [f.id, f.que === "igual", f.op]);
  return r;
}
async function hacerla(f: Fila, x: Fuera, aud: Auditar): Promise<{ ok: true } | No> {
  if (f.que === "igual") {
    if (x.tipo === "hora") return atenderIgual(f.biz, x.numero, x.clave, f.yo, aud);
    await tx((c) => aud(c, "cierre.atender_igual", { reserva: x.numero, hora: `${x.ymd} ${horaL(x.m)}`, causa: x.tipo }));
    return { ok: true };
  }
  if (f.que === "pasar") return pasarCita(f.biz, x.numero, f.a!, f.yo, (c, y) => aud(c, "cita.pasar", { cita: x.numero, antes: y.de, ahora: y.a }));
  if (f.que === "mover") return proponer(f.biz, x, f.hora!, f.yo, aud);
  return una(f.biz, x, f.motivo ?? "", f.yo, f.pagar, aud);
}
/* La hora elegida, a la función de su motor, que la vuelve a comprobar entera. */
async function proponer(negocio: string, x: Fuera, hora: Destino, yo: string, aud: Auditar): Promise<{ ok: true } | No> {
  if (x.motor === "visita") {
    if (!("h" in hora)) return SIN_HORA;
    const r = await proponerVisita(negocio, x.numero, hora.h, yo);
    return r.ok ? { ok: true } : r;
  }
  if (!("ymd" in hora)) return SIN_HORA;
  if (x.motor === "mesa") {
    const r = await proponerMesa(negocio, x.numero, { ymd: hora.ymd, m: hora.m }, yo, (c) => aud(c, "reserva.proponer", { reservacion: x.numero, propuesta: `${hora.ymd} ${horaL(hora.m)}` }));
    return r.ok ? { ok: true } : r;
  }
  const i = (await db().query<{ i: number }>(`select $2::date - (now() at time zone c.timezone)::date as i from businesses b join cities c on c.id = b.city_id where b.id = $1`, [negocio, hora.ymd])).rows[0]?.i ?? -1;
  return proponerHora(negocio, x.numero, { i, m: hora.m }, yo, (c, y) => aud(c, "cita.proponer", { cita: x.numero, propuesta: `${y.ymd} ${y.hora}` }));
}
const SIN_HORA = no("Elige día y hora.", "Choose day and time.");

/* «Proponer otra hora a todas» · Vista previa: la primera hora libre de cada una, de la suya en adelante, sin repetir hora entre ellas (las mesas, sin pasarse de las que hay). No guarda ni manda nada. */
export type Propuesta = { numero: string; clave: string; quien: string; antes: { dia: Bi; hora: string }; hora: Destino | null; dia: Bi | null; l: string | null; con: string | null; no: Bi | null };
const PROPONER_MAX = 60;
export async function proponerTodas(negocio: string, claves: string[], pagar: boolean): Promise<Propuesta[]> {
  const K = new Set(claves), L = (await porResolver(negocio)).filter((x) => K.has(x.clave) && salidasDe(x, pagar).includes("mover")).slice(0, PROPONER_MAX);
  const C = new Map((await primerasHoras(negocio, L.filter((x) => x.motor === "cita").map((x) => x.numero))).map((p) => [p.numero, p])), mesas: MesaDada[] = [], visitas = new Set<string>(), out: Propuesta[] = [];
  for (const x of L) {
    const base = { numero: x.numero, clave: x.clave, quien: x.quien, antes: { dia: diaFuera(x.ymd), hora: horaL(x.m) }, con: null as string | null };
    const nada = (z: Bi): Propuesta => ({ ...base, hora: null, dia: null, l: null, no: z });
    if (x.motor === "visita") {
      const h = ((await horasVisNegocio(negocio, x.numero)) ?? []).filter((z) => (z.dia > x.ymd || (z.dia === x.ymd && z.min > x.m)) && !visitas.has(`${z.dia}:${z.min}`)).sort((a, b) => a.dia.localeCompare(b.dia) || a.min - b.min)[0];
      if (!h) { out.push(nada({ es: "No hay otra hora libre en tu agenda de visitas.", en: "There is no other open time in your visit schedule." })); continue; }
      visitas.add(`${h.dia}:${h.min}`); out.push({ ...base, hora: { h: h.id }, dia: diaFuera(h.dia), l: horaL(h.min), no: null });
      continue;
    }
    const p = x.motor === "cita" ? C.get(x.numero) : await primeraMesa(negocio, x.numero, mesas);
    if (!p || "no" in p) { out.push(nada(p?.no ?? YA.msg)); continue; }
    if ("dada" in p) mesas.push(p.dada);
    out.push({ ...base, con: (p as { con?: { nombre: string } | null }).con?.nombre ?? null, hora: { ymd: p.ymd, m: p.m }, dia: diaFuera(p.ymd), l: horaL(p.m), no: null });
  }
  return out;
}

/* Quien sale del equipo: con la última cita decidida, la baja completa. Hoja aparte (lib/equipo-salida.ts) para que la llame también la acción de quitar. */
export const terminarSalidas = async (negocio: string): Promise<number> => (await import("./equipo-salida")).terminarSalidas(negocio);

/* El barrido: lo que se cortó a la mitad, y las bajas que ya no esperan nada. */
export async function barrerDecisiones(): Promise<number> {
  const F = new Fallos("decisiones");
  const L = (await db().query<{ id: string; biz: string; yo: string | null }>(`select id::text, business_id as biz, by_user::text as yo from booking_decisions where done_at is null and next_at is not null and next_at <= now() order by next_at limit 200`)).rows;
  await F.cada(L, (x) => x.id, (x) => cumplir(x.id, auditarComo(x.biz, x.yo)));
  const S = (await db().query<{ biz: string }>(`select distinct business_id as biz from business_members where leaving is not null order by 1 limit 200`)).rows;
  await F.cada(S, (x) => x.biz, (x) => terminarSalidas(x.biz));
  F.fin();
  return L.length;
}
/* La auditoría de una decisión que cumple el barrido: a nombre de quien la tomó. */
const auditarComo = (negocio: string, yo: string | null): Auditar => async (c, accion, despues) => {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) select 'user', $1, $2, 'business', b.id, b.city_id, null, $4::jsonb from businesses b where b.id = $3`, [yo, accion, negocio, JSON.stringify(despues)]);
};

/* «Cancelar y avisar» (o su equivalente), una o todas. `claves`: las que la persona vio; la que ya no está igual no se toca. */
export const cancelarDentro = (negocio: string, claves: string[], motivo: string, actorId: string, pagar: boolean, aud: Auditar): Promise<Resultado[]> =>
  decidir(negocio, claves.map((clave) => ({ clave, que: "cancelar" as const })), motivo, actorId, pagar, aud);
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

/* Lo que cambió no lo decide quien lo tocó (To'Latino, o alguien sin «Hoy y pedidos»): el negocio recibe un aviso con cuántas quedan. `L`: las de ese cambio. */
export async function avisarPorDecidir(negocio: string, L: Fuera[], unaVez: string): Promise<number> {
  if (L.length) await avisarNegocio(negocio, "biz_por_decidir", { cuantas: cuantas(cuentaDe(L)) }, { href: `/panel/${negocio}/hoy`, unaVez });
  return L.length;
}
/* Lo cerró To'Latino (Super Admin): el negocio recibe un aviso con cuántas tiene dentro. */
export async function avisarCierreDentro(negocio: string, unaVez: string): Promise<number> {
  const L = await porResolver(negocio);
  if (L.length) await avisarNegocio(negocio, "biz_cierre_dentro", { cuantas: cuantas(cuentaDe(L)) }, { href: `/panel/${negocio}/hoy`, unaVez });
  return L.length;
}
