import "server-only";
import { db } from "./db";

/* TIE-1b · La tienda que puede recibir citas: ya tiene servicios, o una de sus subcategorías se reserva y la lista de Tiendas está encendida. `b` es el alias de businesses.
   La misma regla para ofrecerlo en el panel (tiendaPuedeCitas) y para encenderlo (citasModulo): lo decide el servidor. Guardián tiendaConCita. */
export const TIENDA_CON_CITA = (b: string) =>
  `(${b}.category_id = 'NEG-TIENDA' and ('svc' = any(${b}.modules_on) or exists (select 1 from categories k join subcategory_profiles p on p.subcategory_id = any(${b}.subcategory_ids) where k.id = ${b}.category_id and k.catalog_on and p.cta = 'reservar')))`;
export async function tiendaPuedeCitas(id: string): Promise<boolean> {
  return !!(await db().query(`select 1 from businesses b where b.id = $1 and ${TIENDA_CON_CITA("b")}`, [id])).rowCount;
}
