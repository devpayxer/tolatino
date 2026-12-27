// 23 dic (C-6, pieza 1; plan docs/diseno/plan/c6-menu-y-alergias.md, reglas 1 a 6) · Guardián alergenoDeclarado (datos de salud: CE, nace con su «al revés»).
// Un «no lleva» solo lo dice el negocio, y lo que no ha dicho se enseña como no dicho. Afirma:
//   (a) lib/dieta.ts: el filtro compara con lo declarado y nada más; una opción que no lo dice pone en duda el «no lleva» del plato; las marcas viejas solo dan «no» en «sin gluten».
//   (b) La base (0850): las marcas viejas tampoco dan otro «no», y dietary tiene su check.
//   (c) En apps/web nadie escribe «no» en un alérgeno fuera del editor del dueño (app/panel/Dieta.tsx, que lo pone al tocarlo).
//   (d) platoGuardar limpia y comprueba lo que llega (leerDietary, contradiceTexto); ni el alta ni los sugeridos escriben dietary.
//   (e) La ficha enseña lo no dicho; El Compa recibe lo declarado con la nota de qué significa lo que falta.
// Al revés: pruebas/alreves/alrevesAlergeno.cjs. Pruebas: pruebas/e2e/c6-dieta-base.cjs y c6-dieta-ui.cjs.
import { readdirSync } from "node:fs";
export const NOMBRE = "alergenoDeclarado";

export function alergenoDeclarado({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", D = `${W}/lib/dieta.ts`, L = `${W}/app/(app)/n/[id]/Lleva.tsx`, A = `${W}/app/panel/acciones-menu.ts`, P = `${W}/app/panel/Dieta.tsx`, K = `${W}/lib/compa/contexto-negocio.ts`,
    M = "packages/db/migrations/0850_alergenos_en_tres_estados.sql", ALTA = `${W}/lib/onb/alta-catalogo.ts`;
  for (const f of [D, L, A, P, K, M, ALTA]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los alérgenos declarados");
  const no = (f, t) => falla(G, f, 0, t), CL = "leche|huevo|pescado|mariscos|nueces|mani|trigo|soya|sesamo|gluten|vegano|vegetariano|halal|picante";

  // (a)
  const d = sinComent(D);
  if (!/return !!f && d\[f\.clave\] === f\.v;/.test(d)) no(D, "el filtro (cumple) compara con lo declarado, sin dar por bueno lo no dicho");
  if (!/plato\[k\] === "no" && elegidas\.some\(\(o\) => o\[k\] === undefined\)\) duda\.push\(k\)/.test(d)) no(D, "una opción que no lo dice pone en duda el «no lleva» del plato");
  if (!/sinDecir: NUEVE\.filter\(\(k\) => d\[k\] === undefined\)/.test(d)) no(D, "lo no dicho se cuenta como no dicho (loDicho.sinDecir)");
  const viejas = /export const desdeTags[^\n]*/.exec(d)?.[0] ?? "";
  if (!viejas || (viejas.match(/"no"/g) ?? []).length !== 1 || !/\["sg", "gluten", "no"\]/.test(viejas)) no(D, "de las marcas viejas solo sale un «no»: «sin gluten»");

  // (b)
  const m = sinComent(M);
  const pares = /from \(values ([^\n]*)\) v\(tag, clave, valor\)/.exec(m)?.[1] ?? "";
  if ((pares.match(/'no'/g) ?? []).length !== 1 || !/\('sg', 'gluten', 'no'\)/.test(pares)) no(M, "de las marcas viejas solo sale un «no»: «sin gluten»");
  if (!/items_dietary_ok check \(dietary_ok\(dietary\)\)/.test(m)) no(M, "falta el check de dietary");

  // (c)
  const ver = (x) => readdirSync(x, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${x}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${x}/${e.name}`] : []));
  const escribe = new RegExp(`["']?\\b(?:${CL})\\b["']?\\s*:\\s*["']no["']|\\[["'](?:${CL})["']\\]\\s*=\\s*["']no["']|"(?:${CL})"\\s*:\\s*"no"`);
  for (const f of [...ver(`${W}/lib`), ...ver(`${W}/app`)]) if (f !== D && f !== P && escribe.test(sinComent(f))) no(f, "nadie más que el dueño, en su editor, dice que algo no lleva un alérgeno");

  // (d)
  const a = sinComent(A);
  if (!/const dieta = leerDietary\(p\?\.dietary\), choca = contradiceTexto\(dieta\);\s*if \(choca\) return no\(/.test(a)) no(A, "platoGuardar limpia lo que llega y no guarda lo que se contradice");
  if (/dietary/.test(sinComent(ALTA))) no(ALTA, "un sugerido nunca declara por el negocio");

  // (e)
  const l = sinComent(L);
  if (!/data-bloque="sin-decir"/.test(l) || !/D\.sinDecir\.length === NUEVE\.length/.test(l) || !/D\.sinDecir\.map\(bi\)/.test(l)) no(L, "la ficha dice lo que el negocio no ha dicho");
  if (!/conOpciones\(d, elegidas\)/.test(l) || !/\{o\.duda\.length > 0 && <div>/.test(l)) no(L, "la ficha avisa cuando una opción quita el «no lleva»");
  const k = sinComent(K);
  if (!/alergias: ALERGIAS\[lang\]/.test(k) || !/el negocio NO lo ha dicho/.test(k) || !/has NOT said it/.test(k)) no(K, "El Compa recibe qué significa un alérgeno que no sale");
}
