"use server";
import { dispositivo, mismoOrigen, normalizarTelefono } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { db, tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { candadoEquipo } from "@/lib/equipo-permisos";
import { abrirPuerta } from "@/lib/puerta";
import { asignarPortero, avisarInvitacion, cerrarIncidencia, cerrarSesionPanel, desasignarPortero, devolverPortero, invitarPortero, quitarPortero, reenviarCodigo, reglasPuerta, type ReglasCambio } from "@/lib/puerta-equipo";
import { avisarPermitido, decidirPeticion, desdeFuera, reabrirTelefono, seQuedaSinNinguno } from "@/lib/puerta-aparatos";
import { ponerReglasAforo, reglasAforo, revocarSesion } from "@/lib/puerta-flujo";
import type { Res } from "./acciones";

/* 6g · Panel › Eventos › PUERTA (PORTEROS · ESCANEAN EN LA PUERTA, REGLAS DE PUERTA, «Abrir modo puerta» y el Monitor). Todo pide la parte
   «evt» del equipo (el dueño siempre) y filtra por SU negocio; cada cambio queda en la auditoría del panel. Nada aquí toca dinero (D1). */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN = ["No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard."] as const, SIN_ACCESO = no(...SIN);
async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen()) || typeof id !== "string") return null;
  return accesoPanel(id, "evt");
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown, before: unknown = null) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before), JSON.stringify(after ?? null)]);
}

/* KG · Con el candado del equipo (el que toma el cambio de dueño) y mirando otra vez quién puede hoy: quien acaba de perder el negocio no deja un portero suyo. */
async function yaNoPuede(c: PoolClient, a: Acceso): Promise<{ ok: false; msg: { es: string; en: string } } | null> {
  await candadoEquipo(c, a.negocio.id);
  return (await c.query<{ ok: boolean }>(`select equipo_hoy_puede($1, $2::uuid, '{evt}') as ok`, [a.negocio.id, a.yo.id])).rows[0]?.ok ? null : { ok: false, msg: { es: SIN[0], en: SIN[1] } };
}

export async function evtPorteroInvitar(negocio: string, nombre: string, tel: string, evento: string | null): Promise<Res & { codigo?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const t = normalizarTelefono(String(tel ?? ""));
  if (!t) return no("Escribe su teléfono de 10 números.", "Write their 10-digit phone.");
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await invitarPortero(a.negocio.id, a.yo.id, String(nombre ?? ""), t, evento == null ? null : String(evento), c);
    if (r.ok) await auditar(c, a, "puerta.invitar", { nombre: String(nombre ?? "").trim().slice(0, 40), telefono: `··${t.slice(-4)}`, alcance: evento ? `evento ${evento}` : "todos" });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarInvitacion(a.negocio.id, r.id, t, r.codigo);
  return { ok: true, codigo: r.codigo };
}
/* «Mandar el código otra vez» (pantalla 36): solo a un portero invitado, con tope diario; el teléfono no sale del servidor (en la auditoría, solo «··1234»). */
export async function evtPorteroReenviar(negocio: string, id: string): Promise<Res & { codigo?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await reenviarCodigo(a.negocio.id, a.yo.id, String(id ?? ""), c);
    if (r.ok) await auditar(c, a, "puerta.reenviar", { portero: String(id), telefono: `··${r.tel4}`, codigoNuevo: r.nuevo });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarInvitacion(a.negocio.id, String(id), r.tel, r.codigo);
  return { ok: true, codigo: r.codigo };
}
export async function evtPorteroQuitar(negocio: string, id: string, motivo: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const r = await quitarPortero(a.negocio.id, String(id ?? ""), String(motivo ?? ""), a.yo.id, c);
    if (r.ok) await auditar(c, a, "puerta.quitar", { portero: String(id), motivo: String(motivo ?? "").trim().slice(0, 200) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
/* KG · «Darle lo mismo»: el portero que quedó cerrado al cambiar el dueño vuelve a sus eventos, y se entera. */
export async function evtPorteroDevolver(negocio: string, id: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await devolverPortero(a.negocio.id, String(id ?? ""), c);
    if (r.ok) await auditar(c, a, "puerta.devolver", { portero: String(id) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  if (r.uid) await (await import("@/lib/avisos")).avisar(r.uid, "puerta_devuelta", { negocio: r.neg ?? a.negocio.name }, { href: "/puerta", ref: ["door_staff", String(id)] });
  return { ok: true };
}
export async function evtPorteroAsignar(negocio: string, id: string, evento: string | null): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await asignarPortero(a.negocio.id, String(id ?? ""), evento == null ? null : String(evento), c);
    if (r.ok) await auditar(c, a, "puerta.asignar", { portero: String(id), alcance: evento ? `evento ${evento}` : "todos" });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  if (r.aviso) await (await import("@/lib/avisos")).avisar(r.aviso.uid, "puerta_asignado", r.aviso.vars, { href: r.aviso.href, ref: ["door_staff", String(id)] });
  return { ok: true };
}
export async function evtPorteroDesasignar(negocio: string, id: string, evento: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const r = await desasignarPortero(a.negocio.id, String(id ?? ""), String(evento ?? ""), c);
    if (r.ok) await auditar(c, a, "puerta.desasignar", { portero: String(id), evento: String(evento) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
export async function evtPuertaReglas(negocio: string, evento: string, cambio: ReglasCambio): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const x = (cambio ?? {}) as ReglasCambio;
  const y: ReglasCambio = { ...(typeof x.reentrada === "boolean" ? { reentrada: x.reentrada } : {}), ...(typeof x.pideId === "boolean" ? { pideId: x.pideId } : {}),
    ...(x.cierre === null || typeof x.cierre === "number" ? { cierre: x.cierre } : {}),
    ...(x.cap && typeof x.cap === "object" ? { cap: { puerta: String(x.cap.puerta ?? ""), n: x.cap.n === null ? null : Number(x.cap.n) } } : {}) };
  // Lo de aforo que falle deshace también lo demás (la transacción entera); su mensaje sale tal cual, no se traga.
  let fallo: { ok: false; msg: { es: string; en: string } } | null = null;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await reglasPuerta(a.negocio.id, String(evento ?? ""), y, c);
    if (!r.ok) return r;
    await auditar(c, a, "puerta.reglas", { evento: String(evento), ...r.ahora }, r.antes ?? null);
    // Las reglas de aforo (0319) pueden traer su propia hora de cerrar (door_close_at) y esa manda sobre «N minutos después». Solo cuando el negocio
    // ELIGE otra hora de cerrar aquí (el chip cambió) se quita la otra (queda registrado por puerta_reglas_poner); guardar la reentrada o el ID la conserva.
    if ((r.antes?.cierre ?? null) !== (r.ahora?.cierre ?? null)) {
      const ag = await reglasAforo(negocio, String(evento), c);
      if (ag?.cierre) {
        const p = await ponerReglasAforo(negocio, a.yo.id, String(evento), { ...ag, cierre: null }, null, c);
        if (!p.ok) { fallo = p; throw new Error("puerta_reglas_aforo"); }
      }
    }
    return r;
  }).catch((e) => { if (fallo) return fallo; throw e; });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
/* Modo puerta del panel: el dueño (o quien tenga «evt») abre SU sesión de puerta como miembro del negocio, con los mismos resultados. */
export async function evtPuertaAbrir(negocio: string, fecha: string, nombre: string): Promise<Res & { sesion?: string }> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  if (!/^\d{1,18}$/.test(String(fecha ?? "")) || !(await db().query(`select 1 from event_dates d join events e on e.id = d.event_id where d.id = $1::bigint and e.business_id = $2`, [fecha, a.negocio.id])).rowCount) return no("Esa fecha no es de tu negocio.", "That date is not yours.");
  const r = await abrirPuerta(a.yo.id, String(fecha), String(nombre ?? "") || "Panel", null, await dispositivo(true));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, sesion: r.sesion };
}
export async function evtPuertaCerrarSesion(negocio: string, sesion: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const r = await cerrarSesionPanel(a.negocio.id, String(sesion ?? ""), c);
    if (r.ok) await auditar(c, a, "puerta.cerrar_sesion", { sesion: String(sesion) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
/* 6h · «Revocar este teléfono» (Monitor: cada puerta es un teléfono). 9a: puerta_revocar deja quién y por qué (revoked_by, revoke_reason); además, la auditoría. */
class SinNinguno extends Error { constructor(readonly r: { ok: false; msg: { es: string; en: string } }) { super("sin ninguno"); } } // deshace la baja
export async function evtPuertaRevocar(negocio: string, sesion: string, motivo?: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const por = String(motivo ?? "").trim().slice(0, 200) || "Revocado desde el panel";
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c); // S-67 · Quien tiene el teléfono perdido no deja fuera a los demás
    if (fuera) return fuera;
    const r = await revocarSesion(negocio, a.yo.id, String(sesion ?? ""), por, c);
    const solo = r.ok ? await seQuedaSinNinguno(a.negocio.id, a.yo.id, c) : null; // S-147
    if (solo) throw new SinNinguno(solo);
    if (r.ok) await auditar(c, a, "puerta.revocar_telefono", { sesion: String(sesion), motivo: por });
    return r;
  }).catch((e) => { if (e instanceof SinNinguno) return e.r; throw e; });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  // S-67 · A la persona se le dice, con el camino para cerrar su sesión en ese teléfono (la cuenta es suya: el negocio no se la cierra).
  const x = (await db().query<{ uid: string }>(`select user_id::text as uid from door_sessions where id = $1::bigint and business_id = $2`, [String(sesion), a.negocio.id])).rows[0];
  if (x) await (await import("@/lib/avisos")).avisar(x.uid, "puerta_tel_revocado", { negocio: a.negocio.name }, { href: "/cuenta/ajustes/privacidad", ref: ["door_session", String(sesion)] });
  return { ok: true };
}
/* S-67 · Un aparato que espera: «Permitir» o «No es suyo». */
export async function evtTelefonoDecidir(negocio: string, id: string, si: boolean): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await decidirPeticion(c, a.negocio.id, String(id ?? ""), si === true, { por: a.yo.id, como: "business" });
    if (r.ok) await auditar(c, a, si === true ? "puerta.telefono_permitir" : "puerta.telefono_negar", { peticion: String(id) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  if (si === true) await avisarPermitido(r, String(id));
  return { ok: true };
}
/* S-67 · «Permitir otra vez» un teléfono revocado (apareció, o fue un error). */
export async function evtTelefonoReabrir(negocio: string, id: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await reabrirTelefono(c, a.negocio.id, String(id ?? ""), { por: a.yo.id, como: "business" });
    if (r.ok) await auditar(c, a, "puerta.telefono_reabrir", { telefono: String(id) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  await avisarPermitido(r, String(id));
  return { ok: true };
}
export async function evtIncidenciaCerrar(negocio: string, id: string, nota: string): Promise<Res> {
  const a = await entrar(negocio);
  if (!a) return SIN_ACCESO;
  const r = await tx(async (c) => {
    const falta = await yaNoPuede(c, a);
    if (falta) return falta;
    const fuera = await desdeFuera(a.negocio.id, a.yo.id, c);
    if (fuera) return fuera;
    const r = await cerrarIncidencia(a.negocio.id, String(id ?? ""), String(nota ?? ""), a.yo.id, c);
    if (r.ok) await auditar(c, a, "puerta.incidencia_cerrar", { incidencia: String(id) });
    return r;
  });
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true };
}
