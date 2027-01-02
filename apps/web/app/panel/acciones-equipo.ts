"use server";
import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { mismoOrigen, normalizarTelefono } from "@/lib/cuenta";
import { db, tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { dichas, partesDeRenta, sinClientes, type Parte } from "@/lib/equipo-partes";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { candadoEquipo, conClientesGuardada, hayClientes, partesPedidas, ponerPartes, profesionalEspera, puedeInvitar, puedeTocar, yaEsDelEquipo, type Veredicto } from "@/lib/equipo-permisos";
import { empezarSalida, esSalida, queTiene, resolverLoSuyo, sinDevolver, soltarLoSuyo, type Hecho, type QueTiene, type Salida, terminarSalidas } from "@/lib/equipo-salida";
import { semanaValida } from "@/lib/panel-reglas";
import { desdeFuera } from "@/lib/puerta-aparatos";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import type { ListaFuera } from "@/lib/cierre-txt";
import { mirandoEn } from "@/lib/fuera-de-horario";
import { mirando } from "./mirando";

/* Tu página · Equipo (dash2-stf.js): invitar por SMS, reenviar, cancelar, aceptar a quien pide unirse, lo que pone el
   negocio de cada persona, si sale en la página y quitar del equipo. Nada se borra: estados ('removed' + motivo).
   Solo sale quien aceptó; la foto, la bio y los idiomas los pone cada persona (el dueño, los suyos). */
type Bi = { es: string; en: string };
export type ResEq = { ok: true; sms?: boolean } | { ok: false; mensaje: Bi };
type ConDentro = ResEq & { dentro?: ListaFuera };
const no = (es: string, en: string): ResEq => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const limpio = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const limpioArea = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max) : "");
const NO_RENTA = ["NEG-FOOD", "NEG-MERC", "NEG-TIENDA", "NEG-NOCHE", "NEG-BELL"];

async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "team") : null; // E-2 · Equipo es su propia parte («team»)
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, mid: string, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, meta) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null), JSON.stringify({ member: mid })]);
}
/* E-2 · Una regla del equipo que dice que no, dentro de la transacción: se deshace todo y sale su mensaje. */
class NoToca extends Error { constructor(readonly mensaje: Bi) { super("equipo"); } }
const MUCHOS_SMS: Bi = { es: "Ya le mandamos varias veces el SMS. Llámale para que lo busque.", en: "We already texted several times. Call them to find it." };
const exige = (v: Veredicto) => { if (!v.ok) throw new NoToca(v.mensaje); return v.m; };
/* S-67 · Dar acceso al equipo es meter a alguien: no se hace desde un teléfono que está fuera de la puerta de este negocio (lib/puerta-aparatos.ts). Quitarlo, sí. */
async function desdeDentro(c: PoolClient, a: Acceso) { const f = await desdeFuera(a.negocio.id, a.yo.id, c); if (f) throw new NoToca(f.msg); }
async function cambio(f: (c: PoolClient) => Promise<void>): Promise<ResEq> {
  try { await tx(f); return { ok: true }; } catch (e) { if (e instanceof NoToca) return { ok: false, mensaje: e.mensaje }; throw e; }
}
type Fila = { id: string; kind: string; status: string; user_id: string | null; display_name: string; invite_sends: number; invited_at: string | null };
async function persona(a: Acceso, mid: unknown): Promise<Fila | null> {
  if (typeof mid !== "string" || !UUID.test(mid)) return null;
  return (await db().query<Fila>(`select id, kind, status, user_id, display_name, invite_sends, invited_at from business_members where id = $1 and business_id = $2`, [mid, a.negocio.id])).rows[0] ?? null;
}
/* 9l · El SMS de invitación (L106, L980): «{Negocio} te invitó a su equipo en To'Latino como {rol}. Tu código de invitación: {código}. Vence en 7 días.»,
   como la invitación de porteros: avisarTelefono (si el número ya tiene cuenta, también le llega a su campana; si no, solo el SMS, cifrado). Sale por el
   único camino de los SMS (reintentos y estado de entrega). 9n-2: el SMS lleva el enlace `/e/{código}` (lib/equipo-invitacion.ts: un solo uso, vence a los 7 días, solo con el teléfono invitado).
   Seguridad · S-45 · Devuelve si se espera que el SMS le llegue ahora (smsLlegaAhora: si hay envío, el STOP de ese número y la hora de la ciudad del negocio): responde
   igual, y tarda igual, tenga o no cuenta ese teléfono. El aviso sale después de responder (trasResponder) y lo que devuelve no sale de aquí. Guardián respuestaIgualConOSinCuenta. */
async function enviarInvitacion(a: Acceso, tel: string | null, code: string, rol: string): Promise<boolean> {
  if (!tel) return false;
  const { avisarTelefono, smsLlegaAhora } = await import("@/lib/avisos");
  await (await import("@/lib/tras-responder")).trasResponder("aviso equipo_invitado", () => avisarTelefono(tel, "equipo_invitado", { negocio: a.negocio.name, rol: rol || { es: "equipo", en: "team" } }, { href: `/e/${code}`, ref: ["business", a.negocio.id], city: a.negocio.city_id }));
  return smsLlegaAhora(tel, a.negocio.city_id);
}

export async function equipoInvitar(id: string, x: { kind: string; name: string; phone: string; role: string; partes?: string[] }): Promise<ResEq> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const name = limpio(x?.name, 40), role = limpio(x?.role, 40), tel = normalizarTelefono(typeof x?.phone === "string" ? x.phone : "");
  const kind = x?.kind === "renta" && !NO_RENTA.includes(a.negocio.category_id) ? "renter" : "staff";
  const falta = [name.length < 2 ? "nombre" : null, !tel ? "teléfono de 10 números" : null, !role && a.negocio.category_id !== "NEG-BELL" ? "qué hace" : null].filter(Boolean);
  if (falta.length) return no(`Para enviar falta: ${falta.join(" · ")}.`, "Some fields are missing.");
  const vj = await (await import("@/lib/vivienda-textos")).frenoVivienda(a.negocio.id, { es: [name, role], donde: "Tu equipo", actor: a.yo.id }); // Br-2 · Bienes Raíces: vivienda justa
  if (vj) return no("El nombre o lo que hace dice algo que escoge a la gente por quién es. Cámbialo y vuelve a enviar.", "The name or role says something that picks people by who they are. Change it and send again.");
  const pide = partesPedidas(x?.partes ?? []), partes = pide && kind === "renter" ? partesDeRenta(pide) : pide;
  if (!partes) return no("Revisa qué puede hacer esta persona.", "Check what this person can do.");
  const code = randomBytes(6).toString("base64url");
  try {
    await tx(async (c) => {
      const falta = await puedeInvitar(c, a, partes); if (falta) throw new NoToca(falta);
      await desdeDentro(c, a);
      const espera = await profesionalEspera(c, a.negocio.id, partes); if (espera) throw new NoToca(espera);
      const hoy = (await c.query<{ n: number }>(`select count(*)::int as n from business_members where business_id = $1 and invited_at > now() - interval '1 day'`, [a.negocio.id])).rows[0]!.n; // con el candado puesto
      if (hoy >= 20) throw new NoToca({ es: "Mandaste muchas invitaciones hoy. Prueba mañana.", en: "You sent many invites today. Try tomorrow." });
      const r = await c.query<{ id: string }>(
        `insert into business_members (business_id, kind, display_name, role, phone, status, show_on_page, same_as_business_hours, invite_code, invited_by, invited_at, invite_expires_at, invite_sends, panel_access, panel_said_at, sort)
         values ($1, $2, $3, $4::jsonb, $5, 'invited', true, true, $6, $7, now(), now() + interval '7 days', 1, $8::text[], now(),
                 (select coalesce(max(sort), 0) + 1 from business_members where business_id = $1)) returning id`,
        [a.negocio.id, kind, name, JSON.stringify({ es: role, en: "" }), tel, code, a.yo.id, partes]);
      await auditar(c, a, "panel.equipo_invitar", r.rows[0]!.id, { name, kind, partes });
    });
  } catch (e) {
    if (e instanceof NoToca) return no(`${e.mensaje.es}`, `${e.mensaje.en}`);
    if ((e as { code?: string }).code === "23505") return no("Ese teléfono ya está en tu equipo.", "That phone is already on your team.");
    throw e;
  }
  return { ok: true, sms: await enviarInvitacion(a, tel, code, role) };
}

/* Lo que promete una invitación de antes: si ese puesto espera en este negocio, ni se reenvía ni se copia su enlace; se cambia antes lo que puede hacer. */
async function sinEspera(c: PoolClient, a: Acceso, partes: readonly string[]) {
  const espera = await profesionalEspera(c, a.negocio.id, partes as Parte[]);
  if (!espera) return;
  throw new NoToca(espera);
}
export async function equipoReenviar(id: string, mid: string): Promise<ResEq> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "invited") return no("Esa invitación ya no está.", "That invite is gone.");
  if (m.invite_sends >= 5) return no(`${MUCHOS_SMS.es}`, `${MUCHOS_SMS.en}`);
  const code = randomBytes(6).toString("base64url");
  const r = await cambio(async (c) => {
    const hoy = exige(await puedeTocar(c, a, m.id, undefined, ["invited"]));
    await sinEspera(c, a, hoy.partes);
    await desdeDentro(c, a);
    if (hoy.envios >= 5) throw new NoToca(MUCHOS_SMS);
    await c.query(`update business_members set invite_code = $2, invited_by = $3, invited_at = now(), invite_expires_at = now() + interval '7 days', invite_sends = invite_sends + 1, updated_at = now() where id = $1 and status = 'invited'`, [m.id, code, a.yo.id]);
    await auditar(c, a, "panel.equipo_reenviar", m.id, null);
  });
  if (!r.ok) return no(`${r.mensaje.es}`, `${r.mensaje.en}`);
  const pr = (await db().query<{ tel: string | null; rol: string | null }>(`select phone as tel, role->>'es' as rol from business_members where id = $1`, [m.id])).rows[0];
  return { ok: true, sms: await enviarInvitacion(a, pr?.tel ?? null, code, pr?.rol ?? "") };
}

/* E-2 · El enlace de una invitación viva, para mandarlo por otro lado (solo le sirve a la cuenta de ese teléfono). */
export async function equipoEnlace(id: string, mid: string): Promise<ResEq & { ruta?: string }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  let ruta: string | null = null;
  const r = await cambio(async (c) => {
    const hoy = exige(await puedeTocar(c, a, m?.id ?? "", undefined, ["invited"]));
    await sinEspera(c, a, hoy.partes);
    await desdeDentro(c, a);
    ruta = (await c.query<{ r: string }>(`select '/e/' || invite_code as r from business_members where id = $1 and status = 'invited' and invite_expires_at > now()`, [m!.id])).rows[0]?.r ?? null;
    if (!ruta) throw new NoToca({ es: "Esa invitación ya venció. Reenvíala.", en: "That invite expired. Resend it." });
    await auditar(c, a, "panel.equipo_enlace", m!.id, null);
  });
  return r.ok ? { ok: true, ruta: ruta! } : r;
}

export async function equipoCancelar(id: string, mid: string): Promise<ResEq> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "invited") return no("Esa invitación ya no está.", "That invite is gone.");
  return cambio(async (c) => {
    exige(await puedeTocar(c, a, m.id, undefined, ["invited"]));
    await c.query(`update business_members set status = 'removed', removed_reason = 'canceled', removed_at = now(), invite_code = null, panel_access = '{}', updated_at = now() where id = $1`, [m.id]);
    await auditar(c, a, "panel.equipo_cancelar", m.id, null);
  });
}

export async function equipoResponder(id: string, mid: string, aceptar: boolean): Promise<ResEq> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "requested") return no("Esa solicitud ya no está.", "That request is gone.");
  const r = await cambio(async (c) => {
    const hoy = exige(await puedeTocar(c, a, m.id, undefined, ["requested"]));
    if (aceptar) await desdeDentro(c, a);
    if (aceptar && hoy.user_id && (await yaEsDelEquipo(c, a.negocio.id, hoy.user_id))) throw new NoToca({ es: "Esa persona ya está en tu equipo.", en: "That person is already on your team." });
    if (aceptar) await c.query(`update business_members set status = 'active', show_on_page = true, same_as_business_hours = true, accepted_at = now(), updated_at = now() where id = $1`, [m.id]);
    else await c.query(`update business_members set status = 'removed', removed_reason = 'declined', removed_at = now(), updated_at = now() where id = $1`, [m.id]);
    await auditar(c, a, aceptar ? "panel.equipo_aceptar" : "panel.equipo_no_aceptar", m.id, null);
  }).catch(async (e) => { const { CUENTA_UNIDA, esCuentaUnida } = await import("@/lib/cuenta-unida"); if (!esCuentaUnida(e)) throw e; return no(CUENTA_UNIDA.panel.es, CUENTA_UNIDA.panel.en); });
  if (!r.ok) return r;
  // 9n-2 · Quien pidió unirse se entera de la respuesta (L1741).
  await (await import("@/lib/equipo-invitacion")).avisarPersonaEquipo(m.id, aceptar ? "equipo_unirse_ok" : "equipo_unirse_no");
  return { ok: true };
}

export async function equipoMostrar(id: string, mid: string, show: boolean): Promise<ConDentro> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "active" || m.kind === "owner") return no("Esa persona ya no está en tu equipo.", "That person is no longer on your team.");
  // Quien no sale en la página no recibe citas nuevas: las que ya tenía se deciden.
  try { return (await mirando(a, async (c) => {
    exige(await puedeTocar(c, a, m.id));
    await c.query(`update business_members set show_on_page = $2, updated_at = now() where id = $1`, [m.id, !!show]);
    await auditar(c, a, show ? "panel.equipo_mostrar" : "panel.equipo_ocultar", m.id, null);
  })).res; } catch (e) { if (e instanceof NoToca) return { ok: false, mensaje: e.mensaje }; throw e; }
}

/* E-2 · «Qué puede hacer»: las partes del panel de una persona. Vale en su próxima acción (cada una pregunta a la base); queda el antes y el después, y la persona se entera. */
export async function equipoPermisos(id: string, mid: string, pedidas: string[]): Promise<ResEq> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const pide = partesPedidas(pedidas);
  if (!pide || typeof mid !== "string" || !UUID.test(mid)) return no("Revisa qué puede hacer esta persona.", "Check what this person can do.");
  let avisa = false, partes: Parte[] = pide, abre: string[] = pide;
  const r = await cambio(async (c) => {
    const m = exige(await puedeTocar(c, a, mid, partes, ["active", "invited"]));
    if (m.kind === "renter") partes = partesDeRenta(partes); // S-118
    else partes = await conClientesGuardada(c, a.negocio.id, m.partes, partes);
    abre = sinClientes(partes, await hayClientes(c, a.negocio.id)); // lo que se le dice: solo lo que hoy abre
    const antes = [...m.partes].sort();
    if (partes.some((x) => !m.partes.includes(x))) await desdeDentro(c, a);
    const igual = antes.join() === partes.join();
    if (igual && m.dicho) return;
    await ponerPartes(c, m.id, partes, true, a.yo.id);
    await auditar(c, a, "panel.equipo_permisos", m.id, { antes, partes });
    avisa = !igual && m.status === "active" && !!m.user_id && !m.fuera; // a quien To’Latino le quitó el acceso no se le dice que ya puede abrir
  });
  if (r.ok && avisa) await (await import("@/lib/equipo-invitacion")).avisarPersonaEquipo(mid, abre.length ? "equipo_permisos" : "equipo_sin_panel", { partes: { es: dichas(abre, (x, y) => dosIdiomas(true, x, y)), en: dichas(abre, (x, y) => dosIdiomas(false, x, y)) } });
  return r;
}

/* E-4 · Lo que tiene a su nombre (cuentas, sin nombres de clientes), para decidir antes de quitarla. */
export async function equipoTiene(id: string, mid: string): Promise<QueTiene | null> {
  const a = await entrar(id);
  return a ? queTiene(a.negocio.id, String(mid ?? "")) : null;
}
export type ElegirSalida = { que: Salida; a?: string | null };
type ResSalida = { ok: true; hecho: Hecho } | { ok: false; mensaje: Bi };
/* Primero se mira que pueda tocar a esa persona; después, lo elegido con sus citas. */
async function resolver(a: Acceso, id: string, mid: string, x: ElegirSalida): Promise<ResSalida> {
  if (!esSalida(x?.que)) return { ok: false, mensaje: { es: "Elige qué hacer con sus citas.", en: "Choose what to do with their bookings." } };
  const puede = await cambio(async (c) => { exige(await puedeTocar(c, a, mid)); });
  if (!puede.ok) return puede;
  const r = await resolverLoSuyo({ negocio: a.negocio.id, miembro: mid, que: x.que, a: x.a ?? null, actor: a.yo.id, ord: !!(await accesoPanel(id, "ord")), pay: !!(await accesoPanel(id, "pay")) });
  return r.ok ? r : { ok: false, mensaje: r.msg };
}
/* E-4 · Sigue en el equipo pero deja de atender (la suspendió To'Latino, o ya no lleva Hoy): lo mismo, sin quitarla. */
export async function equipoSoltar(id: string, mid: string, x: ElegirSalida): Promise<ResSalida> {
  const a = await entrar(id);
  if (!a || !UUID.test(String(mid))) return SIN_ACCESO as { ok: false; mensaje: Bi };
  const r = await resolver(a, id, mid, x);
  if (!r.ok) return r;
  if (x.que !== "cancelar") r.hecho.sueltas = await soltarLoSuyo(a.negocio.id, mid, a.yo.id);
  await cambio((c) => auditar(c, a, "panel.equipo_soltar", mid, { salida: x.que, ...r.hecho }));
  return r;
}
/* E-4 · Salir por su cuenta: cualquiera del equipo menos quien es dueño. Todo queda por asignar (1245) y el negocio lo sabe. */
export async function equipoSalir(id: string): Promise<ResEq & { reparte?: boolean }> {
  const a = (await mismoOrigen()) && typeof id === "string" ? await accesoPanel(id, "") : null;
  if (!a) return SIN_ACCESO;
  if (a.kind === "owner") return no("Quien es dueño no puede salirse. Escríbenos por Ayuda y Soporte para pasar el negocio a otra persona.", "The owner cannot leave. Write to us in Help and Support to hand the business to someone else.");
  const S = (await tx(async (c) => await mirandoEn(c, a.negocio.id, async () => { // sus citas quedan por asignar; lo que además no quepa en el horario sale en Hoy
    await candadoEquipo(c, a.negocio.id);
    const L = (await c.query<{ id: string; nombre: string }>(`select e.member_id::text as id, m.display_name as nombre from equipo_hoy e join business_members m on m.id = e.member_id where e.business_id = $1 and e.user_id = $2::uuid and e.kind <> 'owner'`, [a.negocio.id, a.yo.id])).rows;
    let citas = 0;
    for (const m of L) {
      citas += (await c.query<{ n: number }>(`select count(*)::int as n from citas_vivas_de($1::uuid)`, [m.id])).rows[0]!.n;
      await retirar(c, a, m.id, "left");
      await auditar(c, a, "panel.equipo_salir", m.id, { citas });
    }
    return L[0] ? { nombre: L[0].nombre, citas } : null;
  }))).r;
  if (!S) return no("Ya no estás en este equipo.", "You are no longer on this team.");
  await (await import("@/lib/avisos")).avisarNegocio(a.negocio.id, "biz_equipo_salio", { persona: S.nombre, citas: String(S.citas) }, { href: `/panel/${a.negocio.id}/hoy`, ref: ["business", a.negocio.id] }).catch(() => undefined);
  const rep = await db().query(`select 1 from delivery_drivers where business_id = $1 and user_id = $2::uuid and status = 'active' limit 1`, [a.negocio.id, a.yo.id]);
  return { ok: true, reparte: !!rep.rowCount };
}
/* Sale del equipo: su fila queda «removed» (nada se borra), con su licencia retirada; lo que llevaba lo suelta la base. */
async function retirar(c: PoolClient, a: Acceso, mid: string, motivo: "owner" | "left") {
  await c.query(`update business_members set status = 'removed', removed_reason = $2, removed_at = now(), show_on_page = false, panel_access = '{}', updated_at = now() where id = $1`, [mid, motivo]);
  // Su licencia se va con la persona (nada se borra: queda retirada) y los filtros dejan de contarla.
  await c.query(`update licenses set status = 'withdrawn', updated_at = now() where member_id = $1 and status <> 'withdrawn'`, [mid]);
  await c.query(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'La persona salió del equipo', decided_at = now() where queue = 'lic' and status = 'open' and subject_id in (select id::text from licenses where member_id = $1)`, [mid]);
  await c.query(`select licencias_refrescar($1)`, [a.negocio.id]); await (await import("@/lib/ninos")).recalcularFiltrosNinos(c, a.negocio.id); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
  await recalcularFiltrosSP(c, a.negocio.id);
}
/* Quitar. Si tiene citas, o se elige ya qué hacer con ellas (E-4: pasarlas, dejarlas por asignar o cancelarlas) y sale en el momento, o se quita sin elegir y sale en dos tiempos (belleza-cierre.md,
   regla 5): al tocar deja de recibir citas y pierde su acceso; la baja completa llega cuando no le queda ninguna por decidir (lib/equipo-salida.ts). Lo segundo no pide «Hoy y pedidos»: decide quien lo lleva. */
export async function equipoQuitar(id: string, mid: string, x?: ElegirSalida): Promise<ConDentro & { hecho?: Hecho; saliendo?: boolean }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "active" || m.kind === "owner") return no("Esa persona ya no está en tu equipo.", "That person is no longer on your team.");
  if (!x) {
    let g;
    try {
      g = await mirando(a, async (c) => {
        exige(await puedeTocar(c, a, m.id));
        await empezarSalida(c, m.id, a.yo.id);
        await auditar(c, a, "panel.equipo_quitar", m.id, null);
      });
    } catch (e) { if (e instanceof NoToca) return { ok: false, mensaje: e.mensaje }; throw e; }
    await terminarSalidas(a.negocio.id);
    return { ...g.res, saliendo: (await persona(a, m.id))?.status === "active" }; // todavía le queda algo: una cita, o una devolución que no sale
  }
  const t = await queTiene(a.negocio.id, m.id);
  let hecho: Hecho = { pasadas: 0, sueltas: 0, canceladas: 0 };
  const debe = await sinDevolver(a.negocio.id, m.id);
  if (debe) return no(`La devolución de la cita ${debe} todavía no sale: el equipo de To'Latino ya la está viendo. Mientras tanto, quítale lo que puede hacer en tu panel.`, `The refund for booking ${debe} has not gone through yet: the To'Latino team is already on it. Meanwhile, take away what they can do in your dashboard.`);
  if (t && t.citas + t.empezadas > 0) { const q = await resolver(a, id, m.id, x); if (!q.ok) return q; hecho = q.hecho; }
  let g;
  try {
    g = await mirando(a, async (c) => { // con el candado de sus citas antes que su fila: el mismo orden que reservar y pasar una cita
      exige(await puedeTocar(c, a, m.id));
      await retirar(c, a, m.id, "owner");
      await auditar(c, a, "panel.equipo_quitar", m.id, hecho);
    });
  } catch (e) { if (e instanceof NoToca) return { ok: false, mensaje: e.mensaje }; throw e; }
  // 9n-2 · La persona quitada se entera (si ya tiene cuenta): L1741.
  await (await import("@/lib/equipo-invitacion")).avisarPersonaEquipo(m.id, "equipo_quitado");
  return { ...g.res, hecho };
}

class FotoNoAdjunta extends Error {} // lanzada dentro de la transacción: deshace todo lo del pedido
/* Lo que pone el negocio (rol, desde, especialidades, horario) y, si es el perfil propio del dueño, su foto, sus
   palabras y sus idiomas. Lo de cada persona solo lo cambia esa persona. */
export async function equipoGuardar(id: string, mid: string, x: {
  role: [string, string]; y: number | null; sp: [string, string][]; same: boolean; wk: unknown; photo?: string | null; bio?: [string, string]; langs?: string[];
}): Promise<ConDentro> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const m = await persona(a, mid);
  if (!m || m.status !== "active") return no("Esa persona ya no está en tu equipo.", "That person is no longer on your team.");
  const role = { es: limpio(x?.role?.[0], 40), en: limpio(x?.role?.[1], 40) };
  if (!role.es && a.negocio.category_id !== "NEG-BELL") return no("Para guardar falta: rol.", "To save, add: role.");
  const y = x?.y == null ? null : Number(x.y);
  if (y !== null && !(Number.isInteger(y) && y >= 1970 && y <= new Date().getFullYear())) return no("Revisa el año.", "Check the year.");
  const sp = Array.isArray(x?.sp) ? x.sp.map((s) => ({ es: limpio(s?.[0], 24), en: limpio(s?.[1], 24) })).filter((s) => s.es).slice(0, 4) : [];
  const same = m.kind === "renter" ? true : !!x?.same;
  if (!same && !(semanaValida(x?.wk) && x.wk.some(Boolean))) return no("Para guardar falta: al menos un día de trabajo.", "To save, add: at least one work day.");
  const propio = m.kind === "owner" && m.user_id === a.yo.id;
  const vj = await (await import("@/lib/vivienda-textos")).frenoVivienda(a.negocio.id, { es: [role.es, ...sp.map((s) => s.es), ...(propio ? [limpioArea(x?.bio?.[0], 280)] : [])], en: [role.en, ...sp.map((s) => s.en), ...(propio ? [limpioArea(x?.bio?.[1], 280)] : [])], donde: "Tu equipo", actor: a.yo.id }); // Br-2
  if (vj) return no(vj.es, vj.en);
  // Su horario propio puede dejar citas suyas fuera: pasa por la misma puerta que los demás (CIT-3).
  try { const g = await mirando(a, async (c) => {
    if (!propio) exige(await puedeTocar(c, a, m.id));
    await c.query(
      `update business_members set role = $2::jsonb, since_year = $3, specialties = $4::jsonb, same_as_business_hours = $5, weekly_schedule = $6::jsonb, updated_at = now() where id = $1`,
      [m.id, JSON.stringify(role), y, JSON.stringify(sp), same, same ? null : JSON.stringify(x.wk)]);
    if (propio) {
      const bio = { es: limpioArea(x?.bio?.[0], 280), en: limpioArea(x?.bio?.[1], 280) };
      const langs = Array.isArray(x?.langs) ? [...new Set(x.langs.filter((l) => ["es", "en", "pt"].includes(l)))] : ["es"];
      let photo: string | null = null;
      if (typeof x?.photo === "string" && UUID.test(x.photo)) {
        // Foto nueva: la que la persona acaba de subir (/api/medios) pasa a su perfil del equipo.
        photo = (await c.query<{ url: string }>(
          `update media set owner_kind = 'member', owner_id = $1, sort = 0 where id = $2::uuid and owner_kind = 'user' and owner_id = $3 and status = 'visible' and not rev_sin_c2 and not private returning url`,
          [m.id, x.photo, a.yo.id])).rows[0]?.url ?? null;
        // Todo o nada: si la foto no se puede adjuntar (no es suya, no está visible, es privada o está en revisión) no se guarda nada y la foto de ahora se queda.
        if (!photo) throw new FotoNoAdjunta();
        await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $3 where owner_kind = 'member' and owner_id = $1 and status = 'visible' and id <> $2::uuid`, [m.id, x.photo, a.yo.id]);
      } else if (typeof x?.photo === "string") photo = (await c.query<{ photo_url: string | null }>(`select photo_url from business_members where id = $1`, [m.id])).rows[0]?.photo_url ?? null;
      else if (x?.photo === null) await c.query(`update media set status = 'removed', removed_reason = 'owner', removed_by = $2 where owner_kind = 'member' and owner_id = $1 and status = 'visible'`, [m.id, a.yo.id]);
      await c.query(`update business_members set bio = $2::jsonb, languages = $3, photo_url = $4, updated_at = now() where id = $1`,
        [m.id, bio.es || bio.en ? JSON.stringify(bio) : null, langs.length ? langs : ["es"], photo]);
    }
    await recalcularFiltrosSP(c, a.negocio.id); // sus idiomas cuentan para «El médico habla español»
    await auditar(c, a, "panel.equipo_guardar", m.id, { role, y, sp, same });
  }); return g.res; } catch (e) { if (e instanceof FotoNoAdjunta) return no("Esa foto no existe.", "That photo doesn’t exist."); if (e instanceof NoToca) return { ok: false, mensaje: e.mensaje }; throw e; }
  return { ok: true };
}
