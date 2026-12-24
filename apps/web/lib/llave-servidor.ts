import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";

/* Seguridad · S-65 · La llave de un cobro, un pedido o una devolución la da y la guarda el servidor (action_keys, 1170).
   - darLlave: la abierta de esa persona, clase y sobre qué (la misma al recargar, al volver y en otro teléfono suyo); o, si lo último se hizo y todavía no lo vio, lo que hizo.
   - llaveCambiada: en la transacción del motor, justo después de mirar si la operación ya nació: toma la fila y dice si esa llave ya se cambió por otra.
   - cerrarLlave: en la MISMA transacción que hace la operación.
   Una llave que no está en la tabla (una versión anterior de la app manda la suya) se acepta: la operación la sigue guardando única por persona.
   Guardián reintentoNoRepite. De punta a punta: pruebas/e2e/llave-del-servidor.cjs. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, SOBRE = /^[A-Za-z0-9:_-]{1,120}$/;
const VER_DIAS = 7, TOPE_DIA = 500;

/* La clase → a dónde lleva «Ver lo que pediste» (null: se ve en la misma pantalla). */
const VER = {
  comida: "/pedido/", mercado: "/mercado/", apartado: "/apartado/", pieza: "/apartado/", renta: "/renta/", plan: "/plan/", mandao: "/mandao?n=", viaje: "/viaje/", fiesta: "/fiesta/", cita: "/cita/", noche: "/noche/",
  evento_privado: "/privado/", inscripcion: "/insc/", renta_dia: null, viaje_precio: null, evento_privado_ok: null,
  devolucion_tx: null, devolucion_pedido: null, devolucion_caso: null, devolucion_tramo: null, cancelar_envio: null, ajuste_rep: null, reclamo_rep: null, patrocinio: null, patrocinio_evento: null,
} as const;
export type ClaseLlave = keyof typeof VER;
export type Hecho = { numero: string | null; cuando: string; ver: string | null };
export type Dada = { ok: true; clave: string; hecho: null } | { ok: true; clave: null; hecho: Hecho } | { ok: false; msg: Bi };
/* no: la llave que se deja (la respuesta fue un «no», o cambió lo que se manda) · otro: la persona ya vio lo que hizo y quiere hacer otro. */
export type Como = { no?: string; otro?: true } | null;

export const LLAVE_CAMBIO: Bi = { es: "Este intento se cambió por otro en otra pantalla. Actualiza y vuelve a intentarlo.", en: "This attempt was replaced by another one on another screen. Refresh and try again." };

/* Lo hecho sigue en pie: una operación cancelada o una devolución que no salió no se enseña como hecha. */
async function enPie(c: Q, persona: string, x: { id: string; ref: string | null }): Promise<boolean> {
  const [tabla, id] = (x.ref ?? "").split(":");
  if (tabla === "refunds") return !!(await c.query(`select 1 from refunds where id = $1::bigint and status <> 'failed'`, [id])).rowCount;
  if (tabla === "leg_charge_refunds") return !!(await c.query(`select 1 from leg_charge_refunds where id = $1::bigint and status not in ('failed', 'rejected')`, [id])).rowCount;
  const o = (await c.query<{ st: string }>(`select status as st from operations where user_id = $1::uuid and client_key = $2::uuid`, [persona, x.id])).rows[0];
  return !o || !["cancelled", "declined", "expired"].includes(o.st);
}
/* «Un día más» puede esperar al banco fuera de la transacción: mientras espera, su llave no se cambia. */
const enCamino = async (c: Q, clave: string) => !!(await c.query(`select 1 from offsession_charges where kind = 'renta' and detail->>'toque' = $1 and status = 'pending'`, [clave])).rowCount;

export async function darLlave(persona: string, clase: string, sobre: string, como: Como = null): Promise<Dada> {
  if (!Object.hasOwn(VER, clase) || !SOBRE.test(String(sobre)) || (como?.no !== undefined && !UUID.test(String(como.no)))) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const k = clase as ClaseLlave, D = [persona, k, sobre];
  return tx(async (c): Promise<Dada> => {
    await ponerAcceso(c, { usuario: persona });
    if (como?.no) {
      // Espera a quien la tenga en uso: si la operación entró, abajo se enseña; si no, esta llave ya no sirve en ningún motor.
      const v = (await c.query<{ st: string }>(`select status as st from action_keys where id = $4::uuid and user_id = $1::uuid and kind = $2 and subject = $3 for update`, [...D, como.no])).rows[0];
      if (v?.st === "open" && !(k === "renta_dia" && (await enCamino(c, como.no)))) await c.query(`update action_keys set status = 'no' where id = $1::uuid and status = 'open'`, [como.no]);
    }
    if (como?.otro) await c.query(`update action_keys set seen_at = now() where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'done' and seen_at is null`, D);
    const H = (await c.query<{ id: string; numero: string | null; ref: string | null; cuando: string }>(
      `select id::text, result as numero, ref, closed_at as cuando from action_keys where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'done' and seen_at is null and closed_at > now() - make_interval(days => $4::int)
        order by closed_at desc limit 20`, [...D, VER_DIAS])).rows;
    for (const h of H) {
      const ver = VER[k];
      if (await enPie(c, persona, h)) return { ok: true, clave: null, hecho: { numero: h.numero, cuando: new Date(h.cuando).toISOString(), ver: ver && h.numero ? ver + encodeURIComponent(h.numero) : null } };
      await c.query(`update action_keys set seen_at = now() where id = $1::uuid and seen_at is null`, [h.id]);
    }
    const abierta = async () => (await c.query<{ id: string }>(`select id::text from action_keys where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'open'`, D)).rows[0]?.id;
    const ya = await abierta();
    if (ya) return { ok: true, clave: ya, hecho: null };
    if ((await c.query(`select 1 from action_keys where user_id = $1::uuid and opened_at > now() - interval '1 day' limit $2`, [persona, TOPE_DIA])).rowCount === TOPE_DIA)
      return { ok: false, msg: { es: "Demasiados intentos hoy. Vuelve a intentarlo mañana.", en: "Too many attempts today. Try again tomorrow." } };
    const nueva = (await c.query<{ id: string }>(`insert into action_keys (user_id, kind, subject) values ($1::uuid, $2, $3) on conflict (user_id, kind, subject) where status = 'open' do nothing returning id::text`, D)).rows[0]?.id ?? (await abierta());
    return nueva ? { ok: true, clave: nueva, hecho: null } : { ok: false, msg: LLAVE_CAMBIO };
  });
}

/* Dentro de la transacción del motor, después de «ya nació»: la fila queda tomada hasta el commit. Devuelve el mensaje si la llave se cambió por otra; null si sirve o si no es de aquí. */
export async function llaveCambiada(c: Q, persona: string, clave: string): Promise<Bi | null> {
  if (!UUID.test(String(clave))) return null;
  return (await c.query<{ st: string }>(`select status as st from action_keys where id = $1::uuid and user_id = $2::uuid for update`, [clave, persona])).rows[0]?.st === "no" ? LLAVE_CAMBIO : null;
}

/* La cierra con lo que se hizo, con el cliente de la transacción que lo hace: entran juntos o ninguno. */
export async function cerrarLlave(c: Q, persona: string | null, clave: string, x: { numero?: string | null; ref?: string } = {}): Promise<void> {
  if (!persona || !UUID.test(String(clave))) return;
  await c.query(`update action_keys set status = 'done', result = $3, ref = $4 where id = $1::uuid and user_id = $2::uuid and status = 'open'`, [clave, persona, x.numero ?? null, x.ref ?? null]);
}

/* Las devoluciones llevan su llave dentro de la suya («adm-», «neg-», «tk-», «dev-» y la llave). */
export const llaveDentro = (idem: string): string => /^(?:adm|neg|tk|dev)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-|$)/i.exec(idem)?.[1] ?? "";

/* La pantalla recibió la respuesta. antes: otra pantalla de la misma persona ya la había enseñado. */
export async function llaveVista(persona: string, clave: string): Promise<{ antes: boolean }> {
  if (!UUID.test(String(clave))) return { antes: false };
  const u = await db().query(`update action_keys set seen_at = now() where id = $1::uuid and user_id = $2::uuid and status = 'done' and seen_at is null`, [clave, persona]);
  if (u.rowCount) return { antes: false };
  return { antes: !!(await db().query(`select 1 from action_keys where id = $1::uuid and user_id = $2::uuid and status = 'done'`, [clave, persona])).rowCount };
}

/* El barrido: las de hace más de 30 días, de a 5 000 por vuelta. */
export async function purgarLlaves(): Promise<number> {
  return (await db().query(`delete from action_keys where id in (select id from action_keys where opened_at < now() - interval '30 days' and coalesce(closed_at, opened_at) < now() - interval '30 days' order by opened_at, id limit 5000)`)).rowCount ?? 0;
}
