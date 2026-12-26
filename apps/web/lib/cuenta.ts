import "server-only";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { leerRotulo } from "./app-nativa-comun";
import { db, tx } from "./db";
import { motivoBi, sinPunto } from "./motivos-plantilla";
import { entornoActual, MODO_SMS, secretoAuth } from "./entorno";
import { anularCodigos, CODIGO_MIN, codigoVivo, emitirCodigo, gastarCodigo, huellaCodigo, MAX_FALLOS_DIA, REENVIO_SEG, topeDePedir, type FinCodigo, type ResCodigo } from "./codigos";
import { TOPE_ENTRAR, TOPE_HOY, TOPE_VIVO } from "./codigos-textos";
import { cookieSegura } from "@/lib/cookie-segura";
import { fechaEn } from "@/lib/zona";

/* Cuenta: teléfono verificado con código de 6 números, sesión persistente por dispositivo (decisión E).
   Seguridad: el código y el token solo se guardan como huella; límites de intentos por teléfono y por IP;
   comparación en tiempo constante; el servidor decide todo. */

export const COOKIE = "tl_s";
/* 6h · La llave de los boletos sin señal de la sesión (lib/boletos-sin-conexion.ts): legible por la app solo bajo /cuenta/boletos, no es una
   credencial (no abre nada en el servidor). */
export const COOKIE_BOLETOS = "tl_bk";
const SESION_DIAS = 180;

export class ErrorCuenta extends Error {
  constructor(public codigo: string, public espera?: number, public detalle?: { es: string; en: string }, public extra?: Record<string, unknown>) {
    super(codigo);
  }
}

/* Identificador aleatorio del dispositivo (cookie tl_dev, 5 años, solo el servidor la lee): cuentas en el mismo
   dispositivo y «Bloquear dispositivo» del Super Admin. Borrar las cookies lo cambia; es una señal, no una prueba. */
export async function dispositivo(crear: boolean): Promise<string | null> {
  const jar = await cookies();
  const v = jar.get("tl_dev")?.value;
  if (v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)) return v;
  if (!crear) return null;
  const n = randomUUID();
  jar.set("tl_dev", n, { path: "/", maxAge: 5 * 365 * 86400, sameSite: "lax", httpOnly: true, secure: await cookieSegura() });
  return n;
}
const fechaCorta = (d: string | Date, tz: string, en = false) => fechaEn(d, !en, tz, { day: "numeric", month: "long", year: "numeric" });

/* (570) 555-0134 → +15705550134. Solo EE. UU. por ahora (+1, área 2–9). */
export function normalizarTelefono(entrada: string): string | null {
  const d = String(entrada || "").replace(/\D/g, "");
  const diez = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return /^[2-9]\d{9}$/.test(diez) ? `+1${diez}` : null;
}

const huellaToken = (t: string) => createHash("sha256").update(t).digest("hex");
/* La huella de la sesión de esta petición (para marcar «este» en Privacidad y no cerrarla desde ahí). */
export async function sesionActual(): Promise<string | null> { const t = (await cookies()).get(COOKIE)?.value; return t ? huellaToken(t) : null; }

/* La IP de esta petición: SOLO la que puso nginx en X-Real-IP (CF-Connecting-IP de un rango de Cloudflare: infra/pruebas/deploy.sh). Nunca X-Forwarded-For:
   su primer valor lo escribe quien pide (nginx le agrega la IP real al final), y con él un tope por IP se salta y una IP de aceptación se inventa.
   9w-12l1 (LAUNCH «ipCliente y otros topes caen a X-Forwarded-For») · Sin X-Real-IP (solo sin nginx delante: desarrollo y pruebas) es null; en PRODUCCIÓN,
   una petición sin IP (nginx mal puesto, una cabecera rara) no queda sin tope: todas comparten UNA dirección fija, «sin-ip» (SIN_IP: 0.0.0.0, la dirección
   «sin especificar», porque las columnas son inet), y su tope — como lib/link-ip.ts. Guardián ipSoloDeNginx. */
export const SIN_IP = "0.0.0.0";
export async function ipCliente(): Promise<string | null> {
  const ip = ((await headers()).get("x-real-ip") ?? "").trim();
  if (isIP(ip)) return ip;
  return entornoActual() === "produccion" ? SIN_IP : null;
}

/* Paso 1: pedir el código. Devuelve el código solo en modo pruebas (sandbox). */
export async function pedirCodigo(entrada: string, proposito: FinCodigo = "login", negocio?: string): Promise<{ reenviarEn: number; codigoPrueba?: string }> {
  const tel = normalizarTelefono(entrada);
  if (!tel) throw new ErrorCuenta("telefono_invalido");
  const ip = await ipCliente(), aparato = await dispositivo(true); // el código queda atado a este aparato (S-94)
  // Los topes de pedir, antes de nada (y otra vez al guardarlo, con el candado: lib/codigos.ts).
  const alto = (t: Awaited<ReturnType<typeof topeDePedir>>) => { if (t) throw new ErrorCuenta(t.codigo, t.seg, t.hoy ? TOPE_HOY : t.vivo ? TOPE_VIVO : t.codigo === "demasiados" ? TOPE_ENTRAR : undefined); };
  alto(await topeDePedir(db(), tel, proposito, { aparato, ip }));

  // 8i · Una cuenta de revisión de Apple o Google (activa, con su interruptor y su secreto): su código FIJO, sin SMS y sin mostrarlo nunca en
  // pantalla (ni en el modo pruebas). Si no puede entrar ahora, sigue el camino normal (lib/tiendas/revision.ts; guardián revisionAcotada).
  if (proposito === "login") {
    const rev = await tx((c) => import("./tiendas/revision").then((m) => m.codigoParaPedir(c, tel, ip)));
    if (rev === "tope") throw new ErrorCuenta("demasiados", undefined, TOPE_ENTRAR);
    if (rev && rev !== "normal") {
      alto(await emitirCodigo({ tel, fin: "login", huella: huellaCodigo(tel, rev.codigo), aparato, ip, canal: 'revision' }));
      return { reenviarEn: REENVIO_SEG };
    }
  }
  // S-78 · A un teléfono que pidió STOP le llega el código que él pide, con su tope al día (lib/sms/baja.ts); pasado, la respuesta es la misma del
  // tope por hora. Si no se puede leer, no se manda: que pruebe otra vez.
  const cabe = proposito === "claim_call" ? "cabe" : await (await import("./sms/baja")).cabeCodigo(tel, ip); // el del reclamo no gasta lo del dueño de ese teléfono: si pidió STOP, no sale
  if (cabe !== "cabe") throw cabe === "tope" ? new ErrorCuenta("demasiados", undefined, TOPE_ENTRAR) : new ErrorCuenta("sin_proveedor"); // el mismo texto que el tope por hora, letra por letra
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  alto(await emitirCodigo({ tel, fin: proposito, huella: huellaCodigo(tel, codigo), aparato, ip, canal: MODO_SMS === "pruebas" ? "pruebas" : "sms" }));
  // 9l · El SMS del código sale por el único camino de los SMS (plantilla cuenta_codigo; reintentos mientras no venza). En el sandbox, el simulador.
  // S-78 · El de la propia cuenta sale aunque el teléfono haya pedido STOP; el de un número nuevo y el del reclamo de un negocio (el teléfono no es de quien lo pide), no: se dice.
  const sms = await (await import("./sms/codigo")).smsCodigo(tel, codigo, CODIGO_MIN, await langPantalla(), proposito === "phone_change" ? "nuevo" : proposito === "claim_call" ? "reclamo" : "cuenta", proposito === "biz_transfer" ? negocio : undefined);
  if (sms?.estado === "baja") throw new ErrorCuenta("de_baja");
  if (MODO_SMS === "pruebas") return { reenviarEn: REENVIO_SEG, codigoPrueba: codigo };
  if (!sms || sms.estado === "sin_proveedor" || sms.estado === "fallo") throw new ErrorCuenta("sin_proveedor");
  return { reenviarEn: REENVIO_SEG };
}
/* S-94 · Un teléfono llegó al tope de fallos del día: al dueño en la app (campana y push, sin SMS) y a los Admins, una vez al día. Nunca lanza ni detiene a quien entra. */
async function avisarTopeDelDia(tel: string): Promise<void> {
  try {
    const { huella } = await import("./cifrado"), { avisar } = await import("./avisos");
    if (!(await db().query(`insert into notif_once (key) values ('intentos:' || $1 || ':' || floor(extract(epoch from now()) / 86400)::bigint) on conflict do nothing`, [huella(`intentos:${tel}`)])).rowCount) return;
    const u = (await db().query<{ id: string }>(`select id::text from users where phone = $1 and status <> 'deleted' limit 1`, [tel])).rows[0];
    if (u) await avisar(u.id, "cuenta_intentos", {}, { href: "/cuenta/ajustes/privacidad", ref: ["user", u.id] });
    const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active'`)).rows;
    for (const a of equipo) await avisar(a.id, "equipo_intentos", { fin: tel.slice(-4), n: String(MAX_FALLOS_DIA) }, { href: u ? `/admin/usuarios/${u.id}` : "/admin/usuarios", ref: ["intentos", tel.slice(-4)] });
  } catch (e) { console.error("[codigos] no se pudo avisar del tope del día:", (e as Error).message); }
}
/* Gasta un código de cualquier otro fin, dentro de la transacción de quien llama y desde el aparato que lo pidió. Lo que no es «ok» se RETORNA, no se lanza. */
export async function consumirCodigo(c: import("pg").PoolClient, tel: string, fin: Exclude<FinCodigo, "login">, codigo: string): Promise<ResCodigo> {
  return gastarCodigo(c, tel, fin, codigo, { aparato: await dispositivo(false), ip: await ipCliente(), alLlegar: () => void avisarTopeDelDia(tel) });
}
/* El idioma de la pantalla (la cookie del botón ES/EN): el del SMS del código cuando el teléfono todavía no tiene cuenta. */
async function langPantalla(): Promise<"es" | "en"> {
  try { return (await cookies()).get("tl_lang")?.value === "en" ? "en" : "es"; } catch { return "es"; }
}

/* Paso 2: verificar el código → crea la cuenta si no existe y abre la sesión. */
export async function verificarCodigo(entrada: string, codigo: string): Promise<{ nuevo: boolean; nombre: string | null; id: string }> {
  const tel = normalizarTelefono(entrada);
  if (!tel || !/^\d{6}$/.test(codigo)) throw new ErrorCuenta("codigo_invalido");
  const ip = await ipCliente();
  const h = await headers();
  const dev = await dispositivo(true);

  const H = await import("./huella-baneo");
  let marcado: Awaited<ReturnType<typeof H.mirarHuella>> = null; // KR · un número de un baneo grave de antes
  let hoy = false; // lo frenó el tope del día, no el de la hora
  const res = await tx(async (c) => {
    const fila = await codigoVivo(c, tel, "login", dev);
    if (!fila) return { error: "codigo_vencido" as const };
    // 8i · El código fijo de una cuenta de revisión vale solo si la cuenta SIGUE activa y el interruptor SIGUE encendido.
    const rev = fila.channel === "revision" ? await import("./tiendas/revision") : null;
    if (rev && !(await rev.codigoSigueValiendo(c, tel, ip))) {
      await anularCodigos(c, tel, "login");
      return { error: "codigo_vencido" as const };
    }
    const v = await gastarCodigo(c, tel, "login", codigo, { aparato: dev, ip, alLlegar: () => void avisarTopeDelDia(tel), porHoy: () => { hoy = true; } });
    if (v !== "ok") {
      if (rev && v === "codigo_incorrecto") { const r = await rev.cuentaDeTelefono(c, tel); if (r) await rev.anotar(c, r.id, "rechazado", "código incorrecto", ip); }
      return { error: v };
    }
    if (rev) { const r = await rev.cuentaDeTelefono(c, tel); if (r) await rev.anotar(c, r.id, "entro", null, ip); }
    return abrirSesionEn(c, { dev: dev as string, ip, ua: h.get("user-agent"), via: "codigo" }, async () => {
      await c.query("savepoint alta");
      const x = (await c.query<EntradaCuenta>(
      `insert into users (phone, phone_verified_at, last_seen_at) values ($1, now(), now())
       on conflict (phone) do update set phone_verified_at = case when users.status = 'deleted' then null else coalesce(users.phone_verified_at, now()) end, last_seen_at = case when users.status = 'deleted' then users.last_seen_at else now() end
       returning id, first_name, cuenta_estado(status, status_until) as status, status_until as until, delete_at, (xmax = 0) as nuevo`,
      [tel],
      )).rows[0]!;
      // KR · Se mira después de crearla: si una purga soltaba el número a la vez, aquí ya se ve su huella. Si coincide se deshace el alta, nunca el código gastado.
      marcado = x.nuevo ? await H.mirarHuella(c, tel) : null;
      await c.query(marcado ? "rollback to savepoint alta" : "release savepoint alta");
      return marcado ? null : x;
    });
  });
  if (marcado) throw new ErrorCuenta("numero_revision", undefined, H.TEXTO_NUMERO, { revision: H.vistaDe(marcado, dev) });
  // S-92 · Con el código ya probado, la cuenta suspendida puede ver lo suyo (lib/cuenta-suspendida.ts): una ficha aparte, nunca una sesión.
  if ("sancion" in res && res.sancion) await (await import("./cuenta-suspendida")).abrirSuspendida(res.sancion.uid, dev as string);
  if ("error" in res) throw new ErrorCuenta(res.error!, undefined, "detalle" in res ? res.detalle : hoy ? TOPE_HOY : res.error === "demasiados" ? TOPE_ENTRAR : undefined,
    "sancion" in res && res.sancion ? { apelar: await apelarDesdeEntrar(res.sancion.uid, res.sancion.id), suspendida: true } : undefined);
  await ponerSesion(res.token);
  return { nuevo: res.nuevo, nombre: res.nombre, id: res.id };
}

/* 9n-7 · Apelar una suspensión o un baneo desde «Entrar» (LAUNCH «5d · Apelar una suspensión o un baneo»). La persona no puede abrir
   sesión, así que la prueba de que es ella es el código por SMS que acaba de verificar: verificarCodigo le da una FICHA firmada (HMAC con
   AUTH_SECRET, separada de todo lo demás por «apelar-entrar:») que dice quién es, qué sanción y hasta cuándo vale (30 min). Con la ficha se
   apela UNA vez esa sanción (lib/apelaciones.ts apelar: 20–500 letras, 14 días, la decide otra persona del equipo); sin sesión, sin cookie,
   sin poder tocar nada más. Si ya apeló, la pantalla dice cómo va. Guardián apelarSinSesionConFicha. */
const FICHA_MIN = 30;
const firmaFicha = (cuerpo: string) => createHmac("sha256", secretoAuth()).update(`apelar-entrar:${cuerpo}`).digest("base64url");
export function fichaApelacion(uid: string, sancion: string, ahora = Date.now()) {
  const cuerpo = `${uid}.${sancion}.${Math.floor(ahora / 1000) + FICHA_MIN * 60}`;
  return `${cuerpo}.${firmaFicha(cuerpo)}`;
}
export function leerFichaApelacion(ficha: string): { uid: string; sancion: string } | null {
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d{1,18})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(String(ficha ?? ""));
  if (!m) return null;
  const a = Buffer.from(m[4]!), b = Buffer.from(firmaFicha(`${m[1]}.${m[2]}.${m[3]}`));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(m[3]) * 1000 < Date.now()) return null;
  return { uid: m[1]!, sancion: m[2]! };
}
async function apelarDesdeEntrar(uid: string, sancion: string) {
  const { avisoDe } = await import("./apelaciones");
  const a = await avisoDe(uid, "sanction", sancion).catch(() => null);
  if (!a) return null;
  return { ficha: a.puedeApelar ? fichaApelacion(uid, sancion) : null, vence: a.vence, apelacion: a.apelacion ? { numero: a.apelacion.numero, estado: a.apelacion.estado } : null };
}

/* 8d · LA puerta de la sesión: el código por SMS (verificarCodigo) y la llave de acceso (lib/llaves/llaves.ts entrar) abren la sesión AQUÍ,
   con las mismas revisiones y en el mismo orden, dentro de la transacción de quien llama: (1) el dispositivo no está bloqueado; (2) la cuenta
   (`cargar`: el SMS la crea o la toca; la llave solo la lee) puede entrar — suspendida, baneada, borrándose, borrada o fusionada no entra y
   la persona ve el motivo; (3) entrar antes de los 30 días cancela el borrado que pidió la persona; (4) un silencio o una suspensión vencidos
   se levantan; (5) la sesión nace igual (180 días, app y plataforma del rótulo TLApp), solo anota por dónde entró (`via`). Guardián
   passkeyNoSaltaBloqueo: nadie más inserta en sessions. */
export type EntradaCuenta = { id: string; first_name: string | null; status: string; until: string | null; delete_at: string | null; nuevo: boolean };
export type ResEntrada = { token: string; nuevo: boolean; nombre: string | null; id: string } | { error: "dispositivo_bloqueado" | "cuenta_bloqueada" | "sin_cuenta"; detalle?: { es: string; en: string }; sancion?: { uid: string; id: string } };
export async function abrirSesionEn(c: import("pg").PoolClient, ctx: { dev: string; ip: string | null; ua: string | null; via: "codigo" | "llave"; passkeyId?: string | null },
  cargar: () => Promise<EntradaCuenta | null>): Promise<ResEntrada> {
  if ((await c.query(`select 1 from blocked_devices where device = $1::uuid and lifted_at is null`, [ctx.dev])).rowCount)
    return { error: "dispositivo_bloqueado" as const };
  const user = await cargar();
  if (!user) return { error: "sin_cuenta" as const };
  // Lo que la persona ve al intentar entrar: el estado, hasta cuándo y el motivo (sanción o borrado).
  // 9d · D5: pasados los 30 días (el barrido la purga en el minuto siguiente) ya no entra: después, nada vuelve. El mismo teléfono, purgada la
  // cuenta, es una cuenta nueva (su teléfono quedó vacío).
  const vencida = !!user.delete_at && new Date(user.delete_at).getTime() <= Date.now();
  // S-115 · Con un dinero por darle, su teléfono espera (1174, 1343): se le dice. La suspendida o baneada tampoco sigue: ya no hay nada suyo que ver ni apelar.
  if (vencida) {
    const debe = (await c.query<{ d: boolean }>(`select cuenta_con_dinero($1::uuid) as d`, [user.id])).rows[0]!.d;
    return { error: "cuenta_bloqueada" as const, detalle: debe
      ? { es: "Esta cuenta se borró. Guardamos solo tu teléfono hasta terminar de darte un dinero que es tuyo. Si tienes dudas, escríbele a Soporte.", en: "This account was deleted. We keep only your phone number until we finish paying you money that is yours. If you have questions, contact Support." }
      : ["suspended", "banned"].includes(user.status) ? { es: "Esta cuenta se borró.", en: "This account was deleted." }
      : { es: "Esta cuenta se borró. Si vuelves a entrar en unos minutos, empiezas una cuenta nueva.", en: "This account was deleted. If you sign in again in a few minutes, you start a new account." } };
  }
  if (["suspended", "banned", "deleted_pending", "deleted", "merged"].includes(user.status)) {
    const sx = (await c.query<{ id: string; reason: string }>(
      `select id::text, reason from sanctions where target_kind = 'user' and target_id = $1::text and lifted_at is null and kind in ('susp14', 'ban') order by starts_at desc limit 1`, [user.id])).rows[0];
    const tz = (await c.query<{ z: string }>(`select zona_persona($1::uuid) as z`, [user.id])).rows[0]!.z;
    const m = sx?.reason;
    const mb = m ? motivoBi(m) : null; // TAR-4 · la plantilla del equipo, en cada idioma
    const por = mb ? { es: ` Motivo: ${sinPunto(mb.es)}.`, en: ` Reason: ${sinPunto(mb.en)}.` } : { es: "", en: "" };
    const det = user.status === "suspended" && user.until
      ? { es: `Tu cuenta está suspendida hasta el ${fechaCorta(user.until, tz)}.${por.es}`, en: `Your account is suspended until ${fechaCorta(user.until, tz, true)}.${por.en}` }
      : user.status === "deleted_pending" && user.delete_at
        ? { es: `Esta cuenta se está borrando: se borra del todo el ${fechaCorta(user.delete_at, tz)}. Si fue un error, escríbele a Soporte antes.`, en: `This account is being deleted: it is fully erased on ${fechaCorta(user.delete_at, tz, true)}. If this is a mistake, contact Support before then.` }
        : { es: `Esta cuenta no puede entrar.${por.es} Escríbele a Soporte.`, en: `This account can't sign in.${por.en} Contact Support.` };
    // 9n-7 · Con la suspensión o el baneo vivo, quien probó su teléfono (código por SMS) puede apelarlo desde «Entrar» (verificarCodigo).
    return { error: "cuenta_bloqueada" as const, detalle: det, ...(sx && ["suspended", "banned"].includes(user.status) && ctx.via === "codigo" ? { sancion: { uid: user.id, id: sx.id } } : {}) };
  }
  // Un silencio o una suspensión que ya venció se levanta sola.
  // Si le queda otra sanción viva, la cuenta queda con esa.
  if ((await c.query(`update users set status = 'active', status_until = null where id = $1 and status in ('muted', 'suspended') and status_until <= now()`, [user.id])).rowCount)
    await (await import("./apelaciones")).ponerCuentaAlDia(c, user.id);
  // Entrar antes de los 30 días cancela el borrado que pidió la persona (no el de To'Latino). S-92 · Va después de levantar lo vencido: quien
  // lo pidió estando suspendida también lo cancela al volver.
  if ((await c.query(`update users set delete_at = null, delete_reason = null where id = $1 and status = 'active' and delete_at > now() and coalesce(delete_reason, '') <> 'admin' returning 1`, [user.id])).rowCount)
    await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'undelete', null, 'entró', 'user')`, [user.id]);

  const token = randomBytes(32).toString("base64url");
  // 8a · La sesión de una cáscara dice qué app, qué plataforma y qué versión (rótulo TLApp; solo informativo: Usuarios 360° › Sesiones,
  // Sistema › Apps). Sin rótulo: la web («cliente» / «web», como siempre).
  const ap = appDeSesion(ctx.ua);
  await c.query(
    `insert into sessions (user_id, token_hash, ip, user_agent, expires_at, device, app, platform, app_version, app_build, os_version, via, passkey_id)
     values ($1, $2, $3::inet, $4, now() + make_interval(days => $5), $6::uuid, $7, $8, $9, $10, $11, $12, $13)`,
    [user.id, huellaToken(token), ctx.ip, (ctx.ua || "").slice(0, 300), SESION_DIAS, ctx.dev, ap.app, ap.platform, ap.version, ap.build, ap.os, ctx.via, ctx.passkeyId ?? null],
  );
  return { token, nuevo: user.nuevo, nombre: user.first_name, id: user.id };
}

/* Las cookies de la sesión recién abierta (las mismas para el código y la llave). */
export async function ponerSesion(token: string): Promise<void> {
  const seguro = await cookieSegura();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: seguro,
    path: "/",
    maxAge: SESION_DIAS * 86400,
  });
  await (await import("./cuenta-suspendida")).cerrarSuspendida(); // S-92 · quien entra no encuentra abierta la cuenta suspendida de otra persona
  // 6h · La llave de los boletos sin señal de ESTA sesión (nueva en cada entrada: lo guardado por otra cuenta en el teléfono no se lee).
  (await cookies()).set(COOKIE_BOLETOS, randomBytes(32).toString("base64url"), { httpOnly: false, sameSite: "strict", secure: seguro, path: "/cuenta/boletos", maxAge: SESION_DIAS * 86400 });
}

/* 8a · App, plataforma y versión de la sesión desde el rótulo TLApp (informativo). La versión del sistema sale del user-agent del WebView. */
export function appDeSesion(ua: string | null): { app: string; platform: string; version: string | null; build: number | null; os: string | null } {
  const a = leerRotulo(ua);
  if (!a) return { app: "cliente", platform: "web", version: null, build: null, os: null };
  const os = a.plataforma === "ios" ? /OS (\d{1,2})[_.](\d{1,2})/.exec(ua ?? "") : /Android (\d{1,2}(?:\.\d{1,2})?)/.exec(ua ?? "");
  return { app: a.app, platform: a.plataforma, version: a.version, build: a.build, os: os ? (os[2] ? `${os[1]}.${os[2]}` : os[1]!) : null };
}

/* 9t · `letra`: «Letra más grande» (Mi cuenta › Ajustes; users.big_text): el marco de la app la aplica en el servidor, sin parpadeo. */
export type Yo = { id: string; phone: string; first_name: string | null; last_name: string | null; nick: string | null; lang: string; estado: string; hasta: string | null; letra?: boolean };

/* ADM-3 · La actividad de la sesión pone también users.last_seen_at, en la misma ida y vuelta y solo si tiene más de 10 min (no una escritura por página). Si otra
   transacción tiene la fila de la persona, no la espera (skip locked): la pone la próxima vez. */
export async function yo(): Promise<Yo | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t || t.length > 100) return null;
  // 8a · Si la cáscara se actualizó, la sesión anota la versión nueva (solo la versión: la app y la plataforma de una sesión no cambian).
  let ua: string | null = null;
  try { ua = (await headers()).get("user-agent"); } catch { /* fuera de una petición */ }
  const ap = appDeSesion(ua);
  const r = await db().query<Yo>(
    `with libre as (select u.id from sessions x join users u on u.id = x.user_id
                    where x.token_hash = $1 and x.signed_out_at is null and not x.blocked and x.expires_at > now() and cuenta_estado(u.status, u.status_until) in ('active', 'muted')
                      and (u.last_seen_at is null or u.last_seen_at < now() - interval '10 minutes') for no key update of u skip locked),
          visto as (update users u set last_seen_at = now() from libre where u.id = libre.id)
     update sessions s set last_seen_at = now(),
            app_version = case when $2::text is not null and s.app = $4 and s.platform = $5 then $2 else s.app_version end,
            app_build = case when $3::int is not null and s.app = $4 and s.platform = $5 then $3 else s.app_build end
       from users u
      where s.token_hash = $1 and s.user_id = u.id and s.signed_out_at is null and not s.blocked
        and s.expires_at > now() and cuenta_estado(u.status, u.status_until) in ('active', 'muted')
      returning u.id, u.phone, u.first_name, u.last_name, u.nick, u.lang, cuenta_estado(u.status, u.status_until) as estado, u.status_until as hasta, u.big_text as letra`,
    [huellaToken(t), ap.version, ap.build, ap.app, ap.platform],
  );
  return r.rows[0] ?? null;
}

/* S-129 · Sin sesión: ¿es porque la cuenta de esta cookie no puede entrar ahora (no porque salió o venció)? La puerta lo usa para borrar del teléfono la lista guardada. */
export async function cuentaDetenida(): Promise<boolean> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t || t.length > 100) return false;
  return !!(await db().query(`select 1 from sessions s where s.token_hash = $1 and not cuenta_entra(s.user_id)`, [huellaToken(t)])).rowCount;
}

export async function guardarPerfil(p: { first: string; last: string; nick?: string }): Promise<void> {
  const u = await yo();
  if (!u) throw new ErrorCuenta("sin_sesion");
  const limpio = (s: string | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const first = limpio(p.first, 60), last = limpio(p.last, 60), nick = limpio(p.nick, 40);
  if (!first || !last) throw new ErrorCuenta("nombre_requerido");
  await tx(async (c) => {
    await c.query("update users set first_name = $2, last_name = $3, nick = nullif($4, '') where id = $1", [u.id, first, last, nick]);
    const antes = [u.first_name, u.last_name].filter(Boolean).join(" ");
    if (antes !== `${first} ${last}`)
      await c.query(`insert into account_changes (user_id, kind, "from", "to", by) values ($1, 'name', $2, $3, 'user')`, [u.id, antes || null, `${first} ${last}`]);
  });
  // 5f · La primera vez (cuenta nueva): si llegó por el enlace de un vecino (/i/{código}), queda como su invitado (cuenta para Capitán).
  if (!u.first_name) await (await import("./invitar")).alCrearCuenta(u.id).catch(() => undefined);
}

export async function salir(): Promise<void> {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db().query("update sessions set signed_out_at = now(), salio_solo = true where token_hash = $1 and signed_out_at is null", [huellaToken(t)]);
  jar.delete(COOKIE);
  // 6h · Sin esta llave, los boletos guardados para verlos sin señal ya no se leen en el teléfono (además, la app borra la base al salir).
  jar.delete({ name: COOKIE_BOLETOS, path: "/cuenta/boletos" });
}

/* Las rutas que cambian algo solo aceptan peticiones del mismo sitio (defensa CSRF además de SameSite). */
export async function mismoOrigen(): Promise<boolean> {
  const h = await headers();
  const origen = h.get("origin");
  const host = h.get("x-forwarded-host") || h.get("host");
  if (!origen || !host) return false;
  try {
    return new URL(origen).host === host;
  } catch {
    return false;
  }
}

/* Reclamar negocio (decisión R1): código por SMS al TELÉFONO DEL NEGOCIO, mismo motor que el de entrar (huella,
   vencimiento, intentos, límites). Prueba que quien reclama tiene acceso a ese teléfono; una persona aprueba igual. */
export async function codigoReclamo(telNegocio: string): Promise<{ reenviarEn: number; codigoPrueba?: string }> {
  return pedirCodigo(telNegocio, "claim_call"); // sus topes, aparte y más cortos: lib/codigos.ts
}
/* Verifica el código del reclamo dentro de la transacción de quien llama (para crear el reclamo en la misma). */
export async function verificarCodigoReclamo(c: import("pg").PoolClient, telNegocio: string, codigo: string): Promise<"ok" | "codigo_incorrecto" | "codigo_vencido" | "demasiados"> {
  const tel = normalizarTelefono(telNegocio);
  if (!tel || !/^\d{6}$/.test(codigo)) return "codigo_incorrecto";
  return consumirCodigo(c, tel, "claim_call", codigo);
}
