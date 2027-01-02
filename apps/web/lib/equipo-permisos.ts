import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { clienteReservado, CON_PACIENTE, cubre, esParte, sinRepetir, soloProfesional, type Parte } from "./equipo-partes";
import type { Acceso } from "./panel";

/* Equipo E-2 · QUIÉN PUEDE DAR QUÉ (docs/diseno/plan/carril-equipo.md, E-2 reglas 3, 4, 6 y 7). Un solo sitio, siempre dentro de la transacción que cambia algo y con la fila de quien
   actúa y la de la otra persona bloqueadas (en orden, para que dos cambios cruzados no se traben):
   - quien no es dueño solo da o quita partes que él tiene hoy; no toca las suyas; ni cambia ni quita a quien tiene una parte que a él le falta;
   - a quien es dueño nadie le cambia nada;
   - «all» no se da: la lista de partes es cerrada (lib/equipo-partes.ts).
   Guardián equipoNadieSeSubeSolo. */
export type Bi = { es: string; en: string };
type Miembro = { id: string; kind: string; status: string; user_id: string | null; partes: string[]; dicho: boolean; fuera: boolean; envios: number; saliendo: boolean }; // fuera: To’Latino le quitó el acceso al panel
export type Veredicto = { ok: true; m: Miembro } | { ok: false; mensaje: Bi };
const no = (es: string, en: string): Veredicto => ({ ok: false, mensaje: { es, en } });
export const NO_ESTA: Bi = { es: "Esa persona ya no está en tu equipo.", en: "That person is no longer on your team." };
const SIN = { es: "Ya no puedes manejar el equipo de este negocio.", en: "You can no longer manage this business’s team." };

/* El candado del equipo de un negocio: dos cambios a la vez van uno detrás del otro. Siempre ANTES de bloquear una fila (también al aceptar una invitación). */
export async function candadoEquipo(c: PoolClient, negocio: string) {
  await c.query(`select pg_advisory_xact_lock(hashtextextended('equipo:' || $1, 0))`, [negocio]);
}

/* Las partes que llegan de la pantalla: solo las de la lista, sin repetir. null = llegó algo que no es una parte (no se adivina: se rechaza). */
export function partesPedidas(x: unknown): Parte[] | null {
  if (!Array.isArray(x) || x.length > 20 || !x.every(esParte)) return null;
  return sinRepetir([...new Set(x as Parte[])].sort());
}

/* Lo que quien actúa tiene HOY, leído dentro de la transacción (no lo que tenía al abrir la pantalla). null = ya no maneja el equipo. */
async function mias(c: PoolClient, negocio: string, persona: string, fija = true): Promise<string[] | null> {
  if (fija) await c.query(`select 1 from business_members where business_id = $1 and user_id = $2::uuid and status = 'active' order by business_members.id for update`, [negocio, persona]);
  const p = (await c.query<{ partes: string[] }>(`select partes from equipo_hoy where business_id = $1 and user_id = $2::uuid order by 'all' = any(partes) desc limit 1`, [negocio, persona])).rows[0]?.partes;
  return p && (p.includes("all") || p.includes("team")) ? p : null;
}
const cabe = (yo: readonly string[], x: readonly string[]) => x.every((k) => cubre(yo, k));

/* JT · En Doctores, abogados y Niños «Profesional» (solo Hoy y pedidos) todavía no se da: abriría las citas de los clientes de los demás. */
export async function profesionalEspera(c: PoolClient, negocio: string, partes: readonly Parte[]): Promise<Bi | null> {
  const pac = partes.includes("pac"); if (!soloProfesional(partes) && !pac) return null;
  const b = (await c.query<{ cat: string; subs: string[] | null }>(`select category_id as cat, subcategory_ids as subs from businesses where id = $1`, [negocio])).rows[0];
  if (pac && b?.cat !== CON_PACIENTE) return { es: "«Ver motivo y nota del paciente» solo existe en Doctores.", en: "“See the patient’s reason and note” only exists in Doctors." };
  return b && soloProfesional(partes) && clienteReservado(b.cat, b.subs) ? { es: "Solo con «Hoy y pedidos» vería las citas de los clientes de todos. Si atiende citas, dale «Mis citas»: ve solo las suyas.", en: "With only “Today and orders” they would see everyone’s client appointments. If they take bookings, give them “My bookings”: they see only their own." } : null;
}

/* «Clientes» (cli; 1524) existe solo en Comida y con comida.clientes prendido en la ciudad del negocio. Donde no existe no se da; a quien ya la tenía guardada no se la borra otro cambio. */
export async function hayClientes(c: PoolClient, negocio: string): Promise<boolean> {
  return (await c.query<{ si: boolean }>(`select category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', city_id) as si from businesses where id = $1`, [negocio])).rows[0]?.si === true;
}
const SIN_CLIENTES: Bi = { es: "«Clientes» todavía no se puede dar en este negocio.", en: "“Clients” can’t be given in this business yet." };
/* Lo que se guarda donde «Clientes» no existe hoy: lo elegido, con la que ya tenía. «Sin panel» sí lo quita todo. */
export async function conClientesGuardada(c: PoolClient, negocio: string, antes: readonly string[], partes: Parte[]): Promise<Parte[]> {
  return partes.length && !partes.includes("cli") && antes.includes("cli") && !(await hayClientes(c, negocio)) ? [...partes, "cli" as const].sort() : partes;
}

/* ¿Puede tocar a esta persona del equipo? Con `partes`, además, dejarla con esas. `estado`: en qué momento tiene que estar HOY
   (activa, invitada, pide unirse); si otra pantalla ya la aceptó o la quitó, aquí se dice y no se pisa. */
export async function puedeTocar(c: PoolClient, a: Acceso, miembro: string, partes?: readonly Parte[], estado: readonly string[] = ["active"]): Promise<Veredicto> {
  await candadoEquipo(c, a.negocio.id);
  const yo = await mias(c, a.negocio.id, a.yo.id);
  if (!yo) return no(SIN.es, SIN.en);
  const m = (await c.query<Miembro>(`select id::text, kind, status, user_id::text, panel_access as partes, panel_said_at is not null as dicho, panel_off_at is not null as fuera, invite_sends as envios, leaving is not null as saliendo from business_members where id = $1::uuid and business_id = $2 for update`, [miembro, a.negocio.id])).rows[0];
  if (!m || !estado.includes(m.status)) return no(NO_ESTA.es, NO_ESTA.en);
  if (m.saliendo) return no("Esa persona ya está saliendo de tu equipo: solo falta decidir sus citas, en Hoy.", "That person is already leaving your team: only their bookings are left to sort out, in Today."); // ni partes nuevas, ni volver a salir en la página
  if (m.kind === "owner") return no("A quien es dueño nadie le cambia el acceso.", "Nobody changes the owner’s access.");
  if (m.user_id === a.yo.id) return no("Lo tuyo lo cambia otra persona.", "Someone else has to change yours.");
  if (!cabe(yo, m.partes)) return no("Esa persona tiene partes que tú no tienes: lo suyo lo cambia el dueño.", "That person has parts you do not have: the owner changes theirs.");
  if (partes && !cabe(yo, partes)) return no("Solo puedes dar las partes que tú tienes.", "You can only give parts you have.");
  if (partes?.includes("cli") && !m.partes.includes("cli") && !(await hayClientes(c, a.negocio.id))) return { ok: false, mensaje: SIN_CLIENTES };
  const espera = partes ? await profesionalEspera(c, a.negocio.id, partes) : null;
  return espera ? { ok: false, mensaje: espera } : { ok: true, m };
}
/* Al invitar: ¿quien invita puede dar estas partes? */
export async function puedeInvitar(c: PoolClient, a: Acceso, partes: readonly Parte[]): Promise<Bi | null> {
  await candadoEquipo(c, a.negocio.id);
  const yo = await mias(c, a.negocio.id, a.yo.id);
  if (yo && cabe(yo, partes) && partes.includes("cli") && !(await hayClientes(c, a.negocio.id))) return SIN_CLIENTES;
  return !yo ? SIN : cabe(yo, partes) ? null : { es: "Solo puedes dar las partes que tú tienes.", en: "You can only give parts you have." };
}
export async function ponerPartes(c: PoolClient, miembro: string, partes: readonly Parte[], dicho = true, quien: string | null = null) {
  await c.query(`update business_members set panel_access = $2::text[], invited_by = case when status = 'invited' then coalesce($4::uuid, invited_by) else invited_by end, panel_said_at = case when $3::boolean then now() end, updated_at = now() where id = $1::uuid and kind <> 'owner'`, [miembro, partes, dicho, quien]);
}
/* JT · El negocio acaba de pasar a una categoría o especialidad donde «Profesional» no se da: quien lo tenía (o lo traía en su invitación) queda sin él en ese momento. Va después de
   guardar la categoría, en la misma transacción y con candadoEquipo tomado antes que la fila del negocio. Devuelve los avisos: a cada persona y, al dueño, que elija otro puesto. */
export async function quitarProfesional(c: PoolClient, negocio: string): Promise<{ uid: string; tpl: string; vars: Record<string, string>; href: string; ref: [string, string] }[]> {
  const b = (await c.query<{ cat: string; subs: string[] | null; city: string; name: string; dueno: string | null }>(`select category_id as cat, subcategory_ids as subs, city_id as city, name, owner_user_id::text as dueno from businesses where id = $1`, [negocio])).rows[0];
  // Fuera de Doctores no hay pacientes: ese permiso se apaga solo, y no vuelve encendido si el negocio regresa.
  if (b && b.cat !== CON_PACIENTE) await c.query(`with q as (update business_members set panel_access = array_remove(panel_access, 'pac') where business_id = $1 and kind <> 'owner' and 'pac' = any(panel_access) returning id, panel_access)
    insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after, meta) select 'system', 'panel.equipo_permisos', 'business', $1, $2, jsonb_build_object('antes', to_jsonb(q.panel_access || 'pac'::text), 'partes', to_jsonb(q.panel_access)), jsonb_build_object('member', q.id, 'causa', 'cambio_de_categoria') from q`, [negocio, b.city]);
  if (!b || !clienteReservado(b.cat, b.subs)) return [];
  const L = (await c.query<{ id: string; uid: string | null; nombre: string; status: string; partes: string[] }>(`select id::text, user_id::text as uid, display_name as nombre, status, panel_access as partes from business_members where business_id = $1 and status in ('active', 'invited') and kind <> 'owner' order by business_members.id for update`, [negocio])).rows.filter((m) => soloProfesional(m.partes));
  for (const m of L) {
    await ponerPartes(c, m.id, [], false);
    await c.query(`insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after, meta) values ('system', 'panel.equipo_permisos', 'business', $1, $2, $3::jsonb, $4::jsonb)`,
      [negocio, b.city, JSON.stringify({ antes: m.partes, partes: [] }), JSON.stringify({ member: m.id, causa: "cambio_de_categoria" })]);
  }
  const ref: [string, string] = ["business", negocio], avisos = L.filter((m) => m.uid && m.status === "active").map((m) => ({ uid: m.uid!, tpl: "equipo_sin_panel", vars: { negocio: b.name, nombre: m.nombre } as Record<string, string>, href: "/cuenta", ref }));
  if (L.length && b.dueno) avisos.push({ uid: b.dueno, tpl: "biz_equipo_sin_puesto", vars: { negocio: b.name, personas: L.map((m) => m.nombre).join(", ") }, href: `/panel/${negocio}/pagina/equipo`, ref });
  return avisos;
}
/* Lo mismo cuando el equipo de To'Latino fusiona o separa una especialidad: la de varios negocios cambia a la vez. Los candados, en orden y antes que las filas. */
export async function quitarProfesionalTras<T>(c: PoolClient, negocios: string[], aplicar: () => Promise<T>): Promise<{ r: T; avisos: Awaited<ReturnType<typeof quitarProfesional>> }> {
  const L = (await c.query<{ id: string }>(`select distinct business_id as id from business_members where business_id = any($1::text[]) and status in ('active', 'invited') and kind <> 'owner' order by 1`, [negocios])).rows, avisos: Awaited<ReturnType<typeof quitarProfesional>> = [];
  for (const n of L) await candadoEquipo(c, n.id);
  const r = await aplicar();
  for (const n of L) avisos.push(...(await quitarProfesional(c, n.id)));
  return { r, avisos };
}
/* Al aceptar la invitación: las partes que traía valen solo si quien las dio (quien invitó o quien las cambió después; ponerPartes lo anota) las puede dar HOY. Si no, la persona entra al equipo sin partes y el dueño ve «Falta decir qué puede hacer». */
export async function partesAlAceptar(c: PoolClient, miembro: string): Promise<string[]> {
  const m = (await c.query<{ negocio: string; invito: string | null; partes: string[] }>(`select business_id as negocio, invited_by::text as invito, panel_access as partes from business_members where id = $1::uuid and kind <> 'owner'`, [miembro])).rows[0];
  if (!m?.partes.length) return [];
  const yo = m.invito ? await mias(c, m.negocio, m.invito, false) : null; // sin bloquear su fila: el candado del equipo ya lo tiene quien acepta
  const quedan = yo && m.partes.every(esParte) && cabe(yo, m.partes) ? m.partes : [];
  // La invitación de antes de esta regla, o de cuando el negocio era de otra categoría.
  if (quedan.length && (await profesionalEspera(c, m.negocio, quedan as Parte[]))) { await ponerPartes(c, miembro, [], false); return []; }
  if (!quedan.length) await ponerPartes(c, miembro, [], false);
  return quedan;
}
/* Para la pantalla de Equipo: qué abre cada persona, también quien todavía no acepta. */
export async function partesDelEquipo(negocio: string): Promise<Map<string, { partes: string[]; dicho: boolean; fuera: boolean; antes: string[] }>> {
  return new Map((await db().query<{ id: string; partes: string[]; dicho: boolean; fuera: boolean; antes: string[] }>(`select id::text, case when kind = 'renter' then partes_de_renta(panel_access) else panel_access end as partes, panel_said_at is not null as dicho, panel_off_at is not null as fuera, case when panel_said_at is null then coalesce(partes_antes, '{}') else '{}' end as antes from business_members where business_id = $1 and status <> 'removed'`, [negocio])).rows.map((x) => [x.id, x]));
}

/* ¿Esta cuenta ya es de ese equipo, aunque To'Latino le tenga quitado el panel? (Al aceptar a quien pide unirse: no entra dos veces.) */
export async function yaEsDelEquipo(c: PoolClient, negocio: string, persona: string): Promise<boolean> {
  return !!(await c.query(`select 1 from business_members where business_id = $1 and user_id = $2::uuid and status = 'active'`, [negocio, persona])).rowCount;
}

/* JT · Los últimos cambios de lo que abre una persona, con quién y cuándo (de la auditoría). Solo se le enseñan al dueño (la página del panel lo mira). */
export async function cambiosDePartes(negocio: string, miembro: string): Promise<{ at: string; quien: string | null; antes: string[]; partes: string[] }[]> {
  return (await db().query<{ at: string; quien: string | null; antes: string[]; partes: string[] }>(
    `select to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, case when a.actor_kind = 'user' then coalesce(u.first_name, 'Alguien del equipo') end as quien, coalesce(a.after->'antes', '[]'::jsonb) as antes, coalesce(a.after->'partes', '[]'::jsonb) as partes
       from audit_entries a left join users u on u.id = case when a.actor_kind = 'user' then a.actor_id::uuid end
      where a.target_kind = 'business' and a.target_id = $1 and a.action = 'panel.equipo_permisos' and a.meta->>'member' = $2 order by a.at desc limit 8`, [negocio, miembro])).rows;
}
