"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { ofertaDriveCliente, type OfertaDrive } from "@/lib/drive-cliente";

/* 9dd-7 · En el pago: ¿este pedido iría por la regla de DoorDash Drive? Solo LEE (no aparta ni cobra nada): devuelve el cargo de entrega que el servidor
   cobraría y la clave de la regla que la persona está viendo (al enviar, pedir.ts exige que siga siendo esa). Sin Drive para este pedido: null y la
   pantalla queda como siempre. 9dd-4: con los artículos del carrito; si DoorDash no lo lleva y el negocio no tiene equipo, { soloPickup } con el motivo. */
export async function ofertaDrive(negocio: string, direccion: string | null, sub: number, conTarjeta: boolean, articulos: string[] = [], libras = 0): Promise<OfertaDrive | null> {
  if (!(await mismoOrigen())) return null;
  const u = await yo();
  if (!u) return null;
  return ofertaDriveCliente(u.id, negocio, direccion, sub, conTarjeta, Array.isArray(articulos) ? articulos.map(String).slice(0, 200) : [], Number(libras) || 0).catch(() => null);
}
