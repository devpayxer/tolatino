import "server-only";
import { db } from "./db";
import { FORMAS, type Forma } from "./formas-lugar-comun";

/* Carril PAÍS, paquete E (decisión DI; docs/diseno/plan/interruptores-por-estado.md; 0787) · Rentas con depósito, financiamiento de autos, mesas con depósito, citas a distancia y
   apartado con abonos se abren o se cierran por estado y ciudad. Manda el estado del NEGOCIO (0782). La regla vive en la base:
   · formaAbierta: para enseñar.
   · formaExigir: la puerta de lo nuevo. Va DENTRO de la transacción que crea y antes de retener dinero: su candado deja al cambio del Super Admin esperando, y al revés.
   Lo que ya está en curso no pregunta: termina con las reglas con que nació. */
type Q = { query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[] }> };

export async function formaAbierta(forma: Forma, negocio: string, c?: Q): Promise<boolean> {
  return ((await (c ?? db()).query(`select forma_abierta($1, $2) as ok`, [forma, negocio])).rows[0] as { ok: boolean } | undefined)?.ok === true;
}
export async function formaExigir(c: Q, forma: Forma, negocio: string): Promise<boolean> {
  return ((await c.query(`select forma_exigir($1, $2) as ok`, [forma, negocio])).rows[0] as { ok: boolean } | undefined)?.ok === true;
}
/* Las que hoy están cerradas para un negocio: su panel lo dice donde se encienden. */
export async function formasCerradas(negocio: string): Promise<Forma[]> {
  return (await db().query<{ f: Forma }>(`select f from unnest($2::text[]) f where not forma_abierta(f, $1)`, [negocio, FORMAS])).rows.map((x) => x.f);
}
