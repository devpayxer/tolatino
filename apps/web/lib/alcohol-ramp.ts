import "server-only";
import type { PoolClient } from "pg";
import type { Sharp } from "sharp";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { open } from "node:fs/promises";
import type { Staff } from "./admin";
import { ponerAcceso, qAcceso, type Acceso } from "./acceso-db";
import { subirRamp, type Ramp } from "./alcohol-entrega";
export { estadoDeRamp, type EstadoRamp, type RampRepartidor } from "./alcohol-ramp-estado";
import { abrirImagenSubida, esPdfDeVerdad } from "./formato-imagen";
import { borrarObjeto, guardarArchivo, guardarObjeto, mediosListos } from "./medios";
import { pdfActivo } from "./repartidor-papeles";
import { db, tx } from "./db";
import { antesDeGuardar, despuesDeGuardar, archivoSeQueda, papelApartado, papelNoSeAcepta, prepararPapel, retenerSubido, type PorDentro } from "./retencion-papel";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* 9al-13 (plan docs/diseno/plan/alcohol.md §3.5, §4.6, §4.7, §7.1, §7.2, §7.4; migración 0443) · Las PANTALLAS de la constancia RAMP: el archivo y quién lo ve.
   Lo que decide (quién sube, quién revisa, que vence sola, que sin ella no se lleva alcohol) ya lo decide la base (alcohol_ramp_*, repartidor_puede_alcohol);
   aquí solo se guarda el archivo y se arma lo que cada pantalla lee.
   · Quién la sube: la PERSONA DEL NEGOCIO para un repartidor activo de su equipo (0443: alcohol_ramp_subir exige dueño o miembro activo). El repartidor la ve
     en su app (misRamp: estado, vencimiento, motivo del rechazo) y no la sube: así lo dicen 0443 y el plan §7.4 («la sube el negocio»).
   · El archivo: almacén PRIVADO, privado/ramp/<uuid>.jpg|pdf (nginx nunca sirve privado/), la foto rehecha sin metadatos; un PDF solo si es un PDF de verdad y
     sin contenido activo (el mismo filtro que los papeles del repartidor, pdfActivo). Primero el archivo, después la fila; si la fila no entra, el archivo sale.
   · Quién ve el archivo: SOLO el equipo de To'Latino con Repartidores › aprobar en la ciudad de la constancia, con un enlace firmado de 5 minutos atado a su
     PERSONA (la firma lleva su id; la ruta vuelve a mirar staff() y el permiso), nunca de su propio negocio ni su propia constancia (rampEsSuya);
     app/api/alcohol/ramp/[id]; cada vez queda en la auditoría. Ni el negocio ni el repartidor ni el cliente lo vuelven a ver: el panel ve el estado.
   Como DoorDash (el Dasher sube su certificado de alcohol en la app y no recibe pedidos con alcohol sin él), Instacart (la capacitación de alcohol del estado
   es requisito para ver esos pedidos) y Uber Eats (la entrega de alcohol se habilita aparte). */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID = /^\d{1,18}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_RAMP = 10 * 1024 * 1024;
/* La fecha de vencimiento: un día que existe (2026-02-31 no: ida y vuelta) y como mucho a 5 años. Que ya venció lo dice la base (alcohol_ramp_subir). Se pregunta
   ANTES de abrir el archivo (la ruta, en `antes`, y guardarRamp otra vez). */
export const RAMP_MAX_ANOS = 5;
export function venceRampValido(vence: unknown, ahora = Date.now()): boolean {
  if (typeof vence !== "string" || !DIA.test(vence)) return false;
  const t = Date.parse(`${vence}T12:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== vence) return false;
  // El mismo día de hoy, 5 años después, comparado como texto AAAA-MM-DD (sin sumar años a una fecha: el 29 de febrero no se desborda).
  const h = new Date(ahora).toISOString().slice(0, 10);
  return vence <= `${Number(h.slice(0, 4)) + RAMP_MAX_ANOS}${h.slice(4)}`;
}
export const ENLACE_RAMP_SEG = 300;
/* Seguridad · S-08 · Tope de constancias subidas por PERSONA y por hora, compartido entre procesos (lib/topes.ts, ventana de una hora en rate_counters):
   un negocio sube la de cada repartidor de su equipo y alguna vez la repite; 20 por hora alcanza de sobra. Se cuenta ANTES de recibir el archivo. */
export const RAMP_SUBIDAS_HORA = 20, RAMP_VENTANA_S = 3600;
export const RAMP_TOPE_TEXTO = { es: "Ya subiste muchas constancias en la última hora. Inténtalo más tarde.", en: "You have uploaded many certificates in the last hour. Try again later." } as const;

/* ── Subir (la ruta app/api/alcohol/ramp ya comprobó el acceso al panel y recibió el archivo) ── */
export async function guardarRamp(userId: string, driverId: string, vence: string, a: { ruta: string; bytes: number }, alGuardar?: Parameters<typeof subirRamp>[4]): Promise<{ ok: true; id: string } | { ok: false; msg: Bi }> {
  if (!UUID.test(userId) || !ID.test(driverId)) return no("Ese repartidor no existe.", "That driver does not exist.");
  if (!venceRampValido(vence)) return no("Escribe la fecha de vencimiento de la constancia (como mucho a 5 años).", "Enter the certificate's expiration date (5 years out at most).");
  if (!mediosListos()) return no("La constancia no se puede subir en este momento.", "The certificate cannot be uploaded right now.");
  if (!(a.bytes > 0) || a.bytes > MAX_RAMP) return no("El archivo pesa demasiado (máximo 10 MB).", "The file is too large (10 MB max).");
  const fh = await open(a.ruta, "r");
  const crudo = Buffer.alloc(a.bytes);
  let pdf: Buffer | null = null;
  try {
    await fh.read(crudo, 0, a.bytes, 0);
    if (crudo.subarray(0, 5).toString("latin1") === "%PDF-") pdf = crudo;
  } finally { await fh.close(); }
  if (pdf && pdfActivo(pdf)) return no("Ese PDF trae contenido que no aceptamos. Sube una foto de la constancia.", "That PDF has content we do not accept. Upload a photo of the certificate.");
  if (pdf && !esPdfDeVerdad(pdf)) return no("Ese PDF está dañado o no es un PDF. Sube una foto de la constancia.", "That PDF is damaged or is not a PDF. Upload a photo of the certificate.");
  let foto: Buffer | null = null, img: Sharp | null = null;
  if (!pdf) {
    const ab = await abrirImagenSubida(a.ruta);
    if (!ab.ok) return ab.motivo === "pixeles" ? no(ab.mensaje.es, ab.mensaje.en) : no("Eso no parece una foto ni un PDF. Sube la foto de la constancia en JPG, PNG o WebP, o un PDF.", "That does not look like a photo or a PDF. Upload the certificate as a JPG, PNG or WebP photo, or a PDF.");
    try { img = ab.img; foto = await ab.img.clone().rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer(); }
    catch { return no("Eso no parece una foto ni un PDF. Prueba con otro archivo.", "That does not look like a photo or a PDF. Try another file."); }
  }
  // S-47 · Su contenido, como el de los papeles del repartidor (lib/retencion-papel.ts).
  const noEs = () => no("Eso no parece una foto ni un PDF. Prueba con otro archivo.", "That does not look like a photo or a PDF. Try another file.");
  const papel = await prepararPapel({ crudo, pdf, img, foto }).catch(() => null);
  if (!papel || (await papelNoSeAcepta(papel, userId, driverId))) return noEs();
  const id = randomUUID(), clave = `privado/ramp/${id}.${pdf ? "pdf" : "jpg"}`;
  if (foto) await guardarObjeto(clave, foto, "image/jpeg");
  else await guardarArchivo(clave, a.ruta, "application/pdf");
  let retenida = false;
  const r = await subirRamp(userId, driverId, clave, vence, async (c, x) => { await despuesDeGuardar(c, userId, "constancia", x.id, papel); if (alGuardar) await alGuardar(c, x); },
    async (c) => { await antesDeGuardar(c, papel).catch((e) => { retenida = true; throw e; }); }).catch(() => ({ ok: false as const, msg: { es: "No pudimos guardar la constancia. Inténtalo otra vez.", en: "We could not save the certificate. Try again." } }));
  if (!r.ok || !r.id) {
    // borde: privado — la constancia vive en privado/ramp/: nunca se sirve por /medios/.
    await borrarObjeto(clave).catch(() => undefined);
    if (retenida) { await retenerSubido(papel, userId, driverId); return noEs(); }
    return { ok: false, msg: r.ok ? { es: "No pudimos guardar la constancia. Inténtalo otra vez.", en: "We could not save the certificate. Try again." } : r.msg };
  }
  return { ok: true, id: r.id };
}

/* ── Super Admin › Colas › Constancias RAMP ── por revisar (las más viejas primero) o aprobadas (las que vencen antes primero), de las ciudades del rol. */
export type RampFila = { id: string; repartidor: string; negocio: string; negocioId: string; ciudad: string; vence: string; subida: string; estado: Ramp["estado"]; vigente: boolean; cursor: string };
export async function rampParaRevisar(s: Staff, vista: "revision" | "aprobadas", despues: string | null = null, n = 30): Promise<{ filas: RampFila[]; mas: string | null }> {
  if (!s.puede("dlv", "ver")) return { filas: [], mas: null };
  const L = Math.max(1, Math.min(100, n));
  const k = despues && /^[0-9TZ:.-]{10,32}\|\d{1,18}$/.test(despues) ? despues.split("|") : [null, null];
  const orden = vista === "revision" ? "r.created_at" : "r.expires_on::timestamptz";
  const r = await qAcceso<RampFila>({ equipo: s.id },
    `select r.id::text, d.display_name as repartidor, b.name as negocio, b.id as "negocioId", r.city_id as ciudad, to_char(r.expires_on, 'YYYY-MM-DD') as vence,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as subida, r.status as estado,
            r.status = 'approved' and r.expires_on >= fecha_en_ciudad(r.city_id, now()) as vigente,
            to_char(${orden} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || r.id as cursor
       from driver_alcohol_certs r join delivery_drivers d on d.id = r.driver_id and d.business_id = r.business_id join businesses b on b.id = r.business_id
      where r.status = $1 and not papel_apartado('constancia', r.id) and ($2::text[] is null or r.city_id = any($2::text[]))
        and ($3::timestamptz is null or (${orden}, r.id) > ($3::timestamptz, $4::bigint))
      order by ${orden}, r.id limit $5`, [vista === "revision" ? "review" : "approved", s.cities.length ? s.cities : null, k[0], k[1], L + 1]);
  const filas = r.rows.slice(0, L);
  return { filas, mas: r.rows.length > L ? filas[filas.length - 1]!.cursor : null };
}

/* ── El archivo, solo con enlace firmado de 5 minutos ── la firma es de ESA constancia y de ESA persona del equipo (su id);
   la ruta vuelve a mirar la sesión (staff()), el permiso y que no sea lo suyo. */
function secreto(): string | null {
  const s = (process.env.AUTH_SECRET ?? "").trim();
  return s ? createHash("sha256").update(`tl-ramp-alcohol:${s}`).digest("hex") : null;
}
const firma = (cert: string, quien: string, hasta: number, s: string) => createHmac("sha256", s).update(`${cert}.${quien}.${hasta}`).digest("hex");
/* Solo quien la revisa: Repartidores › aprobar en la ciudad de la constancia. Ni el negocio ni el repartidor (ven el estado, no el archivo). */
const puedeVer = (ciudad: string, equipo: Staff) => equipo.puede("dlv", "aprobar") && (!equipo.cities.length || equipo.cities.includes(ciudad));
const quienPide = (equipo: Staff): Acceso => ({ equipo: equipo.id });

/* Lo suyo: la constancia de un negocio suyo (dueña o del equipo del negocio) o de su propia persona (sus cuentas juntadas, también). Ni la ve, ni la aprueba,
   ni la rechaza, ni la revoca: lo hace otra persona del equipo. La base lo vuelve a exigir al decidir (alcohol_ramp_revisar / _revocar). Una constancia que
   no existe no es «suya» (quien llama contesta su «no está»). Guardianes equipoNoActuaSobreSuNegocio y equipoNoActuaSobreSuPersona. */
export async function rampEsSuya(staffId: string, certId: string): Promise<boolean> {
  if (!UUID.test(staffId) || !ID.test(certId)) return false;
  const x = (await qAcceso<{ negocio: string; usuario: string }>({ equipo: staffId }, `select business_id as negocio, user_id::text as usuario from driver_alcohol_certs where id = $1::bigint`, [certId])).rows[0];
  if (!x) return false;
  if (await esSuNegocio(db(), staffId, x.negocio)) return true;
  if (await esSuPersona(db(), staffId, x.usuario)) return true;
  return false;
}

/* S-47 · Una constancia por dentro, para la protección de menores (lib/retencion-papel.ts): el equipo o el sistema, ya declarados en `c`. */
export async function rampPorDentro(c: PoolClient, certId: string): Promise<PorDentro | null> {
  return (await c.query<PorDentro>(`select case when purged_at is null then object_key end as clave, status = 'review' as abierto, status = 'approved' as vigente, city_id as ciudad, created_by::text as subio, user_id::text as "deQuien", business_id as negocio from driver_alcohol_certs where id = $1::bigint`, [certId])).rows[0] ?? null;
}

export async function enlaceRamp(equipo: Staff, certId: string, ahora = Date.now()): Promise<{ url: string; vence: number } | null> {
  if (!UUID.test(equipo.id) || !ID.test(certId)) return null;
  if (await rampEsSuya(equipo.id, certId)) return null;
  const s = secreto();
  if (!s) return null;
  const d = (await qAcceso<{ ciudad: string }>(quienPide(equipo), `select city_id as ciudad from driver_alcohol_certs where id = $1::bigint and purged_at is null`, [certId])).rows[0];
  if (!d || !puedeVer(d.ciudad, equipo) || (await papelApartado("constancia", certId))) return null;
  const hasta = Math.floor(ahora / 1000) + ENLACE_RAMP_SEG;
  return { url: `/api/alcohol/ramp/${certId}?h=${hasta}&f=${firma(certId, equipo.id, hasta, s)}`, vence: hasta };
}

export async function rampParaEntregar(certId: string, q: { h: string | null; f: string | null }, equipo: Staff | null, ahora = Date.now()):
  Promise<{ ok: true; clave: string; tipo: string; ciudad: string; repartidor: string } | { ok: false }> {
  const NO = { ok: false as const };
  if (!equipo || !UUID.test(equipo.id) || !ID.test(certId) || !q.h || !/^\d{9,11}$/.test(q.h) || !q.f || !/^[a-f0-9]{64}$/.test(q.f)) return NO;
  const s = secreto();
  if (!s) return NO;
  const hasta = Number(q.h);
  if (hasta < Math.floor(ahora / 1000) || hasta > Math.floor(ahora / 1000) + ENLACE_RAMP_SEG) return NO;
  const a = Buffer.from(q.f, "hex"), b = Buffer.from(firma(certId, equipo.id, hasta, s), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NO;
  const d = (await qAcceso<{ ciudad: string; clave: string; repartidor: string }>(quienPide(equipo),
    `select city_id as ciudad, object_key as clave, user_id::text as repartidor from driver_alcohol_certs where id = $1::bigint and purged_at is null`, [certId])).rows[0];
  if (!d || !d.clave.startsWith("privado/ramp/") || !puedeVer(d.ciudad, equipo)) return NO;
  if (await rampEsSuya(equipo.id, certId)) return NO;
  if (await papelApartado("constancia", certId)) return NO;
  return { ok: true, clave: d.clave, tipo: d.clave.endsWith(".pdf") ? "application/pdf" : "image/jpeg", ciudad: d.ciudad, repartidor: d.repartidor };
}

/* ── Seguridad · S-08 · La foto de la constancia que ya no vale no se guarda sin plazo ── cada minuto (lib/barrido.ts): la retirada (por el negocio, el
   equipo o la renovación), la rechazada o la vencida (antes, la aprobada cuya fecha pasó queda «expired»), pasado su plazo desde que dejó de valer (alcohol_ramp_purga_desde, 0464: 30 días; la que estuvo aprobada y se retiró, 365), sale del almacén privado
   (privado/ramp/) y la fila queda con purged_at y su renglón de auditoría (alcohol_ramp_purgada, que vuelve a mirar el plazo y el estado con la fila
   tomada). La que está en revisión o aprobada nunca se toca. Por tandas de 200, la que vence antes primero; una que el almacén no deja borrar no frena a las
   demás (lib/barrido-uno.ts) y se reintenta en la vuelta siguiente. Si el proceso cae entre borrar y marcar, la vuelta siguiente la vuelve a borrar
   (borrar lo que ya no está no falla) y la marca. Prueba: pruebas/e2e/alc9al13servidor.cjs; guardián alcoholRamp. */
const BARRIDO_RAMP: Acceso = { sistema: "barrido-ramp" };
export async function purgarRamp(): Promise<number> {
  if (!mediosListos()) return 0;
  const U = await import("./barrido-uno"), B = new U.Fallos("rampPurga");
  let n = 0;
  // Primero, la aprobada cuya fecha ya pasó queda «expired» (alcohol_ramp_vencer): desde ahí corre su plazo.
  await B.uno("vencer", async () => { await qAcceso(BARRIDO_RAMP, `select alcohol_ramp_vencer(200)`); });
  await U.porTandas(B, 200, async (vistos) => (await qAcceso<{ id: string; object_key: string }>(BARRIDO_RAMP,
    `select id::text, object_key from alcohol_ramp_por_purgar(200, $1::bigint[])`, [vistos])).rows, (x) => x.id, async (x) => {
    if (!x.object_key.startsWith("privado/ramp/")) return;
    const ok = await tx(async (c) => {
      await ponerAcceso(c, BARRIDO_RAMP);
      if (await archivoSeQueda(c, "constancia", x.id)) return false; // S-47 · lo mira un Admin: con su fila tomada, su archivo espera
      // borde: privado — la constancia vive en privado/ramp/: nunca se sirve por /medios/.
      await borrarObjeto(x.object_key);
      return (await c.query<{ ok: boolean }>(`select alcohol_ramp_purgada($1::bigint) as ok`, [x.id])).rows[0]?.ok === true;
    });
    if (ok) n++;
  });
  B.fin();
  return n;
}
