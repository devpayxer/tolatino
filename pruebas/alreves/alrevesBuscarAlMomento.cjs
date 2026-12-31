// 24 nov · Prueba al revés del guardián buscarEscribeAlMomento (ajuste del fundador: al tocar «Buscar» se escribe al momento y sin el
// rectángulo del anillo de foco dentro de la caja): se inyecta el defecto, el guardián debe fallar con SU mensaje ([buscarEscribeAlMomento]);
// se restaura. Cada caso lleva, al final, lo que se rompe.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'buscarEscribeAlMomento';
const T = 'apps/web/app/(app)/buscar/teclado.tsx', BU = 'apps/web/app/(app)/buscar/Buscar.tsx', AS = 'apps/web/app/(app)/AppShell.tsx';
const BC = 'apps/web/app/(app)/c/[slug]/BuscarEnCategoria.tsx', AR = 'apps/web/app/(app)/c/[slug]/Armazon.tsx', SC = 'apps/web/app/(app)/c/[slug]/SemillasComida.tsx', DE = 'apps/web/app/(app)/buscar/Desplegable.tsx', GL = 'apps/web/app/globals.css';
const BQ = 'packages/ui/src/panel/Bloques.tsx';
const NUEVO = 'apps/web/app/(app)/comunidad/CajaPrueba.tsx';
const casos = [
  // El puente.
  [T, '  document.body.appendChild(el);\n  el.focus({ preventScroll: true });', '  document.body.appendChild(el);\n  setTimeout(() => el.focus({ preventScroll: true }), 0);', 'el puente se enfoca fuera del toque (iOS no abre el teclado)'],
  [T, 'font-size:16px;', 'font-size:14px;', 'el puente mide 14 px (iOS acerca la página)'],
  [T, 'opacity:0;', 'opacity:1;', 'el puente se ve'],
  [T, 'el.addEventListener("blur", () => el.remove(), { once: true });', '', 'el puente se queda en la página al perder el foco'],
  [T, 'if (escrito) requestAnimationFrame(() => {', 'if (escrito) (() => {', 'lo escrito pasa en el mismo instante y la búsqueda de la dirección lo borra'],
  // inest5 (9 dic): un setState con el estado viejo (el onChange de una tecla en medio lo pisa: «pollo» quedaba «lo»).
  [T, 'input.dispatchEvent(new Event("input", { bubbles: true }));', 'poner(() => ahora); void 0;', 'lo del puente entra con un setState y una tecla en medio lo pisa'],
  [T, '(escrito + input.value).slice(0, 120)', '(escrito + "").slice(0, 120)', 'lo tecleado en la caja en ese instante se pierde (no sale del valor de la caja)'],
  // Los toques que llevan a Buscar.
  [AS, 'abrirTeclado(bp?.ph ?? t.searchIn); router.push(bp?.href ?? "/buscar");', 'router.push(bp?.href ?? "/buscar");', 'la barra de arriba navega sin abrir el teclado'],
  // C-018 → C-021: en la categoría, el «Buscar» de arriba busca dentro de ella; ninguna pieza de /c/ navega a Buscar por su cuenta.
  [BC, 'usarBuscadorPagina(ph, `/buscar?cat=${slug}`, { slug, label });', 'usarBuscadorPagina(ph, "/buscar", { slug, label });', 'el «Buscar» de arriba en la categoría ya no busca dentro de ella'],
  [AR, '<BuscarEnCategoria ph=', '<BuscarEnCategoriaX ph=', 'la carcasa de la categoría no monta su buscador'],
  [SC, 'onAbrir={() => router.push(`/publica?semilla=${x.id}`)}', 'onAbrir={() => router.push(`/buscar?q=${x.name}`)}', 'una pieza de la categoría navega a Buscar sin abrir el teclado'],
  // La caja que lo recibe.
  [BU, '    const { tomar, evento } = usarTeclado(inRef);', '    const { tomar, evento } = { tomar: () => {}, evento: "x" };', 'la caja de Buscar no toma el foco del puente'],
  [BU, '    window.addEventListener(evento, tomar);', '', 'con Buscar ya abierta (escritorio), tocar «Buscar» no le da el foco'],
  // El anillo de foco.
  [GL, ':focus-visible:not([data-foco="caja"]) {', ':focus-visible:not([data-foco]) {', 'la excepción del anillo se agranda a cualquier data-foco'],
  [GL, ':focus-visible:not([data-foco="caja"]) {', ':focus-visible {', 'el anillo vuelve a dibujarse dentro de la caja'],
  [GL, 'outline-offset: 2px !important;\n}', 'outline-offset: 2px !important;\n}\n:is(button):focus-visible:not(.sin-anillo) { outline: none; }', 'aparece una segunda excepción del anillo'],
  [BU, '${foco ? "border-ink bg-white" : "border-transparent bg-paper"}', '${foco ? "border-transparent bg-white" : "border-transparent bg-paper"}', 'la caja de Buscar ya no muestra el foco'],
  [DE, 'shadow-[0_0_0_4px_rgba(75,55,245,.12)]', 'shadow-none', 'la caja del desplegable pierde su halo de foco'],
  ['apps/web/app/(app)/n/[id]/BuscaMenu.tsx', 'enterKeyHint="search" autoComplete="off"', 'enterKeyHint="search" autoComplete="off" data-foco="caja"', 'el buscador del menú pierde el contorno de foco'],
  // 24 dic · Los campos del panel: un solo marco, alrededor de la caja.
  [BQ, '<input data-foco="caja" aria-label={b.k}', '<input aria-label={b.k}', 'el campo del panel vuelve a dibujar dos marcos'],
  [BQ, '<span data-foco-marco style={{ height: 50', '<span style={{ height: 50', 'el campo del panel se queda sin ningún marco de foco'],
  [BQ, '<span data-foco-marco style={{ flex: 1', '<span style={{ flex: 1', 'el buscador del panel se queda sin marco de foco'],
  [GL, '[data-foco-marco]:has(> [data-foco="caja"]:focus-visible) {', '[data-foco-marco]:hover {', 'la caja del campo no enseña el foco'],
  // 30 dic · Las cajas de la app nueva del cliente.
  ['packages/ui/src/limpio/buscar.css', '.lc-bq-caja:focus-within{', '.lc-bq-caja:hover{', 'la caja de Buscar de la app nueva no enseña el foco'],
  ['packages/ui/src/limpio/ciudad.css', '.lc-tel:focus-within{', '.lc-tel:hover{', 'el teléfono de «Avísame» de la app nueva no enseña el foco'],
  ['apps/web/app/(app)/limpio/Lista.tsx', 'className="lc-bmen"', 'className="lc-otra"', 'el buscador de la categoría nueva sale de su caja'],
  ['packages/ui/src/limpio/publica.css', '.lc-p8cod:focus-within{', '.lc-p8cod:hover{', 'el código de «Publica tu negocio» no enseña el foco'],
  ['packages/ui/src/limpio/traspaso.css', '.lc-tr-bus:focus-within{', '.lc-tr-bus:hover{', 'el buscador de «Recuperar» no enseña el foco'],
  ['apps/web/app/(app)/publica/limpio/Paso1.tsx', 'className="lc-p8bus"', 'className="lc-otra"', 'el buscador de «¿Qué haces?» sale de su caja'],
  [NUEVO, null, 'export const CajaPrueba = () => <input data-foco="caja" aria-label="x" />;\n', 'otra pantalla le quita el anillo a un campo con data-foco="caja"'],
];
let bien = 0;
for (const [f, a, b, que] of casos) {
  const ruta = `${R}/${f}`;
  const nuevo = a === null;
  if (!nuevo && !fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = nuevo ? null : fs.readFileSync(ruta, 'utf8');
  if (!nuevo && !orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { out = String(e.stderr).split('\n').find((l) => l.includes(`[${G}]`)) || ''; falla = !!out; }
  finally { if (nuevo) fs.rmSync(ruta, { force: true }); else fs.writeFileSync(ruta, orig); }
  console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${que})${out ? ' → ' + out.trim().slice(0, 150) : ''}`); if (falla) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
