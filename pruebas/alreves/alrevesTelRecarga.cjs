// Prueba al revés del guardián telSinRecargaAntes (7 dic, rojo de la programada de anchos, corrida 47733040182): quien abre el marcador (tel:) no
// pide router.refresh() antes en la misma acción (en Safari la página se volvía a cargar y el PIN de la llamada desaparecía). Cada caso pone la
// recarga antes del tel: en una pantalla que llama; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'telSinRecargaAntes';
const casos = [
  // el repartidor (viaje y «Llamar al cliente» pasan por marcar): la recarga vuelve antes del marcador
  ['apps/web/app/repartidor/Repartidor.tsx', '    window.location.href = `tel:${numero}`;\n    let hecho = false;', '    router.refresh();\n    window.location.href = `tel:${numero}`;\n    let hecho = false;'],
  // (revisión de Sonnet, 7 dic) la recarga justo antes de marcar(…) en «Llamar al cliente»
  ['apps/web/app/repartidor/Repartidor.tsx', '    setPinP({ pedido: numero, pin: r.pin });\n    marcar(r.numero);', '    setPinP({ pedido: numero, pin: r.pin });\n    router.refresh();\n    marcar(r.numero);'],
  // el link de quien recibe («Llamar al repartidor»)
  ['apps/web/app/_llamada/LlamarRepartidor.tsx', '    setPin(r.pin);\n    abrirTelefono(r.numero);', '    setPin(r.pin);\n    router.refresh();\n    abrirTelefono(r.numero);'],
  // otra pantalla cualquiera que llama (la solicitud de empleo): el guardián mira todo apps/web
  ['apps/web/app/(app)/solicitud/[num]/Solicitud.tsx', '() => { location.href = `tel:${a.btel}`; }', '() => { router.refresh(); location.href = `tel:${a.btel}`; }'],
  // QA2 (12 dic) · la recarga con la guarda sin red (refrescar) justo antes del marcador cuenta igual
  ['apps/web/app/_llamada/LlamarRepartidor.tsx', '    setPin(r.pin);\n    abrirTelefono(r.numero);', '    setPin(r.pin);\n    refrescar(router);\n    abrirTelefono(r.numero);'],
  // 25 dic · el refresco que va DESPUÉS (run del panel): cada sitio que llama tras una acción vuelve a abrir el tel: a mano
  ['apps/web/app/panel/Citas.tsx', '(r: { tel: string }) => abrirTelefono(r.tel)', '(r: { tel: string }) => { location.href = `tel:${r.tel}`; }'],
  ['apps/web/app/panel/MisCitas.tsx', '(r: { tel: string }) => abrirTelefono(r.tel)', '(r: { tel: string }) => { location.href = `tel:${r.tel}`; }'],
  ['apps/web/app/panel/FiestasReservas.tsx', 'if (r?.tel) abrirTelefono(r.tel);', 'if (r?.tel) location.href = `tel:${r.tel}`;'],
  ['apps/web/app/panel/Envios.tsx', 'abrirTelefono(r.numero);', 'window.location.href = `tel:${r.numero}`;'],
  ['apps/web/app/(app)/mandao/Mandao.tsx', 'abrirTelefono(r.numero);', 'window.location.href = `tel:${r.numero}`;'],
  ['apps/web/app/_llamada/ContactoRepartidor.tsx', 'abrirTelefono(r.numero);', 'window.location.assign(`tel:${r.numero}`);'],
  // y la pieza común: que marque la salida, y que el refresco pendiente se haga al volver
  ['apps/web/lib/nativo/senal.ts', '  saliendo = true;\n', ''],
  ['apps/web/lib/nativo/senal.ts', '  if (r) refrescar(r);\n', ''],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
