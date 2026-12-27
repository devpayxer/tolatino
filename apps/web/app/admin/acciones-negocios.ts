"use server";
/* Acciones del 360° de un negocio (ADM-NEG). Cada una: permiso de la matriz (neg:editar / neg:retirar; cerrar = rol
   Admin) y ciudad de la persona → cambio → auditoría con motivo (y antes → después), en una transacción. El dueño ve
   el resultado y el motivo en su panel; la página, lo que corresponde (triángulo panel ↔ página ↔ admin). */
import { BUSQUEDA_VENCIDA, filtrosConBusqueda } from "@/lib/busqueda";
import { FALTA_CAUSA, causaOculto, quienLoLee } from "@/lib/causa-oculto";
import { calla, noVuelve, otraCausa, soloPorAviso } from "@/lib/derechos-retencion";
import { avisarCierreDentro, avisarPorDecidir, decidir, porResolver, salidasDe, type Auditar } from "@/lib/cierre-citas";
import { candados, mirandoEn, type Fuera } from "@/lib/fuera-de-horario";
import { codigoVideo, motivoParaDueno, sinPunto } from "@/lib/video-motivos";
import { revalidatePath } from "next/cache";
import { recalcularFiltrosFe } from "@/lib/fe";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import type { PoolClient } from "pg";
import { auditar, requerir, staff, type Staff } from "@/lib/admin";
import { normalizarTelefono } from "@/lib/cuenta";
import { avisar, avisarNegocio, avisarTelefono } from "@/lib/avisos";
import { db, tx } from "@/lib/db";
import { hayAcceso, ponerAcceso } from "@/lib/acceso-db";
import { devolverQuitada, textoVuelta } from "@/lib/fotos-revision-copia";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { fechaIso } from "@/lib/admin-alcohol-comun";
import { hoyEn } from "@/lib/fecha-local";
import type { ResAdm } from "./acciones-colas";
import type { Retenida } from "@/lib/retencion-decidir";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { diaReal, esInspeccion, LIC_CAMBIO, motivoLic, VISTO_LIC_SQL, LIC_TOPE, RECOMPROBAR_TOPE_SQL } from "@/lib/licencias-comun";
import { colasVisibles } from "@/lib/admin-colas";
import { FORZADO, FORZADO_OV_SQL, TIPO_SQL } from "@/lib/tipo-negocio";
import { nivelValido } from "@/lib/precio-nivel";
import { quienValido } from "@/lib/quien-belleza";
import { validarEspecialidades } from "@/lib/admin-especialidades";
import { ETIQUETAS_EDITABLES, FILTRO_ETIQUETA } from "@/lib/esp-etiquetas-comun";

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
    `select id, city_id, status, name, temp_closed_until from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for no key update`, [id, s.cities])).rows[0] ?? null;
}
const listo = (id: string) => { revalidatePath(`/admin/negocios/${id}`); revalidatePath("/admin/negocios"); };
/* 24 dic (Belleza, pieza A) · Un cambio del equipo que puede dejar reservas sin resolver (pausar, ocultar, suspender, cerrar) pasa por la puerta, dentro de esta transacción. `visto`: cuántas vio quien
   confirma (vivasDeCambio); si ya son otras, no se cambia nada y se dice cuántas son. Sin él, se guarda. `dentro`: las que quedaron, para avisar después de guardar. */
type Vivas = { visto?: number | null; dentro: Fuera[]; que?: QueCambio; cual?: string | null };
type QueCambio = "ocultar" | "suspender" | "cerrar" | "pausar" | "persona" | "categoria";
class OtraCuenta extends Error { constructor(readonly n: number) { super("cambió la cuenta"); } }
async function hacer(id: string, accion: "editar" | "retirar", motivo: unknown, fn: (c: PoolClient, s: Staff, b: B, m: string) => Promise<string | null>, ok: string, sinMotivo = false, vivas?: Vivas | null, primero?: (c: PoolClient) => Promise<void>): Promise<ResAdm> {
  const e = await entrar(id, accion, motivo, sinMotivo);
  if ("error" in e) return no(e.error!);
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await tx(async (c) => {
    if (vivas) await candados(c, id); // antes que el negocio, como la puerta
    await primero?.(c); // un candado que va antes que la fila del negocio
    const b = await negocio(c, e.s, id);
    if (!b) return E2("Ese negocio no existe.", "That business does not exist.");
    // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Nada del 360° sobre su propio negocio (su persona es la dueña o es de su equipo con
    // algo del panel): ni su estado, ni su ficha, ni lo que vende o publica, ni pedir que se fusione, cambie de categoría o de dueño. Con el negocio
    // bloqueado, antes de la acción. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, e.s.id, b.id)) return E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): desde aquí no cambias nada de él. Lo hace otra persona del equipo; lo tuyo, en tu panel.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): you can’t change anything on it from here. Another team member does it; your own, in your dashboard.");
    if (!vivas) return fn(c, e.s, b, e.m);
    const hay = vivas.visto != null && vivas.que ? await contarVivas(c, id, e.s.cities, vivas.que, vivas.cual ?? null) : null;
    const g = await mirandoEn(c, id, () => fn(c, e.s, b, e.m));
    if (g.r === null && hay != null && Number(vivas.visto) !== hay) throw new OtraCuenta(hay);
    vivas.dentro = g.dentro;
    return g.r;
  }).catch(async (x) => {
    if (x instanceof OtraCuenta) return E2(`No se cambió nada: ahora son ${x.n} las reservas por delante. Míralas y confirma otra vez.`, `Nothing changed: there are now ${x.n} upcoming bookings. Check them and confirm again.`);
    if (await (await import("@/lib/retencion-subida")).quedoRetenida(x, null)) return E2("Esa foto no se puede publicar: quedó rechazada.", "That photo can’t be published: it was rejected.");
    throw x;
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
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (canal !== "sms" && canal !== "push") return no(E2("Elige por dónde se manda.", "Pick how it is sent."));
  const t = motivoOk(texto).replace(/\s+/g, " ");
  if (t.length < 3) return no(E2("Escribe el mensaje.", "Write the message."));
  if (t.length > 280) return no(E2("El mensaje es de hasta 280 letras.", "The message is up to 280 letters."));
  if (/https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|co|io|us|app|link)\b/i.test(t)) return no(E2("El mensaje no lleva enlaces: el dueño lo ve en su panel.", "The message has no links: the owner sees it in their panel."));
  let dueno: string | null = null;
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const o = (await c.query<{ uid: string | null; ok: boolean }>(`select u.id::text as uid, (u.phone_verified_at is not null) as ok from businesses x left join users u on u.id = x.owner_user_id where x.id = $1`, [b.id])).rows[0];
    if (!o?.uid) return E2("Este negocio no tiene dueño todavía: invítalo a reclamarlo.", "This business has no owner yet: invite them to claim it.");
    // 30 nov (0258 · LAUNCH 9b «Fusión 0256: lo que queda», (1)) · Ni a su propia persona (su cuenta, sus fusionadas en cadena o la cuenta en que terminó;
    // antes, solo la misma cuenta). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, o.uid)) return E2("El dueño eres tú (tu cuenta o una que se juntó con la tuya): este mensaje no se manda a uno mismo.", "You’re the owner (your account or one merged with yours): this message isn’t sent to yourself.");
    if (canal === "sms" && !o.ok) return E2("El teléfono del dueño no está verificado: manda el mensaje por la app.", "The owner’s phone is not verified: send the message through the app.");
    if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: s.id }); // Seguridad · S-02: admin_messages tiene RLS (el equipo)
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`msg-equipo:${s.id}`]);
    const h = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where by_staff = $1 and at > now() - interval '1 hour'`, [s.id])).rows[0]!.n;
    if (h >= MSG_HORA_NEG) return E2(`Ya mandaste ${MSG_HORA_NEG} mensajes en la última hora. Espera un rato.`, `You already sent ${MSG_HORA_NEG} messages in the last hour. Wait a while.`);
    const d = (await c.query<{ n: number }>(`select count(*)::int as n from admin_messages where target_kind = 'business' and target_id = $1 and at > now() - interval '1 day'`, [b.id])).rows[0]!.n;
    if (d >= MSG_DIA_NEG) return E2(`A este negocio ya le llegaron ${MSG_DIA_NEG} mensajes del equipo hoy. Espera a mañana.`, `This business already received ${MSG_DIA_NEG} messages from the team today. Wait until tomorrow.`);
    await c.query(`insert into admin_messages (target_kind, target_id, user_id, city_id, channel, body, reason, by_staff) values ('business', $1, null, $2, $3, $4, $5, $6)`, [b.id, b.city_id, canal, t, m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.mensaje", targetKind: "business", targetId: b.id, city: b.city_id, after: { canal: canal === "sms" ? "SMS" : "App", mensaje: t.slice(0, 120) }, reason: m });
    dueno = o.uid;
    return null;
  }, canal === "sms" ? E2("Mensaje enviado al dueño por SMS (y en su campana). Quedó en la auditoría.", "Message sent to the owner by SMS (and in their bell). It is in the audit log.") : E2("Mensaje enviado al dueño en su app. Quedó en la auditoría.", "Message sent to the owner in their app. It is in the audit log."));
  if (r.ok && dueno) await avisar(dueno, canal === "sms" ? "biz_msg_equipo_sms" : "biz_msg_equipo", { texto: t, texto_en: t }, { href: `/panel/${id}`, ref: ["admin_message", id] });
  return r;
}
/* 9n-7 · «Invitar a reclamar»: un SMS (reclamar_invita, 0157) al teléfono de un negocio SIN dueño con el enlace a /recuperar/{id}. neg:editar, con motivo y
   auditoría; una vez cada 30 días por negocio (la auditoría lo cuenta). Sale por avisarTelefono (STOP, horas de silencio, modo pruebas en el sandbox). */
export async function invitarReclamar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let envio: { tel: string; nombre: string; ciudad: string } | null = null;
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ owner: string | null; phone: string | null }>(`select owner_user_id::text as owner, phone from businesses where id = $1`, [b.id])).rows[0];
    if (x?.owner) return E2("Este negocio ya tiene dueño.", "This business already has an owner.");
    const tel = normalizarTelefono(x?.phone ?? "");
    if (!tel) return E2("Este negocio no tiene un teléfono de EE. UU. en su página.", "This business has no US phone number on its page.");
    // 10 dic · La invitación es un SMS de promoción (0320): con «SMS de promoción» apagado no saldría (lo corta lib/sms). Se dice antes de anotarla.
    if ((await c.query<{ v: boolean }>(`select sms_promo_cortado('reclamar_invita') as v`)).rows[0]?.v !== false) return E2("Los SMS de promoción están apagados (Sistema › Configuración › Avisos y canales): la invitación no saldría. No se anotó nada.", "Promotional texts are off (System › Configuration › Notifications and channels): the invitation would not go out. Nothing was recorded.");
    if ((await c.query(`select 1 from audit_entries where action = 'negocio.invitar_reclamar' and target_id = $1 and at > now() - interval '30 days'`, [b.id])).rowCount) return E2("Ya se le invitó en los últimos 30 días.", "They were already invited in the last 30 days.");
    await auditar(c, { actor: s.id, action: "negocio.invitar_reclamar", targetKind: "business", targetId: b.id, city: b.city_id, after: { sms: `…${tel.slice(-4)}` }, reason: m });
    envio = { tel, nombre: b.name, ciudad: b.city_id };
    return null;
  }, E2("Invitación enviada por SMS al teléfono del negocio. Quedó en la auditoría.", "Invitation sent by SMS to the business’s phone. It is in the audit log."));
  const e = envio as { tel: string; nombre: string; ciudad: string } | null;
  if (r.ok && e) {
    const base = (process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "");
    await avisarTelefono(e.tel, "reclamar_invita", { negocio: e.nombre, enlace: `${base}/recuperar/${id}` }, { ref: ["business", id], city: e.ciudad });
  }
  return r;
}
const licVencida = (local: boolean) => motivoLic("vencida", local)!; // la que da una autoridad local no nombra un registro oficial
const LIC_RETIRADA = { es: "El equipo de To'Latino la retiró y ya no sale en tu página.", en: "The To'Latino team withdrew it and it no longer shows on your page." };
const LIC_EST: Record<string, string> = { review: "en revisión", valid: "verificada", expired: "vencida", not_found: "no se pudo verificar", revoked: "retirada por To'Latino" };
const ESTADO_L: Record<string, string> = { active: "visible", hidden: "oculto", suspended: "suspendido", closed: "cerrado", temp_closed: "cerrado temporal", draft: "borrador" };

/* S-46 · Lo que pasaría al ocultarlo, suspenderlo o cerrarlo por seguridad, antes de confirmar: a cuántas personas y cuánto se devuelve. */
export async function previoFrenar(id: string, miembro: string | null = null): Promise<import("@/lib/frenar-negocio").PrevioNeg | "permiso" | null> {
  const s = await staff();
  if (!s) return null;
  if (!s.puede("neg", "retirar")) return "permiso"; // desde Colas: se dice quién lo hace, sin sacar a la persona de su caso
  return ID.test(String(id)) && (miembro === null || UUID.test(String(miembro))) ? (await import("@/lib/frenar-negocio")).previoNegocio(s, String(id), miembro) : null;
}
/* Lo que quedó sin resolver: el negocio recibe el aviso y quien lo cambió lee cuántas son. */
async function conAviso(id: string, r: ResAdm, L: Fuera[]): Promise<ResAdm> {
  if (!r.ok || !L.length) return r;
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = await avisarPorDecidir(id, L, `biz_por_decidir:${id}:${new Date().toISOString().slice(0, 16)}`);
  return { ...r, mensaje: `${r.mensaje ?? ""} ${E2(`Tiene ${n} ${n === 1 ? "reserva" : "reservas"} por delante: ya se le avisó para que decida.`, `It has ${n} upcoming ${n === 1 ? "booking" : "bookings"}: the business was told to decide.`)}`.trim() };
}
/* Suspender o cerrar con la decisión del equipo. El motivo interno no le llega al cliente: lee uno neutro. Lo que no se pudo (una ayuda abierta) queda en Hoy del negocio, y se dice. */
async function decidirVivas(id: string, que: "cancelar" | "igual", m: string, r: ResAdm, L: Fuera[]): Promise<ResAdm> {
  if (!r.ok || !L.length) return r;
  const s = await staff();
  if (!s) return conAviso(id, r, L);
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b), suyas = new Set(L.map((x) => x.clave));
  const city = (await db().query<{ c: string }>(`select city_id as c from businesses where id = $1`, [id])).rows[0]?.c ?? null;
  const aud: Auditar = (c, action, after) => auditar(c, { actor: s.id, action, targetKind: "business", targetId: id, city, after, reason: m });
  const van = (await porResolver(id)).filter((x) => suyas.has(x.clave) && salidasDe(x, true).includes(que));
  const H = await decidir(id, van.map((x) => ({ clave: x.clave, que })), "El negocio ya no puede atender esta reserva.", s.id, true, aud), bien = H.filter((h) => h.ok).length, mal = L.length - bien;
  const quedan = mal ? (await porResolver(id)).filter((x) => suyas.has(x.clave)) : [];
  if (quedan.length) await avisarPorDecidir(id, quedan, `biz_por_decidir:${id}:${new Date().toISOString().slice(0, 16)}`);
  const hecho = que === "cancelar" ? E2(`${bien} ${bien === 1 ? "reserva cancelada" : "reservas canceladas"} y avisadas.`, `${bien} ${bien === 1 ? "booking" : "bookings"} cancelled and notified.`) : E2(`${bien} ${bien === 1 ? "reserva se atiende" : "reservas se atienden"} igual.`, `${bien} ${bien === 1 ? "booking stays" : "bookings stay"} on.`);
  return { ...r, mensaje: `${r.mensaje ?? ""} ${hecho}${mal ? ` ${E2(`${mal} sin resolver: míralas en su panel.`, `${mal} not resolved: check them in its dashboard.`)}` : ""}`.trim() };
}
/* Cuántas reservas vivas dejaría sin resolver un cambio, para enseñarlo antes de confirmar. Solo cuenta (sin nombres). Pausar: el módulo; lo demás, todas. La misma cuenta se repite dentro de la
   transacción que guarda (`hacer`): `visto` es lo que se enseñó, no lo que la puerta devuelve como nuevo (lo que ya estaba por decidir no es nuevo). */
async function contarVivas(q: Pick<PoolClient, "query">, id: string, ciudades: string[], que: QueCambio, cual: string | null): Promise<number> {
  const kinds = que !== "pausar" ? ["appointment", "table", "visit"] : cual === "rsv" ? ["table"] : cual === "svc" || cual === "citas" ? ["appointment", "visit"] : [];
  return (await q.query<{ n: number }>(
    `select count(*)::int as n from operations o join businesses b on b.id = o.business_id where o.business_id = $1 and (cardinality($2::text[]) = 0 or b.city_id = any($2::text[])) and o.kind = any($3::text[]) and o.status in ('pending', 'change_proposed', 'confirmed')
        and coalesce(o.status_detail, '') in ('', 'seg') and o.scheduled_at > now() and not coalesce((o.details->>'emer')::boolean, false) and ($4::uuid is null or o.member_id = $4::uuid)`, [id, ciudades, kinds, que === "persona" ? cual : null])).rows[0]!.n;
}
export async function vivasDeCambio(id: string, que: QueCambio, cual: string | null = null): Promise<{ n: number } | null> {
  const s = await staff();
  if (!s?.puede("neg", "ver") || typeof id !== "string" || !ID.test(id)) return null;
  if (que === "persona" && !(typeof cual === "string" && UUID.test(cual))) return null;
  return { n: await contarVivas(db(), id, s.cities, que, cual) };
}

/* Ocultar · Suspender · Cerrar (neg:retirar; cerrar solo el rol Admin). Sale de búsquedas y de la categoría.
   Belleza, pieza A · `reservas.visto`: cuántas vio quien confirma. Al suspender o cerrar, el equipo decide ahí mismo (`reservas.que`): «cancelar» todas, con su devolución completa por la función de cada
   motor, o «igual» (se atienden). Sin decirlo, o al ocultar, quedan por decidir en el Hoy del negocio, que recibe el aviso. */
export async function cambiarEstado(id: string, estado: "hidden" | "suspended" | "closed", motivo: string, causa: string | null = null, reservas: { visto?: number | null; que?: "cancelar" | "igual" | null } = {}): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = causaOculto(causa), seguridad = k === "seguridad";
  if (!["hidden", "suspended", "closed"].includes(estado)) return no(E2("Ese estado no existe.", "That status does not exist."));
  if (!k) return no(FALTA_CAUSA(E2));
  let nombre = "", razon = "";
  if (estado === "closed") { const s = await staff(); if (s?.role !== "admin") return no(E2("Solo un Admin cierra negocios.", "Only an Admin closes businesses.")); }
  const pv = seguridad ? await previoFrenar(id) : null, previo = pv === "permiso" ? null : pv;
  // Por seguridad, lo que hay por delante se cancela con su devolución (frenar-negocio): no se decide aquí.
  const V: Vivas = { visto: reservas?.visto ?? null, dentro: [], que: estado === "hidden" ? "ocultar" : estado === "suspended" ? "suspender" : "cerrar" }, que = estado !== "hidden" && !seguridad && (reservas?.que === "cancelar" || reservas?.que === "igual") ? reservas.que : null;
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    // S-46 · Uno que ya no se ve por otra cosa puede pasar a seguridad sin volver a mostrarse; al revés, no.
    const pasa = seguridad && b.status === estado && (await c.query<{ k: string | null }>(`select hidden_cause as k from businesses where id = $1`, [b.id])).rows[0]?.k !== "seguridad";
    if (b.status !== "active" && !pasa) return E2("El negocio ya no está activo. Restáuralo primero.", "The business is no longer active. Restore it first.");
    // Decisión IY · Por seguridad, sus pagos quedan congelados en esta misma transacción; lo que se cancela y se devuelve va al guardar.
    if (seguridad) await (await import("@/lib/frenar-negocio")).frenarNegocio(c, { negocio: b.id, ciudad: b.city_id, staff: s.id, motivo: m });
    nombre = b.name; razon = m;
    await ponerAcceso(c, { equipo: s.id }); // el estado mueve la pausa de sus pagos (0700), y esa cuenta solo la cambia el equipo o el sistema
    await c.query(`update businesses set status = $2, status_reason = $3, status_at = now(), status_by = $4, hidden_cause = $5, updated_at = now() where id = $1`, [b.id, estado, m, s.id, k]);
    await auditar(c, { actor: s.id, action: estado === "hidden" ? "negocio.ocultar" : estado === "suspended" ? "negocio.suspender" : "negocio.cerrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: ESTADO_L[b.status] }, after: { estado: ESTADO_L[estado], causa: k, ...(seguridad ? { pagos: "congelados", ...(previo ? { personas: previo.personas, por_devolver: previo.devuelve, por_soltar: previo.suelta } : {}) } : {}) }, reason: m });
    return null;
  }, seguridad ? E2("Frenado por seguridad. Lo que no se había recibido se cancela con su devolución completa y sus pagos quedan congelados: el caso está en Colas.", "Stopped for safety. What had not been received is cancelled with a full refund and its payouts are frozen: the case is in Queues.") : estado === "hidden" ? E2("Oculto. El dueño ve el motivo en su panel.", "Hidden. The owner sees the reason in their dashboard.") : estado === "suspended" ? E2("Suspendido. El dueño ve el motivo en su panel.", "Suspended. The owner sees the reason in their panel.") : E2("Cerrado. Se puede reabrir.", "Closed. It can be reopened."), false, V);
  if (r.ok) await (await import("@/lib/video-archivo")).conciliarNegocio(id); // S-47 · su video sale con él y vuelve con él
  // Decisión DE · Con el estado ya guardado: los pagos al banco quedan en pausa (suspendido) y lo que nadie había aceptado se cancela. Lo que falte lo termina el barrido.
  if (r.ok && seguridad) await (await import("@/lib/frenar-negocio")).despuesDeFrenar(id, nombre);
  else if (r.ok && estado !== "hidden") {
    if (estado === "suspended") await (await import("@/lib/pagos-banco")).pausaPorEstado(id).catch((e) => console.error(`[suspender] los pagos de ${id}: los retoma el barrido`, e));
    await (await import("@/lib/partes-cierre")).cerrarLoNoAceptado({ negocio: id }).catch((e) => console.error(`[suspender] lo no aceptado de ${id}: lo retoma el barrido`, e));
  }
  return seguridad ? r : que ? decidirVivas(id, que, motivoOk(motivo), r, V.dentro) : conAviso(id, r, V.dentro);
}

/* DO-3 (Doctores; decisión 6 del fundador) · Suspender por la licencia o por la seguridad de los pacientes (neg:retirar): además de salir de todo, sus citas por venir se cancelan en el
   mismo paso y se avisa primero a quien va antes, sin decirle el motivo (lib/salud-parada.ts). También a uno que ya estaba oculto o suspendido. */
export async function suspenderSalud(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const P = await import("@/lib/salud-parada");
  let n = 0;
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ cat: string; ya: boolean }>(`select category_id as cat, safety_stop_at is not null as ya from businesses where id = $1`, [b.id])).rows[0];
    if (x?.cat !== "NEG-SALUD") return E2("Esto es solo para Doctores.", "This is only for Doctors.");
    if (x.ya) return E2("Ya está suspendido por licencia o seguridad.", "It is already suspended over its license or safety.");
    if (!["active", "temp_closed", "hidden", "suspended"].includes(b.status)) return E2("El negocio ya no está activo.", "The business is no longer active.");
    await ponerAcceso(c, { equipo: s.id }); // como cambiarEstado
    await c.query(`update businesses set status = 'suspended', safety_stop_at = now(), status_reason = $2, status_at = now(), status_by = $3, updated_at = now() where id = $1`, [b.id, m, s.id]);
    n = await P.pararCitas(c, b.id, s.id);
    await auditar(c, { actor: s.id, action: "negocio.suspender_seguridad", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: ESTADO_L[b.status] ?? b.status }, after: { estado: "suspendido por licencia o seguridad", citas_canceladas: n }, reason: m });
    return null;
  }, "", false, { dentro: [] }); // por la puerta: toma los candados de sus citas antes que el negocio
  if (!r.ok) return r;
  if (n) await P.avisarParadas(id).catch(() => undefined); // lo que no salga lo repite el barrido
  return { ok: true, mensaje: n ? E2(`Suspendido. ${n === 1 ? "Se canceló 1 cita y se le avisa a la persona" : `Se cancelaron ${n} citas y se les avisa a las personas`}, sin decir por qué. Quien va hoy y no lo abra en ${P.LLAMAR_MIN} minutos sale en Colas para llamarle.`, `Suspended. ${n === 1 ? "1 appointment was cancelled and the person is being told" : `${n} appointments were cancelled and people are being told`}, without saying why. Anyone booked today who does not open it in ${P.LLAMAR_MIN} minutes shows up in Queues to be called.`)
    : E2("Suspendido. No tenía citas por venir.", "Suspended. It had no upcoming appointments.") };
}
/* Colas › «Avisar por teléfono»: quien ya le habló lo dice, con su nota. Pide lo mismo que decidir en Colas, en su ciudad. */
export async function paradaLlamada(caso: string, numero: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("colas", "aprobar"), m = motivoOk(motivo);
  if (m.length < 4) return no(E2("Escribe qué pasó.", "Write what happened."));
  if (!(await import("@/lib/admin-colas")).colasVisibles(s).includes("sop")) return no(E2("Tu rol no ve esta cola.", "Your role cannot see this queue."));
  const { marcarLlamada } = await import("@/lib/salud-parada");
  const mal = await tx(async (c) => {
    const q = (await c.query<{ biz: string; city: string }>(`select business_id as biz, city_id as city from queue_items where id = $1::bigint and queue = 'sop' and subject_kind = 'business' and status = 'open' and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [String(caso), s.cities])).rows[0];
    if (!q) return E2("Ese caso ya no está.", "That case is gone.");
    if (await esSuNegocio(c, s.id, q.biz)) return E2("Este negocio es tuyo: lo hace otra persona del equipo.", "This business is yours: another team member does it.");
    if (!(await marcarLlamada(c, q.biz, String(numero)))) return E2("Esa persona ya lo sabe.", "That person already knows.");
    await auditar(c, { actor: s.id, action: "cita.parada_llamada", targetKind: "case", targetId: String(caso), city: q.city, after: { cita: String(numero) }, reason: m });
    return null;
  });
  if (mal) return no(mal);
  revalidatePath("/admin/colas");
  return { ok: true, mensaje: E2("Guardado.", "Saved.") };
}

export async function restaurar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let suspendido = false, congelado = false;
  const p96: { x: Awaited<ReturnType<typeof import("@/lib/frenar").pausaAlRestaurar>> } = { x: null };
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    suspendido = b.status === "suspended";
    if (!["hidden", "suspended", "closed"].includes(b.status)) return E2("El negocio ya está activo.", "The business is already active.");
    await ponerAcceso(c, { equipo: s.id }); // como cambiarEstado
    const F = await import("@/lib/frenar"); p96.x = await F.pausaAlRestaurar(c, s, b.id, E2); // S-96
    await c.query(`update businesses set status = 'active', status_reason = null, status_at = now(), status_by = $2, updated_at = now() where id = $1`, [b.id, s.id]);
    congelado = (await c.query<{ x: boolean }>(`select pagos_congelados($1) as x`, [b.id])).rows[0]!.x;
    await auditar(c, { actor: s.id, action: "negocio.restaurar", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: ESTADO_L[b.status] }, after: { estado: "visible", ...(congelado ? { pagos: "siguen congelados" } : {}), ...(p96.x ? { ...(congelado ? {} : { pagos: "siguen en pausa" }), ...F.loQueFaltaba(p96.x.debe) } : {}) }, reason: m });
    return null;
  }, E2("Restaurado.", "Restored."));
  if (r.ok) await (await import("@/lib/video-archivo")).conciliarNegocio(id); // S-47 · su video sale con él y vuelve con él
  if (r.ok && suspendido) {
    const p = await (await import("@/lib/pagos-banco")).pausaPorEstado(id).catch((e) => { console.error(`[restaurar] los pagos de ${id}: los retoma el barrido`, e); return null; });
    if (p96.x) return { ok: true, mensaje: `${E2("Restaurado.", "Restored.")} ${p96.x.frase} ${E2("Sus pagos al banco siguen en pausa: se reanudan en Dinero cuando terminen.", "Its bank payouts stay paused: resume them from Money once they finish.")}` };
    if (p?.pausados && !congelado) return { ok: true, mensaje: E2("Restaurado. Sus pagos al banco siguen en pausa por otra causa: se sueltan aparte, desde Dinero o desde su caso en Colas.", "Restored. Its bank payouts stay paused for another reason: they are released separately, from Money or from their case in Queues.") };
  }
  if (r.ok && congelado) return { ok: true, mensaje: E2("Restaurado. Sus pagos siguen congelados por seguridad: se sueltan aparte, desde Dinero o desde su caso en Colas.", "Restored. Its payouts stay frozen for safety: they are released separately, from Money or from their case in Queues.") };
  return r;
}

/* Cierre temporal por To'Latino: 1, 3, 7 o 14 días. La ficha dice «Cerrado temporalmente»; vuelve sola. */
export async function cierreTemporal(id: string, dias: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (![1, 3, 7, 14].includes(Number(dias))) return no(E2("Elige por cuántos días.", "Pick for how many days."));
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (b.status !== "active") return E2("Solo se cierra temporalmente un negocio activo.", "Only an active business is closed temporarily.");
    await c.query(`update businesses set temp_closed_until = now() + make_interval(days => $2), temp_closed_reason = $3, temp_closed_by = $4, updated_at = now() where id = $1`, [b.id, Number(dias), m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.cierre_temporal", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: "abierto" }, after: { estado: `cerrado temporal ${dias} d` }, reason: m });
    await recalcularFiltrosFe(c, b.id); // solo actúa en Iglesias: su tarjeta dice la ayuda y el servicio de hoy
    return null;
  }, E2("Cerrado temporalmente. El dueño ve el motivo en su panel.", "Temporarily closed. The owner sees the reason in their panel."), false, { dentro: [] });
  if (!r.ok) return r;
  // CIT-3 · Lo que tenía dentro de esos días: nada se cancela solo; el negocio recibe un aviso y lo resuelve en Hoy, y quien lo cerró ve cuántas son.
  const n = await avisarCierreDentro(id, `biz_cierre_dentro:${id}:${new Date().toISOString().slice(0, 16)}`);
  return n ? { ...r, mensaje: E2(`Cerrado temporalmente. Tiene ${n} ${n === 1 ? "reserva" : "reservas"} en esos días: ya se le avisó para que las resuelva.`, `Temporarily closed. It has ${n} ${n === 1 ? "booking" : "bookings"} on those days: the business was told to sort them out.`) } : r;
}
export async function reabrir(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!b.temp_closed_until || new Date(b.temp_closed_until).getTime() <= Date.now()) return E2("No está cerrado temporalmente.", "It is not temporarily closed.");
    await c.query(`update businesses set temp_closed_until = null, temp_closed_reason = null, temp_closed_by = null, updated_at = now() where id = $1`, [b.id]);
    await auditar(c, { actor: s.id, action: "negocio.reabrir", targetKind: "business", targetId: b.id, city: b.city_id, before: { estado: "cerrado temporal" }, after: { estado: "abierto" }, reason: m });
    await recalcularFiltrosFe(c, b.id);
    return null;
  }, E2("Reabierto.", "Reopened."));
}

/* 23 dic (Seguridad · S-54) · El sello se da en UN solo sitio: su caso de la cola «Sello de verificación», con las tres comprobaciones (decidirSello, en
   acciones-colas.ts; la base lo exige: 1221). Desde el 360 se abre ese caso (o se va al que ya está abierto) y se quita el sello. */
export async function selloRevisar(id: string): Promise<ResAdm & { caso?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let caso = "";
  const r = await hacer(id, "editar", null, async (c, s, b) => {
    if (!colasVisibles(s).includes("sello")) return E2("Tu rol no ve la cola «Sello de verificación»: lo revisa otra persona del equipo.", "Your role can't see the “Verification seal” queue: someone else on the team reviews it.");
    const st = (await c.query<{ plan: string; verified: boolean }>(`select plan, verified from business_stats_cache where business_id = $1`, [b.id])).rows[0];
    if (b.status !== "active" || st?.plan !== "pro" || st.verified) return E2("El sello se da a negocios Pro activos sin sello.", "The seal is given to active Pro businesses without one.");
    const ya = (await c.query<{ id: string }>(`select q.id::text from queue_items q where q.business_id = $1 and q.queue = 'sello' and q.status = 'open' order by q.id desc limit 1`, [b.id])).rows[0];
    if (ya) { caso = ya.id; return null; }
    const v = (await c.query<{ id: string }>(`update verification_requests set status = 'review' where id = (select v.id from verification_requests v where v.business_id = $1 order by v.created_at desc, v.id desc limit 1) and status in ('info', 'review') returning id::text`, [b.id])).rows[0]
      ?? (await c.query<{ id: string }>(`insert into verification_requests (business_id, status, evidence) values ($1, 'review', '{"origen":"360"}'::jsonb) returning id::text`, [b.id])).rows[0]!;
    caso = (await c.query<{ id: string }>(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sello', 'verification_request', $1, $2, $3) returning id::text`, [v.id, b.id, b.city_id])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "negocio.sello.revisar", targetKind: "business", targetId: b.id, city: b.city_id, before: { sello: "sin sello" }, after: { sello: "en revisión" } });
    return null;
  }, E2("Marca las tres comprobaciones para dar el sello.", "Check the three items to give the seal."), true);
  return r.ok ? { ...r, caso } : r;
}
export async function selloQuitar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const st = (await c.query<{ verified: boolean }>(`select verified from business_stats_cache where business_id = $1`, [b.id])).rows[0];
    if (!st?.verified) return E2("Este negocio no tiene el sello.", "This business does not have the seal.");
    await c.query(`insert into verification_requests (business_id, status, note, reviewed_by, decided_at, evidence) values ($1, 'revoked', $2, $3, now(), '{"origen":"360"}'::jsonb)`, [b.id, m, s.id]);
    await c.query(`update queue_items set status = 'decided', decision = 'no', reason = $2, decided_by = $3, decided_at = now() where business_id = $1 and queue = 'sello' and status = 'open'`, [b.id, m, s.id]);
    await c.query(`update verification_requests set status = 'canceled' where business_id = $1 and status in ('review', 'info') `, [b.id]);
    await c.query(`update business_stats_cache set verified = false, updated_at = now() where business_id = $1`, [b.id]);
    await auditar(c, { actor: s.id, action: "negocio.sello.quitar", targetKind: "business", targetId: b.id, city: b.city_id, before: { sello: "verificado" }, after: { sello: "sin sello" }, reason: m });
    return null;
  }, E2("Sello retirado.", "Seal removed."));
}

/* Editar en nombre del negocio: nombre, Quiénes somos, teléfono, dirección. Queda la marca «EDITADO POR TO'LATINO»
   (el dueño la ve en su panel) hasta que el dueño vuelva a editar ese campo. */
const CAMPOS = { name: "Nombre", about: "Quiénes somos", phone: "Teléfono", address: "Dirección" } as const;
export async function editarCampo(id: string, campo: keyof typeof CAMPOS, valor: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!(campo in CAMPOS)) return no(E2("Ese campo no se edita aquí.", "That field is not edited here."));
  const v = typeof valor === "string" ? valor.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "";
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    let antes: unknown, despues: unknown;
    if (campo === "name" || campo === "about") { // Br-2 · Bienes Raíces: vivienda justa también cuando lo escribe el equipo
      const cat = (await c.query<{ k: string | null }>(`select category_id as k from businesses where id = $1`, [b.id])).rows[0]?.k;
      const vj = await (await import("@/lib/vivienda-textos")).frenoViviendaDe(cat, [v]);
      if (vj) return E2(vj.es, vj.en);
    }
    if (campo === "name") {
      if (v.length < 2 || v.length > 80) return E2("El nombre va de 2 a 80 letras.", "The name has 2 to 80 letters.");
      antes = b.name; despues = v;
      await c.query(`update businesses set name = $2 where id = $1`, [b.id, v]);
    } else if (campo === "about") {
      if (v.length > 300) return E2("Máximo 300 letras.", "Maximum 300 letters.");
      const a = (await c.query<{ about: { es: string; en: string } | null }>(`select about from businesses where id = $1`, [b.id])).rows[0]?.about ?? null;
      antes = a?.es ?? ""; despues = v;
      await c.query(`update businesses set about = $2::jsonb where id = $1`, [b.id, v ? JSON.stringify({ es: v, en: a?.en ?? "" }) : null]);
    } else if (campo === "phone") {
      const t = normalizarTelefono(v);
      if (!t) return E2("Revisa el teléfono (10 dígitos).", "Check the phone number (10 digits).");
      antes = (await c.query<{ phone: string | null }>(`select phone from businesses where id = $1`, [b.id])).rows[0]?.phone; despues = t;
      await c.query(`update businesses set phone = $2 where id = $1`, [b.id, t]);
    } else {
      if (v.length < 5 || v.length > 160) return E2("Revisa la dirección.", "Check the address.");
      // H-3 y S-118 · Quien trabaja desde su casa o solo va a domicilio no tiene calle guardada: escribirla aquí se la enseñaría a quien reserva. Guardián puntoBaseNuncaExacto.
      const casa = (await c.query<{ casa: boolean }>(`select category_id in ('NEG-AUTO', 'NEG-HOGAR') and works_from_home or operation = 'casa' as casa from businesses where id = $1`, [b.id])).rows[0]?.casa;
      if (casa) return E2("No tiene local: su calle no se guarda. El negocio cambia su punto base en su panel.", "They have no shop: their street isn’t saved. The business changes its home base in its dashboard.");
      antes = (await c.query<{ address: string | null }>(`select address from businesses where id = $1`, [b.id])).rows[0]?.address; despues = v;
      await c.query(`update businesses set address = $2 where id = $1`, [b.id, v]);
    }
    await c.query(`update businesses set admin_edits = admin_edits || jsonb_build_object($2::text, jsonb_build_object('at', now(), 'by', $3::text)), updated_at = now() where id = $1`, [b.id, campo, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.editar", targetKind: "business", targetId: b.id, city: b.city_id, before: { [campo]: antes }, after: { [campo]: despues }, reason: m });
    return null;
  }, E2("Guardado. El dueño lo ve en su panel.", "Saved. The owner sees it in their panel."));
}

/* 24 dic (docs/diseno/plan/comida-en-casa.md) · Dónde cocina un negocio de Comida. El dueño lo declara al registrarse y no lo cambia solo: de ahí salen el permiso de comida casera
   (0859) y que su dirección no se vea. Lo corrige el equipo, con motivo, cuando se muda o lo dijo mal.
   S-118 · «En un local» no enseña nada por sí solo: queda por confirmar, y es el dueño quien dice en su panel cuál es la dirección del local y que puede verse
   (acciones-direccion.ts › direccionGuardar con «local»). Hasta entonces sigue como cocina de casa: su calle no sale y su permiso se pide. Guardián aDomicilioSinCalle. */
export async function cocinaCambiar(id: string, donde: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (donde !== "casa" && donde !== "local") return no(E2("Elige dónde cocina.", "Choose where they cook."));
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const r = donde === "casa"
      ? await c.query(`update businesses set works_from_home = true, admin_edits = admin_edits || jsonb_build_object('cocina', jsonb_build_object('at', now(), 'by', $2::text)), updated_at = now()
                        where id = $1 and category_id = 'NEG-FOOD' and (not works_from_home or admin_edits->'cocina' ? 'espera')`, [b.id, s.id])
      : await c.query(`update businesses set admin_edits = admin_edits || jsonb_build_object('cocina', jsonb_build_object('at', now(), 'by', $2::text, 'espera', true)), updated_at = now()
                        where id = $1 and category_id = 'NEG-FOOD' and works_from_home and not coalesce(admin_edits->'cocina' ? 'espera', false)`, [b.id, s.id]);
    if (!r.rowCount) return E2("No cambió nada: ya estaba así o no es un negocio de Comida.", "Nothing changed: it was already set that way or it is not a Food business.");
    await auditar(c, { actor: s.id, action: "negocio.cocina", targetKind: "business", targetId: b.id, city: b.city_id, before: { cocina: donde === "casa" ? "local" : "casa" }, after: { cocina: donde === "casa" ? "casa" : "local, por confirmar" }, reason: m });
    return null;
  }, donde === "local" ? E2("Guardado. El dueño confirma en su panel la dirección del local; hasta entonces su calle no se ve.", "Saved. The owner confirms the shop’s address in their dashboard; until then their street stays hidden.")
    : E2("Guardado. Su calle no se ve y se le pide el permiso de comida casera.", "Saved. Their street is hidden and the homemade food permit is required."));
  // El dueño lo sabe en el momento, y si le toca confirmar, el aviso abre esa pantalla.
  if (r.ok) await avisarNegocio(id, "biz_msg_equipo", donde === "local"
    ? { texto: "Anotamos que ahora cocinas en un local. Confirma su dirección para que salga en tu página; mientras tanto, tu calle no se ve.", texto_en: "We noted that you now cook in a commercial space. Confirm its address so it shows on your page; until then, your street stays hidden." }
    : { texto: "Anotamos que cocinas en tu casa: tu dirección ya no se ve en tu página y hace falta tu permiso de comida casera.", texto_en: "We noted that you cook at home: your address no longer shows on your page and your homemade food permit is required." },
    { href: donde === "local" ? `/panel/${id}/pagina/dir` : `/panel/${id}`, ref: ["business", id] });
  return r;
}

/* A6 · Cambiar las especialidades (subcategorías) de un negocio: la lista ordenada (la primera es la principal y da el rótulo). La regla vive en
   lib/especialidades.ts (de su categoría, encendidas, sin repetir, de 1 al tope). Los servicios ligados a una que se quita NO se tocan. El buscador
   se actualiza solo (el trigger del documento de búsqueda corre en este mismo update). */
export async function especialidadesCambiar(id: string, subs: string[], motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const EP = await import("@/lib/equipo-permisos");
  let avisos: Awaited<ReturnType<typeof EP.quitarProfesional>> = [];
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ cat: string; subs: string[] }>(`select category_id as cat, subcategory_ids as subs from businesses where id = $1`, [b.id])).rows[0]!;
    const v = await validarEspecialidades(c, x.cat, subs, x.subs);
    if (!v.ok) return E2(v.es, v.en);
    if (v.ids.join(",") === x.subs.join(",")) return E2("Ya tiene esas especialidades en ese orden.", "It already has those specialties in that order.");
    const nombres = async (ids: string[]) => ids.length ? (await c.query<{ n: string }>(`select string_agg(s.name->>'es', ' · ' order by array_position($1::text[], s.id)) as n from subcategories s where s.id = any($1::text[])`, [ids])).rows[0]!.n : "";
    const antes = await nombres(x.subs), despues = await nombres(v.ids);
    await c.query(`update businesses set subcategory_ids = $2::text[], admin_edits = admin_edits || jsonb_build_object('subcategory_ids', jsonb_build_object('at', now(), 'by', $3::text)) where id = $1`, [b.id, v.ids, s.id]);
    await (await import("@/lib/tipo-cambio")).marcarDerivados(c, b.id); // su tipo sale de sus subcategorías: el barrido rehace su tarjeta y sus filtros (hallazgo C)
    await auditar(c, { actor: s.id, action: "negocio.especialidades", targetKind: "business", targetId: b.id, city: b.city_id, before: { especialidades: antes, ids: x.subs }, after: { especialidades: despues, ids: v.ids }, reason: m });
    avisos = await EP.quitarProfesional(c, b.id); // JT · si con estas especialidades «Profesional» no se da, quien lo tenía lo pierde ahora
    return null;
  }, E2("Guardado. La página y Buscar la usan en menos de un minuto.", "Saved. The page and Search use it in under a minute."), false, null, (c) => EP.candadoEquipo(c, id));
  if (r.ok && avisos.length) { const { avisar } = await import("@/lib/avisos"); for (const a of avisos) await avisar(a.uid, a.tpl, a.vars, { href: a.href, ref: a.ref }).catch(() => undefined); }
  return r;
}

/* Fotos: quitar (también la única visible: el equipo saca una que no debe estar) o restaurar una que quitó el equipo. Con el negocio bloqueado (hacer):
   al quedar en cero, un aviso al dueño con el motivo y «sube otra», después del commit. */
export async function foto(id: string, mediaId: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return no(E2("Esa foto no existe.", "That photo does not exist."));
  let sinFotos: { negocio: string; motivo: string } | null = null;
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    if (quitar) {
      const r = await c.query(`update media set status = 'removed', removed_reason = 'admin', removed_note = $3, removed_by = $4, removed_at = now() where id = $2::uuid and owner_kind = 'business' and owner_id = $1 and status = 'visible'`, [b.id, mediaId, m, s.id]);
      if (!r.rowCount && !((await c.query(`select 1 from media where id = $2::uuid and owner_kind = 'business' and owner_id = $1`, [b.id, mediaId])).rowCount && (await otraCausa(c, "media", mediaId, m)))) return E2("Esa foto no existe.", "That photo does not exist.");
    } else {
      const dr = await noVuelve(c, "media", mediaId, E2); // 24 dic · lo retiene un aviso de derechos de autor
      if (dr) return dr;
      // 30 nov (revisiones de Fable de 8f52880 y 377d59e) · La vuelve devolverQuitada (lib/fotos-revision-copia.ts): toma la fila con su predicado completo
      // (de este negocio, quitada por el equipo) y solo entonces mira que su maestra esté (o vuelve de su copia de revisión) y que la revisión automática no
      // la tenga oculta ni rechazada; si no, no la devuelve y dice por qué. «rechazada» (tercera revisión de Fable, de efc63cf, 2): lo bloquea una fila ya
      // purgada u otra foto con el mismo contenido, sin caso en Medios marcados ni apelación de esta: se pide otra foto. «en_revision»: otra foto con ese
      // contenido está oculta ahora por reportes (temporal).
      const v = await devolverQuitada(c, { id: mediaId, negocio: b.id });
      if (v === "no_esta") return E2("Esa foto no se puede restaurar.", "That photo can’t be restored.");
      if (v === "oculta" || v === "rechazada" || v === "en_revision" || v === "sin_maestra") {
        const lang = await (await import("@/lib/idioma")).idioma(), E2 = (a: string, b: string) => dosIdiomas(!(lang === "en"), a, b);
        return textoVuelta(v, E2);
      }
    }
    await c.query(`update business_stats_cache set photo_count = (select count(*) from media where owner_kind = 'business' and owner_id = $1 and status = 'visible'), updated_at = now() where business_id = $1`, [b.id]);
    if (quitar && !(await c.query(`select 1 from media where owner_kind = 'business' and owner_id = $1 and status = 'visible' limit 1`, [b.id])).rowCount) sinFotos = { negocio: b.name, motivo: m };
    await auditar(c, { actor: s.id, action: quitar ? "negocio.foto.quitar" : "negocio.foto.restaurar", targetKind: "business", targetId: b.id, city: b.city_id, before: { foto: quitar ? "visible" : "quitada", media: mediaId }, after: { foto: quitar ? "quitada" : "visible", media: mediaId }, reason: m });
    return null;
  }, quitar ? E2("Quitada. El dueño ve el motivo en su panel.", "Removed. The owner sees the reason in their dashboard.") : E2("La foto se ve otra vez.", "The photo shows again."));
  const v = sinFotos as { negocio: string; motivo: string } | null;
  if (res.ok && v) await avisarNegocio(id, "biz_sin_fotos", { negocio: v.negocio, motivo: v.motivo.replace(/[\s.]+$/, "") }, { href: `/panel/${id}/pagina/fotos`, ref: ["business", id] }).catch(() => undefined);
  return res;
}

/* Staff: quitar de la página o volver a mostrar a una persona (sigue en el equipo del negocio). */
export async function staffPagina(id: string, memberId: string, quitar: boolean, motivo: string, causa: string | null = null, visto: number | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = quitar ? causaOculto(causa) : null;
  if (quitar && !k) return no(FALTA_CAUSA(E2));
  if (typeof memberId !== "string" || !UUID.test(memberId)) return no(E2("Esa persona no existe.", "That person does not exist."));
  let razon = "";
  const pv = k === "seguridad" ? await previoFrenar(id, memberId) : null, previo = pv === "permiso" ? null : pv;
  const V: Vivas = { visto, dentro: [], que: "persona", cual: memberId };
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    razon = m;
    const r = await c.query(
      `update business_members set hidden_by_admin = case when $3 then now() else null end, hidden_reason = case when $3 then $4 else null end, hidden_cause = $5, updated_at = now()
        where id = $2::uuid and business_id = $1 and status = 'active' and kind <> 'owner' and ((hidden_by_admin is null) = $3 or $5 = 'seguridad' and hidden_cause is distinct from 'seguridad')`, [b.id, memberId, quitar, m, k]);
    if (!r.rowCount) return E2("Esa persona ya no está en el equipo, o ya quedó como pides. Actualiza la pantalla.", "That person is no longer on the team, or is already how you want it. Refresh the screen.");
    await auditar(c, { actor: s.id, action: quitar ? "negocio.staff.quitar" : "negocio.staff.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { persona: memberId, sale: quitar }, after: { persona: memberId, sale: !quitar, ...(k ? { causa: k } : {}), ...(k === "seguridad" ? { pagos: "congelados", ...(previo ? { personas: previo.personas, por_devolver: previo.devuelve, por_soltar: previo.suelta } : {}) } : {}) }, reason: m });
    if (k === "seguridad") await (await import("@/lib/frenar-negocio")).frenarPersona(c, { negocio: b.id, ciudad: b.city_id, miembro: memberId, staff: s.id });
    return null;
  }, k === "seguridad" ? E2("Quitada por seguridad. Sus citas por hacer se cancelan con su devolución completa y su cuenta de cobro queda congelada: el caso está en Colas.", "Removed for safety. Their upcoming appointments are cancelled with a full refund and their payout account is frozen: the case is in Queues.") : quitar ? E2("Quitada de la página. El dueño ve el motivo en su panel.", "Removed from the page. The owner sees the reason in their panel.") : E2("Se ve otra vez en la ficha.", "It shows again on the listing."), false, V);
  if (res.ok && k === "seguridad") await (await import("@/lib/frenar-negocio")).despuesDeFrenarPersona(id, memberId);
  return k === "seguridad" ? res : conAviso(id, res, V.dentro);
}

/* Nota interna (solo el equipo; el negocio nunca la ve). */
export async function nota(id: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return hacer(id, "editar", texto, async (c, s, b, m) => {
    await c.query(`insert into admin_notes (target_kind, target_id, city_id, text, by_staff) values ('business', $1, $2, $3, $4)`, [b.id, b.city_id, m, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.nota", targetKind: "business", targetId: b.id, city: b.city_id, after: { nota: "nota interna" } });
    return null;
  }, E2("Nota guardada.", "Note saved."));
}

/* Licencia desde el 360 › Lo que vende: la misma decisión que la cola Licencias (cierra su caso abierto). */
/* Verificar, «no se pudo», marcar vencida o retirar (4eb: una licencia ya verificada también se vence o se retira, con motivo). El
   «con licencia» de la tarjeta y del filtro cae en la misma transacción (licencias_refrescar). */
export async function licencia(id: string, licId: string, accion: "valid" | "not_found" | "expired" | "revoked", motivo: string, visto?: string, vence?: string, sinVence?: boolean): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(licId)) || !["valid", "not_found", "expired", "revoked"].includes(accion)) return no(E2("Esa licencia no existe.", "That license does not exist."));
  // 1235 · Verificar pide hasta cuándo vale (MM/DD/AAAA), igual que en la cola; sin ella, solo un tipo que no vence o una que ya la tiene.
  const vTxt = accion === "valid" && typeof vence === "string" ? vence.trim() : "", otraVez = accion === "valid" && sinVence === true; // 1236 · otraVez: el documento no trae vencimiento; la fecha es la de volver a comprobarla
  let hasta = vTxt ? fechaIso(vTxt) : null;
  if (vTxt && !diaReal(hasta)) return no(E2("Escribe la fecha como MM/DD/AAAA.", "Type the date as MM/DD/YYYY."));
  let avisa: { nombre: string; titulo: { es: string; en: string }; local: boolean } | null = null;
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    const l = (await c.query<{ kind: string; status: string; titulo: string; ti: { es: string; en: string }; vencida: boolean; alcohol: boolean; local: boolean; visto: string; pasada: boolean; lejos: boolean; pide: boolean; tope: string; pasa_tope: boolean }>(
      `select l.kind, l.status, ${RECOMPROBAR_TOPE_SQL("l")}::text as tope, coalesce($3::date > ${RECOMPROBAR_TOPE_SQL("l")}, false) as pasa_tope, coalesce($3::date < fecha_en_ciudad(l.city_id, now()), false) as pasada, coalesce($3::date > fecha_en_ciudad(l.city_id, now()) + 3660, false) as lejos, l.expires_on is null and not k.no_vence as pide, coalesce(nullif(l.title, '{}'::jsonb), k.title)->>'es' as titulo, coalesce(nullif(l.title, '{}'::jsonb), k.title) as ti, coalesce(l.expires_on < fecha_en_ciudad(l.city_id, now()), false) as vencida, k.local_issuer as local, ${VISTO_LIC_SQL("l")} as visto, k.alcohol from licenses l join license_kinds k on k.key = l.kind where l.id = $1::bigint and l.business_id = $2 for update of l`, [licId, b.id, hasta])).rows[0];
    if (!l || l.status === "withdrawn") return E2("Esa licencia no existe.", "That license does not exist.");
    // 9al-7 · La licencia de licor (pa_plcb*) no se decide desde la ficha: Colas › Licencias (dos personas) o Alcohol › Revocar.
    if (l.alcohol) return E2("Es una licencia de licor: se verifica en Colas › Licencias con dos personas, o se revoca en la pestaña Alcohol.", "It’s a liquor license: it’s verified in Queues › Licenses by two people, or revoked in the Alcohol tab.");
    // 0690 · La que da una autoridad local se verifica donde están la guía, la dirección y la fecha: Colas › Licencias.
    if (accion === "valid" && l.local) return E2("Esta la da una autoridad local: verifícala en Colas › Licencias, donde están quién la da, la dirección y su fecha.", "A local authority issues this one: verify it in Queues › Licenses, where you have who issues it, the address and its date.");
    if (esInspeccion(l.kind)) return E2("Sale de la etiqueta de inspector: se verifica o se quita en la ficha del negocio, en «Lo que declara».", "It comes from the inspector label: verify it or remove it on the business profile, under “What it declares”."); // 0792
    if (otraVez && l.pasa_tope) return E2(LIC_TOPE.es, LIC_TOPE.en);
    if (otraVez && !hasta) hasta = l.tope;
    // CA-7a · Con su fecha pasada no se da por buena sin la nueva.
    if (accion === "valid" && l.vencida && !hasta) return E2("Su fecha ya pasó: escribe la nueva.", "Its date has passed: enter the new one.");
    if (accion === "valid" && l.pide && !hasta) return E2("Falta hasta cuándo vale: copia la fecha del registro oficial.", "It needs an expiration date: copy it from the official registry.");
    if (l.pasada) return E2("Esa fecha ya pasó: márcala vencida.", "That date has passed: mark it expired.");
    if (l.lejos) return E2("Revisa el año: la fecha queda demasiado lejos.", "Check the year: the date is too far away.");
    if (visto !== l.visto) return E2(LIC_CAMBIO.es, LIC_CAMBIO.en); // se decide sobre lo que se miró
    if ((accion === "expired" || accion === "revoked") && l.status !== "valid") return E2("Solo una licencia verificada se vence o se retira.", "Only a verified license expires or is withdrawn.");
    await c.query(
      `update licenses set status = $2, status_reason = $3, biz_reason = case $2 when 'not_found' then 'no_aparece' when 'expired' then 'vencida' end, expires_on = case when $2 = 'valid' then coalesce($5::date, expires_on) else expires_on end, fecha_dicha = case when $2 = 'valid' then null else fecha_dicha end, checked_at = now(), checked_by = $4, updated_at = now(),
              verified_at = case when $2 = 'valid' then now() else verified_at end, verified_by = case when $2 = 'valid' then $4 else verified_by end,
              recomprobar = case when $2 = 'valid' and $5::date is not null then ${otraVez ? "true" : "false"} else recomprobar end,
              next_review = case when $2 = 'valid' then least((now() + interval '3 months')::date, coalesce($5::date, expires_on)) else next_review end where id = $1::bigint`, [licId, accion, m, s.id, hasta]);
    await (await import("@/lib/escrito-a-mano")).revisarAbiertos(c, b.id); // 1146 · lo escrito a mano que la esperaba
    await c.query(`select licencias_refrescar($1)`, [b.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, b.id); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
    await recalcularFiltrosSP(c, b.id); // «El médico habla español» sale de las licencias verificadas del equipo
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where queue = 'lic' and subject_id = $1 and status = 'open'`, [String(licId), accion, m, s.id]);
    await auditar(c, { actor: s.id, action: accion === "valid" ? "licencia.verificar" : accion === "expired" ? "licencia.vencer" : accion === "revoked" ? "licencia.retirar" : "licencia.no_aparece", targetKind: "business", targetId: b.id, city: b.city_id, before: { licencia: l.titulo, estado: LIC_EST[l.status] ?? "en revisión" }, after: { licencia: l.titulo, estado: accion === "valid" ? "verificada" : "no se pudo verificar", ...(hasta ? (otraVez ? { se_vuelve_a_comprobar: hasta } : { vence: hasta }) : {}) }, reason: m });
    if (accion === "expired" || accion === "revoked") avisa = { nombre: b.name, titulo: l.ti, local: l.local };
    return null;
  }, accion === "valid" ? E2("Licencia verificada.", "License verified.") : accion === "expired" ? E2("Marcada vencida: su página lo dice.", "Marked expired: its page says so.") : accion === "revoked" ? E2("Licencia retirada: su página ya no dice «con licencia».", "License withdrawn: its page no longer says “licensed”.") : E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log."));
  // H-1b (P2) · El negocio lo sabe en cuanto se decide, igual que desde la cola (acciones-colas.ts decidirLicencia). La nota interna del equipo no va en el aviso.
  const av = avisa as { nombre: string; titulo: { es: string; en: string }; local: boolean } | null;
  if (r.ok && av) await avisarNegocio(id, "biz_licencia_no", { negocio: av.nombre, licencia: av.titulo, motivo: accion === "expired" ? licVencida(av.local) : LIC_RETIRADA }, { href: `/panel/${id}/pagina/lic`, ref: ["license", String(licId)] });
  return r;
}

/* S-46 · Dos pausas a la vez (lib/pausas.ts): con una revisión de «Posible estafa» abierta sobre el artículo, volver a mostrarlo se decide en su caso de Colas, y ocultarlo queda
   anotado para cuando termine. Al volver a mostrar uno que tenía otra pausa debajo, esa sigue. null: no hay otra; se hace como siempre. */
async function otraPausa(c: PoolClient, s: Staff, b: B, item: string, ocultar: boolean, m: string, k: string | null, E2: (a: string, b: string) => string): Promise<{ err?: string; nota?: string } | null> {
  const P = await import("@/lib/pausas"), rev = await P.enRevision(c, "item", item);
  if (rev && !ocultar) return { err: E2("Está en revisión por un reporte: se decide en Colas › Posible estafa.", "It is under review for a report: decide it in Queues › Possible scam.") };
  let queda: string | null = null;
  if (ocultar) {
    const d = await P.articuloDebajo(c, b.id, item, m, s.id, k);
    if (d === "no") return null;
    if (d === "ya") return { err: E2("Ya está oculto.", "It is already hidden.") };
  } else {
    if (!(await c.query(`select 1 from items where id = $1::bigint and business_id = $2 and hidden_prev is not null`, [item, b.id])).rowCount) return null;
    queda = await P.levantarArticulo(c, b.id, item);
  }
  await auditar(c, { actor: s.id, action: ocultar ? "articulo.pausa.debajo" : "articulo.pausa.levantar", targetKind: "business", targetId: b.id, city: b.city_id, before: { articulo: item, estado: "oculto" }, after: { estado: ocultar ? "oculto · sigue cuando termine la revisión" : `oculto · ${queda ?? ""}`, ...(k ? { causa: k } : {}) }, reason: m });
  return { nota: ocultar ? E2("Anotado. Ahora está fuera por una revisión; cuando termine, sigue oculto con tu motivo.", "Noted. It is off the page for a review now; when that ends, it stays hidden with your reason.") : E2(`Se levantó esta pausa, pero sigue oculto por otra: ${queda}`, `This pause was lifted, but it stays hidden for another reason: ${queda}`) };
}
/* Menú (Comida): ocultar o volver a mostrar un plato (neg:retirar). El dueño ve el motivo en su panel; el cliente
   deja de verlo en el menú. */
export async function platoOcultar(id: string, itemId: string, ocultar: boolean, motivo: string, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = ocultar ? causaOculto(causa) : null;
  if (ocultar && !k) return no(FALTA_CAUSA(E2));
  if (!/^\d{1,18}$/.test(String(itemId))) return no(E2("Ese plato no existe.", "That dish does not exist."));
  let nota = "";
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(`select name->>'es' as name, status from items where id = $1::bigint and business_id = $2 and removed_at is null for update`, [itemId, b.id])).rows[0];
    if (!it) return E2("Ese plato ya no está en el menú.", "That dish is no longer on the menu.");
    const otra = await otraPausa(c, s, b, String(itemId), ocultar, m, k, E2);
    if (otra) { nota = otra.nota ?? ""; return otra.err ?? null; }
    if ((it.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "item", String(itemId))))) return ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve en el menú.", "It already shows on the menu.");
    const dr = ocultar ? null : await noVuelve(c, "item", String(itemId), E2);
    if (dr) return dr;
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, hidden_cause = $6, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null, k]);
    await visitasDelAnuncio(c, b.id, itemId, ocultar, false); // S-40 · un servicio también puede tener visitas pedidas
    await (await import("@/lib/escrito-a-mano")).cerrarRevision(c, itemId, ocultar ? "no" : "ok", m); // 1146 · si esperaba en «Escrito a mano», ya se decidió aquí
    await auditar(c, { actor: s.id, action: ocultar ? "menu.plato.ocultar" : "menu.plato.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { plato: it.name, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible", ...(k ? { causa: k } : {}) }, reason: m });
    return null;
  }, ocultar ? `${E2("Plato oculto.", "Dish hidden.")} ${quienLoLee(E2, k)}` : E2("El plato se ve otra vez.", "The dish shows again."));
  if (r.ok && nota) return { ...r, mensaje: nota };
  if (r.ok) await avisarVisitasDelAnuncio(String(id));
  return r;
}

/* P-3 · Mercado de agricultores: ocultar o volver a mostrar un puesto o un producto suyo (neg:retirar), con motivo. Quien lo lleva ve el motivo; nadie más lo
   vuelve a mostrar. Lo apartado en un puesto oculto se cancela con aviso (lib/puestos.ts). */
const ocultarEnMercado = (x: { puesto: string } | { producto: string }, ocultar: boolean, es: boolean) => async (c: PoolClient, s: Staff, b: B, m: string): Promise<string | null> => {
  const E2 = (a: string, z: string) => dosIdiomas(es, a, z), P = await import("@/lib/puestos"), puesto = "puesto" in x;
  const o = await P.ocultarDelMercado(c, s.id, b.id, x, ocultar, m);
  if (!o) return E2("Eso ya no está en el mercado.", "That is no longer at the market.");
  if (o.suyo) return E2("Ese puesto lo llevas tú (o una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "You run that stand (or an account merged with yours does): another team member decides it.");
  if (o.estaba) return ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve en la página.", "It already shows on the page.");
  await auditar(c, { actor: s.id, action: `${puesto ? "puesto" : "puesto.producto"}.${ocultar ? "ocultar" : "mostrar"}`, targetKind: "business", targetId: b.id, city: b.city_id, before: { nombre: o.nombre, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
  return null;
};
const dichoMercado = (ocultar: boolean, es: boolean) => (ocultar ? dosIdiomas(es, "Oculto. Quien lo lleva ve el motivo.", "Hidden. Whoever runs it sees the reason.") : dosIdiomas(es, "Se ve otra vez.", "It shows again."));
export async function puestoOcultar(id: string, puesto: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", si = ocultar === true, x = { puesto: String(puesto ?? "") };
  const r = await hacer(id, "retirar", motivo, ocultarEnMercado(x, si, es), dichoMercado(si, es));
  if (r.ok && si) await (await import("@/lib/puestos")).cancelarOcultado(x.puesto);
  return r;
}
export async function puestoProductoOcultar(id: string, producto: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", si = ocultar === true;
  return hacer(id, "retirar", motivo, ocultarEnMercado({ producto: String(producto ?? "") }, si, es), dichoMercado(si, es));
}

/* Contenido · ocultar o restaurar una reseña con motivo (neg:retirar). Sale de la página y de las ★; el autor ve el motivo. */
export async function resenaOcultar(id: string, resena: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(resena))) return no(E2("Esa reseña no existe.", "That review does not exist."));
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const r = (await c.query<{ status: string; quien: string; autor: string }>(
      `select /* pantalla */ r.status, coalesce(u.first_name, 'Vecino') as quien, r.user_id::text as autor from reviews r join users u on u.id = r.user_id where r.id = $1::bigint and r.business_id = $2 and r.status <> 'removed' for update of r`, [resena, b.id])).rows[0];
    if (!r) return E2("Esa reseña ya no está.", "That review is no longer there.");
    // 30 nov (0260 · «Moderar lo tuyo») · Ni ocultar ni restaurar una reseña que escribió su persona. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, r.autor)) return E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.");
    if ((r.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "review", String(resena))))) return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "review", String(resena), E2);
    if (dr) return dr;
    await c.query(`update reviews set status = $2, hidden_reason = $3, hidden_by = $4, hidden_at = $5 where id = $1::bigint`, [resena, ocultar ? "hidden" : "visible", ocultar ? m : null, ocultar ? s.id : null, ocultar ? new Date() : null]);
    await c.query(`select reviews_stats($1)`, [b.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "resena.ocultar" : "resena.restaurar", targetKind: "review", targetId: resena, city: b.city_id, before: { resena: `de ${r.quien}`, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible", negocio: b.id }, reason: m });
    return null;
  }, ocultar ? E2("Reseña oculta. El autor ve el motivo.", "Review hidden. The author sees the reason.") : E2("La reseña se ve otra vez.", "The review shows again."));
  if (res.ok && ocultar) await avisarOculto("reviews", resena, "reseña", motivo, "/cuenta/resenas");
  return res;
}

/* Contenido · ocultar o mostrar una novedad con motivo (neg:retirar). Sale de su página; el dueño ve el motivo en su panel. */
export async function novedadOcultar(id: string, post: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(post))) return no(E2("Esa novedad no existe.", "That update does not exist."));
  return hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const p = (await c.query<{ title: string; hidden: boolean }>(`select title, hidden_at is not null as hidden from business_posts where id = $1::bigint and business_id = $2 and status <> 'removed' for update`, [post, b.id])).rows[0];
    if (!p) return E2("Esa novedad ya no está.", "That update is no longer there.");
    if (p.hidden === ocultar && !(ocultar && (await soloPorAviso(c, "post", String(post))))) return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "post", String(post), E2);
    if (dr) return dr;
    await c.query(`update business_posts set hidden_at = $3, hidden_reason = $4, hidden_by = $5, pinned = case when $3::timestamptz is null then pinned else false end, updated_at = now() where id = $1::bigint and business_id = $2`,
      [post, b.id, ocultar ? new Date() : null, ocultar ? m : null, ocultar ? s.id : null]);
    // 9m · Los reportes abiertos de la novedad (L299) quedan resueltos al ocultarla.
    if (ocultar) await c.query(`update content_reports set status = 'actioned', decided_by = $2, decided_at = now() where target_kind = 'post' and target_id = $1 and status = 'open'`, [String(post), s.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "novedad.ocultar" : "novedad.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { novedad: p.title, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? "oculta" : "visible" }, reason: m });
    return null;
  }, ocultar ? E2("Novedad oculta. El dueño ve el motivo en su panel.", "Update hidden. The owner sees the reason in their panel.") : E2("La novedad se ve otra vez.", "The update shows again."));
}

/* Seguridad · S-47 · Contenido · ocultar o restaurar el video de presentación con motivo (neg:retirar; hacer() mira la ciudad y que no sea su negocio). Oculto sale
   de su tarjeta, de su página y de su dirección pública, y el dueño ve el motivo; su original queda guardado. Restaurarlo no reemplaza al que esté aprobado. */
export async function videoOcultar(id: string, video: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(video))) return no(E2("Ese video no existe.", "That video does not exist."));
  let nombre: string | null = null, codigo = "otro", retenido = false;
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const v = (await c.query<{ status: string; uid: string }>(`select status, uploaded_by::text as uid from business_videos where id = $1::bigint and business_id = $2 for update`, [video, b.id])).rows[0];
    if (!v) return E2("Ese video no existe.", "That video does not exist.");
    if (await esSuPersona(c, s.id, v.uid)) return E2("Es tu video: lo decide otra persona del equipo.", "It’s your video: someone else on the team decides.");
    if (v.status !== (ocultar ? "aprobado" : "oculto")) return ocultar ? E2("Ese video ya no está aprobado.", "That video is no longer approved.") : E2("Ese video ya no está oculto.", "That video is no longer hidden.");
    if (ocultar) await c.query(`update business_videos set status = 'oculto', oculto_por = $2, oculto_at = now(), oculto_motivo = $3, motivo_codigo = $4 where id = $1::bigint`, [video, s.id, m.slice(0, 300), (codigo = codigoVideo(m))]);
    else {
      // Su contenido está retenido (se supo después): no vuelve, y queda retenido él también.
      retenido = !!(await c.query<{ r: boolean }>(`select video_retenido(id, array_remove(array[sha_origen, sha_mp4, sha_portada], null)) as r from business_videos where id = $1::bigint`, [video])).rows[0]?.r;
      if (retenido) return E2("Ese video no se puede restaurar: quedó rechazado.", "That video can’t be restored: it was rejected.");
      if ((await c.query(`select 1 from business_videos where business_id = $1 and status = 'aprobado' limit 1`, [b.id])).rowCount) return E2("Ya tiene otro video aprobado. Oculta ese primero.", "It already has another approved video. Hide that one first.");
      await c.query(`update business_videos set status = 'aprobado', oculto_por = null, oculto_at = null, oculto_motivo = null, motivo_codigo = null, conciliar_desde = now() where id = $1::bigint`, [video]);
    }
    await auditar(c, { actor: s.id, action: ocultar ? "negocio.video.ocultar" : "negocio.video.restaurar", targetKind: "business", targetId: b.id, city: b.city_id, before: { video, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    nombre = b.name;
    return null;
  }, ocultar ? E2("Video oculto. El dueño ve el motivo en su panel.", "Video hidden. The owner sees the reason in their dashboard.") : E2("Restaurado. Vuelve a su página si el negocio está activo y es Pro.", "Restored. It’s back on their page if the business is active and Pro."));
  if (retenido) { const L = await import("@/lib/retencion-decidir"); await L.despuesDeRetener(await L.retenerPorContenido(String(video))); listo(id); }
  if (!res.ok) return res;
  await (await import("@/lib/video-archivo")).conciliarYa(String(video));
  await (await import("@/lib/avisos")).avisarNegocio(id, ocultar ? "biz_video_oculto" : "biz_video_vuelve", ocultar ? { negocio: nombre ?? "", motivo: sinPunto(motivoParaDueno(codigo, motivo)) } : { negocio: nombre ?? "" }, { href: `/panel/${id}/pagina/fotos`, ref: ["business", id] }).catch(() => undefined);
  return res;
}

/* Seguridad · S-47 · Retener por protección de menores cualquier video de su lista, también uno que el dueño quitó o cambió o que ya se rechazó (neg:retirar): lo mismo que desde Colas. La auditoría no
   dice qué video ni por qué (queda en el caso del Admin). */
export async function videoRetener(id: string, video: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(video))) return no(E2("Ese video no existe.", "That video does not exist."));
  const L = await import("@/lib/retencion-decidir");
  let R: Retenida[] = [];
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const v = (await c.query<{ status: string; uid: string }>(`select status, uploaded_by::text as uid from business_videos where id = $1::bigint and business_id = $2`, [video, b.id])).rows[0];
    if (!v) return E2("Ese video no existe.", "That video does not exist.");
    if (await esSuPersona(c, s.id, v.uid)) return E2("Es tu video: lo decide otra persona del equipo.", "It’s your video: someone else on the team decides.");
    await ponerAcceso(c, { equipo: s.id });
    R = await L.retenerVideo(c, s.id, { video: String(video) });
    if (!R.length) return E2("Ese video ya no está.", "That video is gone.");
    await c.query(`select retencion_anotar_nota($1::uuid, $2::uuid, $3)`, [R[0]!.id, s.id, m]);
    await auditar(c, { actor: s.id, action: "fotos.caso.abrir", targetKind: "media", targetId: null, city: b.city_id, after: null });
    return null;
  }, E2("Quitado y conservado aparte. Lo decide un Admin.", "Removed and kept separately. An Admin decides.")).catch((e): ResAdm => {
    if (/almacenamiento|ECONN|timeout/i.test(String((e as Error)?.message ?? e))) return no(E2("El almacén no respondió. No cambió nada: prueba otra vez en un momento.", "The store did not respond. Nothing changed: try again in a moment."));
    throw e;
  });
  if (res.ok) await L.despuesDeRetener(R);
  return res;
}

/* Contenido · ocultar o mostrar una vacante con motivo (neg:retirar). Sale de su página y nadie nuevo aplica; el dueño ve
   el motivo en su panel. Las solicitudes que ya tiene se quedan, salvo si es por seguridad (S-46): esas se cierran. */
export async function vacanteOcultar(id: string, job: string, ocultar: boolean, motivo: string, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = ocultar ? causaOculto(causa) : null;
  if (ocultar && !k) return no(FALTA_CAUSA(E2));
  if (!/^\d{1,18}$/.test(String(job))) return no(E2("Esa vacante no existe.", "That job opening does not exist."));
  let cortadas: string[] = [];
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const j = (await c.query<{ title: string; hidden: boolean; causa: string | null }>(`select title->>'es' as title, hidden_at is not null as hidden, hidden_cause as causa from job_postings where id = $1::bigint and business_id = $2 and status <> 'removed' for update`, [job, b.id])).rows[0];
    if (!j) return E2("Esa vacante ya no está.", "That job opening is no longer there.");
    // Una ya oculta por otra cosa puede pasar a seguridad; al revés no: se vuelve a mostrar.
    if (j.hidden === ocultar && !(ocultar && (await soloPorAviso(c, "job", String(job)))) && !(k === "seguridad" && j.causa !== "seguridad")) return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "job", String(job), E2);
    if (dr) return dr;
    await c.query(`update job_postings set hidden_at = $3, hidden_reason = $4, hidden_by = $5, hidden_cause = $6, updated_at = case when status = 'filled' then updated_at else now() end where id = $1::bigint and business_id = $2`,
      [job, b.id, ocultar ? new Date() : null, ocultar ? m : null, ocultar ? s.id : null, k]);
    // S-46 · Por seguridad, sus solicitudes abiertas se cierran aquí mismo y el negocio deja de recibir esos datos; el aviso a cada persona sale al guardar.
    if (k === "seguridad") cortadas = await (await import("@/lib/frenar-negocio")).cortarVacantes(c, b.id, String(job));
    // 9m · Los reportes abiertos de la vacante (L309) quedan resueltos al ocultarla.
    if (ocultar) await c.query(`update content_reports set status = 'actioned', decided_by = $2, decided_at = now() where target_kind = 'job' and target_id = $1 and status = 'open'`, [String(job), s.id]);
    await auditar(c, { actor: s.id, action: ocultar ? "vacante.ocultar" : "vacante.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { vacante: j.title, estado: j.hidden ? "oculta" : "visible" }, after: { estado: ocultar ? "oculta" : "visible", ...(k ? { causa: k } : {}), ...(cortadas.length ? { solicitudes_cerradas: cortadas.length } : {}) }, reason: m });
    return null;
  }, ocultar ? `${E2("Vacante oculta.", "Job opening hidden.")} ${quienLoLee(E2, k)}` : E2("La vacante se ve otra vez.", "The job opening shows again."));
  if (r.ok) await (await import("@/lib/frenar-negocio")).avisarCortadas(cortadas);
  return r;
}

/* Contenido · ocultar o mostrar un comentario de una novedad con motivo (neg:retirar). Sale de la novedad; queda en la auditoría. */
export async function comentarioOcultar(id: string, comentario: string, ocultar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(comentario))) return no(E2("Ese comentario no existe.", "That comment does not exist."));
  const res = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ status: string; body: string; autor: string | null }>(
      `select c.status, c.body, c.user_id::text as autor from post_comments c join business_posts p on p.id = c.post_id where c.id = $1::bigint and p.business_id = $2 and c.status <> 'removed' for update of c`, [comentario, b.id])).rows[0];
    if (!x) return E2("Ese comentario ya no está.", "That comment is no longer there.");
    // 30 nov (0260 · «Moderar lo tuyo») · Ni el comentario que escribió su persona. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, x.autor)) return E2("Es tuyo (lo escribió tu cuenta, o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s yours (your account, or one merged with yours, wrote it): another team member decides it.");
    if ((x.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "post_comment", String(comentario))))) return ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "post_comment", String(comentario), E2);
    if (dr) return dr;
    await c.query(`update post_comments set status = $2, hidden_reason = $3 where id = $1::bigint`, [comentario, ocultar ? "hidden" : "visible", ocultar ? m : null]);
    await auditar(c, { actor: s.id, action: ocultar ? "comentario.ocultar" : "comentario.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { comentario: x.body.slice(0, 80), estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? "oculto" : "visible" }, reason: m });
    return null;
  }, ocultar ? E2("Comentario oculto.", "Comment hidden.") : E2("El comentario se ve otra vez.", "The comment shows again."));
  if (res.ok && ocultar) await avisarOculto("post_comments", comentario, "comentario", motivo, `/n/${encodeURIComponent(String(id))}`);
  return res;
}

/* Aviso al autor cuando To'Latino oculta lo que escribió (plantilla mod_hide), con el motivo. Nunca rompe la acción. */
async function avisarOculto(tabla: "reviews" | "post_comments", fila: string, tipo: string, motivo: string, href: string) {
  if (await calla(tabla === "reviews" ? "review" : "post_comment", fila, String(motivo))) return; // 24 dic · ya sale el del aviso de derechos de autor
  // nosemgrep: tolatino-sql-con-texto-interpolado — tabla es «reviews» o «post_comments»: función privada, las dos llamadas pasan el nombre fijo
  const u = (await db().query<{ uid: string }>(`select user_id::text as uid from ${tabla} where id = $1::bigint`, [fila]).catch(() => ({ rows: [] as { uid: string }[] }))).rows[0];
  if (u) await avisar(u.uid, "mod_hide", { tipo, motivo: String(motivo).trim().slice(0, 140) }, { href, ref: [tabla === "reviews" ? "review" : "comment", fila] });
}

/* 23 dic (LAUNCH «Auto»; decisión CE) · Verificar lo que un taller DECLARA (certificación ASE, inspector autorizado, trabaja con seguros) o quitarle la verificación. El
   negocio lo declara en su panel (especialidadDeclarar) y eso nunca lo muestra al cliente: la única puerta que pone o quita la etiqueta verificada
   (filter_values) es esta, con neg:editar, la ciudad de quien actúa, motivo y auditoría. Solo se verifica lo que hoy declara. Guardián declaradoVerificaElEquipo. */
export async function especialidadVerificar(id: string, clave: string, si: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  let negocio = ""; // su nombre, cuando ya quedó hecho
  const k = ETIQUETAS_EDITABLES.find((x) => x === clave);
  if (!k || typeof si !== "boolean") return no(E2("Ese dato no se verifica aquí.", "That item is not verified here."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const r = (await c.query<{ cat: string; dec: boolean | null; ver: boolean }>(`select category_id as cat, (category_attrs->'declarado'->>$2::text)::boolean as dec, coalesce(filter_values, '{}') @> array[$3::text] as ver
                                                             from businesses where id = $1 for update`, [b.id, k, FILTRO_ETIQUETA[k]])).rows[0];
    if (r?.cat !== "NEG-AUTO") return E2("Esto es solo de Auto.", "This is only for Auto.");
    // 0792 · La etiqueta de inspector se vuelve a comprobar (su fecha, a 12 meses): verificarla otra vez la quita y la pone, y la base le da la fecha nueva.
    const otra = si && r.ver && k === "inspector_pa" && !!(await c.query(`select 1 from licenses l where l.business_id = $1 and l.member_id is null and l.kind = 'inspector_estatal' and l.status = 'valid' and (not licencia_vale(l.id) or l.expires_on < fecha_en_ciudad(l.city_id, now()) + 60)`, [b.id])).rowCount;
    if (r.ver === si && !otra) return si ? E2("Ya está verificado.", "It is already verified.") : E2("No está verificado.", "It is not verified.");
    if (si && r.dec !== true) return E2("El negocio no lo declara: primero lo marca en su panel.", "The business does not declare it: they mark it in their dashboard first.");
    if (otra) await c.query(`update businesses set filter_values = array_remove(filter_values, $2::text) where id = $1`, [b.id, FILTRO_ETIQUETA[k]]);
    await c.query(si ? `update businesses set filter_values = array_append(coalesce(filter_values, '{}'), $2::text), updated_at = now() where id = $1` : `update businesses set filter_values = array_remove(filter_values, $2::text), updated_at = now() where id = $1`, [b.id, FILTRO_ETIQUETA[k]]);
    await auditar(c, { actor: s.id, action: si ? "negocio.declarado.verificar" : "negocio.declarado.quitar", targetKind: "business", targetId: b.id, city: b.city_id, before: { [k]: r.ver ? "verificado" : "sin verificar" }, after: { [k]: si ? "verificado" : "sin verificar" }, reason: m });
    negocio = b.name;
    return null;
  }, si ? E2("Verificado. Sale en su página y en los filtros.", "Verified. It shows on their page and in the filters.") : E2("Verificación quitada. Ya no sale en su página.", "Verification removed. It no longer shows on their page.")).then(async (x) => {
    // AUT-70 · El dueño lo sabe al decidirse, como con una licencia. El motivo es nota interna del equipo: no va en el aviso.
    if (!x.ok || !negocio) return x;
    // Ya quedó hecho: si el aviso falla, queda en el registro y la acción sigue diciendo que se hizo.
    try {
      const dato = (await (await import("@/lib/esp-etiquetas")).rotulosEsp())[k];
      await avisarNegocio(id, si ? "biz_dato_ok" : "biz_dato_no", { negocio, dato }, { href: `/panel/${id}/vendes/herramienta` });
    } catch (e) { console.error("[admin] aviso del dato verificado", (e as Error).message); }
    return x;
  });
}

/* C-018 · Corregir el nivel de precio ($ · $$ · $$$ o «Sin indicar») con motivo (neg:editar y la ciudad de quien actúa). Queda la marca
   admin_edits.price_level («To’Latino ajustó tu nivel de precio» en el panel) hasta que el dueño lo cambie; auditoría con el antes y el después. */
export async function precioCorregir(id: string, nivel: number | null, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const n = nivelValido(nivel);
  if (n === undefined) return no(E2("Elige $, $$, $$$ o «Sin indicar».", "Pick $, $$, $$$ or “Not set”."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const antes = (await c.query<{ p: number | null }>(`select price_level as p from businesses where id = $1`, [b.id])).rows[0]?.p ?? null;
    if (antes === n) return E2("Ya tiene ese nivel de precio.", "It already has that price level.");
    await c.query(`update businesses set price_level = $2, admin_edits = admin_edits || jsonb_build_object('price_level', jsonb_build_object('at', now(), 'by', $3::text)), updated_at = now() where id = $1`, [b.id, n, s.id]);
    await auditar(c, { actor: s.id, action: "negocio.precio", targetKind: "business", targetId: b.id, city: b.city_id, before: { precio: antes ? "$".repeat(antes) : "sin indicar" }, after: { precio: n ? "$".repeat(n) : "sin indicar" }, reason: m });
    return null;
  }, E2("Nivel de precio corregido. El dueño lo ve en su panel.", "Price level corrected. The owner sees it in their dashboard."));
}

/* Pausar o reanudar un módulo (Menú, Pedidos en línea, Reservaciones) con motivo (neg:retirar). */
/* CA-3 (21 dic · catálogo abierto, revisión 9) · El tipo forzado del negocio, para las categorías con tipos (antes solo Noche, «tipoNoche»):
   decide la herramienta, la pestaña, el botón y los filtros. Vale solo un tipo ENCENDIDO de la categoría REAL del negocio (catalog_business_types) y
   cabe en el check del kind_override de su tabla (los tipos son los mismos); null = vuelve al de sus subcategorías. Con motivo, auditoría con
   antes y después y aviso al dueño («To'Latino ajustó el tipo de tu negocio»). El equipo no actúa sobre su propio negocio (hacer → esSuNegocio).
   Profesionales no tiene dónde guardarlo todavía: se rechaza. */
export async function tipoForzado(id: string, kind: string | null, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (kind != null && (typeof kind !== "string" || !/^[a-z0-9_]{2,40}$/.test(kind))) return no(E2("Ese tipo no existe.", "That type does not exist."));
  let cambio: { es: string; en: string } | null = null;
  const r = await hacer(id, "editar", motivo, async (c, s, b, m) => {
    // El negocio ya está bloqueado (hacer → negocio … for update): dos cambios del tipo del mismo negocio van en fila.
    const x = (await c.query<{ cat: string; subs: string | null; ov: string | null }>(`select b.category_id as cat, ${TIPO_SQL()} as subs, ${FORZADO_OV_SQL} as ov from businesses b where b.id = $1`, [b.id])).rows[0];
    const f = x ? FORZADO[x.cat] : undefined;
    if (!x || f === undefined) return E2("Esta categoría no tiene tipos de negocio.", "This category has no business types.");
    if (!f) return E2("En esta categoría el tipo sale solo de las subcategorías: todavía no se puede forzar.", "In this category the type comes only from the subcategories: it cannot be forced yet.");
    const t = kind == null ? null : (await c.query<{ key: string; name: { es: string; en: string } }>(
      `select key, name from catalog_business_types where category_id = $1 and key = $2 and status = 'on' for share`, [x.cat, kind])).rows[0];
    if (kind != null && !t) return E2("Ese tipo no es de su categoría o está apagado.", "That type is not from its category or it is turned off.");
    const ov = x.ov;
    if (ov === kind) return kind ? E2("Ya tiene ese tipo.", "It already has that type.") : E2("Ya va por sus subcategorías.", "It already follows its subcategories.");
    // La fila de su tabla (si falta) y el tipo forzado, en consultas fijas: cada tabla solo para su categoría.
    await c.query(
      `with n as (insert into noche_settings (business_id, city_id) select $1, $2 where $3::text = 'NEG-NOCHE' on conflict (business_id) do nothing returning 1),
            i as (insert into inm_settings (business_id, city_id) select $1, $2 where $3::text = 'NEG-INMUEBLE' on conflict (business_id) do nothing returning 1),
            f as (insert into fe_settings (business_id, city_id) select $1, $2 where $3::text = 'NEG-FE' on conflict (business_id) do nothing returning 1),
            t as (insert into trans_settings (business_id) select $1 where $3::text = 'NEG-TRANS' on conflict (business_id) do nothing returning 1),
            d as (insert into dealer_settings (business_id, city_id) select $1, $2 where $3::text = 'NEG-DEALER' on conflict (business_id) do nothing returning 1),
            e as (insert into insc_settings (business_id, city_id, rubro) select $1, $2, case $3::text when 'NEG-EDU' then 'edu' when 'NEG-DEPORTE' then 'dep' else 'ninos' end
                   where $3::text in ('NEG-EDU', 'NEG-DEPORTE', 'NEG-NINOS') on conflict (business_id) do nothing returning 1)
       select 1`, [b.id, b.city_id, x.cat]);
    await c.query(
      `with n as (update noche_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text = 'NEG-NOCHE' returning 1),
            i as (update inm_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text = 'NEG-INMUEBLE' returning 1),
            f as (update fe_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text = 'NEG-FE' returning 1),
            t as (update trans_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text = 'NEG-TRANS' returning 1),
            d as (update dealer_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text = 'NEG-DEALER' returning 1),
            e as (update insc_settings set kind_override = $2, updated_by = $3, updated_at = now() where business_id = $1 and $4::text in ('NEG-EDU', 'NEG-DEPORTE', 'NEG-NINOS') returning 1)
       select 1`, [b.id, kind, s.id, x.cat]);
    await auditar(c, { actor: s.id, action: "negocio.tipo", targetKind: "business", targetId: b.id, city: b.city_id,
      before: { categoria: x.cat, tipo: ov ?? `por subcategoría (${x.subs ?? "—"})` }, after: { categoria: x.cat, tipo: kind ?? `por subcategoría (${x.subs ?? "—"})` }, reason: m });
    const R: Record<string, () => Promise<unknown>> = {
      "NEG-NOCHE": async () => (await import("@/lib/noche")).recalcularFiltrosNoche(c, b.id), "NEG-INMUEBLE": async () => (await import("@/lib/inmuebles")).recalcularFiltrosInm(c, b.id),
      "NEG-FE": async () => (await import("@/lib/fe")).recalcularFiltrosFe(c, b.id), "NEG-EDU": async () => (await import("@/lib/edu")).recalcularFiltrosEdu(c, b.id),
      "NEG-TRANS": async () => (await import("@/lib/transporte")).recalcularFiltrosTrans(c, b.id), "NEG-DEALER": async () => { const A = await import("@/lib/autos"); await A.recalcularTotales(c, b.id); await A.recalcularFiltrosAutos(c, b.id); }, // el tipo decide qué pago sale: primero los totales
      "NEG-DEPORTE": async () => (await import("@/lib/deporte")).recalcularFiltrosDeporte(c, b.id), "NEG-NINOS": async () => (await import("@/lib/ninos")).recalcularFiltrosNinos(c, b.id),
    };
    await R[x.cat]?.();
    const nombre = async (k: string | null) => (await c.query<{ name: { es: string; en: string } }>(`select name from catalog_business_types where category_id = $1 and key = $2`, [x.cat, k])).rows[0]?.name;
    cambio = t?.name ?? (await nombre(x.subs)) ?? { es: kind ?? "", en: kind ?? "" };
    return null;
  }, kind ? E2("Tipo ajustado. El dueño recibe el aviso y lo ve en su panel.", "Type adjusted. The owner gets a notice and sees it in their dashboard.") : E2("Vuelve al tipo de sus subcategorías. El dueño recibe el aviso.", "Back to the type of its subcategories. The owner gets a notice."));
  const a = cambio as { es: string; en: string } | null;
  if (r.ok && a) await (await import("@/lib/avisos")).avisarNegocio(String(id), "biz_msg_equipo",
    { texto: `To'Latino ajustó el tipo de tu negocio: ahora es «${a.es}». Cambia lo que ves en Tu herramienta y en tu página. Si no es correcto, escríbenos desde Ayuda.`,
      texto_en: `To'Latino adjusted your business type: it is now “${a.en}”. This changes what you see in Your tool and on your page. If it is not right, write to us from Help.` },
    { href: `/panel/${encodeURIComponent(String(id))}`, ref: ["business", String(id)] }).catch(() => undefined);
  return r;
}
/* Seguridad · S-56 · Dar por revisado el cambio de tipo de un servicio de Transporte: desde ahí se le pide solo lo de su tipo de hoy. Lo hace quien puede encender categorías (el mismo que
   cambia las reglas de permisos), nunca sobre su propio negocio (hacer), con motivo y auditoría. */
export async function tipoServicioRevisado(id: string, itemId: string, vistos: string[], motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof itemId !== "string" || !/^\d{1,18}$/.test(itemId)) return no(E2("Ese servicio no existe.", "That service does not exist."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!s.puede("cat", "encender")) return E2("Tu rol no decide qué permiso se pide.", "Your role can’t decide which permit is needed.");
    const x = (await c.query<{ es: string; tipos: string[]; revisar: boolean; faltan: string[] }>(`select name->>'es' as es, kinds_before as tipos, viaje_por_revisar(id) as revisar, array(select k from viaje_clases_antes(items.id) k where k not in (select viaje_clases_hoy(items.id)) order by k) as faltan from items where id = $1::bigint and business_id = $2 and module = 'svc' and removed_at is null for update`, [itemId, b.id])).rows[0];
    if (!x) return E2("Ese servicio no existe.", "That service does not exist.");
    if (!x.revisar) return E2("Ese servicio no tiene un cambio por revisar.", "That service has no change to review.");
    if (!Array.isArray(vistos) || [...vistos].sort().join() !== [...x.faltan].sort().join()) return E2("Lo que pedía cambió mientras lo mirabas. Vuelve a abrir la ficha.", "What it needed changed while you were looking. Open the page again.");
    const antes = (await c.query<{ k: string }>(`select viaje_clases(items.id) as k from items where items.id = $1::bigint order by 1`, [itemId])).rows.map((r) => r.k);
    await c.query(`update items set kinds_before = '{}', updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id]);
    const ahora = (await c.query<{ k: string }>(`select viaje_clases(items.id) as k from items where items.id = $1::bigint order by 1`, [itemId])).rows.map((r) => r.k);
    await (await import("@/lib/transporte")).recalcularFiltrosTrans(c, b.id);
    await auditar(c, { actor: s.id, action: "negocio.servicio.tipo_revisado", targetKind: "business", targetId: b.id, city: b.city_id, before: { servicio: x.es, "tipos de antes": x.tipos.join(", "), pide: antes.join(", ") }, after: { pide: ahora.join(", ") || "nada" }, reason: m });
    return null;
  }, E2("Revisado: desde ahora se le pide lo de su tipo de hoy.", "Reviewed: from now on it needs what its current type needs."));
}

export async function moduloPausar(id: string, modulo: "menu" | "pedidos" | "delivery" | "rsv" | "nov" | "jobs" | "svc" | "citas" | "eventos" | "cot" | "staff" | "otrodia" | "fogon" | "medida" | "semana" | "camion", pausar: boolean, motivo: string, visto: number | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!["menu", "pedidos", "delivery", "rsv", "otrodia", "fogon", "medida", "semana", "camion", "nov", "jobs", "svc", "citas", "eventos", "cot", "staff"].includes(modulo)) return no(E2("Ese módulo no existe.", "That module does not exist."));
  // 6b · Eventos: pausado, ninguno de sus eventos sale al público (la base vuelve a calcular `listable`); el panel dice el motivo.
  const nombre = modulo === "fogon" ? "Fogón" : modulo === "medida" ? "Pasteles a la medida" : modulo === "semana" ? "Comida por semana" : modulo === "camion" ? "Paradas del camión" : modulo === "otrodia" ? "Pedidos para otro día" : modulo === "cot" ? "Cotizaciones" : modulo === "staff" ? "Staff" : modulo === "eventos" ? "Eventos" : modulo === "svc" ? "Servicios" : modulo === "citas" ? "Citas" : modulo === "menu" ? "Menú" : modulo === "jobs" ? "Jobs" : modulo === "nov" ? "Novedades" : modulo === "rsv" ? "Reservaciones" : modulo === "delivery" ? "Delivery" : "Pedidos en línea";
  let nota = "";
  const V: Vivas = { visto, dentro: [], que: "pausar", cual: modulo };
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    // S-46 · Con una revisión de «Posible estafa» encima (lib/pausas.ts): esta pausa queda anotada debajo, y reanudar se decide en su caso.
    const P = await import("@/lib/pausas"), debajo = pausar ? await P.moduloDebajo(c, b.id, modulo, m, s.id) : "no";
    const cur = (await c.query<{ off: Record<string, { ciudad?: boolean } | undefined> }>(`select modules_off as off from businesses where id = $1`, [b.id])).rows[0]?.off ?? {};
    if (debajo !== "anotada" && !!cur[modulo] === pausar) return pausar ? E2("Ya está pausado.", "It is already paused.") : E2("No está pausado.", "It is not paused.");
    // 9n · La pausa de toda la ciudad (Catálogo › Módulos › activo por ciudad) se quita allí, para todos sus negocios a la vez.
    if (!pausar && cur[modulo]?.ciudad === true) return E2("Está apagado en toda su ciudad: se enciende en Catálogo › Módulos.", "It is turned off in its whole city: turn it on in Catalog › Modules.");
    if (!pausar && modulo === "svc" && await P.enRevision(c, "svc", b.id)) return E2("Está en revisión por un reporte: se decide en Colas › Posible estafa.", "It is under review for a report: decide it in Queues › Possible scam.");
    const queda = pausar ? null : await P.levantarModulo(c, b.id, modulo);
    if (pausar && debajo === "no") await c.query(`update businesses set modules_off = modules_off || jsonb_build_object($2::text, jsonb_build_object('reason', $3::text, 'at', now(), 'by', $4::text)), updated_at = now() where id = $1`, [b.id, modulo, m, s.id]);
    if (debajo === "anotada") nota = E2("Anotado. Ahora está en pausa por una revisión; cuando termine, sigue en pausa con tu motivo.", "Noted. It is paused for a review now; when that ends, it stays paused with your reason.");
    if (queda) nota = E2(`Se levantó esta pausa, pero sigue otra: ${queda}`, `This pause was lifted, but another one remains: ${queda}`);
    await auditar(c, { actor: s.id, action: pausar ? "negocio.modulo.pausar" : "negocio.modulo.reanudar", targetKind: "business", targetId: b.id, city: b.city_id, before: { modulo: nombre, estado: pausar ? "activo" : "pausado" }, after: { estado: pausar ? "pausado" : queda ? `pausado · ${queda}`.slice(0, 200) : "activo" }, reason: m });
    return null;
  }, pausar ? `${nombre} pausado. El dueño ve el motivo en su panel.` : `${nombre} reanudado.`, false, V);
  return conAviso(id, r.ok && nota ? { ...r, mensaje: nota } : r, V.dentro);
}


/* Bienes Raíces (4ib): ocultar o volver a mostrar una propiedad con motivo (neg:retirar). Sale de su página y de Buscar al instante (la
   tarjeta y los filtros se recalculan en la misma transacción); el dueño ve el motivo en su panel y no la puede volver a encender. */
/* S-40 · Lo que pasa con las visitas vivas cuando el equipo saca de la vista una propiedad o un carro: ocultar las cancela; solo pausar las deja en
   espera; volver a mostrar suelta las que esperaban. En la misma transacción; el aviso sale después (y si falla, el barrido). */
async function visitasDelAnuncio(c: PoolClient, negocio: string, itemId: string, ocultar: boolean, soloPausar: boolean): Promise<number> {
  return (await import("@/lib/visitas-inm")).visitasDelAnuncio(c, negocio, itemId, ocultar, soloPausar);
}
async function avisarVisitasDelAnuncio(negocio: string) {
  const V = await import("@/lib/visitas-inm");
  await V.avisarRetiradas(negocio).catch(() => undefined);
  await V.avisarPausas(negocio).catch(() => undefined);
}
export async function propiedadOcultar(id: string, itemId: string, ocultar: boolean, motivo: string, soloPausar = false, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = (ocultar && !soloPausar) ? causaOculto(causa) : null;
  if ((ocultar && !soloPausar) && !k) return no(FALTA_CAUSA(E2));
  if (!/^\d{1,18}$/.test(String(itemId))) return no(E2("Esa propiedad no existe.", "That property does not exist."));
  let nota = "";
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(
      `select i.name->>'es' as name, i.status from items i join property_listings pl on pl.item_id = i.id where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null for update of i`, [itemId, b.id])).rows[0];
    if (!it) return E2("Esa propiedad ya no está.", "That property is no longer there.");
    const otra = await otraPausa(c, s, b, String(itemId), ocultar, m, k, E2);
    if (otra) { nota = otra.nota ?? ""; return otra.err ?? null; }
    // S-40 · Lo que está en pausa se puede ocultar del todo (cancela lo que esperaba) sin volver a mostrarlo.
    if ((it.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "item", String(itemId)))) && !(ocultar && !soloPausar && (await (await import("@/lib/visitas-inm")).enEspera(b.id))[itemId])) return ocultar ? E2("Ya está oculta.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "item", String(itemId), E2);
    if (dr) return dr;
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, hidden_cause = $6, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null, k]);
    const vis = await visitasDelAnuncio(c, b.id, itemId, ocultar, soloPausar);
    const I = await import("@/lib/inmuebles");
    await I.horasVisita(c, b.id, itemId);
    await I.recalcularFiltrosInm(c, b.id);
    await auditar(c, { actor: s.id, action: ocultar ? "inm.propiedad.ocultar" : "inm.propiedad.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { propiedad: it.name, estado: ocultar ? "visible" : "oculta" }, after: { estado: ocultar ? soloPausar ? "en pausa" : "oculta" : "visible", visitas: vis, ...(k ? { causa: k } : {}) }, reason: m });
    return null;
  }, ocultar && soloPausar ? E2("Propiedad en pausa. Sus visitas esperan y ya se avisó.", "Property paused. Its viewings are on hold and both sides were told.") : ocultar ? `${E2("Propiedad oculta y sus visitas canceladas, con aviso.", "Property hidden and its viewings cancelled, with notice.")} ${quienLoLee(E2, k)}` : E2("La propiedad se ve otra vez.", "The property shows again."));
  if (r.ok && nota) return { ...r, mensaje: nota };
  if (r.ok) await avisarVisitasDelAnuncio(String(id));
  return r;
}

/* Bienes Raíces (4ib · §3): la declaración de vivienda para mayores de 62 la revisa el equipo. «No se confirma» oculta la propiedad con
   el motivo (el dueño la corrige o la cambia de tipo); confirmar la deja como está. */
export async function mayoresRevisar(id: string, itemId: string, confirma: boolean, motivo: string, visto: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!/^\d{1,18}$/.test(String(itemId))) return no(E2("Esa propiedad no existe.", "That property does not exist."));
  let nombre = "", mot = "";
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    // 4ig · La misma decisión que Colas › Vivienda justa (lib/vivienda-cola.ts): cierra el caso de esa propiedad si estaba abierto.
    const x = (await c.query<{ st: string }>(`select senior_status as st from property_listings where item_id = $1::bigint and business_id = $2`, [itemId, b.id])).rows[0];
    const V = await (await import("@/lib/vivienda-cola")).revisarMayores(c, b.id, itemId, confirma, m, s.id, visto);
    if (!V.ok) return V.cambio ? E2("La propiedad cambió desde que la abriste. Ábrela otra vez y revisa lo nuevo.", "The property changed since you opened it. Open it again and review what is new.") : V.error;
    nombre = V.nombre; mot = m;
    await auditar(c, { actor: s.id, action: confirma ? "inm.mayores.confirmar" : "inm.mayores.rechazar", targetKind: "business", targetId: b.id, city: b.city_id, before: { propiedad: V.nombre, mayores: x?.st ?? "—" }, after: { mayores: confirma ? "confirmada" : "no confirmada" }, reason: m });
    return null;
  }, confirma ? E2("Confirmada: sale como vivienda para mayores. El dueño recibe el aviso.", "Confirmed: it shows as senior housing. The owner gets the notice.") : E2("No confirmada: la propiedad queda oculta con el motivo. El dueño recibe el aviso.", "Not confirmed: the property stays hidden with the reason. The owner gets the notice."));
  if (r.ok && nombre) {
    await (await import("@/lib/avisos")).avisarNegocio(String(id), confirma ? "biz_mayores_ok" : "biz_mayores_no", { item: `«${nombre}»`, motivo: mot.endsWith(".") ? mot : `${mot}.` }, { href: `/panel/${encodeURIComponent(String(id))}/vendes` }).catch(() => undefined);
  }
  return r;
}

/* Venta de Autos (4ic): ocultar o volver a mostrar un vehículo con motivo (neg:retirar). Sale de su página y de Buscar al instante (la
   tarjeta y los filtros se recalculan en la misma transacción); el dueño ve el motivo en su panel y no lo puede volver a encender. */
export async function carroOcultar(id: string, itemId: string, ocultar: boolean, motivo: string, soloPausar = false, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const k = (ocultar && !soloPausar) ? causaOculto(causa) : null;
  if ((ocultar && !soloPausar) && !k) return no(FALTA_CAUSA(E2));
  if (!/^\d{1,18}$/.test(String(itemId))) return no(E2("Ese vehículo no existe.", "That vehicle does not exist."));
  let nota = "";
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const it = (await c.query<{ name: string; status: string }>(
      `select i.name->>'es' as name, i.status from items i join vehicle_listings v on v.item_id = i.id where i.id = $1::bigint and i.business_id = $2 and i.removed_at is null for update of i`, [itemId, b.id])).rows[0];
    if (!it) return E2("Ese vehículo ya no está.", "That vehicle is no longer there.");
    const otra = await otraPausa(c, s, b, String(itemId), ocultar, m, k, E2);
    if (otra) { nota = otra.nota ?? ""; return otra.err ?? null; }
    // S-40 · Lo que está en pausa se puede ocultar del todo (cancela lo que esperaba) sin volver a mostrarlo.
    if ((it.status === "hidden") === ocultar && !(ocultar && (await soloPorAviso(c, "item", String(itemId)))) && !(ocultar && !soloPausar && (await (await import("@/lib/visitas-inm")).enEspera(b.id))[itemId])) return ocultar ? E2("Ya está oculto.", "It is already hidden.") : E2("Ya se ve.", "It is already visible.");
    const dr = ocultar ? null : await noVuelve(c, "item", String(itemId), E2);
    if (dr) return dr;
    await c.query(`update items set status = $3, hidden_reason = $4, hidden_by = $5, hidden_cause = $6, updated_at = now() where id = $1::bigint and business_id = $2`, [itemId, b.id, ocultar ? "hidden" : "live", ocultar ? m : null, ocultar ? s.id : null, k]);
    const vis = await visitasDelAnuncio(c, b.id, itemId, ocultar, soloPausar);
    const A = await import("@/lib/autos");
    await A.recalcularFiltrosAutos(c, b.id);
    await auditar(c, { actor: s.id, action: ocultar ? "autos.carro.ocultar" : "autos.carro.mostrar", targetKind: "business", targetId: b.id, city: b.city_id, before: { vehiculo: it.name, estado: ocultar ? "visible" : "oculto" }, after: { estado: ocultar ? soloPausar ? "en pausa" : "oculto" : "visible", visitas: vis, ...(k ? { causa: k } : {}) }, reason: m });
    return null;
  }, ocultar && soloPausar ? E2("Vehículo en pausa. Sus pruebas esperan y ya se avisó.", "Vehicle paused. Its test drives are on hold and both sides were told.") : ocultar ? `${E2("Vehículo oculto y sus pruebas canceladas, con aviso.", "Vehicle hidden and its test drives cancelled, with notice.")} ${quienLoLee(E2, k)}` : E2("El vehículo se ve otra vez.", "The vehicle shows again."));
  if (r.ok && nota) return { ...r, mensaje: nota };
  if (r.ok) await avisarVisitasDelAnuncio(String(id));
  return r;
}

/* 9m · Corregir el punto de un negocio en el mapa (decisión AC): el pin se mueve sobre el mapa propio y se guarda con motivo. Solo cerca de su ciudad
   (hasta 60 km del centro: un error de dedo no lo manda a otro estado). Queda geo_fixed_* (el dueño lo ve en Panel › Dirección y mapa) y la auditoría
   con el antes y el después. Si el dueño cambia su dirección después, gana la suya (lo más reciente). */
export async function puntoCorregir(id: string, lat: number, lng: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return no(E2("Ese punto no es válido.", "That point is not valid."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ lat: number | null; lng: number | null; lejos: number }>(
      `select st_y(b.geo::geometry) as lat, st_x(b.geo::geometry) as lng, st_distance(ci.center, st_setsrid(st_point($2::float8, $3::float8), 4326)::geography) as lejos
         from businesses b join cities ci on ci.id = b.city_id where b.id = $1`, [b.id, lng, lat])).rows[0];
    if (!x) return E2("Ese negocio no existe.", "That business does not exist.");
    if (x.lejos > 60000) return E2("Ese punto queda a más de 60 km de su ciudad. Revisa el mapa.", "That point is more than 60 km from its city. Check the map.");
    await c.query(`update businesses set geo = st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, geo_fixed_at = now(), geo_fixed_by = $4, geo_fixed_reason = $5, updated_at = now() where id = $1`,
      [b.id, lng, lat, s.id, m]);
    await (await import("@/lib/oficios")).recalcularFiltros(c, b.id); // «A domicilio» de Auto pide su punto
    await auditar(c, { actor: s.id, action: "negocio.punto", targetKind: "business", targetId: b.id, city: b.city_id, before: { lat: x.lat, lng: x.lng }, after: { lat, lng }, reason: m });
    return null;
  }, E2("Punto guardado. Su página y el mapa ya lo muestran; el dueño lo ve en su panel.", "Point saved. Its page and the map already show it; the owner sees it in their panel."));
}

/* 9n-3 · «Exportar CSV» de la lista de Negocios (neg:exportar: solo el Admin): lo que ve la persona con sus filtros, hasta 20,000 filas. Pide motivo, deja la
   auditoría (cuántas filas y con qué filtros) y no pasa más de 5 exportaciones por hora por persona. El archivo se arma aquí; la pantalla solo lo baja. */
export async function exportarNegocios(filtros: Record<string, string | undefined>, motivo: string): Promise<ResAdm & { nombre?: string; csv?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("neg", "exportar")) return no(E2("Tu rol no exporta la lista.", "Your role does not export the list."));
  const m = motivoOk(motivo);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  const { leerFiltros, negociosCsv } = await import("@/lib/admin-negocios");
  const con = filtrosConBusqueda(filtros ?? {}, s.id);
  if (!con) return no(E2(BUSQUEDA_VENCIDA.es, BUSQUEDA_VENCIDA.en));
  const f = leerFiltros(con);
  const hecho = await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`neg-csv:${s.id}`]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'negocios.exportar' and at > now() - interval '1 hour'`, [s.id])).rows[0]!.n;
    if (n >= 5) return null;
    const r = await negociosCsv(s, f);
    await auditar(c, { actor: s.id, action: "negocios.exportar", targetKind: "negocios", targetId: s.ciudadVista ?? (s.ciudadesRol.join(",") || "todas"), after: { filas: r.n, filtros: JSON.stringify({ q: f.q, cat: f.cat, plan: f.plan, est: f.est, mas: f.mas }) }, reason: m });
    return r;
  });
  if (!hecho) return no(E2("Ya exportaste 5 veces en la última hora. Espera un rato.", "You already exported 5 times in the last hour. Wait a while."));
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

/* Un traspaso vivo (lo pidió el dueño: ofrecido sin vencer, o aceptado): mientras dure, el equipo no encola otro cambio de dueño ni una fusión de ese negocio. */
const traspasoVivo = async (c: PoolClient, staff: string, ...ids: string[]) => {
  await ponerAcceso(c, { equipo: staff });
  return !!(await c.query(`select 1 from negocio_traspasos where business_id = any($1::text[]) and (status = 'accepted' or (status = 'offered' and expires_at > now()))`, [ids])).rowCount;
};

/* «Fusionar»: desde un par de «Posibles duplicados» (el par tiene que existir y estar por revisar). `queda` es el que se queda. */
export async function pedirFusion(queda: string, otro: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof otro !== "string" || !ID.test(otro) || otro === queda) return no(E2("Elige cuál queda.", "Pick which one stays."));
  return hacer(queda, "editar", motivo, async (c, s, b, m) => {
    const o = (await c.query<{ id: string; name: string; status: string; city_id: string; owner: string | null }>(
      `select id, name, status, city_id, owner_user_id::text as owner from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [otro, s.cities])).rows[0];
    if (!o) return E2("Ese negocio no existe.", "That business does not exist.");
    // 30 nov (0260) · Ni el otro negocio del par si es suyo (hacer() ya miró el que queda). Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, o.id)) return E2("El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo pide otra persona del equipo.", "The other business is yours (you’re its owner or on its team, or an account merged with yours is): another team member requests it.");
    const fr = await (await import("@/lib/frenar")).frenaElCambio(c, [b.id, o.id]);
    if (fr) return fr;
    if (!VIVO_NEG.includes(b.status) || !VIVO_NEG.includes(o.status)) return E2("Uno de los dos ya está cerrado o fusionado.", "One of the two is already closed or merged.");
    const [a1, b1] = [b.id, o.id].sort();
    if (!(await c.query(`select 1 from business_dup_pairs where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return E2("Estos dos no salen como posibles duplicados.", "These two do not show up as possible duplicates.");
    if ((await c.query(`select 1 from business_dup_decisions where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return E2("Ya se decidió que no son duplicados.", "It was already decided that they are not duplicates.");
    if ((await c.query(`select 1 from business_links where status = 'ok' and ((a_id = $1 and b_id = $2) or (a_id = $2 and b_id = $1))`, [a1, b1])).rowCount) return E2("Son sucursales vinculadas: no son duplicados.", "They are linked branches: they are not duplicates.");
    if (await yaPendiente(c, "mergeBiz", b.id) || await yaPendiente(c, "mergeBiz", o.id)) return E2("Ya hay una fusión de uno de los dos en la cola.", "There is already a merge of one of the two in the queue.");
    if (await yaPendiente(c, "transferOwner", b.id) || await yaPendiente(c, "transferOwner", o.id) || await traspasoVivo(c, s.id, b.id, o.id)) return E2("Uno de los dos está cambiando de dueño: espera a que se decida.", "One of the two is changing owners: wait until that is decided.");
    const dq = (await c.query<{ owner: string | null }>(`select owner_user_id::text as owner from businesses where id = $1`, [b.id])).rows[0]?.owner ?? null;
    if (dq && o.owner && dq !== o.owner) return E2("Los dos tienen dueño distinto: que uno reclame o transfiera antes de fusionar.", "The two have different owners: have one claim or transfer before merging.");
    const cs = await encolarCambio(c, { tipo: "mergeBiz", negocio: b.id, ciudad: b.city_id, payload: { dup: o.id }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.fusion.pedir", targetKind: "business", targetId: b.id, city: b.city_id, after: { queda: b.name, se_cierra: o.name, pedido: cs, ref: { negocio: o.id } }, reason: m });
    return null;
  }, E2("En la cola de Cambios sensibles: lo aplica otra persona del equipo.", "In the Sensitive changes queue: another team member applies it."));
}

/* «No es duplicado»: queda para siempre (business_dup_decisions, solo inserción) y el par sale de «por revisar». */
export async function noEsDuplicado(a: string, b: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  if (typeof b !== "string" || !ID.test(b) || a === b) return no(E2("Ese par no existe.", "That pair does not exist."));
  return hacer(a, "editar", motivo, async (c, s, x, m) => {
    const o = (await c.query<{ name: string }>(`select name from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [b, s.cities])).rows[0];
    if (!o) return E2("Ese negocio no existe.", "That business does not exist.");
    // 30 nov (0260) · Ni el otro negocio del par si es suyo. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuNegocio(c, s.id, b)) return E2("El otro negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "The other business is yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.");
    const [a1, b1] = [x.id, b].sort();
    if (!(await c.query(`select 1 from business_dup_pairs where a_id = $1 and b_id = $2`, [a1, b1])).rowCount) return E2("Estos dos no salen como posibles duplicados.", "These two do not show up as possible duplicates.");
    const n = (await c.query(`insert into business_dup_decisions (a_id, b_id, city_id, reason, decided_by) values ($1, $2, $3, $4, $5) on conflict do nothing`, [a1, b1, x.city_id, m, s.id])).rowCount;
    if (!n) return E2("Ya se decidió que no son duplicados.", "It was already decided that they are not duplicates.");
    await auditar(c, { actor: s.id, action: "negocio.duplicado.no", targetKind: "business", targetId: x.id, city: x.city_id, before: { estado: "posible duplicado" }, after: { estado: `no es duplicado de ${o.name}`, ref: { negocio: b } }, reason: m });
    return null;
  }, E2("Listo. Ya no sale como posible duplicado.", "Done. It no longer shows as a possible duplicate."));
}

/* «Cambiar categoría»: cambian sus módulos, filtros y «lo que importa» en reseñas; entra a la cola. */
export async function pedirCategoria(id: string, cat: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !/^NEG-[A-Z]+$/.test(cat)) return no(E2("Elige la categoría nueva.", "Pick the new category."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    if (!VIVO_NEG.includes(b.status)) return E2("El negocio ya no está activo.", "The business is no longer active.");
    const x = (await c.query<{ antes: string; ant: string; nueva: string | null }>(
      `select b.category_id as antes, o.name->>'es' as ant, (select n.name->>'es' from categories n where n.id = $2) as nueva from businesses b join categories o on o.id = b.category_id where b.id = $1`, [b.id, cat])).rows[0]!;
    if (!x.nueva) return E2("Esa categoría no existe.", "That category does not exist.");
    if (x.antes === cat) return E2("Ya está en esa categoría.", "It is already in that category.");
    if (await yaPendiente(c, "changeCategory", b.id)) return E2("Ya hay un cambio de categoría de este negocio en la cola.", "There is already a category change for this business in the queue.");
    const cs = await encolarCambio(c, { tipo: "changeCategory", negocio: b.id, ciudad: b.city_id, payload: { from: x.antes, to: cat }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.categoria.pedir", targetKind: "business", targetId: b.id, city: b.city_id, before: { categoria: x.ant }, after: { categoria: x.nueva, pedido: cs }, reason: m });
    return null;
  }, E2("En la cola de Cambios sensibles: lo aplica otra persona del equipo.", "In the Sensitive changes queue: another team member applies it."));
}

/* «Transferir dueño»: el nuevo dueño es una cuenta de To'Latino activa con el teléfono verificado (se busca por su teléfono). */
export async function pedirTransferencia(id: string, telefono: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const tel = normalizarTelefono(typeof telefono === "string" ? telefono : "");
  if (!tel) return no(E2("Escribe el teléfono de EE. UU. del nuevo dueño.", "Write the new owner’s US phone number."));
  const falta: { s: Staff | null; ciudad: string | null } = { s: null, ciudad: null }; // S-45 · no hay cuenta activa con ese teléfono: queda en la auditoría
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const fr = await (await import("@/lib/frenar")).frenaElCambio(c, [b.id]);
    if (fr) return fr;
    if (!VIVO_NEG.includes(b.status)) return E2("El negocio ya no está activo.", "The business is no longer active.");
    const u = (await c.query<{ id: string; nombre: string | null; ok: boolean; status: string }>(
      `select id::text, nullif(trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), '') as nombre, phone_verified_at is not null as ok, status from users where phone = $1`, [tel])).rows[0];
    if (!u || u.status !== "active") { falta.s = s; falta.ciudad = b.city_id; return E2("Ese teléfono no tiene una cuenta activa en To’Latino. Pídele que entre a la app primero.", "That phone has no active To’Latino account. Ask them to sign in to the app first."); }
    if (!u.ok) return E2("Esa cuenta no tiene el teléfono verificado.", "That account does not have a verified phone.");
    const dueno = (await c.query<{ owner: string | null }>(`select owner_user_id::text as owner from businesses where id = $1`, [b.id])).rows[0]?.owner ?? null;
    // 30 nov (0258 · revisión de Fable, I1) · Ni hacia su propia persona ni un negocio suyo (el nuevo dueño o el de hoy es su cuenta, una fusionada o la
    // cuenta en que terminó): la pide otra persona del equipo (decidirCambio lo vuelve a exigir al aplicarla). Guardián equipoNoActuaSobreSuPersona.
    if (await esSuPersona(c, s.id, u.id, dueno)) return E2("El negocio es tuyo o el nuevo dueño eres tú (tu cuenta o una que se juntó con la tuya): la transferencia la pide otra persona del equipo.", "The business is yours or you're the new owner (your account or one merged with yours): another team member requests the transfer.");
    if (dueno === u.id) return E2("Esa persona ya es la dueña.", "That person is already the owner.");
    const NC = await import("@/lib/negocio-cambios");
    if (await NC.cobraPorLaApp(c, b.id)) return E2(NC.COBRA_POR_LA_APP.es, NC.COBRA_POR_LA_APP.en);
    if (await yaPendiente(c, "transferOwner", b.id)) return E2("Ya hay una transferencia de este negocio en la cola.", "There is already a transfer of this business in the queue.");
    if (await yaPendiente(c, "mergeBiz", b.id)) return E2("Hay una fusión de este negocio en la cola: espera a que se decida.", "There is a merge of this business in the queue: wait until it is decided.");
    if (await traspasoVivo(c, s.id, b.id)) return E2("El dueño ya tiene un traspaso en curso: espera a que termine.", "The owner already has a handover in progress: wait until it ends.");
    const cs = await encolarCambio(c, { tipo: "transferOwner", negocio: b.id, ciudad: b.city_id, payload: { to: u.id }, motivo: m, quien: s.id });
    await auditar(c, { actor: s.id, action: "negocio.transferir.pedir", targetKind: "business", targetId: b.id, city: b.city_id, after: { nuevo_dueno: u.nombre ?? `…${tel.slice(-4)}`, pedido: cs, ref: { usuario: u.id } }, reason: m });
    return null;
  }, E2("En la cola de Cambios sensibles: lo aplica otra persona del equipo.", "In the Sensitive changes queue: another team member applies it.")).finally(async () => { if (falta.s) await (await import("@/lib/admin-busqueda-rastro")).rastroSinResultado(falta.s, { tel }, "negocios.transferir", { ciudad: falta.ciudad }); });
}

/* 9n-13 · Equipo › «Quitar acceso» / «Devolver acceso» al panel (prototipo teamOff): alguien del equipo deja de entrar al panel del negocio (accesoPanel
   y misNegocios miran panel_off_at); lo que el dueño le dio no cambia, así que «Devolver acceso» lo deja como estaba. neg:retirar, con motivo, auditoría
   y aviso al dueño. Al dueño no se le quita desde aquí (la base tampoco lo deja). */
export async function accesoPanelEquipo(id: string, miembro: string, quitar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof miembro !== "string" || !UUID.test(miembro)) return no(E2("Esa persona no está en el equipo.", "That person is not on the team."));
  let aviso: { dueno: string; persona: string; negocio: string } | null = null;
  const r = await hacer(id, "retirar", motivo, async (c, s, b, m) => {
    const x = (await c.query<{ kind: string; status: string; name: string; off: boolean; panel: boolean }>(
      `select kind, status, display_name as name, panel_off_at is not null as off, (user_id is not null and cardinality(panel_access) > 0) as panel
         from business_members where id = $1::uuid and business_id = $2 for update`, [miembro, b.id])).rows[0];
    if (!x || x.status !== "active") return E2("Esa persona no está en el equipo.", "That person is not on the team.");
    if (x.kind === "owner") return E2("Al dueño no se le quita el acceso desde aquí: eso es un cambio de dueño.", "The owner’s access is not removed from here: that is an owner change.");
    if (!x.panel) return E2("Esa persona no tiene acceso al panel.", "That person does not have panel access.");
    if (quitar === x.off) return quitar ? E2("Ya no tiene acceso.", "They no longer have access.") : E2("Ya tiene acceso.", "They already have access.");
    if (quitar) await c.query(`update business_members set panel_off_at = now(), panel_off_by = $2, panel_off_reason = $3, updated_at = now() where id = $1::uuid`, [miembro, s.id, m]);
    else await c.query(`update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null, updated_at = now() where id = $1::uuid`, [miembro]);
    await auditar(c, { actor: s.id, action: quitar ? "negocio.equipo.quitar_acceso" : "negocio.equipo.devolver_acceso", targetKind: "business", targetId: b.id, city: b.city_id,
      before: { acceso: quitar ? "con acceso" : "sin acceso" }, after: { acceso: quitar ? "sin acceso" : "con acceso", persona: x.name, ref: { miembro } }, reason: m });
    const o = (await c.query<{ uid: string | null }>(`select owner_user_id::text as uid from businesses where id = $1`, [b.id])).rows[0];
    if (o?.uid) aviso = { dueno: o.uid, persona: x.name, negocio: b.name };
    return null;
  }, quitar ? E2("Ya no entra al panel. El dueño recibe el aviso.", "It no longer enters the panel. The owner gets the notice.") : E2("Vuelve a entrar al panel. El dueño recibe el aviso.", "It enters the panel again. The owner gets the notice."));
  const a = aviso as { dueno: string; persona: string; negocio: string } | null;
  if (r.ok && a) await avisar(a.dueno, quitar ? "biz_equipo_sin_acceso" : "biz_equipo_con_acceso", { persona: a.persona, negocio: a.negocio }, { href: `/panel/${id}/pagina/equipo`, ref: ["business", id] }).catch(() => undefined);
  return r;
}

/* C-019 · Corregir «Para quién atiende» (Belleza: h · m · n · q; vacío = «Sin indicar») con motivo (neg:editar y la ciudad de quien actúa; nada sobre su
   propio negocio: `hacer`). Lista cerrada de lib/quien-belleza.ts. Queda la marca admin_edits.quien («To’Latino ajustó para quién atiendes» en el panel) hasta
   que el dueño lo cambie; auditoría con el antes y el después en la misma transacción. */
export async function quienCorregir(id: string, quien: string[], motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const q = quienValido(quien);
  if (q === undefined) return no(E2("Elige solo Hombres, Mujeres, Niños o Novias y quince.", "Pick only Men, Women, Kids or Brides and quinceañeras."));
  return hacer(id, "editar", motivo, async (c, s, b, m) => {
    const r = (await c.query<{ cat: string; w: unknown }>(`select category_id as cat, category_attrs->'who' as w from businesses where id = $1`, [b.id])).rows[0];
    if (r?.cat !== "NEG-BELL") return E2("«Para quién atiende» es solo de Belleza.", "“Who they serve” is only for Beauty.");
    const antes = quienValido(r.w) ?? [];
    if (JSON.stringify(antes) === JSON.stringify(q)) return E2("Ya tiene esa selección.", "It already has that selection.");
    await c.query(`update businesses set category_attrs = jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{who}', $2::jsonb, true), admin_edits = admin_edits || jsonb_build_object('quien', jsonb_build_object('at', now(), 'by', $3::text)), updated_at = now() where id = $1`, [b.id, JSON.stringify(q), s.id]);
    await auditar(c, { actor: s.id, action: "negocio.quien", targetKind: "business", targetId: b.id, city: b.city_id, before: { quien: antes }, after: { quien: q }, reason: m });
    return null;
  }, E2("Corregido. El dueño lo ve en su panel.", "Corrected. The owner sees it in their dashboard."));
}
