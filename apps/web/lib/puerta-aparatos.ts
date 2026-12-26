import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { dispositivo, sesionActual, type Yo } from "./cuenta";
import { db, tx } from "./db";
import { APARATO, type Bi } from "./puerta-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* Seguridad · S-67 · Los teléfonos fuera de la puerta de un negocio (1369). La regla es una, puerta_aparato() de la base, y se pregunta en cada petición:
   · «revocado»: ese teléfono, con cualquier cuenta. No abre ni lee nada de esa puerta hasta que el negocio o el Super Admin lo permitan otra vez.
   · «espera»: otro aparato de la misma persona que podría ser el mismo teléfono (otro navegador, la app, o el mismo ya borrado). Pide permiso y se lo dan una vez.
   · «ok»: nadie le revocó nada, ya se lo permitieron, o es claramente otro aparato que esa persona usaba desde al menos un día antes.
   Quién permite: el negocio, desde un aparato que esté «ok»; el dueño, con su llave de acceso guardada antes de la pérdida; o el Super Admin, con motivo. */
export type EstadoAparato = "ok" | "revocado" | "espera";
export type Aparato = { huella: string | null; device: string | null };
type Q = Pick<PoolClient, "query">;
const ID = /^\d{1,18}$/;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } as Bi });
export type ResAparato = { ok: true } | { ok: false; msg: Bi };

/* El aparato de ESTA petición. Fuera de una petición no hay aparato, y con un teléfono revocado eso es «espera»: nunca «ok» por no saber. */
export async function aparatoDeAhora(): Promise<Aparato> {
  try { return { huella: await sesionActual(), device: await dispositivo(false) }; } catch { return { huella: null, device: null }; }
}
export async function estadoAparato(negocio: string, userId: string, ap: Aparato, c: Q = db()): Promise<EstadoAparato> {
  return (await c.query<{ e: EstadoAparato }>(`select puerta_aparato($1, $2::uuid, $3, $4::uuid) as e`, [negocio, userId, ap.huella, ap.device])).rows[0]?.e ?? "espera";
}
/* El de una puerta concreta de esa persona (para decirle al teléfono qué borrar). */
export async function estadoEnSesion(sesion: string, userId: string, ap: Aparato): Promise<EstadoAparato> {
  if (!ID.test(String(sesion ?? ""))) return "ok";
  return (await db().query<{ e: EstadoAparato }>(`select puerta_aparato(s.business_id, $2::uuid, $3, $4::uuid) as e from door_sessions s where s.id = $1::bigint and s.user_id = $2`, [sesion, userId, ap.huella, ap.device])).rows[0]?.e ?? "ok";
}
export const NO_ESTE = (e: EstadoAparato) => e === "revocado"
  ? no("Este teléfono está revocado en la puerta de ese negocio. Solo el negocio puede permitirlo otra vez.", "This phone is revoked at that business’s door. Only the business can allow it again.")
  : no("Este aparato espera permiso para la puerta de ese negocio.", "This device is waiting for permission at that business’s door.");

/* Desde un aparato que está fuera de la puerta, el panel tampoco la abre: no se mete a nadie (porteros, equipo), no se permite ni se revoca un teléfono, y no se lee ni se marca nada de la puerta.
   Sacar gente (quitar, cerrar su puerta) sí se puede siempre. Quien tiene el teléfono perdido también tiene abierto el panel. */
export async function desdeFuera(negocio: string, userId: string, c: Q = db()): Promise<{ ok: false; msg: Bi } | null> {
  const e = await estadoAparato(negocio, userId, await aparatoDeAhora(), c);
  return e === "ok" ? null : NO_ESTE(e);
}

/* S-147 · La puerta de Noche (la lista y las llegadas del panel, sin boletos). La pierde el teléfono dado de baja, y quien tiene uno de baja y entra desde otro que nadie
   aprobó («espera»): podría ser el mismo. No aplica al dueño en su aparato nuevo, ni a quien nunca tuvo uno de baja: un local que no usa boletos no registra nada. */
export async function dadoDeBaja(negocio: string, userId: string, c: Q = db()): Promise<{ ok: false; msg: Bi; pide: boolean } | null> {
  const e = await estadoAparato(negocio, userId, await aparatoDeAhora(), c);
  if (e === "ok") return null;
  if (e === "revocado") return { ...no("Este teléfono está dado de baja en la puerta de este negocio: desde aquí no se ve quién va esta noche ni se marcan llegadas, y no se cambia nada de la noche ni de una mesa. Hazlo desde otro aparato tuyo.", "This phone was removed from this business’s door: from here you cannot see who is coming tonight or mark arrivals, or change anything about the night or a table. Do it from another device of yours."), pide: false };
  if ((await c.query(`select 1 from businesses where id = $1 and owner_user_id = $2::uuid`, [negocio, userId])).rowCount) return null;
  return { ...no("Tienes otro teléfono dado de baja en la puerta de este negocio y este todavía no está aprobado: desde aquí no se ve quién va esta noche ni se marcan llegadas, y no se cambia nada de la noche ni de una mesa.", "You have another phone removed from this business’s door and this one is not approved yet: from here you cannot see who is coming tonight or mark arrivals, or change anything about the night or a table."), pide: true };
}

/* S-147 · Lo que toca a un cliente o dinero en Eventos y en Noche no se hace desde un aparato que está fuera de la puerta: se hace desde otro de esa persona. El dado de baja, nunca,
   sea de quien sea. El que espera permiso: en Noche, la regla de dadoDeBaja; en Eventos, quien es del equipo. El dueño no se queda fuera de su negocio: si tiene una llave de acceso que
   vale aquí, la usa ahí mismo (`llave`); si no la tiene, sigue. La lista de acciones la exige el guardián puertaAparatoFuera. */
export async function noDesdeFuera(negocio: string, userId: string, noche = false): Promise<{ ok: false; msg: Bi; llave: boolean } | null> {
  const ap = await aparatoDeAhora(), e = await estadoAparato(negocio, userId, ap);
  if (e === "ok") return null;
  if (e === "revocado") return { ...no("Este aparato está dado de baja en la puerta de este negocio: desde aquí no se hace nada que toque a los clientes o al dinero. Hazlo desde otro aparato tuyo que sí abra la puerta.",
    "This device was removed at this business’s door: from here you cannot do anything that affects customers or money. Do it from another device of yours that can open the door."), llave: false };
  if (noche && !(await dadoDeBaja(negocio, userId))) return null;
  if ((await db().query(`select 1 from businesses where id = $1 and owner_user_id = $2::uuid`, [negocio, userId])).rowCount) {
    if (noche || !(await llaveVale(userId, negocio, true))) return null;
    return { ...no("Este aparato es nuevo en la puerta de tu negocio. Para hacer esto, confirma que eres tú con tu llave de acceso: entra aquí mismo a To’Latino Puerta y permítelo. También puedes hacerlo desde otro aparato tuyo que sí abra la puerta.",
      "This device is new at your business’s door. To do this, confirm it is you with your passkey: open To’Latino Puerta right here and allow it. You can also do it from another device of yours that can open the door."), llave: true };
  }
  return { ...no("Este aparato todavía no está aprobado en la puerta de este negocio: desde aquí no se hace nada que toque a los clientes o al dinero. Hazlo desde otro aparato tuyo que sí abra la puerta, o pide permiso para este en To’Latino Puerta.",
    "This device is not approved yet at this business’s door: from here you cannot do anything that affects customers or money. Do it from another device of yours that can open the door, or ask for permission for this one in To’Latino Puerta."), llave: false };
}
/* S-147 · Nadie da de baja el aparato que tiene en la mano si se quedaría sin ninguno: del dado de baja no se vuelve sin otro aparato. Se mira después de dar de baja, en la misma transacción
   (si no vale, quien llama deshace todo). Al dueño le sirve cualquier otro aparato suyo con la sesión abierta que no esté de baja; a los demás, uno que abra la puerta. */
export async function seQuedaSinNinguno(negocio: string, userId: string, c: Q): Promise<{ ok: false; msg: Bi } | null> {
  if ((await estadoAparato(negocio, userId, await aparatoDeAhora(), c)) !== "revocado") return null;
  const otro = (await c.query(`select 1 from sessions s, lateral (select puerta_aparato($1, $2::uuid, s.token_hash, s.device) as e) x
    where s.user_id = $2::uuid and s.device is not null and s.signed_out_at is null and not s.blocked and s.expires_at > now()
      and (x.e = 'ok' or x.e = 'espera' and exists (select 1 from businesses b where b.id = $1 and b.owner_user_id = $2::uuid)) limit 1`, [negocio, userId])).rowCount;
  return otro ? null : no("Es el teléfono que tienes en la mano y no tienes otro: si lo das de baja, te quedas fuera. Para dejar de usar la puerta aquí, ciérrala. Si lo vas a cambiar o lo perdiste, entra primero en tu otro aparato y dalo de baja desde ahí.",
    "This is the phone in your hand and you have no other: if you revoke it, you are locked out. To stop using the door here, close it. If you are replacing it or lost it, sign in on your other device first and revoke it from there.");
}

/* ── Lo que ve la persona en To'Latino Puerta: los negocios donde este aparato no abre ── */
export type MiAparato = { negocio: string; nombre: string; estado: "revocado" | "espera"; pedido: "waiting" | "refused" | null; dueno: boolean };
export async function misAparatos(userId: string, ap: Aparato): Promise<MiAparato[]> {
  return (await db().query<MiAparato>(
    `with n as (select f.business_id as id from door_staff f where f.user_id = $1::uuid and f.status = 'active' union select m.business_id from equipo_hoy m where m.user_id = $1::uuid and m.partes && array['all', 'evt']::text[]
              union select m.business_id from equipo_hoy m join businesses b on b.id = m.business_id where m.user_id = $1::uuid and b.category_id = 'NEG-NOCHE' and 'ord' = any(m.partes)),
          e as (select n.id, puerta_aparato(n.id, $1::uuid, $2, $3::uuid) as estado from n where exists (select 1 from door_revoked_devices r where r.business_id = n.id and r.lifted_at is null))
     select b.id as negocio, b.name as nombre, e.estado, b.owner_user_id = $1::uuid as dueno,
            (select case when q.status = 'waiting' or q.status = 'refused' and q.decided_at > now() - interval '1 day' then q.status end from door_device_requests q where q.business_id = b.id and q.user_id = $1::uuid
               and q.device = coalesce((select x.device from sessions x where x.token_hash = $2 and x.user_id = $1::uuid), $3::uuid) order by q.id desc limit 1) as pedido
       from e join businesses b on b.id = e.id where e.estado <> 'ok' order by b.name limit 20`, [userId, ap.huella, ap.device])).rows;
}
/* ¿Sigue teniendo algo que hacer en la puerta de ese negocio? (portero activo, o del equipo con «evt»; en Noche también quien atiende Hoy: ahí se marcan las llegadas, S-147). */
const TIENE_PUERTA = `(exists (select 1 from door_staff f where f.business_id = $1 and f.user_id = $2::uuid and f.status = 'active') or equipo_hoy_puede($1, $2::uuid, '{evt}')
  or (equipo_hoy_puede($1, $2::uuid, '{ord}') and exists (select 1 from businesses b where b.id = $1 and b.category_id = 'NEG-NOCHE')))`;

/* «Pedir permiso»: una petición viva por aparato (un «no» vale un día), hasta 5 al día por persona y negocio (borrar los datos cambia la marca, no abre otra cuenta de peticiones). */
export async function pedirPermiso(u: Yo, negocio: string, ap: Aparato): Promise<ResAparato> {
  const id = String(negocio ?? "").slice(0, 80);
  const r = await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('puerta-aparato:' || $1 || $2, 0))`, [id, u.id]);
    if (!(await c.query<{ si: boolean }>(`select ${TIENE_PUERTA} as si`, [id, u.id])).rows[0]?.si) return no("No tienes puerta en ese negocio.", "You have no door at that business.");
    const e = await estadoAparato(id, u.id, ap, c);
    if (e === "ok") return no("Este aparato ya puede abrir.", "This device can already open.");
    if (e === "revocado") return NO_ESTE(e);
    const s = (await c.query<{ device: string | null; kind: string }>(`select device::text, aparato_clase(user_agent) as kind from sessions where token_hash = $1 and user_id = $2::uuid`, [ap.huella, u.id])).rows[0];
    const device = s?.device ?? ap.device;
    if (!device) return no("No pudimos reconocer este aparato. Cierra tu sesión, entra otra vez y pide permiso.", "We could not recognize this device. Sign out, sign in again and ask for permission.");
    const p = (await c.query<{ n: number; ultimo: string | null }>(`select (count(*) filter (where requested_at > now() - interval '1 day'))::int as n, (array_agg(case when status = 'refused' and decided_at < now() - interval '1 day' then null else status end order by id desc) filter (where device = $3::uuid))[1] as ultimo
      from door_device_requests where business_id = $1 and user_id = $2::uuid`, [id, u.id, device])).rows[0]!;
    if (p.ultimo === "waiting") return { ok: true as const, id: null, kind: "" };
    if (p.ultimo === "refused") return no("El negocio dijo que este aparato no es tuyo. Habla con ellos.", "The business said this device is not yours. Talk to them.");
    if (p.n >= 5) return no("Pediste permiso muchas veces hoy. Habla con el negocio.", "You asked many times today. Talk to the business.");
    const n = (await c.query<{ id: string }>(`insert into door_device_requests (business_id, city_id, user_id, device, kind) select b.id, b.city_id, $2::uuid, $3::uuid, $4 from businesses b where b.id = $1 returning id::text`, [id, u.id, device, s?.kind ?? "otro"])).rows[0];
    return { ok: true as const, id: n?.id ?? null, kind: s?.kind ?? "otro" };
  });
  if (!r.ok) return r;
  if (r.id) await (await import("./avisos")).avisarNegocio(id, "puerta_tel_pide", { quien: [u.first_name, u.last_name].filter(Boolean).join(" "), aparato: APARATO[r.kind] ?? APARATO.otro! },
    { href: `/panel/${id}/eventos`, ref: ["door_device_request", r.id], actor: u.id });
  return { ok: true };
}

/* ── El dueño que perdió su único teléfono: con su llave de acceso, si la guardó ANTES de abrir la puerta revocada. El SMS no basta: quien tiene el teléfono recibe el SMS. ── */
export async function puedeConLlave(u: Yo, negocio: string, ap: Aparato): Promise<boolean> {
  return (await estadoAparato(negocio, u.id, ap)) === "espera" && llaveVale(u.id, negocio);
}
/* `viaja`: solo la que se guarda en su cuenta (iCloud, Google) y por eso está también en el teléfono nuevo; la que vive en el teléfono perdido no sirve para exigirla aquí. */
async function llaveVale(userId: string, negocio: string, viaja = false): Promise<boolean> {
  if (!(viaja ? await (await import("./llaves/config")).llavesEncendidas() : await (await import("./llaves/llaves")).hayLlaveParaConfirmar(userId))) return false;
  return !!(await db().query(`select 1 from businesses b where b.id = $1 and b.owner_user_id = $2::uuid and exists (select 1 from passkeys k where k.user_id = $2::uuid and k.revoked_at is null and ($3::boolean is false or k.backed_up) and k.created_at < ${DESDE})`, [negocio, userId, viaja])).rowCount;
}
const DESDE = `(select min(r.since) - interval '24 hours' from door_revoked_devices r where r.business_id = $1 and r.user_id = $2::uuid and r.lifted_at is null)`;
class YaDecidido extends Error { constructor() { super("ya decidido"); } }
export async function permitirConLlave(u: Yo, negocio: string, ap: Aparato, prueba: import("./llaves/llaves").PruebaLlave): Promise<ResAparato> {
  const L = await import("./llaves/llaves"), id = String(negocio ?? "").slice(0, 80);
  return tx(async (c): Promise<ResAparato> => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended('puerta-aparato:' || $1 || $2, 0))`, [id, u.id]);
    if (!(await c.query(`select 1 from businesses where id = $1 and owner_user_id = $2::uuid`, [id, u.id])).rowCount) return no("Solo el dueño puede hacerlo así. Pídele permiso al negocio.", "Only the owner can do it this way. Ask the business for permission.");
    const e = await estadoAparato(id, u.id, ap, c);
    if (e !== "espera") return e === "ok" ? { ok: true as const } : NO_ESTE(e);
    const desde = (await c.query<{ d: Date | null }>(`select ${DESDE} as d`, [id, u.id])).rows[0]?.d ?? null;
    const v = await L.usarConfirmacionEn(c, u, prueba, "door_device", desde);
    if (v !== "ok") return { ok: false as const, msg: v === "llave_nueva" ? { es: "Esa llave no es de bastante antes de abrir la puerta con el teléfono revocado, así que aquí no sirve. Usa una anterior o escríbele a Soporte.", en: "That passkey is not from well before the door was opened on the revoked phone, so it does not work here. Use an older one or contact Support." } : L.mensajeConfirmar(v) };
    const s = (await c.query<{ device: string | null; kind: string }>(`select device::text, aparato_clase(user_agent) as kind from sessions where token_hash = $1 and user_id = $2::uuid`, [ap.huella, u.id])).rows[0], device = s?.device ?? ap.device;
    if (!device) return no("No pudimos reconocer este aparato. Cierra tu sesión, entra otra vez y prueba de nuevo.", "We could not recognize this device. Sign out, sign in again and try once more.");
    await c.query(`insert into door_device_requests (business_id, city_id, user_id, device, kind) select b.id, b.city_id, $2::uuid, $3::uuid, $4 from businesses b where b.id = $1
      on conflict (business_id, user_id, device) where status = 'waiting' do nothing`, [id, u.id, device, s?.kind ?? "otro"]);
    const r = (await c.query<{ id: string }>(`update door_device_requests set status = 'allowed', decided_at = clock_timestamp(), decided_by = $2::uuid, decided_kind = 'passkey' where business_id = $1 and user_id = $2::uuid and device = $3::uuid and status = 'waiting' returning id::text`, [id, u.id, device])).rows[0];
    if (!r) throw new YaDecidido(); // ya se escribió: se deshace todo
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) select 'user', $2, 'puerta.telefono_permitir', 'business', b.id, b.city_id, $3::jsonb from businesses b where b.id = $1`, [id, u.id, JSON.stringify({ peticion: r.id, con: "llave" })]);
    return { ok: true as const };
  }).catch((e) => { if (e instanceof YaDecidido) return no("El negocio acaba de decidir sobre este aparato. Vuelve a mirar.", "The business just decided about this device. Check again."); throw e; });
}

/* ── Lo que ven el negocio y el Super Admin: los teléfonos revocados y los que esperan. Sin la marca del aparato ni el teléfono de nadie. ── */
export type TelefonoPuerta = { id: string; que: "revocado" | "espera"; nombre: string; aparato: string; cuando: string; motivo: string | null; miembro: boolean; negocio: string; negocioNombre: string; ciudad: string; dueno: boolean; otroDeBaja: string | null };
/* S-147 · A quien decide una petición se le dice que esa persona tiene otro aparato de baja, y cuál (el último). */
const OTRO_DE_BAJA = `case when t.que = 'espera' then (select o.aparato from puerta_telefonos o where o.negocio = t.negocio and o.user_id = t.user_id and o.que = 'revocado' order by o.at desc limit 1) end as "otroDeBaja"`;
/* La vista puerta_telefonos (1369) junta los dos; el tope es de pantalla: lo que espera va primero. */
export async function telefonosDe(negocio: string): Promise<TelefonoPuerta[]> {
  return (await db().query<TelefonoPuerta>(`select t.id::text, t.que, t.nombre, t.aparato, t.cuando, t.motivo, t.miembro, t.negocio, t."negocioNombre", t.ciudad, t.dueno, ${OTRO_DE_BAJA} from puerta_telefonos t where t.negocio = $1 order by t.que, t.at desc limit 60`, [negocio])).rows;
}
export async function telefonosAdmin(s: Staff): Promise<TelefonoPuerta[]> {
  if (!s.puede("evt", "ver")) return [];
  return (await db().query<TelefonoPuerta>(`select t.id::text, t.que, t.nombre, t.aparato, t.cuando, t.motivo, t.miembro, t.negocio, t."negocioNombre", t.ciudad, t.dueno, ${OTRO_DE_BAJA} from puerta_telefonos t
    where cardinality($1::text[]) = 0 or t.city_id = any($1::text[]) order by t.que, t.at desc limit 60`, [s.cities])).rows;
}

/* ── Decidir (dentro de la transacción de quien llama, que además audita) ── */
export type Decidido = { ok: true; uid: string; negocio: string; nombre: string } | { ok: false; msg: Bi };
type Quien = { por: string; como: "business" | "admin"; motivo?: string | null };
/* Una petición: «Permitir» o «No es suyo». */
export async function decidirPeticion(c: PoolClient, negocio: string, id: string, si: boolean, q: Quien): Promise<Decidido> {
  if (!ID.test(String(id ?? ""))) return no("Esa petición no existe.", "That request does not exist.");
  const r = (await c.query<{ uid: string; nombre: string }>(`update door_device_requests q set status = $3, decided_at = clock_timestamp(), decided_by = $4::uuid, decided_kind = $5, reason = $6 from businesses b
    where q.id = $1::bigint and q.business_id = $2 and b.id = q.business_id and q.status = 'waiting' returning q.user_id::text as uid, b.name as nombre`, [id, negocio, si ? "allowed" : "refused", q.por, q.como, q.motivo ?? null])).rows[0];
  return r ? { ok: true, negocio, ...r } : no("Esa petición ya se decidió.", "That request was already decided.");
}
/* «Permitir otra vez» un teléfono revocado: ese aparato, para todas las cuentas que lo tenían revocado en ese negocio. */
export async function reabrirTelefono(c: PoolClient, negocio: string, id: string, q: Quien): Promise<Decidido> {
  if (!ID.test(String(id ?? ""))) return no("Ese teléfono no existe.", "That phone does not exist.");
  const x = (await c.query<{ uid: string; device: string | null; nombre: string }>(`select r.user_id::text as uid, r.device::text, b.name as nombre from door_revoked_devices r join businesses b on b.id = r.business_id where r.id = $1::bigint and r.business_id = $2 and r.lifted_at is null for update of r`, [id, negocio])).rows[0];
  if (!x) return no("Ese teléfono ya estaba permitido.", "That phone was already allowed.");
  await c.query(`update door_revoked_devices set lifted_at = clock_timestamp(), lifted_by = $3::uuid, lifted_kind = $4, lift_reason = $5 where business_id = $2 and lifted_at is null and (id = $1::bigint or device = $6::uuid)`, [id, negocio, q.por, q.como, q.motivo ?? null, x.device]);
  await c.query(`select puerta_avisar_pantallas($1, $2::uuid, $3::uuid)`, [negocio, x.uid, x.device]);
  return { ok: true, uid: x.uid, negocio, nombre: x.nombre };
}
export async function avisarPermitido(d: { uid: string; negocio: string; nombre: string }, id: string) {
  await (await import("./avisos")).avisar(d.uid, "puerta_tel_permitido", { negocio: d.nombre }, { href: "/puerta", ref: ["door_device", id] });
}

/* ── Super Admin: lo mismo, con motivo, sobre su ciudad y nunca lo suyo. Para el dueño que perdió su único teléfono y no tiene llave: primero se comprueba quién es. ── */
export async function decidirTelefonoAdmin(s: Staff, que: "permitir" | "negar" | "reabrir", id: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!s.puede("evt", "aprobar")) return no("No tienes permiso para esto.", "You do not have permission for this.");
  if (!ID.test(String(id ?? "")) || !["permitir", "negar", "reabrir"].includes(que)) return no("Eso no existe.", "That does not exist.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (m.length < 10) return no("Escribe cómo comprobaste quién es (al menos 10 letras).", "Write how you checked who they are (at least 10 letters).");
  const r = await tx(async (c): Promise<Decidido> => {
    const x = (await c.query<{ negocio: string; uid: string; city: string }>(`select negocio, user_id::text as uid, city_id as city from puerta_telefonos where id = $1::bigint and que = $3 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [id, s.cities, que === "reabrir" ? "revocado" : "espera"])).rows[0];
    if (!x) return no("Eso no existe.", "That does not exist.");
    if (await esSuNegocio(c, s.id, x.negocio)) return no("Ese negocio es tuyo: lo decide otra persona del equipo.", "That business is yours: someone else on the team decides.");
    if (await esSuPersona(c, s.id, x.uid)) return no("Ese teléfono es tuyo: lo decide otra persona del equipo.", "That phone is yours: someone else on the team decides.");
    const q = { por: s.id, como: "admin" as const, motivo: m };
    const d = que === "reabrir" ? await reabrirTelefono(c, x.negocio, id, q) : await decidirPeticion(c, x.negocio, id, que === "permitir", q);
    if (d.ok) await auditar(c, { actor: s.id, action: que === "negar" ? "puerta.telefono_negar" : que === "reabrir" ? "puerta.telefono_reabrir" : "puerta.telefono_permitir", targetKind: "business", targetId: x.negocio, city: x.city, after: { id }, reason: m });
    return d;
  });
  if (!r.ok) return r;
  if (que !== "negar") await avisarPermitido(r, id);
  return { ok: true };
}
