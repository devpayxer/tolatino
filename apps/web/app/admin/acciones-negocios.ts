"use server";
/* Acciones del 360° de un negocio (ADM-NEG). Cada una: permiso de la matriz (neg:editar / neg:retirar; cerrar = rol
   Admin) y ciudad de la persona → cambio → auditoría con motivo (y antes → después), en una transacción. El dueño ve
   el resultado y el motivo en su panel; la página, lo que corresponde (triángulo panel ↔ página ↔ admin). */
import { revalidatePath } from "next/cache";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { normalizarTelefono } from "@/lib/cuenta";
import { avisar, avisarTelefono } from "@/lib/avisos";
import { db, tx } from "@/lib/db";
import { devolverQuitada, textoVuelta } from "@/lib/fotos-revision-copia";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { hoyEn } from "@/lib/fecha-local";
import type { ResAdm } from "./acciones-colas";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type B = { id: string; city_id: string; status: string; name: string; temp_closed_until: string | null };

async function entrar(id: unknown, accion: "editar" | "retirar", motivo: unknown, sinMotivo = false) {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("neg", accion)) return { error: E2("Tu rol no puede hacer esto.", "Your role can't do this.") } as const;
  if (typeof id !== "string" || !ID.test(id)) return { error: E2("Ese negocio no existe.", "That business does not exist.") } as const;
  const m = motivoOk(motivo);
  if (!m && !sinMotivo) return { error: E2("Escribe el motivo.", "Write the reason.") } as const;
  return { s, m } as const;
}
async function negocio(c: PoolClient, s: Staff, id: string): Promise<B | null> {
  return (await c.query<B>(
    `select id, city_id, status, name, temp_closed_until from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [id, s.cities])).rows[0] ?? null;
}
const listo = (id: string) => { revalidatePath(`/admin/negocios/${id}`); revalidatePath("/admin/negocios"); };
async function hacer(id: string, accion: "editar" | "retirar", motivo: unknown, fn: (c: PoolClient, s: Staff, b: B, m: string) => Promise<string | null>, ok: string, sinMotivo = false): Promise<ResAdm> {
  const e = await entrar(id, accion, motivo, sinMotivo);
  if ("error" in e) return no(e.error!);
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await tx(async (c) => {
    const b = await negocio(c, e.s, id);
    if (!b) return "Ese negocio no existe.";
    // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Nada del 360° sobre su propio negocio (su persona es la dueña o es de su equipo con
    // algo del panel): ni su estado, ni su ficha, ni lo que vende o publica, ni pedir que se fusione, cambie de categoría o de dueño. Con el negocio
    // bloqueado, antes de la acción. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, e.s.id, b.id)) return E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él. Lo hace otra persona del equipo; lo tuyo, en tu panel.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): you can’t change anything on it from here. Another team member does it; your own, in your dashboard.");
    return fn(c, e.s, b, e.m);
  });
  if (r) return no(r);
  listo(id);
  return { ok: true, mensaje: ok };
}
/* 9n-7 · «Mensaje al dueño» (LAUNCH «Acciones del 360°»): como el mensaje del equipo de Usuarios 360° (9n-3) — por la app (campana y push) o por SMS,
   sin enlaces, con motivo interno, auditoría y la fila de admin_messages (target_kind 'business', solo inserción). Le llega al dueño con el enlace a su
   panel. Topes: 30 por hora por persona del equipo y 3 al día por negocio. neg:editar y la ciudad de quien actúa. */
const MSG_HORA_NEG = 30, MSG_DIA_NEG = 3;
export async function mensajeAlDueno(id: string, canal: string, texto: string, motivo: string): Promise<ResAdm> {
  if (canal !== "sms" && canal !== "push") return no("Elige por dónde se manda.");
  const t = motivoOk(texto).replace(/\s+/g, " ");
  if (t.length < 3) return no("Escribe el mensaje.");
  if (t.length > 280) return no("El mensaje es de hasta 280 letras.");
  if (/https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|co|io|us|app|link)\b/i.test(t)) return no("El mensaje no lleva enlaces: el dueño lo ve en su panel.");
  let dueno: string | null = null;
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const o = (await c.query<{ uid: string | null; ok: boolean }>(`select u.id::text as uid, (u.phone_verified_at is not null) as ok from businesses x left join users u on u.id = x.owner_user_id where x.id = $1`, [b.id])).rows[0];
    if (!o?.uid) return "Este negocio no tiene dueño todavía: invítalo a reclamarlo.";
    // 30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Ni a su propia persona (su cuenta, sus fusionadas en cadena o la cuenta en que terminó;
    // antes, solo la misma cuenta). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, o.uid)) return E2("El dueño eres tú (tu cuenta o una que se juntó con la tuya): este mensaje no se manda a uno mismo.", "You’re the owner (your account or one merged with yours): this message isn’t sent to yourself.");
    if (canal === "sms" && !o.ok) return "El teléfono del dueño no está verificado: manda el mensaje por la app.";
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`msg-equipo:${s.id}`]);
    const h = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where by_staff = $1 and at > now() - interval '1 hour'`, [s.id])).rows[0]!.n;
    if (h >= MSG_HORA_NEG) return `Ya mandaste ${MSG_HORA_NEG} mensajes en la última hora. Espera un rato.`;
    const d = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where target_kind = 'business' and target_id = $1 and at > now() - interval '1 day'`, [b.id])).rows[0]!.n;
    if (d >= MSG_DIA_NEG) return `A este negocio ya le llegaron ${MSG_DIA_NEG} mensajes del equipo hoy. Espera a mañana.`;
    await c.query(`insert into admin_messages (target_kind, target_id, user_id, city_id, channel, body, reason, by_staff) values ('business', $1, null, $2, $3, $4, $5, $6)`, [b.id, b.city_id, canal, t, m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.mensaje", targetKind: "business", targetId: b.id, city: b.city_id, after: { canal: canal === "sms" ? "SMS" : "App", mensaje: t.slice(0, 120) }, reason: m });
    dueno = o.uid;
    return null;
  }, canal === "sms" ? "Mensaje enviado al dueño por SMS (y en su campana). Quedó en la auditoría." : "Mensaje enviado al dueño en su app. Quedó en la auditoría.");
  if (r.ok && dueno) await avisar(dueno, canal === "sms" ? "biz_msg_equipo_sms" : "biz_msg_equipo", { texto: t, texto_en: t }, { href: `/panel/${id}`, ref: ["admin_message", id] });
  return r;
}
/* 9n-7 · «Invitar a reclamar»: un SMS (reclamar_invita, 0157) al teléfono de un negocio SIN dueño con el enlace a /recuperar/{id}. neg:editar, con motivo y
   auditoría; una vez cada 30 días por negocio (la auditoría lo cuenta). Sale por avisarTelefono (STOP, horas de silencio, modo pruebas en el sandbox). */
export async function invitarReclamar(id: string, motivo: string): Promise<ResAdm> {
  let envio: { tel: string; nombre: string; ciudad: string } | null = null;
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ owner: string | null; phone: string | null }>(`select owner_user_id::text as owner, phone from businesses where id = $1`, [b.id])).rows[0];
    if (x?.owner) return "Este negocio ya tiene dueño.";
    const tel = normalizarTelefono(x?.phone ?? "");
    if (!tel) return "Este negocio no tiene un teléfono de EE. UU. en su página.";
    if ((await c.query(`select 1 from audit_entries where action = 'negocio.invitar_reclamar' and target_id = $1 and at > now() - interval '30 days'`, [b.id])).rowCount) return "Ya se le invitó en los últimos 30 días.";
    await auditar(c, { actor: s.id, action: "negocio.invitar_reclamar", targetKind: "business", targetId: b.id, city: b.city_id, after: { sms: `…${tel.slice(-4)}` }, reason: m });
    envio = { tel, nombre: b.name, ciudad: b.city_id };
    return null;
  }, "Invitación enviada por SMS al teléfono del negocio. Quedó en la auditoría.");
  const e = envio as { tel: string; nombre: string; ciudad: string } | null;
  if (r.ok && e) {
    const base = (process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "");
    await avisarTelefono(e.tel, "reclamar_invita", { negocio: e.nombre, enlace: `${base}/recuperar/${id}` }, { ref: ["business", id], city: e.ciudad });
  }
  return r;
}
const LIC_EST: Record<string, string> = { review: "en revisión", valid: "verificada", expired: "vencida", not_found: "no se pudo verificar", revoked: "retirada por To'Latino" };
const ESTADO_L: Record<string, string> = { active: "visible", hidden: "oculto", suspended: "suspendido", closed: "cerrado", temp_closed: "cerrado temporal", draft: "borrador" };

/* Ocultar · Suspender · Cerrar (neg:retirar; cerrar solo el rol Admin). Sale de búsquedas y de la categoría. */
export async function cambiarEstado(id: string, estado: "hidden" | "suspended" | "closed", motivo: string): Promise<ResAdm> {
  if (!["hidden", "suspended", "closed"].includes(estado)) return no("Ese estado no existe.");
  if (estado === "closed") { const s = await staff(); if (s?.role !== "admin") return no("Solo un Admin cierra negocios."); }
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    if (b.status !== "active") return "El negocio ya no está activo. Restáuralo primero.";
    await c.query(`update businesses set status = $2, status_reason = $3, status_at = now(), status_by = $4, updated_at = now() where id = $1`, [b.id, estado, m, s.id]);
    await auditar(c, { actor: s.id, action: estado === "hidden" ? "negocio.ocultar" : estado === "suspended" ? "negocio.suspender" : "negocio.cerrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: "visible" }, after: { estado: ESTADO_L[estado] }, reason: m });
    return null;
  }, estado === "hidden" ? "Oculto. El dueño ve el motivo en su panel." : estado === "suspended" ? "Suspendido. El dueño ve el motivo en su panel." : "Cerrado. Se puede reabrir.");
}

export async function restaurar(id: string, motivo: string): Promise<ResAdm> {
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    if (!["hidden", "suspended", "closed"].includes(b.status)) return "El negocio ya está activo.";
    await c.query(`update businesses set status = 'active', status_reason = null, status_at = now(), status_by = $2, updated_at = now() where id = $1`, [b.id, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.restaurar", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: ESTADO_L[b.status] }, after: { estado: "visible" }, reason: m });
    return null;
  }, "Restaurado.");
}

/* Cierre temporal por To'Latino: 1, 3, 7 o 14 días. La ficha dice «Cerrado temporalmente»; vuelve sola. */
export async function cierreTemporal(id: string, dias: number, motivo: string): Promise<ResAdm> {
  if (![1, 3, 7, 14].includes(Number(dias))) return no("Elige por cuántos días.");
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (b.status !== "active") return "Solo se cierra temporalmente un negocio activo.";
    await c.query(`update businesses set temp_closed_until = now() + make_interval(days => $2), temp_closed_reason = $3, temp_closed_by = $4, updated_at = now() where id = $1`, [b.id, Number(dias), m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.cierre_temporal", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: "abierto" }, after: { estado: `cerrado temporal ${dias} d` }, reason: m });
    return null;
  }, "Cerrado temporalmente. El dueño ve el motivo en su panel.");
}
export async function reabrir(id: string, motivo: string): Promise<ResAdm> {
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!b.temp_closed_until || new Date(b.temp_closed_until).getTime() <= Date.now()) return "No está cerrado temporalmente.";
    await c.query(`update businesses set temp_closed_until = null, temp_closed_reason = null, temp_closed_by = null, updated_at = now() where id = $1`, [b.id]);
    await auditar(c, { actor: s.id, action: "negocio.reabrir", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: "cerrado temporal" }, after: { estado: "abierto" }, reason: m });
    return null;
  }, "Reabierto.");
}

/* Sello desde el 360: dar (solo Pro sin sello) o quitar. */
export async function sello(id: string, dar: boolean, motivo: string): Promise<ResAdm> {
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const st = (await c.query<{ plan: string; verified: boolean }>(`select plan, verified from business_stats_cache where business_id = $1`, [b.id])).rows[0];
    if (dar && (st?.plan !== "pro" || st.verified)) return "El sello se da a negocios Pro sin sello.";
    if (!dar && !st?.verified) return "Este negocio no tiene el sello.";
    await c.query(`insert into verification_requests (business_id, status, note, reviewed_by, decided_at, evidence) values ($1, $2, $3, $4, now(), '{"origen":"360"}'::jsonb)`, [b.id, dar ? "ok" : "revoked", m, s.id]);
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where business_id = $1 and queue = 'sello' and status = 'open'`, [b.id, dar ? "aprobar" : "no", m, s.id]);
    await c.query(`update verification_requests set status = 'canceled' where business_id = $1 and status in ('review', 'info') `, [b.id]);
    await c.query(`update business_stats_cache set verified = $2, updated_at = now() where business_id = $1`, [b.id, dar]);
    await auditar(c, { actor: s.id, action: dar ? "negocio.sello.dar" : "negocio.sello.quitar", targetKind: "business", targetId: b.id, city: b.city_id, before: { sello: dar ? "sin sello" : "verificado" }, after: { sello: dar ? "verificado" : "sin sello" }, reason: m });
    return null;
  }, dar ? "Sello otorgado." : "Sello retirado.");
}

/* Editar en nombre del negocio: nombre, Quiénes somos, teléfono, dirección. Queda la marca «EDITADO POR TO'LATINO»
   (el dueño la ve en su panel) hasta que el dueño vuelva a editar ese campo. */
const CAMPOS = { name: "Nombre", about: "Quiénes somos", phone: "Teléfono", address: "Dirección" } as const;
export async function editarCampo(id: string, campo: keyof typeof CAMPOS, valor: string, motivo: string): Promise<ResAdm> {
  if (!(campo in CAMPOS)) return no("Ese campo no se edita aquí.");
  const v = typeof valor === "string" ? valor.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "";
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    let antes: unknown, despues: unknown;
    if (campo === "name") {
      if (v.length < 2 || v.length > 80) return "El nombre va de 2 a 80 letras.";
      antes = b.name; despues = v;
      await c.query(`update businesses set name = $2 where id = $1`, [b.id, v]);
    } else if (campo === "about") {
      if (v.length > 300) return "Máximo 300 letras.";
      const a = (await c.query<{ about: { es: string; en: string } | null }>(`select about from businesses where id = $1`, [b.id])).rows[0]?.about ?? null;
      antes = a?.es ?? ""; despues = v;
      await c.query(`update businesses set about = $2::jsonb where id = $1`, [b.id, v ? JSON.stringify({ es: v, en: a?.en ?? "" }) : null]);
    } else if (campo === "phone") {
      const t = normalizarTelefono(v);
      if (!t) return "Revisa el teléfono (10 dígitos).";
      antes = (await c.query<{ phone: string | null }>(`select phone from businesses where id = $1`, [b.id])).rows[0]?.phone; despues = t;
      await c.query(`update businesses set phone = $2 where id = $1`, [b.id, t]);
    } else {
      if (v.length < 5 || v.length > 160) return "Revisa la dirección.";
      antes = (await c.query<{ address: string | null }>(`select address from businesses where id = $1`, [b.id])).rows[0]?.address; despues = v;
      await c.query(`update businesses set address = $2 where id = $1`, [b.id, v]);
    }
    await c.query(`update businesses set admin_edits = admin_edits || jsonb_build_object($2::text, jsonb_build_object('at', now(), 'by', $3::text)), updated_at = now() where id = $1`, [b.id, campo, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.editar", targetKind: "business", targetId: b.id, city: b.city_id, before: { [campo]: antes }, after: { [campo]: despues }, reason: m });
    return null;
  }, "Guardado. El dueño lo ve en su panel.");
}

/* Fotos: quitar (nunca la única visible) o restaurar una que quitó el equipo. */
export async function foto(id: string, mediaId: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return no("Esa foto no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    if (quitar) {
      const n = (await c.query<{ n: number }>(`select count(*)::int as n from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [b.id])).rows[0]!.n;
      if (n <= 1) return "Es la única foto visible: para quitarla, pide al dueño que suba otra.";
      const r = await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = $3, removed_by = $4, removed_at = now() where id = $2::uuid and owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [b.id, mediaId, m, s.id]);
      if (!r.rowCount) return "Esa foto no existe.";
    } else {
      // 30 nov (revisiones de Fable de 8f52880 y 377d59e) · La vuelve devolverQuitada (lib/fotos-revision-copia.ts): toma la fila con su predicado completo
      // (de este negocio, quitada por el equipo) y solo entonces mira que su maestra esté (o vuelve de su copia de revisión) y que la revisión automática no
      // la tenga oculta ni rechazada; si no, no la devuelve y dice por qué. «rechazada» (tercera revisión de Fable, de efc63cf, 2): lo bloquea una fila ya
      // purgada u otra foto con el mismo contenido, sin caso en Medios marcados ni apelación de esta: se pide otra foto. «en_revision»: otra foto con ese
      // contenido está oculta ahora por reportes (temporal).
      const v = await devolverQuitada(c, { id: mediaId, negocio: b.id });
      if (v === "no_esta") return "Esa foto no se puede restaurar.";
      if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") {
        const lang = await (await import("@/lib/idioma")).idioma(), E2 = (a: string, b: string) => dosIdiomas(!(lang === "en"), a, b);
        return textoVuelta(v, E2);
      }
    }
    await c.query(`update business_stats_cache set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'), updated_at = now() where business_id = $1`, [b.id]);
    await auditar(c, { actor: s.id, action: quitar ? "negocio.foto.quitar" : "negocio.foto.restaurar", targetKind: "business", targetId: b.id, city: b.city_id, before: { foto: quitar ? "visible" : "quitada", media: mediaId }, after: { foto: quitar ? "quitada" : "visible", media: mediaId }, reason: m });
    return null;
  }, quitar ? "Quitada. El dueño ve el motivo en su panel." : "La foto se ve otra vez.");
}

/* Staff: quitar de la página o volver a mostrar a una persona (sigue en el equipo del negocio). */
export async function staffPagina(id: string, memberId: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  if (typeof memberId !== "string" || !UUID.test(memberId)) return no("Esa persona no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const r = await c.query(
      `update business_members set hidden_by_admin = case when $3 then now() else null end, hidden_reason = case when $3 then $4 else null end, updated_at = now()
        where id = $2::uuid and business_id = $1 and status = 'active' and kind <> 'owner'`, [b.id, memberId, quitar, m]);
    if (!r.rowCount) return "Esa persona no está en el equipo.";
    await auditar(c, { actor: s.id, action: quitar ? "negocio.staff.quitar" : "negocio.staff.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { persona: memberId, sale: quitar }, after: { persona: memberId, sale: !quitar }, reason: m });
    return null;
  }, quitar ? "Quitada de la página. El dueño ve el motivo en su panel." : "Se ve otra vez en la ficha.");
}

/* Nota interna (solo el equipo; el negocio nunca la ve). */
export async function nota(id: string, texto: string): Promise<ResAdm> {
  return hacer(id, "editar", texto, async (c, s, b, m) => {
    await c.query(`insert into admin_notes (target_kind, target_id, city_id, text, by_staff) values ('business', $1, $2, $3, $4)`, [b.id, b.city_id, m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.nota", targetKind: "business", targetId: b.id, city: b.city_id, after: { nota: "nota interna" } });
    return null;
  }, "Nota guardada.");
}

/* Licencia desde el 360 › Lo que vende: la misma decisión que la cola Licencias (cierra su caso abierto). */
/* Verificar, «no se pudo», marcar vencida o retirar (4eb: una licencia ya verificada también se vence o se retira, con motivo). El
   «con licencia» de la tarjeta y del filtro cae en la misma transacción (licencias_refrescar). */
export async function licencia(id: string, licId: string, accion: "valid" | "not_found" | "expired" | "revoked", motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(licId)) || !["valid", "not_found", "expired", "revoked"].includes(accion)) return no("Esa licencia no existe.");
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const l = (await c.query<{ kind: string; status: string; titulo: string }>(
      `select l.kind, l.status, coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es' as titulo from licenses l join license_kinds k on k.key = l.kind where l.id = $1::bigint and l.business_id = $2 for update of l`, [licId, b.id])).rows[0];
    if (!l || l.status === "withdrawn") return "Esa licencia no existe.";
    if ((accion === "expired" || accion === "revoked") && l.status !== "valid") return "Solo una licencia verificada se vence o se retira.";
    await c.query(
      `update licenses set status = $2, status_reason = $3, checked_at = now(), checked_by = $4, updated_at = now(),
              verified_at = case when $2 = 'valid' then now() else verified_at end, verified_by = case when $2 = 'valid' then $4 else verified_by end,
              next_review = case when $2 = 'valid' then (now() + interval '3 months')::date else next_review end where id = $1::bigint`, [licId, accion, m, s.id]);
    await c.query(`select licencias_refrescar($1)`, [b.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, b.id); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
    await recalcularFiltrosSP(c, b.id); // «El médico habla español» sale de las licencias verificadas del equipo
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where queue = 'lic' and subject_id = $1 and status = 'open'`, [String(licId), accion, m, s.id]);
    await auditar(c, { actor: s.id, action: accion === "valid" ? "licencia.verificar" : accion === "expired" ? "licencia.vencer" : accion === "revoked" ? "licencia.retirar" : "licencia.no_aparece", targetKind: "business", targetId: b.id, city: b.city_id, before: { licencia: l.titulo, estado: LIC_EST[l.status] ?? "en revisión" }, after: { licencia: l.titulo, estado: accion === "valid" ? "verificada" : "no se pudo verificar" }, reason: m });
    return null;
  }, accion === "valid" ? "Licencia verificada." : accion === "expired" ? "Marcada vencida: su página lo dice." : accion === "revoked" ? "Licencia retirada: su página ya no dice «con licencia»." : "Listo. Quedó en la auditoría.");
}

/* Menú (Comida): ocultar o volver a mostrar un plato (neg:retirar). El dueño ve el motivo en su panel; el cliente
   deja de verlo en el menú. */
export async function platoOcultar(id: string, itemId: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(itemId))) return no("Ese plato no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(`select name->>'es' as name, status from items where id = $1::bigint and business_id = $2 and removed_at is null for update`, [itemId, b.id])).rows[0];
    if (!it) return "Ese plato ya no está en el menú.";
    if ((it.status === "hidden") === ocultar) return ocultar ? "Ya está oculto." : "Ya se ve en el menú.";
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null]);
    await auditar(c, { actor: s.id, action: ocultar ? "menu.plato.ocultar" : "menu.plato.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { plato: it.name, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Plato oculto. El dueño ve el motivo en su panel." : "El plato se ve otra vez.");
}

/* Contenido · ocultar o restaurar una reseña con motivo (neg:retirar). Sale de la página y de las ★; el autor ve el motivo. */
export async function resenaOcultar(id: string, resena: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(resena))) return no("Esa reseña no existe.");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const r = (await c.query<{ status: string; quien: string; autor: string }>(
      `select /* pantalla */ r.status, coalesce(u.first_name, 'Vecino') as quien, r.user_id::text as autor from reviews r join users u on u.id = r.user_id where r.id = $1::bigint and r.business_id = $2 and r.status <> 'removed' for update of r`, [resena, b.id])).rows[0];
    if (!r) return "Esa reseña ya no está.";
    // 30 nov (0260 · «Moderar lo tuyo») · Ni ocultar ni restaurar una reseña que escribió su persona. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, r.autor)) return E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.");
    if ((r.status === "hidden") === ocultar) return ocultar ? "Ya está oculta." : "Ya se ve.";
    await c.query(`update reviews set status = $2, hidden_reason = $3, hidden_by = $4, hidden_at = $5 where id = $1::bigint`, [resena, ocultar ? "hidden" : "visible", ocultar ? m : null, ocultar ? s.id : null, ocultar ? new Date() : null]);
    await c.query(`select reviews_stats($1)`, [b.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "resena.ocultar" : "resena.restaurar", targetKind: "review", targetId: resena, city: b.city_id, before: { resena: `de ${r.quien}`, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible", negocio: b.id }, reason: m });
    return null;
  }, ocultar ? "Reseña oculta. El autor ve el motivo." : "La reseña se ve otra vez.");
  if (res.ok && ocultar) await avisarOculto("reviews", resena, "reseña", motivo, "/cuenta/resenas");
  return res;
}

/* Contenido · ocultar o mostrar una novedad con motivo (neg:retirar). Sale de su página; el dueño ve el motivo en su panel. */
export async function novedadOcultar(id: string, post: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(post))) return no("Esa novedad no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const p = (await c.query<{ title: string; hidden: boolean }>(`select title, hidden_at is not null as hidden from business_posts where id = $1::bigint and business_id = $2 and status <> 'removed' for update`, [post, b.id])).rows[0];
    if (!p) return "Esa novedad ya no está.";
    if (p.hidden === ocultar) return ocultar ? "Ya está oculta." : "Ya se ve.";
    await c.query(`update business_posts set hidden_at = $3, hidden_reason = $4, hidden_by = $5, pinned = case when $3::timestamptz is null then pinned else false end, updated_at = now() where id = $1::bigint and business_id = $2`,
      [post, b.id, ocultar ? new Date() : null, ocultar ? m : null, ocultar ? s.id : null]);
    // 9m · Los reportes abiertos de la novedad (L299) quedan resueltos al ocultarla.
    if (ocultar) await c.query(`update content_reports set status = 'actioned', decided_by = $2, decided_at = now() where target_kind = 'post' and target_id = $1 and status = 'open'`, [String(post), s.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "novedad.ocultar" : "novedad.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { novedad: p.title, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Novedad oculta. El dueño ve el motivo en su panel." : "La novedad se ve otra vez.");
}

/* Contenido · ocultar o mostrar una vacante con motivo (neg:retirar). Sale de su página y nadie nuevo aplica; el dueño ve
   el motivo en su panel. Las solicitudes que ya tiene se quedan. */
export async function vacanteOcultar(id: string, job: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(job))) return no("Esa vacante no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const j = (await c.query<{ title: string; hidden: boolean }>(`select title->>'es' as title, hidden_at is not null as hidden from job_postings where id = $1::bigint and business_id = $2 and status <> 'removed' for update`, [job, b.id])).rows[0];
    if (!j) return "Esa vacante ya no está.";
    if (j.hidden === ocultar) return ocultar ? "Ya está oculta." : "Ya se ve.";
    await c.query(`update job_postings set hidden_at = $3, hidden_reason = $4, hidden_by = $5, updated_at = now() where id = $1::bigint and business_id = $2`,
      [job, b.id, ocultar ? new Date() : null, ocultar ? m : null, ocultar ? s.id : null]);
    // 9m · Los reportes abiertos de la vacante (L309) quedan resueltos al ocultarla.
    if (ocultar) await c.query(`update content_reports set status = 'actioned', decided_by = $2, decided_at = now() where target_kind = 'job' and target_id = $1 and status = 'open'`, [String(job), s.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "vacante.ocultar" : "vacante.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { vacante: j.title, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Vacante oculta. El dueño ve el motivo en su panel." : "La vacante se ve otra vez.");
}

/* Contenido · ocultar o mostrar un comentario de una novedad con motivo (neg:retirar). Sale de la novedad; queda en la auditoría. */
export async function comentarioOcultar(id: string, comentario: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(comentario))) return no("Ese comentario no existe.");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ status: string; body: string; autor: string | null }>(
      `select c.status, c.body, c.user_id::text as autor from post_comments c join business_posts p on p.id = c.post_id where c.id = $1::bigint and p.business_id = $2 and c.status <> 'removed' for update of c`, [comentario, b.id])).rows[0];
    if (!x) return "Ese comentario ya no está.";
    // 30 nov (0260 · «Moderar lo tuyo») · Ni el comentario que escribió su persona. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, x.autor)) return E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.");
    if ((x.status === "hidden") === ocultar) return ocultar ? "Ya está oculto." : "Ya se ve.";
    await c.query(`update post_comments set status = $2 where id = $1::bigint`, [comentario, ocultar ? "hidden" : "visible"]);
    await auditar(c, { actor: s.id, action: ocultar ? "comentario.ocultar" : "comentario.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { comentario: x.body.slice(0, 80), estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Comentario oculto." : "El comentario se ve otra vez.");
  if (res.ok && ocultar) await avisarOculto("post_comments", comentario, "comentario", motivo, `/n/${encodeURIComponent(String(id))}`);
  return res;
}

/* Aviso al autor cuando To'Latino oculta lo que escribió (plantilla mod_hide), con el motivo. Nunca rompe la acción. */
async function avisarOculto(tabla: "reviews" | "post_comments", fila: string, tipo: string, motivo: string, href: string) {
  // nosemgrep: tolatino-sql-con-texto-interpolado — tabla es «reviews» o «post_comments»: función privada, las dos llamadas pasan el nombre fijo
  const u = (await db().query<{ uid: string }>(`select user_id::text as uid from ${tabla} where id = $1::bigint`, [fila]).catch(() => ({ rows: [] as { uid: string }[] }))).rows[0];
  if (u) await avisar(u.uid, "mod_hide", { tipo, motivo: String(motivo).trim().slice(0, 140) }, { href, ref: [tabla === "reviews" ? "review" : "comment", fila] });
}

/* Pausar o reanudar un módulo (Menú, Pedidos en línea, Reservaciones) con motivo (neg:retirar). */
/* Noche (4na): forzar el tipo del local (decide la pestaña, el botón y las reseñas por tipo) o volver al que sale de sus
   subcategorías. Con motivo y auditoría; el dueño ve «To’Latino ajustó el tipo de tu negocio». */
export async function tipoNoche(id: string, kind: string | null, motivo: string): Promise<ResAdm> {
  const K = ["club", "salsa", "urbano", "banda", "bar", "sport", "karaoke", "billar", "cerve", "lounge", "show", "dj", "promo", "salon"];
  if (kind != null && !K.includes(kind)) return no("Ese tipo no existe.");
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const cat = (await c.query<{ cat: string; ov: string | null }>(`select b.category_id as cat, n.kind_override as ov from businesses b left join noche_settings n on n.business_id = b.id where b.id = $1`, [b.id])).rows[0];
    if (cat?.cat !== "NEG-NOCHE") return "Esto es para Vida Nocturna.";
    await c.query(`insert into noche_settings (business_id, city_id) values ($1, $2) on conflict (business_id) do nothing`, [b.id, b.city_id]);
    await c.query(`update noche_settings set kind_override = $2, updated_at = now() where business_id = $1`, [b.id, kind]);
    await auditar(c, { actor: s.id, action: "negocio.noche.tipo", targetKind: "business", targetId: b.id, city: b.city_id, before: { tipo: cat.ov ?? "por subcategoría" }, after: { tipo: kind ?? "por subcategoría" }, reason: m });
    await (await import("@/lib/noche")).recalcularFiltrosNoche(c, b.id);
    return null;
  }, kind ? "Tipo ajustado. El dueño lo ve en su panel." : "Vuelve al tipo de sus subcategorías.");
}
export async function moduloPausar(id: string, modulo: "menu" | "pedidos" | "delivery" | "rsv" | "nov" | "jobs" | "svc" | "citas" | "eventos" | "cot" | "staff", pausar: boolean, motivo: string): Promise<ResAdm> {
  if (!["menu", "pedidos", "delivery", "rsv", "nov", "jobs", "svc", "citas", "eventos", "cot", "staff"].includes(modulo)) return no("Ese módulo no existe.");
  // 6b · Eventos: pausado, ninguno de sus eventos sale al público (la base vuelve a calcular `listable`); el panel dice el motivo.
  const nombre = modulo === "cot" ? "Cotizaciones" : modulo === "staff" ? "Staff" : modulo === "eventos" ? "Eventos" : modulo === "svc" ? "Servicios" : modulo === "citas" ? "Citas" : modulo === "menu" ? "Menú" : modulo === "jobs" ? "Jobs" : modulo === "nov" ? "Novedades" : modulo === "rsv" ? "Reservaciones" : modulo === "delivery" ? "Delivery" : "Pedidos en línea";
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const cur = (await c.query<{ off: Record<string, { ciudad?: boolean } | undefined> }>(`select modules_off as off from businesses where id = $1`, [b.id])).rows[0]?.off ?? {};
    if (!!cur[modulo] === pausar) return pausar ? "Ya está pausado." : "No está pausado.";
    // 9n · La pausa de toda la ciudad (Catálogo › Módulos › activo por ciudad) se quita allí, para todos sus negocios a la vez.
    if (!pausar && cur[modulo]?.ciudad === true) return "Está apagado en toda su ciudad: se enciende en Catálogo › Módulos.";
    await c.query(pausar ? `update businesses set modules_off = modules_off || jsonb_build_object($2::text, jsonb_build_object('reason', $3::text, 'at', now(), 'by', $4::text)), updated_at = now() where id = $1`
      : `update businesses set modules_off = modules_off - $2::text, updated_at = now() where id = $1`, pausar ? [b.id, modulo, m, s.id] : [b.id, modulo]);
    await auditar(c, { actor: s.id, action: pausar ? "negocio.modulo.pausar" : "negocio.modulo.reanudar", targetKind: "business", targetId: b.id, city: b.city_id, before: { modulo: nombre, estado: pausar ? "activo" : "pausado" }, after: { estado: pausar ? "pausado" : "activo" }, reason: m });
    return null;
  }, pausar ? `${nombre} pausado. El dueño ve el motivo en su panel.` : `${nombre} reanudado.`);
}


/* Bienes Raíces (4ib): ocultar o volver a mostrar una propiedad con motivo (neg:retirar). Sale de su página y de Buscar al instante (la
   tarjeta y los filtros se recalculan en la misma transacción); el dueño ve el motivo en su panel y no la puede volver a encender. */
export async function propiedadOcultar(id: string, itemId: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(itemId))) return no("Esa propiedad no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(
      `select i.name->>'es' as name, i.status from items i join property_listings pl on pl.item_id = i.id where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null for update of i`, [itemId, b.id])).rows[0];
    if (!it) return "Esa propiedad ya no está.";
    if ((it.status === "hidden") === ocultar) return ocultar ? "Ya está oculta." : "Ya se ve.";
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null]);
    const I = await import("@/lib/inmuebles");
    await I.horasVisita(c, b.id, itemId);
    await I.recalcularFiltrosInm(c, b.id);
    await auditar(c, { actor: s.id, action: ocultar ? "inm.propiedad.ocultar" : "inm.propiedad.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { propiedad: it.name, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Propiedad oculta. El dueño ve el motivo en su panel." : "La propiedad se ve otra vez.");
}

/* Bienes Raíces (4ib · §3): la declaración de vivienda para mayores de 62 la revisa el equipo. «No se confirma» oculta la propiedad con
   el motivo (el dueño la corrige o la cambia de tipo); confirmar la deja como está. */
export async function mayoresRevisar(id: string, itemId: string, confirma: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(itemId))) return no("Esa propiedad no existe.");
  let nombre = "", mot = "";
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    // 4ig · La misma decisión que Colas › Vivienda justa (lib/vivienda-cola.ts): cierra el caso de esa propiedad si estaba abierto.
    const x = (await c.query<{ st: string }>(`select senior_status as st from property_listings where item_id = $1::bigint and business_id = $2`, [itemId, b.id])).rows[0];
    const V = await (await import("@/lib/vivienda-cola")).revisarMayores(c, b.id, itemId, confirma, m, s.id);
    if (!V.ok) return V.error;
    nombre = V.nombre; mot = m;
    await auditar(c, { actor: s.id, action: confirma ? "inm.mayores.confirmar" : "inm.mayores.rechazar", targetKind: "business", targetId: b.id, city: b.city_id, before: { propiedad: V.nombre, mayores: x?.st ?? "—" }, after: { mayores: confirma ? "confirmada" : "no confirmada" }, reason: m });
    return null;
  }, confirma ? "Confirmada: sale como vivienda para mayores. El dueño recibe el aviso." : "No confirmada: la propiedad queda oculta con el motivo. El dueño recibe el aviso.");
  if (r.ok && nombre) {
    await (await import("@/lib/avisos")).avisarNegocio(String(id), confirma ? "biz_mayores_ok" : "biz_mayores_no", { item: `«${nombre}»`, motivo: mot.endsWith(".") ? mot : `${mot}.` }, { href: `/panel/${encodeURIComponent(String(id))}/vendes` }).catch(() => undefined);
  }
  return r;
}

/* Venta de Autos (4ic): ocultar o volver a mostrar un vehículo con motivo (neg:retirar). Sale de su página y de Buscar al instante (la
   tarjeta y los filtros se recalculan en la misma transacción); el dueño ve el motivo en su panel y no lo puede volver a encender. */
export async function carroOcultar(id: string, itemId: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  if (!/^\d{1,18}$/.test(String(itemId))) return no("Ese vehículo no existe.");
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(
      `select i.name->>'es' as name, i.status from items i join vehicle_listings v on v.item_id = i.id where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null for update of i`, [itemId, b.id])).rows[0];
    if (!it) return "Ese vehículo ya no está.";
    if ((it.status === "hidden") === ocultar) return ocultar ? "Ya está oculto." : "Ya se ve.";
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null]);
    const A = await import("@/lib/autos");
    await A.recalcularFiltrosAutos(c, b.id);
    await auditar(c, { actor: s.id, action: ocultar ? "autos.carro.ocultar" : "autos.carro.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { vehiculo: it.name, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    return null;
  }, ocultar ? "Vehículo oculto. El dueño ve el motivo en su panel." : "El vehículo se ve otra vez.");
}

/* 9m · Corregir el punto de un negocio en el mapa (decisión AC): el pin se mueve sobre el mapa propio y se guarda con motivo. Solo cerca de su ciudad
   (hasta 60 km del centro: un error de dedo no lo manda a otro estado). Queda geo_fixed_* (el dueño lo ve en Panel › Dirección y mapa) y la auditoría
   con el antes y el después. Si el dueño cambia su dirección después, gana la suya (lo más reciente). */
export async function puntoCorregir(id: string, lat: number, lng: number, motivo: string): Promise<ResAdm> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return no("Ese punto no es válido.");
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ lat: number | null; lng: number | null; lejos: number }>(
      `select st_y(b.geo::geometry) as lat, st_x(b.geo::geometry) as lng, st_distance(ci.center, st_setsrid(st_point($2::float8, $3::float8), 4326)::geography) as lejos
         from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [b.id, lng, lat])).rows[0];
    if (!x) return "Ese negocio no existe.";
    if (x.lejos > 60000) return "Ese punto queda a más de 60 km de su ciudad. Revisa el mapa.";
    await c.query(`update businesses set geo = st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, geo_fixed_at = now(), geo_fixed_by = $4, geo_fixed_reason = $5, updated_at = now() where id = $1`,
      [b.id, lng, lat, s.id, m]);
    await auditar(c, { actor: s.id, action: "negocio.punto", targetKind: "business", targetId: b.id, city: b.city_id, before: { lat: x.lat, lng: x.lng }, after: { lat, lng }, reason: m });
    return null;
  }, "Punto guardado. Su página y el mapa ya lo muestran; el dueño lo ve en su panel.");
}

/* 9n-3 · «Exportar CSV» de la lista de Negocios (neg:exportar: solo el Admin): lo que ve la persona con sus filtros, hasta 20,000 filas. Pide motivo, deja la
   auditoría (cuántas filas y con qué filtros) y no pasa más de 5 exportaciones por hora por persona. El archivo se arma aquí; la pantalla solo lo baja. */
export async function exportarNegocios(filtros: Record<string, string | undefined>, motivo: string): Promise<ResAdm & { nombre?: string; csv?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("neg", "exportar")) return no("Tu rol no exporta la lista.");
  const m = motivoOk(motivo);
  if (m.length < 3) return no("Escribe el motivo.");
  const { leerFiltros, negociosCsv } = await import("@/lib/admin-negocios");
  const f = leerFiltros(filtros ?? {});
  const hecho = await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`neg-csv:${s.id}`]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'negocios.exportar' and at > now() - interval '1 hour'`, [s.id])).rows[0]!.n;
    if (n >= 5) return null;
    const r = await negociosCsv(s, f);
    await auditar(c, { actor: s.id, action: "negocios.exportar", targetKind: "negocios", targetId: s.ciudadVista ?? (s.ciudadesRol.join(",") || "todas"), after: { filas: r.n, filtros: JSON.stringify({ q: f.q, cat: f.cat, plan: f.plan, est: f.est, mas: f.mas }) }, reason: m });
    return r;
  });
  if (!hecho) return no("Ya exportaste 5 veces en la última hora. Espera un rato.");
  return { ok: true, mensaje: E2(`Exportadas ${hecho.n} ${hecho.n === 1 ? "fila" : "filas"}. Quedó en la auditoría.`, `Exported ${hecho.n} ${hecho.n === 1 ? "row" : "rows"}. It's in the audit log.`), nombre: `negocios-${hoyEn()}.csv`, csv: hecho.csv };
}

/* 9n-8 · Cambios sensibles de un negocio (prototipo: «Fusionar», «Cambiar categoría», «Transferir dueño» → cola Cambios sensibles). Aquí solo se
   PIDEN (neg:editar, con motivo y auditoría): entra un sensitive_change pendiente y su caso en la cola «cambio»; lo aplica OTRA persona del equipo
   (acciones-colas.ts decidirCambio → lib/negocio-cambios.ts). Uno pendiente por tipo y negocio (la base lo exige: sensitive_changes_abierto_idx). */
const VIVO_NEG = ["active", "temp_closed", "hidden", "suspended"];
async function encolarCambio(c: PoolClient, x: { tipo: "mergeBiz" | "changeCategory" | "transferOwner"; negocio: string; ciudad: string; payload: Record<string, string>; motivo: string; quien: string }) {
  const cs = (await c.query<{ id: string }>(
    `insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ($1, 'business', $2, $3, $4::jsonb, $5, $6) returning id`,
    [x.tipo, x.negocio, x.ciudad, JSON.stringify(x.payload), x.motivo, x.quien])).rows[0]!;
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, city_id, business_id) values ('cambio', 'sensitive_change', $1, $2, $3)`, [cs.id, x.ciudad, x.negocio]);
  return cs.id;
}
const yaPendiente = async (c: PoolClient, tipo: string, id: string) =>
  !!(await c.query(`select 1 from sensitive_changes where type = $1 and status = 'pending' and (target_id = $2 or payload->>'dup' = $2)`, [tipo, id])).rowCount;

/* «Fusionar»: desde un par de «Posibles duplicados» (el par tiene que existir y estar por revisar). `queda` es el que se queda. */
export async function pedirFusion(queda: string, otro: string, motivo: string): Promise<ResAdm> {
  if (typeof otro !== "string" || !ID.test(otro) || otro === queda) return no("Elige cuál queda.");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(queda, "editar", motivo, async (c, s, b, m) => {
    const o = (await c.query<{ id: string; name: string; status: string; city_id: string; owner: string | null }>(
      `select id, name, status, city_id, owner_user_id::text as owner from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [otro, s.cities])).rows[0];
    if (!o) return "Ese negocio no existe.";
    // 30 nov (0260) · Ni el otro negocio del par si es suyo (hacer() ya miró el que queda). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, o.id)) return E2("El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo pide otra persona del equipo.", "The other business is yours (you’re its owner or on its team, or an account merged with yours is): another team member requests it.");
    if (!VIVO_NEG.includes(b.status) || !VIVO_NEG.includes(o.status)) return "Uno de los dos ya está cerrado o fusionado.";
    const [a1, b1] = [b.id, o.id].sort();
    if (!(await c.query(`select 1 from business_dup_pairs where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return "Estos dos no salen como posibles duplicados.";
    if ((await c.query(`select 1 from business_dup_decisions where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return "Ya se decidió que no son duplicados.";
    if ((await c.query(`select 1 from business_links where status = 'ok' and ((a_id = $1 and b_id = $2) or (a_id = $2 and b_id = $1))`, [a1, b1])).rowCount) return "Son sucursales vinculadas: no son duplicados.";
    if (await yaPendiente(c, "mergeBiz", b.id) || await yaPendiente(c, "mergeBiz", o.id)) return "Ya hay una fusión de uno de los dos en la cola.";
    const dq = (await c.query<{ owner: string | null }>(`select owner_user_id::text as owner from businesses where id = $1`, [b.id])).rows[0]?.owner ?? null;
    if (dq && o.owner && dq !== o.owner) return "Los dos tienen dueño distinto: que uno reclame o transfiera antes de fusionar.";
    const cs = await encolarCambio(c, { tipo: "mergeBiz", negocio: b.id, ciudad: b.city_id, payload: { dup: o.id }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.fusion.pedir", targetKind: "business", targetId: b.id, city: b.city_id, after: { queda: b.name, se_cierra: o.name, pedido: cs, ref: { negocio: o.id } }, reason: m });
    return null;
  }, "En la cola de Cambios sensibles: lo aplica otra persona del equipo.");
}

/* «No es duplicado»: queda para siempre (business_dup_decisions, solo inserción) y el par sale de «por revisar». */
export async function noEsDuplicado(a: string, b: string, motivo: string): Promise<ResAdm> {
  if (typeof b !== "string" || !ID.test(b) || a === b) return no("Ese par no existe.");
  const es = (await idioma()) !== "en", E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  return hacer(a, "editar", motivo, async (c, s, x, m) => {
    const o = (await c.query<{ name: string }>(`select name from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [b, s.cities])).rows[0];
    if (!o) return "Ese negocio no existe.";
    // 30 nov (0260) · Ni el otro negocio del par si es suyo. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, b)) return E2("El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "The other business is yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    const [a1, b1] = [x.id, b].sort();
    if (!(await c.query(`select 1 from business_dup_pairs where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return "Estos dos no salen como posibles duplicados.";
    const n = (await c.query(`insert into business_dup_decisions (a_id, b_id, city_id, reason, decided_by) values ($1, $2, $3, $4, $5) on conflict do nothing`, [a1, b1, x.city_id, m, s.id])).rowCount;
    if (!n) return "Ya se decidió que no son duplicados.";
    await auditar(c, { actor: s.id, action: "negocio.duplicado.no", targetKind: "business", targetId: x.id, city: x.city_id, before: { estado: "posible duplicado" }, after: { estado: `no es duplicado de ${o.name}`, ref: { negocio: b } }, reason: m });
    return null;
  }, "Listo. Ya no sale como posible duplicado.");
}

/* «Cambiar categoría»: cambian sus módulos, filtros y «lo que importa» en reseñas; entra a la cola. */
export async function pedirCategoria(id: string, cat: string, motivo: string): Promise<ResAdm> {
  if (typeof cat !== "string" || !/^NEG-[A-Z]+$/.test(cat)) return no("Elige la categoría nueva.");
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!VIVO_NEG.includes(b.status)) return "El negocio ya no está activo.";
    const x = (await c.query<{ antes: string; ant: string; nueva: string | null }>(
      `select b.category_id as antes, o.name->>'es' as ant, (select n.name->>'es' from categories n where n.id = $2) as nueva from businesses b join categories o on o.id = b.category_id where b.id = $1`, [b.id, cat])).rows[0]!;
    if (!x.nueva) return "Esa categoría no existe.";
    if (x.antes === cat) return "Ya está en esa categoría.";
    if (await yaPendiente(c, "changeCategory", b.id)) return "Ya hay un cambio de categoría de este negocio en la cola.";
    const cs = await encolarCambio(c, { tipo: "changeCategory", negocio: b.id, ciudad: b.city_id, payload: { from: x.antes, to: cat }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.categoria.pedir", targetKind: "business", targetId: b.id, city: b.city_id, before: { categoria: x.ant }, after: { categoria: x.nueva, pedido: cs }, reason: m });
    return null;
  }, "En la cola de Cambios sensibles: lo aplica otra persona del equipo.");
}

/* «Transferir dueño»: el nuevo dueño es una cuenta de To'Latino activa con el teléfono verificado (se busca por su teléfono). */
export async function pedirTransferencia(id: string, telefono: string, motivo: string): Promise<ResAdm> {
  const tel = normalizarTelefono(typeof telefono === "string" ? telefono : "");
  if (!tel) return no("Escribe el teléfono de EE. UU. del nuevo dueño.");
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!VIVO_NEG.includes(b.status)) return "El negocio ya no está activo.";
    const u = (await c.query<{ id: string; nombre: string | null; ok: boolean; status: string }>(
      `select id::text, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') as nombre, phone_verified_at is not null as ok, status from users where phone = $1`, [tel])).rows[0];
    if (!u || u.status !== "active") return "Ese teléfono no tiene una cuenta activa en To’Latino. Pídele que entre a la app primero.";
    if (!u.ok) return "Esa cuenta no tiene el teléfono verificado.";
    const dueno = (await c.query<{ owner: string | null }>(`select owner_user_id::text as owner from businesses where id = $1`, [b.id])).rows[0]?.owner ?? null;
    // 30 nov (0258 · revisión de Fable, I1) · Ni hacia su propia persona ni un negocio suyo (el nuevo dueño o el de hoy es su cuenta, una fusionada o la
    // cuenta en que terminó): la pide otra persona del equipo (decidirCambio lo vuelve a exigir al aplicarla). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, u.id, dueno)) return E2("El negocio es tuyo o el nuevo dueño eres tú (tu cuenta o una que se juntó con la tuya): la transferencia la pide otra persona del equipo.", "The business is yours or you're the new owner (your account or one merged with yours): another team member requests the transfer.");
    if (dueno === u.id) return "Esa persona ya es la dueña.";
    if (await yaPendiente(c, "transferOwner", b.id)) return "Ya hay una transferencia de este negocio en la cola.";
    const cs = await encolarCambio(c, { tipo: "transferOwner", negocio: b.id, ciudad: b.city_id, payload: { to: u.id }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.transferir.pedir", targetKind: "business", targetId: b.id, city: b.city_id, after: { nuevo_dueno: u.nombre ?? `…${tel.slice(-4)}`, pedido: cs, ref: { usuario: u.id } }, reason: m });
    return null;
  }, "En la cola de Cambios sensibles: lo aplica otra persona del equipo.");
}

/* 9n-13 · Equipo › «Quitar acceso» / «Devolver acceso» al panel (prototipo teamOff): alguien del equipo deja de entrar al panel del negocio (accesoPanel
   y misNegocios miran panel_off_at); lo que el dueño le dio no cambia, así que «Devolver acceso» lo deja como estaba. neg:retirar, con motivo, auditoría
   y aviso al dueño. Al dueño no se le quita desde aquí (la base tampoco lo deja). */
export async function accesoPanelEquipo(id: string, miembro: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  if (typeof miembro !== "string" || !UUID.test(miembro)) return no("Esa persona no está en el equipo.");
  let aviso: { dueno: string; persona: string; negocio: string } | null = null;
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ kind: string; status: string; name: string; off: boolean; panel: boolean }>(
      `select kind, status, display_name as name, panel_off_at is not null as off, (user_id is not null and cardinality(panel_access) > 0) as panel
         from business_members where id = $1::uuid and business_id = $2 for update`, [miembro, b.id])).rows[0];
    if (!x || x.status !== "active") return "Esa persona no está en el equipo.";
    if (x.kind === "owner") return "Al dueño no se le quita el acceso desde aquí: eso es un cambio de dueño.";
    if (!x.panel) return "Esa persona no tiene acceso al panel.";
    if (quitar === x.off) return quitar ? "Ya no tiene acceso." : "Ya tiene acceso.";
    if (quitar) await c.query(`update business_members set panel_off_at = now(), panel_off_by = $2, panel_off_reason = $3, updated_at = now() where id = $1::uuid`, [miembro, s.id, m]);
    else await c.query(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null, updated_at = now() where id = $1::uuid`, [miembro]);
    await auditar(c, { actor: s.id, action: quitar ? "negocio.equipo.quitar_acceso" : "negocio.equipo.devolver_acceso", targetKind: "business", targetId: b.id, city: b.city_id,
      before: { acceso: quitar ? "con acceso" : "sin acceso" }, after: { acceso: quitar ? "sin acceso" : "con acceso", persona: x.name, ref: { miembro } }, reason: m });
    const o = (await c.query<{ uid: string | null }>(`select owner_user_id::text as uid from businesses where id = $1`, [b.id])).rows[0];
    if (o?.uid) aviso = { dueno: o.uid, persona: x.name, negocio: b.name };
    return null;
  }, quitar ? "Ya no entra al panel. El dueño recibe el aviso." : "Vuelve a entrar al panel. El dueño recibe el aviso.");
  const a = aviso as { dueno: string; persona: string; negocio: string } | null;
  if (r.ok && a) await avisar(a.dueno, quitar ? "biz_equipo_sin_acceso" : "biz_equipo_con_acceso", { persona: a.persona, negocio: a.negocio }, { href: `/panel/${id}/equipo`, ref: ["business", id] }).catch(() => undefined);
  return r;
}
