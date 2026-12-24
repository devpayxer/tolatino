import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { cifrar, descifrar, huella } from "./cifrado";
import { cfgSql } from "./config";
import { BASE_URL, encolar, modoCorreo } from "./correo";
import { marco } from "./correo/plantillas";
import { db } from "./db";
import { MAX_ENLACES, type Bi, type CampoAviso, type CosaD, type Datos, type EntradaAviso, type EntradaContra } from "./derechos-comun";
import { dentroDelTope } from "./topes";
import { CONTROL_OK } from "./visible-publico";

/* 24 dic (carril Confianza, pieza 2; carril-confianza.md §2 y sus ajustes; 1226–1229) · Derechos de autor: el aviso de /dmca (con o sin cuenta), confirmar su
   correo, la respuesta de quien lo publicó (contranotificación) y lo que corre solo (plazos, cierre y purga). Comparado con YouTube (el aviso con sus datos, la
   respuesta y el plazo antes de volver a mostrar) y Etsy (enlace por enlace, no la tienda entera).
   - Los datos de quien firma viven SOLO en dmca_private, cifrados, y nadie los lee sin declararse (RLS: el equipo o el sistema). Nunca van a un registro, a una
     lista ni a quien publicó (a quien publicó: nombre y obra). El correo que los lleva sale cifrado (encolar con «privado»).
   - Un enlace solo se reconoce si lo que señala se ve en público AHORA; lo oculto, lo privado y lo que no existe contestan lo mismo.
   - Decide el equipo (app/admin/acciones-colas.ts › decidirDmca). Lo que vuelve a mostrarse pasa solo por lib/derechos-vuelta.ts. */
type Q = Pool | PoolClient;
type No = { ok: false; campo?: CampoAviso; msg: Bi };
const no = (es: string, en: string, campo?: CampoAviso): No => ({ ok: false, msg: { es, en }, ...(campo ? { campo } : {}) });
const limpio = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "");
const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const CORREO = /^[^\s@<>"',;:\\]{1,64}@[a-z0-9](?:[a-z0-9.-]{0,250}[a-z0-9])?\.[a-z]{2,24}$/i;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
/* Un buzón, una huella: sin la +etiqueta y, en Gmail, sin los puntos (si no, el tope por correo se salta con víctima+1@). El correo al que se escribe no cambia. */
export function buzon(c: string): string {
  const [u = "", d = ""] = c.trim().toLowerCase().split("@"), g = d === "gmail.com" || d === "googlemail.com", l = u.split("+")[0]!;
  return `${g ? l.replace(/\./g, "") : l}@${g ? "gmail.com" : d}`;
}
const huellaCorreo = (c: string) => huella(`dmca:${buzon(c)}`);
/* ¿Lo mandó alguien del equipo? (el correo de su cuenta, o el de una que se juntó con ella). Quien avisó es parte: ni lo decide ni ve los datos. */
export async function esQuienAviso(c: Q, staff: string, aviso: string): Promise<boolean> {
  const E = (await (c as PoolClient).query<{ e: string }>(`select lower(email::text) as e from users where id = any ((select sus_cuentas(cuenta_que_queda($1::uuid)))::uuid[]) and email is not null`, [staff])).rows.map((x) => huellaCorreo(x.e));
  return !!E.length && !!(await (c as PoolClient).query(`select 1 from dmca_notices where id = $1::bigint and email_hash = any ($2::text[])`, [aviso, E])).rowCount;
}
/* Todo lo que señala tiene que ser de las ciudades de quien actúa (sin ciudades: todas). */
export async function deSusCiudades(c: Q, ciudades: string[], aviso: string): Promise<boolean> {
  return !ciudades.length || !(await (c as PoolClient).query(`select 1 from dmca_items where notice_id = $1::bigint and not (city_id = any ($2::text[])) limit 1`, [aviso, ciudades])).rowCount;
}
/* A quien avisó se le escribe algo con datos de otra persona solo si su correo está confirmado, o si el equipo lo dio de alta desde su carta o su correo. */
export async function correoSirve(c: Q, aviso: string): Promise<"si" | "sin_confirmar" | "no_dejo"> {
  const n = (await (c as PoolClient).query<{ hay: boolean; ok: boolean }>(`select email_hash is not null as hay, email_confirmed_at is not null or source <> 'formulario' as ok from dmca_notices where id = $1::bigint`, [aviso])).rows[0];
  return !n?.hay ? "no_dejo" : n.ok ? "si" : "sin_confirmar";
}
export const TOPES_DMCA = { intentosHora: 30, ipHora: 5, ipDia: 20, correoDia: 3, dia: 200 } as const;
const CONFIRMAR_DIAS = 14;

/* ── Qué señala un enlace ── */
export type Senal = { kind: CosaD | "page"; id: string | null; path: string; ciudad: string; lado: "persona" | "negocio" | "nadie"; quien: string | null; negocio: string | null };
type FilaS = { id: string; ciudad: string; quien: string | null; negocio: string | null; k?: string };
const BIZ = "[a-z0-9]+(?:-[a-z0-9]+)*", NUM = "[1-9]\\d{0,17}";
/* null: no es un enlace de To'Latino. */
export function rutaNuestra(url: string, host: string | null): URL | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const h = u.host.toLowerCase();
  return h === "tolatino.com" || h.endsWith(".tolatino.com") || h === new URL(BASE_URL()).host.toLowerCase() || (!!host && h === host.toLowerCase()) ? u : null;
}
const NEG_VE = `b.status = 'active'`;
export async function reconocer(c: Q, u: URL): Promise<Senal[]> {
  let p: string;
  try { p = decodeURIComponent(u.pathname).replace(/\/+$/, ""); } catch { return []; }
  const q = c as PoolClient;
  let m: RegExpExecArray | null;
  if ((m = new RegExp(`^/comunidad/p/(${NUM})$`).exec(p))) {
    const cm = /^#c(\d{1,18})$/.exec(u.hash)?.[1];
    if (cm) return (await q.query<FilaS>(`select c.id::text, c.city_id as ciudad, c.author_user_id::text as quien, c.business_id as negocio from com_comments c join com_posts p on p.id = c.post_id
      where c.id = $1::bigint and p.id = $2::bigint and c.status = 'visible' and p.status = 'visible' and p.publish_at <= now()`, [cm, m[1]])).rows.map((x) => ({ kind: "com_comment", id: x.id, path: `${p}#c${x.id}`, ciudad: x.ciudad, lado: x.negocio ? "negocio" : "persona", quien: x.quien, negocio: x.negocio })); // hecho como negocio: es del negocio (y quien lo escribió también es parte)
    return (await q.query<FilaS>(`select p.id::text, p.city_id as ciudad, case when p.author_kind = 'user' then p.author_user_id::text end as quien, null as negocio from com_posts p
      where p.id = $1::bigint and p.status = 'visible' and p.publish_at <= now()`, [m[1]])).rows.map((x) => ({ kind: "com_post", id: x.id, path: p, ciudad: x.ciudad, lado: x.quien ? "persona" : "nadie", quien: x.quien, negocio: null }));
  }
  if ((m = new RegExp(`^/n/(${BIZ})/empleo/(${NUM})$`).exec(p)))
    return (await q.query<FilaS>(`select j.id::text, j.city_id as ciudad, j.created_by::text as quien, b.id as negocio from job_postings j join businesses b on b.id = j.business_id
      where j.id = $1::bigint and b.id = $2 and ${NEG_VE} and j.status in ('live', 'filled') and j.hidden_at is null`, [m[2], m[1]])).rows.map((x) => ({ kind: "job", id: x.id, path: p, ciudad: x.ciudad, lado: "negocio", quien: null, negocio: x.negocio }));
  if ((m = new RegExp(`^/eventos/([a-z0-9-]{1,160})$`).exec(p)))
    return (await q.query<FilaS>(`select e.id::text, e.city_id as ciudad, null as quien, b.id as negocio from events e join businesses b on b.id = e.business_id
      where (e.slug = $1::text or e.slug || '-' || e.id = $1::text) and ${NEG_VE} and e.status = 'live' and e.hidden_at is null`, [m[1]])).rows.map((x) => ({ kind: "event", id: x.id, path: p, ciudad: x.ciudad, lado: "negocio", quien: null, negocio: x.negocio }));
  if ((m = /^\/medios\/n\/([0-9a-f-]{36})(?:\.w\d+)?\.(?:jpg|webp)$/.exec(p)))
    return fotosDe(c, `/medios/n/${m[1]}.jpg`);
  if ((m = new RegExp(`^/n/(${BIZ})(?:/[a-z-]+)*(?:/${NUM})?$`).exec(p))) {
    const it = u.searchParams.get("plato") ?? u.searchParams.get("producto");
    if (it && new RegExp(`^${NUM}$`).test(it))
      return (await q.query<FilaS>(`select i.id::text, b.city_id as ciudad, null as quien, b.id as negocio from items i join businesses b on b.id = i.business_id
        where i.id = $1::bigint and b.id = $2 and ${NEG_VE} and i.status = 'live' and i.removed_at is null and ${CONTROL_OK("i")}`, [it, m[1]])).rows.map((x) => ({ kind: "item", id: x.id, path: `/n/${m![1]}?producto=${x.id}`, ciudad: x.ciudad, lado: "negocio", quien: null, negocio: x.negocio }));
    return (await q.query<FilaS>(`select b.id, b.city_id as ciudad, null as quien, b.id as negocio from businesses b where b.id = $1 and ${NEG_VE}`, [m[1]])).rows.map((x) => ({ kind: "page", id: null, path: p, ciudad: x.ciudad, lado: "negocio", quien: null, negocio: x.negocio }));
  }
  return [];
}
/* Las filas públicas de una foto (una misma foto puede estar en dos sitios). De quién es: la de una publicación o una reseña, de quien la subió; la de la
   página, un producto, una novedad, un evento o la cara de alguien del equipo, del negocio. */
async function fotosDe(c: Q, url: string): Promise<Senal[]> {
  const r = (await (c as PoolClient).query<FilaS & { k: string }>(
    `select m.id::text, m.owner_kind as k, m.uploaded_by::text as quien, b.id as negocio, coalesce(b.city_id, p.city_id, u.home_city_id, 'hzl') as ciudad
       from media m
       left join com_posts p on m.owner_kind = 'com_post' and p.id = entero_o_nulo(m.owner_id) and p.status = 'visible' and p.publish_at <= now()
       left join reviews r on m.owner_kind = 'review' and r.id = entero_o_nulo(m.owner_id) and r.status = 'visible'
       left join business_posts bp on m.owner_kind = 'post' and bp.id = entero_o_nulo(m.owner_id) and bp.status <> 'removed' and bp.hidden_at is null and bp.publish_at <= now()
       left join events e on m.owner_kind = 'event' and e.id = entero_o_nulo(m.owner_id) and e.status = 'live' and e.hidden_at is null
       left join items i on m.owner_kind = 'item' and i.id = entero_o_nulo(m.owner_id) and i.status = 'live' and i.removed_at is null and ${CONTROL_OK("i")}
       left join business_members bm on m.owner_kind = 'member' and bm.id = uuid_o_nulo(m.owner_id) and bm.status = 'active' and bm.show_on_page
       left join users u on m.owner_kind = 'user' and u.id = uuid_o_nulo(m.owner_id) and u.photo_url = m.url and u.status = 'active'
       left join businesses b on b.status = 'active' and b.id = coalesce(case when m.owner_kind in ('business', 'logo') then m.owner_id end, r.business_id, bp.business_id, e.business_id, i.business_id, bm.business_id)
      where m.url = $1 and m.status = 'visible' and not m.private and m.purged_at is null and (b.id is not null or p.id is not null or u.id is not null) order by m.id limit 5`, [url])).rows;
  return r.map((x) => { const persona = ["com_post", "review", "user"].includes(x.k); return { kind: "media", id: x.id, path: url, ciudad: x.ciudad, lado: persona ? (x.quien ? "persona" : "nadie") : "negocio", quien: persona ? x.quien : null, negocio: x.negocio }; });
}

/* ── El aviso ── */
type Listo = { d: Datos; obra: string; S: (Senal & { detalle: string | null })[] };
async function revisar(p: EntradaAviso, host: string | null, conCorreo: boolean): Promise<Listo | No> {
  const d: Datos = { nombre: limpio(p?.nombre, 120), direccion: limpio(p?.direccion, 240), telefono: limpio(p?.telefono, 30), correo: limpio(p?.correo, 254).toLowerCase(), firma: limpio(p?.firma, 120) }, obra = limpio(p?.obra, 1000);
  if (d.nombre.length < 3) return no("Escribe tu nombre completo.", "Write your full name.", "nombre");
  if (d.direccion.length < 8) return no("Escribe tu dirección completa.", "Write your full address.", "direccion");
  if (!/^[+\d][\d\s().-]{6,29}$/.test(d.telefono) || d.telefono.replace(/\D/g, "").length < 7) return no("Escribe un teléfono donde te encontremos.", "Write a phone number where we can reach you.", "telefono");
  if (conCorreo || d.correo) if (!CORREO.test(d.correo)) return no("Revisa tu correo.", "Check your email.", "correo");
  if (obra.length < 10) return no("Di qué obra es tuya: qué es y dónde se ve la original.", "Say which work is yours: what it is and where the original is.", "obra");
  const E = (Array.isArray(p?.enlaces) ? p.enlaces : []).map((x) => ({ url: limpio(x?.url, 400), detalle: limpio(x?.detalle, 300) })).filter((x) => x.url);
  if (!E.length) return no("Pega al menos un enlace de To’Latino.", "Paste at least one To’Latino link.", "enlaces");
  if (E.length > MAX_ENLACES) return no(`Hasta ${MAX_ENLACES} enlaces por aviso.`, `Up to ${MAX_ENLACES} links per notice.`, "enlaces");
  const S: Listo["S"] = [];
  for (const [i, x] of E.entries()) {
    const u = rutaNuestra(x.url, host);
    if (!u) return no(`El enlace ${i + 1} no es de To’Latino.`, `Link ${i + 1} is not from To’Latino.`, "enlaces");
    const r = await reconocer(db(), u);
    if (!r.length) return no(`El enlace ${i + 1} no lleva a algo que se vea en To’Latino. Ábrelo y cópialo tal como sale en tu navegador.`, `Link ${i + 1} does not lead to something shown on To’Latino. Open it and copy it exactly as your browser shows it.`, "enlaces");
    for (const y of r) {
      if (y.kind === "page" && x.detalle.length < 8) return no(`El enlace ${i + 1} es la página entera de un negocio: di qué foto o qué texto es.`, `Link ${i + 1} is a whole business page: say which photo or which text it is.`, "enlaces");
      if (!S.some((z) => z.kind === y.kind && (y.kind === "page" ? z.path === y.path && z.detalle === x.detalle : z.id === y.id))) S.push({ ...y, detalle: x.detalle || null });
    }
  }
  if (p.buenaFe !== true || p.exacto !== true || p.perjurio !== true) return no("Marca las tres frases: sin ellas el aviso no vale.", "Check the three statements: the notice is not valid without them.", "frases");
  if (!d.firma || plano(d.firma) !== plano(d.nombre)) return no("Firma escribiendo tu nombre completo, igual que arriba.", "Sign by typing your full name, the same as above.", "firma");
  return { d, obra, S };
}
/* Guarda el aviso, lo señalado, los datos cifrados y su caso en la cola. */
async function guardar(c: PoolClient, l: Listo, o: { source: "formulario" | "carta" | "correo"; staff: string | null; en: boolean; token: string | null }): Promise<{ id: string; numero: string }> {
  const n = (await c.query<{ id: string; numero: string }>(
    `insert into dmca_notices (city_id, source, lang, work, email_hash, confirm_hash, confirm_expires_at, entered_by)
     values ($1, $2, $3, $4, $5, $6, case when $6::text is not null then now() + interval '${CONFIRMAR_DIAS} days' end, $7) returning id::text, number as numero`,
    [l.S[0]!.ciudad, o.source, o.en ? "en" : "es", l.obra, l.d.correo ? huellaCorreo(l.d.correo) : null, o.token ? hash(o.token) : null, o.staff])).rows[0]!;
  for (const x of l.S) await c.query(
    `insert into dmca_items (notice_id, city_id, kind, target_id, path, detail, owner_side, user_id, business_id) values ($1::bigint, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [n.id, x.ciudad, x.kind, x.id, x.path.slice(0, 300), x.detalle, x.lado, x.quien, x.negocio]);
  await c.query(`insert into dmca_private (ref_kind, ref_id, name_enc, data_enc) values ('aviso', $1::bigint, $2, $3)`, [n.id, cifrar(l.d.nombre), cifrar(JSON.stringify(l.d))]);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('dmca', 'dmca_notice', $1, $2, 'normal')`, [n.id, l.S[0]!.ciudad]);
  return n;
}
export type ResAviso = { ok: true; numero: string; sinAcuse?: true; enlacePrueba?: string } | No;
const MUCHOS = no("Llegaron muchos avisos seguidos. Inténtalo más tarde o mándalo por correo o carta al agente de derechos de autor.", "Too many notices in a row. Try again later or send it by email or mail to the copyright agent.");
export async function mandarAviso(p: EntradaAviso, o: { host: string | null; conexion: string | null; en: boolean }): Promise<ResAviso> {
  // El campo que nadie ve: un programa que lo llena recibe la misma respuesta y no se guarda nada.
  if (typeof p?.web === "string" && p.web.trim()) return { ok: true, numero: `DA-${randomInt(1000, 9999)}` };
  if (o.conexion && !(await dentroDelTope("dmca_intentos", o.conexion, TOPES_DMCA.intentosHora, 3600))) return MUCHOS;
  const l = await revisar(p, o.host, true);
  if ("ok" in l) return l;
  if (o.conexion && (!(await dentroDelTope("dmca_ip_hora", o.conexion, TOPES_DMCA.ipHora, 3600)) || !(await dentroDelTope("dmca_ip_dia", o.conexion, TOPES_DMCA.ipDia, 86400)))) return MUCHOS;
  const token = randomBytes(24).toString("base64url");
  const n = await txAcceso({ sistema: "derechos" }, async (c) => {
    // Por correo y global: la cuenta se hace con su candado, así dos a la vez no se pasan.
    await c.query(`select pg_advisory_xact_lock(hashtextextended('dmca:dia', 0))`);
    const x = (await c.query<{ mio: number; todos: number }>(`select count(*) filter (where email_hash = $1)::int as mio, count(*)::int as todos from dmca_notices where created_at > now() - interval '1 day' and source = 'formulario'`, [huellaCorreo(l.d.correo)])).rows[0]!;
    if (x.mio >= TOPES_DMCA.correoDia) return null;
    // El tope global no cierra la puerta: el aviso entra a la cola igual y solo se deja de mandar el acuse (así nadie usa el formulario para llenar buzones).
    return { ...(await guardar(c, l, { source: "formulario", staff: null, en: o.en, token })), n: x.todos };
  });
  if (!n) return MUCHOS;
  if (n.n >= TOPES_DMCA.dia) {
    if (n.n === TOPES_DMCA.dia) await alEquipo({ ref: ["dmca_notice", n.id], ciudad: l.S[0]!.ciudad, numero: n.numero }, { es: `hoy llegaron más de ${TOPES_DMCA.dia} avisos. Los que siguen entran a la cola sin acuse por correo.`, en: `more than ${TOPES_DMCA.dia} notices arrived today. The next ones enter the queue without an email receipt.` });
    return { ok: true, numero: n.numero, sinAcuse: true };
  }
  const href = `/dmca/confirmar?t=${token}`;
  await escribirA(n.id, l.d.correo, o.en, { asunto: { es: `Recibimos tu aviso ${n.numero}`, en: `We received your notice ${n.numero}` },
    texto: { es: "Recibimos tu aviso de derechos de autor. Confirma que este correo es tuyo: así sabemos a dónde escribirte.", en: "We received your copyright notice. Confirm this email is yours so we know where to write to you." },
    filas: [[{ es: "Número", en: "Number" }, n.numero], [{ es: "Enlaces señalados", en: "Links reported" }, String(l.S.length)]],
    nota: { es: "Una persona del equipo lo revisa. Si no lo mandaste tú, ignora este correo.", en: "A person on the team reviews it. If you did not send it, ignore this email." }, cta: { l: { es: "Confirmar mi correo", en: "Confirm my email" }, href }, idem: `dmca:acuse:${n.id}` });
  return { ok: true, numero: n.numero, ...(modoCorreo() === "pruebas" ? { enlacePrueba: href } : {}) };
}
/* Uno que llegó por carta o correo: lo escribe el equipo (con su permiso, en acciones-derechos.ts). El correo puede faltar en una carta. */
export async function altaAMano(p: EntradaAviso, o: { staff: string; source: "carta" | "correo"; host: string | null; en: boolean; ciudades: string[] }): Promise<{ ok: true; numero: string; id: string; ciudad: string } | No> {
  const l = await revisar(p, o.host, o.source === "correo");
  if ("ok" in l) return l;
  if (o.ciudades.length && l.S.some((x) => !o.ciudades.includes(x.ciudad))) return no("Señala algo de otra ciudad: lo da de alta alguien con esa ciudad.", "It points to something in another city: someone with that city adds it.", "enlaces");
  const n = await txAcceso({ equipo: o.staff }, (c) => guardar(c, l, { source: o.source, staff: o.staff, en: o.en, token: null }));
  if (l.d.correo) await escribirA(n.id, l.d.correo, o.en, { asunto: { es: `Recibimos tu aviso ${n.numero}`, en: `We received your notice ${n.numero}` },
    texto: { es: "Recibimos tu aviso de derechos de autor. Una persona del equipo lo revisa y te escribe a este correo.", en: "We received your copyright notice. A person on the team reviews it and writes to you at this email." }, filas: [[{ es: "Número", en: "Number" }, n.numero]], idem: `dmca:acuse:${n.id}` });
  return { ok: true, numero: n.numero, id: n.id, ciudad: l.S[0]!.ciudad };
}
/* Confirmar es un BOTÓN (abrir el enlace no confirma: los antivirus abren los enlaces). */
export async function confirmarAviso(token: string): Promise<{ ok: true; numero: string } | No> {
  const mal = no("Ese enlace no sirve o ya venció. Tu aviso sigue en revisión.", "That link does not work or has expired. Your notice is still under review.");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token ?? ""))) return mal;
  const r = (await db().query<{ numero: string }>(`update dmca_notices set email_confirmed_at = coalesce(email_confirmed_at, now()) where confirm_hash = $1 and confirm_expires_at > now() returning number as numero`, [hash(token)])).rows[0];
  return r ? { ok: true, numero: r.numero } : mal;
}

/* ── Escribirle a quien avisó (o a quien contestó): siempre cifrado en la bandeja de salida ── */
type Carta = { asunto: Bi; texto: Bi; filas?: [Bi, string][]; nota?: Bi; cta?: { l: Bi; href: string }; idem: string };
export async function escribirA(aviso: string, correo: string, en: boolean, x: Carta): Promise<boolean> {
  if (!correo) return false;
  const L = (b: Bi) => (en ? b.en : b.es);
  const { html, text } = marco({ es: !en, pre: L(x.asunto), titulo: L(x.asunto), intro: L(x.texto), filas: (x.filas ?? []).map(([k, v]) => [L(k), v] as [string, string]), nota: x.nota ? L(x.nota) : undefined, cta: x.cta ? { l: L(x.cta.l), href: `${BASE_URL()}${x.cta.href}` } : undefined });
  const r = await encolar({ userId: null, to: correo, tpl: "dmca", subject: L(x.asunto), html, text, ref: ["dmca_notice", aviso], idem: x.idem, privado: true }).catch(() => null);
  return !!r && (await db().query<{ s: string }>(`select status as s from email_outbox where id = $1::bigint`, [r.id])).rows[0]?.s !== "fallo";
}
type Quien = { equipo: string } | { sistema: string };
export async function datosDe(q: Quien, kind: "aviso" | "contra", id: string): Promise<Datos | null> {
  const r = (await qAcceso<{ e: Buffer | null }>(q, `select data_enc as e from dmca_private where ref_kind = $1 and ref_id = $2::bigint`, [kind, id])).rows[0];
  const t = descifrar(r?.e ?? null);
  return t ? (JSON.parse(t) as Datos) : null;
}
/* Al correo de quien avisó, con lo que se decidió. false: no dejó correo (llegó por carta). */
export async function escribirAlAviso(q: Quien, aviso: string, x: Carta): Promise<boolean> {
  const d = await datosDe(q, "aviso", aviso), en = (await db().query<{ l: string }>(`select lang as l from dmca_notices where id = $1::bigint`, [aviso])).rows[0]?.l === "en";
  return d?.correo ? escribirA(aviso, d.correo, en, x) : false;
}

/* ── El caso, para el equipo ── */
type ItemF = { id: string; kind: CosaD | "page"; target_id: string | null; path: string; detail: string | null; lado: "persona" | "negocio" | "nadie"; quien: string | null; persona: string | null; negocio: string | null; negocio_n: string | null; status: string; held: boolean };
export async function senalados(aviso: string): Promise<(ItemF & { texto: string; foto: string | null; cuenta: number })[]> {
  return (await db().query<ItemF & { texto: string; foto: string | null; cuenta: number }>(
    `select /* pantalla */ i.id::text, i.kind, i.target_id, i.path, i.detail, i.owner_side as lado, i.user_id::text as quien, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as persona, i.business_id as negocio, b.name as negocio_n, i.status, i.held,
            left(coalesce(case i.kind when 'com_post' then (select body from com_posts where id = entero_o_nulo(i.target_id)) when 'com_comment' then (select body from com_comments where id = entero_o_nulo(i.target_id))
              when 'post_comment' then (select body from post_comments where id = entero_o_nulo(i.target_id)) when 'review' then (select body from reviews where id = entero_o_nulo(i.target_id)) when 'post' then (select title from business_posts where id = entero_o_nulo(i.target_id))
              when 'job' then (select title->>'es' from job_postings where id = entero_o_nulo(i.target_id)) when 'event' then (select title->>'es' from events where id = entero_o_nulo(i.target_id)) when 'item' then (select name->>'es' from items where id = entero_o_nulo(i.target_id)) end, ''), 200) as texto,
            case when i.kind = 'media' then (select url from media where id = uuid_o_nulo(i.target_id) and purged_at is null) end as foto,
            case i.owner_side when 'negocio' then derechos_reincidencia(null, i.business_id) when 'persona' then derechos_reincidencia(i.user_id, null) else 0 end as cuenta
       from dmca_items i left join users u on u.id = i.user_id left join businesses b on b.id = i.business_id where i.notice_id = $1::bigint order by i.id`, [aviso])).rows;
}
/* Lo de una página que se puede señalar (lo que se ve hoy): sus fotos y sus textos. */
export async function deLaPagina(c: Q, negocio: string): Promise<{ k: string; l: string; foto: string | null }[]> {
  return (await (c as PoolClient).query<{ k: string; l: string; foto: string | null }>(
    `(select 'media:' || m.id as k, 'Foto ' || row_number() over (order by m.sort, m.id) as l, m.url as foto from media m where m.owner_kind = 'business' and m.owner_id = $1 and m.status = 'visible' order by m.sort, m.id limit 40)
     union all (select 'post:' || p.id, 'Novedad · ' || left(p.title, 60), null from business_posts p where p.business_id = $1 and p.status = 'live' and p.hidden_at is null order by p.id desc limit 20)
     union all (select 'media:' || m.id, 'Foto de la novedad · ' || left(p.title, 50), m.url from business_posts p join media m on m.owner_kind = 'post' and m.owner_id = p.id::text and m.status = 'visible' where p.business_id = $1 and p.status = 'live' and p.hidden_at is null order by m.id desc limit 20)
     union all (select 'item:' || i.id, 'Producto · ' || left(i.name->>'es', 60), null from items i where i.business_id = $1 and i.status = 'live' and i.removed_at is null order by i.id limit 80)
     union all (select 'review:' || r.id, 'Reseña · ' || left(coalesce(r.body, ''), 60), null from reviews r where r.business_id = $1 and r.status = 'visible' and coalesce(r.body, '') <> '' order by r.id desc limit 20)
     union all (select 'media:' || m.id, 'Foto de una reseña', m.url from reviews r join media m on m.owner_kind = 'review' and m.owner_id = r.id::text and m.status = 'visible' where r.business_id = $1 and r.status = 'visible' order by m.id desc limit 20)
     union all (select 'post_comment:' || k.id, 'Comentario · ' || left(k.body, 60), null from post_comments k join business_posts p on p.id = k.post_id where p.business_id = $1 and k.status = 'visible' order by k.id desc limit 20)`, [negocio])).rows;
}
/* De quién es algo elegido de la página. */
export async function duenoDe(c: PoolClient, kind: string, id: string): Promise<{ lado: "persona" | "negocio"; quien: string | null }> {
  if (kind === "review") return { lado: "persona", quien: (await c.query<{ u: string }>(`select user_id::text as u from reviews where id = $1::bigint`, [id])).rows[0]?.u ?? null };
  if (kind === "post_comment") return { lado: "persona", quien: (await c.query<{ u: string }>(`select user_id::text as u from post_comments where id = $1::bigint`, [id])).rows[0]?.u ?? null };
  const m = kind === "media" ? (await c.query<{ k: string; u: string | null }>(`select owner_kind as k, uploaded_by::text as u from media where id = $1::uuid`, [id])).rows[0] : null;
  return m?.k === "review" && m.u ? { lado: "persona", quien: m.u } : { lado: "negocio", quien: null };
}
export type ContraF = { id: string; aviso: string; numero: string; quien: string; status: string; at: string; desde: string | null; hasta: string | null; abre: boolean };
export async function contraFila(id: string): Promise<ContraF | null> {
  return (await db().query<ContraF>(
    `select /* pantalla */ k.id::text, k.notice_id::text as aviso, n.number as numero, k.user_id::text as quien, k.status, k.created_at::text as at, k.from_on::text as desde, k.until_on::text as hasta,
            coalesce((now() at time zone coalesce(c.timezone, 'America/New_York'))::date >= k.from_on, false) as abre
       from dmca_counters k join dmca_notices n on n.id = k.notice_id join cities c on c.id = k.city_id where k.id = $1::bigint`, [id])).rows[0] ?? null;
}
/* `datos`: solo quien puede decidir (colas:aprobar) ve los de quien firma. */
export async function datosDmca(staff: string, kind: string, id: string, datos: boolean) {
  if (kind !== "dmca_notice" && kind !== "dmca_counter") {
    const u = kind === "user", n = (await db().query<{ n: number; tope: number; meses: number }>(`select derechos_reincidencia($1, $2) as n, ${cfgSql("dmca_reincidencia_n")} as tope, ${cfgSql("dmca_reincidencia_meses")} as meses`, [u ? id : null, u ? null : id])).rows[0]!;
    const quien = u ? (await db().query<{ t: string }>(`select /* pantalla */ coalesce(nullif(trim(coalesce(first_name, '') || ' ' || left(coalesce(last_name, ''), 1)), ''), 'Vecino') as t from users where id = $1::uuid`, [id])).rows[0]?.t ?? "—" : null;
    const L = (await db().query<{ numero: string; at: string }>(`select distinct on (n.decided_at, n.id) n.number as numero, n.decided_at::text as at from dmca_items i join dmca_notices n on n.id = i.notice_id where i.status = 'hidden'
      and case when $2::text is not null then i.owner_side = 'negocio' and i.business_id = $2 else i.owner_side = 'persona' and i.user_id = any ((select sus_cuentas(cuenta_que_queda($1::uuid)))::uuid[]) end order by n.decided_at desc, n.id limit 20`, [u ? id : null, u ? null : id])).rows;
    const curso = u ? [] : await (await import("./negocio-cambios")).enCurso(db(), id);
    return { t: "reincide" as const, persona: u, quien, ...n, avisos: L, curso };
  }
  const k = kind === "dmca_counter" ? await contraFila(id) : null, aviso = k?.aviso ?? id;
  const n = (await db().query<{ numero: string; work: string | null; source: string; status: string; at: string; confirmado: boolean; lang: string; tz: string }>(
    `select zona_ciudad(city_id) as tz, number as numero, work, source, status, received_at::text as at, email_confirmed_at is not null as confirmado, lang from dmca_notices where id = $1::bigint`, [aviso])).rows[0];
  if (!n) return null;
  const S = await senalados(aviso), pag = [...new Set(S.filter((x) => x.kind === "page" && x.status === "reported").map((x) => x.negocio!))];
  return { t: k ? ("contra" as const) : ("aviso" as const), ...n, datos: datos ? await datosDe({ equipo: staff }, "aviso", aviso) : null, puede: datos, correo: await correoSirve(db(), aviso), noSalio: !!k && (await db().query<{ s: string }>(`select status as s from email_outbox where idem_key like $1 order by id desc limit 1`, [`dmca:contra:${k.id}%`])).rows[0]?.s === "fallo", S, contra: k, datosContra: k && datos ? await datosDe({ equipo: staff }, "contra", k.id) : null,
    pagina: Object.fromEntries(await Promise.all(pag.map(async (b) => [b, await deLaPagina(db(), b)] as const))) as Record<string, { k: string; l: string; foto: string | null }[]> };
}
export type CasoDmca = NonNullable<Awaited<ReturnType<typeof datosDmca>>>;

/* ── Contestar (contranotificación): solo quien lo publicó; en lo de un negocio, su dueño o quien edita la página; en lo de To'Latino, nadie desde aquí ── */
const PUEDE = `((i.owner_side = 'persona' and i.user_id = any ((select sus_cuentas(cuenta_que_queda($1::uuid)))::uuid[]))
  or (i.owner_side = 'negocio' and exists (select 1 from business_members m where m.business_id = i.business_id and m.user_id = $1::uuid and m.status = 'active' and m.panel_off_at is null
        and (m.kind = 'owner' or m.panel_access && array['all', 'page']))))`;
/* Mi cuenta › Avisos de moderación: los avisos con algo oculto que esta persona puede ver (lo suyo y lo de sus negocios), también un plato, una vacante o una novedad. */
export async function misDerechos(userId: string): Promise<{ numero: string; cosa: CosaD; n: number; negocio: string | null; at: string }[]> {
  return (await db().query<{ numero: string; cosa: CosaD; n: number; negocio: string | null; at: string }>(
    `select n.number as numero, min(i.kind) as cosa, count(*)::int as n, min(b.name) as negocio, n.decided_at::text as at from dmca_items i join dmca_notices n on n.id = i.notice_id left join businesses b on b.id = i.business_id
      where n.status = 'accepted' and i.status = 'hidden' and ${PUEDE} group by n.id order by n.decided_at desc limit 50`, [userId])).rows;
}
/* Desde cuándo corre el plazo para contestar: desde que se ocultó o, si a su respuesta le faltaba algo, desde que se le pidió. */
const DESDE_CONTESTAR = `greatest(n.decided_at, (select max(k.decided_at) from dmca_counters k where k.notice_id = n.id and k.status = 'incomplete'))`;
export async function miAviso(userId: string, numero: string) {
  if (!/^DA-\d{1,12}$/.test(numero)) return null;
  const n = (await db().query<{ id: string; numero: string; work: string | null; at: string; cerrado: boolean; dias: number; desde: string; tz: string }>(
    `select zona_ciudad(n.city_id) as tz, n.id::text, n.number as numero, n.work, n.decided_at::text as at, ${DESDE_CONTESTAR}::text as desde, n.closed_at is not null as cerrado, ${cfgSql("dmca_contestar_dias")} as dias from dmca_notices n where n.number = $2 and n.status = 'accepted'
        and exists (select 1 from dmca_items i where i.notice_id = n.id and i.status in ('hidden', 'restored') and ${PUEDE})`, [userId, numero])).rows[0];
  if (!n) return null;
  const I = (await db().query<{ id: string; kind: CosaD; path: string; negocio: string | null; status: string; contra: string | null; t: string }>(
    `select i.id::text, i.kind, i.target_id as t, i.path, b.name as negocio, i.status, i.counter_id::text as contra from dmca_items i left join businesses b on b.id = i.business_id where i.notice_id = $2::bigint and i.status in ('hidden', 'restored') and ${PUEDE} order by i.id`, [userId, n.id])).rows;
  // Se soltó, pero otra causa u otro aviso lo tiene oculto: no se dice que se ve.
  const V = await import("./derechos-vuelta");
  for (const x of I) if (x.status === "restored" && !(await V.seVe(db(), x.kind, x.t))) x.status = "sigue";
  const k = (await db().query<{ status: string; reason: string | null; desde: string | null; hasta: string | null }>(
    `select k.status, k.reason, k.from_on::text as desde, k.until_on::text as hasta from dmca_counters k where k.notice_id = $1::bigint and (k.user_id = $2::uuid or k.id = any ($3::bigint[])) order by k.id desc limit 1`, [n.id, userId, I.map((x) => x.contra).filter(Boolean)])).rows[0] ?? null;
  const nombre = descifrar((await qAcceso<{ e: Buffer | null }>({ sistema: "derechos" }, `select name_enc as e from dmca_private where ref_kind = 'aviso' and ref_id = $1::bigint`, [n.id])).rows[0]?.e ?? null);
  return { numero: n.numero, obra: n.work, at: n.at, tz: n.tz, quien: nombre, items: I, contra: k, puede: !n.cerrado && I.some((x) => x.status === "hidden") && (!k || k.status === "incomplete"), vence: new Date(new Date(n.desde).getTime() + n.dias * 86_400_000).toISOString() };
}
export type MiAviso = NonNullable<Awaited<ReturnType<typeof miAviso>>>;
export async function contestar(userId: string, numero: string, p: EntradaContra): Promise<{ ok: true } | No> {
  const noEsta = no("No encontramos ese aviso entre lo tuyo.", "We could not find that notice among yours.");
  if (!/^DA-\d{1,12}$/.test(String(numero))) return noEsta;
  const d: Datos = { nombre: limpio(p?.nombre, 120), direccion: limpio(p?.direccion, 240), telefono: limpio(p?.telefono, 30), correo: "", firma: limpio(p?.firma, 120) };
  if (d.nombre.length < 3) return no("Escribe tu nombre completo.", "Write your full name.", "nombre");
  if (d.direccion.length < 8) return no("Escribe tu dirección completa.", "Write your full address.", "direccion");
  if (!/^[+\d][\d\s().-]{6,29}$/.test(d.telefono) || d.telefono.replace(/\D/g, "").length < 7) return no("Escribe un teléfono donde te encontremos.", "Write a phone number where we can reach you.", "telefono");
  if (p.error !== true || p.corte !== true || p.notificar !== true) return no("Marca las tres frases: sin ellas la respuesta no vale.", "Check the three statements: the answer is not valid without them.", "frases");
  if (!d.firma || plano(d.firma) !== plano(d.nombre)) return no("Firma escribiendo tu nombre completo, igual que arriba.", "Sign by typing your full name, the same as above.", "firma");
  return txAcceso({ sistema: "derechos" }, async (c): Promise<{ ok: true } | No> => {
    await c.query(`select k.id from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1 order by k.id for update of k`, [numero]); // el orden de candados de siempre: las respuestas y después el aviso
    const n = (await c.query<{ id: string; ciudad: string; cerrado: boolean; status: string }>(`select id::text, city_id as ciudad, closed_at is not null as cerrado, status from dmca_notices where number = $1 for update`, [numero])).rows[0];
    if (!n || n.status !== "accepted") return noEsta;
    const I = (await c.query<{ id: string; status: string; vivo: boolean }>(
      `select i.id::text, i.status, exists (select 1 from dmca_counters k where k.id = i.counter_id and k.status in ('received', 'sent', 'lawsuit', 'rejected')) as vivo from dmca_items i where i.notice_id = $2::bigint and i.status in ('hidden', 'restored') and ${PUEDE}`, [userId, n.id])).rows;
    if (!I.length) return noEsta;
    if (n.cerrado) return no("Ese aviso ya se cerró. Escríbenos desde Ayuda.", "That notice is already closed. Write to us from Help.");
    const libres = I.filter((x) => x.status === "hidden" && !x.vivo).map((x) => x.id);
    if (!libres.length) return no("Ya hay una respuesta a este aviso.", "There is already an answer to this notice.");
    const k = (await c.query<{ id: string }>(`insert into dmca_counters (notice_id, city_id, user_id) values ($1::bigint, $2, $3::uuid) on conflict do nothing returning id::text`, [n.id, n.ciudad, userId])).rows[0];
    if (!k) return no("Ya hay una respuesta a este aviso.", "There is already an answer to this notice.");
    await c.query(`update dmca_items set counter_id = $2::bigint where id = any ($1::bigint[])`, [libres, k.id]);
    await c.query(`insert into dmca_private (ref_kind, ref_id, name_enc, data_enc) values ('contra', $1::bigint, $2, $3)`, [k.id, cifrar(d.nombre), cifrar(JSON.stringify(d))]);
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('dmca', 'dmca_counter', $1, $2, 'alta')`, [k.id, n.ciudad]);
    return { ok: true };
  });
}

/* ── Avisar a quien lo publicó ── */
export async function avisarDuenos(aviso: string, tpl: "oculto" | "visible" | "sigue", ids: string[] | null = null): Promise<void> {
  const { avisar, avisarNegocio } = await import("./avisos");
  const n = (await db().query<{ numero: string }>(`select number as numero from dmca_notices where id = $1::bigint`, [aviso])).rows[0];
  if (!n) return;
  const D = (await db().query<{ lado: string; quien: string | null; negocio: string | null; nombre: string | null }>(
    `select distinct i.owner_side as lado, case when i.owner_side = 'persona' then i.user_id::text end as quien, case when i.owner_side = 'negocio' then i.business_id end as negocio, case when i.owner_side = 'negocio' then b.name end as nombre
       from dmca_items i left join businesses b on b.id = i.business_id where i.notice_id = $1::bigint and i.owner_side <> 'nadie' and i.status = $2 and ($3::bigint[] is null or i.id = any ($3::bigint[]))`, [aviso, tpl === "oculto" ? "hidden" : "restored", ids])).rows;
  const o = { href: `/cuenta/derechos/${n.numero}`, ref: ["dmca_notice", aviso] as [string, string] }, v = { numero: n.numero }; // ni el nombre ni la obra: los ve en su cuenta (miAviso)
  for (const x of D) {
    if (x.quien) await avisar(x.quien, `dmca_${tpl}`, v, { ...o, sinSms: true }).catch(() => undefined);
    else if (x.negocio) await avisarNegocio(x.negocio, `biz_dmca_${tpl}`, { ...v, negocio: x.nombre ?? "" }, o).catch(() => undefined);
  }
}
/* Al soltar: «se ve otra vez» solo de lo que de verdad volvió; de lo demás, que sigue oculto. */
export async function avisarVuelta(aviso: string, n: { vuelven: string[]; siguen: string[] }): Promise<void> {
  if (n.vuelven.length) await avisarDuenos(aviso, "visible", n.vuelven);
  if (n.siguen.length) await avisarDuenos(aviso, "sigue", n.siguen);
}
/* Dos negocios que se juntan: lo señalado del duplicado (y su reincidencia) es del que queda; un caso abierto por reincidencia, también. */
export async function alFusionar(c: PoolClient, queda: string, dup: string): Promise<void> {
  const L = (await c.query<{ n: string }>(`update dmca_items set business_id = $1 where business_id = $2 returning notice_id::text as n`, [queda, dup])).rows.map((x) => x.n);
  await c.query(`update queue_items q set subject_id = $1, business_id = $1 where q.queue = 'dmca' and q.subject_kind = 'business' and q.subject_id = $2 and q.status = 'open'
    and not exists (select 1 from queue_items o where o.queue = 'dmca' and o.subject_kind = 'business' and o.subject_id = $1 and o.status = 'open')`, [queda, dup]);
  await c.query(`update queue_items set status = 'decided', decision = 'fusion', reason = 'El negocio se juntó con otro que ya tiene su caso.', decided_at = now() where queue = 'dmca' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [dup]);
  for (const n of new Set(L)) await mirarReincidencia(c, n);
}
/* Dos cuentas que se juntan (lib/datos/fusionar.ts): el caso abierto por reincidencia es de la que queda, y uno solo; si juntas llegan al número, se abre. Lo señalado
   y las respuestas siguen con la cuenta que las hizo (sus_cuentas las suma). Va con la cuenta ya fusionada. */
export async function alFusionarCuentas(c: PoolClient, desde: string, hacia: string): Promise<void> {
  await c.query(`update queue_items q set subject_id = $2 where q.queue = 'dmca' and q.subject_kind = 'user' and q.subject_id = $1 and q.status = 'open'
    and not exists (select 1 from queue_items o where o.queue = 'dmca' and o.subject_kind = 'user' and o.subject_id = $2 and o.status = 'open')`, [desde, hacia]);
  await c.query(`update queue_items set status = 'decided', decision = 'fusion', reason = 'La cuenta se juntó con otra que ya tiene su caso.', decided_at = now() where queue = 'dmca' and subject_kind = 'user' and subject_id = $1 and status = 'open'`, [desde]);
  const L = (await c.query<{ n: string }>(`select distinct notice_id::text as n from dmca_items where owner_side = 'persona' and status = 'hidden' and user_id = any ((select sus_cuentas($1::uuid))::uuid[])`, [desde])).rows;
  for (const x of L) await mirarReincidencia(c, x.n);
}
/* Al llegar a dmca_reincidencia_n: un caso para que un Admin decida. Nunca se cierra solo. */
export async function mirarReincidencia(c: PoolClient, aviso: string): Promise<void> {
  await c.query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
     select distinct 'dmca', case when x.b is null then 'user' else 'business' end, coalesce(x.b, x.u), x.b, x.ciudad, 'alta'
       from (select case when i.owner_side = 'negocio' then i.business_id end as b, case when i.owner_side = 'persona' then cuenta_que_queda(i.user_id)::text end as u, min(i.city_id) as ciudad
               from dmca_items i where i.notice_id = $1::bigint and i.status = 'hidden' and i.owner_side <> 'nadie' group by 1, 2) x
      where derechos_reincidencia(uuid_o_nulo(x.u), x.b) >= cfg_int('dmca_reincidencia_n')
     on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [aviso]);
}

/* ── Lo que corre solo (lib/barrido.ts) ── */
async function alEquipo(k: { ref: [string, string]; ciudad: string; numero: string }, que: Bi): Promise<void> {
  const ids = (await db().query<{ u: string }>(`select m.user_id::text as u from staff_members m join queue_roles q on q.role = m.role and q.queue = 'dmca' and q.allowed where m.status = 'active' and (cardinality(m.cities) = 0 or $1 = any (m.cities))`, [k.ciudad])).rows.map((x) => x.u);
  if (ids.length) await (await import("./avisos")).avisarMuchos(ids, "dmca_plazo", { es: { numero: k.numero, que: que.es }, en: { numero: k.numero, que: que.en } }, { href: "/admin/colas?cola=dmca", ref: k.ref }).catch(() => undefined);
}
const HOY = `(now() at time zone coalesce(c.timezone, 'America/New_York'))::date`;
export async function barrerDerechos(): Promise<number> {
  let n = 0;
  type K = { id: string; ciudad: string; numero: string };
  // Ya se puede volver a mostrar · mañana (hábil) es el último día. Cada aviso, una vez.
  const Q1 = (await db().query<K>(`update dmca_counters k set warned_from_at = now() from cities c, dmca_notices n where c.id = k.city_id and n.id = k.notice_id and k.status = 'sent' and k.warned_from_at is null and ${HOY} >= k.from_on
    returning k.id::text, k.city_id as ciudad, n.number as numero`)).rows;
  for (const k of Q1) await alEquipo({ ...k, ref: ["dmca_counter", k.id] }, { es: "ya se puede volver a mostrar. Si te avisaron de una demanda, anótala en el caso.", en: "it can show again now. If you were told about a lawsuit, record it in the case." });
  const Q2 = (await db().query<K>(`update dmca_counters k set warned_last_at = now() from cities c, dmca_notices n where c.id = k.city_id and n.id = k.notice_id and k.status = 'sent' and k.warned_last_at is null and derechos_mas_habiles(${HOY}, 1) >= k.until_on
    returning k.id::text, k.city_id as ciudad, n.number as numero`)).rows;
  for (const k of Q2) await alEquipo({ ...k, ref: ["dmca_counter", k.id] }, { es: "vuelve a mostrarse solo el próximo día hábil si nadie anota una demanda.", en: "it shows again on its own the next business day unless someone records a lawsuit." });
  n += Q1.length + Q2.length;
  // El último día, sin demanda avisada: vuelve a mostrarse solo.
  // Una respuesta que nadie pasa en 3 días hábiles: el plazo todavía no corre y quien la mandó espera. Una alerta y prioridad alta.
  const Q3 = (await db().query<K>(`update dmca_counters k set warned_wait_at = now() from cities c, dmca_notices n where c.id = k.city_id and n.id = k.notice_id and k.status = 'received' and k.warned_wait_at is null
      and ${HOY} > derechos_mas_habiles((k.created_at at time zone coalesce(c.timezone, 'America/New_York'))::date, 3) returning k.id::text, k.city_id as ciudad, n.number as numero`)).rows;
  if (Q3.length) await db().query(`update queue_items set priority = 'alta' where queue = 'dmca' and subject_kind = 'dmca_counter' and subject_id = any ($1::text[]) and status = 'open'`, [Q3.map((k) => k.id)]);
  for (const k of Q3) await alEquipo({ ...k, ref: ["dmca_counter", k.id] }, { es: "su respuesta lleva más de 3 días hábiles sin pasar a quien avisó. Pásala hoy: el plazo corre desde ahí.", en: "its answer has waited more than 3 business days to be passed on. Pass it on today: the deadline starts there." });
  n += Q3.length;
  const T = (await db().query<{ id: string }>(`select k.id::text from dmca_counters k join cities c on c.id = k.city_id where k.status = 'sent' and k.lawsuit_at is null and ${HOY} >= k.until_on order by k.id limit 50`)).rows;
  const U = await import("./barrido-uno"), B = new U.Fallos("derechos"); // una que falla no deja sin mostrar a las demás; la tarea sale fallida y se repite
  for (const k of T) await B.uno(`respuesta ${k.id}`, async () => { if ((await volverPorContra(k.id, null)).ok) n++; });
  // Nadie contestó en dmca_contestar_dias: el caso se cierra; lo oculto sigue oculto.
  const { cerrarAviso } = await import("./derechos-vuelta"), { tx } = await import("./db");
  const V = (await db().query<{ id: string }>(`select n.id::text from dmca_notices n where n.status = 'accepted' and n.closed_at is null and ${DESDE_CONTESTAR} < now() - make_interval(days => ${cfgSql("dmca_contestar_dias")})
    and not exists (select 1 from dmca_counters k where k.notice_id = n.id and k.status in ('received', 'sent', 'lawsuit')) limit 100`)).rows;
  for (const x of V) await B.uno(`aviso ${x.id}`, async () => { if (await tx(async (c) => {
    // Otra vez, con los candados: pudo llegar una respuesta (o pedirse lo que falta) mientras tanto.
    await c.query(`select id from dmca_counters where notice_id = $1::bigint order by id for update`, [x.id]);
    await c.query(`select id from dmca_notices where id = $1::bigint for update`, [x.id]);
    if (!(await c.query(`select 1 from dmca_notices n where n.id = $1::bigint and n.closed_at is null and ${DESDE_CONTESTAR} < now() - make_interval(days => ${cfgSql("dmca_contestar_dias")}) and not exists (select 1 from dmca_counters k where k.notice_id = n.id and k.status in ('received', 'sent', 'lawsuit'))`, [x.id])).rowCount) return false;
    await cerrarAviso(c, x.id, true); return true;
  })) n++; });
  await B.uno("retención", async () => { n += await retenerDerechos(); });
  B.fin();
  return n;
}
/* La contranotificación cumplió su plazo: el equipo (staff) o el barrido (null). La base no deja antes del plazo ni con demanda avisada. */
export async function volverPorContra(id: string, staff: string | null, dentro?: (c: PoolClient) => Promise<string | null>): Promise<{ ok: true; n: number } | { ok: false; msg: Bi | string }> {
  const { tx } = await import("./db"), { cerrarAviso, volverAMostrar } = await import("./derechos-vuelta");
  const r = await tx(async (c) => {
    const k = (await c.query<{ id: string; aviso: string; ciudad: string }>(`select k.id::text, k.notice_id::text as aviso, k.city_id as ciudad from dmca_counters k where k.id = $1::bigint for update`, [id])).rows[0];
    if (!k) return { err: { es: "Esa respuesta no existe.", en: "That answer does not exist." } };
    const x = (await c.query<{ numero: string }>(`select number as numero from dmca_notices where id = $1::bigint for update`, [k.aviso])).rows[0]!;
    const e = dentro ? await dentro(c) : null;
    if (e) return { err: e };
    const ok = await c.query(`update dmca_counters k set status = 'restored' from cities c where k.id = $1::bigint and c.id = k.city_id and k.status = 'sent' and k.lawsuit_at is null and ${HOY} >= k.from_on`, [id]);
    if (!ok.rowCount) return { err: { es: "Todavía no se puede volver a mostrar, o avisaron una demanda.", en: "It cannot show again yet, or a lawsuit was reported." } };
    const L = (await c.query<{ id: string; kind: CosaD; target_id: string; business_id: string | null }>(`select id::text, kind, target_id, business_id from dmca_items where counter_id = $1::bigint and status = 'hidden' order by dmca_items.id for update`, [id])).rows;
    const n = await volverAMostrar(c, L, { why: "contra", staff });
    await c.query(`update queue_items set status = 'decided', decision = 'mostrar', reason = $2, decided_by = $3, decided_at = now() where queue = 'dmca' and subject_kind = 'dmca_counter' and subject_id = $1 and status = 'open'`, [id, "Se cumplió el plazo sin una demanda avisada.", staff]);
    await cerrarAviso(c, k.aviso);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ($1, $2, 'derechos.mostrar', 'dmca_notice', $3, $4, $5::jsonb, $6::jsonb, $7)`,
      [staff ? "staff" : "system", staff, k.aviso, k.ciudad, JSON.stringify({ aviso: x.numero, estado: "oculto" }), JSON.stringify({ estado: "levantado", cosas: n.vuelven.length, siguen: n.siguen.length }), staff ? "Contranotificación con el plazo cumplido" : "Último día sin demanda avisada (automático)"]);
    return { err: null, aviso: k.aviso, numero: x.numero, n };
  });
  if (r.err || !r.aviso) return { ok: false, msg: r.err ?? "" };
  await avisarVuelta(r.aviso, r.n!);
  if (!r.n!.vuelven.length) return { ok: true, n: 0 };
  await escribirAlAviso({ sistema: "derechos" }, r.aviso, { asunto: { es: `Aviso ${r.numero}: volvimos a mostrarlo`, en: `Notice ${r.numero}: it shows again` },
    texto: { es: "Se cumplió el plazo de la respuesta que te pasamos y no nos avisaste de una demanda: volvimos a mostrar lo que habíamos ocultado.", en: "The deadline of the answer we passed on to you ended and you did not tell us about a lawsuit: what we had hidden shows again." }, idem: `dmca:vuelve:${id}` }).catch(() => false);
  return { ok: true, n: r.n!.vuelven.length };
}
/* Los datos de quien firma, a los retener_derechos_meses de cerrado: se vacían (nombre, dirección, teléfono, correo, firma, obra y la huella del correo). Y un
   correo privado que no salió, a los 7 días. */
export async function retenerDerechos(): Promise<number> {
  const n = await txAcceso({ sistema: "derechos" }, async (c) => {
    const L = (await c.query<{ id: string }>(`update dmca_notices set purged_at = now(), work = null, reason = null, email_hash = null, confirm_hash = null, confirm_expires_at = null
      where id in (select id from dmca_notices where closed_at < now() - make_interval(months => cfg_int('retener_derechos_meses')) and purged_at is null order by dmca_notices.id limit 200 for update skip locked) returning id::text`)).rows.map((x) => x.id);
    if (L.length) {
      await c.query(`update dmca_counters set reason = null where notice_id = any ($1::bigint[]) and reason is not null`, [L]);
      await c.query(`update queue_items set reason = null where queue = 'dmca' and reason is not null and ((subject_kind = 'dmca_notice' and subject_id = any ($1::text[])) or (subject_kind = 'dmca_counter' and subject_id in (select id::text from dmca_counters where notice_id = any ($2::bigint[]))))`, [L, L]);
      await c.query(`update dmca_items set detail = null where notice_id = any ($1::bigint[])`, [L]);
      await c.query(`update dmca_private set name_enc = null, data_enc = null, purged_at = now() where purged_at is null and ((ref_kind = 'aviso' and ref_id = any ($1::bigint[]))
        or (ref_kind = 'contra' and ref_id in (select id from dmca_counters where notice_id = any ($1::bigint[]))))`, [L]);
    }
    return L.length;
  });
  const m = (await db().query(`update email_outbox set private_enc = null, private_purged_at = now(), status = case when status in ('pendiente', 'fallo', 'sin_proveedor') then 'fallo' else status end, attempts = 5
    where id in (select id from email_outbox where private_enc is not null and created_at < now() - interval '7 days' order by created_at limit 500)`)).rowCount ?? 0;
  return n + m;
}
/* ¿Quien actúa es parte del aviso? Lo publicó su persona o su negocio (también lo que ya no está oculto), lo contestó, o lo mandó. */
export async function esParte(c: Q, staff: string, aviso: string): Promise<"persona" | "negocio" | null> {
  const { esSuNegocio, esSuPersona } = await import("./su-persona");
  const x = (await (c as PoolClient).query<{ u: string[]; b: string[] }>(`select array(select user_id::text from dmca_items where notice_id = $1::bigint and user_id is not null union select user_id::text from dmca_counters where notice_id = $1::bigint) as u,
    array(select distinct business_id from dmca_items where notice_id = $1::bigint and business_id is not null) as b`, [aviso])).rows[0]!;
  if (await esSuPersona(c, staff, ...x.u)) return "persona";
  if (await esQuienAviso(c, staff, aviso)) return "persona";
  if (await esSuNegocio(c, staff, ...x.b)) return "negocio";
  return null;
}
/* Colas › Derechos de autor: los aceptados, por cursor (nunca quién avisó). */
export type AvisoAceptado = { id: string; numero: string; cerrado: boolean; cosas: number; ocultas: number; contra: string | null };
export async function avisosAceptados(s: { id: string; cities: string[] }, numero: string | null, despues: string | null): Promise<{ filas: AvisoAceptado[]; mas: string | null }> {
  const L = (await db().query<AvisoAceptado>(
    `select n.id::text, n.number as numero, n.closed_at is not null as cerrado, (select count(*)::int from dmca_items i where i.notice_id = n.id and i.kind <> 'page') as cosas, (select count(*)::int from dmca_items i where i.notice_id = n.id and i.status = 'hidden') as ocultas,
            (select k.status from dmca_counters k where k.notice_id = n.id and k.status in ('received', 'sent', 'lawsuit') order by k.id desc limit 1) as contra
       from dmca_notices n where n.status = 'accepted' and (cardinality($1::text[]) = 0 or not exists (select 1 from dmca_items i where i.notice_id = n.id and not (i.city_id = any ($1::text[])))) and ($2::text is null or n.number = $2) and ($3::bigint is null or n.id < $3::bigint) order by n.id desc limit 31`,
    [s.cities, numero && numero.trim() ? numero.trim().toUpperCase().slice(0, 20) : null, despues && /^\d{1,18}$/.test(despues) ? despues : null])).rows;
  // Lo suyo (lo publicó, es de su negocio, contestó o lo mandó) no sale: lo lleva otra persona del equipo.
  const suyos = new Set<string>();
  for (const x of L) if (await esParte(db(), s.id, x.id)) suyos.add(x.id);
  return { filas: L.slice(0, 30).filter((x) => !suyos.has(x.id)), mas: L.length > 30 ? L[29]!.id : null };
}
