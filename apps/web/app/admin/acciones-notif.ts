"use server";
/* ADM-NOTIF · editar el texto de una plantilla (ES o EN) y probarla en tu propio teléfono. Permiso notif:editar; todo queda
   en la auditoría con el antes y el después. Se edita el texto que sale: body_plazo si la plantilla lo tiene (0599); si no, body. Un texto nuevo solo usa las variables que la plantilla ya tenía. */
import { auditar, staff } from "@/lib/admin";
import { MUESTRA, variables } from "@/lib/admin-notif";
import { avisar } from "@/lib/avisos";
import { tx } from "@/lib/db";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

export async function plantillaEditar(key: string, lang: "es" | "en", texto: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("notif", "editar")) return { ok: false, mensaje: E2("Tu rol no edita plantillas.", "Your role does not edit templates.") };
  if (lang !== "es" && lang !== "en") return { ok: false, mensaje: E2("Idioma no válido.", "Invalid language.") };
  const t = String(texto ?? "").replace(/\s+/g, " ").trim(), m = String(motivo ?? "").trim();
  if (!m) return { ok: false, mensaje: E2("Escribe el motivo del cambio.", "Write the reason for the change.") };
  if (t.length < 8) return { ok: false, mensaje: E2("El texto es muy corto.", "The text is too short.") };
  return tx(async (c) => {
    const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
    const p = (await c.query<{ sms: boolean; plazo: boolean; body: { es: string; en: string } }>(`select sms, body_plazo is not null as plazo, coalesce(body_plazo, body) as body from notif_templates where key = $1 for update`, [String(key)])).rows[0];
    if (!p) return { ok: false as const, mensaje: E2("Esa plantilla no existe.", "That template does not exist.") };
    const max = p.sms ? 160 : 300;
    if (t.length > max) return { ok: false as const, mensaje: E2(`Máximo ${max} caracteres${p.sms ? " (también sale como SMS)" : ""}.`, `Maximum ${max} characters${p.sms ? " (it also goes out as SMS)" : ""}.`) };
    const permitidas = new Set([...variables(p.body.es), ...variables(p.body.en)]), malas = variables(t).filter((v) => !permitidas.has(v));
    if (malas.length) return { ok: false as const, mensaje: E2(`Esta plantilla no conoce ${malas.map((v) => `{${v}}`).join(", ")}. Usa: ${[...permitidas].map((v) => `{${v}}`).join(", ")}.`, `This template does not know ${malas.map((v) => `{${v}}`).join(", ")}. Use: ${[...permitidas].map((v) => `{${v}}`).join(", ")}.`) };
    if (t === p.body[lang]) return { ok: false as const, mensaje: E2("Es el mismo texto.", "It's the same text.") };
    // 9l · El código para entrar: el texto se edita, pero sin {codigo} el SMS no serviría.
    if (String(key) === "cuenta_codigo" && !t.includes("{codigo}")) return { ok: false as const, mensaje: E2("El texto del código para entrar tiene que llevar {codigo}.", "The sign-in code text must include {codigo}.") };
    // 24 dic · El aviso fijo por WhatsApp y SMS: el texto se edita, pero nunca sin los dos números (también lo exige la base, 1230).
    if (String(key) === "canal_aviso_fijo" && !(/\b911\b/.test(t) && /\b988\b/.test(t))) return { ok: false as const, mensaje: E2("Este texto tiene que llevar el 911 y el 988.", "This text must include 911 and 988.") };
    const col = p.plazo ? "body_plazo" : "body";
    await c.query(`update notif_templates set ${col} = jsonb_set(${col}, array[$2], to_jsonb($3::text)), edited_by = $4, updated_at = now() where key = $1`, [String(key), lang, t, s.id]);
    await auditar(c, { actor: s.id, action: "notificaciones.plantilla", targetKind: "notif_template", targetId: String(key), before: { [lang]: p.body[lang] }, after: { [lang]: t }, reason: m });
    return { ok: true as const, mensaje: E2("Guardada. Los avisos nuevos salen con este texto.", "Saved. New notices go out with this text.") };
  });
}

export async function plantillaProbar(key: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("notif", "editar")) return { ok: false, mensaje: E2("Tu rol no prueba plantillas.", "Your role does not test templates.") };
  await avisar(s.id, String(key), MUESTRA, { href: "/avisos" });
  await tx((c) => auditar(c, { actor: s.id, action: "notificaciones.probar", targetKind: "notif_template", targetId: String(key), after: { a: "mi teléfono" } }));
  return { ok: true, mensaje: E2("Enviada a tu bandeja. Mírala en la campana.", "Sent to your inbox. Check it in the bell.") };
}

/* 8c · El push de una plantilla (Notificaciones › Plantillas): va o no por push, texto genérico (Salud, Niños, Soporte, sanciones y cuenta no se
   pueden destapar: la base y esta acción lo impiden) y qué app lo abre. Permiso notif:editar, con motivo y auditoría antes → después. */
const APPS_PUSH = ["cliente", "negocio", "delivery", "checkin"] as const;
export async function plantillaPush(key: string, campo: string, valor: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("notif", "editar")) return { ok: false, mensaje: E2("Tu rol no edita plantillas.", "Your role does not edit templates.") };
  const m = String(motivo ?? "").trim().slice(0, 300);
  if (!m) return { ok: false, mensaje: E2("Escribe el motivo del cambio.", "Write the reason for the change.") };
  if (!["push", "priv", "app"].includes(campo)) return { ok: false, mensaje: E2("Ese cambio no existe.", "That change does not exist.") };
  if (campo === "app" && !(APPS_PUSH as readonly string[]).includes(valor)) return { ok: false, mensaje: E2("Esa app no existe.", "That app does not exist.") };
  return tx(async (c) => {
    const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
    const p = (await c.query<{ push: boolean; priv: boolean; app: string; fija: boolean }>(
      `select push, push_private as priv, app, (key ~ '^(sal_|biz_sal_|nin_|ninos_|cuenta_)' or grp in ('support', 'mod')) as fija from notif_templates where key = $1 for update`, [String(key)])).rows[0];
    if (!p) return { ok: false as const, mensaje: E2("Esa plantilla no existe.", "That template does not exist.") };
    if (campo === "priv" && p.fija && valor !== "si") return { ok: false as const, mensaje: E2("Lo de Salud, Niños, Soporte, sanciones y cuenta siempre va con el texto genérico.", "Health, Kids, Support, penalties and account notices always go with the generic text.") };
    const col = campo === "push" ? "push" : campo === "priv" ? "push_private" : "app";
    const nuevo: string | boolean = campo === "app" ? valor : valor === "si";
    const antes: string | boolean = campo === "push" ? p.push : campo === "priv" ? p.priv : p.app;
    if (antes === nuevo) return { ok: false as const, mensaje: E2("Ya está así.", "It is already like that.") };
    await c.query(`update notif_templates set ${col} = $2, edited_by = $3, updated_at = now() where key = $1`, [String(key), nuevo, s.id]);
    const etq = campo === "push" ? "Push" : campo === "priv" ? "Texto genérico" : "Abre en";
    const ver = (x: string | boolean) => (typeof x === "boolean" ? (x ? "sí" : "no") : x);
    await auditar(c, { actor: s.id, action: "notificaciones.push", targetKind: "notif_template", targetId: String(key), before: { [etq]: ver(antes) }, after: { [etq]: ver(nuevo) }, reason: m });
    return { ok: true as const, mensaje: E2("Guardado. Los avisos nuevos salen así.", "Saved. New notices go out like this.") };
  });
}
