// CD (14 dic) · Guardián pruebasFirmes: una prueba de punta a punta no encuentra un campo por su POSICIÓN ni compara una lista que otra función puede
// ampliar. Salió de un caso real: al añadir campos a Panel › Entrega se rompieron pruebas SIN fallo de producto, porque llenaban «los dos últimos
// campos» (`locator('main input').nth(nc - 2)`) o comparaban la lista ENTERA de `notif_templates where key like 'biz_alc_licencia_%'` con cuatro
// claves exactas. Lo integra el orquestador en guardianes/run.mjs:
//   `import { pruebasFirmes } from "./fragmentos/pruebas-firmes.mjs";` y el método
//   `pruebasFirmes() { pruebasFirmes({ readFileSync, readdirSync, existsSync, falla }); },`
// Mientras tanto corre solo: «node guardianes/fragmentos/pruebas-firmes.mjs» (sale 1 con las líneas «[pruebasFirmes] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesPruebasFirmes.cjs.
//
// Mira cada .cjs de pruebas/e2e (sin comentarios) y prohíbe:
// (a) Elegir un campo o botón por su POSICIÓN relativa al total o sobre un selector genérico (cualquiera de estas):
//     (a1) `.nth(<algo> - N)`: «el N-ésimo desde el final» de una cuenta que la prueba midió (`nc - 2`, `tot - 1`, `await x.count() - 1`).
//     (a2) `.last()` o `.nth(N)` DIRECTO sobre `locator('input')`, `locator('main input')`, `locator('button')`, `locator('select')`, `locator('textarea, input')`
//          y variantes que solo suman `[type=text]` o `:not([type=file])` (un selector que no dice QUÉ campo es). Los de archivo (`input[type=file]`)
//          no cuentan: son otro tipo de campo. Con `.filter(...)` real o un `getByLabel`/`getByRole(..., { name })` ya no es genérico.
//     (a3) `getByRole('textbox' | 'button' | 'checkbox' | 'combobox').nth(N)` SIN nombre: lo mismo con otra forma.
//     NO entra (se midió; son decenas y legítimos): `.first()`, `.nth(N)` sobre una lista de RESULTADOS o filas (tarjetas, filas de tabla, «Editar
//     nombre»), `.last()` sobre `textarea` (el motivo de un diálogo: el diálogo es lo último del documento por construcción), `.last()` sobre
//     `getByRole('textbox')`, `.last()` sobre algo con nombre o texto (`getByRole('button', { name })`, `getByText(..., { exact: true })`) y
//     `getByText` sin `exact` (demasiado ancho: se cuenta en el reporte, no se prohíbe).
// (b) Comparar la lista COMPLETA de un `like '…%'` con un literal exacto: una consulta con `like '…%'` cuyo resultado (`string_agg`, `array_agg`,
//     `.join(',')`) se compara con `===`/`==` a una cadena con comas. Otra función que añada una fila del mismo prefijo la rompe sin fallo de producto.
//     Se arregla pidiendo las claves que la prueba espera (`= any($1::text[])`) o comparando solo las que le importan.
// Solo mira consultas y comparaciones de UNA línea (así están escritas todas hoy); una instrucción partida en dos líneas no la ve.
const G = "pruebasFirmes";
export const NOMBRE = G;

// Un selector «sin nombre»: solo etiquetas de campo (input, textarea, select, button), con a lo sumo [type=text] o :not([type=file]) / :not([type]),
// con un prefijo de zona (main, form, [role=dialog]) y en lista separada por comas.
const UNO = String.raw`(?:(?:main|form|\[role=['"]?dialog['"]?\]) )?(?:input|textarea|select|button)(?:\[type=['"]?text['"]?\]|:not\(\[type(?:=['"]?file['"]?)?\]\))*`;
const GENERICO = String.raw`${UNO}(?:\s*,\s*${UNO})*`;
// `locator('input')` (con comillas simples, dobles o de plantilla) y, opcionalmente, un `.filter({ hasText: '' })` vacío que no filtra nada.
const LOC = String.raw`locator\((?<q>['"\`])(?<sel>${GENERICO})\k<q>\)(?:\.filter\(\{\s*hasText:\s*(?<fq>['"\`])\k<fq>\s*\}\))?`;
const RE_A1 = /\.nth\(\s*(?:await\s+)?[A-Za-z_$](?:[^;\n()]|\([^()]*\))*?\s-\s*\d+\s*\)/;
const RE_A2 = new RegExp(String.raw`${LOC}\.(?<pos>last\(\)|nth\(\s*\d+\s*\))`, "g");
// El motivo de un diálogo (`locator('textarea').last()`) no se prohíbe: el diálogo es lo último del documento por construcción.
const SOLO_TEXTAREA = /^(?:(?:main|form|\[role=['"]?dialog['"]?\]) )?textarea$/;
const posicionGenerica = (l) => [...l.matchAll(RE_A2)].some((m) => !(m.groups.pos === "last()" && SOLO_TEXTAREA.test(m.groups.sel)));
// (a2 con variable) `const campos = pa.locator('input[...]');` y más abajo `campos.nth(1)` / `campos.last()`: el mismo defecto con un nombre en medio.
const RE_VARLOC = new RegExp(String.raw`(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*[\w$.]+\.${LOC}\s*[;,]`);
const RE_A3 = /getByRole\((['"])(?:textbox|button|checkbox|combobox)\1\)\.nth\(\s*\d+\s*\)/;
// (b) Una línea con un `where … like '…%…'` (literal), algo que junta filas en una cadena y un `===`/`==` a un literal con coma.
const RE_LIKE = /\bwhere\b[^`\n]*?\blike\s+(['"])[^'"\n]*%[^'"\n]*\1/i; // el like tiene que FILTRAR (después de where), no ser un valor del select
const RE_JUNTA = /\.join\(|\bstring_agg\(|\barray_agg\(|\barray_to_string\(/i;
const LIT_COMAS = String.raw`(['"\`])[^'"\`\n]*,[^'"\`\n]*\1`;
const RE_VAR = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/;

// El sinComent de run.mjs NO sirve aquí: una cadena como '**/panel/**' abre un «/*» falso y borra código hasta el siguiente «*/» (en fich8i.cjs
// dejaba ciego al guardián en cinco líneas). Este quita solo lo que de verdad es comentario: la línea que empieza con «//», un « // » con espacio
// (las URL llevan «://») y un «/* … */» que no sigue a «*», comilla ni letra y no abre con comilla (los globs y las cadenas no cuentan).
const sinComentarios = (t) => t
  .replace(/(?<![*'"`\w])\/\*(?!['"`])[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " "))
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/([ \t])\/\/[ \t].*$/gm, "$1");

export function pruebasFirmes({ readFileSync, readdirSync, existsSync, falla }) {
  const DIR = "pruebas/e2e";
  if (!existsSync(DIR)) return falla(G, DIR, 0, "(pruebas firmes) falta la carpeta de las pruebas de punta a punta");
  for (const nombre of readdirSync(DIR).filter((x) => x.endsWith(".cjs")).sort()) {
    const f = `${DIR}/${nombre}`;
    const lineas = sinComentarios(readFileSync(f, "utf8")).split("\n");
    // Variables que guardan el resultado de una consulta con like que junta filas (para ver después `var === 'a,b'`).
    const listas = new Map();
    lineas.forEach((l, i) => {
      if (RE_LIKE.test(l) && RE_JUNTA.test(l)) { const v = RE_VAR.exec(l); if (v) listas.set(v[1], i + 1); }
    });
    // Variables que guardan un selector genérico de campos (se vigila lo que se les pide después: .nth(N), .last()).
    const genericas = new Map();
    lineas.forEach((l, i) => { const m = RE_VARLOC.exec(l); if (m && !SOLO_TEXTAREA.test(m.groups.sel)) genericas.set(m[1], i + 1); });
    lineas.forEach((l, i) => {
      const n = i + 1;
      for (const [v, l0] of genericas) if (new RegExp(String.raw`(?<![\w$.])${v.replace(/\$/g, "\\$")}\.(?:last\(\)|nth\(\s*\d+\s*\))`).test(l))
        falla(G, f, n, `(pruebas firmes) «${v}» (todos los campos de un selector genérico, línea ${l0}) se usa por su posición (.last() / .nth(N)): se rompe en cuanto la pantalla gana o pierde un campo. Buscarlo por etiqueta (getByLabel), por rol con nombre (getByRole) o por texto exacto`);
      if (RE_A1.test(l)) falla(G, f, n, "(pruebas firmes) un campo o botón elegido por su posición desde el final (.nth(total - N)): se rompe en cuanto la pantalla gana o pierde un campo. Buscarlo por etiqueta (getByLabel), por rol con nombre (getByRole) o por texto exacto");
      if (posicionGenerica(l)) falla(G, f, n, "(pruebas firmes) un campo o botón elegido por su posición sobre un selector genérico (locator('input').last() / .nth(N)): se rompe en cuanto la pantalla gana o pierde un campo. Buscarlo por etiqueta (getByLabel), por rol con nombre (getByRole) o por texto exacto");
      if (RE_A3.test(l)) falla(G, f, n, "(pruebas firmes) un campo o botón por rol SIN nombre y con posición (getByRole('textbox').nth(N)): se rompe en cuanto la pantalla gana o pierde un campo. Darle el nombre o la etiqueta");
      if (RE_LIKE.test(l) && RE_JUNTA.test(l) && new RegExp(String.raw`(?:===?)\s*${LIT_COMAS}`).test(l))
        falla(G, f, n, "(pruebas firmes) la lista completa de un like '…%' comparada con un literal exacto: otra función que añada una fila del mismo prefijo la rompe sin fallo de producto. Pedir las claves que se esperan (= any($1::text[])) o comparar solo las que importan");
    });
    for (const [v, l0] of listas) {
      const re = new RegExp(String.raw`(?<![\w$.])${v.replace(/\$/g, "\\$")}\s*===?\s*${LIT_COMAS}`);
      lineas.forEach((l, i) => {
        if (re.test(l)) falla(G, f, i + 1, `(pruebas firmes) «${v}» (la lista completa de un like '…%', línea ${l0}) comparada con un literal exacto: otra función que añada una fila del mismo prefijo la rompe sin fallo de producto. Pedir las claves que se esperan (= any($1::text[])) o comparar solo las que importan`);
      });
    }
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  pruebasFirmes({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (pruebas de punta a punta sin posiciones ni listas completas) — sin fallos`);
}
