// 24 dic · Guardián redefineServida (fallo real: caso_partes, en la 1123 ya servida y otra vez en la 1046, que llegó después): ninguna migración sin servir define una función, vista, trigger,
// política o restricción que otra ya servida, con número mayor, también define, salvo que una posterior a las dos la deje entera. Si no, la base servida y una desde cero quedan distintas.
// Las reglas y lo que no se ve: scripts/datos/redefine-servida.mjs. Sin origin/pruebas en el clon no hay con qué comparar: el CI la trae. Al revés: pruebas/alreves/alrevesRedefineServida.cjs.
import { chocan, DIR, ES, servidas, viejas } from "../../scripts/datos/redefine-servida.mjs";
import { readdirSync } from "node:fs";
export const NOMBRE = "redefineServida";
export function redefineServida({ falla, readFileSync }) {
  const S = servidas();
  if (!S) return console.warn(`⚠ [${NOMBRE}] sin origin/pruebas en este clon: no se comparó qué migraciones se pisan`);
  const M = readdirSync(DIR).filter((f) => ES.test(f)).map((f) => ({ f, sql: readFileSync(`${DIR}/${f}`, "utf8"), servida: S.has(f) }));
  // Que de verdad lee: el esquema tiene más de mil funciones y triggers escritos en sus migraciones.
  if (M.length < 500 || !chocan([{ f: "0001_a.sql", sql: "create or replace function x_y(a int) returns int", servida: false }, { f: "0002_b.sql", sql: "create function public.x_y()", servida: true }]).length)
    return falla(NOMBRE, "scripts/datos/redefine-servida.mjs", 0, "no está leyendo las migraciones o ya no ve un choque de muestra");
  // 26 dic (perfil_fuerza y evt_liq_calc) · Y ninguna sin servir se escribe desde una versión vieja de su función.
  const q = (f, x, servida) => ({ f, servida, sql: `create or replace function x_y() returns int as $$\n${x}\n$$ language sql;` }), A = "select 1 from tabla_de_antes;", B = "select 2 from tabla_de_ahora;";
  if (viejas([q("0001_a.sql", A, true), q("0002_b.sql", B, true), q("0003_c.sql", A, false)]).length !== 1) return falla(NOMBRE, "scripts/datos/redefine-servida.mjs", 0, "ya no ve una función escrita desde una versión vieja");
  for (const v of viejas(M)) falla(NOMBRE, `${DIR}/${v.f}`, 0, `${v.funcion} no parte de su última versión (${v.ultima.slice(0, 4)}): trae de vuelta «${v.revive.slice(0, 90)}» y pierde «${v.pierde.slice(0, 90)}». Cópiala de la última y añade lo tuyo; si es a propósito: «-- vuelve a la de antes: ${v.funcion} · <por qué>»`);
  for (const r of chocan(M)) falla(NOMBRE, `${DIR}/${r.servida}`, 0, `redefine ${r.objeto}, que la ${r.cero.slice(0, 4)} también define: desde cero manda la ${r.cero.slice(0, 4)} y en la base servida, esta. Una migración posterior a las dos tiene que llevar las dos partes`);
}
