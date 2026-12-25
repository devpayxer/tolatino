// Prueba al revés del guardián montoAutorizado (Seguridad · S-100, 24 dic): lo retenido y lo cobrado es lo que el banco autorizó.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([montoAutorizado]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'montoAutorizado', L = 'apps/web/lib/', P = L + 'pagos/pasarela.ts';
const casos = [
  [G, P, 'if (s && s.monto !== centavos &&', 'if (s && a.monto !== centavos &&'],
  [G, P, 'codigo: "otro_monto", otraLlave: true as const', 'codigo: "otro_monto", otraLlave: undefined'],
  [G, P, 'if (x.usuario && !x.fuera && !(await soltarOtrasDelPago(x, x.usuario.id))) return', 'if (x.fuera && x.usuario && !(await soltarOtrasDelPago(x, x.usuario.id))) return'],
  [G, P, '!!x.usuario, x.centavos);', '!!x.usuario, 0);'],
  [G, P, 'if (pi.amount !== undefined && pi.amount !== x.centavos) return OTRO_MONTO;', ''],
  [G, P, 'if (ya && ya.monto !== x.centavos) return', 'if (ya && ya.monto < x.centavos) return'],
  [G, P, 'centavos > s.monto) return CAPTURA_DE_MAS', 'centavos > s.monto * 2) return CAPTURA_DE_MAS'],
  [G, P, 'centavos > de.monto) return CAPTURA_DE_MAS', 'centavos > de.monto * 2) return CAPTURA_DE_MAS'],
  [G, P, "a.user_id = $1::uuid and a.kind = 'en_sesion'", "$1::uuid is not null and a.kind = 'en_sesion'"],
  [G, P, 'and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi) and not', 'and not'],
  [G, P, 'for (const a of L) if (!(await soltarIntento(a.pi, { monto: a.monto, persona }))) return false;', 'for (const a of L) await soltarIntento(a.pi, { monto: a.monto, persona });'],
  [G, P, 'if (pago.length < 8 || !x.idem.startsWith(pago)) return true;', ''],
  [G, L + 'estimados.ts', '-${linea}-${pm.slice(-24)}`', '-${seq}-${pm.slice(-24)}`'],
  [G, L + 'estimados.ts', '"extra", seq, `l${l.id}`', '"extra", seq, `s${seq}`'],
  [G, L + 'estimados.ts', '  await gd.tomar({ pi: r.pi, que: {', '  void ({ pi: r.pi, que: {'],
  [G, L + 'pagos/intento-tarjeta.ts', 'grupoDe(x.idem, x.pm, x.pago)', 'grupoDe(x.idem, x.pm)'],
  [G, L + 'cuenta-cita.ts', 'x.falta - Math.max(0, x.local - x.bajaLocal)', 'x.falta'],
  [G, L + 'cuenta-cita.ts', 'x.local - x.bajaLocal)', 'x.local)'],
  [G, L + 'cuenta-cita.ts', 'Math.min(x.tope, falta(x.despues) - falta(x.antes))', 'x.tope'],
  [G, L + 'cuenta-cita.ts', 'Math.max(0, n - x.pagado)', 'n'],
  [G, L + 'estimados.ts', 'if (si && vio.retiene != null && vio.retiene !== falta) return OTRO_NUMERO;', ''],
  [G, L + 'estimados.ts', 'if (vio.retiene != null && vio.retiene !== falta) { await', 'if (vio.retiene != null && vio.retiene < falta) { await'],
  [G, L + 'estimados.ts', 'let resto = d.cierre.tarjeta;', 'let resto = Math.max(0, d.final - d.dep);'],
  [G, L + 'estimados.ts', 'if (vio.v == null ? !sel.length && e.v > 1 : vio.v !== e.v) return VERSION_NUEVA;', ''],
  [G, L + 'estimados.ts', 'if (vio !== n) return no(', 'if (vio < n) return no('],
  [G, 'apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', 'alSi = conTarjeta ? mas.retiene : sube;', 'alSi = sube;'],
  [G, 'apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', 'if (est && est.v !== vSel) {', 'if (est && !vSel) {'],
  [G, L + 'citas.ts', 'pago: `cita-${f.clave}-`, ', ''],
  [G, L + 'visitas.ts', 'pago: `visita-${f.clave}-`, ', ''],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
