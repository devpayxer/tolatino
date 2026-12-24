"use server";
/* 24 dic (S-75) · Cambia lo escrito en un buscador por su llave (lib/busqueda.ts). Solo con sesión; la llave abre solo para quien la pidió y no da permiso de nada:
   cada pantalla sigue decidiendo qué puede ver esa persona. Hasta 120 por minuto y persona (la caja busca sola mientras se escribe). */
import { yo } from "@/lib/cuenta";
import { sellarBusqueda } from "@/lib/busqueda";
import { dentroDelTope } from "@/lib/topes";

export async function llaveBusqueda(texto: string): Promise<{ b: string } | { b: null; tope: boolean }> {
  const u = await yo(), t = typeof texto === "string" ? texto.trim() : "";
  if (!u || !t) return { b: null, tope: false };
  if (!(await dentroDelTope("buscar_llave", u.id, 120))) return { b: null, tope: true };
  return { b: sellarBusqueda(t, u.id) };
}
