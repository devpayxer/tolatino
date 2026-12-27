"use server";
/* Mi cuenta › Mi casa (Hogar H-7). Solo la persona con sesión y desde la misma app (mismoOrigen); todo pasa por lib/mi-casa.ts y lib/recordatorios-casa.ts con SU user_id.
   Guardar y elegir la casa es la misma función de «Tu casa» al pedir un servicio (lib/oficios-publico.ts). */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { anotar, apuntes, guardarEquipo, historialCasa, NO, quitarApunte, quitarCasa, quitarEquipo, type ApunteIn, type EquipoIn, type Res } from "@/lib/mi-casa";
import { elegirCasa, guardarCasa, type CasaIn } from "@/lib/oficios-publico";
import { apagar, aplazar, buscarQuien, crearRecordatorio, yaLoHice, type RecIn } from "@/lib/recordatorios-casa";

async function quien() {
  if (!(await mismoOrigen())) return null;
  return yo();
}
const obj = <T,>(p: T): T => (p && typeof p === "object" ? p : ({} as T));
const no = { ok: false as const, msg: NO };

export async function casaGuardar(p: CasaIn): Promise<Res> { const u = await quien(); return u ? guardarCasa(u.id, obj(p)) : no; }
export async function casaElegir(id: string) { const u = await quien(); return { ok: !!u && (await elegirCasa(u.id, String(id ?? ""))) }; }
export async function casaQuitar(id: string): Promise<Res> { const u = await quien(); return u ? quitarCasa(u.id, String(id ?? "")) : no; }
export async function equipoGuardar(casa: string, id: string | null, p: EquipoIn): Promise<Res> { const u = await quien(); return u ? guardarEquipo(u.id, String(casa ?? ""), id ? String(id) : null, obj(p)) : no; }
export async function equipoQuitar(id: string) { const u = await quien(); return { ok: !!u && (await quitarEquipo(u.id, String(id ?? ""))) }; }
export async function apunteGuardar(casa: string, p: ApunteIn): Promise<Res> { const u = await quien(); return u ? anotar(u.id, String(casa ?? ""), obj(p)) : no; }
export async function apunteQuitar(id: string) { const u = await quien(); return { ok: !!u && (await quitarApunte(u.id, String(id ?? ""))) }; }
export async function histMas(casa: string, cursor: string) {
  const u = await quien(), r = u ? await historialCasa(u.id, String(casa ?? ""), String(cursor ?? "")) : null;
  return r ? { ok: true as const, ...r } : { ok: false as const };
}
export async function apuntesMas(casa: string, cursor: string) {
  const u = await quien(), r = u ? await apuntes(u.id, String(casa ?? ""), String(cursor ?? "")) : null;
  return r ? { ok: true as const, ...r } : { ok: false as const };
}
export async function recCasaCrear(casa: string, p: RecIn): Promise<Res> { const u = await quien(); return u ? crearRecordatorio(u.id, String(casa ?? ""), obj(p)) : no; }
export async function recCasaHecho(id: string, ciclo: number) { const u = await quien(); return { ok: !!u && (await yaLoHice(u.id, String(id ?? ""), Number(ciclo))) }; }
export async function recCasaAplazar(id: string, ciclo: number) { const u = await quien(); return { ok: !!u && (await aplazar(u.id, String(id ?? ""), Number(ciclo))) }; }
export async function recCasaApagar(id: string) { const u = await quien(); return { ok: !!u && (await apagar(u.id, String(id ?? ""))) }; }
export async function recCasaBuscar(id: string) { const u = await quien(), href = u ? await buscarQuien(u.id, String(id ?? "")) : null; return { ok: !!href, href }; }
