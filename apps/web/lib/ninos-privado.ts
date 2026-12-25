import "server-only";
import { cfgSql } from "./config";
import type { PoolClient } from "pg";
import { cifrar, descifrar } from "./cifrado";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { db } from "./db";
import { soloLectura } from "./vista-equipo";

/* Los datos de un niño en una inscripción (Fase 4 · 4eb · fase4-edu-ninos-deporte.md §3, Preguntas #6). ÚNICO lugar que los toca
   (guardián ninosNotaCifrada): op_private con motivo 'nino' y todo cifrado (AES-256-GCM, lib/cifrado.ts).
   - Lo que se guarda: nombre de pila, edad en años o grado, la escuela solo si el programa los recoge ahí, y una nota corta.
   - Lo que NUNCA: fecha de nacimiento, fotos, acta, vacunas, alergias, medicinas, diagnósticos, Medicaid ni la lista de quién puede
     recogerlo (eso se entrega en persona). El servidor rechaza una nota que parezca una fecha de nacimiento o un número de seguro
     social, y la hoja dice «No escribas datos médicos aquí».
   - Quién lo ve: el papá o la mamá que inscribió y el panel de ese negocio. Nunca en avisos, búsqueda, analítica ni El Compa.
   - Se borra a los ninos_purga_dias de su final: cuál es el final de cada una, abajo (barrido: purgarNinos). */
export type DatosNino = { nombre: string; edad: number | null; grado: string | null; escuela: string | null; nota: string | null; rango?: string | null; resp?: { q: { es: string; en: string }; a: string }[] | null; pide?: NotaPedida | null }; // rango y resp: la edad por tramo y las respuestas a las preguntas del servicio, de una cita (Ni-1)
export { GRADOS } from "./ninos-comun";
import { GRADOS } from "./ninos-comun";
type R<T> = { ok: true; v: T } | { ok: false; es: string; en: string };
const no = <T>(es: string, en: string): R<T> => ({ ok: false, es, en });
const limpio = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");
// Una fecha (12/03/2019, 2019-03-12, «12 de marzo de 2019») o un número de seguro social no van en la nota.
const FECHA = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\s+de\s+[a-záéíóú]+\s+(de\s+)?\d{4}\b/i, NUM9 = /\b\d{3}-?\d{2}-?\d{4}\b/; // un número de 9 cifras con forma de seguro social

export function limpiarNino(p: unknown): R<DatosNino> {
  const x = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
  const nombre = limpio(x.nombre, 30);
  if (!/^[\p{L}][\p{L}' -]{0,29}$/u.test(nombre)) return no("Escribe solo el nombre de pila del niño.", "Write only the child's first name.");
  const edad = x.edad == null || x.edad === "" ? null : Math.round(Number(x.edad));
  if (edad != null && !(edad >= 0 && edad <= 17)) return no("La edad va de 0 a 17 años.", "Age goes from 0 to 17.");
  const grado = x.grado == null || x.grado === "" ? null : String(x.grado);
  if (grado != null && !GRADOS.includes(grado)) return no("Elige el grado.", "Pick the grade.");
  if (edad == null && grado == null) return no("Pon la edad o el grado.", "Add the age or the grade.");
  const escuela = limpio(x.escuela, 60) || null, nota = limpio(x.nota, 200) || null;
  for (const t of [escuela, nota]) if (t && (FECHA.test(t) || NUM9.test(t)))
    return no("No escribas fechas de nacimiento ni números de seguro social: no hacen falta.", "Do not write birth dates or social security numbers: they are not needed.");
  return { ok: true, v: { nombre, edad, grado, escuela, nota } };
}

/* Guardar (al inscribir; 4ee). Dentro de la transacción de la inscripción, que ya declaró quién pide (E5: ponerAcceso con la persona que inscribe). */
export async function guardarNino(c: PoolClient, operacion: string, p: unknown): Promise<R<true>> {
  const r = limpiarNino(p);
  if (!r.ok) return r;
  await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'nino', $2)
                 on conflict (operation_id) do update set note_enc = excluded.note_enc, purge_at = null where op_private.reason = 'nino'`, [operacion, cifrar(JSON.stringify(r.v))]);
  return { ok: true, v: true };
}

/* Ni-1 (24 dic) · La cita para un niño guarda lo mismo que una inscripción, en el mismo sitio y con el mismo plazo: nombre de pila, la edad por tramo y la nota, cifrados. La operación
   no lleva ninguno de los tres. Se limpia ANTES de retener la tarjeta (limpiarNinoCita) y se guarda en la transacción que crea la cita. */
export const RANGOS_NINO = ["1–3", "4–7", "8–12", "13–17"];
export function limpiarNinoCita(p: { nombre: unknown; rango: unknown; nota: unknown }): R<DatosNino> {
  const nombre = limpio(p.nombre, 40), nota = limpio(p.nota, 280) || null, rango = RANGOS_NINO.includes(String(p.rango)) ? String(p.rango) : null;
  if (!/^[\p{L}][\p{L}' -]{0,29}$/u.test(nombre)) return no("Escribe solo el nombre de pila del niño.", "Write only the child's first name.");
  if (!rango) return no("Elige la edad.", "Choose the age.");
  if (nota && (FECHA.test(nota) || NUM9.test(nota))) return no("No escribas fechas de nacimiento ni números de seguro social: no hacen falta.", "Do not write birth dates or social security numbers: they are not needed.");
  const v: DatosNino = { nombre, edad: null, grado: null, escuela: null, nota, rango };
  return Buffer.byteLength(JSON.stringify(v)) > MAX_NINO ? no("La nota es muy larga.", "The note is too long.") : { ok: true, v };
}
const MAX_NINO = 1300; // sin las respuestas, que ya traen su tope (catalogo-sub, 8000); op_private.note_enc admite 9800 bytes, ya cifrado (1205)
/* BEL-3 (24 dic) · La nota al cambiar una cita. La que vale vive donde la dejó al reservar: la de un niño, aquí y cifrada; las demás, en la operación. La que pide con un cambio que el negocio
   todavía no contesta va SIEMPRE cifrada aquí (la de un niño, junto a sus datos; las demás, con el motivo 'otro'), atada a su propuesta (`de`): la propuesta solo dice que la nota cambia.
   Se borra con el mismo plazo que lo demás de este archivo. Cada una declara quién pide (`quien`) en la transacción de quien llama, que ya tiene la cita bloqueada. */
export type NotaPedida = { de: string; t: string };
type QuienNota = { usuario: string } | { negocio: string };
const MAX_CIFRADO = 9700;
const datosDe = (enc: Buffer | null | undefined): DatosNino | null => { const t = descifrar(enc); if (!t) return null; try { return JSON.parse(t) as DatosNino; } catch { return null; } };
const SIN_DATOS = no<never>("La nota no se puede cambiar ahora. Deja la que estaba o escríbele al negocio.", "The note cannot be changed right now. Keep the one you had or message the business.");
const filaPrivada = async (c: PoolClient, operacion: string) =>
  (await c.query<{ reason: string; enc: Buffer | null }>(`select reason, note_enc as enc from op_private where operation_id = $1::bigint for update`, [operacion])).rows[0] ?? null;
async function ponerNino(c: PoolClient, operacion: string, v: DatosNino): Promise<R<true>> {
  const t = JSON.stringify(v);
  if (Buffer.byteLength(t) > MAX_CIFRADO) return no("La nota es muy larga.", "The note is too long.");
  await c.query(`update op_private set note_enc = $2 where operation_id = $1::bigint and reason = 'nino'`, [operacion, cifrar(t)]);
  return { ok: true, v: true };
}
/* La nota nueva, limpia, si de verdad cambia; null si es la que ya tenía. */
export async function notaNueva(c: PoolClient, quien: QuienNota, operacion: string, nino: boolean, nota: string): Promise<R<string | null>> {
  await ponerAcceso(c, quien);
  if (!nino) {
    const a = (await c.query<{ n: string | null }>(`select customer_note as n from operations where id = $1::bigint`, [operacion])).rows[0]?.n ?? "";
    return { ok: true, v: a === nota ? null : nota };
  }
  const v = datosDe((await filaPrivada(c, operacion))?.enc), t = limpio(nota, 280);
  if (!v) return t ? SIN_DATOS : { ok: true, v: null };
  if ((v.nota ?? "") === t) return { ok: true, v: null };
  if (FECHA.test(t) || NUM9.test(t)) return no("No escribas fechas de nacimiento ni números de seguro social: no hacen falta.", "Do not write birth dates or social security numbers: they are not needed.");
  return { ok: true, v: t };
}
export async function ponerNotaCita(c: PoolClient, quien: QuienNota, operacion: string, nino: boolean, nota: string): Promise<R<true>> {
  await ponerAcceso(c, quien);
  if (!nino) { await c.query(`update operations set customer_note = nullif($2, ''), updated_at = now() where id = $1::bigint and kind = 'appointment' and coalesce(details->>'para', '') <> 'kid'`, [operacion, nota]); return { ok: true, v: true }; }
  const f = await filaPrivada(c, operacion), v = f?.reason === "nino" ? datosDe(f.enc) : null;
  return v ? ponerNino(c, operacion, { ...v, nota: nota || null, pide: null }) : SIN_DATOS;
}
export async function pedirNotaCita(c: PoolClient, quien: QuienNota, operacion: string, nino: boolean, pide: NotaPedida): Promise<R<true>> {
  await ponerAcceso(c, quien);
  if (nino) {
    const f = await filaPrivada(c, operacion), v = f?.reason === "nino" ? datosDe(f.enc) : null;
    return v ? ponerNino(c, operacion, { ...v, pide }) : SIN_DATOS;
  }
  const r = await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'otro', $2)
                           on conflict (operation_id) do update set note_enc = excluded.note_enc, purge_at = null where op_private.reason = 'otro'`, [operacion, cifrar(JSON.stringify(pide))]);
  return r.rowCount ? { ok: true, v: true } : SIN_DATOS;
}
const pideDe = (t: string | null, propuesta: string): string | null => { try { const p = t ? JSON.parse(t) as NotaPedida : null; return p?.de === propuesta && typeof p.t === "string" ? p.t : null; } catch { return null; } };
/* El negocio aceptó: la nota de ESA propuesta pasa a ser la de la cita, y la pedida se borra. false = no está (no se acepta lo que no se pudo enseñar). */
export async function aceptarNotaCita(c: PoolClient, quien: QuienNota, operacion: string, nino: boolean, propuesta: string): Promise<boolean> {
  await ponerAcceso(c, quien);
  const f = await filaPrivada(c, operacion);
  if (nino) {
    const v = f?.reason === "nino" ? datosDe(f.enc) : null;
    return !!v && v.pide?.de === propuesta && (await ponerNotaCita(c, quien, operacion, true, v.pide.t)).ok;
  }
  const t = f?.reason === "otro" ? pideDe(descifrar(f.enc), propuesta) : null;
  if (t == null) return false;
  await c.query(`update op_private p set note_enc = null where p.reason = 'otro' and p.operation_id = $1::bigint`, [operacion]);
  return (await ponerNotaCita(c, quien, operacion, false, t)).ok;
}
/* La nota pedida, para el negocio de esa cita (la de un niño sale por leerNino, que anota quién mira). En la vista del equipo, nunca. */
export async function leerNotaPedida(operacion: string, negocio: string, propuesta: string): Promise<string | null> {
  if (soloLectura()) return null;
  const r = (await qAcceso<{ enc: Buffer | null }>({ negocio },
    `select p.note_enc as enc from op_private p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.reason = 'otro' and o.business_id = $2 and o.kind = 'appointment'`, [operacion, negocio])).rows[0];
  return r ? pideDe(descifrar(r.enc), propuesta) : null;
}
export async function guardarNinoCita(c: PoolClient, operacion: string, v: DatosNino) {
  await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'nino', $2)`, [operacion, cifrar(JSON.stringify(v))]);
}

/* Leer: solo quien inscribió o un miembro activo del negocio de esa inscripción (lo comprueba la consulta, no quien llama).
   Ni-1 · Quién miró: el negocio y el equipo de To'Latino dicen QUIÉN es la persona que mira, y la vista queda en la auditoría aquí mismo, antes de devolver nada: si no se pudo
   anotar, no se enseña. Un solo sitio para todos (guardián datosDeMenores). Lo de su propia familia no se anota. Se ve en Sistema › Quién vio datos de un menor. */
export async function leerNino(operacion: string, quien: { usuario: string } | { negocio: string; actor: string } | { cola: string; equipo: string; motivo: string }): Promise<DatosNino | null> {
  // { cola }: To'Latino desde un caso abierto de «Cuidado de niños» de esa misma inscripción (lo comprueba la consulta), por la persona del equipo que lo abre.
  const por = "usuario" in quien ? `o.user_id = $2::uuid` : "negocio" in quien ? `o.business_id = $2`
    : `exists (select 1 from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id) where q.id = $2::bigint and q.queue = 'cuidado' and q.status = 'open' and h.operation_id = o.id)`;
  // E5 (BM) · Y la base lo vuelve a exigir (RLS de op_private): la persona, el negocio o el equipo, declarados.
  const r = (await qAcceso<{ enc: Buffer | null; num: string; kind: string; ciudad: string }>("usuario" in quien ? { usuario: quien.usuario } : "negocio" in quien ? { negocio: quien.negocio } : { equipo: quien.equipo },
    `select p.note_enc as enc, o.number as num, o.kind, o.city_id as ciudad from operations o left join op_private p on p.operation_id = o.id and p.reason = 'nino' where o.id = $1::bigint and ${por}`,
    [operacion, "usuario" in quien ? quien.usuario : "negocio" in quien ? quien.negocio : quien.cola])).rows[0];
  // 9n-23 · En la vista del equipo (solo lectura) no se abre: el Super Admin no muestra los datos del niño (solo desde un caso abierto de Cuidado).
  const t = r && !soloLectura() ? descifrar(r.enc) : null;
  if (r && !soloLectura() && !("usuario" in quien) && (t || "cola" in quien)) await anotarVista(r, quien, !!t);
  if (!t) return null;
  try { return JSON.parse(t) as DatosNino; } catch { return null; }
}

async function anotarVista(o: { num: string; kind: string; ciudad: string }, quien: { negocio: string; actor: string } | { cola: string; equipo: string; motivo: string }, vio: boolean) {
  await db().query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, $3, $4, $5, $6, null, $7::jsonb, $8)`,
    "cola" in quien ? ["staff", quien.equipo, "nino.ver", "case", quien.cola, o.ciudad, JSON.stringify({ datos: vio ? "vistos" : "ya borrados" }), quien.motivo]
      : ["user", quien.actor, o.kind === "appointment" ? "cita.ver_nino" : "insc.ver_nino", "operation", o.num, o.ciudad, null, null]);
}
/* Ni-1 · Borrar ya: quien inscribió o pidió la cita borra lo de su niño cuando terminó, venció o no se dio. Con un caso de Cuidado abierto espera: puede hacer falta. */
export async function borrarNinoYa(usuario: string, numero: string): Promise<R<true>> {
  if (!/^[CI]-\d{1,10}$/.test(numero)) return no("Eso no existe.", "That does not exist.");
  return txAcceso({ usuario }, async (c) => {
    const o = (await c.query<{ id: string; status: string; caso: boolean }>(
      `select o.id::text, o.status, exists (select 1 from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id) where q.queue = 'cuidado' and q.status = 'open' and h.operation_id = o.id) as caso
         from operations o where o.number = $1 and o.user_id = $2::uuid and o.kind in ('enrollment', 'appointment') for update of o`, [numero, usuario])).rows[0];
    if (!o) return no("Eso no existe.", "That does not exist.");
    if (!["done", "cancelled", "expired", "declined"].includes(o.status)) return no("Todavía está en curso: el lugar los necesita. Se borran cuando termine.", "It is still active: the place needs them. They can be deleted once it ends.");
    if (o.caso) return no("Hay un caso de Cuidado de niños abierto: los datos se borran cuando se cierre.", "There is an open Child care case: the data is deleted once it is closed.");
    await c.query(`update op_private p set note_enc = null, purge_at = now() where p.operation_id = $1::bigint and p.reason = 'nino' and p.note_enc is not null`, [o.id]);
    await c.query(`update operations set details = details - 'nombre' - 'edad', customer_note = null, customer_answers = null where id = $1::bigint and ${CITA_EN_CLARO}`, [o.id]);
    return { ok: true, v: true };
  });
}

/* 4ie · La nota de Iglesias (op_private motivo 'fe') y, Seguridad · S-36, la de «Para otra persona» en Cursos y Deporte (motivo 'otro'): cifrada, solo para ese negocio
   y la persona que la escribió, nunca en avisos ni en el archivo del negocio; se borra con el mismo plazo que los datos de los niños. */
export async function guardarNotaFe(c: PoolClient, operacion: string, nota: string, motivo: "fe" | "otro" = "fe") {
  const t = limpio(nota, 300);
  if (!t) return;
  await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, $3, $2) on conflict (operation_id) do nothing`, [operacion, cifrar(t), motivo]);
}
export async function leerNotaFe(operacion: string, negocio: string): Promise<string | null> {
  const r = (await qAcceso<{ enc: Buffer | null }>({ negocio },
    `select p.note_enc as enc from op_private p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.reason in ('fe', 'otro') and o.business_id = $2 and o.kind = 'enrollment'`, [operacion, negocio])).rows[0];
  return r && !soloLectura() ? descifrar(r.enc) : null; // 9n-23 · no se abre en la vista del equipo
}

/* ── El barrido ──
   Seguridad · S-36 · Lo privado de una inscripción (el niño, la nota de Iglesias, la de otra persona) se borra a los ninos_purga_dias de su FINAL:
   1. La salida: terminó, se canceló (o la baja de una mensualidad o semana quedó hecha), venció o no se dio.
   2. La que nadie cierra: su grupo se canceló, o su negocio cerró para siempre, contado desde ese día. El suspendido puede volver: no cuenta.
   3. Iglesias, que tampoco se cierra: la solicitud de una fecha, desde ese día; y la NOTA de una ayuda por mes o semana, desde que se confirmó (o empezó, si es después). Los datos
      de un niño que va cada mes o semana se quedan. El día sale de scheduled_at (se escribe con la fecha pedida): nada de convertir el texto de details.
   La fecha del grupo NO es un final: una mensualidad o una semana puede seguir después, y los datos de quien puede seguir inscrito no se borran. Por eso tampoco cuenta el grupo que
   el barrido de inscripciones pone en «terminado» por su fecha (vencerInsc); si lo termina el negocio, marcarGrupo cierra cada inscripción y vale el punto 1. */
const TANDA = 200;
let ultimasVivas = 0;
export async function purgarNinos(): Promise<number> {
  // Si cifrar lo de antes falla, lo que ya cumplió su plazo se borra igual; el fallo sale al final, para que el barrido lo cuente.
  let n = 0, fallo: { e: unknown } | null = null;
  try { n = await cifrarNotasViejas(); } catch (e) { fallo = { e }; }
  n += await borrarCumplidas();
  if (fallo) throw fallo.e;
  return n;
}
async function borrarCumplidas(): Promise<number> {
  const DIAS = `make_interval(days => ${cfgSql("ninos_purga_dias")})`;
  let n = 0;
  n += (await qAcceso({ sistema: "barrido-ninos" },
    `with z as (select p.operation_id from op_private p join operations o on o.id = p.operation_id
        where p.reason in ('nino', 'fe', 'otro') and p.note_enc is not null and o.status in ('done', 'cancelled', 'expired', 'declined') and coalesce(o.done_at, o.cancelled_at, o.updated_at) < now() - ${DIAS}
        order by p.operation_id limit ${TANDA} for update of p skip locked)
     update op_private p set note_enc = null, purge_at = now() from z where p.operation_id = z.operation_id and p.reason in ('nino', 'fe', 'otro')`)).rowCount ?? 0;
  // Las que nadie cierra: una vez por hora y por proceso (su final se cuenta en días).
  if (Date.now() - ultimasVivas < 3600_000) return n;
  ultimasVivas = Date.now();
  n += (await qAcceso({ sistema: "barrido-ninos" },
    `with z as (select p.operation_id from op_private p join operations o on o.id = p.operation_id join businesses b on b.id = o.business_id
         left join class_groups g on g.id = entero_o_nulo(o.details->>'group_id')
        where p.note_enc is not null and p.reason in ('nino', 'fe', 'otro') and o.kind = 'enrollment' and o.status = 'confirmed'
          and ((g.status = 'cancelled' and g.updated_at < now() - ${DIAS}) or (b.status = 'closed' and b.status_at < now() - ${DIAS})
            or (o.details->>'rubro' = 'fe' and ((o.details->>'fecha' = 'true' and o.details->>'k' is distinct from 'mes' and o.details->>'k' is distinct from 'semana') or (p.reason = 'fe' and o.details->>'k' in ('mes', 'semana')))
                and greatest(o.scheduled_at, o.confirmed_at) < now() - ${DIAS}))
        order by p.operation_id limit ${TANDA} for update of p skip locked)
     update op_private p set note_enc = null, purge_at = now() from z where p.operation_id = z.operation_id and p.reason in ('nino', 'fe', 'otro')`)).rowCount ?? 0;
  // Ni-1 · La cita de un niño que nadie cerró: a esos días, más los CITA_SIN_CERRAR_DIAS que se espera el cierre, de su hora.
  n += (await qAcceso({ sistema: "barrido-ninos" },
    `with z as (select p.operation_id from op_private p join operations o on o.id = p.operation_id
        where p.note_enc is not null and p.reason = 'nino' and o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed')
          and coalesce(o.scheduled_at, o.sent_at) < now() - ${DIAS} - make_interval(days => ${CITA_SIN_CERRAR_DIAS})
        order by p.operation_id limit ${TANDA} for update of p skip locked)
     update op_private p set note_enc = null, purge_at = now() from z where p.operation_id = z.operation_id and p.reason = 'nino'`)).rowCount ?? 0;
  return n;
}
const CITA_SIN_CERRAR_DIAS = 30;
/* Ni-1 · Las citas de un niño de antes llevaban su nombre, su edad y la nota en la operación: pasan a su sitio cifrado, por tandas, igual que cifrarNotasViejas (abajo). La que ya
   cumplió su plazo se vacía sin copiarla. Salud y Profesionales no usan 'kid'. */
export const CITA_EN_CLARO = `kind = 'appointment' and details->>'para' = 'kid' and (details->>'nombre' is not null or details->>'edad' is not null or customer_answers is not null)`;
export async function cifrarCitasDeNinos(): Promise<number> {
  const DIAS = `make_interval(days => ${cfgSql("ninos_purga_dias")})`;
  return txAcceso({ sistema: "barrido-ninos" }, async (c) => {
    const L = (await c.query<{ id: string; nombre: string | null; edad: string | null; nota: string | null; resp: DatosNino["resp"]; tarde: boolean }>(
      `select id::text, details->>'nombre' as nombre, details->>'edad' as edad, customer_note as nota, customer_answers as resp,
              status in ('done', 'cancelled', 'expired', 'declined') and coalesce(done_at, cancelled_at, updated_at) < now() - ${DIAS} as tarde
         from operations where kind = 'appointment' and ${CITA_EN_CLARO} order by operations.id limit ${TANDA} for update skip locked`)).rows;
    for (const x of L) {
      if (x.tarde) continue;
      const v: DatosNino = { nombre: limpio(x.nombre, 40), edad: null, grado: null, escuela: null, nota: limpio(x.nota, 280) || null, rango: x.edad };
      if (Buffer.byteLength(JSON.stringify(v)) > MAX_NINO) v.nota = v.nota!.slice(0, 200);
      v.resp = x.resp;
      await guardarNinoCita(c, x.id, v);
    }
    if (L.length) await c.query(`update operations set customer_note = null, customer_answers = null, details = details - 'nombre' - 'edad' where kind = 'appointment' and id = any($1::bigint[])`, [L.map((x) => x.id)]);
    return L.length;
  });
}
/* Las notas que se guardaron antes de esta regla (operations.customer_note de Iglesias y de «Para otra persona»): se cifran a su sitio y salen de la operación, por tandas, cada una
   en una sola transacción. Lo hace el barrido porque la llave es de la app. Repetible: lo ya pasado no vuelve a salir (índice operations_insc_por_cifrar_idx, 0820, con esta
   misma condición). La que ya cumplió su plazo se vacía sin copiarla. updated_at no se toca: de él cuelga el plazo de las vencidas. */
export const POR_CIFRAR = `kind = 'enrollment' and ((customer_note is not null and (details->>'rubro' = 'fe' or details->>'for' = 'otro')) or (details->>'rubro' = 'fe' and coalesce(details->>'neutro', '') <> 'true'))`;
async function cifrarNotasViejas(): Promise<number> {
  const DIAS = `make_interval(days => ${cfgSql("ninos_purga_dias")})`;
  return txAcceso({ sistema: "barrido-ninos" }, async (c) => {
    const L = (await c.query<{ id: string; nota: string | null; fe: boolean; tarde: boolean }>(
      `select id::text, customer_note as nota, coalesce(details->>'rubro' = 'fe', false) as fe,
              status in ('done', 'cancelled', 'expired', 'declined') and coalesce(done_at, cancelled_at, updated_at) < now() - ${DIAS} as tarde
         from operations where operations.kind = 'enrollment' and ${POR_CIFRAR} order by operations.id limit ${TANDA} for update skip locked`)).rows;
    for (const x of L) if (x.nota && !x.tarde) await guardarNotaFe(c, x.id, x.nota, x.fe ? "fe" : "otro");
    if (L.length) await c.query(`update operations set customer_note = null, details = case when details->>'rubro' = 'fe' then details || '{"neutro": true}'::jsonb else details end where id = any($1::bigint[])`, [L.map((x) => x.id)]);
    return L.length;
  });
}

/* Ni-1 · Lo privado que la persona escribió en sus inscripciones y citas (los datos de su niño, la nota de otra persona o de su iglesia), abierto para su propio archivo (lib/datos/exportar.ts). */
export async function privadoDe(usuario: string): Promise<Record<string, unknown>[]> {
  const L = (await qAcceso<{ operacion: string; kind: string; reason: string; enc: Buffer }>({ usuario },
    `select o.number as operacion, o.kind, p.reason, p.note_enc as enc from op_private p join operations o on o.id = p.operation_id
      where o.user_id = $1::uuid and o.kind in ('enrollment', 'appointment') and p.reason in ('nino', 'fe', 'otro') and p.note_enc is not null order by o.id`, [usuario])).rows;
  return L.map((f) => {
    const n = f.reason === "nino" ? datosDe(f.enc) : null, cita = f.reason === "otro" && f.kind === "appointment", t0 = descifrar(f.enc), t = cita && t0 ? (JSON.parse(t0) as NotaPedida).t : t0;
    return { operacion: f.operacion, de: n ? "nino" : "nota", nombre: n?.nombre ?? null, edad: n?.edad ?? n?.rango ?? null, grado: n?.grado ?? null, escuela: n?.escuela ?? null, nota: n ? n.nota : t, ...(n?.pide ? { nota_pedida: n.pide.t } : {}), respuestas: n?.resp ?? null };
  });
}
