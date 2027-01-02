import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { alergiaValida, NOTA_ALERGIA_MAX, type PeticionLeida, type RespuestaAlergia } from "./alergia-comun";
import { db, txAuditada } from "./db";
import { NUEVE } from "./dieta";
import { enteroONulo, uuidONulo } from "./llave-sql";
import { notaLinea } from "./nota-linea";
import { soloLectura } from "./vista-equipo";
import { YA_ERA_DE_OTRO } from "./de-quien-sql";

/* C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13; base 0855) · La petición de alergia de un pedido: un dato de salud. ÚNICO archivo de la app que lee o escribe
   operation_allergies (además de exportar, purgar y retener, que van por el mapa de datos). La ven el cliente, quien atiende pedidos en ese negocio y el equipo con un caso abierto;
   nunca el repartidor, DoorDash, un aviso, la reseña ni El Compa (guardián alergiaPrivada). Lo que se registra es que hubo respuesta, nunca la alergia. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type { PeticionLeida, RespuestaAlergia };
export type Peticion = { alergenos: (typeof NUEVE)[number][]; nota: string | null; ajuste: string | null; respuesta: RespuestaAlergia; hecha: string; contestada: string | null; borrada: boolean };
type R = { ok: true } | { ok: false; msg: Bi };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });

/* ── ¿Se puede pedir aquí? ── El interruptor general (menu_completo, por ciudad; sin fila = apagado) y lo que eligió el negocio (sin tocarlo = sí las atiende). */
export async function alergiasDe(negocio: string, c?: Q): Promise<{ on: boolean; atiende: boolean }> {
  const r = (await (c ?? db()).query<{ on: boolean; atiende: boolean }>(
    `select flag_en_ciudad('menu_completo', b.city_id) as on, coalesce(s.alergias, true) as atiende from businesses b left join menu_settings s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return { on: r?.on === true, atiende: r?.on === true && r.atiende };
}
/* El «no» de Pagar, dicho antes de retener la tarjeta (guardarPeticion lo repite dentro de la transacción). null = las atiende. */
export async function noAtiendeAlergias(negocio: string): Promise<Bi | null> { const a = await alergiasDe(negocio); return a.atiende ? null : NO_ATIENDE.msg; }
/* El ajuste del negocio. Lo llama una acción que ya comprobó el permiso de «Lo que vendes», en su transacción (con su auditoría). Las peticiones ya hechas siguen su curso. */
export async function ponerAtiendeAlergias(c: Q, negocio: string, atiende: boolean): Promise<void> {
  await c.query(`insert into menu_settings (business_id, alergias) values ($1, $2) on conflict (business_id) do update set alergias = excluded.alergias, updated_at = now()`, [negocio, atiende]);
}

/* Lo que llega de la pantalla. Sin nada marcado ni escrito no hay petición (null). Un alérgeno desconocido no se ignora: se rechaza, porque callarlo sería perder una alergia. */
export const leerPeticion = (x: unknown) => alergiaValida(x);

/* Guarda la petición, en la transacción del pedido y justo después de insertarlo (en «pending»: un pedido con petición no nace aceptado; la base lo exige). Si no se puede, quien llama
   deshace el pedido y enseña el mensaje: nunca se envía un pedido callando su alergia. */
export async function guardarPeticion(c: PoolClient, x: { opId: string; userId: string; negocio: string; peticion: PeticionLeida }): Promise<R> {
  const a = await alergiasDe(x.negocio, c);
  if (!a.on || !a.atiende) return NO_ATIENDE;
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: x.userId });
  const r = await c.query(
    `insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota)
     select o.id, o.city_id, o.user_id, $4::text[], $5 from operations o where o.id = $1::bigint and o.user_id = $2::uuid and o.business_id = $3`,
    [enteroONulo(x.opId), uuidONulo(x.userId), x.negocio, x.peticion.alergenos.length ? x.peticion.alergenos : null, x.peticion.nota]);
  return r.rowCount ? { ok: true } : no("No se pudo guardar tu petición de alergia. Intenta de nuevo.", "Your allergy request could not be saved. Try again.");
}
const NO_ATIENDE = no("Este negocio no atiende peticiones de alergia. Quita la petición para enviar el pedido, o llámalo antes.", "This business does not take allergy requests. Remove the request to place the order, or call them first.");
/* Lo que la base niega (0855), dicho a la persona; null = otro error (se lanza). */
export function errorAlergia(e: unknown): Bi | null {
  const h = (e as { hint?: string } | null)?.hint;
  return h === "alergia_no_atiende" ? NO_ATIENDE.msg
    : h === "alergia_contestada" || h === "alergia_tarde" ? { es: "Esa petición ya no espera respuesta. Actualiza la pantalla.", en: "That request is no longer waiting for an answer. Refresh the screen." }
    : h === "alergia_sin_contestar" ? CONTESTA
    : h === "alergia_permiso" || h === "alergia_ajena" ? { es: "No puedes contestar esta petición.", en: "You can’t answer this request." }
    : h?.startsWith("alergia_") ? { es: "No se pudo guardar la petición de alergia.", en: "The allergy request could not be saved." } : null;
}

export const CONTESTA: Bi = { es: "Este pedido trae una petición de alergia: ábrelo y contéstala antes de aceptarlo.", en: "This order has an allergy request: open it and answer it before accepting." };
/* «Aceptar solo» no acepta un pedido con petición, y «Aceptar» tampoco mientras no esté contestada. Pregunta por una función que corre como su dueño y dice solo sí o no: así vale aunque
   la transacción no haya declarado quién pide (con la RLS saldría «no hay petición» y se aceptaría). */
export async function exigePersona(c: Q, opId: string): Promise<boolean> {
  const op = enteroONulo(opId);
  if (!op) return true; // sin saber de qué pedido se habla, lo mira una persona
  return (await c.query<{ pide: boolean }>(`select alergia_pide_persona($1::bigint) as pide`, [op])).rows[0]?.pide !== false;
}

/* ── Quién la lee ── persona: quien mira el panel; se comprueba aquí que atiende pedidos en ese negocio, no solo que es del negocio. cities: las del rol (vacío = todas). El
   permiso de ver Soporte y sus ciudades se comprueban aquí, no solo en quien llama. El equipo mirando el panel de un negocio (solo lectura) no la recibe por ahí. */
export type LectorAlergia = { usuario: string } | { negocio: string; persona: string } | { equipo: string; cities: string[] };
const COLS = `a.alergenos, a.nota, a.ajuste, a.respuesta, a.created_at as hecha, a.answered_at as contestada, a.purged_at is not null as borrada`;
type Fila = { alergenos: Peticion["alergenos"] | null; nota: string | null; ajuste: string | null; respuesta: RespuestaAlergia; hecha: Date; contestada: Date | null; borrada: boolean };
export async function peticionDe(opId: string, l: LectorAlergia): Promise<Peticion | null> {
  const op = enteroONulo(opId);
  if (!op) return null;
  let f: Fila | undefined;
  if ("usuario" in l) {
    if (!uuidONulo(l.usuario)) return null;
    f = (await qAcceso<Fila>({ usuario: l.usuario }, `select ${COLS} from operation_allergies a join operations o on o.id = a.operation_id where a.operation_id = $1::bigint and o.user_id = $2::uuid`, [op, l.usuario])).rows[0];
  } else if ("negocio" in l) {
    if (soloLectura() || !uuidONulo(l.persona)) return null;
    f = (await qAcceso<Fila>({ negocio: l.negocio },
      `select ${COLS} from operation_allergies a join operations o on o.id = a.operation_id where a.operation_id = $1::bigint and o.business_id = $2 and not ${YA_ERA_DE_OTRO("o.id", "$2")} and atiende_pedidos(o.business_id, $3::uuid)`, [op, l.negocio, l.persona])).rows[0];
  } else {
    if (!uuidONulo(l.equipo)) return null;
    f = (await qAcceso<Fila>({ equipo: l.equipo },
      `select ${COLS} from operation_allergies a where a.operation_id = $1::bigint and (cardinality($2::text[]) = 0 or a.city_id = any ($2::text[]))
          and exists (select 1 from staff_members s join role_permissions rp on rp.role = s.role and rp.section = 'sop' and rp.action = 'ver' and rp.allowed
                       where s.user_id = $3::uuid and s.status = 'active' and (cardinality(coalesce(s.cities, '{}'::text[])) = 0 or a.city_id = any (s.cities)))`, [op, l.cities, l.equipo])).rows[0];
  }
  return f ? { alergenos: f.alergenos ?? [], nota: f.nota, ajuste: f.ajuste, respuesta: f.respuesta, hecha: f.hecha.toISOString(), contestada: f.contestada?.toISOString() ?? null, borrada: f.borrada } : null;
}

/* COM-31 · Lo que la cocina tiene que ver sin abrir cada pedido: las peticiones ACEPTADAS de los pedidos que está haciendo, en una sola consulta. La misma puerta que peticionDe: quien
   atiende pedidos en ese negocio, y nunca el equipo que mira el panel. */
export type AlergiaCocina = Pick<Peticion, "alergenos" | "nota" | "ajuste">;
export async function alergiasEnCocina(negocio: string, persona: string, numeros: string[]): Promise<Map<string, AlergiaCocina>> {
  if (soloLectura() || !uuidONulo(persona) || !numeros.length) return new Map();
  const r = await qAcceso<{ num: string } & Pick<Fila, "alergenos" | "nota" | "ajuste">>({ negocio },
    `select o.number as num, a.alergenos, a.nota, a.ajuste from operation_allergies a join operations o on o.id = a.operation_id
      where o.business_id = $1 and o.number = any ($2::text[]) and o.kind = 'order' and o.status = 'confirmed' and a.respuesta = 'aceptada' and a.purged_at is null and atiende_pedidos(o.business_id, $3::uuid)`, [negocio, numeros, persona]);
  return new Map(r.rows.map((x) => [x.num, { alergenos: x.alergenos ?? [], nota: x.nota, ajuste: x.ajuste }]));
}

/* Lo mismo, con el número del pedido (las pantallas no conocen su id). El lector decide si le toca. */
export async function peticionDePedido(numero: string, l: LectorAlergia): Promise<Peticion | null> {
  if (!/^\d{1,12}$/.test(numero)) return null;
  const o = (await db().query<{ id: string }>(`select id::text from operations where number = $1 and kind = 'order'`, [numero])).rows[0];
  return o ? peticionDe(o.id, l) : null;
}
/* Un envío que se quedó sin respuesta sí pudo ser un pedido, y el reintento recibe ESE (un-pedido-por-envio). Si entre los dos la persona marcó o cambió su alergia, el pedido que existe no la
   lleva: se le dice (Pagar › sinAlergia), nunca se deja creer que avisó. true = lo que mandó ahora es lo que lleva el pedido. */
export async function llevaLaPeticion(numero: string, userId: string, enviada: unknown): Promise<boolean> {
  const v = leerPeticion(enviada);
  if (!v.ok) return false;
  if (!v.peticion) return true;
  const p = await peticionDePedido(numero, { usuario: userId });
  return !!p && p.nota === v.peticion.nota && p.alergenos.length === v.peticion.alergenos.length && v.peticion.alergenos.every((k) => p.alergenos.includes(k));
}
/* A quién espera la petición de un pedido (sin decir cuál es): 'negocio', 'cliente' o null. Con esto «Aceptar» y «Rechazar» (pedidos › cambiarPaso) saben qué contestar. */
export async function alergiaEspera(c: Q, opId: string): Promise<"negocio" | "cliente" | null> {
  return (await c.query<{ x: "negocio" | "cliente" | null }>(`select alergia_espera($1::bigint) as x`, [opId])).rows[0]?.x ?? null;
}

/* ── Contestar ── pendiente → aceptada, ajuste o rechazada (una persona del negocio que atiende pedidos); ajuste → aceptada o rechazada (quien pidió). Cada paso, una sola vez: el candado
   del pedido pone en fila dos clics, y la base repite la regla. Va en la transacción de quien llama: el paso del pedido (aceptar, rechazar o la propuesta de cambio, change_proposals) entra
   con ella o no entra ninguno. Con «rechazada» no se cobra: quien llama rechaza el pedido, que suelta lo retenido. La auditoría dice que hubo respuesta, nunca la alergia. */
export type QuienResponde = { negocio: string; persona: string } | { usuario: string };
export async function responderPeticion(c: PoolClient, x: { opId: string; respuesta: Exclude<RespuestaAlergia, "pendiente">; ajuste?: string; por: QuienResponde }): Promise<R> {
  const op = enteroONulo(x.opId), neg = "negocio" in x.por ? x.por.negocio : null, quien = uuidONulo("negocio" in x.por ? x.por.persona : x.por.usuario);
  if (!op || !quien || !["aceptada", "ajuste", "rechazada"].includes(x.respuesta) || (!neg && x.respuesta === "ajuste")) return YA;
  const aj = x.respuesta === "ajuste" ? notaLinea(x.ajuste, NOTA_ALERGIA_MAX) : null;
  if (aj && !aj.ok) return aj;
  if (aj && !aj.nota) return no("Escribe qué cambio propones.", "Write the change you suggest.");
  if (!(await hayAcceso(c))) await ponerAcceso(c, neg ? { negocio: neg } : { usuario: quien });
  const o = (await c.query<{ number: string; city: string; persona: boolean }>(
    `select o.number, o.city_id as city, ($2::text is null or atiende_pedidos(o.business_id, $3::uuid)) as persona from operations o
      where o.id = $1::bigint and case when $2::text is null then o.user_id = $3::uuid else o.business_id = $2 end and o.status in ('pending', 'change_proposed') for update of o`, [op, neg, quien])).rows[0];
  if (!o) return YA;
  if (!o.persona) return no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
  const r = await c.query(`update operation_allergies set respuesta = $2, ajuste = coalesce($5, ajuste), answered_by = $3::uuid, answered_at = now() where operation_id = $1::bigint and respuesta = $4`, [op, x.respuesta, quien, neg ? "pendiente" : "ajuste", aj?.nota ?? null]);
  if (!r.rowCount) return YA;
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, 'pedido.peticion_contestada', 'operation', $2, $3, null, $4::jsonb)`,
    [quien, op, o.city, JSON.stringify({ pedido: `#${o.number}` })]);
  return { ok: true };
}
const YA = no("Esa petición ya no espera respuesta. Actualiza la pantalla.", "That request is no longer waiting for an answer. Refresh the screen.");

/* ── El cambio que propone el negocio y lo que decide el cliente ── El pedido sigue «pendiente», con lo retenido retenido: al proponer, el cliente tiene 10 minutos; si no contesta, vence
   como cualquier pedido y se suelta. Aprobarlo lo acepta (pedidos › pasoDelPedido, el mismo camino que «Aceptar»); no aprobarlo lo cancela sin cobrar. */
export async function proponerAjuste(negocio: string, numero: string, persona: string, texto: string, alGuardar: (c: PoolClient) => Promise<void>): Promise<R> {
  if (!/^\d{1,12}$/.test(numero)) return YA;
  return txAuditada(alGuardar, async (c) => {
    await ponerAcceso(c, { negocio });
    const o = (await c.query<{ id: string }>(`select id::text from operations where business_id = $1 and number = $2 and kind = 'order' and status = 'pending' and respond_by > clock_timestamp() for update`, [negocio, numero])).rows[0];
    if (!o) return YA;
    const r = await responderPeticion(c, { opId: o.id, respuesta: "ajuste", ajuste: texto, por: { negocio, persona } });
    if (!r.ok) return r;
    await c.query(`update operations set respond_by = greatest(respond_by, now() + interval '10 minutes'), updated_at = now() where id = $1::bigint`, [o.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'change_proposed', 'member', $2, $3::jsonb)`, [o.id, persona, JSON.stringify({ es: "El negocio propuso un cambio", en: "The business suggested a change" })]);
    return { ok: true };
  });
}
