// Prueba al revés del guardián detalleDelPanelAcotado (28 nov, dlv2f4 y pro4l2 fallaban solo en el iPad): entre 1024 y 1199 px el detalle del panel es una
// ventana encima de Hoy y Hoy tiene los mismos botones debajo; una prueba que abre `hoy?det=` y toca un botón de la página sin acotarlo al detalle
// (pruebas/lib/detalle.cjs) toca el de Hoy, tapado. Se inyecta el defecto, el guardián debe fallar con SU renglón ([detalleDelPanelAcotado]); se restaura.
// «crear»: se crea la prueba, se corre y se borra. «pasa»: un caso que el guardián NO debe cazar (la excepción con motivo, otra página, el siguiente goto).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'detalleDelPanelAcotado';
const casos = [
  // El toque con .click() directo sobre la página (dlv2f4 antes del arreglo).
  ['click directo sobre la página', 'pruebas/e2e/dlv2f4.cjs', "await detalle(d).getByText('Salió en camino').last().click();", "await d.getByText('Salió en camino').last().click();"],
  // clic(página.getByRole('button')) (pro4l2 antes del arreglo).
  ['clic(página.getByRole)', 'pruebas/e2e/pro4l2.cjs', "await clic(detalle(d).getByRole('button', { name: 'Terminó el trámite' }));", "await clic(d.getByRole('button', { name: 'Terminó el trámite' }));"],
  // El botón guardado en un const (veh4y: const btn = h.getByRole('button', …) y más abajo clic(btn)).
  ['el botón en un const', 'pruebas/e2e/veh4y.cjs', "const btn = detalle(h).getByRole('button', { name: 'La recogió' });", "const btn = h.getByRole('button', { name: 'La recogió' });"],
  // Mirar con vis() el botón de la página para decidir si tocarlo.
  ['vis(página.getByRole(button))', 'pruebas/e2e/pro4l2.cjs', "if (await vis(detalle(d).getByRole('button', { name: 'Pasó la consulta' })))", "if (await vis(d.getByRole('button', { name: 'Pasó la consulta' })))"],
  // El botón pasado por el ayudante de la prueba (btn(página, texto)).
  ['clic(btn(página, …))', 'pruebas/e2e/evt6i.cjs', "await clic(btn(detalle(hp), 'Mandar propuesta'));", "await clic(btn(hp, 'Mandar propuesta'));"],
  // La lista de «todavía no» solo se achica: una línea apuntada que ya no está sin acotar (o una prueba que ya no existe) también falla.
  ['PENDIENTES con una línea de más', 'guardianes/run.mjs', 'const PENDIENTES = {};\n    if (!existsSync(L) || !/const detalle', 'const PENDIENTES = { "pro4l.cjs": 3 };\n    if (!existsSync(L) || !/const detalle'],
  ['PENDIENTES con una prueba que no existe', 'guardianes/run.mjs', 'const PENDIENTES = {};\n    if (!existsSync(L) || !/const detalle', 'const PENDIENTES = { "zz28noexiste.cjs": 1 };\n    if (!existsSync(L) || !/const detalle'],
  // El ayudante deja de devolver el detalle.
  ['el ayudante devuelve otra cosa', 'pruebas/lib/detalle.cjs', 'const detalle = (p) => p.locator(SEL);', "const detalle = (p) => p.locator('body');"],
  ['el ayudante pierde la marca', 'pruebas/lib/detalle.cjs', "const SEL = '[data-screen-label=\"Panel v2 · detalle\"]';", "const SEL = 'aside';"],
];
// Pruebas nuevas: la línea sin acotar se caza; con su GUARDIAN-OK y motivo, no; sin motivo, sí; otra página o tras otro goto, no.
const PRE = "const { chromium } = require('playwright');\n(async () => {\n";
const crear = [
  ['una prueba nueva sin acotar', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await clic(d.getByRole('button', { name: 'Aceptar' }));\n})();\n", true],
  ['GUARDIAN-OK sin motivo', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await clic(d.getByRole('button', { name: 'Aceptar' })); // GUARDIAN-OK\n})();\n", true],
  ['con GUARDIAN-OK y motivo pasa', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await clic(d.getByRole('button', { name: 'Filtro Hoy' })); // GUARDIAN-OK: el filtro es de Hoy, no del detalle\n})();\n", false],
  ['acotada al detalle pasa', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await clic(detalle(d).getByRole('button', { name: 'Aceptar' }));\n})();\n", false],
  ['otra página pasa', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await clic(detalle(d).getByText('Aceptar'));\n  await m.goto(B + '/n/x'); await clic(m.getByRole('button', { name: 'Pedir' }));\n})();\n", false],
  ['tras otro goto pasa', 'pruebas/e2e/zz28det.cjs', PRE + "  await d.goto(B + '/panel/x/hoy?det=ped:1'); await d.goto(B + '/panel/x/hoy'); await clic(d.getByRole('button', { name: 'Nuevo' }));\n})();\n", false],
  ['click directo en el goto siguiente', 'pruebas/e2e/zz28det.cjs', PRE + "  await w.goto(B + '/panel/x/hoy?det=viaje:2');\n  await w.getByRole('button', { name: 'Confirmar' }).click();\n})();\n", true],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out], debe = true) => { total++; const ok = falla === debe; console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (ok) bien++; };
for (const [que, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${que} · ${f.split('/').pop()}`, r);
}
for (const [que, f, c, debe] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, c);
  let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
  informe(`crear: ${que}`, r, debe);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
