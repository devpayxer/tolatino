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
// (4) Ninguna pantalla enseña el error crudo de la base: ni Pagar, ni PedidoMercado, ni EdadAlcohol, ni el repartidor (Repartidor.tsx, alcohol-bloques.ts)
//     leen e.message / error.message; repPaso, repProblema y mercPaso lo dicen con errorDeBaseAlcohol y lo que no es del alcohol sigue siendo error (throw e).
// (5) La revisión del repartidor solo resuelve un pedido de ESE repartidor (fijo y activo del negocio); su formulario se vacía al cambiar de pedido.
// (6) La pausa del equipo y el dato de LA decisión llegan a la pantalla (revisión 9al-8): textoMotivo dice la pausa (textoPausa, una sola fuente en
//     alcohol-comun.ts), y crearPedido / crearPedidoMercado mandan el dato filtrado (datoPublico: ni la zona ni su nombre).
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
    if (!/export function errorDeBaseAlcohol\(e: unknown\): Bi \| null \{/.test(lp)) falla(G, P, 0, "(pantallas) falta errorDeBaseAlcohol");
  }
  for (const f of ["apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", "apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx"]) {
    const s = arch(f); if (!s) continue;
    if (!/fechaParaEnviar\(/.test(s)) falla(G, f, 0, "(pantallas) la edad se manda como AAAA-MM-DD (fechaParaEnviar)");
    if (/(localStorage|sessionStorage)[^\n]*(fechaN|nacimiento|edad)/i.test(s)) falla(G, f, 0, "(pantallas) la fecha de nacimiento no se guarda en el navegador");
    if (/Pagar\.tsx$/.test(f) && (!/const dropE: DropPref\["drop"\] = conAlcohol \? "mano" : drop;/.test(s) || !/entrega: \{ drop: dropE,/.test(s) || !/\.filter\(\(\[k\]\) => !conAlcohol \|\| k === "mano"\)/.test(s)))
      falla(G, f, 0, "(pantallas) con alcohol se fuerza «en la mano» (dropE): nunca «dejar en la puerta»");
    if (/Pagar\.tsx$/.test(f) && (!/pago && conAlcohol \? \[\["card", "card", E2\("Tarjeta", "Card"\)\]\] as const/.test(s) || !/if \(conAlcohol && pago && payK === "cash"\) setPayK\("card"\)/.test(s)))
      falla(G, f, 0, "(pantallas) con alcohol solo se ofrece tarjeta (sin efectivo)");
    if (/PedidoMercado\.tsx$/.test(f) && !/conAlcohol && local \? E2\("Pagar el alcohol con tarjeta"/.test(s)) falla(G, f, 0, "(pantallas) con alcohol solo se paga con tarjeta (pagar en el mercado no sale)");
    if (!/EdadAlcohol/.test(s) || !/RechazoAlcohol/.test(s)) falla(G, f, 0, "(pantallas) falta el paso de edad o el rechazo con su texto");
  }
  const EA = "apps/web/app/(app)/pago/EdadAlcohol.tsx", ea = arch(EA);
  if (ea && /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/.test(ea)) falla(G, EA, 0, "(pantallas) la fecha de nacimiento no se guarda en el navegador");
  for (const f of ["apps/web/app/(app)/n/[id]/pagar/Pagar.tsx", "apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx", EA, "apps/web/app/repartidor/Repartidor.tsx", "apps/web/app/repartidor/alcohol-bloques.ts"]) {
    const s = existsSync(f) ? sinComent(f) : null;
    if (s && /\b(e|err|error|ex)\??\.message\b/.test(s)) falla(G, f, 0, "(pantallas) la pantalla no enseña el error crudo (e.message): lo dice errorDeBaseAlcohol");
  }
  const A = "apps/web/app/repartidor/acciones.ts", a = arch(A);
  if (a) {
    if (!/r\.tpl \?\? "biz_dlv_issue"/.test(a)) falla(G, A, 0, "(pantallas) repProblema manda el aviso que dice la lógica (r.tpl), no siempre biz_dlv_issue");
    if (!/try \{ r = await pasoRepartidor[^\n]*errorDeBaseAlcohol\(e\); if \(m\) return[^\n]*throw e; \}/.test(a)) falla(G, A, 0, "(pantallas) repPaso dice el error de la base en palabras (errorDeBaseAlcohol) y lo demás sigue siendo error");
    if (!/try \{ r = await problemaRepartidor[^\n]*errorDeBaseAlcohol\(e\); if \(m\) return[^\n]*throw e; \}/.test(a)) falla(G, A, 0, "(pantallas) repProblema dice el error de la base en palabras (errorDeBaseAlcohol) y lo demás sigue siendo error");
    const rv = /export async function repRevisarId[\s\S]*?\n\}/.exec(a)?.[0] ?? "";
    if (!/const u = await quien\(\);\s*if \(!u\) return NO;/.test(rv)) falla(G, A, 0, "(pantallas) repRevisarId: con sesión verificada en el servidor (quien)");
    if (!/d\.user_id = \$1 and d\.status = 'active' and d\.kind = 'fixed'/.test(rv) || !/\[u\.id, num\]/.test(rv)) falla(G, A, 0, "(pantallas) repRevisarId: solo un pedido de ESE repartidor, fijo y activo");
    if (!/revisarId\(u\.id, "repartidor"/.test(a)) falla(G, A, 0, "(pantallas) la revisión del repartidor pasa por revisarId con quien=repartidor");
  }
  const M = "apps/web/app/panel/acciones-mercado.ts", m = arch(M);
  if (m && !/try \{ return r2\(await pasoMercado[^\n]*errorDeBaseAlcohol\(e\); if \(m\) return[^\n]*throw e; \}/.test(m)) falla(G, M, 0, "(pantallas) mercPaso dice el error de la base en palabras y lo demás sigue siendo error");
  const R = "apps/web/app/repartidor/Repartidor.tsx", r = arch(R);
  if (r && !/\(x\.alcohol && !x\.revisionOk\)/.test(r)) falla(G, R, 0, "(pantallas) «Entregado» apagado con alcohol sin la revisión en regla");
  if (r && !/setRevF\(REV_VACIA\); \}, \[p\]\)/.test(r)) falla(G, R, 0, "(pantallas) la revisión de la ID se vacía al cambiar de pedido");
  const V = "apps/web/lib/alcohol-venta.ts", v = arch(V);
  if (v && !/export function textoMotivo[^{]*\{\s*const pausa = textoPausa\(motivo, dato\);\s*if \(pausa\) return pausa;/.test(v)) falla(G, V, 0, "(pantallas) textoMotivo dice la pausa del equipo (textoPausa)");
  const C = "apps/web/lib/alcohol-comun.ts", co = arch(C);
  if (co && (!/export const TEXTO_PAUSA_CUENTA/.test(co) || !/export const TEXTO_PAUSA_NEGOCIO/.test(co) || !/export function textoPausa/.test(co))) falla(G, C, 0, "(pantallas) el texto de la pausa vive en alcohol-comun (una sola fuente)");
  if (lp && /TEXTO_PAUSA_(CUENTA|NEGOCIO)\s*:\s*Bi\s*=/.test(lp)) falla(G, P, 0, "(pantallas) el texto de la pausa no se copia: se reexporta de alcohol-comun");
  if (v && !/export function datoPublico/.test(v)) falla(G, V, 0, "(pantallas) falta datoPublico (lo del dato que sale a la pantalla)");
  for (const f of ["apps/web/lib/pedir.ts", "apps/web/lib/mercado.ts"]) {
    const s = arch(f); if (!s) continue;
    if (!/alcohol: \{ motivo: AL\.motivo, items: AL\.items, dato: datoPublico\(AL\.dato\) \}/.test(s)) falla(G, f, 0, "(pantallas) el «no» de LA decisión lleva su dato a la pantalla, filtrado (datoPublico)");
  }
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
