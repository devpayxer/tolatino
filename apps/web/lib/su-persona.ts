import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { uuidONulo } from "./llave-sql";

/* 30 nov (LAUNCH 9b «Fusión 0256: lo que queda», (1); la DECISIÓN TOMADA de REVISION) · Ningún miembro del equipo actúa sobre su propia persona: su
   cuenta, sus fusionadas en cadena y la cuenta en que terminó. Dos cuentas son de la misma persona si cuenta_que_queda (0246) de las dos es la misma
   (la misma cuenta, también). Una cuenta del equipo no se fusiona, pero quien entró al equipo después de que le juntaran una cuenta tiene otra cuenta
   suya: las reglas de «lo propio» del equipo (decidir su apelación, sancionarse, ajustar sus puntos, monedas o rango, su Tabla, su 360°, un reporte
   o un cambio sensible sobre sí, su reclamo, su sanción de repartidor, devolverse dinero) comparaban solo la misma cuenta o nada. Cada sitio lo
   pregunta aquí (o con la misma comparación dentro de su consulta) antes de tocar nada, con la forma exacta `if (await esSuPersona(…)) return …`, y
   lo dice con su mensaje ES/EN; la base lo vuelve a exigir donde ya tenía la regla (0258: appeals_antes, pts_ajustar, mon_ajustar, pts_piso y
   tabla_excluir). `uids`: las cuentas que el caso toca (quien pide, quien queda, el dueño de hoy, el nuevo…); basta una de su persona. Sin atajo por
   la misma cuenta: la comparación es siempre la de la base. Guardián equipoNoActuaSobreSuPersona. */
export async function esSuPersona(c: Pick<PoolClient, "query">, staffId: string, ...uids: (string | null | undefined)[]): Promise<boolean> {
  const a = uuidONulo(staffId), b = uids.map((x) => uuidONulo(x)).filter((x): x is string => !!x);
  if (!a || !b.length) return false;
  return !!(await c.query<{ s: boolean | null }>(
    `select cuenta_que_queda($1::uuid) = any (array(select cuenta_que_queda(x) from unnest($2::uuid[]) x)) as s`, [a, b])).rows[0]?.s;
}

/* 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3); la DECISIÓN TOMADA de REVISION «El dinero hacia tu negocio») · Ningún miembro del equipo
   actúa sobre su propio negocio en el Super Admin: su estado, su dinero, su visibilidad ni lo que publica. Un negocio es suyo si su persona (la misma
   comparación de esSuPersona: cuenta_que_queda) es la dueña o es miembro activo con algo del panel en sus manos (kind 'owner' o alguna parte del panel);
   el acceso que To'Latino le quitó no lo saca. La regla vive en la base (es_su_negocio, 0260) y aquí solo se pregunta, con la forma exacta
   `if (await esSuNegocio(…)) return …` antes de escribir, o como el valor de una pantalla («suyo: await esSuNegocio(…)»). `negocios`: los del caso
   (el negocio, el otro de una fusión…); basta uno suyo. Guardián equipoNoActuaSobreSuNegocio. */
const NEGOCIO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export async function esSuNegocio(c: Pick<PoolClient, "query">, staffId: string, ...negocios: (string | null | undefined)[]): Promise<boolean> {
  const a = uuidONulo(staffId), b = negocios.flatMap((x) => (x && x.length <= 120 && NEGOCIO.test(x) ? [x] : []));
  if (!a || !b.length) return false;
  return !!(await c.query<{ s: boolean | null }>(`select es_su_negocio($1::uuid, $2::text[]) as s`, [a, b])).rows[0]?.s;
}

/* S-72 (1247) · Ni sobre los boletos que vendió esa persona cuando el negocio era suyo, aunque ya no sea de nadie suyo: es su dinero. `ops`: las órdenes del caso. */
export async function vendioEsosBoletos(c: Pick<PoolClient, "query">, staffId: string, ...ops: (string | null | undefined)[]): Promise<boolean> {
  const a = uuidONulo(staffId), b = ops.filter((x): x is string => /^\d{1,18}$/.test(x ?? ""));
  if (!a || !b.length) return false;
  return !!(await c.query<{ s: boolean | null }>(`select bool_or(v.uid = cuenta_que_queda($1::uuid)) as s from unnest($2::bigint[]) x cross join lateral evt_venta_dueno(x) v`, [a, b])).rows[0]?.s;
}

/* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Los negocios de su persona, UNA vez por página: la misma regla que es_su_negocio (es_su_negocio =
   negocios && sus_negocios(staff)), leída de la base sin atajos; la pantalla compara cada fila en memoria («suyo: mios.has(x.negocio)») y no ofrece lo que
   el servidor rechaza. Solo para mostrar: cada acción vuelve a preguntar con esSuNegocio antes de escribir. Guardián equipoNoActuaSobreSuNegocio. */
export async function susNegocios(c: Pick<PoolClient, "query">, staffId: string): Promise<Set<string>> {
  const a = uuidONulo(staffId);
  if (!a) return new Set();
  return new Set((await c.query<{ n: string[] | null }>(`select sus_negocios($1::uuid) as n`, [a])).rows[0]?.n ?? []);
}

/* 30 nov (revisión de Fable de 33cd4d9, P1 y P2) · «Soltar» lo suyo que tenía a su nombre: la última nota de esa alerta del dinero (o de esa diferencia de la
   conciliación) es un «Me hago cargo» de ESTA cuenta del equipo. Solo deja «Reabrir» (que la vuelve a dejar sin dueño) aunque el dinero sea de un negocio
   suyo, como «Soltar» en Colas (M9): nada se decide. La última nota, con el mismo orden que la pantalla (at, id). Guardián equipoNoActuaSobreSuNegocio. */
export async function aSuNombre(c: Pick<PoolClient, "query">, donde: "alerta" | "diferencia", llave: string, staffId: string): Promise<boolean> {
  const a = uuidONulo(staffId);
  if (!a || (donde === "alerta" && !/^\d{1,18}$/.test(String(llave)))) return false;
  const r = await c.query<{ x: boolean | null }>(donde === "alerta"
    ? `select n.action = 'me_hago_cargo' and n.staff_id = $2::uuid as x from money_alert_notes n where n.alert_id = $1::bigint order by n.at desc, n.id desc limit 1`
    : `select n.action = 'me_hago_cargo' and n.staff_id = $2::uuid as x from recon_diff_notes n where n.diff_key = $1::text order by n.at desc, n.id desc limit 1`, [String(llave), a]);
  return r.rows[0]?.x === true;
}

/* De quién es un caso de Colas (caso_partes, 0260): las cuentas y los negocios que toca, según lo que es. «Tomar», «Asignar a…», cada decisión y la
   ficha del caso preguntan con ellas por esSuPersona y esSuNegocio (no se toma ni se asigna a quien es el caso). «desconocido»: un tipo de caso que
   caso_partes no conoce; falla cerrado (nadie lo decide ni lo toma hasta que tenga su rama). */
export async function partesDelCaso(c: PoolClient | null, staff: string, casoId: string): Promise<{ cuentas: string[]; negocios: string[]; desconocido: boolean }> {
  if (!/^\d{1,18}$/.test(String(casoId))) return { cuentas: [], negocios: [], desconocido: true };
  // Seguridad · S-02 · caso_partes (0455) responde solo al equipo o al sistema declarados: la persona del equipo, en la transacción de quien llama
  // (c) o en una propia.
  type P = { cuentas: string[] | null; negocios: string[] | null; desconocido: boolean | null };
  const sql = `select cuentas::text[] as cuentas, negocios, desconocido from caso_partes($1::bigint)`;
  if (c) await ponerAcceso(c, { equipo: staff });
  const r = (await (c ? c.query<P>(sql, [String(casoId)]) : qAcceso<P>({ equipo: staff }, sql, [String(casoId)]))).rows[0];
  return { cuentas: r?.cuentas ?? [], negocios: r?.negocios ?? [], desconocido: r?.desconocido !== false };
}
