// Prueba al revés del encargo inest1 (9 dic; confirmación completa CI 48248898324, avisos2j inestable): el barrido central llama cada vencer/barrer
// SIN filtro ({}) y con eso tiene que barrer TODO. pedidos.vencer({}) y reservas.vencerMesas({}) salían al ver el filtro vacío: el barrido no vencía
// ningún pedido ni ninguna mesa (lo retenido en la tarjeta seguía retenido; el aviso «venció» salía cuando alguien abría una página). Guardián
// barridoSinFiltroBarreTodo. Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los controles no
// caen; cada archivo se restaura siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/avisos2j.cjs («el barrido central vence el
// pedido … sin abrir ninguna página»).
// Uso: node pruebas/alreves/alrevesBarridoTodo.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const PE = 'apps/web/lib/pedidos.ts', RE = 'apps/web/lib/reservas.ts', CI = 'apps/web/lib/citas-flujo.ts', BA = 'apps/web/lib/barrido.ts';
const G = 'barridoSinFiltroBarreTodo';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  [G, 'pedidos.vencer vuelve a salir con el filtro vacío (if (!w.length) return)', PE, '  const W = w.length ? w.join(" and ") : "true";\n', '  if (!w.length) return;\n  const W = w.join(" and ");\n', true],
  [G, 'vencerMesas vuelve a salir con el filtro vacío (if (v.length === 0) return)', RE, '  const W = w.length ? w.join(" and ") : "true", WO =', '  if (v.length === 0) return;\n  const W = w.length ? w.join(" and ") : "true", WO =', true],
  [G, 'vencerCitas (la que ya barría todo) aprende a salir con el filtro vacío', CI, '  // Solicitudes sin respuesta: vencen a las `expires_h` o al llegar la hora.\n', '  if (!f.negocio && !f.userId && !f.numero) return;\n', true],
  [G, 'el barrido llama a una función que no existe en su archivo', BA, '["pedidos", () => pedidos.vencer({})]', '["pedidos", () => pedidos.vencerTodo({})]', true],
  // Controles: no deben caer.
  [G, 'control: la salida temprana con OTRA condición (no el filtro vacío)', PE, '  if (!hay.rowCount) return;\n', '  if (!hay.rowCount) return; // nada vencido\n', false],
  [G, 'control: otro comentario en vencerMesas', RE, '  const W = w.length ? w.join(" and ") : "true", WO =', '  /* sin filtro = todas */ const W = w.length ? w.join(" and ") : "true", WO =', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
