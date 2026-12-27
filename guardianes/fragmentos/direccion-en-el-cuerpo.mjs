// 23 dic · Seguridad · S-75 · Guardián direccionEnElCuerpo (datos personales): lo que se pregunta a /api/direcciones va en el cuerpo de un POST.
//   (1) la ruta: POST con su tope de siempre («dir», 120 por persona o conexión, antes de leer nada), el cuerpo con tope y revisado; el GET no lee nada;
//   (2) la pantalla pregunta solo por POST, a la dirección sin nada detrás;
//   (3) en apps/ y packages/, «/api/direcciones» solo aparece tal cual y como fetch por POST: nada detrás, ni con una variable;
//   (4) la clase: ningún archivo de la app arma una dirección de /api con ubicación, dirección, teléfono o correo, y ninguna ruta de /api los lee de ahí.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesDireccionCuerpo.cjs. Prueba: pruebas/e2e/dir-en-el-cuerpo.cjs.
import { createRequire } from "node:module";
const G = "direccionEnElCuerpo";
export const NOMBRE = G;
const DATO = "lat|lng|lon|long|latitude|longitude|latitud|longitud|coords?|punto|centro|inversa|calle|street|address|direccion|zip|tel|telefono|phone|correo|email";

export function direccionEnElCuerpo({ readFileSync, existsSync, archivos, falla, sinComent }) {
  const R = "apps/web/app/api/direcciones/route.ts", C = "apps/web/app/_dir/DireccionCampo.tsx";
  for (const f of [R, C]) if (!existsSync(f)) return falla(G, f, 0, "falta");
  // (1) La ruta.
  const r = sinComent(R).replace(/\s+/g, " "), post = r.slice(r.indexOf("export async function POST(")), tope = post.indexOf('dentroDelTope("dir", quien, 120)'), lee = post.indexOf("await leerTexto(req, MAX)");
  if (!/export async function POST\(req: NextRequest\)/.test(r) || !/const MAX = 1024;/.test(r) || lee < 0 || !/if \(t === null\) return mal\(413\);/.test(post)) falla(G, R, 0, "la pregunta llega por POST, en un cuerpo de hasta 1 KB (leerTexto; si pasa, 413)");
  if (tope < 0 || tope > lee || !/const quien = u\?\.id \?\? \(await ipCliente\(\)\) \?\? "sin-ip";/.test(post)) falla(G, R, 0, "el tope «dir» (120 por minuto, por persona o conexión) va antes de leer el cuerpo");
  if (!/typeof lat === "number" && typeof lng === "number" && Number\.isFinite\(lat\) && Number\.isFinite\(lng\) && Math\.abs\(lat\) <= 90 && Math\.abs\(lng\) <= 180/.test(r) || !/if \(typeof b\.q !== "string"\) return mal\(400\);/.test(post) || !/if \(!p\) return mal\(400\);/.test(post)) falla(G, R, 0, "el cuerpo se revisa: el texto es texto y el punto, dos números dentro del mapa");
  if (/searchParams|nextUrl|req\.url/.test(r)) falla(G, R, 0, "la ruta no lee nada de la dirección");
  if (/export (?:async )?function GET\((?!\))/.test(r) || /export const GET\b/.test(r)) falla(G, R, 0, "el GET contesta sin sugerencias y no recibe la petición (sin parámetros)");
  // (2) La pantalla.
  const c = sinComent(C), llama = c.match(/["'`]\/api\/direcciones[^,]*/g) ?? [];
  if (!llama.length || llama.some((x) => x.trim() !== '"/api/direcciones"') || (c.match(/\bfetch\(/g) ?? []).length !== (c.match(/\bfetch\("\/api\/direcciones", \{ method: "POST"/g) ?? []).length) falla(G, C, 0, "la pantalla pregunta por POST a «/api/direcciones», sin nada detrás");
  // (3) y (4), en todos los archivos.
  const ts = createRequire(import.meta.url)("typescript"), RUTA = new RegExp(`/api/[^\\s]*\\?(?:.*&)?(?:${DATO})=`, "is"), NOM = new RegExp(`^(?:${DATO})$`, "i"), DIR = /(?:^|[^\w-])api\/direcciones(?![\w-])/;
  // Con la base en una variable o en trozos («${B}/direcciones?…», "/api/" + "direcciones?…"); la pantalla /cuenta/direcciones no es esa ruta.
  const TROZO = /(?<!cuenta\/)(?<![\p{L}\s¿-])direcciones\?(?:\w|\$\{)|^["'`]?(?:[^\s]*(?<!cuenta)\/)?direcciones\?["'`]?$/u;
  const M3 = "«/api/direcciones» se pide solo con fetch(\"/api/direcciones\", { method: \"POST\", … }): lo que se pregunta va en el cuerpo, nunca detrás de la dirección";
  for (const f of archivos.filter((x) => /^(?:apps|packages)\/.*\.(?:html?|cjs|mts|cts|json|swift|java|kt|xml)$/.test(x) && !/node_modules/.test(x) && existsSync(x))) if (/\bapi\/direcciones\?/.test(readFileSync(f, "utf8"))) falla(G, f, 0, M3);
  let vistos = 0;
  for (const f of archivos.filter((x) => /^(?:apps|packages)\/.*\.(?:tsx?|jsx?|mjs)$/.test(x) && !/node_modules|\.d\.ts$/.test(x) && existsSync(x))) {
    const t = readFileSync(f, "utf8"), api = /^apps\/web\/app\/.*\/route\.ts$/.test(f);
    if (!/\/api\/|searchParams|URLSearchParams|direcciones\?|api\/direcciones/.test(t)) continue;
    vistos++;
    const sf = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const di = (n, m) => falla(G, f, sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, m), M = "ubicación, dirección, teléfono o correo en la dirección de una petición: van en el cuerpo de un POST";
    // Las variables que son una búsqueda (new URLSearchParams…, algo.searchParams): sus .set/.append/.get cuentan.
    const deBusqueda = (e) => { const x = e.getText(sf); return /(?:^|\.)searchParams$/.test(x) || /^new URLSearchParams\(/.test(x) || busq.has(x); }, busq = new Set();
    for (const m of t.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*(?:new URLSearchParams\(|[^;,\n]*\.searchParams\b(?!\s*\.))/g)) busq.add(m[1]);
    const porPost = (n) => { const p = n.parent, o = ts.isCallExpression(p) && p.expression.getText(sf) === "fetch" && p.arguments[0] === n ? p.arguments[1] : null; return !!o && ts.isObjectLiteralExpression(o) && o.properties.some((x) => ts.isPropertyAssignment(x) && x.name.getText(sf) === "method" && ts.isStringLiteralLike(x.initializer) && x.initializer.text === "POST"); };
    const anda = (n) => {
      if (ts.isTemplateExpression(n) ? DIR.test(n.getText(sf)) || TROZO.test(n.getText(sf)) : ts.isStringLiteralLike(n) && (TROZO.test(n.text) || DIR.test(n.text)) && !(n.text === "/api/direcciones" && porPost(n))) di(n, M3);
      if ((ts.isTemplateExpression(n) || ts.isStringLiteralLike(n)) && RUTA.test(n.getText(sf))) di(n, M);
      if (ts.isNewExpression(n) && n.expression.getText(sf) === "URLSearchParams" && n.arguments?.[0] && ts.isObjectLiteralExpression(n.arguments[0]) && n.arguments[0].properties.some((p) => p.name && NOM.test(p.name.getText(sf).replace(/["']/g, "")))) di(n, M);
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) && NOM.test(n.arguments[0].text) && deBusqueda(n.expression.expression)) {
        if (/^(?:set|append)$/.test(n.expression.name.text)) di(n, M);
        else if (api && /^(?:get|getAll|has)$/.test(n.expression.name.text)) di(n, "una ruta de la API lee ubicación, dirección, teléfono o correo de su dirección: se leen del cuerpo");
      }
      ts.forEachChild(n, anda);
    };
    anda(sf);
  }
  if (vistos < 60) falla(G, C, 0, `solo ${vistos} archivos con direcciones de la API: el guardián no los está viendo`);
}
