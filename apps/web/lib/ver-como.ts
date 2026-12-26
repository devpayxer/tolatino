import "server-only";
import type { PoolClient } from "pg";
import { vaciaAlEquipo, type Consulta } from "./datos/exportar";
import type { Accion } from "./admin";
import LISTA from "./ver-como.json";

/* 23 dic (S-73) · Lo que el equipo ve con «Ver como» (Usuarios 360° › Privacidad; la acción es verComo de app/admin/acciones-usuarios.ts): de cada parte de lo que
   To'Latino guarda de la persona, cuántos hay, con quién y la fecha. Nunca lo que alguien escribió.
   - La lista (ver-como.json) dice lo que SÍ sale, columna por columna; una parte sin entrada, o que ya no es de esa tabla, sale tapada: solo cuántos hay.
   - Las columnas se piden a la base una por una: lo demás no sale de la base ni viaja a la pantalla.
   - Las consultas entran por paraElEquipo (lib/datos/exportar.ts): lo delicado lo dice esa marca, aquí no hay otra regla.
   - «pide» es el permiso de la matriz (role_permissions) de quien mira: sin él, esa parte sale tapada.
   - El texto de una conversación se lee solo con un caso abierto de esa conversación (Colas, Soporte), con su rastro en la auditoría.
   La exportación que pide la propia persona es otra cosa (lib/datos/exportar.ts) y no pasa por aquí. Guardián verComoTapado; prueba ver-como-tapado. */
export type ParteVista = { k: string; n: number; filas: Record<string, string | number | boolean>[]; tapada: null | "rol" | "privado" };
type Entrada = { tabla: string; pide?: string; ve: string[]; con?: string };
const ENTRADAS = new Map(Object.entries(LISTA as Record<string, unknown>).filter(([k]) => !k.startsWith("$")) as [string, Entrada][]);
/* Partes que no salen en «Ver como», ni la cuenta: decir que las hay ya es un dato de salud. */
const NO_SALEN = new Set((LISTA as { $no?: string[] }).$no ?? []);
const COL = /^[a-z_][a-z0-9_]*$/;
/* Lo de una cuenta fusionada (cuenta-fusionada-1/…) sigue la misma regla que lo de la cuenta. */
const sinCarpeta = (k: string) => k.replace(/^cuenta-fusionada-\d+\//, "");

export async function vistaPrevia(consultas: Consulta[], c: PoolClient, s: { puede: (seccion: string, accion: Accion) => boolean }, filas = 3): Promise<ParteVista[]> {
  const out: ParteVista[] = [];
  /* Con quién es una conversación: solo el nombre. */
  const NOMBRE = (u: string) => `nullif(trim(coalesce(${u}.first_name, '') || ' ' || coalesce(left(${u}.last_name, 1) || '.', '')), '')`;
  const CON: Record<string, string> = {
    // Con un negocio delicado no se dice cuál: lo marca paraElEquipo (lib/datos/exportar.ts, S-36), la única regla; una consulta sin su marca no corre.
    negocio: `(select case when not coalesce(t."__delicada__", true) then b.name end from businesses b where b.id = t.business_id)`,
    negocio_del_hilo: `(select case when not coalesce(t."__delicada__", true) then b.name end from chat_threads h join businesses b on b.id = h.business_id where h.id = t.thread_id)`,
    vecino: `(select ${NOMBRE("o")} from dm_threads h join users o on o.id = case when h.a_user_id = t.sender_user_id then h.b_user_id else h.a_user_id end where h.id = t.thread_id)`,
  };
  for (const q of consultas) {
    if (NO_SALEN.has(sinCarpeta(q.nombre))) continue;
    // nosemgrep: tolatino-sql-con-texto-interpolado — q.sql sale solo de datosDeCuenta (consultas fijas o identificadores del mapa con ident())
    const n = Number((await c.query<{ n: string }>(`select count(*) as n from (${q.sql}) t`, q.args)).rows[0]?.n ?? 0);
    if (!n) continue;
    const e = ENTRADAS.get(sinCarpeta(q.nombre));
    if (!e || e.tabla !== (q.tabla ?? "sanctions") || !e.ve.length || !e.ve.every((x) => COL.test(x) && !q.fuera.has(x))) { out.push({ k: q.nombre, n, filas: [], tapada: "privado" }); continue; }
    if (!(e.pide ?? "usr:ver").split("|").some((x) => { const [seccion, accion] = x.split(":") as [string, Accion]; return s.puede(seccion, accion); })) { out.push({ k: q.nombre, n, filas: [], tapada: "rol" }); continue; }
    const con = e.con ? CON[e.con] : null;
    const cols = [...(con ? [`${con} as con`] : []), ...e.ve.map((x) => (vaciaAlEquipo(q.tabla, x) ? `case when not coalesce(t."__delicada__", true) then t."${x}" end as "${x}"` : `t."${x}"`))].join(", ");
    // nosemgrep: tolatino-sql-con-texto-interpolado — cols sale solo de ver-como.json (nombres revisados con COL) y de CON (fijo)
    const F = (await c.query<Record<string, unknown>>(`select ${cols} from (${q.sql}) t limit ${Math.trunc(filas)}`, q.args)).rows;
    out.push({ k: q.nombre, n, tapada: null, filas: F.map(limpia) });
  }
  return out;
}
/* Solo valores simples: una fecha en ISO; ni objetos ni listas. */
function limpia(f: Record<string, unknown>): ParteVista["filas"][number] {
  const o: ParteVista["filas"][number] = {};
  for (const [k, v] of Object.entries(f)) {
    if (v instanceof Date) o[k] = v.toISOString();
    else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") o[k] = v;
  }
  return o;
}
