"use server";
/* 9h · Super Admin › Crecimiento · acciones. El permiso lo revisa cada función de lib/crecimiento/* (mkt:editar, mkt:aprobar; la ciudad de quien mira),
   con motivo y auditoría en la misma transacción. Los avisos salen en el idioma de quien usa el admin. */
import { staff } from "@/lib/admin";
import { aprobarCampana, contarSegmento, crearCampana, retirarCampana, segmentoDe } from "@/lib/crecimiento/campanas";
import type { Res } from "@/lib/crecimiento/comun";
import { buscarEventoDestacar, buscarNegocio, fijarDestacado, fijarDestacadoEvento, retirarDestacado } from "@/lib/crecimiento/destacados";
import { crearEnlace, escaneosDe, retirarEnlace } from "@/lib/crecimiento/enlaces";
import { nombrarPromotor, retirarCodigo } from "@/lib/crecimiento/promotores";
import { ponerFechaLanding } from "@/lib/crecimiento/admin";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ResAdm } from "./acciones-colas";

const S = (x: unknown, n = 300) => String(x ?? "").slice(0, n);
const sal = async (r: Res): Promise<ResAdm> => { const l = await idioma(); return r.ok ? { ok: true, mensaje: r.msg[l] } : { ok: false, mensaje: r.msg[l] }; };
const sin = async (): Promise<ResAdm> => { const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { ok: false, mensaje: E2("Sin sesión del equipo.", "No team session.") }; };

export async function enlaceCrear(p: { label?: unknown; target?: unknown; ciudad?: unknown; tipo?: unknown; campana?: unknown }, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await crearEnlace(s, { label: S(p?.label, 100), target: S(p?.target, 220), ciudad: S(p?.ciudad, 10), tipo: S(p?.tipo, 20), campana: p?.campana ? S(p.campana, 20) : null, motivo: S(motivo) }));
}
export async function enlaceRetirar(code: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await retirarEnlace(s, S(code, 10), S(motivo)));
}
// solo lectura
export async function enlaceEscaneos(code: string) {
  const s = await staff(); if (!s || !s.puede("mkt", "ver")) return null;
  return escaneosDe(s, S(code, 10));
}

export async function campanaCrear(p: Record<string, unknown>, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await crearCampana(s, { nombre: S(p?.nombre, 100), ciudad: S(p?.ciudad, 10), tipo: S(p?.tipo, 20), canal: S(p?.canal, 10), segmento: p?.segmento,
    tituloEs: S(p?.tituloEs, 80), tituloEn: S(p?.tituloEn, 80), textoEs: S(p?.textoEs, 320), textoEn: S(p?.textoEn, 320), href: S(p?.href, 220), cuando: S(p?.cuando, 20), motivo: S(motivo) }));
}
// solo lectura
export async function campanaContar(ciudad: string, segmento: unknown): Promise<number | null> {
  const s = await staff(); if (!s || !s.puede("mkt", "ver")) return null;
  const c = S(ciudad, 10);
  if (s.cities.length && !s.cities.includes(c)) return null;
  return contarSegmento(c, segmentoDe(segmento));
}
export async function campanaAprobar(id: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await aprobarCampana(s, S(id, 20), S(motivo)));
}
export async function campanaRetirar(id: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await retirarCampana(s, S(id, 20), S(motivo)));
}

export async function destacadoFijar(ciudad: string, negocio: string, modo: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await fijarDestacado(s, { ciudad: S(ciudad, 10), negocio: S(negocio, 90), modo: S(modo, 10), motivo: S(motivo) }));
}
export async function destacadoRetirar(id: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await retirarDestacado(s, S(id, 20), S(motivo)));
}
// solo lectura
export async function destacadoBuscar(ciudad: string, q: string) {
  const s = await staff(); if (!s || !s.puede("mkt", "ver")) return [];
  return buscarNegocio(s, S(ciudad, 10), S(q, 40));
}

/* 9t · Destacados de Eventos: fijar un evento arriba de Eventos de su ciudad, con desde, hasta y motivo (retirar es destacadoRetirar, el mismo de los negocios). */
export async function destacadoEvtFijar(evento: string, desde: string, hasta: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await fijarDestacadoEvento(s, { evento: S(evento, 20), desde: S(desde, 10), hasta: S(hasta, 10), motivo: S(motivo) }));
}
// solo lectura
export async function destacadoEvtBuscar(ciudad: string, q: string) {
  const s = await staff(); if (!s || !s.puede("mkt", "ver")) return [];
  return buscarEventoDestacar(s, S(ciudad, 10), S(q, 60));
}

export async function promotorNombrar(telefono: string, ciudad: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await nombrarPromotor(s, { telefono: S(telefono, 20), ciudad: S(ciudad, 10), motivo: S(motivo) }));
}
export async function codigoRetirar(code: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await retirarCodigo(s, S(code, 14), S(motivo)));
}

export async function landingFecha(visible: boolean, fecha: string, motivo: string): Promise<ResAdm> {
  const s = await staff(); if (!s) return sin();
  return sal(await ponerFechaLanding(s, visible === true, S(fecha, 12), S(motivo)));
}

/* C-002 · Terminar un patrocinio (mkt:editar), con motivo: queda en la auditoría y se avisa al negocio. `devolver` (encendido de entrada en la
   pantalla): la parte que no se usó vuelve a su tarjeta; el monto lo decide la base, nunca la pantalla. */
export async function patrocinioTerminar(id: string, motivo: string, devolver: boolean): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff(); if (!s) return sin();
  const l = await idioma();
  if (!s.puede("mkt", "editar")) return { ok: false, mensaje: E2("No puedes cambiar Crecimiento.", "You can’t change Growth.") };
  const { terminarPorAdmin } = await import("@/lib/patrocinio");
  const r = await terminarPorAdmin(s.id, s.cities, S(id, 18), S(motivo), devolver === true);
  return r.ok ? { ok: true, mensaje: r.msg?.[l] } : { ok: false, mensaje: r.msg[l] };
}

/* C-003 · Terminar el patrocinio de un evento (mkt:editar), con motivo: queda en la auditoría y se avisa al organizador. `devolver`: como arriba. */
export async function patrocinioEventoTerminar(id: string, motivo: string, devolver: boolean): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff(); if (!s) return sin();
  const l = await idioma();
  if (!s.puede("mkt", "editar")) return { ok: false, mensaje: E2("No puedes cambiar Crecimiento.", "You can’t change Growth.") };
  const { terminarPorAdminEvento } = await import("@/lib/patrocinio-evento");
  const r = await terminarPorAdminEvento(s.id, s.cities, S(id, 18), S(motivo), devolver === true);
  return r.ok ? { ok: true, mensaje: r.msg?.[l] } : { ok: false, mensaje: r.msg[l] };
}
