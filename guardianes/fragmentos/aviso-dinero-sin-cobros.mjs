// 25 dic (Seguridad · S-149) · Guardián avisoDineroSinCobros (permisos: CE, nace con su «al revés»). Todo aviso del negocio que se reparte al equipo y habla de dinero lleva dos versiones. Afirma:
//   (1) avisarNegocio solo acepta las variables de dinero con su `sin` (VarsNegocio, lib/aviso-dinero.ts) y manda `sin` a quien no lleva Cobros, con la red debajo;
//   (2) quien arma las variables por el camino las pasa con ese mismo tipo: un Record suelto las dejaría pasar sin mirar;
//   (3) un monto escrito en cualquier variable de un aviso del negocio va dentro de soloCobros(), de paraTodos() o con su `sin`; solo {total} es de todos;
//   (4) `sin` no trae montos, salvo lo que se cobra en el local; y paraTodos() es solo para los avisos de la lista;
//   (5) el aviso de un encargo que no quedó en pie no lleva escrito por qué falló el pago (la última migración que toca cada plantilla).
//   (6) los avisos que cuentan cómo va el cobro tienen su plantilla para quien no lleva Cobros (DE_EQUIPO y la migración que la escribe), con lo mismo que dice el panel, o no le llegan.
// Al revés: pruebas/alreves/alrevesAvisoDineroSinCobros.cjs. De punta a punta: pruebas/e2e/aviso-dinero-sin-cobros.cjs.
import ts from "typescript";
export const NOMBRE = "avisoDineroSinCobros";
const G = NOMBRE, L = "apps/web/lib/", D = L + "aviso-dinero.ts", A = L + "avisos.ts", MIG = "packages/db/migrations/";
const LLAVES = ["dinero", "monto", "dep", "mat", "tarjeta", "precio", "dice"];
const PARA_TODOS = new Set(["biz_cita_cliente_si", "biz_est_callo"]); // lo que se cobra en el local y lo que pasa si nadie contesta
const EQUIPO = { biz_mesa_gar_disputa: 1, biz_mesa_gar_cobrada: 0, biz_mesa_gar_nopaso: 0, biz_hold_fallo: 1, biz_hold_fallo_suelta: 1, biz_cita_dep_no: 1, biz_sal_dep_no: 1, biz_env_nadie_retenido: 2, biz_env_nadie_vuelta_retenido: 2, biz_merc_abierto: 2, biz_merc_mas_venc: 2 }; // 0: no le llega; 1: lo mismo que el panel; 2: solo qué hacer con el envío o el pedido
const COMO_VA = /banco|\bbank|reten|\bholds?\b|disput|de acuerdo|disagree|rechaz|declin|tarjeta|\bcard|dep[oó]sit|no se pudo|could not be|\$|\{(monto|dep|mat|tarjeta|precio)\}/i;
const DEL_NEGOCIO = /^(biz_|evp_biz|evt_pago|pro_)/, MONTO = /\b(money|usd|usdI|usdN|usdE|usdTxt|dinero|dineroAlNegocio|dineroNegocio|dineroAlCancelar\w*|soltadaO|colaAviso)\(|\$\$\{/, EN_EL_LOCAL = /queda: 0 }|se arregla en el local|settle it in person|En persona te paga/, SUELTO = /\bnegocio: (?:\(\w+: string, tpl: string, \w+\??: |string; vars: )Record</;
export function avisoDineroSinCobros({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [D, A]) if (!existsSync(f)) return falla(G, f, 0, "no existe");
  const u = (t) => t.replace(/\s+/g, " "), d = u(sinComent(D)), a = u(sinComent(A));
  // (1)
  for (const k of LLAVES) if (!new RegExp(`LLAVES_DINERO = \\[[^\\]]*"${k}"[^\\]]*\\] as const`).test(d)) falla(G, D, 0, `las variables de dinero son las de siempre: falta «${k}»`);
  if (!d.includes('export type DineroEquipo = Bi & { sin: Bi };') || !d.includes('export type VarsNegocio = Record<string, Valor> & { [K in (typeof LLAVES_DINERO)[number]]?: "" | DineroEquipo };')) falla(G, D, 0, "una variable de dinero sin su `sin` no compila");
  if (!d.includes('RED = new Set<string>(LLAVES_DINERO);') || !d.includes("if (!(RED.has(k) || (k === \"que\" && \"articulo\" in v)) || typeof x === \"number\" || (typeof x === \"object\" && x.sin)) return [k, x]; const corta = (t: string) => t.replace(MONTO, \"\");")) falla(G, D, 0, "la red recorta el monto de lo que llegue sin `sin`");
  if (!/export async function avisarNegocio\(negocio: string, tpl: string, v: VarsNegocio, /.test(a) || !a.includes('Object.entries(sinMontos(v)).map(([k, x]) => [k, typeof x === "object" && x.sin ? x.sin : x])')) falla(G, A, 0, "avisarNegocio pide VarsNegocio y manda `sin` a quien no lleva Cobros");
  for (const f of ["patrocinio.ts", "patrocinio-evento.ts"]) if (!u(sinComent(L + f)).includes("tpl, { ...todo, monto: soloCobros(todo.monto), tarjeta: soloCobros(todo.tarjeta) }, { href });")) falla(G, L + f, 0, "los avisos de un patrocinio llevan su `sin`");
  if (!u(sinComent(L + "inscripciones.ts")).includes("const conSin = (x: Bi, sin: Bi): Bi & { sin: Bi } => ({ es: x.es, en: x.en, sin });")) falla(G, L + "inscripciones.ts", 0, "conSin pone lo que lee quien no lleva Cobros");
  // (2), (3) y (4)
  for (const f of archivos) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) || !existsSync(f)) continue;
    const t = readFileSync(f, "utf8");
    if (!/avisarNegocio|["`](biz_|evp_biz|evt_pago|pro_)/.test(t)) continue;
    if (SUELTO.test(t)) falla(G, f, t.slice(0, t.search(SUELTO)).split("\n").length, "el camino por el que otro archivo manda un aviso al negocio lleva el tipo VarsNegocio");
    const s = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS), linea = (n) => s.getLineAndCharacterOfPosition(n.getStart(s)).line + 1;
    const nombre = (e) => (ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : "");
    const tplDe = (n) => { let r = null; const v = (x) => { if (r === null && ts.isStringLiteralLike(x) && DEL_NEGOCIO.test(x.text)) r = x.text; ts.forEachChild(x, v); }; v(n); return r; };
    const revisa = (o, tpl) => { for (const p of o.properties) {
      if (!ts.isPropertyAssignment(p)) continue;
      const k = p.name.getText(s), x = p.initializer, txt = x.getText(s);
      if (k === "total" || !MONTO.test(txt)) continue;
      const f1 = ts.isCallExpression(x) ? nombre(x.expression) : "";
      if (f1 === "soloCobros" || f1 === "paraTodos" || f1 === "conSin") continue;
      let falta = false; // cada frase { es, en } con un monto tiene su sin al lado
      const v = (y) => { if (ts.isObjectLiteralExpression(y) && y.properties.some((z) => z.name?.getText(s) === "es")) { if (MONTO.test(y.getText(s)) && !y.properties.some((z) => z.name?.getText(s) === "sin")) falta = true; return; } if (ts.isCallExpression(y) && nombre(y.expression) === "conSin") return; if (ts.isCallExpression(y) && MONTO.test(y.expression.getText(s) + "(")) falta = true; ts.forEachChild(y, v); };
      v(x);
      if (falta) falla(G, f, linea(p), `{${k}} de «${tpl}» lleva un monto y le falta lo que lee quien no lleva Cobros (soloCobros o \`sin\`)`);
    } };
    const ve = (n) => {
      if (ts.isCallExpression(n)) {
        const q = nombre(n.expression);
        if (q === "avisarNegocio" && n.arguments[2]) {
          const v = n.arguments[2], ids = ts.isIdentifier(v) ? [v.text] : ts.isObjectLiteralExpression(v) ? v.properties.filter((p) => ts.isSpreadAssignment(p) && ts.isIdentifier(p.expression)).map((p) => p.expression.text) : [];
          for (const id of ids) for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) { const z = p.parameters.find((y) => y.name.getText(s) === id); if (z) { if (!/VarsNegocio/.test(z.type?.getText(s) ?? "")) falla(G, f, linea(z), `las variables que «${id}» le pasa a avisarNegocio van con el tipo VarsNegocio`); break; } }
        }
        const i = n.arguments.findIndex((x) => !ts.isObjectLiteralExpression(x) && tplDe(x)), o = i < 0 ? null : n.arguments[i + 1];
        // A.avisar(persona, …) va a una sola persona, la dueña de ese dinero; avisoNeg y avisoEvt (patrocinios, solo para la dueña) ponen el `sin` ellas mismas.
        if (o && ts.isObjectLiteralExpression(o) && !(q === "avisar" && ts.isPropertyAccessExpression(n.expression)) && !(q === "avisoNeg" || q === "avisoEvt")) revisa(o, tplDe(n.arguments[i]));
        if ((q === "soloCobros" || q === "conSin") && n.arguments[1] && MONTO.test(n.arguments[1].getText(s)) && !EN_EL_LOCAL.test(n.arguments[1].getText(s))) falla(G, f, linea(n), "lo que lee quien no lleva Cobros no trae montos, salvo lo que se cobra en el local");
        if (q === "paraTodos") { let p = n.parent, bien = false; for (; p && !bien; p = p.parent) if (ts.isCallExpression(p)) { const c = p.arguments.map(tplDe).find(Boolean); if (c) { bien = PARA_TODOS.has(c); break; } } if (!bien && f !== D) falla(G, f, linea(n), "paraTodos() es solo para lo que se cobra en el local (la lista de este guardián)"); }
      }
      if (ts.isObjectLiteralExpression(n)) { // { tpl: "biz_…", v: { … } } (cobro-fuera, repartidor-pase)
        const de = (k) => n.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(s) === k)?.initializer, tp = de("tpl"), v = de("v") ?? de("vars"), c = tp && tplDe(tp);
        if (c && v && ts.isObjectLiteralExpression(v) && !/^biz_pat(evt|rocinio)_/.test(c)) revisa(v, c); // los de patrocinio salen por avisoNeg y avisoEvt
      }
      if (ts.isPropertyAssignment(n) && n.name.getText(s) === "sin" && ts.isObjectLiteralExpression(n.initializer) && MONTO.test(n.initializer.getText(s)) && !EN_EL_LOCAL.test(n.initializer.getText(s))) falla(G, f, linea(n), "lo que lee quien no lleva Cobros no trae montos, salvo lo que se cobra en el local");
      ts.forEachChild(n, ve);
    };
    ve(s);
  }
  // (5)
  const migs = archivos.filter((f) => f.startsWith(MIG) && f.endsWith(".sql") && existsSync(f)).sort();
  for (const k of ["biz_enc_tarjeta", "biz_may_tarjeta"]) {
    let f = "", b = "";
    for (const m of migs) { const t = readFileSync(m, "utf8").replace(/^--[^\n]*$/gm, ""); if (!t.includes(`'${k}'`)) continue;
      const n = new RegExp(`body = '(\\{[^']*\\})'\\s*where key = '${k}'`).exec(t)?.[1] ?? new RegExp(`\\('${k}', 'biz'[^\\n]*\\n?\\s*'(\\{"es":[^']*\\})'`).exec(t)?.[1]; if (n) { f = m; b = n; } }
    if (!b || /tarjeta|\bcard\b|\$|\{(?!num\}|dia\}|")/.test(b)) falla(G, f || MIG, 0, `la plantilla ${k} dice lo mismo a todo el equipo, sin la tarjeta ni variables nuevas`);
  }
  // (6)
  const mapa = /export const DE_EQUIPO: Record<string, string \| null> = \{([^}]*)\}/.exec(d)?.[1] ?? "";
  for (const [k, le] of Object.entries(EQUIPO)) if (!new RegExp(`\\b${k}: ${le ? `"${k}_eq"` : "null"},`).test(mapa)) falla(G, D, 0, `DE_EQUIPO dice qué lee de ${k} quien no lleva Cobros`);
  if (!a.includes("const suya = tpl in DE_EQUIPO ? DE_EQUIPO[tpl] ?? \"\" : tpl;") || !a.includes("const laDe = (u: string, cobros: boolean) => (cobros || u === tambien ? tpl : suya);") || !a.includes("if (laDe(u.id, u.cobros) && (await avisar(u.id, laDe(u.id, u.cobros), ")) falla(G, A, 0, "avisarNegocio manda la plantilla del equipo a quien no lleva Cobros");
  for (const k of mapa.match(/"biz_\w+"/g) ?? []) {
    const c = k.slice(1, -1); let f = "", b = ""; // todo lo que la migración más nueva escribe en ella (título y texto)
    for (const m of migs) { const L1 = readFileSync(m, "utf8").replace(/^--[^\n]*$/gm, "").split("\n").filter((x) => x.includes(`'${c}'`)).join(" "); const n = L1.match(/'\{"es":[^']*\}'/g); if (n) { f = m; b = n.join(" "); } }
    if (!b || COMO_VA.test(b)) falla(G, f || MIG, 0, `la plantilla ${c} no cuenta cómo va el cobro`);
    else if (EQUIPO[c.replace(/_eq$/, "")] !== 2 && (!/el pago no está confirmado\. Avísale a quien lleva los cobros\./.test(b) || !/the payment is not confirmed\. Tell whoever handles payments\./.test(b))) falla(G, f || MIG, 0, `la plantilla ${c} dice lo mismo que el panel: el pago no está confirmado y a quién avisarle, en los dos idiomas`);
  }
}
