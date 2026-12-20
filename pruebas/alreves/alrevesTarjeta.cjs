// Prueba al revés de la hoja de la tarjeta (20 dic): campoSeguroUnaVez. El fundador vio en el sandbox la caja «TARJETA» vacía en el teléfono: la hoja pintaba
// su cuerpo dos veces y el campo seguro de Stripe se montaba en la copia oculta. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base ni navegador). Lo que pasa de verdad en la pantalla está en pruebas/e2e/tarjeta-hoja.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const M = 'apps/web/app/(app)/pago/MetodoPago.tsx', G = 'campoSeguroUnaVez';
const DOS = '<div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-ink/15 lg:hidden" />{cuerpo}';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  [G, M, DOS, DOS + '<div className="hidden lg:block">{cuerpo}</div>'], // el fallo que se vio: el cuerpo, dos veces
  [G, M, DOS, DOS + '<aside>{cuerpo}</aside>'], // dos veces, sin la clase delatora
  [G, M, 'role="dialog" aria-modal="true"', 'aria-modal="true"'], // la hoja deja de ser un diálogo
  [G, M, '<div ref={rN} aria-label=', '<div aria-label='], // el número, sin caja donde montarse
  [G, M, '<div ref={rC} aria-label="CVC"', '<div ref={rC} aria-label="CVC" /><div ref={rC} aria-label="CVC"'], // dos cajas para el mismo campo
  [G, M, 'e.mount(cajas[i]!); creados.push(e);', 'creados.push(e);'], // se crea y no se monta
  [G, M, 'if (!pk) { setSt("fallo"); return; }', 'if (!pk) return;'], // sin llave, la caja vacía muda
  [G, M, ' data-pago-fallo ', ' '], // el aviso de que no cargó, fuera
  [G, M, '<Button variant="secondary" size="sm" onClick={reintentar}>', '<Button variant="secondary" size="sm">'], // «Reintentar» no hace nada
  [G, M, 'const ok = (stripe ? st === "listo" : true) && nOk', 'const ok = nOk'], // el botón se enciende con Stripe a medio cargar
  [G, M, 'if (!ok || enCurso.current) return;', 'if (!ok) return;'], // el doble toque
  [G, M, '  const cuerpo = (', '  // el cuerpo de la hoja: se pinta una vez, {cuerpo}\n  const cuerpo = (', false], // control: un comentario
];
let bien = 0;
for (const [g, f, a, b, debeCaer = true] of casos) {
  const ruta = `${R}/${f}`, orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let falla = false, out = '';
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { falla = true; out = String(e.stderr).split('\n').find((l) => l.includes('[')) || ''; }
  fs.writeFileSync(ruta, orig);
  const ok = falla === debeCaer;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${debeCaer ? 'al revés' : 'no cae (control)'} (${f.split('/').pop()}: ${b.slice(0, 40).replace(/\n/g, ' ')})${out ? ' → ' + out.trim().slice(0, 130) : ''}`); if (ok) bien++;
}
let limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
