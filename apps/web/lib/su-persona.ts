import type { PoolClient } from "pg";
import { uuidONulo } from "./llave-sql";

/* 30 nov (LAUNCH 9b «Fusión 0256: lo que queda», (1); la DECISIÓN TOMADA de REVISION) · Ningún miembro del equipo actúa sobre su propia persona: su
   cuenta, sus fusionadas en cadena y la cuenta en que terminó. Dos cuentas son de la misma persona si cuenta_que_queda (0246) de las dos es la misma
   (la misma cuenta, también). Una cuenta del equipo no se fusiona, pero quien entró al equipo después de que le juntaran una cuenta tiene otra cuenta
   suya: las reglas de «lo propio» del equipo (decidir su apelación, sancionarse, ajustar sus puntos, monedas o rango, su Tabla, su 360°, un reporte
   sobre sí) comparaban solo la misma cuenta. Cada sitio lo pregunta aquí (o con la misma comparación dentro de su consulta) antes de tocar nada y lo
   dice con su mensaje ES/EN; la base lo vuelve a exigir donde ya tenía la regla (0258: appeals_antes, pts_ajustar, mon_ajustar, pts_piso y
   tabla_excluir). Guardián equipoNoActuaSobreSuPersona. */
export async function esSuPersona(c: Pick<PoolClient, "query">, staffId: string, uid: string | null | undefined): Promise<boolean> {
  const a = uuidONulo(staffId), b = uuidONulo(uid);
  if (!a || !b) return false;
  return !!(await c.query<{ s: boolean | null }>(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s`, [a, b])).rows[0]?.s;
}
