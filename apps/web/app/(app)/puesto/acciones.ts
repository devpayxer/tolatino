"use server";
/* P-3 (plan docs/diseno/plan/productos-p3.md) · Los puestos del mercado de agricultores, con la cuenta de la persona: quien aparta y el vendedor que lleva su puesto
   (/puesto/[id], fuera del panel). Mismo sitio y con sesión; qué puesto es suyo lo decide el servidor en cada llamada (lib/puestos.ts), y la base otra vez. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import type { Bi } from "@/lib/puestos-comun";
import { aceptarInvitacion, apartar, cancelarMiApartado, enlazarPagina, guardarMiPuesto, guardarProducto, hayProducto, noVoy, pasoApartado, quitarProducto, renovarLista, siVoy, type ApartarIn, type ApartarOut, type PasoApartado, type ProductoIn, type ProgramasIn, type Quien, type ResP } from "@/lib/puestos";

const SIN = { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." }, entrar: true as const };
async function quien(): Promise<Awaited<ReturnType<typeof yo>>> {
  if (!(await mismoOrigen())) return null;
  return yo();
}
/* El vendedor: su cuenta y nada más. Nunca llega de la pantalla. */
type Extra = { id?: string; n?: number; cancelados?: number };
async function como(f: (q: Quien) => Promise<ResP & Extra>): Promise<ResP & Extra> {
  if (!(await mismoOrigen())) return SIN;
  const u = await yo();
  return u ? f({ vendedor: u.id }) : SIN;
}

/* Quien aparta */
export async function puestoApartar(p: ApartarIn): Promise<ApartarOut> { const u = await quien(); return u ? apartar(u.id, p) : SIN; }
export async function puestoCancelar(numero: string): Promise<ResP> { const u = await quien(); return u ? cancelarMiApartado(u.id, String(numero ?? "")) : SIN; }

/* El vendedor */
export async function puestoAceptar(codigo: string): Promise<ResP & { puesto?: string }> { const u = await quien(); return u ? aceptarInvitacion(u.id, u.phone, String(codigo ?? "")) : SIN; }
export async function puestoGuardar(id: string, x: { vende: Bi; foto: string | null; pagos: string[]; programas: ProgramasIn; confirmar?: boolean }): Promise<ResP> { return await como((q) => guardarMiPuesto(q, id, x)); }
export async function puestoPagina(id: string, pagina: string | null): Promise<ResP> { const u = await quien(); return u ? enlazarPagina(u.id, id, pagina === null ? null : String(pagina)) : SIN; }
export async function puestoProducto(id: string, producto: string | null, x: ProductoIn): Promise<ResP & { id?: string }> { return await como((q) => guardarProducto(q, id, producto, x)); }
export async function puestoHay(id: string, producto: string, hay: boolean): Promise<ResP> { return await como((q) => hayProducto(q, id, producto, hay === true)); }
export async function puestoQuitarProducto(id: string, producto: string): Promise<ResP> { return await como((q) => quitarProducto(q, id, producto)); }
export async function puestoRenovar(id: string): Promise<ResP & { n?: number }> { return await como((q) => renovarLista(q, id)); }
export async function puestoPaso(id: string, numero: string, paso: PasoApartado, motivo?: string): Promise<ResP> { return await como((q) => pasoApartado(q, id, numero, paso, motivo)); }
export async function puestoNoVoy(id: string, fecha: string): Promise<ResP & { cancelados?: number }> { return await como((q) => noVoy(q, id, String(fecha ?? ""))); }
export async function puestoSiVoy(id: string, fecha: string): Promise<ResP> { return await como((q) => siVoy(q, id, String(fecha ?? ""))); }
