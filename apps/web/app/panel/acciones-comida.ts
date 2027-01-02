"use server";
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { txAcceso } from "@/lib/acceso-db";
import { guardarDiaEmpieza } from "@/lib/cierre-dia";
import { clienteDe, clientesDe, clienteValido, guardarNotaCliente, type ClienteFicha } from "@/lib/clientes-comida";
import { tx } from "@/lib/db";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { estacionHecha, guardarEstacion, platosAEstacion, quitarEstacion } from "@/lib/cocina-estaciones";
import { guardarTope, type TopeFranja } from "@/lib/tope-franja";
import { guardarTramos, tramosTexto } from "@/lib/tramos-panel";
import type { Res } from "./acciones";

/* Comida, parte 4 (docs/diseno/plan/comida-parte-4.md) · Las acciones del panel de sus piezas. Cada una comprueba el permiso de su parte y deja su auditoría en la misma transacción. */
const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
async function entrar(id: unknown, parte: string): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, parte) : null;
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* El envío por distancia (Entrega › Zona y costo). null = un solo precio para toda la zona. */
export async function envioTramos(id: string, tramos: unknown): Promise<Res> {
  const a = await entrar(id, "dlv");
  if (!a) return SIN_ACCESO;
  let r: Awaited<ReturnType<typeof guardarTramos>> | undefined;
  await tx(async (c) => {
    r = await guardarTramos(c, a.negocio.id, tramos);
    if (r.ok) await auditar(c, a, "entrega.tramos", { envio: tramosTexto(r.antes) }, { envio: tramosTexto(r.v) });
  });
  return r!.ok ? { ok: true } : { ok: false, mensaje: (r as { msg: { es: string; en: string } }).msg };
}

/* Un cambio con su auditoría, los dos en la misma transacción. */
type Hecho = { ok: true } | { ok: false; msg: { es: string; en: string } };
async function cambia<T extends Hecho>(a: Acceso, hacer: (c: PoolClient) => Promise<T>, accion: string, rastro: (r: Extract<T, { ok: true }>) => [unknown, unknown]): Promise<Res> {
  const r = await tx(async (c) => { const x = await hacer(c); if (x.ok) { const [antes, ahora] = rastro(x as Extract<T, { ok: true }>); await auditar(c, a, accion, antes, ahora); } return x; });
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}

/* El tope por franja (Pedidos en línea › Cocina). Vacío = sin tope. */
const topeTexto = (t: TopeFranja) => ({ pedidos_cada_15_min: t.pedidos ?? "sin tope", platos_cada_15_min: t.platos ?? "sin tope" });
export async function topeFranja(id: string, x: { pedidos: number | null; platos: number | null }): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  return cambia(a, (c) => guardarTope(c, a.negocio.id, x), "pedidos.tope_franja", (r) => [topeTexto(r.antes), topeTexto(r.v)]);
}
/* Las estaciones de la cocina: crear o cambiar el nombre, quitar, y qué platos van a cada una. */
export async function estacionGuardar(id: string, x: { id: string | null; nombre: string }): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  return cambia(a, (c) => guardarEstacion(c, a.negocio.id, { id: typeof x?.id === "string" ? x.id : null, nombre: String(x?.nombre ?? "") }), "cocina.estacion", (r) => [r.antes ? { estacion: r.antes } : null, { estacion: r.nombre }]);
}
export async function estacionQuitar(id: string, estacion: string): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  return cambia(a, (c) => quitarEstacion(c, a.negocio.id, String(estacion ?? "")), "cocina.estacion_quitar", (r) => [{ estacion: r.nombre }, null]);
}
export async function estacionPlatos(id: string, items: string[], estacion: string | null): Promise<Res> {
  const a = await entrar(id, "cat");
  if (!a) return SIN_ACCESO;
  return cambia(a, (c) => platosAEstacion(c, a.negocio.id, items, estacion == null ? null : String(estacion)), "cocina.platos", (r) => [null, { platos: r.n, estacion: estacion == null ? "General" : String(estacion) }]);
}
/* «Hecho» en una estación. Queda quién y cuándo en operation_estaciones; no es un cambio de ajustes. */
export async function cocinaHecha(id: string, x: { numero: string; estacion: string | null; hecha: boolean }): Promise<Res> {
  const a = await entrar(id, "ord");
  if (!a) return SIN_ACCESO;
  const r = await tx((c) => estacionHecha(c, a.negocio.id, a.yo.id, { numero: String(x?.numero ?? ""), estacion: typeof x?.estacion === "string" ? x.estacion : null, hecha: x?.hecha === true }));
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}

/* A qué hora empieza el día del negocio (Cobros › Cierre del día). */
export async function diaEmpieza(id: string, hora: number): Promise<Res> {
  const a = await entrar(id, "pay");
  if (!a) return SIN_ACCESO;
  return cambia(a, (c) => guardarDiaEmpieza(c, a.negocio.id, hora), "cierre.dia_empieza", (r) => [{ hora: r.antes }, { hora: r.v }]);
}
/* Clientes: buscar, ordenar y seguir la lista, y abrir una ficha. Piden «Clientes»; lo demás (interruptor, dueño de hoy, nota) lo decide lib/clientes-comida.ts. */
export async function clientesLeer(id: string, x: { q?: string; orden?: string; antes?: string | null }) {
  const a = await entrar(id, "cli");
  return a ? clientesDe(a.negocio.id, a.yo.id, { q: String(x?.q ?? ""), orden: String(x?.orden ?? ""), antes: typeof x?.antes === "string" ? x.antes : null }) : null;
}
export async function clienteLeer(id: string, cliente: string): Promise<ClienteFicha | null> {
  const a = await entrar(id, "cli"), de = clienteValido(cliente);
  return a && de ? clienteDe(a.negocio.id, a.yo.id, de) : null;
}
/* La nota del equipo sobre un cliente: pide «Clientes». La auditoría dice que cambió, nunca de quién ni qué dice. */
export async function notaCliente(id: string, cliente: string, texto: string): Promise<Res> {
  const a = await entrar(id, "cli");
  if (!a) return SIN_ACCESO;
  const r = await txAcceso({ negocio: a.negocio.id }, async (c) => {
    const x = await guardarNotaCliente(c, a.negocio.id, a.yo.id, cliente, texto);
    if (x.ok && (x.habia || x.hay)) await auditar(c, a, "clientes.nota", { nota: x.habia }, { nota: x.hay });
    return x;
  });
  return r.ok ? { ok: true } : { ok: false, mensaje: r.msg };
}
