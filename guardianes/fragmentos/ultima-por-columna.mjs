/* 24 dic · ultimaPorColumna: una consulta que elige UNA fila (`distinct on` o `limit 1`) y devuelve la fecha como texto con el nombre de su columna (`${ISO("at")} as at`)
   no ordena por ese nombre a secas: Postgres ordena por el texto, que llega a segundos, y con dos filas en el mismo segundo puede elegir la vieja (visto en prov9v:
   Salud no mostraba la prueba de la llave en uso). Se ordena por tabla.columna. Al revés: pruebas/alreves/alrevesUltimaPorColumna.cjs. */
import { execSync } from "node:child_process";
export const NOMBRE = "ultimaPorColumna";
export function ultimaPorColumna({ falla, sinComent, existsSync }) {
  let vistas = 0;
  for (const f of execSync("git ls-files -z -co --exclude-standard 'apps/web/lib/*.ts' 'apps/web/app/*.ts' 'apps/web/app/*.tsx'", { encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean)) {
    if (!existsSync(f)) continue;
    for (const [, q] of sinComent(f).matchAll(/`([^`]*\bselect\b[^`]*)`/gi)) {
      const hondo = (i) => { let n = 0; for (let k = 0; k < i; k++) n += q[k] === "(" ? 1 : q[k] === ")" ? -1 : 0; return n; };
      const nombres = [...q.matchAll(/(?:\$\{ISO\([^)]*\)\}|\bto_char\([^`]*?'[^']*'\)) as "?(\w+)"?/g)].map((m) => [m[1], hondo(m.index + m[0].length)]);
      if (nombres.length) vistas++;
      for (const o of q.matchAll(/\border by ((?:(?! limit |\border by\b)[^;])*)( limit 1\b(?!\d))?/gi)) {
        if (!o[2] && !/\bdistinct on\b/i.test(q)) continue;
        const h = hondo(o.index);
        for (const [n, d] of nombres) if (d === h && new RegExp(`(?<![\\w.])${n}\\b(?!\\()`).test(o[1])) falla(NOMBRE, f, 0, `elige la última por «${n}», que ahí es el texto con segundos y no la columna: ordena por tabla.${n} (y por id)`);
      }
    }
  }
  if (vistas < 100) falla(NOMBRE, "apps/web/lib", 0, `solo vi ${vistas} consultas con la fecha como texto: el guardián no está mirando bien`);
}
