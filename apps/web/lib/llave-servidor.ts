import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { tx } from "./db";
import { usd } from "./dinero-comun";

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
  evento_privado: "/privado/", puesto: "/puesto/apartado/", inscripcion: "/insc/", renta_dia: null, viaje_precio: null, evento_privado_ok: null,
  devolucion_tx: null, devolucion_pedido: null, devolucion_caso: null, devolucion_tramo: null, devolucion_drive: null, cancelar_envio: null, ajuste_rep: null, reclamo_rep: null, patrocinio: null, patrocinio_evento: null, propina_despues: null,
} as const;
export type ClaseLlave = keyof typeof VER;
export type Hecho = { numero: string | null; cuando: string; ver: string | null };
/* tz: la zona de quien pide, para decirle a qué hora lo hizo. */
export type Dada = { ok: true; tz: string; clave: string; hecho: null } | { ok: true; tz: string; clave: null; hecho: Hecho } | { ok: false; msg: Bi };
/* no: la llave que se deja (la respuesta fue un «no», o cambió lo que se manda) · otro: la persona ya vio lo que hizo y quiere hacer otro. */
export type Como = { no?: string; otro?: true } | null;

export const LLAVE_CAMBIO: Bi = { es: "Este intento se cambió por otro en otra pantalla. Actualiza y vuelve a intentarlo.", en: "This attempt was replaced by another one on another screen. Refresh and try again." };

/* Lo hecho sigue en pie: una operación cancelada o una devolución que no salió no se enseña como hecha. */
async function enPie(c: Q, persona: string, x: { id: string; ref: string | null }): Promise<boolean> {
  const [tabla, id] = (x.ref ?? "").split(":");
  if (tabla === "refunds") return !!(await c.query(`select 1 from refunds where id = $1::bigint and status <> 'failed'`, [id])).rowCount;
  if (tabla === "leg_charge_refunds") return !!(await c.query(`select 1 from leg_charge_refunds where id = $1::bigint and status not in ('failed', 'rejected')`, [id])).rowCount;
  if (tabla === "payments") return !!(await c.query(`select 1 from payments where id = $1::bigint and user_id = $2::uuid and status not in ('failed', 'released')`, [id, persona])).rowCount;
  if (tabla === "puesto_apartados") return !!(await c.query(`select 1 from puesto_apartados where id = $1::bigint and estado not in ('cancelado', 'vencido')`, [id])).rowCount;
  const o = (await c.query<{ st: string }>(`select status as st from operations where user_id = $1::uuid and client_key = $2::uuid`, [persona, x.id])).rows[0];
  return !o || !["cancelled", "declined", "expired"].includes(o.st);
}
/* «Un día más» puede esperar al banco fuera de la transacción: mientras espera, su llave no se cambia. */
const enCamino = async (c: Q, clave: string) => !!(await c.query(`select 1 from offsession_charges where kind = 'renta' and detail->>'toque' = $1 and status = 'pending'`, [clave])).rowCount;
/* El banco está verificando (o ya verificó) un cobro con esta llave: la confirmación vuelve con la misma, así que no se cambia. Tampoco con un intento con tarjeta que no terminó en un «no»
   (ADM-50): con otra llave sería otro pago, nadie preguntaría por el anterior y podrían quedar dos retenciones. */
const conElBanco = async (c: Q, persona: string, clave: string) => !!(await c.query(
  `select 1 from payment_actions where user_id = $1::uuid and status in ('pendiente', 'verificada') and position(lower($2::text) in lower(base_idem)) > 0
   union all select 1 from card_attempts where user_id = $1::uuid and status not in ('no', 'soltado') and position(lower($2::text) in lower(base_idem)) > 0 limit 1`, [persona, clave])).rowCount;

export async function darLlave(persona: string, clase: string, sobre: string, como: Como = null): Promise<Dada> {
  if (!Object.hasOwn(VER, clase) || !SOBRE.test(String(sobre)) || (como?.no !== undefined && !UUID.test(String(como.no)))) return { ok: false, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const k = clase as ClaseLlave, D = [persona, k, sobre];
  return tx(async (c): Promise<Dada> => {
    await ponerAcceso(c, { usuario: persona });
    const tz = (await c.query<{ tz: string }>(`select zona_persona($1::uuid) as tz`, [persona])).rows[0]!.tz;
    if (como?.no) {
      // Espera a quien la tenga en uso: si la operación entró, abajo se enseña; si no, esta llave ya no sirve en ningún motor.
      const v = (await c.query<{ st: string }>(`select status as st from action_keys where id = $4::uuid and user_id = $1::uuid and kind = $2 and subject = $3 for update`, [...D, como.no])).rows[0];
      if (v?.st === "open" && !(k === "renta_dia" && (await enCamino(c, como.no))) && !(await conElBanco(c, persona, como.no))) await c.query(`update action_keys set status = 'no' where id = $1::uuid and status = 'open'`, [como.no]);
    }
    if (como?.otro) await c.query(`update action_keys set seen_at = now() where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'done' and seen_at is null`, D);
    const H = (await c.query<{ id: string; numero: string | null; ref: string | null; cuando: string }>(
      `select id::text, result as numero, ref, closed_at as cuando from action_keys where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'done' and seen_at is null and closed_at > now() - make_interval(days => $4::int)
        order by closed_at desc limit 20`, [...D, VER_DIAS])).rows;
    for (const h of H) {
      const ver = VER[k];
      if (await enPie(c, persona, h)) return { ok: true, tz, clave: null, hecho: { numero: h.numero, cuando: new Date(h.cuando).toISOString(), ver: ver && h.numero ? ver + encodeURIComponent(h.numero) : null } };
      await c.query(`update action_keys set seen_at = now() where id = $1::uuid and seen_at is null`, [h.id]);
    }
    const abierta = async () => (await c.query<{ id: string }>(`select id::text from action_keys where user_id = $1::uuid and kind = $2 and subject = $3 and status = 'open'`, D)).rows[0]?.id;
    const ya = await abierta();
    if (ya) return { ok: true, tz, clave: ya, hecho: null };
    if ((await c.query(`select 1 from action_keys where user_id = $1::uuid and opened_at > now() - interval '1 day' limit $2`, [persona, TOPE_DIA])).rowCount === TOPE_DIA)
      return { ok: false, msg: { es: "Demasiados intentos hoy. Vuelve a intentarlo mañana.", en: "Too many attempts today. Try again tomorrow." } };
    const nueva = (await c.query<{ id: string }>(`insert into action_keys (user_id, kind, subject) values ($1::uuid, $2, $3) on conflict (user_id, kind, subject) where status = 'open' do nothing returning id::text`, D)).rows[0]?.id ?? (await abierta());
    return nueva ? { ok: true, tz, clave: nueva, hecho: null } : { ok: false, msg: LLAVE_CAMBIO };
  });
}

/* El motor declaró a esta persona, al equipo o al sistema: si no, se para (42501). Con RLS su llave no se vería y pasaría por una que no es de aquí. */
const deQuien = (c: PoolClient, persona: string) => c.query(`select acceso_exigir_persona($1::uuid, 'la llave de un cobro')`, [persona]);

/* Dentro de la transacción del motor, después de «ya nació»: la fila queda tomada hasta el commit. Devuelve el mensaje si la llave se cambió por otra o es de otra cosa (otra clase, otro
   sobre qué); null si sirve o si no es de aquí. sobre null: quien llama no lo tiene (lo miró antes el que sí). */
export async function llaveCambiada(c: PoolClient, persona: string, clave: string, clase: ClaseLlave, sobre: string | null): Promise<Bi | null> {
  if (!UUID.test(String(clave))) return null;
  await deQuien(c, persona);
  const v = (await c.query<{ st: string; k: string; q: string }>(`select status as st, kind as k, subject as q from action_keys where id = $1::uuid and user_id = $2::uuid for update`, [clave, persona])).rows[0];
  return v && (v.st === "no" || v.k !== clase || (sobre !== null && v.q !== sobre)) ? LLAVE_CAMBIO : null;
}

/* Después de llaveCambiada: esta llave ya hizo lo suyo (con qué número y qué monto). Quien no guarda la llave en su operación contesta con esto y no vuelve a ejecutar. */
export async function llaveHecha(c: PoolClient, persona: string, clave: string): Promise<{ numero: string | null; monto: number | null } | null> {
  if (!UUID.test(String(clave))) return null;
  await deQuien(c, persona);
  return (await c.query<{ numero: string | null; monto: number | null }>(`select result as numero, amount_cents as monto from action_keys where id = $1::uuid and user_id = $2::uuid and status = 'done'`, [clave, persona])).rows[0] ?? null;
}
/* La misma llave con otro monto: nunca «listo». Dice lo que ya salió con ella. */
export const otroMonto = (hecho: number): Bi => {
  const m = usd(hecho);
  return { es: `Con este envío ya se devolvieron ${m}. No se devolvió nada más: actualiza la pantalla antes de hacer otra.`, en: `This request already refunded ${m}. Nothing else was refunded: refresh the screen before making another.` };
};

/* La misma llave con otro monto, y lo que se mandó con ella lo rechazó entero la pasarela: no se devolvió nada, y se dice así. */
export const NO_SALIO: Bi = { es: "Lo que mandaste antes desde aquí no salió: no se devolvió nada. Toca otra vez para mandar el monto nuevo.", en: "What you sent from here before did not go through: nothing was refunded. Tap again to send the new amount." };

/* La cierra con lo que se hizo, con el cliente de la transacción que lo hace: entran juntos o ninguno. monto: el total que la persona mandó. */
export async function cerrarLlave(c: PoolClient, persona: string | null, clave: string, clase: ClaseLlave, sobre: string | null, x: { numero?: string | null; ref?: string; monto?: number } = {}): Promise<void> {
  if (!persona || !UUID.test(String(clave))) return;
  await deQuien(c, persona);
  await c.query(`update action_keys set status = 'done', result = $3, ref = $4, amount_cents = $7::int where id = $1::uuid and user_id = $2::uuid and status = 'open' and kind = $5 and ($6::text is null or subject = $6)`,
    [clave, persona, x.numero ?? null, x.ref ?? null, clase, sobre, x.monto ?? null]);
}

/* Las devoluciones llevan su llave dentro de la suya, y con ella su clase: «adm-» (Transacciones), «neg-» (el panel), «tk-» (Soporte), «dev-» (un tramo; con «-c», al cancelar el envío), «drive-ayuda-» (por culpa de DoorDash). */
export function llaveDentro(idem: string): { clave: string; clase: ClaseLlave } | null {
  const m = /^(adm|neg|tk|dev|drive-ayuda)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(-c)?/i.exec(idem);
  if (!m) return null;
  const clase: ClaseLlave = m[1] === "adm" ? "devolucion_tx" : m[1] === "neg" ? "devolucion_pedido" : m[1] === "tk" ? "devolucion_caso" : m[1] === "drive-ayuda" ? "devolucion_drive" : m[3] ? "cancelar_envio" : "devolucion_tramo";
  return { clave: m[2]!, clase };
}

/* La pantalla recibió la respuesta. antes: otra pantalla de la misma persona ya la había enseñado. */
export async function llaveVista(persona: string, clave: string): Promise<{ antes: boolean }> {
  if (!UUID.test(String(clave))) return { antes: false };
  return tx(async (c) => {
    await ponerAcceso(c, { usuario: persona });
    const u = await c.query(`update action_keys set seen_at = now() where id = $1::uuid and user_id = $2::uuid and status = 'done' and seen_at is null`, [clave, persona]);
    if (u.rowCount) return { antes: false };
    return { antes: !!(await c.query(`select 1 from action_keys where id = $1::uuid and user_id = $2::uuid and status = 'done'`, [clave, persona])).rowCount };
  });
}

/* El barrido: las de hace más de 30 días, de a 5 000 por vuelta. */
export async function purgarLlaves(): Promise<number> {
  return (await qAcceso({ sistema: "purga-llaves" }, `delete from action_keys where id in (select id from action_keys where opened_at < now() - interval '30 days' and coalesce(closed_at, opened_at) < now() - interval '30 days' order by opened_at, id limit 5000)`)).rowCount ?? 0;
}
