// Prueba al revés de CIT-3 (24 dic): horarioMiraDentro. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fuera-de-horario.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'horarioMiraDentro', F = 'apps/web/lib/fuera-de-horario.ts', C = 'apps/web/lib/cierre-citas.ts', P = 'apps/web/app/panel/acciones.ts', W = 'await mirando(a, async (c) => {';
const casos = [
  [G, P, `const g = ${W}\n    if (cierra) {`, 'const g = await sinMirar(async (c) => {\n    if (cierra) {'], // un feriado se guarda sin mirar
  [G, 'apps/web/app/panel/acciones-equipo.ts', W, 'await tx(async (c) => {'], // el horario propio de una persona
  [G, 'apps/web/app/panel/acciones-reservas.ts', W, 'await tx(async (c) => {'],
  [G, 'apps/web/lib/barrido.ts', 'export async function barridoCentral', 'const mal = `update businesses set closed_on = null`;\nexport async function barridoCentral'], // un escritor nuevo
  [G, 'apps/web/app/admin/acciones-negocios.ts', 'await avisarCierreDentro(id,', 'await nada(id,'],
  [G, F, 'return { r, dentro: unaPorReserva(nuevas) };', 'return { r, dentro: [] };'], // no devuelve lo que quedó
  [G, F, '  await candados(c, negocio);\n', ''],
  [G, F, 'if (anotar.length) await c.query(\n    `insert into booking_decisions', 'if (anotar.length) await c.query(\n    `insert into otra_tabla'], // no anota lo suelto
  [G, 'apps/web/app/panel/acciones-equipo.ts', 'g = await mirando(a, async (c) => {\n        exige(', 'g = await tx(async (c) => {\n        await c.query(`update business_members set takes_bookings = false`); exige('], // quitar a alguien sin mirar
  [G, 'apps/web/app/panel/acciones-servicios.ts', 'await auditar(c, a, on ? "citas.encender" : "citas.apagar", null, null);\n    return null;\n  }, true);', 'await auditar(c, a, on ? "citas.encender" : "citas.apagar", null, null);\n    return null;\n  });'], // apagar Citas
  [G, 'apps/web/app/admin/acciones-negocios.ts', '`${nombre} reanudado.`, false, V);', '`${nombre} reanudado.`);'], // To'Latino pausa sin contar
  [G, 'apps/web/lib/negocio-cambios.ts', 'await mirandoEn(c, x.id, () => c.query(', 'await sinMirar(c, x.id, () => c.query('], // la categoría
  [G, 'apps/web/lib/equipo-salida.ts', "m.leaving is not null and m.status = 'active' and not ${LE_QUEDA}`, [m.id]", "m.leaving is not null and m.status = 'active'`, [m.id]"], // la baja con citas por delante
  [G, 'apps/web/lib/ficha.ts', ' and leaving is null', ''], // sigue en la página
  [G, 'apps/web/lib/citas.ts', ' and m.leaving is null and b.svc_model', ' and b.svc_model'],
  [G, C, 'z.clave === f.clave', 'true'], // cumple sin mirar que siga en pie
  [G, C, 'const paga = f.pagar && (await sigueCobrando(f));', 'const paga = f.pagar;'], // S-118 · quien ya no tiene Cobros sigue moviendo dinero
  [G, C, "select equipo_hoy_puede($1, $2::uuid, array['pay']) or", 'select true or'],
  [G, C, 'if (!salidasDe(x, pagar).includes(d.que)', 'if (!salidasDe(x, true).includes(d.que)'], // sin mirar el permiso
  [G, F, "hashtext('mesa:' || $1)", "hashtext('mesas:' || $1)"],
  [G, 'apps/web/app/panel/mirando.ts', 'lista: ord ? L.lista : null', 'lista: L.lista'],
  [G, 'apps/web/lib/citas-flujo.ts', 'if (ok && (await cierraA(', 'if (false && (await cierraA('],
  [G, 'apps/web/lib/citas-flujo.ts', 'if (await cierraA(c, { ...o, mid: con }, p.ymd, p.m)) return', 'if (false) return'],
  [G, 'apps/web/lib/reservas.ts', 'paso === "confirmar" && (await cierraMesa(', 'false && (await cierraMesa('],
  [G, 'apps/web/lib/visitas-inm.ts', 'paso === "confirmar" && (await cierraVis(', 'false && (await cierraVis('],
  [G, C, "update operations set details = details || jsonb_build_object('igual', $2::jsonb)", "update operations set status = 'confirmed', details = details || jsonb_build_object('igual', $2::jsonb)"], // confirma por su cuenta
  [G, C, 'cancelarCitaNegocio(negocio, n, motivo, yo, pagar,', 'cancelarCitaNegocio(negocio, n, motivo, yo, true,'], // sin el permiso de Cobros
  [G, F, '/* Los candados de los tres motores', '/* Los candados de los tres motores de hoy', false], // control: un comentario
];
let bien = 0;
if (!SOLO_TEXTOS) LOTE.preparar(casos.map((c) => c[0]), R); // un proceso por guardián, con el árbol limpio
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { if (SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer && (!falla || out.includes(g));
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
LOTE.cerrar();
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
