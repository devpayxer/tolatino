import "server-only";
import { db } from "./db";

/* HGR-64 (27 dic) · Lo que el cliente aprobó en una cita, para quien la atiende: solo el nombre de cada trabajo, en su orden. Ni precios, ni piezas, ni horas, ni lo que dijo que no: aquí no
   se lee ninguna columna de dinero (guardián misCitasSoloLoMio). Lo usa «Mis citas» (lib/citas-quien.ts), que ya comprobó que la cita es suya. */
export async function trabajoAprobado(opId: string): Promise<{ es: string; en: string }[]> {
  const r = await db().query<{ es: string; en: string }>(
    `select l.title->>'es' as es, coalesce(nullif(l.title->>'en', ''), l.title->>'es') as en from estimate_lines l join estimates e on e.id = l.estimate_id
      where l.operation_id = $1::bigint and l.decision = 'ok' and (l.is_extra or e.status <> 'superseded') order by l.is_extra, l.sort, l.id`, [opId]);
  return r.rows;
}
