// Prueba al revés de tarjetaVivaAlCobrar (23 dic, TAR-1, dinero; guardianes/fragmentos/tarjeta-viva-al-cobrar.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/tarjeta-quitada.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'tarjetaVivaAlCobrar', L = 'apps/web/lib/', V = L + 'tarjeta-viva.ts', H = 'apps/web/app/(app)/pago/';
const PREGUNTA = 'const tv = await tarjetaParaCobrar(userId, pm);';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [L + 'boletos.ts', PREGUNTA, 'const tv = { ok: true, mensaje: { es: "", en: "" } };', '«retenerPlataforma» cobra o retiene sin preguntar'],
  [L + 'cobros.ts', 'const tv = await tarjetaParaCobrar(x.userId, x.pm);', 'const tv = { ok: true };', '«retener» cobra o retiene sin preguntar'],
  [L + 'cobro-fuera.ts', 'await tarjetaParaCobrar(a.payer, a.pm)', '{ ok: true as const }', '«cobrarFuera» cobra o retiene sin preguntar'],
  [L + 'suscripcion.ts', 'await tarjetaParaCobrar(a.payer, a.pm)', '{ ok: true as const }', '«cobrarDirecto» cobra o retiene sin preguntar'],
  [L + 'citas.ts', 'if (!tv.ok) { await c.query("rollback");', 'if (!tv.ok && false) { await c.query("rollback");', 'el «no» no detiene el cobro'],
  [L + 'repartidor-dinero.ts', '!viva.ok ? viva : await pasarela.retenerPlataforma(', 'await pasarela.retenerPlataforma(', 'el «no» no detiene el cobro'],
  [L + 'planes.ts', 'const tv = await tarjetaParaCobrar(userId, f.pm);', 'const tv = { ok: true } as never;', 'empezarPlan guarda la tarjeta'],
  [L + 'planes.ts', PREGUNTA, 'const tv = { ok: true } as never;', 'planCliente guarda la tarjeta'],
  [L + 'mandao-cliente.ts', 'const tv = await tarjetaParaCobrar(userId, p.pm);', 'const tv = { ok: true } as never;', 'pedirMandao guarda la tarjeta'],
  [V, 'select tarjeta_viva($1::uuid, $2) as viva', 'select true as viva', 'no mira la tarjeta viva a nombre de quien paga'],
  [V, 'if (t.propia) return', 'if (false) return', 'no dice «quitada»'],
  [V, 'if (t.guardada && !RECIEN_ESCRITA_SIM.test(pm)) return', 'if (t.guardada) return', 'no distingue la recién escrita'],
  [V, 'en: "That card is no longer saved: choose another."', 'en: "Esa tarjeta ya no está guardada: elige otra."', 'en los dos idiomas'],
  [L + 'viajes.ts', 'import "server-only";', 'import "server-only";\nconst tarjetaParaCobrar = async () => ({ ok: true });', 'la puerta es una sola'],
  [H + 'MetodoPago.tsx', 'todas.filter((t) => !quitadas.includes(t.pm))', 'todas', 'la hoja sigue enseñando'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
