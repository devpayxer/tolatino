/* 22 dic (contrato de formas de cobro) · Las formas de cobro de cada categoría, cargadas de verdad de apps/web/lib/cobro/<categoría>.ts (datos puros, sin
   importar nada que corra): se transpilan con el typescript del repo, como hacen los guardianes, y se evalúan. Sin expresiones regulares: si un archivo no
   carga o importa algo que no es de su carpeta, falla. Lo usan el generador (generar.mjs) y el guardián formaConMotor. */
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

export const DIR_COBRO = "apps/web/lib/cobro";
/* Un archivo de datos puros de apps/web/lib (sin importar nada que corra), cargado igual: attrs-plantilla.ts. */
export function cargarPuro(raiz, rel) {
  const ts = createRequire(import.meta.url)("typescript"), mod = { exports: {} };
  const js = ts.transpileModule(readFileSync(join(raiz, rel), "utf8"), { fileName: rel, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", js)(mod, mod.exports, (m) => { throw new Error(`${rel} importa ${m}: son datos puros, no importa nada que corra`); });
  return mod.exports;
}
/* Los módulos de una carpeta de datos puros (lib/cobro, lib/marcas): solo se importan entre ellos. */
function carpetaPura(raiz, carpeta) {
  const ts = createRequire(import.meta.url)("typescript"), dir = join(raiz, carpeta), hechos = new Map();
  const uno = (n) => {
    if (hechos.has(n)) return hechos.get(n);
    const mod = { exports: {} };
    const js = ts.transpileModule(readFileSync(join(dir, `${n}.ts`), "utf8"), { fileName: `${n}.ts`, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", js)(mod, mod.exports, (m) => {
      const x = /^\.\/([a-z]+)$/.exec(m);
      if (!x) throw new Error(`${carpeta}/${n}.ts importa ${m}: son datos puros, solo se importan entre ellos`);
      return uno(x[1]);
    });
    hechos.set(n, mod.exports);
    return mod.exports;
  };
  return { dir, uno };
}
/* Las marcas de un sugerido (lib/marcas, 0535): lo que exporta indice.ts, lo de reglas.ts, COMUNES y porArchivo { bell: {cat, nombres, palabras}, … }. */
export const DIR_MARCAS = "apps/web/lib/marcas";
export function cargarMarcas(raiz) {
  const { dir, uno } = carpetaPura(raiz, DIR_MARCAS), porArchivo = {};
  for (const n of readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => f.replace(/\.ts$/, "")).sort()) {
    if (["tipo", "indice", "comunes", "reglas"].includes(n)) continue;
    const v = Object.values(uno(n));
    if (v.length !== 1 || typeof v[0]?.cat !== "string" || typeof v[0].nombres !== "object") throw new Error(`${DIR_MARCAS}/${n}.ts exporta UN objeto MarcasCat (tipo.ts)`);
    porArchivo[n] = v[0];
  }
  return { ...uno("indice"), ...uno("reglas"), COMUNES: uno("comunes").COMUNES, porArchivo };
}
/* { COBROS: lo que junta indice.ts, porArchivo: { auto: {cat, motor, kinds, etiquetas}, … } (cada archivo de categoría de la carpeta) } */
export function cargarCobro(raiz) {
  const { dir, uno } = carpetaPura(raiz, DIR_COBRO);
  const archivos = readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "tipo.ts" && f !== "indice.ts").map((f) => f.replace(/\.ts$/, "")).sort();
  const porArchivo = Object.fromEntries(archivos.map((n) => {
    const v = Object.values(uno(n));
    if (v.length !== 1 || typeof v[0]?.cat !== "string" || !Array.isArray(v[0].kinds)) throw new Error(`${DIR_COBRO}/${n}.ts exporta UN objeto CobroCat (tipo.ts)`);
    return [n, v[0]];
  }));
  return { COBROS: uno("indice").COBROS, porArchivo };
}
