import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { open } from "node:fs/promises";
import { borrarObjeto, guardarArchivo, guardarObjeto, mediosListos } from "./medios";
import { esSuPersona } from "./su-persona";
import * as P from "./antecedentes-proveedor";

/* 9w-5 · Los papeles del repartidor independiente (decisión AZ, 3 dic; plan repartidor-envios-mandao.md §2.2, §5.4 y §5.5; migración 0272). Sin pantallas:
   el alta del independiente (subir, estados, aviso y consentimiento) espera diseño y la hace 9w-8; la cola del equipo y el 360° son de 9w-9. Este archivo
   es lo que ellas llaman. Todo detrás de «reparto.independientes» (apagado de fábrica): la base no deja subir ni pedir con él apagado.
   · Documentos (licencia, seguro, registro del vehículo): el archivo va al almacén PRIVADO (privado/docs/<uuid>.jpg|pdf; nginx nunca sirve privado/), la
     foto se vuelve a codificar sin metadatos (sin el GPS de la cámara). Se ve SOLO con un enlace firmado de 5 minutos, atado a quien lo pidió (su dueño o
     una persona del equipo con Repartidores › ver en su ciudad), y la ruta vuelve a mirar la sesión y el permiso (app/api/repartidor/documento/[id]).
     Nunca va en un aviso ni en un correo. Lo revisa una persona del equipo (Repartidores › aprobar), nunca su dueño ni una regla.
   · Antecedentes (FCRA): el aviso por separado y el consentimiento con fecha y versión ANTES de pedir; la persona escribe sus datos en la página del
     proveedor; aquí solo estados e ids. «consider» lo decide una persona del equipo de Confianza; la decisión adversa va en dos pasos con la espera que
     pone la base. Los webhooks se verifican por firma y se aplican una vez (driver_background_events).
   · El barrido (barrerPapeles): vence lo que pasó su fecha y pausa a quien se quedó sin papeles, avisa a 30, 7 y 1 día, manda el aviso final de las
     adversas cuya espera terminó y purga los archivos que ya no valen (docs_rep_retener_dias). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
type No = ReturnType<typeof no>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^[0-9]{1,18}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

export const TIPOS = ["license", "insurance", "registration"] as const;
export type TipoDoc = (typeof TIPOS)[number];
export const NOMBRE_DOC: Record<TipoDoc, Bi> = {
  license: { es: "licencia de conducir", en: "driver's license" },
  insurance: { es: "seguro del vehículo", en: "vehicle insurance" },
  registration: { es: "registro del vehículo", en: "vehicle registration" },
};
export const RECHAZOS = {
  ilegible: { es: "No se lee bien. Toma la foto con buena luz y sin reflejos.", en: "It is hard to read. Take the photo in good light and without glare." },
  vencido: { es: "El documento está vencido. Sube el vigente.", en: "The document is expired. Upload the current one." },
  no_coincide: { es: "El nombre o el vehículo no coinciden con tu cuenta.", en: "The name or the vehicle do not match your account." },
  incompleto: { es: "Falta una parte del documento. Sube las dos caras o todas las páginas.", en: "Part of the document is missing. Upload both sides or every page." },
  otro_documento: { es: "Ese no es el documento que pedimos.", en: "That is not the document we asked for." },
} as const satisfies Record<string, Bi>;
export type Rechazo = keyof typeof RECHAZOS;
const esTipo = (x: unknown): x is TipoDoc => typeof x === "string" && (TIPOS as readonly string[]).includes(x);
const esRechazo = (x: unknown): x is Rechazo => typeof x === "string" && Object.hasOwn(RECHAZOS, x);

/* Lo que la base dice (sus raise) en palabras para la persona. Nunca se muestra el error crudo. */
function enPalabras(e: unknown): Bi {
  const m = String((e as Error)?.message ?? e);
  if (/está apagada|reparto\.independientes/.test(m)) return { es: "Esto todavía no está disponible en tu ciudad.", en: "This is not available in your city yet." };
  if (/no es repartidor/.test(m)) return { es: "No encontramos tu perfil de repartidor.", en: "We could not find your driver profile." };
  if (/ya venció/.test(m)) return { es: "Ese documento ya venció. Sube el vigente.", en: "That document is already expired. Upload the current one." };
  if (/fecha de vencimiento no es válida/.test(m)) return { es: "Revisa la fecha de vencimiento.", en: "Check the expiration date." };
  if (/primero los documentos/.test(m)) return { es: "Primero necesitamos tus documentos aprobados.", en: "First we need your documents approved." };
  if (/primero la cuenta de pagos/.test(m)) return { es: "Primero conecta tu cuenta de pagos.", en: "First connect your payout account." };
  if (/consentimiento venció|aviso que ya no está vigente|sin el consentimiento/.test(m)) return { es: "Lee el aviso y da tu consentimiento otra vez.", en: "Read the disclosure and give your consent again." };
  if (/driver_documents_un_pendiente/.test(m)) return { es: "Ese documento ya se está subiendo. Espera un momento y vuelve a abrirlo.", en: "That document is already being uploaded. Wait a moment and open it again." };
  if (/driver_background_checks_vivo/.test(m)) return { es: "Ya tienes una verificación en curso.", en: "You already have a check in progress." };
  if (/lo revisa una persona|nadie revisa su propio/.test(m)) return { es: "No tienes permiso para revisar este documento.", en: "You do not have permission to review this document." };
  if (/lo decide una persona/.test(m)) return { es: "No tienes permiso para decidir esta verificación.", en: "You do not have permission to decide this check." };
  if (/paso inválido|empieza sobre|solo se aprueba/.test(m)) return { es: "Eso ya cambió. Vuelve a abrirlo.", en: "That already changed. Open it again." };
  return { es: "No se pudo hacer. Intenta otra vez.", en: "It could not be done. Try again." };
}

/* El aviso a la persona, fuera de la transacción (un aviso que falla no deshace lo hecho). */
async function avisarA(u: string, tpl: string, v: Record<string, string | number | Bi>, unaVez?: string) {
  try { await (await import("./avisos")).avisar(u, tpl, v, { href: "/repartidor?t=cuenta", ...(unaVez ? { unaVez } : {}) }); } catch { /* el aviso no detiene el papel */ }
}
const fechaBi = (iso: string): Bi => {
  const d = new Date(`${iso}T12:00:00Z`);
  return { es: d.toLocaleDateString("es-US", { day: "numeric", month: "long", timeZone: "UTC" }), en: d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" }) };
};

/* ════════════════════ Documentos ════════════════════ */
export const MAX_DOC = 10 * 1024 * 1024;
export const ENLACE_SEG = 300;

/* Subir un documento (la ruta app/api/repartidor/documento ya recibió el archivo). La foto se endereza, se reduce y se vuelve a codificar sin metadatos;
   un PDF se guarda tal cual si es un PDF de verdad. Primero el archivo, después la fila; si la fila no entra, el archivo sale. */
export async function guardarDocumento(userId: string, a: { tipo: unknown; vence: unknown; ruta: string; bytes: number }): Promise<{ ok: true; id: string } | No> {
  if (!UUID.test(userId)) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (!esTipo(a.tipo)) return no("Elige qué documento subes.", "Choose which document you are uploading.");
  if (typeof a.vence !== "string" || !FECHA.test(a.vence) || Number.isNaN(Date.parse(`${a.vence}T00:00:00Z`))) return no("Revisa la fecha de vencimiento.", "Check the expiration date.");
  if (!mediosListos()) return no("Los documentos no se pueden subir en este momento.", "Documents cannot be uploaded right now.");
  const p = (await db().query<{ on: boolean; n: number }>(
    `select flag_en_ciudad('reparto.independientes', p.city_id) as on,
            (select count(*)::int from driver_documents d where d.user_id = p.user_id and d.created_at > now() - interval '1 hour') as n
       from driver_profiles p where p.user_id = $1::uuid`, [userId])).rows[0];
  if (!p) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (!p.on) return no("Esto todavía no está disponible en tu ciudad.", "This is not available in your city yet.");
  if (p.n >= 12) return no("Subiste muchos documentos seguidos. Prueba en un rato.", "Too many documents in a row. Try again later.");
  if (!(a.bytes > 0) || a.bytes > MAX_DOC) return no("El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max).");
  // Los primeros bytes dicen si es un PDF (se guarda tal cual, del disco al almacén por partes); lo demás tiene que ser una foto que sharp abra.
  const fh = await open(a.ruta, "r");
  const cabeza = Buffer.alloc(5);
  try { await fh.read(cabeza, 0, 5, 0); } finally { await fh.close(); }
  const esPdf = cabeza.toString("latin1") === "%PDF-";
  let foto: Buffer | null = null;
  if (!esPdf) {
    try {
      foto = await sharp(a.ruta, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    } catch {
      return no("Eso no parece una foto ni un PDF. Prueba con otro archivo.", "That does not look like a photo or a PDF. Try another file.");
    }
  }
  const mime = esPdf ? "application/pdf" : "image/jpeg", bytes = foto ? foto.length : a.bytes;
  const id = randomUUID(), clave = `privado/docs/${id}.${esPdf ? "pdf" : "jpg"}`;
  if (foto) await guardarObjeto(clave, foto, mime);
  else await guardarArchivo(clave, a.ruta, mime);
  try {
    const r = await db().query<{ id: string }>(
      `insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values ($1::uuid, null, $2, $3, $4, $5, $6::date) returning id::text`,
      [userId, a.tipo, clave, mime, bytes, a.vence]);
    return { ok: true, id: r.rows[0]!.id };
  } catch (e) {
    await borrarObjeto(clave).catch(() => undefined);
    return { ok: false, msg: enPalabras(e) };
  }
}

/* El enlace firmado: el documento, QUIÉN lo va a ver y hasta cuándo (5 minutos), con el secreto de la app. Sin secreto, no hay enlace. */
function secretoEnlaces(): string | null {
  const s = (process.env.AUTH_SECRET ?? "").trim();
  return s ? createHash("sha256").update(`tl-documentos-repartidor:${s}`).digest("hex") : null;
}
const firmaDe = (doc: string, quien: string, hasta: number, s: string) => createHmac("sha256", s).update(`${doc}.${quien}.${hasta}`).digest("hex");

/* ¿Puede esta persona ver este documento? Su dueño, o alguien del equipo con Repartidores › APROBAR (quien lo revisa) en la ciudad del documento. Mínimo
   privilegio: Repartidores › ver (soporte, ciudad, lectura, moderación) ve la cola, nunca el archivo de una licencia. */
const puedeVer = (doc: { user_id: string; city_id: string }, quien: string, equipo: Staff | null) =>
  doc.user_id === quien || (!!equipo && equipo.id === quien && equipo.puede("dlv", "aprobar") && (!equipo.cities.length || equipo.cities.includes(doc.city_id)));

/* Pedir el enlace (la pantalla lo pide al tocar «Ver»): null si no existe, ya se purgó o no le toca (lo mismo para los tres). */
export async function enlaceDocumento(quien: string, docId: string, equipo: Staff | null = null, ahora = Date.now()): Promise<{ url: string; vence: number } | null> {
  if (!UUID.test(quien) || !ID.test(docId)) return null;
  const s = secretoEnlaces();
  if (!s) return null;
  const d = (await db().query<{ user_id: string; city_id: string }>(
    `select user_id::text, city_id from driver_documents where id = $1::bigint and status <> 'purged' and object_key is not null`, [docId])).rows[0];
  if (!d || !puedeVer(d, quien, equipo)) return null;
  const hasta = Math.floor(ahora / 1000) + ENLACE_SEG;
  return { url: `/api/repartidor/documento/${docId}?h=${hasta}&f=${firmaDe(docId, quien, hasta, s)}`, vence: hasta };
}

/* Abrir el enlace (la ruta): la firma es de ESTE documento, para ESTA sesión y no venció; y quien lo abre todavía puede verlo. Si algo falla, null
   (la ruta contesta el mismo 404 para todo). */
export async function documentoParaEntregar(docId: string, q: { h: string | null; f: string | null }, quien: string | null, equipo: Staff | null, ahora = Date.now()):
  Promise<{ ok: true; clave: string; tipo: string; ciudad: string; dueno: string; delEquipo: boolean } | { ok: false }> {
  const NO = { ok: false as const };
  if (!quien || !UUID.test(quien) || !ID.test(docId) || !q.h || !/^\d{9,11}$/.test(q.h) || !q.f || !/^[a-f0-9]{64}$/.test(q.f)) return NO;
  const s = secretoEnlaces();
  if (!s) return NO;
  const hasta = Number(q.h);
  if (hasta < Math.floor(ahora / 1000) || hasta > Math.floor(ahora / 1000) + ENLACE_SEG) return NO;
  const a = Buffer.from(q.f, "hex"), b = Buffer.from(firmaDe(docId, quien, hasta, s), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NO;
  const d = (await db().query<{ user_id: string; city_id: string; object_key: string | null; content_type: string }>(
    `select user_id::text, city_id, object_key, content_type from driver_documents where id = $1::bigint and status <> 'purged'`, [docId])).rows[0];
  if (!d?.object_key || !d.object_key.startsWith("privado/docs/") || !puedeVer(d, quien, equipo)) return NO;
  return { ok: true, clave: d.object_key, tipo: d.content_type, ciudad: d.city_id, dueno: d.user_id, delEquipo: d.user_id !== quien };
}

/* Revisar un documento (Super Admin › Colas › Repartidores, 9w-9): aprobar o rechazar con su motivo de la lista. Repartidores › aprobar, en su ciudad. */
export async function revisarDocumento(s: Staff, docId: string, x: { aprobar: boolean; motivo?: unknown }): Promise<{ ok: true; estado: string } | No> {
  if (!s.puede("dlv", "aprobar")) return no("No tienes permiso para revisar documentos.", "You do not have permission to review documents.");
  if (!ID.test(docId)) return no("Ese documento ya no está.", "That document is no longer there.");
  if (!x.aprobar && !esRechazo(x.motivo)) return no("Elige el motivo del rechazo.", "Choose the reason for the rejection.");
  try {
    const r = await tx(async (c) => {
      const d = (await c.query<{ user_id: string; city_id: string; kind: TipoDoc; status: string; antes: string }>(
        `select d.user_id::text, d.city_id, d.kind, d.status, p.indep_status as antes from driver_documents d join driver_profiles p on p.user_id = d.user_id
          where d.id = $1::bigint for update of d`, [docId])).rows[0];
      if (!d || (s.cities.length && !s.cities.includes(d.city_id))) return null;
      if (d.status !== "pending") throw new Error("paso inválido");
      if (await esSuPersona(c, s.id, d.user_id)) return "suyo" as const;
      await c.query(`update driver_documents set status = $2, reviewed_by = $3::uuid, reject_code = $4 where id = $1::bigint`,
        [docId, x.aprobar ? "approved" : "rejected", s.id, x.aprobar ? null : x.motivo]);
      await auditar(c, { actor: s.id, action: x.aprobar ? "repartidor.documento.aprobar" : "repartidor.documento.rechazar", targetKind: "user", targetId: d.user_id, city: d.city_id,
        after: { documento: NOMBRE_DOC[d.kind].es, resultado: x.aprobar ? "aprobado" : "rechazado", ...(x.aprobar ? {} : { motivo: RECHAZOS[x.motivo as Rechazo].es }), ref: { documento: docId, tipo: d.kind } } });
      const ahora = (await c.query<{ s: string }>(`select indep_status as s from driver_profiles where user_id = $1::uuid`, [d.user_id])).rows[0]!.s;
      return { ...d, ahora };
    });
    if (!r) return no("Ese documento ya no está.", "That document is no longer there.");
    if (r === "suyo") return no("Ese documento es tuyo, o de una cuenta que se juntó con la tuya: lo revisa otra persona del equipo.", "That document is yours, or from an account merged with yours: another team member reviews it.");
    const resultado: Bi = x.aprobar
      ? { es: `Aprobamos tu ${NOMBRE_DOC[r.kind].es}.`, en: `We approved your ${NOMBRE_DOC[r.kind].en}.` }
      : { es: `No pudimos aprobar tu ${NOMBRE_DOC[r.kind].es}: ${RECHAZOS[x.motivo as Rechazo].es}`, en: `We could not approve your ${NOMBRE_DOC[r.kind].en}: ${RECHAZOS[x.motivo as Rechazo].en}` };
    await avisarA(r.user_id, "drv_doc_revisado", { doc: NOMBRE_DOC[r.kind], resultado });
    if (r.antes !== "active" && r.ahora === "active") await avisarA(r.user_id, "drv_indep_activo", {}, `indep-activo:${docId}`);
    return { ok: true, estado: x.aprobar ? "approved" : "rejected" };
  } catch (e) {
    return { ok: false, msg: enPalabras(e) };
  }
}

/* La cola de documentos por revisar (Super Admin, 9w-9): los pendientes de las ciudades de su rol, los más viejos primero, por cursor (fecha, id). */
export type DocPorRevisar = { id: string; persona: string; nombre: string; tipo: TipoDoc; vence: string; subido: string; ciudad: string; cursor: string };
export async function documentosPorRevisar(s: Staff, despues: string | null = null, n = 30): Promise<{ filas: DocPorRevisar[]; mas: string | null }> {
  if (!s.puede("dlv", "ver")) return { filas: [], mas: null };
  const [ca, ci] = despues && /^\d{4}-\d\d-\d\dT[\d:.]+Z\|\d{1,18}$/.test(despues) ? despues.split("|") : [null, null];
  const L = Math.max(1, Math.min(100, n));
  const r = await db().query<DocPorRevisar>(
    `select d.id::text, d.user_id::text as persona, p.display_name as nombre, d.kind as tipo, d.expires_on::text as vence, ${ISO("d.created_at")} as subido, d.city_id as ciudad,
            to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || d.id as cursor
       from driver_documents d join driver_profiles p on p.user_id = d.user_id
      where d.status = 'pending' and ($1::text[] is null or d.city_id = any($1::text[]))
        and ($2::timestamptz is null or (d.created_at, d.id) > ($2::timestamptz, $3::bigint))
      order by d.created_at, d.id limit $4`, [s.cities.length ? s.cities : null, ca, ci, L + 1]);
  const filas = r.rows.slice(0, L);
  return { filas, mas: r.rows.length > L ? filas[filas.length - 1]!.cursor : null };
}

/* ════════════════════ Lo que ve la persona ════════════════════ */
const FALTA: Record<string, Bi> = {
  "papeles:license": { es: "Falta tu licencia de conducir aprobada y vigente.", en: "Your driver's license is missing, not approved or expired." },
  "papeles:insurance": { es: "Tu seguro no está al día: súbelo para volver a recibir.", en: "Your insurance is not up to date: upload it to receive orders again." },
  "papeles:registration": { es: "Falta el registro del vehículo aprobado y vigente.", en: "Your vehicle registration is missing, not approved or expired." },
  antecedentes: { es: "Falta tu verificación de antecedentes.", en: "Your background check is missing." },
  pagos: { es: "Conecta tu cuenta de pagos.", en: "Connect your payout account." },
};
export type MisPapeles = {
  estado: string; falta: (Bi & { codigo: string }) | null;
  documentos: { id: string; tipo: TipoDoc; nombre: Bi; estado: string; vence: string; dias: number; rechazo: Bi | null }[];
  antecedentes: { estado: string; renovar: string | null; espera: string | null } | null;
};
/* La pantalla de Cuenta › Documentos (9w-8): una consulta. Lista blanca: nunca la llave del archivo, quién revisó ni ids del proveedor. */
export async function misPapeles(userId: string): Promise<MisPapeles | null> {
  if (!UUID.test(userId)) return null;
  const r = (await db().query<{ estado: string; falta: string | null; docs: { id: string; tipo: TipoDoc; estado: string; vence: string; dias: number; rechazo: string | null }[] | null;
    bgc: { estado: string; renovar: string | null; espera: string | null } | null }>(
    `select p.indep_status as estado, driver_papeles_falta(p.user_id) as falta,
            (select json_agg(json_build_object('id', n.id::text, 'tipo', n.kind, 'estado', n.status, 'vence', n.expires_on::text,
                                               'dias', n.expires_on - hoy_en_ciudad(n.city_id), 'rechazo', n.reject_code) order by n.kind) from driver_documents_now n where n.user_id = p.user_id) as docs,
            (select json_build_object('estado', c.status, 'renovar', c.renew_due::text, 'espera', ${ISO("c.adverse_wait_until")})
               from driver_background_checks c where c.user_id = p.user_id order by c.id desc limit 1) as bgc
       from driver_profiles p where p.user_id = $1::uuid`, [userId])).rows[0];
  if (!r) return null;
  return {
    estado: r.estado,
    falta: r.falta ? { codigo: r.falta, ...(FALTA[r.falta] ?? FALTA.antecedentes!) } : null,
    documentos: (r.docs ?? []).map((d) => ({ id: d.id, tipo: d.tipo, nombre: NOMBRE_DOC[d.tipo], estado: d.estado, vence: d.vence, dias: d.dias, rechazo: d.rechazo && esRechazo(d.rechazo) ? RECHAZOS[d.rechazo] : null })),
    antecedentes: r.bgc ? { estado: r.bgc.estado, renovar: r.bgc.renovar, espera: r.bgc.espera } : null,
  };
}

/* ════════════════════ Antecedentes ════════════════════ */
/* El aviso vigente (la pantalla que SOLO dice eso, ES/EN), con su versión: el consentimiento se ata a ella. */
export async function avisoAntecedentes(): Promise<{ version: string; texto: Bi } | null> {
  const r = (await db().query<{ version: string; body: Bi }>(`select version, body from driver_background_disclosures order by created_at desc, version desc limit 1`)).rows[0];
  return r ? { version: r.version, texto: { es: r.body.es, en: r.body.en } } : null;
}

/* El consentimiento (el toque en «Acepto» de esa pantalla): con la versión que la persona leyó; la base pone la fecha y exige que sea la vigente. */
export async function consentirAntecedentes(userId: string, version: unknown): Promise<{ ok: true; consentimiento: string } | No> {
  if (!UUID.test(userId)) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (typeof version !== "string" || !/^[a-z0-9-]{3,40}$/.test(version)) return no("Lee el aviso y da tu consentimiento otra vez.", "Read the disclosure and give your consent again.");
  try {
    const r = await db().query<{ id: string }>(`insert into driver_background_consents (user_id, city_id, disclosure_version) values ($1::uuid, null, $2) returning id::text`, [userId, version]);
    return { ok: true, consentimiento: r.rows[0]!.id };
  } catch (e) {
    return { ok: false, msg: /aviso vigente/.test(String((e as Error)?.message)) ? { es: "El aviso cambió. Léelo otra vez.", en: "The disclosure changed. Read it again." } : enPalabras(e) };
  }
}

/* Pedir la verificación con ESE consentimiento (sin consentimiento no hay verificación: lo impone la base). Primero la fila (invitada), después el
   proveedor con la llave bgc-<verificación>; si el proveedor falla, la fila queda cancelada. Devuelve la página del proveedor para abrirla al momento. */
export async function pedirAntecedentes(userId: string, consentimiento: unknown): Promise<{ ok: true; verificacion: string; url: string } | No> {
  if (!UUID.test(userId)) return no("No encontramos tu perfil de repartidor.", "We could not find your driver profile.");
  if (typeof consentimiento !== "string" || !ID.test(consentimiento)) return no("Lee el aviso y da tu consentimiento otra vez.", "Read the disclosure and give your consent again.");
  if (P.modoAntecedentes() === "apagado") return no("La verificación todavía no está disponible.", "The background check is not available yet.");
  let id: string;
  try {
    id = (await db().query<{ id: string }>(
      `insert into driver_background_checks (user_id, city_id, consent_id, provider, package) values ($1::uuid, null, $2::bigint, $3, $4) returning id::text`,
      [userId, consentimiento, P.modoAntecedentes(), P.PAQUETE])).rows[0]!.id;
  } catch (e) {
    return { ok: false, msg: enPalabras(e) };
  }
  try {
    const inv = await P.crearInvitacion(`bgc-${id}`);
    await db().query(`update driver_background_checks set candidate_ref = $2, invitation_ref = $3 where id = $1::bigint and status = 'invited'`, [id, inv.candidato, inv.invitacion]);
    return { ok: true, verificacion: id, url: inv.url };
  } catch {
    await db().query(`select antecedentes_cancelar($1::bigint)`, [id]).catch(() => undefined);
    return no("No pudimos abrir la verificación. Intenta otra vez.", "We could not start the check. Try again.");
  }
}

/* El webhook del proveedor (app/api/repartidor/antecedentes/webhook): la firma ANTES de leer el JSON; del evento, la lista blanca de leerEvento. Una vez
   por evento: se busca su verificación, se aplica y se anota el evento en la MISMA transacción (si algo falla, nada queda y el proveedor reintenta). */
export type Recibido = "ok" | "repetido" | "firma" | "json";
export async function recibirEvento(cuerpo: string, firma: string | null): Promise<Recibido> {
  if (!P.firmaValida(cuerpo, firma, P.secretoWebhook())) return "firma";
  let crudo: unknown;
  try { crudo = JSON.parse(cuerpo); } catch { return "json"; }
  const e = P.leerEvento(crudo);
  if (!e) return "json";
  const prov = P.modoAntecedentes();
  const r = await tx(async (c) => {
    if ((await c.query(`select 1 from driver_background_events where provider = $1 and event_id = $2`, [prov, e.id])).rowCount) return { r: "repetido" as const };
    const k = (await c.query<{ id: string; city_id: string; user_id: string; antes: string }>(
      `select k.id::text, k.city_id, k.user_id::text, p.indep_status as antes from driver_background_checks k join driver_profiles p on p.user_id = k.user_id
        where k.provider = $1 and (($2::text is not null and k.report_ref = $2) or ($3::text is not null and k.invitation_ref = $3) or ($4::text is not null and k.candidate_ref = $4))
        order by (k.report_ref = $2) desc nulls last, (k.invitation_ref = $3) desc nulls last, k.id desc limit 1 for update of k`, [prov, e.reporte, e.invitacion, e.candidato])).rows[0];
    let salida: "aplicado" | "ignorado" | "sin_verificacion" = k ? "ignorado" : "sin_verificacion";
    const paso = P.estadoDe(e);
    if (k && paso) salida = (await c.query<{ x: string }>(`select antecedentes_aplicar($1::bigint, $2, $3, $4) as x`, [k.id, paso.estado, paso.resultado, e.reporte])).rows[0]!.x as "aplicado" | "ignorado";
    const ins = await c.query(`insert into driver_background_events (provider, event_id, event_type, check_id, city_id, object_ref, outcome) values ($1, $2, $3, $4::bigint, $5, $6, $7)
                               on conflict (provider, event_id) do nothing`, [prov, e.id, e.tipo, k?.id ?? null, k?.city_id ?? null, e.objeto, salida]);
    if (!ins.rowCount) throw new Error("evento repetido a la vez");
    const ahora = k ? (await c.query<{ s: string }>(`select indep_status as s from driver_profiles where user_id = $1::uuid`, [k.user_id])).rows[0]!.s : null;
    return { r: "ok" as const, k, ahora };
  }).catch((x) => { if (/evento repetido a la vez/.test(String((x as Error)?.message))) return { r: "repetido" as const }; throw x; });
  if (r.r === "ok" && r.k && r.k.antes !== "active" && r.ahora === "active") await avisarA(r.k.user_id, "drv_indep_activo", {}, `indep-activo:bgc-${r.k.id}`);
  return r.r;
}

/* La decisión de una persona del equipo de Confianza (conf:aprobar) sobre un «consider»: aprobar, o empezar la decisión adversa (paso 1: el proveedor
   manda el aviso previo con la copia del reporte y el resumen de derechos; la base pone la espera en días hábiles). Tras una disputa (el reporte pudo
   cambiar: la señal «revisado»), aprobar o mandar el aviso final (paso 2: nunca lo manda el barrido si hubo disputa). */
export async function decidirAntecedentes(s: Staff, checkId: string, decision: unknown): Promise<{ ok: true; estado: string } | No> {
  if (!s.puede("conf", "aprobar")) return no("No tienes permiso para decidir verificaciones.", "You do not have permission to decide checks.");
  if (!ID.test(checkId) || (decision !== "approve" && decision !== "adverse" && decision !== "adverse_final")) return no("Esa verificación ya no está.", "That check is no longer there.");
  const k = (await db().query<{ user_id: string; city_id: string; status: string; report_ref: string | null; disputa: boolean; cerrada: boolean; espera: boolean }>(
    `select user_id::text, city_id, status, report_ref, disputed_at is not null as disputa, dispute_closed_at is not null as cerrada,
            adverse_wait_until <= now() as espera from driver_background_checks where id = $1::bigint`, [checkId])).rows[0];
  if (!k || (s.cities.length && !s.cities.includes(k.city_id))) return no("Esa verificación ya no está.", "That check is no longer there.");
  if (await esSuPersona(db(), s.id, k.user_id)) return no("Esa verificación es tuya, o de una cuenta que se juntó con la tuya: la decide otra persona del equipo.", "That check is yours, or from an account merged with yours: another team member decides it.");
  if (decision === "adverse") {
    if (k.status !== "consider") return no("Eso ya cambió. Vuelve a abrirlo.", "That already changed. Open it again.");
    const av = await P.avisoPrevio(k.report_ref, `pre-${checkId}`);
    if (!av.ok) return no("El proveedor no pudo mandar el aviso previo. Intenta otra vez.", "The provider could not send the pre-adverse notice. Try again.");
  }
  if (decision === "adverse_final") {
    if (k.status !== "adverse_pending" || !k.disputa) return no("Eso ya cambió. Vuelve a abrirlo.", "That already changed. Open it again.");
    if (!k.cerrada) return no("La disputa sigue abierta con el proveedor: espera a que la cierre.", "The dispute is still open with the provider: wait until it closes it.");
    if (!k.espera) return no("La espera de la decisión adversa no ha terminado.", "The adverse action waiting period has not ended.");
    const af = await P.avisoFinal(k.report_ref, `fin-${checkId}`);
    if (!af.ok) return no("El proveedor no pudo mandar el aviso final. Intenta otra vez.", "The provider could not send the final notice. Try again.");
  }
  try {
    const estado = await tx(async (c) => {
      const x = (await c.query<{ x: string }>(`select antecedentes_decidir($1::bigint, $2::uuid, $3) as x`, [checkId, s.id, decision])).rows[0]!.x;
      await auditar(c, { actor: s.id, action: decision === "approve" ? "repartidor.antecedentes.aprobar" : decision === "adverse" ? "repartidor.antecedentes.adversa_previo" : "repartidor.antecedentes.adversa_final",
        targetKind: "user", targetId: k.user_id, city: k.city_id,
        after: { decision: decision === "approve" ? "aprobada" : decision === "adverse" ? "aviso previo de decisión adversa" : "aviso final de decisión adversa (tras la disputa)", ref: { verificacion: checkId, estado: x } } });
      return x;
    });
    if (decision === "adverse") await avisarA(k.user_id, "drv_antecedentes_aviso", {}, `bgc-previo:${checkId}`);
    if (decision === "adverse_final") await avisarA(k.user_id, "drv_antecedentes_aviso", {}, `bgc-final:${checkId}`);
    return { ok: true, estado };
  } catch (e) {
    return { ok: false, msg: enPalabras(e) };
  }
}

/* 5 dic (9w-9c) · «Retirar la verificación» (para cuando el Super Admin la exponga; aquí no hay pantalla): una persona de Confianza (conf:aprobar), de SU
   ciudad, nunca sobre su persona y con motivo. La verificación viva pasa a «cancelada» (la persona vuelve a necesitar una para recibir como independiente:
   driver_indep_al_dia la pausa con su motivo) y queda en la auditoría (solo inserción) en la MISMA transacción. La base vuelve a exigir el permiso, la ciudad
   y «nunca su persona» (antecedentes_retirar, 0275); antecedentes_cancelar (sin persona) ya solo cancela la invitación que el proveedor no creó (pedirAntecedentes).
   El proveedor no se toca aquí: con el servicio real, cancelar su invitación o su reporte va con el adaptador (9w-12). Guardián retirarAntecedentesConfianza. */
const RETIRABLE: Record<string, Bi> = {
  invited: { es: "invitada", en: "invited" }, pending: { es: "en curso", en: "in progress" }, consider: { es: "por decidir", en: "to decide" },
  adverse_pending: { es: "aviso previo enviado", en: "pre-adverse notice sent" }, clear: { es: "aprobada", en: "approved" },
};
export async function retirarAntecedentes(s: Staff, checkId: string, motivo: unknown): Promise<{ ok: true; estado: "cancelled" } | No> {
  if (!s.puede("conf", "aprobar")) return no("No tienes permiso para retirar verificaciones.", "You do not have permission to withdraw checks.");
  if (!ID.test(String(checkId))) return no("Esa verificación ya no está.", "That check is no longer there.");
  const m = typeof motivo === "string" ? motivo.replace(/\s+/g, " ").trim() : "";
  if (m.length < 3 || m.length > 300) return no("Escribe por qué se retira (de 3 a 300 letras).", "Write why it is withdrawn (3 to 300 characters).");
  const k = (await db().query<{ user_id: string; city_id: string; status: string }>(
    `select user_id::text, city_id, status from driver_background_checks where id = $1::bigint`, [checkId])).rows[0];
  if (!k || (s.cities.length && !s.cities.includes(k.city_id))) return no("Esa verificación ya no está.", "That check is no longer there.");
  if (await esSuPersona(db(), s.id, k.user_id)) return no("Esa verificación es tuya, o de una cuenta que se juntó con la tuya: la retira otra persona del equipo.", "That check is yours, or from an account merged with yours: another team member withdraws it.");
  if (!RETIRABLE[k.status]) return no("Esa verificación ya terminó: no hay nada que retirar.", "That check has already ended: there is nothing to withdraw.");
  try {
    await tx(async (c) => {
      const antes = RETIRABLE[k.status]!;
      const x = (await c.query<{ x: string }>(`select antecedentes_retirar($1::bigint, $2::uuid) as x`, [checkId, s.id])).rows[0]!.x;
      if (x !== "cancelled") throw new Error("paso inválido: ya cambió");
      await auditar(c, { actor: s.id, action: "repartidor.antecedentes.retirar", targetKind: "user", targetId: k.user_id, city: k.city_id,
        before: { estado: antes.es }, after: { estado: "retirada", ref: { verificacion: checkId } }, reason: m });
    });
    return { ok: true, estado: "cancelled" };
  } catch (e) {
    return { ok: false, msg: /nadie retira su propia/.test(String((e as Error)?.message)) ? { es: "Esa verificación es tuya: la retira otra persona del equipo.", en: "That check is yours: another team member withdraws it." }
      : /no es de tu ciudad/.test(String((e as Error)?.message)) ? { es: "Esa verificación ya no está.", en: "That check is no longer there." }
      : /lo hace una persona de Confianza/.test(String((e as Error)?.message)) ? { es: "No tienes permiso para retirar verificaciones.", en: "You do not have permission to withdraw checks." } : enPalabras(e) };
  }
}

/* El estado de la verificación para el equipo (Repartidor 360°, 9w-9): solo el estado y sus fechas, y solo para Confianza (conf:ver). */
export async function antecedentesDe(s: Staff, userId: string): Promise<{ estado: string; resultado: string | null; previo: string | null; espera: string | null; final: string | null; renovar: string | null;
  disputa: string | null; disputaCerrada: string | null; revisado: string | null } | null> {
  if (!s.puede("conf", "ver") || !UUID.test(userId)) return null;
  const r = (await db().query<{ estado: string; resultado: string | null; previo: string | null; espera: string | null; final: string | null; renovar: string | null;
    disputa: string | null; disputaCerrada: string | null; revisado: string | null; city_id: string }>(
    `select status as estado, result as resultado, ${ISO("pre_adverse_at")} as previo, ${ISO("adverse_wait_until")} as espera, ${ISO("final_adverse_at")} as final, renew_due::text as renovar,
            ${ISO("disputed_at")} as disputa, ${ISO("dispute_closed_at")} as "disputaCerrada", revised_result as revisado, city_id
       from driver_background_checks where user_id = $1::uuid order by id desc limit 1`, [userId])).rows[0];
  if (!r || (s.cities.length && !s.cities.includes(r.city_id))) return null;
  const { city_id: _c, ...x } = r;
  return x;
}

/* ════════════════════ Simulador del sandbox ════════════════════ */
/* La persona «termina» en la página del proveedor (solo el simulador; solo su propia invitación): el proveedor manda sus eventos firmados por el mismo
   camino que un webhook de verdad. `resultado` lo elige quien prueba. */
export async function simCompletarAntecedentes(userId: string, invitacion: string, resultado: "clear" | "consider"): Promise<boolean> {
  if (P.modoAntecedentes() !== "simulador" || !UUID.test(userId) || !/^inv_sim_[a-f0-9]{24}$/.test(invitacion)) return false;
  const k = (await db().query<{ candidate_ref: string }>(
    `select candidate_ref from driver_background_checks where provider = 'simulador' and invitation_ref = $1 and user_id = $2::uuid and status = 'invited'`, [invitacion, userId])).rows[0];
  if (!k) return false;
  const evs = P.eventosSimulados({ invitacion, candidato: k.candidate_ref, resultado });
  if (!evs) return false;
  for (const ev of evs) if ((await recibirEvento(ev.cuerpo, ev.firma)) === "firma") return false;
  return true;
}

/* ════════════════════ El barrido ════════════════════ */
/* Cada minuto (lib/barrido.ts): vencer y pausar (papeles_barrido), los avisos de vencimiento (30, 7 y 1 día; una vez cada uno), el aviso final de las
   adversas cuya espera terminó (sin disputa abierta) y la purga de los archivos que ya no valen. */
export async function barrerPapeles(): Promise<{ vencidos: number; avisos: number; finales: number; purgados: number }> {
  const U = await import("./barrido-uno"), B = new U.Fallos("papeles");
  const v = (await db().query<{ x: { documentos: number; verificaciones: number; pausados: number; activados: string[] } }>(`select papeles_barrido(500) as x`)).rows[0]!.x;
  let avisos = 0, finales = 0, purgados = 0;
  // Quien el barrido activó (ya cumplía todo; lo último fue la cuenta de pagos): su aviso, una vez por activación (la hora en que quedó activa).
  const activados = v.activados?.length ? (await db().query<{ u: string; t: string }>(
    `select user_id::text as u, extract(epoch from indep_status_at)::bigint::text as t from driver_profiles where user_id = any($1::uuid[]) and indep_status = 'active'`, [v.activados])).rows : [];
  await B.cada(activados, (a) => a.u, async (a) => { await avisarA(a.u, "drv_indep_activo", {}, `indep-activo:${a.u}:${a.t}`); avisos++; });
  // Los avisos: lo aprobado que vence en 30 días o menos (y lo que venció hoy), de quien sigue en el alta o activo.
  const vencen = (await db().query<{ id: string; user_id: string; kind: TipoDoc; vence: string; dias: number; status: string }>(
    `select d.id::text, d.user_id::text, d.kind, d.expires_on::text as vence, d.expires_on - hoy_en_ciudad(d.city_id) as dias, d.status
       from driver_documents d join driver_profiles p on p.user_id = d.user_id
      where ((d.status = 'approved' and d.expires_on <= hoy_en_ciudad(d.city_id) + 31) or (d.status = 'expired' and d.updated_at > now() - interval '1 day'))
        and p.indep_status in ('applying', 'review', 'active', 'paused')
      order by d.expires_on, d.id limit 500`)).rows;
  await B.cada(vencen, (d) => d.id, async (d) => {
    if (d.status === "expired" || d.dias < 0) { await avisarA(d.user_id, "drv_doc_vencido", { doc: NOMBRE_DOC[d.kind] }, `doc-vencido:${d.id}`); avisos++; return; }
    const tramo = d.dias <= 1 ? 1 : d.dias <= 7 ? 7 : d.dias <= 30 ? 30 : 0;
    if (!tramo) return;
    const f = fechaBi(d.vence);
    await avisarA(d.user_id, "drv_doc_vence", { doc: NOMBRE_DOC[d.kind], fecha: f.es, fecha_en: f.en }, `doc-vence:${d.id}:${tramo}`);
    avisos++;
  });
  // Paso 2 de la decisión adversa: el aviso final (lo manda el proveedor), y después la base (que vuelve a exigir la espera). Con una disputa, nunca el
  // barrido: lo decide una persona de Confianza (decidirAntecedentes, «adverse_final»).
  const due = (await db().query<{ id: string; report_ref: string | null; user_id: string; city_id: string }>(
    `select k.id::text, k.report_ref, k.user_id::text, k.city_id from driver_background_checks k
      where k.status = 'adverse_pending' and k.adverse_wait_until <= now() and k.disputed_at is null order by k.adverse_wait_until, k.id limit 50`)).rows;
  await B.cada(due, (k) => k.id, async (k) => {
    if (!(await P.avisoFinal(k.report_ref, `fin-${k.id}`)).ok) throw new Error("el proveedor no mandó el aviso final");
    await tx(async (c) => {
      const x = (await c.query<{ x: string }>(`select antecedentes_adversa_final($1::bigint) as x`, [k.id])).rows[0]!.x;
      if (x === "adverse_final") await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.antecedentes.adversa_final', 'user', $1, $2, $3)`,
        [k.user_id, k.city_id, JSON.stringify({ decision: "aviso final de decisión adversa", ref: { verificacion: k.id } })]);
    });
    finales++;
  });
  // La purga: el archivo de lo que ya no vale (reemplazado, rechazado, vencido) pasado el plazo, y lo de las cuentas borradas; la fila queda «purged».
  if (mediosListos()) {
    await U.porTandas(B, 200, async (vistos) => (await db().query<{ id: string; object_key: string }>(
      `(select d.id::text, d.object_key from driver_documents d
         where d.status in ('rejected', 'expired', 'replaced') and d.updated_at < now() - make_interval(days => coalesce(cfg_int('docs_rep_retener_dias'), 90))
           and not (d.id = any($1::bigint[])) order by d.updated_at, d.id limit 200)
       union all
       (select d.id::text, d.object_key from users u join driver_documents d on d.user_id = u.id
         where u.status = 'deleted' and u.purged_at < now() - make_interval(days => coalesce(cfg_int('docs_rep_retener_dias'), 90)) and d.status <> 'purged'
           and not (d.id = any($1::bigint[])) order by d.id limit 200)`, [vistos])).rows, (d) => d.id, async (d) => {
      await borrarObjeto(d.object_key);
      await tx(async (c) => {
        const x = await c.query<{ user_id: string; city_id: string }>(`update driver_documents set status = 'purged' where id = $1::bigint and status <> 'purged' returning user_id::text, city_id`, [d.id]);
        const f = x.rows[0];
        if (f) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'repartidor.documento.purgar', 'user', $1, $2, $3)`,
          [f.user_id, f.city_id, JSON.stringify({ archivo: "borrado del almacén", ref: { documento: d.id } })]);
      });
      purgados++;
    });
  }
  B.fin();
  return { vencidos: v.documentos + v.verificaciones, avisos, finales, purgados };
}
