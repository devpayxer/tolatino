"use server";
/* Super Admin › Contenido › Publicaciones (Comunidad, 5a): ocultar o restaurar con motivo (cont:retirar; el autor recibe el aviso con
   el motivo, sin SMS), fijar arriba de su ciudad hasta 7 días y bloquear o abrir los comentarios (cont:editar). Comentarios de vecinos
   (5b): ocultar o restaurar con motivo (cont:retirar), igual. Cada una: permiso y ciudad de quien actúa → cambio → auditoría con motivo
   y antes → después, en una transacción. Nada se borra. */
import { noVuelve, soloPorAviso } from "@/lib/derechos-retencion";
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { avisar } from "@/lib/avisos";
import { avisarOculto } from "@/lib/apelaciones";
import { tx } from "@/lib/db";
import type { ResAdm } from "./acciones-colas";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const TIPO: Record<string, string> = { pregunta: "pregunta", recomendacion: "recomendación", encuesta: "encuesta", publicacion: "publicación" };
type P = { city_id: string; status: string; kind: string; autor: string | null; negocio: string | null; body: string; fijada: boolean; cerrados: boolean };

async function hacer(id: unknown, accion: "retirar" | "editar", motivo: unknown, fn: (c: import("pg").PoolClient, s: NonNullable<Awaited<ReturnType<typeof staff>>>, p: P, m: string) => Promise<string | null>, ok: string) {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cont", accion)) return { r: no(E2("Tu rol no puede hacer esto.", "Your role can't do this.")) };
  if (typeof id !== "string" || !/^\d{1,18}$/.test(id)) return { r: no(E2("Esa publicación no existe.", "That post does not exist.")) };
  const m = motivoOk(motivo);
  if (!m) return { r: no(E2("Escribe el motivo.", "Write the reason.")) };
  const e = await tx(async (c) => {
    const p = (await c.query<P>(
      `select city_id, status, kind, author_user_id::text as autor, business_id as negocio, body, coalesce(pinned_until > now(), false) as fijada, comments_locked_at is not null as cerrados
         from com_posts where id = $1::bigint and status <> 'deleted' and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [id, s.cities])).rows[0];
    if (!p) return { err: E2("Esa publicación ya no está.", "That post is no longer there."), p: null };
    // 30 nov (0260 · la DECISIÓN TOMADA «Moderar lo tuyo») · Lo que publicó su persona, o lo que recomienda un negocio suyo, lo modera otra persona del
    // equipo: ni ocultarlo o restaurarlo, ni fijarlo, ni cerrar sus comentarios. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, p.autor)) return { err: E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it."), p: null };
    if (await esSuNegocio(c, s.id, p.negocio)) return { err: E2("Recomienda un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "It recommends a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it."), p: null };
    return { err: await fn(c, s, p, m), p };
  });
  if (e.err) return { r: no(e.err) };
  revalidatePath("/admin/contenido");
  return { r: { ok: true, mensaje: ok } as ResAdm, p: e.p, m };
}

/* Ocultar (sale del muro y de la publicación para todos menos su autor, que ve el motivo) o restaurar. */
export async function pubOcultar(id: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const h = await hacer(id, "retirar", motivo, async (c, s, p, m) => {
    if ((p.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "com_post", id)))) return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "com_post", id, E2); // 24 dic · lo retiene un aviso de derechos de autor
    if (dr) return dr;
    await c.query(
      `update com_posts set status = $2, hidden_by = $3, hidden_staff_id = $4, hidden_reason = $5, hidden_at = $6,
              pinned_until = case when $2 = 'hidden' then null else pinned_until end where id = $1::bigint`,
      [id, ocultar ? "hidden" : "visible", ocultar ? "admin" : null, ocultar ? s.id : null, ocultar ? m : null, ocultar ? new Date() : null]);
    await auditar(c, { actor: s.id, action: ocultar ? "com.publicacion.ocultar" : "com.publicacion.restaurar", targetKind: "com_post", targetId: id, city: p.city_id,
      before: { publicacion: `${TIPO[p.kind] ?? "publicación"}: ${p.body.slice(0, 80)}`, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible" }, reason: m });
    return null;
  }, ocultar ? E2("Publicación oculta. El autor ve el motivo.", "Post hidden. The author sees the reason.") : E2("La publicación se ve otra vez.", "The post shows again."));
  // 5d · Ocultar avisa con el motivo y lleva a «Apelar» (guardián ocultarAvisaYApela); restaurar avisa que se ve otra vez.
  if (h.r.ok && h.p?.autor) {
    if (ocultar) await avisarOculto(h.p.autor, "com_post", id, String(h.m));
    else await avisar(h.p.autor, "com_restore", { motivo: String(h.m).slice(0, 140) }, { href: `/comunidad/p/${id}`, ref: ["com_post", id], sinSms: true }).catch(() => undefined);
  }
  return h.r;
}

/* Fijar arriba de su ciudad (7 días; una a la vez: la anterior se desfija) o desfijar. No cambia votos ni orden de las demás. */
export async function pubFijar(id: string, fijar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (await hacer(id, "editar", motivo, async (c, s, p, m) => {
    if (p.status !== "visible") return E2("Solo se fija una publicación que se ve.", "Only a visible post can be pinned.");
    if (p.fijada === fijar) return fijar ? E2("Ya está fijada.", "It is already pinned.") : E2("No está fijada.", "It is not pinned.");
    if (fijar) await c.query(`update com_posts set pinned_until = null where city_id = $1 and pinned_until > now() and id <> $2::bigint`, [p.city_id, id]);
    await c.query(`update com_posts set pinned_until = $2 where id = $1::bigint`, [id, fijar ? new Date(Date.now() + 7 * 86_400_000) : null]);
    await auditar(c, { actor: s.id, action: fijar ? "com.publicacion.fijar" : "com.publicacion.desfijar", targetKind: "com_post", targetId: id, city: p.city_id,
      before: { publicacion: p.body.slice(0, 80), fijada: fijar ? "no" : "sí" }, after: { fijada: fijar ? "sí, 7 días" : "no" }, reason: m });
    return null;
  }, fijar ? E2("Fijada arriba de su ciudad por 7 días.", "Pinned at the top of its city for 7 days.") : E2("Ya no está fijada.", "Unpinned."))).r;
}

/* Bloquear o abrir los comentarios (el hilo lo respeta desde 5b). */
export async function pubComentarios(id: string, bloquear: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (await hacer(id, "editar", motivo, async (c, s, p, m) => {
    if (p.cerrados === bloquear) return bloquear ? E2("Los comentarios ya están bloqueados.", "Comments are already locked.") : E2("Los comentarios ya están abiertos.", "Comments are already open.");
    await c.query(`update com_posts set comments_locked_at = $2 where id = $1::bigint`, [id, bloquear ? new Date() : null]);
    await auditar(c, { actor: s.id, action: bloquear ? "com.publicacion.comentarios_bloquear" : "com.publicacion.comentarios_abrir", targetKind: "com_post", targetId: id, city: p.city_id,
      before: { publicacion: p.body.slice(0, 80), comentarios: bloquear ? "abiertos" : "bloqueados" }, after: { comentarios: bloquear ? "bloqueados" : "abiertos" }, reason: m });
    return null;
  }, bloquear ? E2("Comentarios bloqueados.", "Comments locked.") : E2("Comentarios abiertos otra vez.", "Comments open again."))).r;
}

/* Comentarios de vecinos (5b): ocultar (sale del hilo para todos; si tiene respuestas queda «Comentario oculto por las reglas») o restaurar. */
export async function cmComOcultar(id: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cont", "retirar")) return no(E2("Tu rol no puede hacer esto.", "Your role can't do this."));
  if (typeof id !== "string" || !/^\d{1,18}$/.test(id)) return no(E2("Ese comentario no existe.", "That comment does not exist."));
  const m = motivoOk(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const e = await tx(async (c) => {
    const x = (await c.query<{ city_id: string; status: string; autor: string; negocio: string | null; body: string; post: string }>(
      `select city_id, status, author_user_id::text as autor, business_id as negocio, body, post_id::text as post from com_comments
        where id = $1::bigint and status <> 'deleted' and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [id, s.cities])).rows[0];
    if (!x) return { err: E2("Ese comentario ya no está.", "That comment is no longer there.") };
    // 30 nov (0260 · la DECISIÓN TOMADA «Moderar lo tuyo») · Ni su comentario ni el que recomienda un negocio suyo. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, x.autor)) return { err: E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.") };
    if (await esSuNegocio(c, s.id, x.negocio)) return { err: E2("Recomienda un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "It recommends a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
    if ((x.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "com_comment", id)))) return { err: ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.") };
    const dr = ocultar ? null : await noVuelve(c, "com_comment", id, E2);
    if (dr) return { err: dr };
    await c.query(`update com_comments set status = $2, hidden_by = $3, hidden_staff_id = $4, hidden_reason = $5, hidden_at = $6 where id = $1::bigint`,
      [id, ocultar ? "hidden" : "visible", ocultar ? "admin" : null, ocultar ? s.id : null, ocultar ? m : null, ocultar ? new Date() : null]);
    await auditar(c, { actor: s.id, action: ocultar ? "com.comentario.ocultar" : "com.comentario.restaurar", targetKind: "com_comment", targetId: id, city: x.city_id,
      before: { comentario: x.body.slice(0, 80), estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    return { err: null, x };
  });
  if (e.err || !e.x) return no(e.err ?? E2("Ese comentario ya no está.", "That comment is no longer there."));
  revalidatePath("/admin/contenido");
  if (ocultar) await avisarOculto(e.x.autor, "com_comment", id, m);
  else await avisar(e.x.autor, "com_cm_restore", { motivo: m.slice(0, 140) }, { href: `/comunidad/p/${e.x.post}`, ref: ["com_comment", id], sinSms: true }).catch(() => undefined);
  return { ok: true, mensaje: ocultar ? E2("Comentario oculto. El autor ve el motivo.", "Comment hidden. The author sees the reason.") : E2("El comentario se ve otra vez.", "The comment shows again.") };
}
