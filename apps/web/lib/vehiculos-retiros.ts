import "server-only";
import { MARCAS } from "./catalogo-auto-comun";
import { retirosDe, type RetirosModelo } from "./retiros";
import type { Vehiculo } from "./vehiculos";

/* D-2 · Retiros para el modelo y año de MIS vehículos (cambio 12 de auto-d.md). Recibe la lista que ya salió de mios / mio (con el user_id de la
   sesión): aquí no se lee ningún vehículo. Los datos públicos de NHTSA son por marca, modelo y año, sin VIN; por eso se dice «retiros para tu modelo
   y año» y, si no cruza nada, no se afirma que no tenga. La marca va por su nombre (MARCAS: «chevy» → Chevrolet); «otra marca» no cruza. */
export async function retirosMios(L: Vehiculo[]): Promise<RetirosModelo> {
  return retirosDe(L.filter((v) => v.make !== "otra").map((v) => ({ id: v.id, make: MARCAS.find((m) => m[0] === v.make)?.[1] ?? null, model: v.model, year: v.year })));
}
