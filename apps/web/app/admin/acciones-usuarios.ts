"use server";
/* Acciones del 360° de una persona (ADM-USR). Cada una: permiso de la matriz (usr:editar / usr:retirar /
   usr:exportar; banear y restaurar = rol Admin), la persona está en las ciudades de quien actúa, motivo → cambio →
   auditoría (antes → después), en una transacción. Lo que la persona ve: al entrar (suspensión, baneo, borrado) y en
   Mi cuenta y Recomendar (advertencia, silencio). Nadie se sanciona a sí mismo ni a alguien del equipo.
   30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Nadie del equipo actúa aquí sobre su propia persona: su cuenta, sus fusionadas en cadena
   y la cuenta en que terminó (cuenta_que_queda de las dos es la misma). Lo dice hacer() antes de cualquier acción, con su mensaje ES/EN (antes: solo
   sancionar, pedir el borrado y mandar un mensaje, y solo con la misma cuenta). Guardián equipoNoActuaSobreSuPersona. */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Accion, type Staff } from "@/lib/admin";
import { dispositivo } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { hayAcceso, ponerAcceso } from "@/lib/acceso-db";
import { leerSancion, SANCIONES } from "@/lib/sanciones";
import { aplicarSancion, avisarLevantada, avisarSancion, cerrarApelacionesDe, levantarSanciones, ponerCuentaAlDia, textoSiNoAplica } from "@/lib/apelaciones";
import type { ResAdm } from "./acciones-colas";
import { esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ParteVista } from "@/lib/ver-como";
import { nombreOTel } from "@/lib/nombre-equipo";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type U = { id: string; city_id: string | null; status: string; estado: string; nombre: string; staff: boolean; delete_at: string | null; photo: string | null; phone_ok: string | null; suya: boolean | null };
type T = (a: string, b: string) => string;

async function persona(c: PoolClient, s: Staff, id: string): Promise<U | null> {
  return (await c.query<U>(
    `select u.id, u.home_city_id as city_id, u.status, cuenta_estado(u.status, u.status_until) as estado, u.delete_at, u.photo_url as photo, u.phone_verified_at as phone_ok,
            ${nombreOTel("u")} as nombre,
            exists (select 1 from staff_members m where m.user_id = u.id and m.status = 'active') as staff,
            cuenta_que_queda(u.id) = cuenta_que_queda($3::uuid) as suya
       from users u where u.id = $1 and (cardinality($2::text[]) = 0 or u.home_city_id = any($2::text[])) for update of u`, [id, s.cities, s.id])).rows[0] ?? null;
}
const BORRADA = ["deleted_pending", "deleted", "merged"];
/* Estado en palabras para el historial (nunca el valor interno). */
const EST: Record<string, string> = { active: "activa", muted: "silenciada", suspended: "suspendida", banned: "baneada", deleted_pending: "borrándose", deleted: "borrada", merged: "fusionada" };
const listo = (id: string) => { revalidatePath(`/admin/usuarios/${id}`); revalidatePath("/admin/usuarios"); };

async function hacer(id: unknown, permisos: Accion[], motivo: unknown, fn: (c: PoolClient, s: Staff, u: U, m: string, E2: T) => Promise<string | null>, ok: string, opc: { sinMotivo?: string; borrada?: boolean; antes?: (c: PoolClient) => Promise<void>; negada?: (s: Staff, motivo: string) => Promise<void> } = {}): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !permisos.some((a) => s.puede("usr", a))) return no(E2("Tu rol no puede hacer esto.", "Your role can't do this."));
  if (typeof id !== "string" || !UUID.test(id)) return no(E2("Esa persona no existe.", "That person does not exist."));
  const m = opc.sinMotivo ?? motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    await opc.antes?.(c); // los candados que van antes que el de la persona
    const u = await persona(c, s, id);
    if (!u) return E2("Esa persona no existe.", "That person does not exist.");
    // 30 nov (0258) · Su propia persona, antes que nada (también una fusionada o borrada suya): lo hace otra persona del equipo.
    if (u.suya) return E2("Es tu cuenta, o una que se juntó con la tuya: lo hace otra persona del equipo.", "It’s your account, or one merged with yours: another team member does it.");
    // 29 nov · Una cuenta fusionada (con el candado de persona(): una fusión a la vez espera o ya se ve): lo de aquí se hace en la que quedó.
    if (!opc.borrada && u.status === "merged") return E2("Esta cuenta se fusionó con otra: hazlo en la que quedó (Privacidad › Fusionar cuentas la enlaza).", "This account was merged into another: do it on the one that remained (Privacy › Merge accounts links it).");
    if (!opc.borrada && BORRADA.includes(u.status)) return E2("Esta cuenta está borrada.", "This account is deleted.");
    return fn(c, s, u, m, E2);
  }).catch(textoSiNoAplica); // 29 nov · aplicarSancion sobre una cuenta fusionada: el texto claro y la transacción entera se deshace.
  if (r) { await opc.negada?.(s, m); return no(r); }
  listo(id);
  return { ok: true, mensaje: ok };
}
/* Seguridad · S-94 · También los aparatos de los que la persona ya había salido: dejan de ser conocidos y pasan por los topes de uno nuevo. */
const cerrarTodas = (c: PoolClient, userId: string) =>
  c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false where user_id = $1 and (signed_out_at is null or salio_solo)`, [userId]);

/* Nota interna: solo la ve el equipo (solo se agregan). */
export async function notaUsuario(id: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const t = motivoOk(texto);
  if (!t) return no(E2("Escribe la nota.", "Write the note."));
  return hacer(id, ["editar", "retirar"], t, async (c, s, u) => {
    await c.query(`insert into admin_notes (target_kind, target_id, city_id, text, by_staff) values ('user', $1, $2, $3, $4)`, [u.id, u.city_id, t.slice(0, 1000), s.id]);
    await auditar(c, { actor: s.id, action: "usuario.nota", targetKind: "user", targetId: u.id, city: u.city_id, after: { nota: t.slice(0, 120) } });
    return null;
  }, E2("Nota guardada. Solo la ve el equipo.", "Note saved. Only the team sees it."), { borrada: true });
}

/* Sancionar (usr:retirar; banear solo un Admin). El efecto lo aplica el servidor. */
export async function sancionar(id: string, sancion: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const x = leerSancion(sancion);
  if (!x) return no(E2("Elige la sanción.", "Pick the sanction."));
  const { kind, clase } = x, k = SANCIONES[kind];
  if (k.admin) { const s = await staff(); if (s?.role !== "admin") return no(E2("Solo un Admin banea una cuenta.", "Only an Admin bans an account.")); }
  let hecha: { sid: string; m: string } | null = null;
  const r = await hacer(id, ["retirar"], motivo, async (c, s, u, m, E2) => {
    if (u.staff) return E2("Es del equipo de To’Latino: quítale el rol en Sistema › Equipo antes.", "It belongs to the To’Latino team: remove the role in System › Team first.");
    if (u.estado === "banned") return E2("La cuenta ya está baneada.", "The account is already banned.");
    // 5d · Una sola forma de sancionar (lib/apelaciones.ts aplicarSancion: sanción, estado de la cuenta, sesiones) y el aviso con «Apelar».
    hecha = { sid: await aplicarSancion(c, { userId: u.id, ciudad: u.city_id, kind, clase, motivo: m, staffId: s.id, E2 }), m };
    await auditar(c, { actor: s.id, action: "usuario.sancionar", targetKind: "user", targetId: u.id, city: u.city_id, before: { estado: EST[u.estado] ?? u.estado }, after: { sancion: k.es, ...(clase ? { clase } : {}) }, reason: m });
    return null;
  }, kind === "susp14" || kind === "ban" ? E2("Sanción aplicada. Sus sesiones se cerraron; ve el motivo al intentar entrar.", "Sanction applied. Their sessions were closed; they see the reason when they try to sign in.") : E2("Sanción aplicada. La ve con su motivo en su cuenta y puede apelar.", "Sanction applied. They see it with its reason in their account and can appeal."));
  const h = hecha as { sid: string; m: string } | null;
  if (r.ok && h) await avisarSancion(id, h.sid, kind, h.m);
  return r;
}

/* Levantar: termina las sanciones vigentes y la cuenta vuelve a activa.
   23 dic (ADM-4) · En la misma transacción (la cuenta ya está bloqueada: persona()) se cierran a su favor las apelaciones abiertas de esas sanciones, con su caso, y después sale UN aviso. */
export async function levantar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let hecho: Parameters<typeof avisarLevantada>[0] | null = null;
  const r = await hacer(id, ["retirar"], motivo, async (c, s, u, m) => {
    // KR · En una cuenta ya borrada solo se levanta su baneo vigente (borra la huella de su teléfono); la cuenta sigue borrada.
    const fuera = BORRADA.includes(u.status);
    if (fuera && (u.status !== "deleted" || !(await c.query(`select 1 from sanctions where target_kind = 'user' and target_id = $1::text and kind = 'ban' and lifted_at is null`, [u.id])).rowCount)) return E2("Esta cuenta está borrada.", "This account is deleted.");
    if (fuera && s.role !== "admin") return E2("Lo levanta un Admin.", "An Admin lifts it.");
    const L = await levantarSanciones(c, { userId: u.id, staffId: s.id, motivo: m });
    if (!L.length && u.estado === "active") return E2("No tiene sanciones vigentes.", "They have no current sanctions.");
    const apeladas = await cerrarApelacionesDe(c, "sanction", L.map((x) => x.id), s.id, m);
    if (!fuera) hecho = { userId: u.id, sanciones: L, estado: u.estado, apeladas, motivo: m };
    await auditar(c, { actor: s.id, action: "usuario.levantar", targetKind: "user", targetId: u.id, city: u.city_id, before: { estado: EST[u.estado] ?? u.estado }, after: { estado: "sin sanción" }, reason: m });
    return null;
  }, E2("Sanción levantada. Si su cuenta sigue abierta, recibe el aviso con el motivo.", "Sanction lifted. If their account is still open, they get the notice with the reason."), { borrada: true });
  if (r.ok && hecho) await avisarLevantada(hecho);
  return r;
}

/* Quitar la foto de perfil (usr:editar o retirar). */
export async function quitarFotoPerfil(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, ["editar", "retirar"], motivo, async (c, s, u, m) => {
    if (!u.photo) return E2("No tiene foto de perfil.", "They have no profile photo.");
    await c.query(`update users set photo_url = null, photo_removed_reason = $2 where id = $1`, [u.id, m]);
    await auditar(c, { actor: s.id, action: "usuario.foto.quitar", targetKind: "user", targetId: u.id, city: u.city_id, before: { foto: "visible" }, after: { foto: "quitada" }, reason: m });
    return null;
  }, E2("Foto quitada.", "Photo removed."));
}

/* Cerrar todas las sesiones: entra otra vez con el código por SMS en cada dispositivo. */
export async function cerrarSesiones(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, ["editar", "retirar"], motivo, async (c, s, u, m) => {
    const n = (await cerrarTodas(c, u.id)).rowCount ?? 0;
    if (!n) return E2("No tiene sesiones abiertas ni aparatos recordados.", "They have no open sessions or remembered devices.");
    await auditar(c, { actor: s.id, action: "usuario.sesiones.cerrar", targetKind: "user", targetId: u.id, city: u.city_id, before: { abiertas_o_recordadas: n }, after: { abiertas: 0 }, reason: m });
    return null;
  }, E2("Sesiones cerradas.", "Sessions closed."));
}

/* Un dispositivo: cerrar su sesión (editar), bloquearlo para cualquier cuenta o desbloquearlo (retirar). `sid` es la
   sesión más reciente del dispositivo; el dispositivo sale de ella (nunca del cliente). */
export async function dispositivoAccion(id: string, sid: string, accion: "cerrar" | "bloquear" | "desbloquear", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!["cerrar", "bloquear", "desbloquear"].includes(accion) || typeof sid !== "string" || !UUID.test(sid)) return no(E2("Ese dispositivo no existe.", "That device does not exist."));
  const mio = await dispositivo(false);
  return hacer(id, accion === "cerrar" ? ["editar", "retirar"] : ["retirar"], motivo, async (c, s, u, m) => {
    const se = (await c.query<{ id: string; device: string | null }>(`select id, device::text from sessions where id = $1 and user_id = $2`, [sid, u.id])).rows[0];
    if (!se) return E2("Ese dispositivo no existe.", "That device does not exist.");
    const mismo = se.device ? "device = $1::uuid" : "id = $1";
    if (accion === "cerrar") {
      const n = (await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false where ${mismo} and user_id = $2 and (signed_out_at is null or salio_solo)`, [se.device ?? se.id, u.id])).rowCount ?? 0;
      if (!n) return E2("Ese dispositivo no tiene una sesión abierta ni se le recuerda.", "That device has no open session and is not remembered.");
      await auditar(c, { actor: s.id, action: "usuario.sesion.cerrar", targetKind: "user", targetId: u.id, city: u.city_id, before: { sesion: "abierta o recordada" }, after: { sesion: "cerrada", ref: { dispositivo: se.device ?? se.id } }, reason: m });
    } else if (accion === "bloquear") {
      if (se.device && se.device === mio) return E2("Es el dispositivo desde el que estás trabajando: no se bloquea desde aquí.", "It is the device you are working from: it is not blocked from here.");
      if (se.device) {
        const ya = (await c.query(`select 1 from blocked_devices where device = $1::uuid and lifted_at is null`, [se.device])).rowCount;
        if (ya) return E2("Ese dispositivo ya está bloqueado.", "That device is already blocked.");
        await c.query(`insert into blocked_devices (device, user_id, reason, by_staff) values ($1::uuid, $2, $3, $4)`, [se.device, u.id, m, s.id]);
        // Nadie sigue dentro desde ese dispositivo, sea cual sea la cuenta.
        await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), blocked = true, salio_solo = false where device = $1::uuid`, [se.device]);
      } else await c.query(`update sessions set signed_out_at = coalesce(signed_out_at, now()), blocked = true, salio_solo = false where id = $1`, [se.id]);
      await auditar(c, { actor: s.id, action: "usuario.dispositivo.bloquear", targetKind: "user", targetId: u.id, city: u.city_id, before: { dispositivo: "permitido" }, after: { dispositivo: "bloqueado", ref: { id: se.device ?? se.id } }, reason: m });
    } else {
      const n = se.device ? (await c.query(`update blocked_devices set lifted_at = now(), lifted_by = $2, lift_reason = $3 where device = $1::uuid and lifted_at is null`, [se.device, s.id, m])).rowCount ?? 0 : 0;
      const k = (await c.query(`update sessions set blocked = false where ${mismo} and blocked`, [se.device ?? se.id])).rowCount ?? 0;
      if (!n && !k) return E2("Ese dispositivo no está bloqueado.", "That device is not blocked.");
      await auditar(c, { actor: s.id, action: "usuario.dispositivo.desbloquear", targetKind: "user", targetId: u.id, city: u.city_id, before: { dispositivo: "bloqueado" }, after: { dispositivo: "permitido", ref: { id: se.device ?? se.id } }, reason: m });
    }
    return null;
  }, accion === "cerrar" ? E2("Sesión cerrada.", "Session closed.") : accion === "bloquear" ? E2("Dispositivo bloqueado: ninguna cuenta entra desde él.", "Device blocked: no account signs in from it.") : E2("Dispositivo desbloqueado.", "Device unblocked."));
}

/* Restablecer verificación: se cierran sus sesiones y al entrar le pedimos el código por SMS otra vez. */
export async function restablecerVerificacion(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    if (!u.phone_ok) return E2("Ya está pendiente: al entrar le pedimos el código.", "It is already pending: when they sign in we ask for the code.");
    await c.query(`update users set phone_verified_at = null where id = $1`, [u.id]);
    await cerrarTodas(c, u.id);
    // 8d · Si el equipo cree que alguien entró a la cuenta, una llave que haya agregado esa persona tampoco sirve: se quitan todas (vuelve a
    // agregarlas la dueña después de entrar con el código).
    const llaves = await (await import("@/lib/llaves/llaves")).quitarTodasEn(c, u.id);
    await auditar(c, { actor: s.id, action: "usuario.verificacion.restablecer", targetKind: "user", targetId: u.id, city: u.city_id, before: { telefono: "verificado" }, after: { telefono: "pide código", ...(llaves ? { llaves: `${llaves} quitada${llaves === 1 ? "" : "s"}` } : {}) }, reason: m });
    return null;
  }, E2("Verificación restablecida. Sus sesiones se cerraron y sus llaves de acceso se quitaron.", "Verification reset. Their sessions were closed and their access keys removed."));
}

/* Cambiar Mi ciudad: se salta la regla de 30 días. Si la ciudad aún no abre, queda en su lista de espera. */
export async function cambiarCiudadUsuario(id: string, ciudad: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof ciudad !== "string" || !/^[a-z0-9-]{2,40}$/.test(ciudad)) return no(E2("Elige la ciudad.", "Pick the city."));
  return hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    if (s.cities.length && !s.cities.includes(ciudad)) return E2("Esa ciudad no es de las tuyas.", "That city is not one of yours.");
    const ci = (await c.query<{ id: string; name: string; status: string }>(`select id, name, status from cities where id = $1 and status <> 'off'`, [ciudad])).rows[0];
    if (!ci) return E2("Esa ciudad no existe.", "That city does not exist.");
    if (ci.id === u.city_id) return E2("Ya es su ciudad.", "It is already their city.");
    const antes = u.city_id ? (await c.query<{ name: string }>(`select name from cities where id = $1`, [u.city_id])).rows[0]?.name ?? u.city_id : null;
    await c.query(`update users set home_city_id = $2, home_city_changed_at = now(), zone_id = null where id = $1`, [u.id, ci.id]);
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'city', $2, $3, 'staff')`, [u.id, antes, ci.name]);
    if (ci.status !== "on") await c.query(
      `insert into city_waitlist (city_id, user_id, source) select $1, $2, 'city' where not exists (select 1 from city_waitlist where city_id = $1 and user_id = $2 and removed_at is null)`, [ci.id, u.id]);
    await auditar(c, { actor: s.id, action: "usuario.ciudad", targetKind: "user", targetId: u.id, city: ci.id, before: { ciudad: antes }, after: { ciudad: ci.name }, reason: m });
    return null;
  }, E2("Ciudad cambiada.", "City changed."));
}

/* Pedido de borrado: entra a Cambios sensibles y otra persona lo aprueba (30 días de gracia después). */
export async function pedirBorrado(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    if (u.staff) return E2("Es del equipo de To’Latino: quítale el rol en Sistema › Equipo antes.", "It belongs to the To’Latino team: remove the role in System › Team first.");
    const ya = (await c.query(`select 1 from sensitive_changes where type = 'deleteUser' and target_id = $1 and status = 'pending'`, [u.id])).rowCount;
    if (ya) return E2("Ya hay un pedido de borrado en la cola.", "There is already a deletion request in the queue.");
    const cs = (await c.query<{ id: string }>(
      `insert into sensitive_changes (type, target_kind, target_id, city_id, reason, requested_by) values ('deleteUser', 'user', $1, $2, $3, $4) returning id`, [u.id, u.city_id, m, s.id])).rows[0]!;
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('cambio', 'sensitive_change', $1, $2)`, [cs.id, u.city_id]);
    await auditar(c, { actor: s.id, action: "usuario.borrado.pedir", targetKind: "user", targetId: u.id, city: u.city_id, after: { pedido: cs.id }, reason: m });
    return null;
  }, E2("En la cola de Cambios sensibles.", "In the Sensitive changes queue."));
}

/* Restaurar una cuenta borrada dentro de los 30 días de gracia (solo un Admin). */
export async function restaurarCuenta(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s0 = await staff();
  if (s0?.role !== "admin") return no(E2("Solo un Admin restaura una cuenta.", "Only an Admin restores an account."));
  return hacer(id, ["retirar"], motivo, async (c, s, u, m) => {
    if (u.status !== "deleted_pending" || !u.delete_at || new Date(u.delete_at).getTime() < Date.now()) return E2("Esta cuenta ya no se puede restaurar.", "This account can no longer be restored.");
    await c.query(`update users set status = 'active', delete_at = null, status_until = null, status_reason = null where id = $1`, [u.id]);
    await ponerCuentaAlDia(c, u.id); // vuelve con la sanción que siga viva, si la hay
    await auditar(c, { actor: s.id, action: "usuario.restaurar", targetKind: "user", targetId: u.id, city: u.city_id, before: { estado: "borrada" }, after: { estado: "activa" }, reason: m });
    return null;
  }, E2("Cuenta restaurada.", "Account restored."), { borrada: true });
}

/* Exportar sus datos (pedido de privacidad que llega por Soporte). 23 dic (S-73) · Con el permiso, la ciudad, el motivo y un caso ABIERTO de esa persona sobre su
   cuenta (lib/datos/pedido-equipo.ts). El archivo le llega a ELLA, por el camino de «Descargar mis datos»: aquí no se arma ni se baja nada, y la acción no devuelve
   ningún enlace. Guardianes verComoTapado y exportacionEnFlujo. */
export async function exportarDatos(id: string, motivo: string, caso: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const { pedirParaLaPersona } = await import("@/lib/datos/pedido-equipo");
  return hacer(id, ["exportar"], motivo, async (c, s, u, m) => {
    const r = await pedirParaLaPersona(c, { persona: u.id, caso });
    if (!r.ok) return E2(r.es, r.en);
    await auditar(c, { actor: s.id, action: "usuario.exportar", targetKind: "user", targetId: u.id, city: u.city_id, after: { caso: r.caso, para: "la persona" }, reason: m });
    return null;
  }, E2("Pedido. Le avisamos a la persona cuando esté listo; lo baja en Mi cuenta. Quedó en la auditoría.", "Requested. We tell the person when it’s ready; they download it in My account. It’s in the audit log."));
}

/* 9d · «Ver como» (L189): qué guarda To'Latino de la persona, en SOLO LECTURA: de cada parte, cuántos hay, con quién y la fecha (lib/ver-como.ts:
   solo las columnas de ver-como.json y según el permiso de quien mira; nunca lo que alguien escribió; S-73). El motivo queda en la auditoría ANTES de ver. */
export async function verComo(id: string, motivo: string): Promise<ResAdm & { partes?: ParteVista[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let partes: ParteVista[] = [];
  const r = await hacer(id, ["ver"], motivo, async (c, s, u, m) => {
    await auditar(c, { actor: s.id, action: "usuario.ver_como", targetKind: "user", targetId: u.id, city: u.city_id, after: { vista: "solo lectura" }, reason: m });
    const { datosDeCuenta, paraElEquipo } = await import("@/lib/datos/exportar"), { vistaPrevia } = await import("@/lib/ver-como");
    await ponerAcceso(c, { equipo: s.id }); // E5 · las partes con RLS (papeles del repartidor) las lee el equipo, declarado
    partes = await vistaPrevia(paraElEquipo(await datosDeCuenta(u.id, c)), c, s);
    // D-4 (cambio 10) · «Ver como» nunca lleva la placa ni el VIN (ni los últimos 4).
    const { sinPlacaNiVin } = await import("@/lib/vehiculos");
    partes = partes.map((p) => ({ ...p, filas: p.filas.map((f) => sinPlacaNiVin(f)) }));
    return null;
  }, E2("Solo lectura. Quedó en la auditoría.", "Read only. It is in the audit log."), { borrada: true });
  return r.ok ? { ...r, partes } : r;
}

/* 9d · Fusionar cuentas (L186): una persona del equipo lo pide (aquí) y OTRA lo aplica en Colas › Cambios sensibles. Todo lo de ESTA cuenta pasa a
   la cuenta del teléfono que se escribe; esta queda fusionada (no entra). */
export async function pedirFusion(id: string, telefono: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const falta: { s: Staff | null; tel: string; ciudad: string | null } = { s: null, tel: "", ciudad: null }; // S-45 · no hay cuenta con ese teléfono: queda en la auditoría
  const t = String(telefono ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""), tel = `+1${t}`, bien = /^[2-9]\d{9}$/.test(t);
  let otra: string | null = null;
  return hacer(id, ["editar"], motivo, async (c, s, u, m, E2) => {
    if (!bien) return E2("Escribe los 10 números del teléfono de la otra cuenta.", "Write the 10 digits of the other account’s phone number.");
    const h = (await c.query<{ id: string; status: string; phone: string | null }>(`select id::text, status, phone from users where id = $1::uuid`, [otra])).rows[0];
    if (!h) { falta.s = s; falta.tel = tel; falta.ciudad = u.city_id; return E2("No hay una cuenta con ese teléfono.", "There is no account with that phone number."); }
    // El teléfono cambió de cuenta mientras se bloqueaban las dos: no se toma otra fuera de orden.
    if (h.phone !== tel) { otra = null; return E2("Ese teléfono acaba de cambiar de cuenta: inténtalo otra vez.", "That phone number just changed accounts: try again."); }
    if (h.id === u.id) return E2("Ese es el teléfono de esta misma cuenta.", "That is this same account’s phone number.");
    // 30 nov (0258) · La otra punta tampoco es su propia persona (juntar una cuenta con la suya): lo pide otra persona del equipo.
    if (await esSuPersona(c, s.id, h.id)) return E2("Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: lo pide otra persona del equipo.", "That phone belongs to your account, or one merged with yours: another team member requests it.");
    if (["deleted", "merged"].includes(h.status)) return E2("La otra cuenta está borrada o fusionada.", "The other account is deleted or merged.");
    if ((await c.query(`select 1 from sensitive_changes where type = 'mergeUser' and target_id = $1 and status = 'pending'`, [u.id])).rowCount) return E2("Ya hay un pedido de fusión en la cola.", "There is already a merge request in the queue.");
    // S-113 · Lo que impide unirlas se dice ya al pedirlo, con las dos bloqueadas; al aplicarlo se vuelve a mirar.
    const AU = await import("@/lib/datos/al-unir"), mot = await AU.porQueNo(c, s, u.id, h.id);
    if (mot.length) { const d = AU.enUnaLinea(mot); return E2(d.es, d.en); }
    const cs = (await c.query<{ id: string }>(
      `insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ('mergeUser', 'user', $1, $2, $3::jsonb, $4, $5) returning id`,
      [u.id, u.city_id, JSON.stringify({ into: h.id }), m, s.id])).rows[0]!;
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('cambio', 'sensitive_change', $1, $2)`, [cs.id, u.city_id]);
    await auditar(c, { actor: s.id, action: "usuario.fusion.pedir", targetKind: "user", targetId: u.id, city: u.city_id, after: { pedido: cs.id, hacia: h.id }, reason: m });
    return null;
  }, E2("En la cola de Cambios sensibles: lo aplica otra persona del equipo.", "In the Sensitive changes queue: another team member applies it."), {
    // Las dos cuentas, siempre en el mismo orden (por id), como fusionar: dos pedidos cruzados se esperan, no se traban.
    antes: async (c) => {
      if (!bien) return;
      otra = (await c.query<{ id: string }>(`select id::text from users where phone = $1`, [tel])).rows[0]?.id ?? null;
      await c.query(`select id from users where id = any ($1::uuid[]) order by id for update`, [otra ? [id, otra] : [id]]);
    },
    // S-113 · Toda negativa queda en la auditoría: quién la pidió, de cuál y hacia cuál. Sin el porqué: el historial lo lee gente que quizá no ve esa sección.
    negada: async (s, m) => {
      if (falta.s) return; // un teléfono sin cuenta deja su propio rastro, abajo
      await tx(async (c) => {
        const de = (await c.query<{ id: string; ciudad: string | null }>(`select id::text, home_city_id as ciudad from users where id = $1::uuid`, [id])).rows[0];
        if (de) await auditar(c, { actor: s.id, action: "usuario.fusion.negada", targetKind: "user", targetId: de.id, city: de.ciudad, after: otra ? { hacia: otra } : null, reason: m });
      });
    },
  }).finally(async () => { if (falta.s) await (await import("@/lib/admin-busqueda-rastro")).rastroSinResultado(falta.s, { tel: falta.tel }, "usuarios.fusion", { ciudad: falta.ciudad }); });
}

/* 5i · Usuarios 360° › Comunidad › «Abrir caso de red de cuentas» (MEM 699): seguidores o votos desde el mismo dispositivo que esta cuenta.
   Abre (o reúsa, si ya está abierto) el caso en la cola Reportes de usuario (repUsr) con la marca «red» y el motivo; lo decide una persona
   en Colas, con su escalera de sanciones y la apelación. Queda en la auditoría. */
export async function usrCasoRed(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, ["editar", "retirar"], motivo, async (c, s, u, m) => {
    if (u.staff) return E2("Es del equipo de To’Latino: se revisa desde Sistema › Equipo.", "It belongs to the To’Latino team: it is reviewed from System › Team.");
    const { marcar } = await import("@/lib/moderacion");
    const caso = await marcar(c, { kind: "user", id: u.id, regla: "red", autor: u.id, ciudad: u.city_id, detalle: `Abierto por el equipo desde Usuarios 360°: ${m}` });
    if (!caso) return E2("Esta cuenta no tiene ciudad: el caso no tiene a qué cola ir.", "This account has no city: the case has no queue to go to.");
    await auditar(c, { actor: s.id, action: "usuario.red.caso", targetKind: "user", targetId: u.id, city: u.city_id, before: { caso: "sin caso de red" }, after: { caso: "abierto en Reportes de usuario" }, reason: m });
    return null;
  }, E2("Caso abierto en Colas › Reportes de usuario.", "Case opened in Queues › User reports."));
}

/* 8d · Usuarios 360° › Seguridad › Llaves de acceso: revocar una llave de la persona (ya no entra con ella; sigue entrando con el código y puede
   agregar otra). usr:editar, con motivo; en la misma transacción: la llave, su cambio de cuenta, su libro y la auditoría. Después, el aviso crit
   cuenta_llave_quitada (sin interruptor). */
export async function llaveRevocar(id: string, llaveId: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof llaveId !== "string" || !/^\d{1,18}$/.test(llaveId)) return no(E2("Esa llave no existe.", "That key does not exist."));
  let nombre: string | null = null, quien = "";
  const r = await hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    nombre = await (await import("@/lib/llaves/llaves")).revocarEn(c, s.id, u.id, llaveId, m);
    if (!nombre) return E2("Esa llave ya no entra.", "That key no longer works.");
    quien = u.id;
    await auditar(c, { actor: s.id, action: "usuario.llave.revocar", targetKind: "user", targetId: u.id, city: u.city_id, before: { llave: `viva en ${nombre}` }, after: { llave: "revocada", ref: { llave: llaveId } }, reason: m });
    return null;
  }, E2("Esa llave ya no entra a la cuenta. Le avisamos.", "That key no longer signs in to the account. We let them know."));
  if (r.ok && nombre && quien) await (await import("@/lib/avisos")).avisar(quien, "cuenta_llave_quitada", { dispositivo: nombre, motivo: { es: "la quitó el equipo de To'Latino", en: "the To'Latino team removed it" } }, { href: "/cuenta/ajustes/privacidad", ref: ["passkey", llaveId] });
  return r;
}

/* 8c · Usuarios 360° › Avisos push: revocar un teléfono de la persona (deja de recibir push; al volver a abrir la app con su sesión puede volver a
   encenderlos ella). usr:editar, con motivo; queda en el historial. Nunca se ve ni se guarda el token: solo su huella. */
export async function pushRevocar(id: string, tokenId: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof tokenId !== "string" || !/^\d{1,18}$/.test(tokenId)) return no(E2("Ese teléfono no existe.", "That phone does not exist."));
  return hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    const t = (await c.query<{ label: string | null; app: string; provider: string }>(`select label, app, provider from push_tokens where id = $1 and user_id = $2 and revoked_at is null for update`, [tokenId, u.id])).rows[0];
    if (!t) return E2("Ese teléfono ya no recibe avisos.", "That phone no longer receives notices.");
    await c.query(`update push_tokens set revoked_at = now(), revoked_reason = 'admin', revoked_by = $3 where id = $1 and user_id = $2`, [tokenId, u.id, s.id]);
    await auditar(c, { actor: s.id, action: "usuario.push.revocar", targetKind: "user", targetId: u.id, city: u.city_id, before: { avisos: `encendidos en ${t.label ?? "un teléfono"}` }, after: { avisos: "revocados", ref: { token: tokenId } }, reason: m });
    return null;
  }, E2("Ese teléfono ya no recibe avisos.", "That phone no longer receives notices."));
}

/* 9n-3 · Enviar mensaje del equipo a una persona (AdminMessage): por la app (campana y push) o por SMS. usr:editar, con motivo interno, auditoría y la fila de
   admin_messages (solo inserción). Tope contra el abuso: 30 por hora por persona del equipo y 3 al día por destinatario (el SMS cuesta y molesta); el SMS pide
   el teléfono verificado. El texto va tal cual (sin enlaces: la persona ve lo que le llega en su cuenta). El aviso respeta STOP y las horas de silencio. */
const MSG_HORA = 30, MSG_DIA_DESTINO = 3;
export async function enviarMensaje(id: string, canal: string, texto: string, motivo: string, textoEn = ""): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (canal !== "sms" && canal !== "push") return no(E2("Elige por dónde se manda.", "Pick how it is sent."));
  const t = motivoOk(texto).replace(/\s+/g, " ");
  const en = motivoOk(textoEn).replace(/\s+/g, " ") || t;
  if (t.length < 3) return no(E2("Escribe el mensaje.", "Write the message."));
  if (t.length > 280 || en.length > 280) return no(E2("El mensaje es de hasta 280 letras.", "The message is up to 280 letters."));
  if (/https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|co|io|us|app|link)\b/i.test(`${t} ${en}`)) return no(E2("El mensaje no lleva enlaces: la persona ve lo que le llega en su cuenta.", "The message has no links: the person sees what arrives in their account."));
  let enviado = false;
  const r = await hacer(id, ["editar"], motivo, async (c, s, u, m) => {
    if (canal === "sms" && !u.phone_ok) return E2("Su teléfono no está verificado: manda el mensaje por la app.", "Their phone is not verified: send the message through the app.");
    // El tope se cuenta DENTRO de la transacción y con la persona del equipo bloqueada: dos mensajes a la vez no se pasan del tope.
    if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-02: admin_messages tiene RLS (el equipo)
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`msg-equipo:${s.id}`]);
    const h = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where by_staff = $1 and at > now() - interval '1 hour'`, [s.id])).rows[0]!.n;
    if (h >= MSG_HORA) return E2(`Ya mandaste ${MSG_HORA} mensajes en la última hora. Espera un rato.`, `You already sent ${MSG_HORA} messages in the last hour. Wait a while.`);
    const d = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where target_kind = 'user' and target_id = $1 and at > now() - interval '1 day'`, [u.id])).rows[0]!.n;
    if (d >= MSG_DIA_DESTINO) return E2(`A esta persona ya le llegaron ${MSG_DIA_DESTINO} mensajes del equipo hoy. Espera a mañana.`, `This person already received ${MSG_DIA_DESTINO} messages from the team today. Wait until tomorrow.`);
    await c.query(`insert into admin_messages (target_kind, target_id, user_id, city_id, channel, body, reason, by_staff) values ('user', $1::text, $1::uuid, $2, $3, $4, $5, $6)`, [u.id, u.city_id, canal, t, m, s.id]);
    await auditar(c, { actor: s.id, action: "usuario.mensaje", targetKind: "user", targetId: u.id, city: u.city_id, after: { canal: canal === "sms" ? "SMS" : "App", mensaje: t.slice(0, 120) }, reason: m });
    enviado = true;
    return null;
  }, canal === "sms" ? E2("Mensaje enviado por SMS (y en su campana). Quedó en la auditoría.", "Message sent by SMS (and in their bell). It is in the audit log.") : E2("Mensaje enviado a su app. Quedó en la auditoría.", "Message sent to their app. It is in the audit log."));
  if (r.ok && enviado) {
    const { avisar } = await import("@/lib/avisos");
    await avisar(id, canal === "sms" ? "msg_equipo_sms" : "msg_equipo", { texto: t, texto_en: en }, { href: "/cuenta", ref: ["admin_message", id] });
  }
  return r;
}
