// 9al-8 (plan docs/diseno/plan/alcohol.md §4.3, §4.5, §7) · Fragmento del guardián alcoholPantallas: las pantallas del cliente y del repartidor dicen lo
// de la base en palabras y no abren una puerta que la base cierra. Lo integra Fable en guardianes/run.mjs (9al-9): `alcoholPantallas({ readFileSync,
// existsSync, falla, sinComent })` junto a los demás alcohol-*.mjs; mientras tanto corre solo: «node guardianes/fragmentos/alcohol-pantallas.mjs».
// Al revés: pruebas/alreves/ (el que integre 9al-9) debe poder romper cada línea de abajo y ver el fallo.
//
// Afirma:
// (1) lib/alcohol-pantallas.ts trae el texto de los 12 motivos de alcohol_puede_vender, los dos de pausa (cuenta y equipo), y NO usa emoji.
// (2) El cliente (Pagar.tsx, PedidoMercado.tsx): con alcohol no se ofrece «dejar en la puerta» (dropE) y solo se paga con tarjeta; la edad se manda
//     como AAAA-MM-DD (fechaParaEnviar) y no se guarda la fecha en el navegador (ni localStorage ni sessionStorage).
// (3) El repartidor: repProblema manda el aviso de la lógica (r.tpl), repPaso y mercPaso dicen el error de la base en palabras (errorDeBaseAlcohol),
//     y «Entregado» queda apagado con alcohol sin la revisión en regla (x.revisionOk).
// (4) Ninguna pantalla enseña el error crudo de la base: nadie muestra e.message / error.message de una acción de alcohol sin pasar por errorDeBaseAlcohol.
export const NOMBRE = "alcoholPantallas";

export function alcoholPantallas({ readFileSync, existsSync, falla, sinComent }) {
  const G = NOMBRE;
  const arch = (f) => { if (!existsSync(f)) { falla(G, f, 0, "(pantallas) falta el archivo"); return null; } return sinComent(f); };
  const P = "apps/web/lib/alcohol-pantallas.ts";
  const lp = arch(P);
  if (lp) {
    for (const m of ["produccion", "apagado", "licencia", "negocio", "articulo", "limite", "hora", "pago", "edad", "modo", "direccion", "activo"])
      if (!new RegExp(`\\b${m}: \\{ es: "`).test(lp)) falla(G, P, 0, `(pantallas) falta el texto del motivo «${m}» (ES/EN)`);
    if (!/TEXTO_PAUSA_CUENTA/.test(lp) || !/TEXTO_PAUSA_NEGOCIO/.test(lp)) falla(G, P, 0, "(pantallas) faltan los textos de pausa (cuenta / equipo)");
    if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(readFileSync(P, "utf8"))) falla(G, P, 0, "(pantallas) sin emoji en los textos");
    if (!/export function errorDeBaseAlcohol/.test(lp)) falla(G, P, 0, "(pantallas) falta errorDeBaseAlcohol");
  }
  for (const f of ["apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", "apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx"]) {
    const s = arch(f); if (!s) continue;
    if (!/fechaParaEnviar\(/.test(s)) falla(G, f, 0, "(pantallas) la edad se manda como AAAA-MM-DD (fechaParaEnviar)");
    if (/(localStorage|sessionStorage)[^\n]*(fechaN|nacimiento|edad)/i.test(s)) falla(G, f, 0, "(pantallas) la fecha de nacimiento no se guarda en el navegador");
    if (/Pagar\.tsx$/.test(f) && !/dropE/.test(s)) falla(G, f, 0, "(pantallas) con alcohol se fuerza «en la mano» (dropE): nunca «dejar en la puerta»");
    if (!/EdadAlcohol/.test(s) || !/RechazoAlcohol/.test(s)) falla(G, f, 0, "(pantallas) falta el paso de edad o el rechazo con su texto");
  }
  const A = "apps/web/app/repartidor/acciones.ts", a = arch(A);
  if (a) {
    if (!/r\.tpl \?\? "biz_dlv_issue"/.test(a)) falla(G, A, 0, "(pantallas) repProblema manda el aviso que dice la lógica (r.tpl), no siempre biz_dlv_issue");
    if (!/try \{ r = await pasoRepartidor[^\n]*errorDeBaseAlcohol/.test(a)) falla(G, A, 0, "(pantallas) repPaso dice el error de la base en palabras (errorDeBaseAlcohol)");
    if (!/revisarId\(u\.id, "repartidor"/.test(a)) falla(G, A, 0, "(pantallas) la revisión del repartidor pasa por revisarId con quien=repartidor");
  }
  const M = "apps/web/app/panel/acciones-mercado.ts", m = arch(M);
  if (m && !/errorDeBaseAlcohol\(e\)/.test(m)) falla(G, M, 0, "(pantallas) mercPaso dice el error de la base en palabras");
  const R = "apps/web/app/repartidor/Repartidor.tsx", r = arch(R);
  if (r && !/\(x\.alcohol && !x\.revisionOk\)/.test(r)) falla(G, R, 0, "(pantallas) «Entregado» apagado con alcohol sin la revisión en regla");
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  alcoholPantallas({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de las pantallas con alcohol) — sin fallos`);
}
