"use server";
/* 5d · Super Admin: decisiones de la Comunidad en Colas (publicación o comentario reportado o marcado, persona reportada, foto que el
   modelo marcó, apelación) y Contenido › Auto-moderación (reglas, parámetros, términos, límites). Cada una: permiso de la matriz y
   ciudad de quien actúa → cambio → caso decidido → auditoría con motivo, en una transacción; después, el aviso (toda acción que oculta
   o sanciona avisa con el motivo y abre la apelación: lib/apelaciones.ts). Nada se borra. */
import { noVuelve } from "@/lib/derechos-retencion";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { txAcceso } from "@/lib/acceso-db";
import { casoSoloAdmin, colasVisibles } from "@/lib/admin-colas";
import { aplicarSancion, avisarDecision, avisarOculto, avisarSancion, cerrarApelacionesDe, decidirApelacion, textoSiNoAplica, textoYaVolvio, tomarLoApelado } from "@/lib/apelaciones";
import { avisarMuchos, avisar } from "@/lib/avisos";
import type { Cola } from "@/lib/colas";
import { tx } from "@/lib/db";
import { olvidarReglas } from "@/lib/moderacion";
import { cambiarConfig } from "@/lib/config";
import { LIMITES, PARAMS, REGLAS, TIPOS_TERMINO, type Limite, type ReglaKey, leerParam } from "@/lib/moderacion-comun";
import { MOTIVO_VOLVIO } from "@/lib/motivos-plantilla";
import { leerSancion, SANCIONES } from "@/lib/sanciones";
import type { ResAdm } from "./acciones-colas";
import { uuidONulo } from "@/lib/llave-sql";
import { esSuNegocio, esSuPersona, partesDelCaso } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { leerDecimal, leerEntero, pideConfirmar, type CambioPrecio } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
type Caso = { id: string; queue: Cola; subject_kind: string; subject_id: string; city_id: string | null; status: string };
async function abrir(c: PoolClient, s: Staff, id: string, cola: Cola): Promise<Caso | string> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(id))) return E2("Ese caso no existe.", "That case does not exist.");
  const q = (await c.query<Caso>(`select id::text, queue, subject_kind, subject_id, city_id, status from queue_items where id = $1::bigint for update`, [id])).rows[0];
  if (!q || q.queue !== cola || !colasVisibles(s).includes(q.queue) || casoSoloAdmin(s, q.subject_kind) || (s.cities.length && (!q.city_id || !s.cities.includes(q.city_id)))) return E2("Ese caso no existe.", "That case does not exist.");
  if (q.status !== "open") return E2("Este caso ya se decidió.", "This case has already been decided.");
  return q;
}
const cerrar = (c: PoolClient, q: Caso, s: Staff, decision: string, motivo: string) =>
  c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1::bigint`, [q.id, decision, motivo, s.id]);
async function quien(): Promise<Staff | null> { const s = await staff(); return s && s.puede("colas", "aprobar") ? s : null; }
const listo = () => { revalidatePath("/admin/colas"); revalidatePath("/admin/confianza"); revalidatePath("/admin/contenido"); revalidatePath("/admin"); };
const sancionValida = (k: unknown, s: Staff, E2: (a: string, b: string) => string): ReturnType<typeof leerSancion> | string => {
  if (!k) return null;
  const x = leerSancion(k);
  if (!x) return E2("Esa sanción no existe.", "That sanction does not exist.");
  if (SANCIONES[x.kind].admin && s.role !== "admin") return E2("Solo un Admin banea una cuenta.", "Only an Admin bans an account.");
  return x;
};

/* ── Publicación o comentario de la Comunidad (cola rep): ocultar (con sanción opcional) o «se queda» (si estaba auto-oculta, vuelve) ── */
export async function decidirRepCom(id: string, accion: "ocultar" | "mantener", motivo: string, sancion?: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const sk = accion === "ocultar" ? sancionValida(sancion, s, E2) : null;
  if (typeof sk === "string") return no(sk);
  // 30 nov (0258) · los mensajes de su propia persona, en su idioma
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id, "rep");
    if (typeof q === "string") return q;
    if (q.subject_kind !== "com_post" && q.subject_kind !== "com_comment") return E2("Ese caso no es de la Comunidad.", "That case is not from Community.");
    const tabla = q.subject_kind === "com_post" ? "com_posts" : "com_comments";
    const x = (await c.query<{ autor: string; negocio: string | null; status: string; hidden_by: string | null; ciudad: string; body: string; staff: boolean }>(
      `select t.author_user_id::text as autor, t.business_id as negocio, t.status, t.hidden_by, t.city_id as ciudad, t.body, exists (select 1 from staff_members m where m.user_id = t.author_user_id and m.status = 'active') as staff
         from ${tabla} t where t.id = $1::bigint for update`, [q.subject_id])).rows[0];
    if (!x) return E2("Eso ya no existe.", "That no longer exists.");
    // 30 nov (0260 · la DECISIÓN TOMADA «Moderar lo tuyo») · Lo que escribió su persona, o lo que recomienda un negocio suyo, lo decide otra persona del
    // equipo: ni «Ocultar» ni «Se queda» (antes solo no se sancionaba a sí misma). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, x.autor)) return E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.");
    if (await esSuNegocio(c, s.id, x.negocio)) return E2("Recomienda un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "It recommends a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    let sid: string | null = null, restaurada = false;
    if (accion === "ocultar") {
      if (x.status === "deleted") return E2("Su autor ya lo borró.", "Its author already deleted it.");
      // Ocultar con el motivo de una persona (también si ya estaba auto-oculta: ahora lo decidió alguien; la apelación la ve otra persona).
      await c.query(`update ${tabla} set status = 'hidden', hidden_by = 'admin', hidden_staff_id = $2, hidden_reason = $3, hidden_at = now() where id = $1::bigint`, [q.subject_id, s.id, m]);
      if (sk) {
        if (x.staff) return E2("El autor es del equipo de To’Latino: sanciónalo desde Sistema › Equipo.", "The author is on the To’Latino team: sanction them from System › Team.");
        sid = await aplicarSancion(c, { userId: x.autor, ciudad: x.ciudad, kind: sk!.kind, clase: sk!.clase, motivo: m, staffId: s.id, ref: [q.subject_kind, q.subject_id], E2 });
      }
    } else if (x.status === "hidden" && x.hidden_by === "auto" && !(await noVuelve(c, q.subject_kind, q.subject_id, E2))) { // 24 dic · lo que retiene un aviso de derechos de autor sigue oculto
      await c.query(`update ${tabla} set status = 'visible', hidden_by = null, hidden_staff_id = null, hidden_reason = null, hidden_at = null where id = $1::bigint`, [q.subject_id]);
      restaurada = true;
      // 23 dic (ADM-4) · Si su autor la había apelado, la apelación se cierra a su favor aquí mismo (el aviso es el de abajo, com_restore).
      await cerrarApelacionesDe(c, q.subject_kind, [q.subject_id], s.id, MOTIVO_VOLVIO.es);
    }
    const rep = (await c.query<{ quien: string }>(`update content_reports set status = $3, decided_by = $4, decided_at = now() where target_kind = $1 and target_id = $2 and status = 'open' returning reporter_user_id::text as quien`,
      [q.subject_kind, q.subject_id, accion === "ocultar" ? "actioned" : "dismissed", s.id])).rows.map((y) => y.quien);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: `com.${q.subject_kind === "com_post" ? "publicacion" : "comentario"}.${accion === "ocultar" ? "ocultar" : "mantener"}`, targetKind: q.subject_kind, targetId: q.subject_id, city: x.ciudad,
      before: { texto: x.body.slice(0, 80), estado: x.status === "hidden" ? (x.hidden_by === "auto" ? "oculta por reportes" : "oculta") : "visible" },
      after: { estado: accion === "ocultar" ? "oculta" : "visible", ...(sk ? { sancion: SANCIONES[sk.kind].es } : {}) }, reason: m });
    return { autor: x.autor, sid, restaurada, rep, kind: q.subject_kind as "com_post" | "com_comment", tid: q.subject_id };
  }).catch(textoSiNoAplica); // 29 nov · La sanción a una cuenta fusionada: el texto claro y la transacción entera se deshace (nada a medias).
  if (typeof r === "string") return no(r);
  if (accion === "ocultar") {
    await avisarOculto(r.autor, r.kind, r.tid, m);
    if (r.sid) await avisarSancion(r.autor, r.sid, sk!.kind, m);
  } else if (r.restaurada) await avisar(r.autor, r.kind === "com_post" ? "com_restore" : "com_cm_restore", { motivo: m }, { href: r.kind === "com_post" ? `/comunidad/p/${r.tid}` : undefined, ref: [r.kind, r.tid], sinSms: true }).catch(() => undefined);
  // Quienes reportaron: el resultado (sin decir quién más reportó ni a quién se sancionó).
  await avisarMuchos(r.rep, accion === "ocultar" ? "com_rep_ok" : "com_rep_no", { es: {}, en: {} }, { ref: [r.kind, r.tid] }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: accion === "ocultar" ? (r.sid ? E2("Oculto y sanción aplicada. El autor ve el motivo y puede apelar.", "Hidden and penalty applied. The author sees the reason and can appeal.") : E2("Oculto. El autor ve el motivo y puede apelar.", "Hidden. The author sees the reason and can appeal.")) : r.restaurada ? E2("Se ve otra vez. El autor recibe el aviso.", "It shows again. The author gets the notice.") : E2("Se queda. Quedó en la auditoría.", "It stays. It's in the audit log.") };
}

/* ── Una persona (cola repUsr): sin acción o sancionar (el efecto en la Comunidad lo aplica efectoSancion) ── */
export async function decidirRepUsr(id: string, accion: "sin_accion" | "sancionar", motivo: string, sancion?: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const sk = accion === "sancionar" ? sancionValida(sancion, s, E2) : null;
  if (typeof sk === "string") return no(sk);
  if (accion === "sancionar" && !sk) return no(E2("Elige la sanción.", "Pick the sanction."));
  // 30 nov (0258) · los mensajes de su propia persona, en su idioma
  let rep: { quien: string; medida: boolean }[] = [];
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id, "repUsr");
    if (typeof q === "string") return q;
    // 30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Un reporte sobre su propia persona (su cuenta, sus fusionadas en cadena o la cuenta en
    // que terminó) lo decide otra persona del equipo: ni «Sin acción» ni «Sancionar» (antes solo sancionar, y solo la misma cuenta). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, q.subject_id)) return E2("Es un reporte sobre ti (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s a report about you (your account or one merged with yours): another team member decides it.");
    const u = (await c.query<{ ciudad: string | null; staff: boolean; estado: string }>(
      `select u.home_city_id as ciudad, exists (select 1 from staff_members m where m.user_id = u.id and m.status = 'active') as staff, cuenta_estado(u.status, u.status_until) as estado from users u where u.id = $1::uuid for update`, [uuidONulo(q.subject_id)])).rows[0];
    if (!u) return E2("Esa persona ya no existe.", "That person no longer exists.");
    let sid: string | null = null;
    if (accion === "sancionar") {
      if (u.staff) return E2("Es del equipo de To’Latino: quítale el rol en Sistema › Equipo antes.", "It belongs to the To’Latino team: remove the role in System › Team first.");
      if (u.estado === "banned") return E2("La cuenta ya está baneada.", "The account is already banned.");
      sid = await aplicarSancion(c, { userId: q.subject_id, ciudad: u.ciudad, kind: sk!.kind, clase: sk!.clase, motivo: m, staffId: s.id, ref: ["user", q.subject_id], E2 });
    }
    // 23 dic (COM-10) · Quienes reportaron, para avisarles el resultado: una vez por cuenta que queda, sin los reportes del sistema ni la propia persona.
    rep = (await c.query<{ quien: string; medida: boolean }>(
      `with y as (update content_reports set status = $2, decided_by = $3, decided_at = now() where target_kind = 'user' and target_id = $1 and status = 'open' returning reporter_user_id, by_system, created_at)
       select cuenta_que_queda(y.reporter_user_id)::text as quien, exists (select 1 from sanctions z where z.target_kind = 'user' and z.target_id = $1 and z.lifted_at is null and z.starts_at >= min(y.created_at)) as medida
         from y where not y.by_system and cuenta_que_queda(y.reporter_user_id) is distinct from cuenta_que_queda(uuid_o_nulo($1)) group by 1`,
      [q.subject_id, accion === "sancionar" ? "actioned" : "dismissed", s.id])).rows.map((y) => ({ quien: y.quien, medida: y.medida || u.estado === "banned" }));
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "sancionar" ? "usuario.sancionar" : "usuario.reporte.sin_accion", targetKind: "user", targetId: q.subject_id, city: u.ciudad,
      before: { reportes: "abiertos" }, after: accion === "sancionar" ? { sancion: SANCIONES[sk!.kind].es, por: "reportes de la Comunidad" } : { decision: "sin acción" }, reason: m });
    return { sid, uid: q.subject_id };
  }).catch(textoSiNoAplica); // 29 nov · La sanción a una cuenta fusionada: el texto claro y la transacción entera se deshace (nada a medias).
  if (typeof r === "string") return no(r);
  if (r.sid) await avisarSancion(r.uid, r.sid, sk!.kind, m);
  // Solo que lo revisamos y si hubo medidas: nunca a quién, qué sanción ni el motivo del equipo. Guardián reporteConResultado.
  // «Sin acción» porque ya la sancionaron por otro lado: ni «tomamos medidas» ni «no hay una falta»; solo que se cerró.
  await avisarMuchos(rep.filter((y) => accion === "sancionar" || !y.medida).map((y) => y.quien), accion === "sancionar" ? "rep_rev_ok" : "rep_rev_no", { es: {}, en: {} }).catch(() => undefined);
  await avisarMuchos(rep.filter((y) => accion !== "sancionar" && y.medida).map((y) => y.quien), "rep_rev_fin", { es: {}, en: {} }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: accion === "sancionar" ? E2("Sanción aplicada. La persona ve el motivo y puede apelar.", "Penalty applied. The person sees the reason and can appeal.") : E2("Sin acción. Quedó en la auditoría.", "No action. It's in the audit log.") };
}

/* ── Foto de la Comunidad (cola medios, sin negocio): está bien (se ve) o quitar con motivo (aviso y apelación) ──
   9t · También la foto de un mensaje (owner_kind 'chat'): está bien → la otra parte la ve (la base avisa en vivo: media_chat_vivo); quitar → en la
   conversación sale «Foto quitada por To’Latino» y quien la mandó recibe el motivo (mod_hide, como un mensaje oculto).
   9t (19 nov) · Y la de un mensaje entre vecinos (owner_kind 'dm'): lo mismo (media_dm_vivo avisa en vivo a las dos pantallas).
   9t · Aprobada: además, la otra parte recibe el aviso de la foto (avisarFotoAprobada / avisarFotoDmAprobada), una vez. */
export async function decidirFotoCom(id: string, accion: "mantener" | "quitar", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = accion === "mantener" ? "La foto está bien" : motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  // 30 nov (0260) · los mensajes de lo suyo, en su idioma
  let foto: string | null = null;
  const r = await tx(async (c) => {
    const q = await abrir(c, s, id, "medios");
    if (typeof q === "string") return q;
    foto = uuidONulo(q.subject_id);
    const f = (await c.query<{ autor: string | null; status: string; owner: string }>(`select uploaded_by::text as autor, status, owner_kind as owner from media where id = $1::uuid for update`, [uuidONulo(q.subject_id)])).rows[0];
    if (!f || (f.owner !== "com_post" && f.owner !== "chat" && f.owner !== "dm")) return E2("Esa foto no es de la Comunidad ni de Mensajes.", "That photo is not from Community or Messages.");
    // 30 nov (0260 · la DECISIÓN TOMADA «Moderar lo tuyo») · Una foto que subió su persona la decide otra persona del equipo; y la de una conversación suya
    // o de su negocio (caso_partes: la del mensaje con su cliente y su negocio, la de vecinos con las dos personas; revisión de Fable, M5). Guardián
    // equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, f.autor)) return E2("Es tuyo (lo subió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, uploaded it): another team member decides it.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuPersona(c, s.id, ...k.cuentas)) return E2("Es una conversación tuya (de tu cuenta o de una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s your conversation (your account or one merged with yours): another team member decides it.");
    if (await esSuNegocio(c, s.id, ...k.negocios)) return E2("Es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "It’s about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    const chat = f.owner === "chat" || f.owner === "dm";
    if (accion === "quitar") await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = $2, removed_by = $3, removed_at = now() where id = $1::uuid and (status in ('visible', 'review') or (status = 'removed' and derechos_retenido('media', id::text) is not null))`, [uuidONulo(q.subject_id), m, s.id]);
    // 30 nov (revisión de Fable de 377d59e, 3) · Solo la que espera esta moderación (review SIN rev_llave): una oculta por la revisión automática (rev_llave)
    // no tiene su archivo público y se decide en Medios marcados (guardián copiaRevisionBajoCandado).
    else if (!(await noVuelve(c, "media", q.subject_id, E2))) await c.query(`update media set status = 'visible' where id = $1::uuid and status = 'review' and rev_llave is null`, [uuidONulo(q.subject_id)]);
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: chat ? (accion === "quitar" ? "mensajes.foto.quitar" : "mensajes.foto.aprobar") : accion === "quitar" ? "com.foto.quitar" : "com.foto.aprobar", targetKind: "media", targetId: q.subject_id, city: q.city_id, before: { foto: f.status === "review" ? "en revisión" : "visible" }, after: { foto: accion === "quitar" ? "quitada" : "visible" }, reason: m });
    // 9t · De Mensajes: el aviso con el motivo (mod_hide, como un mensaje oculto) a quien la mandó; la apelación es de la Comunidad (autor).
    return { autor: chat ? null : f.autor, deChat: chat ? f.autor : null, tid: q.subject_id, chat, owner: f.owner, aprobada: accion === "mantener" && f.status === "review" };
  }).catch(async (e) => {
    if (await (await import("@/lib/retencion-subida")).quedoRetenida(e, foto)) return E2("Esa foto no se puede publicar: quedó rechazada.", "That photo can’t be published: it was rejected.");
    throw e;
  });
  if (typeof r === "string") return no(r);
  // 9t · Aprobada (estaba en revisión): la otra parte recibe el aviso de la foto, como si acabara de llegar (antes solo la veía al abrir la conversación).
  if (r.aprobada && r.owner === "chat") await (await import("@/lib/mensajes")).avisarFotoAprobada(r.tid, s.id).catch(() => undefined);
  if (r.aprobada && r.owner === "dm") await (await import("@/lib/mensajes-vecinos")).avisarFotoDmAprobada(r.tid).catch(() => undefined);
  if (accion === "quitar" && r.deChat) await (await import("@/lib/avisos")).avisar(r.deChat, "mod_hide", { tipo: { es: "foto", en: "photo" }, motivo: motivoOk(motivo) }).catch(() => undefined);
  if (accion === "quitar" && r.autor) await avisarOculto(r.autor, "media", r.tid, m);
  listo();
  return { ok: true, mensaje: r.chat ? (accion === "quitar" ? E2("Foto quitada. Quien la mandó ve el motivo.", "Photo removed. Whoever sent it sees the reason.") : E2("Aprobada: ya se ve en la conversación.", "Approved: it now shows in the conversation.")) : accion === "quitar" ? E2("Foto quitada. Su autor ve el motivo y puede apelar.", "Photo removed. Its author sees the reason and can appeal.") : E2("Aprobada: ya se ve en la publicación.", "Approved: it now shows in the post.") };
}

/* ── Apelación (cola apel): segunda revisión. Nunca quien ocultó o sancionó (la base también lo impide). ── */
export async function decidirApel(id: string, accion: "lifted" | "upheld", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo: la persona lo recibe.", "Write the reason: the person receives it."));
  // 30 nov (0258) · los mensajes de su propia persona, en su idioma
  let foto: string | null = null;
  const r = await tx(async (c) => {
    // 23 dic (ADM-4) · Primero lo apelado (la cuenta, la publicación, el evento…), en el mismo orden que quien lo devuelve por otro camino: el que llega segundo espera y ve cómo quedó.
    await tomarLoApelado(c, id);
    const q = await abrir(c, s, id, "apel");
    if (typeof q === "string") return q;
    if (q.subject_kind !== "appeal") return E2("Ese caso no es una apelación.", "That case is not an appeal.");
    foto = (await c.query<{ m: string | null }>(`select uuid_o_nulo(target_id)::text as m from appeals where id = $1::bigint and target_kind = 'media'`, [q.subject_id])).rows[0]?.m ?? null;
    // 30 nov (0260 · revisión de Fable, M2) · La apelación de algo de su negocio (el organizador bloqueado, su evento, su foto, la sanción a su negocio, lo
    // que recomienda) la decide otra persona del equipo (caso_partes). Lo de su persona lo exige decidirApelacion (0258). Guardián equipoNoActuaSobreSuNegocio.
    const k = await partesDelCaso(c, s.id, q.id);
    if (await esSuNegocio(c, s.id, ...k.negocios)) return E2("Esta apelación es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la decide otra persona del equipo.", "This appeal is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    const d = await decidirApelacion(c, s.id, q.subject_id, accion, m, E2);
    if (d.err || !d.a) return d.err ?? E2("Esa apelación no existe.", "That appeal does not exist.");
    await cerrar(c, q, s, accion, m);
    await auditar(c, { actor: s.id, action: accion === "lifted" ? "apelacion.levantar" : "apelacion.mantener", targetKind: "appeal", targetId: d.a.numero, city: d.a.ciudad,
      before: { apelacion: "abierta", que: d.a.k }, after: { apelacion: accion === "lifted" ? "levantada" : "se mantiene", ref: { [d.a.k]: d.a.tid } }, reason: m });
    return d.a;
  }).catch(async (e) => {
    if (await (await import("@/lib/retencion-subida")).quedoRetenida(e, foto)) return E2("Esa foto no se puede publicar: quedó rechazada.", "That photo can’t be published: it was rejected.");
    // 30 nov (0258) · La base (appeals_antes) con toda la persona: cada regla con su mensaje (antes, «su propia apelación» salía como «Tú ocultaste…»).
    if (/propia apelación/.test(String(e?.message))) return E2("Es tu apelación (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.", "It’s your appeal (from your account or one merged with yours): another team member decides it.");
    if (/lo apelado ya volvió/.test(String(e?.message))) return textoYaVolvio(E2);
    if (/otra persona/.test(String(e?.message))) return E2("Tú ocultaste o sancionaste esto: la apelación la decide otra persona del equipo.", "You hid or sanctioned this: another team member decides the appeal.");
    if (/almacenamiento|revisión:|ECONN|timeout/i.test(String(e?.message))) return E2("No se pudo mover la foto en el almacén de fotos. No cambió nada: prueba otra vez en un momento.", "The photo could not be moved in the photo store. Nothing changed: try again in a moment.");
    throw e;
  });
  if (typeof r === "string") return no(r);
  await avisarDecision(r, accion, m);
  listo();
  return { ok: true, mensaje: accion === "lifted" ? E2("Levantada: el contenido volvió (o la sanción terminó). La persona recibe el aviso.", "Lifted: the content is back (or the penalty ended). The person gets the notice.") : E2("Se mantiene. La persona recibe el motivo; es final.", "It stands. The person gets the reason; it is final.") };
}

/* 24 dic (KR) · La petición de revisión de un número con huella: un Admin que no puso el baneo, con motivo y auditoría (el motivo no se le manda a nadie: no hay número guardado). */
export async function decidirNumero(id: string, dejar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien();
  if (!s || s.role !== "admin") return no(E2("Lo decide un Admin.", "An Admin decides this."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo: queda en la auditoría.", "Write the reason: it stays in the audit log."));
  const OTRA = () => E2("Tú pusiste el baneo, o la cuenta era tuya: lo decide otro Admin.", "You issued the ban, or the account was yours: another Admin decides.");
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const q = await abrir(c, s, id, "apel");
    if (typeof q === "string") return q;
    if (q.subject_kind !== "baneo_revision") return E2("Ese caso no es una revisión de número.", "That case is not a number review.");
    if (!(await c.query<{ ok: boolean }>(`select baneo_revision_decidir($1::bigint, $2::uuid, $3::boolean, $4) as ok`, [q.subject_id, s.id, dejar === true, m])).rows[0]?.ok) return E2("Este caso ya se decidió.", "This case has already been decided.");
    await cerrar(c, q, s, dejar ? "dejar_entrar" : "mantener", m);
    await auditar(c, { actor: s.id, action: dejar ? "numero.dejar" : "numero.mantener", targetKind: "baneo_revision", targetId: `RN-${q.subject_id}`, city: q.city_id, before: { numero: "bloqueado" }, after: { numero: dejar ? "puede entrar" : "sigue bloqueado" }, reason: m });
    return null;
  }).catch((e) => { if (/otra persona/.test(String(e?.message))) return OTRA(); throw e; });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: dejar ? E2("Listo: ese número ya puede abrir una cuenta. Lo verá al volver a entrar.", "Done: that number can open an account now. They will see it next time they sign in.") : E2("Sigue bloqueado. Puede volver a pedirlo en 30 días.", "It stays blocked. They can ask again in 30 days.") };
}

/* ── Contenido › Auto-moderación (cont:editar): reglas, parámetros, términos y límites; cada cambio con motivo y auditoría ── */
/* Contenido › Auto-moderación: cont:editar (como el prototipo, can('cont','E')). */
const edita = (s: Staff | null): s is Staff => !!s && s.puede("cont", "editar");
export async function reglaCambiar(k: string, on: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita reglas.", "Your role can’t edit rules."));
  if (!(k in REGLAS)) return no(E2("Esa regla no existe.", "That rule does not exist."));
  if (REGLAS[k as ReglaKey].fija && !on) return no(E2("Esta regla no se apaga: la base la impone siempre.", "This rule is not turned off: the database always enforces it."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = (await c.query<{ enabled: boolean }>(`select enabled from mod_rules where key = $1 for update`, [k])).rows[0];
    if (!x) return E2("Esa regla no existe.", "That rule does not exist.");
    if (x.enabled === on) return on ? E2("Ya está encendida.", "It is already on.") : E2("Ya está apagada.", "It is already off.");
    await c.query(`update mod_rules set enabled = $2, updated_by = $3, updated_at = now() where key = $1`, [k, on, s.id]);
    await auditar(c, { actor: s.id, action: "moderacion.regla", targetKind: "mod_rule", targetId: k, before: { regla: REGLAS[k as ReglaKey].t, estado: x.enabled ? "encendida" : "apagada" }, after: { estado: on ? "encendida" : "apagada" }, reason: m });
    return null;
  });
  if (r) return no(r);
  olvidarReglas(); listo();
  return { ok: true, mensaje: on ? E2("Regla encendida.", "Rule turned on.") : E2("Regla apagada. Quedó en la auditoría.", "Rule turned off. It's in the audit log.") };
}
export async function reglaParams(k: string, p: Record<string, string>, motivo: string, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita reglas.", "Your role can’t edit rules."));
  const def = PARAMS[k as ReglaKey];
  if (!def) return no(E2("Esta regla no tiene valores que cambiar.", "This rule has no values to change."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const nuevo: Record<string, number> = {};
  for (const [key, label, min, max] of def) {
    const n = leerParam(key, min, max)(p?.[key]);
    if (!n.ok) return no(`${label}: ${E2(n.msg.es, n.msg.en)}`);
    nuevo[key] = n.v;
  }
  const r = await tx(async (c) => {
    const x = (await c.query<{ params: Record<string, number> }>(`select params from mod_rules where key = $1 for update`, [k])).rows[0];
    if (!x) return E2("Esa regla no existe.", "That rule does not exist.");
    // Un monto ya guardado que cambia diez veces o más se confirma siempre. También caza a la pantalla abierta antes del cambio, que lo escribía en centavos.
    const pide = pideConfirmar(def.filter(([key]) => key.endsWith("_cents")).map(([key, label]) => ({ campo: key, nombre: { es: label, en: label }, antes: x.params[key], ahora: nuevo[key]! })), confirmado ?? null);
    if (pide) return { pide };
    const despues = { ...x.params, ...nuevo };
    await c.query(`update mod_rules set params = $2, updated_by = $3, updated_at = now() where key = $1`, [k, despues, s.id]);
    await auditar(c, { actor: s.id, action: "moderacion.regla.valores", targetKind: "mod_rule", targetId: k, before: x.params, after: despues, reason: m });
    return null;
  });
  if (r && typeof r === "object") return { ok: false, mensaje: E2(r.pide.mensaje.es, r.pide.mensaje.en), confirma: r.pide.confirma };
  if (r) return no(r);
  olvidarReglas(); listo();
  return { ok: true, mensaje: E2("Valores guardados. Quedó en la auditoría.", "Values saved. It's in the audit log.") };
}
export async function terminoAgregar(lang: string, kind: string, term: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita las listas.", "Your role does not edit the lists."));
  if (lang !== "es" && lang !== "en") return no(E2("Elige el idioma.", "Pick the language."));
  if (!TIPOS_TERMINO.some(([k]) => k === kind)) return no(E2("Elige la lista.", "Pick the list."));
  const t = String(term ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
  if (t.length < 2 || t.length > 60) return no(E2("El término va de 2 a 60 letras.", "The term has 2 to 60 letters."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = (await c.query<{ id: string; enabled: boolean }>(`select id::text, enabled from mod_terms where lang = $1 and kind = $2 and term = $3 for update`, [lang, kind, t])).rows[0];
    if (x?.enabled) return E2("Ese término ya está en la lista.", "That term is already in the list.");
    if (x) await c.query(`update mod_terms set enabled = true, updated_at = now() where id = $1::bigint`, [x.id]);
    else await c.query(`insert into mod_terms (lang, kind, term, created_by) values ($1, $2, $3, $4)`, [lang, kind, t, s.id]);
    await auditar(c, { actor: s.id, action: "moderacion.termino.agregar", targetKind: "mod_term", targetId: `${kind}:${lang}:${t}`, before: null, after: { lista: kind, idioma: lang, termino: t }, reason: m });
    return null;
  });
  if (r) return no(r);
  olvidarReglas(); listo();
  return { ok: true, mensaje: E2("Término agregado. Quedó en la auditoría.", "Term added. It's in the audit log.") };
}
export async function terminoApagar(id: string, on: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita las listas.", "Your role does not edit the lists."));
  if (!/^\d{1,18}$/.test(String(id))) return no(E2("Ese término no existe.", "That term does not exist."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const r = await tx(async (c) => {
    const x = (await c.query<{ term: string; kind: string; lang: string; enabled: boolean }>(`select term, kind, lang, enabled from mod_terms where id = $1::bigint for update`, [id])).rows[0];
    if (!x) return E2("Ese término no existe.", "That term does not exist.");
    if (x.enabled === on) return on ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    await c.query(`update mod_terms set enabled = $2, updated_at = now() where id = $1::bigint`, [id, on]);
    await auditar(c, { actor: s.id, action: on ? "moderacion.termino.encender" : "moderacion.termino.apagar", targetKind: "mod_term", targetId: `${x.kind}:${x.lang}:${x.term}`, before: { estado: x.enabled ? "encendido" : "apagado" }, after: { estado: on ? "encendido" : "apagado" }, reason: m });
    return null;
  });
  if (r) return no(r);
  olvidarReglas(); listo();
  return { ok: true, mensaje: on ? E2("Término encendido.", "Term turned on.") : E2("Término apagado (no se borra).", "Term turned off (it is not deleted).") };
}
export async function limiteCambiar(k: string, valor: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita los límites.", "Your role does not edit the limits."));
  if (!(k in LIMITES)) return no(E2("Ese límite no existe.", "That limit does not exist."));
  // 5i · Un solo camino para escribir un valor de Configuración: límites, auditoría antes → después y caché (lib/config.ts).
  const r = await cambiarConfig(s.id, LIMITES[k as Limite].key, valor, motivoOk(motivo));
  if (!r.ok) return no(r.en ? E2(r.msg, r.en) : r.msg);
  listo();
  return { ok: true, mensaje: E2("Límite guardado. Quedó en la auditoría.", "Limit saved. It's in the audit log.") };
}

/* 5h · «Ver traducción»: cuántas por persona en una hora. El traductor es propio; el tope lo protege. Valor de Configuración. */
export async function traduccionTope(valor: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!edita(s)) return no(E2("Tu rol no edita los límites.", "Your role does not edit the limits."));
  const r = await cambiarConfig(s.id, "com_traduccion_hora", valor, motivoOk(motivo));
  if (!r.ok) return no(r.en ? E2(r.msg, r.en) : r.msg);
  listo();
  return { ok: true, mensaje: E2("Límite guardado. Quedó en la auditoría.", "Limit saved. It's in the audit log.") };
}
