"use server";
/* Acciones del Super Admin. Cada una: permiso en el servidor → cambio → auditoría con motivo, en una transacción.
   Las server actions de Next ya rechazan peticiones de otro origen. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { arrancar, auditar, COOKIE_CIUDAD, requerir, staff, type Accion } from "@/lib/admin";
import { normalizarTelefono } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { cookieSegura } from "@/lib/cookie-segura";
import { esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

export type Resultado = { ok: boolean; mensaje?: string };
const motivoOk = (m: unknown) => (typeof m === "string" ? m.trim().slice(0, 500) : "");

export async function accionArranque(_: Resultado | null, f: FormData): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const r = await arrancar(String(f.get("codigo") ?? ""));
  if (r === "espera") return { ok: false, mensaje: E2("Demasiados intentos. Espera 10 minutos e intenta otra vez.", "Too many tries. Wait 10 minutes and try again.") };
  if (r !== "ok") return { ok: false, mensaje: E2("Ese código no sirve, o ya hay un Admin.", "That code does not work, or there is already an Admin.") };
  redirect("/admin");
}

export async function cambiarPermiso(_: Resultado | null, f: FormData): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("sys", "editar");
  const role = String(f.get("rol")), section = String(f.get("seccion")), action = String(f.get("accion")) as Accion;
  const motivo = motivoOk(f.get("motivo"));
  if (!motivo) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  if (role === "admin" && section === "sys") return { ok: false, mensaje: E2("El Admin no puede perder Sistema: te quedarías sin poder deshacerlo.", "The Admin can't lose System: you would be left unable to undo it.") };
  // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», Sistema › Equipo) · Nadie se da más permisos a sí mismo por la matriz: los de su propio rol los
  // cambia un Admin (el Admin ya los tiene todos y no pierde Sistema). Guardián equipoNoActuaSobreSuNegocio.
  if (role === s.role && s.role !== "admin") return { ok: false, mensaje: dosIdiomas((await idioma()) !== "en", "Los permisos de tu propio rol los cambia un Admin.", "Your own role’s permissions are changed by an Admin.") };
  await tx(async (c) => {
    const r = await c.query<{ allowed: boolean }>(
      `update role_permissions set allowed = not allowed, updated_at = now(), updated_by = $4
        where role = $1 and section = $2 and action = $3 returning allowed`,
      [role, section, action, s.id],
    );
    if (!r.rows[0]) throw new Error("permiso no encontrado");
    await auditar(c, { actor: s.id, action: "equipo.permiso", targetKind: "role_permission", targetId: `${role}/${section}/${action}`, before: { allowed: !r.rows[0].allowed }, after: { allowed: r.rows[0].allowed }, reason: motivo });
  });
  revalidatePath("/admin/permisos");
  return { ok: true };
}

export async function agregarMiembro(_: Resultado | null, f: FormData): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("sys", "editar");
  const tel = normalizarTelefono(String(f.get("telefono") ?? "")), role = String(f.get("rol") ?? ""), motivo = motivoOk(f.get("motivo"));
  if (!tel) return { ok: false, mensaje: E2("Revisa el teléfono (10 dígitos).", "Check the phone number (10 digits).") };
  if (!motivo) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  let sinCuenta = false; // S-45 · no hay cuenta con ese teléfono: queda en la auditoría
  const res = await tx(async (c) => {
    const u = await c.query<{ id: string; first_name: string | null }>("select id, first_name from users where phone = $1 and status <> 'deleted'", [tel]);
    if (!u.rows[0]) { sinCuenta = true; return E2("La persona tiene que crear su cuenta primero (entrar con su teléfono).", "The person has to create their account first (sign in with their phone)."); }
    // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», Sistema › Equipo) · Con el teléfono de su propia persona (su cuenta, una que se juntó con la
    // suya o la cuenta en que terminó), «on conflict do update» le cambiaba el rol a quien lo usa: su rol lo cambia otra persona del equipo. Antes del
    // insert. Guardián equipoNoActuaSobreSuNegocio.
    if (await esSuPersona(c, s.id, u.rows[0].id)) return E2("Ese teléfono es de tu cuenta, o de una que se juntó con la tuya: tu rol lo cambia otra persona del equipo.", "That phone belongs to your account, or one merged with yours: another team member changes your role.");
    const ok = await c.query("select 1 from staff_roles where key = $1", [role]);
    if (!ok.rowCount) return E2("Rol no válido.", "Invalid role.");
    const antes = await c.query<{ role: string; status: string }>("select role, status from staff_members where user_id = $1", [u.rows[0].id]);
    await c.query(
      `insert into staff_members (user_id, role, added_by) values ($1, $2, $3)
       on conflict (user_id) do update set role = excluded.role, status = 'active', updated_at = now()`,
      [u.rows[0].id, role, s.id],
    );
    await auditar(c, { actor: s.id, action: "equipo.miembro", targetKind: "staff", targetId: u.rows[0].id, before: antes.rows[0] ?? null, after: { role, status: "active" }, reason: motivo });
    return null;
  }).finally(async () => { if (sinCuenta) await (await import("@/lib/admin-busqueda-rastro")).rastroSinResultado(s, { tel }, "sistema.equipo"); });
  if (res) return { ok: false, mensaje: res };
  revalidatePath("/admin/equipo");
  return { ok: true, mensaje: E2("Listo: ya es parte del equipo.", "Done: they are now part of the team.") };
}

/* 9j · Restablecer los dos pasos de OTRA persona del equipo (perdió el teléfono y los códigos de recuperación): su app de códigos queda revocada y sus
   sesiones vuelven a pedir el segundo factor. Solo sys:editar, nunca a uno mismo, con motivo, auditoría y aviso. */
export async function restablecerDosPasos(_: Resultado | null, f: FormData): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("sys", "editar");
  const id = String(f.get("usuario") ?? ""), motivo = motivoOk(f.get("motivo"));
  if (!motivo || motivo.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  if (id === s.id) return { ok: false, mensaje: E2("Tus propios dos pasos los restablece otra persona del equipo.", "Someone else on the team resets your own two-step sign-in.") };
  const { restablecerEn, avisarRestablecido } = await import("@/lib/equipo/dos-pasos");
  const hecho = await tx(async (c) => {
    if (!(await c.query("select 1 from staff_members where user_id = $1 and status = 'active'", [id])).rowCount) return false;
    const ok = await restablecerEn(c, s.id, id, motivo);
    if (ok) await auditar(c, { actor: s.id, action: "equipo.dos_pasos.restablecer", targetKind: "staff", targetId: id, before: { segundo_factor: "app de códigos" }, after: { segundo_factor: "por dar de alta" }, reason: motivo });
    return ok;
  });
  if (!hecho) return { ok: false, mensaje: E2("No tenía nada que restablecer.", "There was nothing to reset.") };
  await avisarRestablecido(id);
  revalidatePath("/admin/sistema");
  return { ok: true, mensaje: E2("Listo: da de alta su app de códigos otra vez al entrar.", "Done: they set up their code app again when they sign in.") };
}

export async function quitarMiembro(_: Resultado | null, f: FormData): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("sys", "editar");
  const id = String(f.get("usuario") ?? ""), motivo = motivoOk(f.get("motivo"));
  if (!motivo) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  if (id === s.id) return { ok: false, mensaje: E2("No puedes quitarte a ti mismo.", "You can't remove yourself.") };
  await tx(async (c) => {
    const r = await c.query<{ role: string }>("update staff_members set status = 'removed', updated_at = now() where user_id = $1 and status <> 'removed' returning role", [id]);
    if (r.rows[0]) await auditar(c, { actor: s.id, action: "equipo.quitar", targetKind: "staff", targetId: id, before: { role: r.rows[0].role, status: "active" }, after: { status: "removed" }, reason: motivo });
  });
  revalidatePath("/admin/equipo");
  return { ok: true };
}

/* 9n-3 · El selector de ciudad del encabezado: solo cambia lo que VE esta persona (cookie propia, nada en la base, sin auditoría); nunca da más
   alcance que su rol. null = «Todas» (las de su rol). */
export async function elegirCiudad(id: string | null): Promise<Resultado> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Sin acceso.", "No access.") };
  const jar = await cookies();
  if (!id) { jar.delete({ name: COOKIE_CIUDAD, path: "/admin" }); revalidatePath("/admin", "layout"); return { ok: true }; }
  if (!/^[a-z0-9-]{2,24}$/.test(id) || (s.ciudadesRol.length && !s.ciudadesRol.includes(id))) return { ok: false, mensaje: E2("Esa ciudad no es de tu rol.", "That city is not in your role's scope.") };
  if (!(await db().query("select 1 from cities where id = $1", [id])).rowCount) return { ok: false, mensaje: E2("Esa ciudad no existe.", "That city does not exist.") };
  jar.set(COOKIE_CIUDAD, id, { path: "/admin", httpOnly: true, sameSite: "lax", secure: await cookieSegura(), maxAge: 60 * 60 * 24 * 30 });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
