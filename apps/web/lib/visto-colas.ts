import "server-only";
import type { PoolClient } from "pg";
type Bi = { es: string; en: string };

/* Seguridad · S-141 · Lo que miraba quien decide un caso en Colas (la ayuda, la renta y lo escrito a mano: su versión vive en escrito-a-mano.ts). La pantalla manda la versión que enseñó y el servidor, con la fila bloqueada, la compara:
   si cambió, no se decide nada y se vuelve a mirar. Guardián colasDecideLoQueVio. */
export const VISTO_AYUDA_SQL = (h: string) => `extract(epoch from ${h}.updated_at)::text`;
export const VISTO_RENTA_SQL = (r: string) => `md5(jsonb_build_array(${r}.status, ${r}.due_on, ${r}.said_at, ${r}.said_photo, ${r}.said_miles, ${r}.not_back_at, ${r}.review_at, ${r}.received_on, ${r}.hold_lost_at, ${r}.late_status, ${r}.late_days, ${r}.late_asked_cents, ${r}.late_cents, ${r}.gap_cents, ${r}.gap_decided_cents, ${r}.damage_status, ${r}.damage_cents, ${r}.damage_note, ${r}.damage_photo, ${r}.damage_decided_cents)::text)`;
export const AYUDA_CAMBIO: Bi = { es: "Esta solicitud cambió mientras la mirabas. No se decidió nada: vuelve a abrirla y revisa lo nuevo.", en: "This request changed while you were looking at it. Nothing was decided: open it again and check what is new." };
export const RENTA_CAMBIO: Bi = { es: "Esta renta cambió mientras la mirabas. No se decidió nada: vuelve a abrirla y revisa lo nuevo.", en: "This rental changed while you were looking at it. Nothing was decided: open it again and check what is new." };
export const ESCRITO_CAMBIO: Bi = { es: "El negocio cambió esto mientras lo mirabas. No se decidió nada: vuelve a abrirlo y revisa lo nuevo.", en: "The business changed this while you were looking at it. Nothing was decided: open it again and check what is new." };
/* Entre anotar el dinero y cerrar el caso, la persona la amplió: lo del dinero ya está, pero lo nuevo no se cierra con una respuesta a lo de antes. */
export const AYUDA_AMPLIADA: Bi = { es: "El cliente amplió su solicitud mientras la resolvías. Lo que decidiste sobre el dinero ya quedó hecho; el caso sigue abierto: vuelve a abrirlo y contesta lo nuevo.", en: "The customer added to their request while you were resolving it. What you decided about the money is already done; the case stays open: open it again and answer what is new." };

/* Dentro de la transacción que decide, con el caso de la cola ya tomado. Los cobros, la operación y la solicitud, en ese orden: el de quien la amplía (la operación y la solicitud) y el de
   quien cierra una cita. Quien termina una devolución los toma al revés (la solicitud primero): por eso aquí la solicitud no se espera; si está ocupada, se suelta todo y se repite (sinTrabarse). */
export async function tomarSolicitud(c: PoolClient, x: { op: string | null; ayuda: string; visto: unknown }): Promise<{ cambio: true } | { cambio: false; ampliada: string | null }> {
  await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [x.op]);
  await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
  const h = (await c.query<{ visto: string; ampliada: string | null }>(`select ${VISTO_AYUDA_SQL("h")} as visto, h.widened_at::text as ampliada from help_requests h where h.id = $1::bigint for update nowait`, [x.ayuda])).rows[0];
  return h && typeof x.visto === "string" && x.visto === h.visto ? { cambio: false, ampliada: h.ampliada } : { cambio: true };
}
/* Repite la transacción entera (nada de fuera de la base ocurre dentro) si la solicitud estaba ocupada: 55P03, y 40P01 por si otro camino se cruza. */
export async function sinTrabarse<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await f(); } catch (e) {
      const k = (e as { code?: string })?.code;
      if (i >= 8 || (k !== "55P03" && k !== "40P01")) throw e;
      await new Promise((r) => setTimeout(r, 60 + 40 * i));
    }
  }
}
