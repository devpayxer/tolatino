import type { PoolClient } from "pg";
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
