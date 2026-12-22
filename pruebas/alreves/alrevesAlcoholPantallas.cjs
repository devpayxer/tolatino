// Prueba al revés de alcoholPantallas (9al-8 · plan alcohol.md §4.2–4.5, §7; BQ, F3): las pantallas del cliente y del repartidor dicen lo de la base en
// palabras (los 12 motivos, la pausa del equipo desde UNA fuente, sin emoji, nunca el error crudo) y no abren una puerta que la base cierra (en la mano,
// solo tarjeta, la fecha de nacimiento no se guarda en el navegador, la revisión de la identificación solo sobre un pedido de ESE repartidor, con sesión);
// el «no» de LA decisión lleva su dato a la pantalla, filtrado (datoPublico). Cada caso mete el defecto en el archivo que cuida (lib/alcohol-pantallas.ts,
// lib/alcohol-comun.ts, lib/alcohol-venta.ts, lib/pedir.ts, lib/mercado.ts, el pago de comida y del mercado, EdadAlcohol, la app del repartidor y su acción,
// el panel del mercado) y el guardián tiene que fallar con SU mensaje (y solo ese); después se restaura y el guardián vuelve a quedar limpio.
// De punta a punta: pruebas/e2e/alc9al8.cjs y pruebas/e2e/alc9al8servidor.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholPantallas) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-pantallas.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholPantallas';
const P = 'apps/web/lib/alcohol-pantallas.ts', C = 'apps/web/lib/alcohol-comun.ts', V = 'apps/web/lib/alcohol-venta.ts', PE = 'apps/web/lib/pedir.ts', ME = 'apps/web/lib/mercado.ts';
const PG = 'apps/web/app/(app)/n/[id]/pagar/Pagar.tsx', PM = 'apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx', EA = 'apps/web/app/(app)/pago/EdadAlcohol.tsx';
const A = 'apps/web/app/repartidor/acciones.ts', RP = 'apps/web/app/repartidor/Repartidor.tsx', AB = 'apps/web/app/repartidor/alcohol-bloques.ts', M = 'apps/web/app/panel/acciones-mercado.ts';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-pantallas.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const PASO_REP = 'try { r = await pasoRepartidor(u.id, String(numero ?? ""), paso, efectivo, pr); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, msg: m }; throw e; }';
const PROB_REP = 'try { r = await problemaRepartidor(u.id, String(numero ?? ""), String(motivo ?? ""), String(nota ?? "")); } catch (e) { const m = errorDeBaseAlcohol(e); if (m) return { ok: false, msg: m }; throw e; }';
// [archivo, texto que se cambia (aparece UNA vez, o todas con «todas»), por qué, qué defecto, mensaje que tiene que salir, todas]
const casos = [
  // (1) Los textos.
  [P, '  hora: { es: "Ahora no se vende alcohol en este negocio.', '  horas: { es: "Ahora no se vende alcohol en este negocio.', 'falta el texto de un motivo (hora)', 'falta el texto del motivo «hora»'],
  [P, '  activo: { es: "Ya tienes un pedido', '  activos: { es: "Ya tienes un pedido', 'falta el texto de un motivo (activo)', 'falta el texto del motivo «activo»'],
  [P, 'Elige tu tarjeta para seguir."', 'Elige tu tarjeta para seguir. \u{1F4B3}"', 'un emoji en un texto', 'sin emoji en los textos'],
  [P, 'export function errorDeBaseAlcohol(', 'export function errorDeBaseAlcoholCrudo(', 'sin errorDeBaseAlcohol', 'falta errorDeBaseAlcohol'],
  [P, 'export { TEXTO_PAUSA_CUENTA, TEXTO_PAUSA_NEGOCIO };', 'export const TEXTO_PAUSA_CUENTA: Bi = { es: "Esta cuenta no puede pedir alcohol.", en: "This account cannot order alcohol." };\nexport { TEXTO_PAUSA_NEGOCIO };',
    'una copia del texto de la pausa (dos fuentes)', 'el texto de la pausa no se copia'],
  [C, 'export function textoPausa(', 'function textoPausa(', 'la pausa sin su fuente única', 'el texto de la pausa vive en alcohol-comun'],
  // (2) El cliente: la fecha, en la mano, solo tarjeta.
  [PG, 'fechaParaEnviar(', 'fechaIsoSinRevisar(', 'la edad se manda sin validar la fecha', 'Pagar.tsx — (pantallas) la edad se manda como AAAA-MM-DD', true],
  [PM, 'fechaParaEnviar(', 'fechaIsoSinRevisar(', 'la edad del mercado se manda sin validar la fecha', 'PedidoMercado.tsx — (pantallas) la edad se manda como AAAA-MM-DD', true],
  [PG, 'setFecha={(v) => { setFechaN(v); setErrEdad(null); }}', 'setFecha={(v) => { setFechaN(v); localStorage.setItem("fechaN", v); setErrEdad(null); }}', 'la fecha queda en el navegador (pago)', 'Pagar.tsx — (pantallas) la fecha de nacimiento no se guarda'],
  [PM, 'setFecha={(v) => { setFechaN(v); setErrEdad(null); }}', 'setFecha={(v) => { setFechaN(v); sessionStorage.setItem("nacimiento", v); setErrEdad(null); }}', 'la fecha queda en el navegador (mercado)', 'PedidoMercado.tsx — (pantallas) la fecha de nacimiento no se guarda'],
  [EA, '  const pide = vigente !== true;', '  const pide = vigente !== true;\n  if (fecha.length === 10) window.localStorage.setItem("tl-n", fecha);', 'el paso de la edad guarda la fecha', 'EdadAlcohol.tsx — (pantallas) la fecha de nacimiento no se guarda'],
  [PG, 'const dropE: DropPref["drop"] = conAlcohol ? "mano" : drop;', 'const dropE: DropPref["drop"] = drop;', 'con alcohol se puede dejar en la puerta', 'nunca «dejar en la puerta»'],
  [PG, 'entrega: { drop: dropE,', 'entrega: { drop,', 'se manda la preferencia sin forzar «en la mano»', 'nunca «dejar en la puerta»'],
  [PG, '.filter(([k]) => !conAlcohol || k === "mano")', '.filter(() => true)', 'se ofrece «dejar en la puerta» con alcohol', 'nunca «dejar en la puerta»'],
  [PG, ': pago && conAlcohol ? [["card", "card", E2("Tarjeta", "Card")]] as const', ': pago && false ? [["card", "card", E2("Tarjeta", "Card")]] as const', 'con alcohol se ofrece efectivo', 'con alcohol solo se ofrece tarjeta'],
  [PG, 'if (conAlcohol && pago && payK === "cash") setPayK("card");', 'if (false) setPayK("card");', 'el efectivo elegido antes se queda', 'con alcohol solo se ofrece tarjeta'],
  [PM, 'conAlcohol && local ? E2("Pagar el alcohol con tarjeta"', 'false ? E2("Pagar el alcohol con tarjeta"', 'el mercado deja pagar el alcohol en la tienda', 'con alcohol solo se paga con tarjeta'],
  [PG, 'RechazoAlcohol', 'AvisoRechazo', 'el pago sin el rechazo con su texto', 'Pagar.tsx — (pantallas) falta el paso de edad o el rechazo', true],
  // (4) Nunca el error crudo.
  [RP, '          const ent = entradaDeRevision(rev);', '          const error = new Error("x"); if (error.message) void 0;\n          const ent = entradaDeRevision(rev);', 'el repartidor enseña e.message', 'Repartidor.tsx — (pantallas) la pantalla no enseña el error crudo'],
  [AB, '  if (f.vista !== true) return null;', '  if (f.vista !== true) { const err = new Error(); return err.message ? null : null; }', 'los bloques de la revisión leen e.message', 'alcohol-bloques.ts — (pantallas) la pantalla no enseña el error crudo'],
  [EA, '  const est = estadoFecha(fecha);', '  const est = estadoFecha(fecha); const e = new Error(); void e?.message;', 'el paso de la edad lee e.message', 'EdadAlcohol.tsx — (pantallas) la pantalla no enseña el error crudo'],
  [A, PASO_REP, PASO_REP.replace('throw e; }', 'return NO; }'), 'repPaso se traga un error que no es del alcohol', 'repPaso dice el error de la base en palabras'],
  [A, PASO_REP, 'r = await pasoRepartidor(u.id, String(numero ?? ""), paso, efectivo, pr);', 'repPaso sin decir el error en palabras', 'repPaso dice el error de la base en palabras'],
  [A, PROB_REP, PROB_REP.replace('throw e; }', 'return NO; }'), 'repProblema se traga un error que no es del alcohol', 'repProblema dice el error de la base en palabras'],
  [A, PROB_REP, 'r = await problemaRepartidor(u.id, String(numero ?? ""), String(motivo ?? ""), String(nota ?? ""));', 'repProblema sin decir el error en palabras', 'repProblema dice el error de la base en palabras'],
  [M, 'if (m) return { ok: false, mensaje: m }; throw e; }', 'if (m) return { ok: false, mensaje: m }; return SIN; }', 'mercPaso se traga un error que no es del alcohol', 'mercPaso dice el error de la base en palabras'],
  // (3) y (5) El repartidor.
  [A, 'r.tpl ?? "biz_dlv_issue"', '"biz_dlv_issue"', 'el aviso de la vuelta con alcohol sale como un problema cualquiera', 'repProblema manda el aviso que dice la lógica'],
  [A, 'revisarId(u.id, "repartidor"', 'revisarId(u.id, "equipo"', 'la revisión del repartidor como si fuera del equipo', 'revisarId con quien=repartidor'],
  [A, '  const u = await quien();\n  if (!u) return NO;\n  const num = String(numero ?? "");', '  const u = { id: String(numero ?? "") };\n  const num = String(numero ?? "");', 'repRevisarId sin sesión verificada', 'repRevisarId: con sesión verificada'],
  [A, "and d.user_id = $1 and d.status = 'active' and d.kind = 'fixed'`", "and d.status = 'active' and d.kind = 'fixed'`", 'repRevisarId sobre el pedido de otro repartidor', 'repRevisarId: solo un pedido de ESE repartidor'],
  [A, "and d.user_id = $1 and d.status = 'active' and d.kind = 'fixed'`", "and d.user_id = $1 and d.status = 'active'`", 'repRevisarId para el independiente', 'repRevisarId: solo un pedido de ESE repartidor'],
  [RP, '(x.alcohol && !x.revisionOk)', '(false)', '«Entregado» con alcohol sin la revisión', '«Entregado» apagado con alcohol sin la revisión en regla'],
  [RP, ' setRevF(REV_VACIA); }, [p]);', ' }, [p]);', 'la revisión de un pedido se queda al abrir otro', 'la revisión de la ID se vacía al cambiar de pedido'],
  // (6) La pausa y el dato llegan a la pantalla.
  [V, '  const pausa = textoPausa(motivo, dato);\n  if (pausa) return pausa;\n', '', 'textoMotivo sin la pausa del equipo', 'textoMotivo dice la pausa del equipo'],
  [V, 'export function datoPublico(', 'function datoPublico(', 'sin el filtro del dato', 'falta datoPublico'],
  [PE, 'dato: datoPublico(AL.dato) }', 'dato: AL.dato }', 'crearPedido manda el dato sin filtrar (zona y su nombre)', 'pedir.ts — (pantallas) el «no» de LA decisión lleva su dato'],
  [ME, ', dato: datoPublico(AL.dato) }', ' }', 'crearPedidoMercado descarta el dato', 'mercado.ts — (pantallas) el «no» de LA decisión lleva su dato'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const t0 = Date.now();
console.log(`al revés de ${G} (pantallas con alcohol) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg, todas] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (todas ? veces < 1 : veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser ${todas ? 'al menos una' : 'una'}): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, todas ? orig.split(a).join(b) : orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(bien === total && limpio ? 0 : 1);
