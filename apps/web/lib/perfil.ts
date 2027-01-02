import "server-only";
import { consumirCodigo, dispositivo, guardarPerfil, normalizarTelefono, pedirCodigo, ErrorCuenta, type Yo } from "./cuenta";
import { TOPE_DENTRO } from "./codigos-textos";
import { db, tx } from "./db";
import type { PruebaLlave } from "./llaves/llaves";
import { dentroDelTope } from "./topes";

/* Mi cuenta · Perfil, Teléfono, Avisos, Mi ciudad, Privacidad y Borrar (diseño profV, phoneV, notifV, cityV, privV, delV).
   Todo lo decide el servidor; cada cambio sensible queda en account_changes. */
type Bi = { es: string; en: string };
export type ResP = { ok: true; codigoPrueba?: string } | { ok: false; msg: Bi; campo?: string; revision?: import("./moderacion-comun").RevisionVista };
const no = (es: string, en: string, campo?: string): ResP => ({ ok: false, msg: { es, en }, campo });
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const ERR: Record<string, [string, string]> = {
  telefono_invalido: ["Escribe los 10 números.", "Enter all 10 digits."], espera: ["Espera un momento para pedir otro código.", "Wait a moment to ask for another code."],
  demasiados: [TOPE_DENTRO.es, TOPE_DENTRO.en], sin_proveedor: ["No pudimos mandar el código ahora. Prueba más tarde.", "We could not send the code right now. Try later."],
  de_baja: ["Ese número pidió no recibir mensajes de To'Latino. Desde ese teléfono, responde START al último mensaje nuestro y pide el código otra vez.", "That number asked not to get messages from To'Latino. From that phone, reply START to our last text and ask for the code again."],
  baja_tope: ["Hoy ya probaste muchos números. Intenta mañana.", "You tried a lot of numbers today. Try tomorrow."],
  codigo_incorrecto: ["Ese código no es. Revísalo.", "That code is not right. Check it."], codigo_vencido: ["El código venció. Pide uno nuevo.", "The code expired. Ask for a new one."],
};
const deError = (e: unknown): ResP => { const k = e instanceof ErrorCuenta ? e.codigo : ""; if (e instanceof ErrorCuenta && k === "espera" && e.detalle) return no(e.detalle.es, e.detalle.en); const m = ERR[k] ?? ["No se pudo. Prueba de nuevo.", "Could not do it. Try again."]; return no(m[0], m[1]); };

/* ── Perfil ── */
export async function perfilDe(userId: string) {
  return (await db().query<{ first: string | null; last: string | null; nick: string | null; email: string | null; verif: boolean; foto: string | null; quitada: string | null; phone: string; ciudad: string | null }>(
    `select u.first_name as first, u.last_name as last, u.nick, u.email::text as email, coalesce(u.email_verified, false) as verif, u.photo_url as foto, u.photo_removed_reason as quitada, u.phone,
            (select c.name || ', ' || c.state from cities c where c.id = u.home_city_id) as ciudad
       from users u where u.id = $1`, [userId])).rows[0] ?? null;
}
/* Seguridad · S-45 · Cada correo nuevo que pide una persona cuenta en su tope ANTES de mirar nada, se guarde o no. Quitar el correo no mira nada y no cuenta. */
const CORREO_TOPE = 5, CORREO_VENTANA_S = 600, CORREO_DIA = 10;
/* Y al día: cada intento deja su fila (sin el correo) en la auditoría de la persona, y de ahí se cuenta (los contadores de lib/topes.ts se purgan a los 10 min).
   De uno en uno por persona; con el día lleno ya no se suma. Si la base no responde, no (cerrado). */
async function correoCabeHoy(userId: string): Promise<boolean> {
  try {
    return await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('correo_dia:' || $1))`, [userId]);
      const n = (await c.query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_kind = 'user' and actor_id = $1 and action = 'cuenta.correo_intento' and at > now() - interval '1 day'`, [userId])).rows[0]?.n ?? CORREO_DIA;
      if (n >= CORREO_DIA) return false;
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id) values ('user', $1, 'cuenta.correo_intento', 'user', $1)`, [userId]);
      return true;
    });
  } catch { return false; }
}
const correoUsado = () => no("Ese correo ya está en otra cuenta.", "That email is on another account.", "email");
export async function guardarPerfilTodo(u: Yo, p: { first: string; last: string; nick?: string; email?: string }): Promise<ResP> {
  const first = String(p.first ?? "").trim(), last = String(p.last ?? "").trim(), email = String(p.email ?? "").trim().toLowerCase();
  if (first.length < 2) return no("Escribe tu nombre.", "Enter your first name.", "first");
  if (!last) return no("Escribe tu apellido.", "Enter your last name.", "last");
  if (email && !EMAIL.test(email)) return no("Revisa el correo.", "Check the email.", "email");
  await guardarPerfil({ first: first.slice(0, 24), last: last.slice(0, 24), nick: String(p.nick ?? "").slice(0, 20) });
  const antes = (await db().query<{ e: string | null }>(`select email::text as e from users where id = $1`, [u.id])).rows[0]?.e ?? null;
  if ((antes ?? "") !== email) {
    if (email && !(await dentroDelTope("correo_cambiar", u.id, CORREO_TOPE, CORREO_VENTANA_S))) return no("Cambiaste el correo muchas veces. Prueba en unos minutos.", "You changed the email many times. Try in a few minutes.", "email");
    if (email && !(await correoCabeHoy(u.id))) return no("Cambiaste el correo muchas veces hoy. Prueba mañana.", "You changed the email many times today. Try tomorrow.", "email");
    const usado = email ? (await db().query(`select 1 from users where email = $1 and id <> $2`, [email, u.id])).rowCount : 0;
    if (usado) return correoUsado();
    try { await tx(async (c) => {
      await c.query(`update users set email = nullif($2, ''), email_verified = false where id = $1`, [u.id, email]);
      await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'email', $2, $3, 'user')`, [u.id, antes, email || null]);
    }); } catch (e) { if ((e as { code?: string }).code === "23505") return correoUsado(); throw e; } // otra cuenta lo guardó a la vez (la columna es única)
  }
  return { ok: true };
}
/* La foto: una que la persona subió (media de dueño «user») o ninguna. */
export async function fotoPerfil(userId: string, mediaId: string | null): Promise<ResP> {
  if (mediaId === null) {
    await tx(async (c) => {
      await c.query(`update users set photo_url = null where id = $1`, [userId]);
      await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'photo', 'foto', null, 'user')`, [userId]);
    });
    return { ok: true };
  }
  if (!/^[0-9a-f-]{36}$/.test(mediaId)) return no("Esa foto no existe.", "That photo does not exist.");
  const m = (await db().query<{ url: string }>(`select url from media where id = $1::uuid and uploaded_by = $2 and owner_kind = 'user' and owner_id = $2::text and status = 'visible' and not rev_sin_c2 and not private`, [mediaId, userId])).rows[0];
  if (!m) return no("Esa foto no existe.", "That photo does not exist.");
  await tx(async (c) => {
    await c.query(`update users set photo_url = $2, photo_removed_reason = null where id = $1`, [userId, m.url]);
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'photo', null, 'foto', 'user')`, [userId]);
  });
  return { ok: true };
}

/* ── Cambiar el teléfono: un código al número nuevo ── */
const NUMEROS_DIA = 10; // números distintos que una persona puede probar al día
/* Seguridad · S-45 · Pedir el código responde igual tenga o no cuenta ese número: el mismo camino, el mismo código y los mismos topes. Si ya tiene cuenta lo
   dice cambiarTelefono, solo a quien escribió el código que llegó a ese número. Guardián respuestaIgualConOSinCuenta. */
export async function codigoTelNuevo(u: Yo, entrada: string): Promise<ResP> {
  const tel = normalizarTelefono(String(entrada ?? ""));
  if (!tel) return no("Escribe los 10 números.", "Enter all 10 digits.", "ph");
  if (tel === u.phone) return no("Es el mismo número que ya tienes.", "That is the number you already have.", "ph");
  // S-78 · A un número que pidió STOP no se le manda: se dice, con sesión y pocos números al día.
  const b = await (await import("./sms/baja")).mirarBaja("baja_tel", u.id, tel, NUMEROS_DIA);
  if (b !== "no") return { ...deError(new ErrorCuenta(b === "baja" ? "de_baja" : b === "tope" ? "baja_tope" : "sin_proveedor")), campo: "ph" } as ResP;
  try { const r = await pedirCodigo(tel, "phone_change"); return { ok: true, codigoPrueba: r.codigoPrueba }; } catch (e) { return deError(e); }
}
export async function cambiarTelefono(u: Yo, entrada: string, codigo: string): Promise<ResP> {
  const tel = normalizarTelefono(String(entrada ?? ""));
  if (!tel) return no("Escribe los 10 números.", "Enter all 10 digits.", "ph");
  const H = await import("./huella-baneo");
  const r = await tx(async (c) => {
    const v = await consumirCodigo(c, tel, "phone_change", String(codigo ?? ""));
    if (v !== "ok") return v;
    await c.query("savepoint cambio");
    const x = await c.query(`update users set phone = $2, phone_verified_at = now() where id = $1 and not exists (select 1 from users where phone = $2) returning 1`, [u.id, tel]);
    if (!x.rowCount) return "usado";
    // KR · El número de un baneo grave de antes: se deshace el cambio, nunca el código gastado.
    const h = await H.mirarHuella(c, tel);
    if (h) { await c.query("rollback to savepoint cambio"); return h; }
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'phone', $2, $3, 'user')`, [u.id, u.phone, tel]);
    // S-94 · Con el número nuevo, un aparato del que ya se había salido no conserva el trato de conocido.
    await c.query(`update sessions set salio_solo = false where user_id = $1 and salio_solo and device is distinct from $2::uuid`, [u.id, await dispositivo(false)]);
    return "ok";
  }).catch((e) => { if ((e as { code?: string })?.code === "23505") return "usado" as const; throw e; }); // otra cuenta lo confirmó a la vez (la columna es única)
  if (typeof r === "object") return { ...no(H.TEXTO_NUMERO.es, H.TEXTO_NUMERO.en, "code"), revision: H.vistaDe(r, await dispositivo(false), await (await import("./zona-servidor")).zonaDePersona(u.id)) } as ResP;
  if (r === "ok") {
    // 9l · «Cambiaste tu número» al número VIEJO (L322): si no fue la persona, se entera ahí (ya no tiene cuenta: va como SMS a un teléfono, en su idioma).
    const base = (process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "");
    const A = await import("./avisos"), datos = { ultimos: tel.slice(-4), enlace: `${base}/soporte` };
    const sms = await A.avisarTelefono(u.phone, "cuenta_tel_cambio", datos, { ref: ["user", u.id], en: u.lang === "en" });
    // S-78 · El número viejo pidió STOP: no le llega el SMS, así que la alerta queda en la campana de la cuenta.
    if (sms === "baja") await A.avisar(u.id, "cuenta_tel_cambio", datos, { ref: ["user", u.id], href: "/soporte", sinSms: true });
    return { ok: true };
  }
  if (r === "usado") return no("Ese número ya tiene una cuenta en To'Latino. Si es tuyo, entra con él.", "That number already has a To'Latino account. If it is yours, sign in with it.", "ph");
  const m = ERR[r]!; return no(m[0], m[1], "code");
}

/* ── Avisos: se guardan hoy; se aplican cuando salgan los avisos ── */
/* 6j · Eventos: evt = «Boletos y cambios» (lo que no es crítico), evtR = «Recordatorios» (el día antes y «¡Es hoy!»), evtG = «Eventos que
   guardas». Lo crítico de Eventos no tiene interruptor (plantillas del grupo `events` sin pref, y las `crit`). */
/* 7h · cpa = «Hablar con El Compa por WhatsApp y SMS»: APAGADO de fábrica. Solo con esto encendido El Compa contesta con los datos de la cuenta a
   ese teléfono verificado (lib/compa/canales.ts); encenderlo o apagarlo queda anotado en la base (compa_canal_consent). */
/* 9h · mkt = «Novedades de To'Latino» (las campañas de Crecimiento): APAGADO de fábrica. Encenderlo enciende también su push (mkt_push: Apple 4.5.4 pide
   que el push de mercadeo sea algo que la persona eligió); apagarlo apaga los dos. Las campañas nunca llegan a quien no lo encendió (guardián campanaConPermiso). */
// 18 dic (0483) · Comunidad por tipo: comentarios (comcm), respuestas y menciones (comrs), Me gusta y votos (comrx), «al teléfono» (compush); «com» = lo demás.
// 21 dic (0503, mandato D de Auto) · veh = «Recordatorios de tu carro» (veh_recordatorio y veh_retiro; el progreso del taller no depende de esto: cambio 22).
// 24 dic (COM-22) · res = «Respuesta a tus reseñas» (resena_resp): apagado, queda solo en la campana.
// 23 dic (0841, Hogar H-7) · casa = «Recordatorios de tu casa» (casa_recordatorio).
export const AVISOS = ["ord", "cit", "emp", "com", "comcm", "comrs", "comrx", "compush", "dig", "msg", "evt", "evtR", "evtG", "hoy", "of", "mailR", "mailW", "quiet", "cpa", "mkt", "casa", "res", "veh"] as const;
export const AVISOS_DEF: Record<(typeof AVISOS)[number], boolean> = { ord: true, cit: true, emp: true, com: true, comcm: true, comrs: true, comrx: true, compush: true, dig: false, msg: true, evt: true, evtR: true, evtG: true, hoy: true, of: false, mailR: true, mailW: false, quiet: true, res: true, veh: true, casa: true, cpa: false, mkt: false };
export async function avisosDe(userId: string) {
  const p = (await db().query<{ p: Record<string, boolean> }>(`select notif_prefs as p from users where id = $1`, [userId])).rows[0]?.p ?? {};
  return Object.fromEntries(AVISOS.map((k) => [k, typeof p[k] === "boolean" ? p[k] : AVISOS_DEF[k]])) as Record<(typeof AVISOS)[number], boolean>;
}
export async function guardarAviso(userId: string, k: string, v: boolean): Promise<ResP> {
  if (!(AVISOS as readonly string[]).includes(k)) return no("Ese aviso no existe.", "That notification does not exist.");
  if (k === "mkt") await db().query(`update users set notif_prefs = notif_prefs || jsonb_build_object('mkt', $2::boolean, 'mkt_push', $2::boolean) where id = $1`, [userId, v === true]);
  else await db().query(`update users set notif_prefs = notif_prefs || jsonb_build_object($2::text, $3::boolean) where id = $1`, [userId, k, v === true]);
  return { ok: true };
}

/* ── Mi ciudad: se cambia cada 30 días, solo a una ciudad abierta ── */
export async function ciudadDe(userId: string) {
  const [u, c] = await Promise.all([
    db().query<{ id: string | null; name: string | null; estado: string | null; desde: string | null; puede: string | null; ok: boolean }>(
      `select u.home_city_id as id, c.name, c.state as estado, to_char(coalesce(u.home_city_changed_at, u.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde,
              to_char((coalesce(u.home_city_changed_at, u.created_at) + interval '30 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as puede,
              (u.home_city_changed_at is null or u.home_city_changed_at <= now() - interval '30 days') as ok
         from users u left join cities c on c.id = u.home_city_id where u.id = $1`, [userId]),
    db().query<{ id: string; name: string; estado: string; negocios: number }>(
      `select c.id, c.name, c.state as estado, (select count(*)::int from businesses b where b.city_id = c.id and b.status = 'active') as negocios from cities c where ciudad_abierta_para(c.id, $1::uuid) order by c.name`, [userId]),
  ]);
  return { ...u.rows[0]!, abiertas: c.rows };
}
export async function cambiarCiudad(userId: string, cityId: string): Promise<ResP> {
  return tx(async (c) => {
    const u = (await c.query<{ cur: string | null; ok: boolean }>(`select home_city_id as cur, (home_city_changed_at is null or home_city_changed_at <= now() - interval '30 days') as ok from users where id = $1 for update`, [userId])).rows[0];
    if (!u) return no("Entra otra vez.", "Sign in again.");
    if (u.cur === cityId) return no("Ya es tu ciudad.", "It is already your city.");
    if (!u.ok) return no("Tu ciudad se cambia cada 30 días.", "Your city can change every 30 days.");
    const ok = (await c.query(`select 1 from cities where id = $1 and ciudad_abierta_para(id, $2::uuid)`, [String(cityId ?? ""), userId])).rowCount;
    if (!ok) return no("Esa ciudad todavía no está abierta.", "That city is not open yet.");
    await c.query(`update users set home_city_id = $2, home_city_changed_at = now() where id = $1`, [userId, cityId]);
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'city', $2, $3, 'user')`, [userId, u.cur, cityId]);
    return { ok: true } as ResP;
  });
}

/* ── Privacidad: sesiones abiertas ── */
export async function sesionesDe(userId: string, actual: string | null) {
  // 9m · De una de las cuatro apps: cuál, su versión y su build (L1181: «Este iPhone · To'Latino 1.0 (12)», como en Usuarios 360°).
  return (await db().query<{ id: string; ua: string | null; ip: string | null; visto: string; esta: boolean; app: string; plat: string; ver: string | null; build: number | null; so: string | null }>(
    `select s.id::text, s.user_agent as ua, host(s.ip) as ip, to_char(coalesce(s.last_seen_at, s.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as visto, s.token_hash = $2 as esta,
            s.app, s.platform as plat, s.app_version as ver, s.app_build as build, s.os_version as so
       from sessions s where s.user_id = $1 and s.signed_out_at is null and s.expires_at > now() order by (s.token_hash = $2) desc, coalesce(s.last_seen_at, s.created_at) desc limit 200`, [userId, actual ?? ""])).rows;
}
/* S-94 · Los aparatos de los que la persona ya salió y que siguen siendo conocidos (la misma cuenta que lib/codigos.ts › esConocido): uno por aparato, sin los que tienen una sesión abierta. */
export async function aparatosSalidos(userId: string) {
  return (await db().query<{ id: string; ua: string | null; visto: string; app: string; plat: string; ver: string | null; build: number | null }>(
    `select * from (select distinct on (s.device) s.id::text, s.user_agent as ua, to_char(s.signed_out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as visto, s.app, s.platform as plat, s.app_version as ver, s.app_build as build
       from sessions s where s.user_id = $1 and s.device is not null and s.salio_solo and s.signed_out_at is not null and not s.blocked and s.expires_at > now()
        and not exists (select 1 from sessions r where r.user_id = s.user_id and r.device = s.device and (r.signed_out_at is null and r.expires_at > now() or r.signed_out_at >= s.created_at and not r.salio_solo))
        and not exists (select 1 from blocked_devices b where b.device = s.device and b.lifted_at is null)
      order by s.device, s.signed_out_at desc) x order by visto desc limit 200`, [userId])).rows;
}
/* «Olvidar»: ese aparato deja de ser conocido en esta cuenta; para entrar ahí hará falta el código como en uno nuevo. Nunca el aparato desde donde se pide. */
export async function olvidarAparato(userId: string, id: string, actual: string | null): Promise<ResP> {
  if (!/^[0-9a-f-]{36}$/.test(String(id))) return no("Ese dispositivo no existe.", "That device does not exist.");
  const r = await db().query(
    `with a as (select (select device from sessions where id = $1::uuid and user_id = $2) as otro, (select device from sessions where token_hash = $3 and user_id = $2) as este)
     update sessions s set signed_out_at = coalesce(signed_out_at, now()), salio_solo = false from a
      where s.user_id = $2 and s.device = a.otro and s.device is distinct from a.este and (signed_out_at is null or salio_solo)`, [id, userId, actual ?? ""]);
  return r.rowCount ? { ok: true } : no("Ese dispositivo ya estaba olvidado.", "That device was already forgotten.");
}
export async function cerrarSesionOtra(userId: string, id: string, actual: string | null): Promise<ResP> {
  if (!/^[0-9a-f-]{36}$/.test(String(id))) return no("Esa sesión no existe.", "That session does not exist.");
  // S-94 · Se cierra el aparato entero (todas sus sesiones de esta cuenta), y deja de ser conocido. Si es una sesión vieja de ESTE mismo aparato, solo ella, y sigue siendo conocido.
  const r = await db().query(
    `with a as (select (select device from sessions where id = $1::uuid and user_id = $2) as otro, (select device from sessions where token_hash = $3 and user_id = $2) as este)
     update sessions s set signed_out_at = now(), salio_solo = coalesce(s.device = a.este, false) from a
      where s.user_id = $2 and s.signed_out_at is null and s.token_hash <> $3 and (s.id = $1::uuid or (s.device = a.otro and s.device is distinct from a.este))`, [id, userId, actual ?? ""]);
  return r.rowCount ? { ok: true } : no("Esa sesión ya estaba cerrada.", "That session was already closed.");
}

/* ── Borrar la cuenta: código a tu teléfono, 30 días para arrepentirte ── */
const POR = new Set(["uso", "avisos", "priv", "ciudad", "otra"]);
export async function codigoBorrar(u: Pick<Yo, "phone">): Promise<ResP> {
  try { const r = await pedirCodigo(u.phone, "account_delete"); return { ok: true, codigoPrueba: r.codigoPrueba }; } catch (e) { return deError(e); }
}
/* 9t · Se confirma con el código por SMS (account_delete) o con la llave de acceso: una prueba de lib/llaves/llaves.ts confirmarConLlave
   de ESTE propósito, que se gasta aquí dentro (usarConfirmacionEn; la del archivo no sirve). Guardián confirmarConLlave. */
export async function borrarCuenta(u: Pick<Yo, "id" | "phone">, codigo: string | PruebaLlave, por: string): Promise<ResP> {
  const r = await tx(async (c) => {
    const v = typeof codigo === "string" ? await consumirCodigo(c, u.phone, "account_delete", codigo)
      : await (await import("./llaves/llaves")).usarConfirmacionEn(c, u, codigo, "account_delete");
    if (v !== "ok") return v;
    // Si ya había un borrado en marcha, no se anota otro.
    const n = await c.query(`update users set delete_at = now() + interval '30 days', delete_reason = $2 where id = $1 and delete_at is null`, [u.id, POR.has(por) ? por : null]);
    if (n.rowCount) await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'delete', null, $2, 'user')`, [u.id, POR.has(por) ? por : null]);
    return "ok";
  });
  if (r === "ok") {
    // Decisión DE · Lo que nadie le aceptó se cancela y sus planes dejan de cobrar. Con el borrado ya pedido: lo que falte lo termina el barrido.
    await (await import("./partes-cierre")).cerrarLoNoAceptado({ persona: u.id }).catch((e) => console.error("[borrar cuenta] lo no aceptado: lo retoma el barrido", e));
    return { ok: true };
  }
  const m = ERR[r];
  if (m) return no(m[0], m[1], "code");
  const x = (await import("./llaves/llaves")).mensajeConfirmar(r); return no(x.es, x.en, "code");
}
/* S-92 · También con la cuenta silenciada o suspendida: arrepentirse no es usar la app. Nunca el borrado que programó To'Latino. */
export async function cancelarBorrado(userId: string): Promise<ResP> {
  const r = await db().query(`update users set delete_at = null, delete_reason = null where id = $1 and delete_at > now() and coalesce(delete_reason, '') <> 'admin' and status in ('active', 'muted', 'suspended', 'banned')`, [userId]);
  if (r.rowCount) await db().query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'undelete', null, null, 'user')`, [userId]);
  return r.rowCount ? { ok: true } : no("No hay un borrado que cancelar.", "There is no deletion to cancel.");
}
export async function borradoDe(userId: string) {
  return (await db().query<{ d: string | null; admin: boolean }>(`select to_char(delete_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as d, coalesce(delete_reason, '') = 'admin' as admin from users where id = $1`, [userId])).rows[0] ?? { d: null, admin: false };
}
