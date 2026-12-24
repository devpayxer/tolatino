"use server";
/* 24 dic (S-75) · Cambia lo escrito en un buscador por su llave (lib/busqueda.ts). Solo con sesión; la llave abre solo para quien la pidió y no da permiso de nada:
   cada pantalla sigue decidiendo qué puede ver esa persona. */
import { yo } from "@/lib/cuenta";
import { sellarBusqueda } from "@/lib/busqueda";

export async function llaveBusqueda(texto: string): Promise<string | null> {
  const u = await yo(), t = typeof texto === "string" ? texto.trim() : "";
  return u && t ? sellarBusqueda(t, u.id) : null;
}
