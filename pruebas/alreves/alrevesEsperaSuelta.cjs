// Prueba al revés del guardián esperaQueEspera (parte «espera suelta»): una `await espera(...)` cuyo resultado se descarta falla; con su ok, su
// asignación, su comentario «// espera-sin-comprobar: <motivo>» o un ok( en la sentencia siguiente, pasa. Se inyecta el defecto en una prueba real
// (se restaura) o se crea un archivo (se borra). El guardián debe fallar con SU nombre ([esperaQueEspera]); y lo permitido no debe fallar.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'esperaQueEspera';
const casos = [
  // la espera de un texto sale sola y la prueba sigue a ciegas (adm9w12i4)
  ['adm9w12i4 · espera de texto suelta', 'pruebas/e2e/adm9w12i4.cjs', "ok(await espera(async () => /Volver a buscar/.test(await txt())), 'esperaba ver «Volver a buscar»');", 'await espera(async () => /Volver a buscar/.test(await txt()));'],
  // la que espera un valor de la base (esperaV / espera(f, v)) también
  ['ayu4f · espera de un valor suelta', 'pruebas/e2e/ayu4f.cjs', "ok(await espera(() => sql(`select status_detail from operations where number = '${M1}'`), 'cancel_req') === 'cancel_req', 'esperaba en la base «cancel_req»');", "await espera(() => sql(`select status_detail from operations where number = '${M1}'`), 'cancel_req');"],
  // la del servidor de prueba (msg9t): arriba o abajo, sin decir si subió
  ['msg9t · el stub sin comprobar', 'pruebas/e2e/msg9t.cjs', "ok(await espera(async () => { try { await stubN(); return true; } catch { return false; } }, 5000), 'esperaba: el servidor de prueba (stub) contesta');", 'await espera(async () => { try { await stubN(); return true; } catch { return false; } }, 5000);'],
  // en pruebas/lib también (parte B de adm9dd8)
  ['adm9dd8-b · en lib', 'pruebas/lib/adm9dd8-b.cjs', "ok(await espera(async () => /LÍMITES DE LA CIUDAD/.test(await txt())), 'esperaba ver «LÍMITES DE LA CIUDAD»');", 'await espera(async () => /LÍMITES DE LA CIUDAD/.test(await txt()));'],
  ['el ayudante del Fogón', 'pruebas/fogon/comun.cjs', "module.exports = function fogon(extra = {}) {", "const mal = async (espera) => { await espera(() => true); };\nmodule.exports = function fogon(extra = {}) {"],
  // una excepción sin motivo no vale
  ['comentario sin motivo', 'pruebas/e2e/dir9m.cjs', '/* espera-sin-comprobar: espera a que el mapa termine de moverse; el ok de abajo comprueba el pin */ await espera(', '/* espera-sin-comprobar: */ await espera('],
];
const nuevo = (c) => `const ok = (c, m) => console.log(c ? 'ok' : 'mal', m);\nconst espera = async (f, ms = 100) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; } return false; };\n(async () => {\n${c}\n})();\n`;
// crear: [qué, cuerpo, ¿debe fallar?]
const crear = [
  ['archivo nuevo con una espera suelta', '  await espera(() => true);\n  console.log(1);', true],
  ['… esperaV suelta', '  await esperaV(() => 1, 1);\n  console.log(1);', true],
  ['… tras un if sin llaves', '  if (process.argv.length) await espera(() => true);', true],
  ['… con su ok', "  ok(await espera(() => true), 'qué esperaba');", false],
  ['… asignada', '  const listo = await espera(() => true); console.log(listo);', false],
  ['… devuelta', '  const f = async () => await espera(() => true); await f();', false],
  ['… con su motivo (misma línea)', '  await espera(() => true); // espera-sin-comprobar: la lectura de abajo lo comprueba', false],
  ['… con su motivo (línea de arriba)', '  // espera-sin-comprobar: pausa fija, no espera una condición\n  await espera(() => true);', false],
  ['… con ok( en la sentencia siguiente', "  await espera(() => true);\n  ok(true, 'lo comprueba');", false],
  ['… con if ( en la sentencia siguiente', '  await espera(() => true);\n  if (!true) throw new Error(1);', false],
  ['… en un comentario', '  // await espera(() => true);\n  console.log(1);', false],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', env: process.env }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out], debe) => { total++; const ok = falla === debe; console.log(`  ${ok ? '✓' : '✗'} ${G} ${debe ? 'al revés' : 'al derecho'} (${que})${out ? ' → ' + out.trim().slice(0, 150) : ''}`); if (ok) bien++; };
for (const [que, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(que, r, true);
}
const nombre = 'pruebas/e2e/zzespera-suelta.cjs', ruta = path.join(R, nombre);
for (const [que, c, debe] of crear) {
  fs.writeFileSync(ruta, nuevo(c));
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(que, r, debe);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como debían · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
