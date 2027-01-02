import "server-only";
import { qAcceso } from "./acceso-db";
import { estacionesDe, mapa, type Cocina, type Estacion } from "./cocina-estaciones";
import { topePanel, type TopePanel } from "./tope-franja";

/* Comida en el panel nuevo: lo que pinta «Menú › Cocina» (y la estación dentro del plato). Quien llama ya comprobó que lleva «Lo que vendes».
   Aparte de cocinaDe, que es de quien atiende pedidos. `mapa`: plato → estación; `combos`: se reparten por sus partes, no van a ninguna. */
export type CocinaMenu = { on: boolean; pro: boolean; estaciones: Estacion[]; mapa: Record<string, string>; combos: string[]; tope: TopePanel | null };
export type ComidaPanel = { cocina: Cocina | null; menu: CocinaMenu | null; ticket: string | null /* el número del pedido abierto, si tiene ticket */; envio?: import("./tramos-panel").TramosPanel | null /* Delivery, por distancia */; clientes?: ClientesPanel | null; dinero?: DineroPanel | null };
/* Clientes: null = esta persona no lleva «Clientes» aquí; lista null = está en otra pestaña (solicitudes). */
export type ListaClientes = NonNullable<Awaited<ReturnType<typeof import("./clientes-comida").clientesDe>>>;
export type ClientesPanel = { lista: ListaClientes | null };
/* Cierre del día e Informes, solo para quien lleva Cobros: qué está encendido en la ciudad y, en su pantalla, sus datos. */
export type CierreVista = Extract<NonNullable<Awaited<ReturnType<typeof import("./cierre-dia").cierreDe>>>, { on: true }>;
export type InformeVista = NonNullable<Awaited<ReturnType<typeof import("./cierre-dia").informeDe>>> & { rango: number };
export type DineroPanel = { cierre: boolean; informes: boolean; dia?: CierreVista; inf?: InformeVista };

export async function cocinaMenu(negocio: string): Promise<CocinaMenu | null> {
  const b = (await qAcceso<{ on: boolean; pro: boolean }>({ negocio },
    `select b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.estaciones', b.city_id) as on, coalesce((select s.plan = 'pro' from business_stats_cache s where s.business_id = b.id), false) as pro from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b) return null;
  const combos = (await qAcceso<{ i: string }>({ negocio }, `select distinct item_id::text as i from combo_slots where business_id = $1 and removed_at is null`, [negocio])).rows.map((x) => x.i);
  return { ...b, estaciones: await estacionesDe(negocio), mapa: Object.fromEntries(await mapa(negocio)), combos, tope: await topePanel(negocio) };
}
