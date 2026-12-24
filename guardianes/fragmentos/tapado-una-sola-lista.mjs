// 23 dic (Seguridad · S-76) · Guardián tapadoUnaSolaLista: las formas de un dato que nunca se guarda ni sale viven en UNA lista (pruebas/lib/casos-tapado.cjs) y la
// cumplen las dos partes: tapar() (se corre aquí el archivo real) y texto_con_secretos en la base (la prueba tapar-formas la corre entera contra ella).
//   (1) tapar() tapa cada forma de SI sin dejar el dato, y no toca ninguna de NO (teléfonos, precios, pedidos);  (2) la lista no se encoge;
//   (3) la prueba pasa la lista por la base, y la base no rechaza lo ya tapado ni lo que tapar() deja en miles de combinaciones;  (4) la última texto_con_secretos cubre códigos, contraseñas, banco y lo dicho con palabras.
// Al revés: pruebas/alreves/alrevesTapadoLista.cjs.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const G = "tapadoUnaSolaLista";
export const NOMBRE = G;
const C = "pruebas/lib/casos-tapado.cjs", T = "apps/web/lib/compa/tapar.ts", P = "pruebas/e2e/tapar-formas.cjs", MD = "packages/db/migrations";
const MIN_SI = 221, MIN_NO = 167;
export function tapadoUnaSolaLista({ falla }) {
  const mal = (f, m) => falla(G, f, 0, m);
  for (const f of [C, T, P]) if (!existsSync(f)) return mal(f, "falta una parte del tapado (la lista, tapar() o su prueba)");
  try {
    const req = createRequire(import.meta.url), ts = req("typescript");
    const corre = (js) => { const m = { exports: {} }; new Function("module", "exports", js)(m, m.exports); return m.exports; };
    const { SI, NO } = corre(readFileSync(resolve(C), "utf8"));
    const { tapar } = corre(ts.transpileModule(readFileSync(T, "utf8").replace(/^import "server-only";\n/, ""), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText);
    if (SI.length < MIN_SI || NO.length < MIN_NO) mal(C, `la lista se encogió (${SI.length} formas y ${NO.length} que no se tapan; mínimo ${MIN_SI} y ${MIN_NO})`);
    for (const [t, fuera] of SI) { const r = tapar(t); if (!r.tapado || r.texto.includes(fuera)) mal(T, `tapar() deja pasar una forma de la lista: «${t.slice(0, 60)}»`); }
    for (const t of NO) if (tapar(t).tapado) mal(T, `tapar() tapa de más: «${t.slice(0, 60)}»`);
  } catch (e) { mal(T, `no pude correr tapar() con la lista: ${String(e.message).slice(0, 100)}`); }
  const p = readFileSync(P, "utf8");
  if (!p.includes("require('../lib/casos-tapado.cjs')") || !p.includes("array[${SI.map(([t]) => lit(t)).join(',')}]::text[]) x where not texto_con_secretos(x)")) mal(P, "la prueba ya no pasa la lista entera por la base");
  if (!p.includes("base(SI.map(([t]) => tapar(t).texto)) === ''") || !p.includes("base(NO) === ''")) mal(P, "la prueba ya no mira que la base acepte lo ya tapado y lo que no se tapa");
  if (!p.includes("require('../lib/tapado-combinado.cjs')") || !p.includes("l.length > 10000 && !no.length")) mal(P, "la prueba ya no mira las combinaciones: lo que tapar() deja, la base no lo puede rechazar");
  const ult = readdirSync(MD).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort().filter((x) => /create or replace function texto_con_secretos\(/.test(readFileSync(`${MD}/${x}`, "utf8"))).at(-1);
  const q = ult ? readFileSync(`${MD}/${ult}`, "utf8") : "";
  for (const [re, que] of [[/-- Códigos de verificación/, "los códigos"], [/-- Contraseñas con cifras/, "las contraseñas"], [/-- Banco/, "el banco"], [/── Dicho con palabras ──/, "lo dicho con palabras"]]) if (!re.test(q)) mal(`${MD}/${ult ?? ""}`, `la última texto_con_secretos ya no cubre ${que}`);
}
