// 24 dic · Guardián redefineServida (fallo real: caso_partes, en la 1123 ya servida y otra vez en la 1046, que llegó después): ninguna migración sin servir define una función, vista, trigger,
// política o restricción que otra ya servida, con número mayor, también define, salvo que una posterior a las dos la deje entera. Si no, la base servida y una desde cero quedan distintas.
// Las reglas y lo que no se ve: scripts/datos/redefine-servida.mjs. Sin origin/pruebas en el clon no hay con qué comparar: el CI la trae. Al revés: pruebas/alreves/alrevesRedefineServida.cjs.
import { chocan, DIR, ES, servidas } from "../../scripts/datos/redefine-servida.mjs";
import { readdirSync } from "node:fs";
export const NOMBRE = "redefineServida";
export function redefineServida({ falla, readFileSync }) {
  const S = servidas();
  if (!S) return console.warn(`⚠ [${NOMBRE}] sin origin/pruebas en este clon: no se comparó qué migraciones se pisan`);
  const M = readdirSync(DIR).filter((f) => ES.test(f)).map((f) => ({ f, sql: readFileSync(`${DIR}/${f}`, "utf8"), servida: S.has(f) }));
  // Que de verdad lee: el esquema tiene más de mil funciones y triggers escritos en sus migraciones.
  if (M.length < 500 || !chocan([{ f: "0001_a.sql", sql: "create or replace function x_y(a int) returns int", servida: false }, { f: "0002_b.sql", sql: "create function public.x_y()", servida: true }]).length)
    return falla(NOMBRE, "scripts/datos/redefine-servida.mjs", 0, "no está leyendo las migraciones o ya no ve un choque de muestra");
  for (const r of chocan(M)) falla(NOMBRE, `${DIR}/${r.servida}`, 0, `redefine ${r.objeto}, que la ${r.cero.slice(0, 4)} también define: desde cero manda la ${r.cero.slice(0, 4)} y en la base servida, esta. Una migración posterior a las dos tiene que llevar las dos partes`);
}
