"use server";
/* 9al-7 (BQ; plan docs/diseno/plan/alcohol.md §4.1, §4.5 y §7.2) · Lo que el Super Admin DECIDE del alcohol. Cada acción: la sesión del equipo con su
   permiso (staff() + puede), la ciudad, que no sea su negocio ni su cuenta, el motivo, y en UNA transacción el cambio, su auditoría y (si hace falta) el
   caso decidido; el aviso sale después. La regla que importa la vuelve a exigir la base (0438–0444) y la librería de alcohol (lib/alcohol-*.ts, solo se
   llaman). Lo que pide dos personas (verificar una licencia, una versión de regla, una zona) va en dos pasos: una persona propone y OTRA confirma
   (alcohol_confirmaciones: la base no deja que confirme quien propuso). La cola general (decidirLicencia) y la ficha 360 (licencia) no deciden las
   licencias de licor: solo estas acciones. */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { colasVisibles } from "@/lib/admin-colas";
import { avisar, avisarNegocio } from "@/lib/avisos";
import { tx } from "@/lib/db";
import { txAcceso } from "@/lib/acceso-db";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { esSuNegocio, esSuPersona, partesDelCaso } from "@/lib/su-persona";
import { rechazarLicenciaAlcohol, revocarLicenciaAlcohol, verificarLicenciaAlcohol, type ResLic } from "@/lib/alcohol-licencia";
import { agregarZona, nuevaVersionRegla, retirarZona } from "@/lib/alcohol-reglas";
import { esTipoLicenciaAlcohol, esZonaAlcohol, CLASES_ALCOHOL } from "@/lib/alcohol-comun";
import { MOTIVO_CUENTA, MOTIVO_PAUSA_ART, MOTIVO_PAUSA_NEG, MOTIVO_REANUDAR } from "@/lib/admin-alcohol-comun";
import type { ResAdm } from "./acciones-colas";
import { diaReal, NO_EXISTE } from "@/lib/fecha-real";

type EF = (es: string, en: string) => string;
type Bi = { es: string; en: string };
const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const CIUDAD = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const ID = /^\d{1,18}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, FECHA = /^\d{4}-\d{2}-\d{2}$/, NEG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;
const limpio = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim() : "");
/* El motivo: de 3 a 300 letras (lo que guardan la base y la librería). */
const motivoDe = (m: unknown) => { const t = limpio(m); return t.length >= 3 && t.length <= 300 ? t : null; };
const listo = () => { revalidatePath("/admin/colas"); revalidatePath("/admin/negocios"); revalidatePath("/admin/usuarios"); revalidatePath("/admin/catalogo"); revalidatePath("/admin"); };
/* Lo que la librería dice que no: se deshace todo lo de la transacción y se devuelve su mensaje. */
class Alto extends Error { constructor(public msg: string) { super(msg); } }
const bi = (x: Bi, E2: EF) => E2(x.es, x.en);
const enCiudad = (s: Staff, ciudad: string | null) => !s.cities.length || (!!ciudad && s.cities.includes(ciudad));

/* La persona del equipo (con su segundo factor) si su rol puede: cada acción dice qué permiso pide. */
async function quien(puede: (s: Staff) => boolean): Promise<Staff | null> {
  const s = await staff();
  return s && puede(s) ? s : null;
}
/* Las licencias de licor las deciden quienes deciden la cola «Licencias» (colas:aprobar y la cola de su rol). */
const LICENCIAS = (s: Staff) => s.puede("colas", "aprobar") && colasVisibles(s).includes("lic");
const NEGOCIOS = (s: Staff) => s.puede("neg", "editar");
const CUENTAS = (s: Staff) => s.puede("usr", "retirar");
const CATALOGO = (s: Staff) => s.puede("cat", "editar");
/* Los casos de la cola «alc» los cierra quien decide esa cola; quitar el alcohol a la cuenta pide además usr:retirar. */
const CASOS = (s: Staff) => s.puede("colas", "aprobar") && colasVisibles(s).includes("alc");

/* La huella de lo que se comparó en el paso 1: si el negocio cambia el número, el documento o la envía otra vez, el paso 2 ya no confirma lo mismo. */
type Huella = { licencia: string; numero: string | null; doc: string | null; evento: string | null };
async function huellaDe(c: PoolClient, licencia: string): Promise<Huella | null> {
  return (await c.query<Huella>(
    `select l.id::text as licencia, l.number as numero, coalesce(al.renew_doc_key, al.doc_key) as doc,
            (select max(e.id)::text from alcohol_license_events e where e.license_id = l.id and e.kind = 'enviada') as evento
       from licenses l join alcohol_licenses al on al.license_id = l.id where l.id = $1::bigint`, [licencia])).rows[0] ?? null;
}
const mismaHuella = (a: Partial<Huella> | null | undefined, b: Huella | null) => !!a && !!b && a.licencia === b.licencia && (a.numero ?? null) === b.numero && (a.doc ?? null) === b.doc && (a.evento ?? null) === b.evento;

/* La licencia de licor viva de un negocio: id, negocio, ciudad (para la acción que viene de la ficha 360). */
async function licDe(c: PoolClient, licencia: string) {
  return (await c.query<{ id: string; negocio: string; ciudad: string; nombre: string }>(
    `select l.id::text, l.business_id as negocio, l.city_id as ciudad, b.name as nombre from licenses l join license_kinds k on k.key = l.kind and k.alcohol
       join businesses b on b.id = l.business_id where l.id = $1::bigint and l.member_id is null for update of l`, [licencia])).rows[0] ?? null;
}

/* ═══ Paso 1 de 2 · Verificar una licencia de licor contra el registro del PLCB (la propone una persona) ═══ */
export type DatosLic = { tipo: string; vence: string; vino: boolean; rtd: boolean; domingo: boolean; transportista: boolean; transportistaVence: string | null };
export async function licAlcProponer(caso: string, d: DatosLic, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(LICENCIAS);
  if (!s) return no(E2("Tu rol no verifica licencias.", "Your role doesn’t verify licenses."));
  const m = motivoDe(motivo);
  if (!ID.test(String(caso))) return no(E2("Ese caso no existe.", "That case does not exist."));
  if (!m) return no(E2("Escribe qué comparaste en el registro (de 3 a 300 letras).", "Write what you compared in the registry (3 to 300 characters)."));
  if (!d || !esTipoLicenciaAlcohol(d.tipo)) return no(E2("Elige el tipo de licencia como sale en el registro.", "Choose the license type as shown in the registry."));
  if (!FECHA.test(String(d.vence))) return no(E2("Escribe el vencimiento como sale en el registro.", "Enter the expiration as shown in the registry."));
  if (!diaReal(String(d.vence)) || (d.transportista && FECHA.test(String(d.transportistaVence)) && !diaReal(String(d.transportistaVence)))) return no(E2(NO_EXISTE.es, NO_EXISTE.en));
  for (const b of [d.vino, d.rtd, d.domingo, d.transportista]) if (typeof b !== "boolean") return no(E2("Marca los permisos como salen en el registro.", "Mark the permits as shown in the registry."));
  if (d.transportista && !FECHA.test(String(d.transportistaVence))) return no(E2("Escribe el vencimiento de la licencia de transportista.", "Enter the transporter license expiration."));
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const q = (await c.query<{ id: string; sujeto: string; ciudad: string | null; status: string }>(
      `select id::text, subject_id as sujeto, city_id as ciudad, status from queue_items where id = $1::bigint and queue = 'lic' for update`, [caso])).rows[0];
    if (!q || !enCiudad(s, q.ciudad)) return E2("Ese caso no existe.", "That case does not exist.");
    if (q.status !== "open") return E2("Este caso ya se decidió.", "This case has already been decided.");
    const l = await licDe(c, q.sujeto);
    if (!l) return E2("Esa licencia no es de licor: se decide con el detalle de siempre.", "That license is not a liquor license: decide it with the usual detail.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (k.desconocido) return E2("No se pudo saber de quién es este caso: lo revisa otra persona del equipo.", "Could not tell whose case this is: another team member reviews it.");
    if (await esSuNegocio(c, s.id, l.negocio, ...k.negocios)) return E2("Este negocio es tuyo: la licencia la verifica otra persona del equipo.", "This business is yours: another team member verifies the license.");
    if ((await c.query(`select 1 from alcohol_confirmaciones where kind = 'licencia_verificar' and subject = $1 and status = 'open' and proposed_at > now() - interval '72 hours'`, [l.id])).rowCount)
      return E2("Ya hay un paso 1 esperando a otra persona.", "A step 1 is already waiting for another person.");
    // Una propuesta vieja (más de 72 h) se cancela sola para dejar la nueva.
    await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where kind = 'licencia_verificar' and subject = $1 and status = 'open'`, [l.id, s.id]);
    const huella = await huellaDe(c, l.id);
    if (!huella) return E2("Esa licencia ya no está.", "That license is gone.");
    const payload = { tipo: d.tipo, vence: d.vence, vino: d.vino, rtd: d.rtd, domingo: d.domingo, transportista: d.transportista, transportistaVence: d.transportista ? d.transportistaVence : null, huella };
    await c.query(`insert into alcohol_confirmaciones (kind, subject, city_id, payload, reason, proposed_by) values ('licencia_verificar', $1, $2, $3::jsonb, $4, $5::uuid)`,
      [l.id, l.ciudad, JSON.stringify(payload), m, s.id]);
    await auditar(c, { actor: s.id, action: "licencia_alcohol.proponer", targetKind: "business", targetId: l.negocio, city: l.ciudad, before: { licencia: "licencia de licor", paso: "en revisión" },
      after: { licencia: "licencia de licor", paso: "paso 1 de 2: falta otra persona", vence: d.vence, ref: { licencia: l.id, caso: q.id } }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Paso 1 listo. Otra persona del equipo la confirma para que valga.", "Step 1 done. Another team member confirms it for it to count.") };
}

/* ═══ Paso 2 de 2 · La confirma OTRA persona (la librería verifica con su sesión; la base exige que no sea la que propuso) ═══ */
export async function licAlcConfirmar(propuesta: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(LICENCIAS);
  if (!s) return no(E2("Tu rol no verifica licencias.", "Your role doesn’t verify licenses."));
  if (!ID.test(String(propuesta))) return no(E2("Ese paso ya no existe.", "That step no longer exists."));
  let aviso: { negocio: string; vence: string; licencia: string } | null = null;
  try {
    const r = await txAcceso({ equipo: s.id }, async (c) => {
      const p = (await c.query<{ licencia: string; ciudad: string | null; payload: DatosLic & { huella?: Partial<Huella> }; propuso: string; vieja: boolean }>(
        `select subject as licencia, city_id as ciudad, payload, proposed_by::text as propuso, proposed_at < now() - interval '72 hours' as vieja
           from alcohol_confirmaciones where id = $1::bigint and kind = 'licencia_verificar' and status = 'open' for update`, [propuesta])).rows[0];
      if (!p || !enCiudad(s, p.ciudad)) return E2("Ese paso ya no existe.", "That step no longer exists.");
      if (await esSuPersona(c, s.id, p.propuso)) return E2("Tú hiciste el paso 1: la confirma otra persona del equipo.", "You did step 1: another team member confirms it.");
      if (p.vieja) return E2("El paso 1 pasó de 72 horas: hay que hacerlo otra vez.", "Step 1 is over 72 hours old: it has to be done again.");
      const l = await licDe(c, p.licencia);
      if (!l) return E2("Esa licencia ya no está.", "That license is gone.");
      if (await esSuNegocio(c, s.id, l.negocio)) return E2("Este negocio es tuyo: la confirma otra persona del equipo.", "This business is yours: another team member confirms it.");
      // Lo que se confirma es lo que se comparó: si la licencia cambió desde el paso 1 (número, documento o un envío nuevo), el paso 1 se cancela.
      if (!mismaHuella(p.payload.huella, await huellaDe(c, l.id))) {
        await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where id = $1::bigint`, [propuesta, s.id]);
        await auditar(c, { actor: s.id, action: "licencia_alcohol.cancelar", targetKind: "business", targetId: l.negocio, city: l.ciudad, before: { paso: "paso 1 de 2" },
          after: { paso: "cancelado: la licencia cambió desde el paso 1", ref: { propuesta, licencia: l.id } }, reason: "La licencia cambió desde el paso 1" });
        return E2("La licencia cambió desde el paso 1 (número, documento o un envío nuevo): el paso 1 se canceló y hay que hacerlo otra vez.", "The license changed since step 1 (number, document or a new submission): step 1 was cancelled and has to be done again.");
      }
      await c.query(`update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint`, [propuesta, s.id]);
      const d = p.payload;
      const v: ResLic = await verificarLicenciaAlcohol(c, { licencia: p.licencia, staff: s.id, tipo: d.tipo, vence: d.vence,
        permisos: { vino: !!d.vino, rtd: !!d.rtd, domingo: !!d.domingo, transportista: !!d.transportista, transportistaVence: d.transportistaVence } });
      if (!v.ok) throw new Alto(bi(v.msg, E2));
      aviso = { negocio: l.negocio, vence: d.vence, licencia: l.id };
      return null;
    });
    if (r) return no(r);
  } catch (e) {
    if (e instanceof Alto) return no(e.msg);
    throw e;
  }
  const a = aviso as { negocio: string; vence: string; licencia: string } | null;
  if (a) await avisarNegocio(a.negocio, "biz_alc_licencia_ok", { fecha: a.vence }, { href: `/panel/${encodeURIComponent(a.negocio)}/entrega`, ref: ["license", a.licencia] }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: E2("Verificada con dos personas. El negocio recibe el aviso.", "Verified by two people. The business gets the notice.") };
}

/* Cancelar un paso 1 (quien lo hizo u otra persona con el mismo permiso), con motivo. */
export async function alcPropuestaCancelar(propuesta: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return no(E2("Tu sesión terminó.", "Your session ended."));
  const m = motivoDe(motivo);
  if (!ID.test(String(propuesta))) return no(E2("Ese paso ya no existe.", "That step no longer exists."));
  if (!m) return no(E2("Escribe el motivo (de 3 a 300 letras).", "Write the reason (3 to 300 characters)."));
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const p = (await c.query<{ kind: string; subject: string; ciudad: string | null }>(
      `select kind, subject, city_id as ciudad from alcohol_confirmaciones where id = $1::bigint and status = 'open' for update`, [propuesta])).rows[0];
    if (!p || (p.ciudad !== null ? !enCiudad(s, p.ciudad) : s.ciudadesRol.length > 0)) return E2("Ese paso ya no existe.", "That step no longer exists.");
    const puede = p.kind === "licencia_verificar" ? LICENCIAS(s) : CATALOGO(s);
    if (!puede) return E2("Tu rol no decide esto.", "Your role doesn’t decide this.");
    // Una licencia es de un negocio: si es el suyo, ni siquiera cancela su paso 1.
    const neg = p.kind === "licencia_verificar" ? (await licDe(c, p.subject))?.negocio ?? null : null;
    if (p.kind === "licencia_verificar" && !neg) return E2("Esa licencia ya no está.", "That license is gone.");
    if (await esSuNegocio(c, s.id, neg)) return E2("Este negocio es tuyo: lo decide otra persona del equipo.", "This business is yours: another team member decides it.");
    await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where id = $1::bigint`, [propuesta, s.id]);
    await auditar(c, { actor: s.id, action: p.kind === "licencia_verificar" ? "licencia_alcohol.cancelar" : "alcohol.propuesta_cancelar", targetKind: neg ? "business" : "alcohol_rule",
      targetId: neg ?? p.subject, city: p.ciudad, before: { paso: "paso 1 de 2" }, after: { paso: "cancelado", ref: { propuesta } }, reason: m });
    return null;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Cancelado. Quedó en la auditoría.", "Cancelled. It’s in the audit log.") };
}

/* ═══ No se pudo verificar (desde la cola) · una persona, con motivo; el negocio ve el motivo ═══ */
export async function licAlcRechazar(caso: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(LICENCIAS);
  if (!s) return no(E2("Tu rol no decide licencias.", "Your role doesn’t decide licenses."));
  const m = motivoDe(motivo);
  if (!ID.test(String(caso))) return no(E2("Ese caso no existe.", "That case does not exist."));
  if (!m) return no(E2("Escribe el motivo para el negocio (de 3 a 300 letras).", "Write the reason for the business (3 to 300 characters)."));
  let neg: string | null = null;
  try {
    const r = await txAcceso({ equipo: s.id }, async (c) => {
      const q = (await c.query<{ id: string; sujeto: string; ciudad: string | null; status: string }>(
        `select id::text, subject_id as sujeto, city_id as ciudad, status from queue_items where id = $1::bigint and queue = 'lic' for update`, [caso])).rows[0];
      if (!q || !enCiudad(s, q.ciudad)) return E2("Ese caso no existe.", "That case does not exist.");
      if (q.status !== "open") return E2("Este caso ya se decidió.", "This case has already been decided.");
      const l = await licDe(c, q.sujeto);
      if (!l) return E2("Esa licencia no es de licor.", "That license is not a liquor license.");
      if (await esSuNegocio(c, s.id, l.negocio)) return E2("Este negocio es tuyo: la revisa otra persona del equipo.", "This business is yours: another team member reviews it.");
      await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where kind = 'licencia_verificar' and subject = $1 and status = 'open'`, [l.id, s.id]);
      const v = await rechazarLicenciaAlcohol(c, { licencia: l.id, staff: s.id, motivo: m });
      if (!v.ok) throw new Alto(bi(v.msg, E2));
      // Una renovación rechazada deja la licencia vigente y su caso abierto: se cierra aquí.
      await c.query(`update queue_items set status = 'decided', decision = 'not_found', reason = $2, decided_by = $3::uuid, decided_at = now() where id = $1::bigint and status = 'open'`, [q.id, m, s.id]);
      await auditar(c, { actor: s.id, action: "licencia_alcohol.rechazar", targetKind: "business", targetId: l.negocio, city: l.ciudad, before: { licencia: "licencia de licor", paso: "en revisión" },
        after: { licencia: "no se pudo verificar", ref: { licencia: l.id, caso: q.id } }, reason: m });
      neg = l.negocio;
      return null;
    });
    if (r) return no(r);
  } catch (e) {
    if (e instanceof Alto) return no(e.msg);
    throw e;
  }
  if (neg) await avisarNegocio(neg, "biz_alc_licencia_no", { motivo: m }, { href: `/panel/${encodeURIComponent(neg)}/entrega`, ref: ["business", neg] }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: E2("Listo. El negocio ve el motivo y puede enviarla otra vez.", "Done. The business sees the reason and can send it again.") };
}

/* ═══ Revocar (cola o Negocio 360) · deja de vender al instante ═══ */
export async function licAlcRevocar(negocio: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(LICENCIAS);
  if (!s) return no(E2("Tu rol no decide licencias.", "Your role doesn’t decide licenses."));
  const m = motivoDe(motivo);
  if (!NEG.test(String(negocio))) return no(E2("Ese negocio no existe.", "That business does not exist."));
  if (!m) return no(E2("Escribe el motivo para el negocio (de 3 a 300 letras).", "Write the reason for the business (3 to 300 characters)."));
  try {
    const r = await txAcceso({ equipo: s.id }, async (c) => {
      const id = (await c.query<{ id: string }>(`select l.id::text from licenses l join license_kinds k on k.key = l.kind and k.alcohol
                                                   where l.business_id = $1 and l.member_id is null and l.status <> 'withdrawn' order by l.created_at desc limit 1`, [negocio])).rows[0]?.id;
      const l = id ? await licDe(c, id) : null;
      if (!l || !enCiudad(s, l.ciudad)) return E2("Ese negocio no tiene licencia de licor.", "That business has no liquor license.");
      if (await esSuNegocio(c, s.id, l.negocio)) return E2("Este negocio es tuyo: la revoca otra persona del equipo.", "This business is yours: another team member revokes it.");
      await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where kind = 'licencia_verificar' and subject = $1 and status = 'open'`, [l.id, s.id]);
      const v = await revocarLicenciaAlcohol(c, { licencia: l.id, staff: s.id, motivo: m });
      if (!v.ok) throw new Alto(bi(v.msg, E2));
      await auditar(c, { actor: s.id, action: "licencia_alcohol.revocar", targetKind: "business", targetId: l.negocio, city: l.ciudad, before: { licencia: "licencia de licor verificada" },
        after: { licencia: "revocada: el alcohol deja de venderse", ref: { licencia: l.id } }, reason: m });
      return null;
    });
    if (r) return no(r);
  } catch (e) {
    if (e instanceof Alto) return no(e.msg);
    throw e;
  }
  await avisarNegocio(negocio, "biz_alc_licencia_revocada", { motivo: m }, { href: `/panel/${encodeURIComponent(negocio)}/entrega`, ref: ["business", negocio] }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: E2("Revocada. Su alcohol dejó de venderse y el negocio recibe el aviso.", "Revoked. Its alcohol stopped selling and the business gets the notice.") };
}

/* ═══ Pausar o reanudar el alcohol de un negocio, o un artículo (Negocio 360) ═══ */
export async function alcNegocioPausa(negocio: string, pausar: boolean, clave: string, motivo: string): Promise<ResAdm> {
  return hacer(negocio, null, pausar, clave, motivo);
}
export async function alcArticuloPausa(negocio: string, item: string, pausar: boolean, clave: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!ID.test(String(item))) return no(E2("Ese artículo no existe.", "That item does not exist."));
  return hacer(negocio, item, pausar, clave, motivo);
}
async function hacer(negocio: string, item: string | null, pausar: boolean, clave: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(NEGOCIOS);
  if (!s) return no(E2("Tu rol no puede pausar el alcohol de un negocio.", "Your role can’t pause a business’s alcohol."));
  const L = pausar ? (item ? MOTIVO_PAUSA_ART : MOTIVO_PAUSA_NEG) : MOTIVO_REANUDAR, m = motivoDe(motivo);
  if (!NEG.test(String(negocio))) return no(E2("Ese negocio no existe.", "That business does not exist."));
  if (typeof pausar !== "boolean" || !Object.hasOwn(L, clave)) return no(E2("Elige el motivo.", "Choose the reason."));
  if (!m) return no(E2("Escribe la explicación para el negocio (de 3 a 300 letras).", "Write the explanation for the business (3 to 300 characters)."));
  let nombreArt = "";
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const b = (await c.query<{ ciudad: string; nombre: string }>(`select city_id as ciudad, name as nombre from businesses where id = $1 for update`, [negocio])).rows[0];
    if (!b || !enCiudad(s, b.ciudad)) return E2("Ese negocio no existe.", "That business does not exist.");
    if (await esSuNegocio(c, s.id, negocio)) return E2("Este negocio es tuyo: lo decide otra persona del equipo.", "This business is yours: another team member decides it.");
    if (item) {
      const it = (await c.query<{ n: string }>(`select coalesce(name->>'es', name->>'en', '') as n from items where id = $1::bigint and business_id = $2 and alcohol_class is not null`, [item, negocio])).rows[0];
      if (!it) return E2("Ese artículo no lleva alcohol.", "That item has no alcohol.");
      nombreArt = it.n;
    }
    const kind = item ? "item" : "business", sujeto = item ?? negocio;
    const ya = (await c.query<{ p: boolean }>(`select alcohol_bloqueado($1, $2) as p`, [kind, sujeto])).rows[0]?.p ?? false;
    if (ya === pausar) return pausar ? E2("Ya está pausado.", "It’s already paused.") : E2("No está pausado.", "It isn’t paused.");
    await c.query(`insert into alcohol_bloqueos (subject_kind, subject_id, business_id, paused, motive, reason, by_staff) values ($1, $2, $3, $4, $5, $6, $7::uuid)`,
      [kind, sujeto, negocio, pausar, clave, m, s.id]);
    await auditar(c, { actor: s.id, action: `alcohol.${item ? "articulo" : "negocio"}.${pausar ? "pausar" : "reanudar"}`, targetKind: "business", targetId: negocio, city: b.ciudad,
      before: { alcohol: ya ? "pausado" : "a la venta", ...(item ? { articulo: nombreArt } : {}) }, after: { alcohol: pausar ? "pausado" : "a la venta", motivo: L[clave]!.es, ...(item ? { articulo: nombreArt, ref: { item } } : {}) }, reason: m });
    return null;
  });
  if (r) return no(r);
  const k = L[clave]!;
  const que = item ? { es: `«${nombreArt}» dejó de mostrarse y venderse.`, en: `“${nombreArt}” stopped showing and selling.` } : { es: "Tus artículos con alcohol dejaron de mostrarse y venderse.", en: "Your alcohol items stopped showing and selling." };
  const queOn = item ? { es: `«${nombreArt}» vuelve a venderse.`, en: `“${nombreArt}” is back on sale.` } : { es: "Tus artículos con alcohol vuelven a venderse.", en: "Your alcohol items are back on sale." };
  await avisarNegocio(negocio, pausar ? "biz_alc_pausa" : "biz_alc_reanuda", { que: pausar ? que : queOn, motivo: pausar ? { es: `${k.es}. ${m}`, en: `${k.en}. ${m}` } : { es: m, en: m } }, { href: `/panel/${encodeURIComponent(negocio)}/entrega`, ref: ["business", negocio] }).catch(() => undefined);
  listo();
  return { ok: true, mensaje: pausar ? E2("Pausado. El negocio recibe el aviso con el motivo.", "Paused. The business gets the notice with the reason.") : E2("Reanudado. El negocio recibe el aviso.", "Resumed. The business gets the notice.") };
}

/* ═══ Quitar o devolver el alcohol a una cuenta (Usuario 360 y la cola «alc») ═══ Lo demás de la cuenta sigue igual. «Orden legal» no se apela. */
async function cuentaSinAlcohol(c: PoolClient, s: Staff, uid: string, quitar: boolean, clave: string, m: string, E2: EF): Promise<string | null> {
  const u = (await c.query<{ ciudad: string | null; staff: boolean }>(
    `select home_city_id as ciudad, exists (select 1 from staff_members x where x.user_id = u.id and x.status = 'active') as staff from users u where id = $1::uuid for update`, [uid])).rows[0];
  if (!u || !enCiudad(s, u.ciudad)) return E2("Esa cuenta no existe.", "That account does not exist.");
  if (await esSuPersona(c, s.id, uid)) return E2("Es tu cuenta (o una que se juntó con la tuya): lo decide otra persona del equipo.", "It’s your account (or one merged with yours): another team member decides.");
  const ya = (await c.query<{ p: boolean }>(`select alcohol_bloqueado('user', $1) as p`, [uid])).rows[0]?.p ?? false;
  if (ya === quitar) return quitar ? E2("Esta cuenta ya no puede pedir alcohol.", "This account already can’t order alcohol.") : E2("Esta cuenta ya puede pedir alcohol.", "This account can already order alcohol.");
  await c.query(`insert into alcohol_bloqueos (subject_kind, subject_id, paused, motive, reason, appealable, by_staff) values ('user', $1, $2, $3, $4, $5, $6::uuid)`,
    [uid, quitar, clave, m, clave !== "orden_legal", s.id]);
  await auditar(c, { actor: s.id, action: quitar ? "alcohol.cuenta.quitar" : "alcohol.cuenta.devolver", targetKind: "user", targetId: uid, city: u.ciudad,
    before: { alcohol: ya ? "sin alcohol" : "puede pedir alcohol" }, after: { alcohol: quitar ? "sin alcohol" : "puede pedir alcohol", motivo: (quitar ? MOTIVO_CUENTA : MOTIVO_REANUDAR)[clave]!.es, apelacion: quitar ? (clave === "orden_legal" ? "sin apelación" : "puede apelar") : "—" }, reason: m });
  return null;
}
async function avisarCuenta(uid: string, quitar: boolean, clave: string, m: string) {
  const k = (quitar ? MOTIVO_CUENTA : MOTIVO_REANUDAR)[clave]!;
  await avisar(uid, quitar ? "alc_cuenta_sin" : "alc_cuenta_con", quitar
    ? { motivo: { es: `${k.es}. ${m}`, en: `${k.en}. ${m}` }, apelar: clave === "orden_legal" ? { es: "Es por una orden legal y no se apela.", en: "It is due to a legal order and can’t be appealed." } : { es: "Si crees que es un error, escríbenos desde Ayuda en tu cuenta y una persona del equipo lo revisa.", en: "If you think it’s a mistake, write to us from Help in your account and a team member reviews it." } }
    : { motivo: m }, { href: "/cuenta", ref: ["user", uid] }).catch(() => undefined);
}
export async function alcCuenta(uid: string, quitar: boolean, clave: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(CUENTAS);
  if (!s) return no(E2("Tu rol no puede cambiar lo que una cuenta puede pedir.", "Your role can’t change what an account can order."));
  const m = motivoDe(motivo);
  if (!UUID.test(String(uid))) return no(E2("Esa cuenta no existe.", "That account does not exist."));
  if (typeof quitar !== "boolean" || !Object.hasOwn(quitar ? MOTIVO_CUENTA : MOTIVO_REANUDAR, clave)) return no(E2("Elige el motivo.", "Choose the reason."));
  if (!m) return no(E2("Escribe el motivo para la persona (de 3 a 300 letras).", "Write the reason for the person (3 to 300 characters)."));
  const r = await txAcceso({ equipo: s.id }, (c) => cuentaSinAlcohol(c, s, uid, quitar, clave, m, E2));
  if (r) return no(r);
  await avisarCuenta(uid, quitar, clave, m);
  listo();
  return { ok: true, mensaje: quitar ? E2("Listo. La persona recibe el aviso con el motivo.", "Done. The person gets the notice with the reason.") : E2("Listo. La persona puede pedir alcohol otra vez.", "Done. The person can order alcohol again.") };
}

/* ═══ Cerrar un caso de la cola «alc» · sin acción, o quitando el alcohol a la cuenta ═══ */
export async function alcCasoCerrar(caso: string, quitar: boolean, clave: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !CASOS(s)) return no(E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue."));
  if (quitar && !s.puede("usr", "retirar")) return no(E2("Tu rol no puede quitar el alcohol a una cuenta: ciérralo sin acción o pásalo a quien pueda.", "Your role can’t remove alcohol from an account: close it with no action or hand it to someone who can."));
  const m = motivoDe(motivo);
  if (!ID.test(String(caso))) return no(E2("Ese caso no existe.", "That case does not exist."));
  if (quitar && !Object.hasOwn(MOTIVO_CUENTA, clave)) return no(E2("Elige el motivo.", "Choose the reason."));
  if (!m) return no(E2("Escribe el motivo (de 3 a 300 letras).", "Write the reason (3 to 300 characters)."));
  let uid = "";
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    const q = (await c.query<{ id: string; sujeto: string; ciudad: string | null; status: string }>(
      `select id::text, subject_id as sujeto, city_id as ciudad, status from queue_items where id = $1::bigint and queue = 'alc' and subject_kind = 'user' for update`, [caso])).rows[0];
    if (!q || !enCiudad(s, q.ciudad)) return E2("Ese caso no existe.", "That case does not exist.");
    if (q.status !== "open") return E2("Este caso ya se decidió.", "This case has already been decided.");
    const k = await partesDelCaso(c, s.id, q.id);
    if (k.desconocido) return E2("No se pudo saber de quién es este caso: lo decide otra persona del equipo.", "Could not tell whose case this is: another team member decides.");
    if (await esSuPersona(c, s.id, ...k.cuentas)) return E2("Este caso es sobre tu cuenta: lo decide otra persona del equipo.", "This case is about your account: another team member decides.");
    uid = q.sujeto;
    if (quitar) { const e = await cuentaSinAlcohol(c, s, q.sujeto, true, clave, m, E2); if (e) return e; }
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4::uuid, decided_at = now() where id = $1::bigint`, [q.id, quitar ? "sin_alcohol" : "sin_accion", m, s.id]);
    await auditar(c, { actor: s.id, action: "alcohol.caso.cerrar", targetKind: "user", targetId: q.sujeto, city: q.ciudad, before: { caso: "abierto" },
      after: { caso: quitar ? "cerrado: sin alcohol" : "cerrado sin acción", ref: { caso: q.id } }, reason: m });
    return null;
  });
  if (r) return no(r);
  if (quitar && uid) await avisarCuenta(uid, true, clave, m);
  listo();
  return { ok: true, mensaje: E2("Caso cerrado. Quedó en la auditoría.", "Case closed. It’s in the audit log.") };
}

/* ═══ Catálogo › Alcohol · una versión nueva de una regla y las zonas sin entrega: una persona propone, OTRA confirma ═══ */
export type DatosRegla = { tipo: string; horas: unknown; horasDomingo: unknown; ml: Record<string, unknown>; entrega: unknown; transportista: boolean; ramp: boolean; soloTarjeta: boolean; unPedidoActivo: boolean; abogado: boolean };
export async function reglaProponer(d: DatosRegla, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(CATALOGO);
  if (!s) return no(E2("Tu rol no cambia reglas.", "Your role doesn’t change rules."));
  // Las reglas son del estado: solo el equipo de todas las ciudades (lo vuelve a exigir nuevaVersionRegla).
  if (s.ciudadesRol.length) return no(E2("Las reglas las cambia el equipo de To’Latino de todas las ciudades.", "The To’Latino team for all cities changes the rules."));
  const m = motivoDe(motivo);
  if (!d || !esTipoLicenciaAlcohol(d.tipo)) return no(E2("Ese tipo de licencia no existe.", "That license type does not exist."));
  if (!m || m.length > 200) return no(E2("Escribe qué cambia y por qué (de 3 a 200 letras).", "Write what changes and why (3 to 200 characters)."));
  const payload = { tipo: d.tipo, horas: d.horas, horasDomingo: d.horasDomingo ?? null, ml: Object.fromEntries(CLASES_ALCOHOL.map((k) => [k, d.ml?.[k]])), entrega: d.entrega,
    transportista: !!d.transportista, ramp: !!d.ramp, soloTarjeta: !!d.soloTarjeta, unPedidoActivo: !!d.unPedidoActivo, abogado: !!d.abogado };
  if (JSON.stringify(payload).length > 4000) return no(E2("La regla es demasiado grande.", "The rule is too large."));
  return proponer(s, "regla_version", d.tipo, null, payload, m, E2);
}
export async function zonaProponer(d: { ciudad: string | null; tipo: string; nombre: string; zips: string[] }, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(CATALOGO);
  if (!s) return no(E2("Tu rol no cambia las direcciones sin alcohol.", "Your role doesn’t change the no-alcohol addresses."));
  const m = motivoDe(motivo), nombre = limpio(d?.nombre);
  if (!d || !esZonaAlcohol(d.tipo)) return no(E2("Elige el tipo de zona.", "Choose the area type."));
  if (d.ciudad !== null && (typeof d.ciudad !== "string" || !CIUDAD.test(d.ciudad))) return no(E2("Esa ciudad no existe.", "That city does not exist."));
  if (d.ciudad === null ? s.ciudadesRol.length > 0 : !enCiudad(s, d.ciudad)) return no(E2("Esa ciudad no es tuya.", "That city isn’t yours."));
  if (nombre.length < 2 || nombre.length > 120) return no(E2("Escribe el nombre de la zona.", "Write the area name."));
  // En orden (como los guarda la base): la zona se nombra por su primer código, el mismo sin importar cómo se escribieron.
  const zips = Array.isArray(d.zips) ? [...new Set(d.zips.map((z) => String(z).trim()).filter(Boolean))].sort() : [];
  if (!zips.length || zips.length > 200 || !zips.every((z) => /^\d{5}$/.test(z))) return no(E2("Pon los códigos postales de 5 números, separados por coma.", "Enter 5-digit ZIP codes, separated by commas."));
  if (!m || m.length > 200) return no(E2("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters)."));
  return proponer(s, "zona_agregar", `${d.ciudad ?? "pa"}:${zips[0]}`, d.ciudad, { ciudad: d.ciudad, tipo: d.tipo, nombre, zips }, m, E2);
}
export async function zonaRetirarProponer(zona: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(CATALOGO);
  if (!s) return no(E2("Tu rol no cambia las direcciones sin alcohol.", "Your role doesn’t change the no-alcohol addresses."));
  const m = motivoDe(motivo);
  if (!ID.test(String(zona))) return no(E2("Esa zona no existe.", "That area does not exist."));
  if (!m || m.length > 200) return no(E2("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters)."));
  const ciudad = await tx(async (c) => (await c.query<{ ciudad: string | null; activa: boolean }>(`select city_id as ciudad, status = 'active' as activa from alcohol_zonas_sin_entrega where id = $1::bigint`, [zona])).rows[0] ?? null);
  if (!ciudad || !ciudad.activa) return no(E2("Esa zona no existe o ya está retirada.", "That area doesn’t exist or is already retired."));
  if (ciudad.ciudad === null ? s.ciudadesRol.length > 0 : !enCiudad(s, ciudad.ciudad)) return no(E2("Esa zona no es de tu ciudad.", "That area isn’t in your city."));
  return proponer(s, "zona_retirar", zona, ciudad.ciudad, { zona }, m, E2);
}
async function proponer(s: Staff, kind: string, subject: string, ciudad: string | null, payload: Record<string, unknown>, m: string, E2: EF): Promise<ResAdm> {
  const r = await txAcceso({ equipo: s.id }, async (c) => {
    if ((await c.query(`select 1 from alcohol_confirmaciones where kind = $1 and subject = $2 and status = 'open' and proposed_at > now() - interval '72 hours'`, [kind, subject])).rowCount)
      return E2("Ya hay un cambio igual esperando a otra persona.", "The same change is already waiting for another person.");
    await c.query(`update alcohol_confirmaciones set status = 'cancelled', decided_by = $3::uuid where kind = $1 and subject = $2 and status = 'open'`, [kind, subject, s.id]);
    const id = (await c.query<{ id: string }>(`insert into alcohol_confirmaciones (kind, subject, city_id, payload, reason, proposed_by) values ($1, $2, $3, $4::jsonb, $5, $6::uuid) returning id::text`,
      [kind, subject, ciudad, JSON.stringify(payload), m, s.id])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: kind === "regla_version" ? "alcohol.regla_proponer" : "alcohol.zona_proponer", targetKind: kind === "regla_version" ? "alcohol_rule" : "alcohol_area",
      targetId: subject, city: ciudad, before: null, after: { paso: "paso 1 de 2: falta otra persona", ref: { propuesta: id } }, reason: m });
    return null;
  }).catch((e: unknown) => {
    // Otra persona propuso lo mismo en el mismo instante (índice único de una propuesta abierta por cambio).
    if ((e as { code?: string })?.code === "23505") return E2("Ya hay un cambio igual esperando a otra persona.", "The same change is already waiting for another person.");
    throw e;
  });
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: E2("Paso 1 listo. Otra persona del equipo lo confirma para que valga.", "Step 1 done. Another team member confirms it for it to count.") };
}
/* Paso 2: OTRA persona confirma la regla o la zona; la librería escribe con su sesión. */
export async function alcCatalogoConfirmar(propuesta: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await quien(CATALOGO);
  if (!s) return no(E2("Tu rol no cambia reglas ni zonas.", "Your role doesn’t change rules or areas."));
  if (!ID.test(String(propuesta))) return no(E2("Ese paso ya no existe.", "That step no longer exists."));
  const n = motivoDe(nota);
  if (!n) return no(E2("Escribe qué revisaste (de 3 a 300 letras).", "Write what you reviewed (3 to 300 characters)."));
  try {
    const r = await txAcceso({ equipo: s.id }, async (c) => {
      const p = (await c.query<{ kind: string; subject: string; ciudad: string | null; payload: Record<string, unknown>; motivo: string; propuso: string; vieja: boolean }>(
        `select kind, subject, city_id as ciudad, payload, reason as motivo, proposed_by::text as propuso, proposed_at < now() - interval '72 hours' as vieja
           from alcohol_confirmaciones where id = $1::bigint and kind in ('regla_version', 'zona_agregar', 'zona_retirar') and status = 'open' for update`, [propuesta])).rows[0];
      if (!p || (p.ciudad !== null ? !enCiudad(s, p.ciudad) : s.ciudadesRol.length > 0)) return E2("Ese paso ya no existe.", "That step no longer exists.");
      if (await esSuPersona(c, s.id, p.propuso)) return E2("Tú lo propusiste: lo confirma otra persona del equipo.", "You proposed it: another team member confirms it.");
      if (p.vieja) return E2("Pasó de 72 horas: hay que proponerlo otra vez.", "It’s over 72 hours old: it has to be proposed again.");
      await c.query(`update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint`, [propuesta, s.id]);
      const x = p.payload as { tipo: string; horas: unknown; horasDomingo: unknown; ml: Record<string, unknown>; entrega: unknown; transportista?: boolean; ramp?: boolean; soloTarjeta?: boolean; unPedidoActivo?: boolean; abogado?: boolean; ciudad?: string | null; nombre: string; zips: unknown };
      const v = p.kind === "regla_version"
        ? await nuevaVersionRegla(c, { staff: s.id, tipo: x.tipo, horas: x.horas, horasDomingo: x.horasDomingo, ml: x.ml, entrega: x.entrega, transportista: !!x.transportista, ramp: !!x.ramp,
            soloTarjeta: !!x.soloTarjeta, unPedidoActivo: !!x.unPedidoActivo, abogado: !!x.abogado, motivo: p.motivo })
        : p.kind === "zona_agregar"
          ? await agregarZona(c, { staff: s.id, ciudad: x.ciudad ?? null, tipo: x.tipo, nombre: x.nombre, zips: x.zips, motivo: p.motivo })
          : await retirarZona(c, { staff: s.id, id: p.subject, motivo: p.motivo });
      if (!v.ok) throw new Alto(bi(v.msg, E2));
      // Quién confirmó y qué revisó (la librería ya dejó el cambio en la auditoría con el motivo de quien lo propuso).
      await auditar(c, { actor: s.id, action: "alcohol.confirmar", targetKind: p.kind === "regla_version" ? "alcohol_rule" : "alcohol_area", targetId: p.subject, city: p.ciudad,
        before: { paso: "paso 1 de 2" }, after: { paso: "confirmado por otra persona", ref: { propuesta } }, reason: n });
      return null;
    });
    if (r) return no(r);
  } catch (e) {
    if (e instanceof Alto) return no(e.msg);
    throw e;
  }
  listo();
  return { ok: true, mensaje: E2("Confirmado por dos personas. Ya rige.", "Confirmed by two people. It applies now.") };
}
