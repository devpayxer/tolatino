import "server-only";
import type { PoolClient } from "pg";
import { DEL_EQUIPO, fecha } from "./exportar";

/* 23 dic (S-73) · El archivo con los datos de una persona, cuando lo pide por Soporte: el equipo abre el pedido y el archivo le llega A ELLA (el mismo camino que
   «Descargar mis datos»: lo arma el barrido, le llega el aviso y lo baja con su sesión en Mi cuenta). El equipo no lo recibe ni lo baja.
   Hace falta un caso de Soporte ABIERTO de ESA persona sobre su cuenta. Va en la transacción de la acción (exportarDatos: permiso, ciudad, motivo y auditoría).
   Guardián verComoTapado; prueba ver-como-tapado. */
type R = { ok: true; caso: string } | { ok: false; es: string; en: string };
const no = (es: string, en: string): R => ({ ok: false, es, en });
export async function pedirParaLaPersona(c: PoolClient, x: { persona: string; caso: unknown }): Promise<R> {
  const n = String(x.caso ?? "").trim().toUpperCase();
  if (!/^TK-\d{4,12}$/.test(n)) return no("Escribe el número de su caso de Soporte (TK-…).", "Write the number of their Support case (TK-…).");
  const k = (await c.query<{ number: string }>(
    `select number from support_cases where number = $1 and user_id = $2::uuid and topic = 'cuenta' and business_id is null and status in ('new', 'in_progress', 'waiting', 'reopened') for share`, [n, x.persona])).rows[0];
  if (!k) return no("Ese caso no es de esta persona, no es sobre su cuenta o ya está cerrado.", "That case isn’t this person’s, isn’t about their account or is already closed.");
  await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`export:${x.persona}:`]);
  if ((await c.query(`select 1 from data_exports where user_id = $1::uuid and business_id is null and status in ('pendiente', 'armando', 'listo') and requested_by is null`, [x.persona])).rowCount)
    return no("Ya tiene un archivo pedido: lo ve en Mi cuenta › Privacidad.", "They already have a file requested: they see it in My account › Privacy.");
  // Su propio límite, el mismo plazo que el de la persona: uno cada export_cada_dias, contando solo los que pidió el equipo.
  const otro = (await c.query<{ otro: Date | null }>(
    `select max(e.requested_at) + make_interval(days => cfg_int('export_cada_dias')) as otro from data_exports e
      where e.user_id = $1::uuid and e.business_id is null and e.requested_by is null and e.status <> 'fallo' and ${DEL_EQUIPO("e")}`, [x.persona])).rows[0]?.otro;
  const tz = otro ? await (await import("../zona-servidor")).zonaDePersona(x.persona) : "";
  if (otro && otro.getTime() > Date.now()) return no(`El equipo ya pidió su archivo hace poco: se puede pedir otro el ${fecha(otro, false, tz)}.`, `The team requested their file recently: another can be requested on ${fecha(otro, true, tz)}.`);
  await c.query(`insert into data_exports (user_id, is_test) values ($1::uuid, (select is_test from users where id = $1::uuid))`, [x.persona]);
  await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1::uuid, 'export', null, 'cuenta', 'staff')`, [x.persona]);
  return { ok: true, caso: k.number };
}
