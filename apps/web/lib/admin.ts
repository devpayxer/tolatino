import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { codigoDeArranqueValido } from "./arranque";
import { ipCliente, yo, type Yo } from "./cuenta";
import { db, tx } from "./db";
import { estadoDosPasos, type Dos } from "./equipo/dos-pasos";
import { entrarYVolver, RUTA_ADMIN, SESION_TERMINO } from "./sesion-termino";

/* Super Admin: quién es del equipo, qué puede hacer y el rastro de cada acción.
   Regla: el permiso se revisa SIEMPRE aquí (servidor). La pantalla solo esconde lo que no puedes. */

export type Accion = "ver" | "editar" | "aprobar" | "retirar" | "exportar" | "encender"; // «encender»: solo cat (0523, CA-4): encender el catálogo de una categoría y cambiar el tipo de una subcategoría
/* `cities` = las ciudades que ve ESTA vista (vacío = todas): las del rol, o la UNA que la persona eligió en el selector del encabezado (9n-3).
   Casi 270 consultas filtran con `s.cities`, así que el selector filtra todas las secciones a la vez sin tocar ninguna. Una ciudad elegida NUNCA da más
   alcance que el rol: debe estar entre las del rol. `ciudadesRol` son las del rol (vacío = todas) y `ciudadVista` la elegida (null = «Todas»).
   Lo que se exige de «alguien con todas las ciudades» (`!s.cities.length`) se vuelve más estricto mientras hay una elegida, nunca menos. */
export type Staff = Yo & { role: string; roleName: string; roleNameEn?: string; cities: string[]; ciudadesRol: string[]; ciudadVista: string | null; puede: (s: string, a: Accion) => boolean; colas: string[] };
export const COOKIE_CIUDAD = "tl_adm_ciudad";


/* La fila del equipo de una persona (rol, ciudades y permisos), SIN mirar el segundo factor. Solo la usan staff() y la pantalla de los dos pasos. */
async function filaEquipo(u: Yo): Promise<Staff | null> {
  // 9n · Las colas que ve su rol (queue_roles, editable por un Admin en Colas).
  const r = await db().query<{ role: string; role_name: string; role_name_en: string | null; cities: string[]; perms: string[] | null; colas: string[] }>(
    `select m.role, r.name->>'es' as role_name, r.name->>'en' as role_name_en, m.cities,
            array_agg(p.section || ':' || p.action) filter (where p.allowed) as perms,
            array(select q.queue from queue_roles q where q.role = m.role and q.allowed) as colas
       from staff_members m join staff_roles r on r.key = m.role
       left join role_permissions p on p.role = m.role
      where m.user_id = $1 and m.status = 'active'
      group by m.role, r.name, m.cities`,
    [u.id],
  );
  const m = r.rows[0];
  if (!m) return null;
  const set = new Set(m.perms ?? []);
  const rol = m.cities ?? [];
  let vista: string | null = null;
  try {
    const c = (await cookies()).get(COOKIE_CIUDAD)?.value ?? "";
    if (/^[a-z0-9-]{2,24}$/.test(c) && (!rol.length || rol.includes(c)) && (await db().query("select 1 from cities where id = $1", [c])).rowCount) vista = c;
  } catch { /* sin petición (barrido, prueba): sin ciudad elegida */ }
  return { ...u, role: m.role, roleName: m.role_name, roleNameEn: m.role_name_en ?? m.role_name, cities: vista ? [vista] : rol, ciudadesRol: rol, ciudadVista: vista, puede: (s, a) => set.has(`${s}:${a}`), colas: m.colas ?? [] };

}

/* ADM-11 · La sesión del equipo venció a media acción, con una pantalla de /admin abierta. Ni se cambia de pantalla (se perdía lo escrito) ni se dice «tu rol no puede»
   (no es verdad): falla con su marca, antes de tocar nada, y conRed (lib/con-red.ts) lo dice. Fuera de /admin, al abrir una página y en los dos pasos, sigue como siempre. */
async function cortarAccion(u: Yo | null): Promise<void> {
  const h = await headers(), ruta = h.get(RUTA_ADMIN);
  if (!h.has("next-action") || !ruta || /^\/admin\/dos-pasos(\W|$)/.test(ruta)) return;
  if (!u || ((await estadoDosPasos(u)).estado !== "ok" && (await filaEquipo(u)))) throw Object.assign(new Error("La sesión del equipo terminó"), { digest: SESION_TERMINO });
}
/* 9j · Del equipo Y con el segundo factor dado en ESTA sesión (lib/equipo/dos-pasos.ts): sin eso, null (ninguna pantalla, acción ni ruta del
   Super Admin abre; guardián equipoConDosPasos). */
export async function staff(): Promise<Staff | null> {
  const u = await yo();
  await cortarAccion(u);
  if (!u) return null;
  const s = await filaEquipo(u);
  if (!s) return null;
  if ((await estadoDosPasos(u)).estado !== "ok") return null;
  return s;
}

/* 9j · Para el marco del Super Admin y la pantalla de los dos pasos: ¿es del equipo? y ¿ya dio su segundo factor? */
export async function miembroEquipo(): Promise<{ staff: Staff; dos: Dos } | null> {
  const u = await yo();
  if (!u) return null;
  const s = await filaEquipo(u);
  if (!s) return null;
  return { staff: s, dos: await estadoDosPasos(u) };
}

/* Sin cuenta → a entrar. Sin permiso → al inicio del admin con aviso (nunca un error en pantalla). */
export async function requerir(seccion: string, accion: Accion = "ver"): Promise<Staff> {
  const m = await miembroEquipo();
  if (!m || m.dos.estado !== "ok") await cortarAccion(await yo());
  if (!m) redirect(entrarYVolver((await headers()).get(RUTA_ADMIN)));
  // 9j · Del equipo pero sin el segundo factor de esta sesión: a la pantalla de los dos pasos (nunca a la sección).
  if (m.dos.estado !== "ok") redirect("/admin/dos-pasos");
  const s = m.staff;
  if (!s.puede(seccion, accion)) {
    if (seccion === "home") redirect("/cuenta");
    redirect(`/admin?sin=${encodeURIComponent(`${seccion}:${accion}`)}`);
  }
  return s;
}

/* Auditoría: solo se agrega (la tabla lo impone con un trigger). */
export async function auditar(
  c: Pick<PoolClient, "query">,
  a: { actor: string; action: string; targetKind: string; targetId?: string | null; city?: string | null; before?: unknown; after?: unknown; reason?: string | null },
) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
     values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null],
  );
}

/* Código de arranque: convierte en Admin a la persona que lo escribe, SOLO si todavía no hay ningún Admin.
   Solo su huella (sha256), y la de CADA entorno (lib/arranque.ts: en producción, la sellada de los secretos; nunca la del repo); el código se entrega
   una vez al fundador y queda inútil al usarse. */

export async function hayAdmin(): Promise<boolean> {
  const r = await db().query("select 1 from staff_members where role = 'admin' and status = 'active' limit 1");
  return (r.rowCount ?? 0) > 0;
}

/* 10 dic (E4, revisión) · Los intentos FALLIDOS tienen tope, por persona (ARRANQUE_TOPE_USUARIO) y por conexión (ARRANQUE_TOPE_IP), en ventanas de 10
   minutos compartidas entre procesos (lib/topes.ts, rate_counters; la clave es la huella, nunca la IP ni el id). Con el tope lleno no se mira el código.
   Cada intento fallido deja su fila de auditoría (equipo.arranque_fallido, con el motivo: código, tope o ya hay Admin; NUNCA el código). Si la base no
   responde, el tope cuenta como lleno (cerrado). Guardián arranqueConHuellaDelEntorno; prueba segent9b. */
export const ARRANQUE_TOPE_USUARIO = 5, ARRANQUE_TOPE_IP = 20, ARRANQUE_VENTANA_S = 600;
export type Arranque = "ok" | "no" | "espera";
async function arranqueFallido(uid: string, ip: string, motivo: "codigo" | "tope" | "ya_hay_admin"): Promise<void> {
  const T = await import("./topes");
  if (motivo !== "tope") {
    await T.sumarTope("arranque_usuario", uid, { ventanaS: ARRANQUE_VENTANA_S }).catch(() => undefined);
    await T.sumarTope("arranque_ip", ip, { ventanaS: ARRANQUE_VENTANA_S }).catch(() => undefined);
  }
  await auditar(db(), { actor: uid, action: "equipo.arranque_fallido", targetKind: "staff", targetId: uid, after: { motivo }, reason: "Intento fallido del código de arranque" }).catch(() => undefined);
}

export async function arrancar(codigo: string): Promise<Arranque> {
  const u = await yo();
  if (!u || !u.first_name) return "no";
  const T = await import("./topes"), ip = (await ipCliente()) ?? "sin-ip";
  if ((await T.cuentaTope("arranque_usuario", u.id, ARRANQUE_VENTANA_S)) >= ARRANQUE_TOPE_USUARIO || (await T.cuentaTope("arranque_ip", ip, ARRANQUE_VENTANA_S)) >= ARRANQUE_TOPE_IP) {
    await arranqueFallido(u.id, ip, "tope");
    return "espera";
  }
  if (!codigoDeArranqueValido(codigo)) { await arranqueFallido(u.id, ip, "codigo"); return "no"; }
  const r = await tx(async (c) => {
    await c.query("lock table staff_members in exclusive mode");
    const ya = await c.query("select 1 from staff_members where role = 'admin' and status = 'active' limit 1");
    if ((ya.rowCount ?? 0) > 0) return false;
    const usado = await c.query("select 1 from platform_config where key = 'admin_arranque_usado'");
    if ((usado.rowCount ?? 0) > 0) return false;
    await c.query("insert into staff_members (user_id, role) values ($1, 'admin')", [u.id]);
    await c.query(`insert into platform_config (key, value, note) values ('admin_arranque_usado', to_jsonb(now()), 'Código de arranque del primer Admin: usado')`);
    await auditar(c, { actor: u.id, action: "equipo.arranque", targetKind: "staff", targetId: u.id, after: { role: "admin" }, reason: "Primer Admin con el código de arranque" });
    return true;
  });
  if (!r) { await arranqueFallido(u.id, ip, "ya_hay_admin"); return "no"; }
  return "ok";
}
