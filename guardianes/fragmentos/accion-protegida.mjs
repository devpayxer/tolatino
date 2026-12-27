// 23 dic (ADM-6, revisión en pantalla) · Guardián accionProtegida. El fallo real: guardar sin señal en el Super Admin dejaba la pantalla en blanco («Application error», en inglés)
// y se perdía lo escrito, porque la acción lanzaba dentro de start(async …) y nadie lo atrapaba; y la app no tenía página de error. La clase:
//   (1) toda acción del servidor llamada desde una pantalla pasa por algo que atrapa el fallo: conRed / conRedAdm (lib/con-red.ts), un corredor que las usa, .catch o try.
//       Lo que falta está contado por archivo en accion-protegida.json y SOLO BAJA (ni uno más, y al arreglar uno se baja el número);
//   (2) conRed no lanza por la red ni por el servidor, no traga las redirecciones, y no afirma «no se guardó» cuando no lo sabe;
//   (3) los corredores comunes (panel, hoja de confirmar, colas, soporte…) la usan;  (4) cada parte de la app tiene su página de error y de «no existe».
// Al revés: pruebas/alreves/alrevesAccionProtegida.cjs. En pantalla: pruebas/e2e/accion-sin-senal.cjs.  Lista: node guardianes/fragmentos/accion-protegida.mjs --lista [archivo]
import { createRequire } from "node:module";
import { existsSync as hay, readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
const G = "accionProtegida", W = "apps/web/", LISTA = "guardianes/fragmentos/accion-protegida.json";
export const NOMBRE = G;
// Las llamadas que protegen lo que reciben, y las propiedades cuya función solo se llama desde un corredor protegido (3).
const SEGURAS = new Set(["conRed", "conRedAdm"]), DE_CORREDOR = /^(c|x|ctx|o)\.(run|guardaHorario)$/, PROPIEDADES = new Set(["hacer", "apply"]);
// Piezas compartidas que reciben la función de la pantalla y atrapan su fallo (se comprueba en (3)): nombre → [archivo, cómo la llama].
const PIEZAS = { noEntregaBloques: ["panel/NoEntrega.tsx", "c.run(() => o.accion("], renovBanco: ["panel/Patrocinio.tsx", "c.run(noRenovar"], abrirReporte: ["(app)/comunidad/Reportar.tsx", "await r.enviar(m, nota).catch("], comprobar: ["_dir/LugarCarro.tsx", "void z.comprobar("] };

function analizar(archivos, leer) {
  const ts = createRequire(new URL("../../apps/web/package.json", import.meta.url))("typescript"), K = ts.SyntaxKind;
  const web = archivos.filter((f) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(f)), todos = new Set(web), memo = new Map();
  const es = (f, d) => new RegExp(`^(?:\\s|/\\*[\\s\\S]*?\\*/|//[^\\n]*\\n)*["']use ${d}["']`).test(leer(f));
  const servidor = (f) => { if (!memo.has(f)) memo.set(f, es(f, "server")); return memo.get(f); };
  const destino = (de, s) => { const b = s.startsWith("@/") ? W + s.slice(2) : s.startsWith(".") ? posix.join(posix.dirname(de), s) : null; return b && [".ts", ".tsx", "/index.ts", "/index.tsx"].map((x) => b + x).find((x) => todos.has(x)); };
  const malas = [];
  for (const f of web) {
    if (servidor(f) || !/from "[^"]*"/.test(leer(f)) || !es(f, "client")) continue;
    const sf = ts.createSourceFile(f, leer(f), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), acciones = new Set();
    for (const s of sf.statements) if (ts.isImportDeclaration(s) && !s.importClause?.isTypeOnly && s.importClause?.namedBindings?.elements) {
      const d = destino(f, s.moduleSpecifier.text); if (d && servidor(d)) for (const e of s.importClause.namedBindings.elements) if (!e.isTypeOnly) acciones.add(e.name.text);
    }
    if (!acciones.size) continue;
    const usos = new Map(), v = (n) => { if (ts.isIdentifier(n)) { const l = usos.get(n.text); if (l) l.push(n); else usos.set(n.text, [n]); } ts.forEachChild(n, v); }; v(sf);
    const esUso = (n) => { const p = n.parent; return !(ts.isImportSpecifier(p) || (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isVariableDeclaration(p) && p.name === n)
      || ts.isParameter(p) || ts.isTypeQueryNode(p) || ts.isBindingElement(p) || (ts.isShorthandPropertyAssignment(p) && !PROPIEDADES.has(n.text)) || (ts.isJsxAttribute(p) && p.name === n) || (ts.isPropertySignature(p) && p.name === n) || (ts.isFunctionDeclaration(p) && p.name === n)); };
    const dentro = (n, a) => { for (let x = n; x; x = x.parent) if (x === a) return true; return false; };
    // ¿El corredor local `nombre` protege la función que recibe? (llama a su primer parámetro por algo que atrapa)
    const corre = (nombre, vistos) => (usos.get(nombre) ?? []).some((n) => {
      const d = n.parent; let fn = ts.isVariableDeclaration(d) && d.name === n ? d.initializer : ts.isFunctionDeclaration(d) && d.name === n ? d : null;
      if (fn && ts.isCallExpression(fn)) fn = fn.arguments[0]; // useCallback(…)
      if (!fn?.parameters?.length) return false;
      const ps = fn.parameters.map((p) => p.name).filter((p) => ts.isIdentifier(p) && /Promise|ReturnType/.test(p.parent.type?.getText() ?? "Promise")).filter((p) => (usos.get(p.text) ?? []).some((u) => u !== p && dentro(u, fn.body) && ts.isCallExpression(u.parent)));
      return ps.length > 0 && ps.every((p) => usos.get(p.text).filter((u) => u !== p && dentro(u, fn.body) && ts.isCallExpression(u.parent)).every((u) => ok(u, vistos)));
    });
    // ¿El fallo de lo que sale de `n` lo atrapa alguien?
    const ok = (n, vistos = new Set()) => {
      if (vistos.has(n)) return true; vistos.add(n);
      let x = n, esperado = false;
      while ((ts.isConditionalExpression(n.parent) && n.parent.condition !== n) || ts.isParenthesizedExpression(n.parent)) x = n = n.parent; // (a ? una : otra)(…)
      if (ts.isCallExpression(n.parent) && n.parent.expression === n) x = n.parent;
      else if (ts.isCallExpression(n.parent) && SEGURAS.has(n.parent.expression.getText())) return true; // conRed(accion)
      else if (ts.isPropertyAssignment(n.parent) && PROPIEDADES.has(n.parent.name.getText())) return true; // hacer: accion
      else if (ts.isCallExpression(n.parent) && (DE_CORREDOR.test(n.parent.expression.getText()) || (ts.isIdentifier(n.parent.expression) && corre(n.parent.expression.text, vistos)))) return true; // run(accion)
      else if (ts.isShorthandPropertyAssignment(n.parent) && PROPIEDADES.has(n.text)) return true; // { apply }
      else return false; // se pasa entera (useActionState, una prop): nadie la envuelve
      for (let p = x.parent; p; x = p, p = p.parent) {
        if (ts.isAwaitExpression(p)) { esperado = true; continue; }
        if (ts.isVoidExpression(p) && !esperado) return true; // «void accion()»: al aire a propósito, no toca la pantalla
        if (ts.isPropertyAccessExpression(p) && p.expression === x && ts.isCallExpression(p.parent)) { const m = p.name.text; if (m === "catch" || (m === "then" && p.parent.arguments.length > 1)) return true; continue; }
        if (ts.isTryStatement(p) && x === p.tryBlock && p.catchClause && esperado) return true;
        if (ts.isArrowFunction(p) || ts.isFunctionExpression(p) || ts.isFunctionDeclaration(p)) {
          let q = p.parent; while (q && (ts.isParenthesizedExpression(q) || ts.isConditionalExpression(q) || ts.isAsExpression(q))) q = q.parent;
          let nom = ts.isFunctionDeclaration(p) ? p.name?.text : null;
          if (q && ts.isCallExpression(q)) {
            const c = q.expression.getText();
            if (SEGURAS.has(c) || DE_CORREDOR.test(c) || Object.hasOwn(PIEZAS, c)) return true;
            if (ts.isPropertyAccessExpression(q.expression) && q.expression.name.text === "then") { if (q.arguments.length > 1) return true; x = q; p = q; esperado = false; if (ts.isPropertyAccessExpression(q.parent) && q.parent.name.text === "catch") return true; continue; }
            if (c === "useCallback" && ts.isVariableDeclaration(q.parent)) nom = q.parent.name.getText();
            else return ts.isIdentifier(q.expression) && corre(c, vistos);
          }
          if (q && ts.isPropertyAssignment(q)) { const k = q.name.getText(), d = q.parent.parent; return PROPIEDADES.has(k) || k === "comprobar" || (ts.isCallExpression(d) && Object.hasOwn(PIEZAS, d.expression.getText())); }
          if (q && ts.isVariableDeclaration(q) && ts.isIdentifier(q.name)) nom = q.name.text;
          if (!nom) return false;
          const us = (usos.get(nom) ?? []).filter(esUso);
          return us.length > 0 && us.every((u) => ok(u, vistos));
        }
      }
      return false;
    };
    for (const a of acciones) for (const n of (usos.get(a) ?? []).filter(esUso)) if (!ok(n)) malas.push({ f, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, a });
  }
  return malas;
}

export function accionProtegida({ existsSync, readFileSync: lee, falla, sinComent, archivos }) {
  const leer = (f) => lee(f, "utf8"), u = (t) => t.replace(/\s+/g, " "), LL = `${W}lib/con-red.ts`;
  if (!existsSync(LL) || !existsSync(LISTA)) return falla(G, LL, 0, "falta lib/con-red.ts o la lista de lo que falta");
  const lista = JSON.parse(leer(LISTA)), por = {};
  for (const m of analizar(archivos, leer)) (por[m.f] ??= []).push(m);
  for (const f of new Set([...Object.keys(lista), ...Object.keys(por)])) {
    const n = por[f]?.length ?? 0, t = lista[f] ?? 0;
    if (n > t) falla(G, f, por[f][0].linea, `${n} acciones sin protección (tope ${t}): llámalas con conRed o conRedAdm (lib/con-red.ts). Son: ${por[f].slice(0, 8).map((m) => `${m.a}:${m.linea}`).join(", ")}`);
    if (n < t) falla(G, LISTA, 0, `${f} ya va por ${n}: baja su número (era ${t})`);
  }
  // (2)
  const l = u(sinComent(LL)), i = l.indexOf("export async function conRed<"), b = l.slice(i, l.indexOf("export async function conRedAdm<"));
  if (i < 0 || !/if \(sinRed\(\)\) return fallo\(SIN_CONEXION\); let t.*try \{.*await Promise\.race\(\[f\(\), /.test(b)) falla(G, LL, 0, "conRed: sin red no se manda nada, y con red se espera con un tope");
  if (!/\} catch \(e\) \{ unstable_rethrow\(e\);/.test(b) || /catch \(e\) \{.*\bthrow\b/.test(b)) falla(G, LL, 0, "conRed: las redirecciones siguen su camino y ningún otro fallo se lanza");
  if ((b.match(/SIN_CONEXION/g) ?? []).length !== 1 || !/o\.repetible \? REPETIBLE : A_MEDIAS/.test(b)) falla(G, LL, 0, "conRed: «no se guardó nada» solo cuando no se mandó; si se cortó a medias, se dice que no se sabe");
  // (3)
  const COLAS = `${W}app/admin/Colas.tsx`, PANEL = `${W}app/panel/Panel.tsx`, t = (f) => (existsSync(f) ? u(sinComent(f)) : "");
  if (!/await conRedAdm\(\(\) => c\.hacer\(/.test(t(COLAS))) falla(G, COLAS, 0, "la hoja de confirmar (ConfirmarMotivo) llama con conRedAdm");
  if (!/const run = \(f: \(\) => Promise<ResAdm>.*?await conRedAdm\(f, /.test(t(COLAS))) falla(G, COLAS, 0, "run de Colas llama con conRedAdm");
  if (!/const r = await conRed\(f\);/.test(t(PANEL))) falla(G, PANEL, 0, "run del panel llama con conRed");
  // CIT-3 · Guardar un horario va por guardaHorario, que llama a lo que recibe dentro del run del panel.
  if (!/useCallback<AlGuardar>\(\(f, ok, after\) => run\(async \(\) => \(await f\(\)\) as Res, /.test(t(`${W}app/panel/Cierre.tsx`)) || !/guardaHorario = useGuardaHorario\(run, setUi\)/.test(t(PANEL))) falla(G, `${W}app/panel/Cierre.tsx`, 0, "guardaHorario llama a la acción dentro del run del panel");
  for (const f of archivos.filter((x) => /^apps\/web\/app\/.*\.tsx$/.test(x) && existsSync(x))) for (const m of t(f).matchAll(/(.{0,60})\b\w+\.(hacer|apply)\(/g)) if (!/(conRedAdm\(\(\) => |run\(\(\) => |run\(async \(\) => |\bguardaHorario\((?:async )?\(\) => )$/.test(m[1])) falla(G, f, 0, `.${m[2]}( fuera de un corredor que atrapa el fallo`);
  // Un formulario con useActionState recibe la acción entera (a veces como prop): también se envuelve.
  for (const f of archivos.filter((x) => /^apps\/web\/app\/.*\.tsx$/.test(x) && existsSync(x))) for (const m of t(f).matchAll(/useActionState\((.{0,90})/g)) if (!/^\(.*?\) => conRed(Adm)?\(/.test(m[1])) falla(G, f, 0, "useActionState sin conRed: el formulario tumba la pantalla si la acción falla");
  for (const [k, [f, q]] of Object.entries(PIEZAS)) if (!t(`${W}app/${f}`).includes(q)) falla(G, `${W}app/${f}`, 0, `${k} ya no atrapa el fallo de la función que recibe`);
  // (4)
  for (const [f, q] of [["error", "Caida"], ["global-error", "Caida"], ["(app)/error", "Caida"], ["panel/error", "Caida"], ["admin/error", "Caida"], ["repartidor/error", "Caida"], ["(puerta)/error", "Caida"], ["not-found", "NoExiste"], ["(app)/not-found", "NoExiste"], ["(app)/n/[id]/not-found", "NoExiste"]]) {
    const r = `${W}app/${f}.tsx`; if (!t(r).includes(`<${q} `)) falla(G, r, 0, `falta la página de ${q === "Caida" ? "error" : "«no existe»"} de esa parte de la app`);
  }
}

if (process.argv[1]?.endsWith("accion-protegida.mjs")) {
  const fs = []; const w = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) w(`${d}/${e.name}`); else fs.push(`${d}/${e.name}`); }; w("apps/web/app"); w("apps/web/lib");
  const m = analizar(fs, (f) => (hay(f) ? readFileSync(f, "utf8") : "")), q = process.argv[process.argv.indexOf("--lista") + 1], por = {};
  for (const x of m) por[x.f] = (por[x.f] ?? 0) + 1;
  if (process.argv.includes("--json")) console.log(JSON.stringify(Object.fromEntries(Object.entries(por).sort()), null, 1));
  else { for (const x of m) if (!q || x.f.includes(q)) console.log(`${x.f}:${x.linea} ${x.a}`); console.log(m.length, "sin protección en", Object.keys(por).length, "archivos"); }
}
