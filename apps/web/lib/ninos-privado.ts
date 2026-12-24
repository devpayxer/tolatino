import "server-only";
import { cfgSql } from "./config";
import type { PoolClient } from "pg";
import { cifrar, descifrar } from "./cifrado";
import { qAcceso, txAcceso } from "./acceso-db";
import { soloLectura } from "./vista-equipo";

/* Los datos de un niño en una inscripción (Fase 4 · 4eb · fase4-edu-ninos-deporte.md §3, Preguntas #6). ÚNICO lugar que los toca
   (guardián ninosNotaCifrada): op_private con motivo 'nino' y todo cifrado (AES-256-GCM, lib/cifrado.ts).
   - Lo que se guarda: nombre de pila, edad en años o grado, la escuela solo si el programa los recoge ahí, y una nota corta.
   - Lo que NUNCA: fecha de nacimiento, fotos, acta, vacunas, alergias, medicinas, diagnósticos, Medicaid ni la lista de quién puede
     recogerlo (eso se entrega en persona). El servidor rechaza una nota que parezca una fecha de nacimiento o un número de seguro
     social, y la hoja dice «No escribas datos médicos aquí».
   - Quién lo ve: el papá o la mamá que inscribió y el panel de ese negocio. Nunca en avisos, búsqueda, analítica ni El Compa.
   - Se borra a los ninos_purga_dias de su final: cuál es el final de cada una, abajo (barrido: purgarNinos). */
export type DatosNino = { nombre: string; edad: number | null; grado: string | null; escuela: string | null; nota: string | null };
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

/* Leer: solo quien inscribió o un miembro activo del negocio de esa inscripción (lo comprueba la consulta, no quien llama). */
export async function leerNino(operacion: string, quien: { usuario: string } | { negocio: string } | { cola: string; equipo: string }): Promise<DatosNino | null> {
  // { cola }: To'Latino desde un caso abierto de «Cuidado de niños» de esa misma inscripción (lo comprueba la consulta), por la persona del equipo que lo abre.
  const por = "usuario" in quien ? `o.user_id = $2::uuid` : "negocio" in quien ? `o.business_id = $2`
    : `exists (select 1 from queue_items q join help_requests h on h.id = entero_o_nulo(q.subject_id) where q.id = $2::bigint and q.queue = 'cuidado' and q.status = 'open' and h.operation_id = o.id)`;
  // E5 (BM) · Y la base lo vuelve a exigir (RLS de op_private): la persona, el negocio o el equipo, declarados.
  const r = (await qAcceso<{ enc: Buffer | null }>("usuario" in quien ? { usuario: quien.usuario } : "negocio" in quien ? { negocio: quien.negocio } : { equipo: quien.equipo },
    `select p.note_enc as enc from op_private p join operations o on o.id = p.operation_id where p.operation_id = $1::bigint and p.reason = 'nino' and ${por}`,
    [operacion, "usuario" in quien ? quien.usuario : "negocio" in quien ? quien.negocio : quien.cola])).rows[0];
  // 9n-23 · En la vista del equipo (solo lectura) no se abre: el Super Admin no muestra los datos del niño (solo desde un caso abierto de Cuidado).
  const t = r && !soloLectura() ? descifrar(r.enc) : null;
  if (!t) return null;
  try { return JSON.parse(t) as DatosNino; } catch { return null; }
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
  return n;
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
