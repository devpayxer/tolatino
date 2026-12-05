// Prueba al revés de mandaoCobroDiceLoQuePaso, mandaoSoltandoDiceLaVerdad y adminAManoNoSobreLoPropio (9w-12k2: la fila de «Tus Mandaos», el seguimiento con la
// vuelta retenida y la lista de alertas de dinero del Super Admin). Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const V = 'apps/web/lib/mandao-vista.ts', W = 'apps/web/lib/mandao-vuelta.ts', P = 'apps/web/app/(app)/mandao/Mandao.tsx', PG = 'apps/web/app/(app)/mandao/page.tsx';
const D = 'apps/web/lib/dinero-alertas.ts', RP = 'apps/web/app/admin/Reparto9w.tsx';
const casos = [
  // La fila dice lo que pasó.
  ['mandaoCobroDiceLoQuePaso', V, ': cents === 0 ? { k: "reembolsado", es: "Reembolsado", en: "Refunded" }', ': cents === 0 ? { k: "monto", es: usd(0), en: usd(0) }', 'todo devuelto sale «$0.00»'],
  ['mandaoCobroDiceLoQuePaso', V, 'const EN_CURSO = (e: EstadoMandao) => e !== "entregado" && e !== "devuelto" && e !== "cancelado" && e !== "sin_repartidor";', 'const EN_CURSO = (_e: EstadoMandao) => false;', 'un Mandao en curso dice «Sin cobro»'],
  ['mandaoCobroDiceLoQuePaso', V, 'cobro: cobroFila(f.estado, f.totalCents)', 'cobro: cobroFila("entregado", f.totalCents)', 'la fila ignora el estado'],
  ['mandaoCobroDiceLoQuePaso', P, '{es ? f.cobro.es : f.cobro.en}</span> : <span data-sin-cobro', '{f.cobro.es}</span> : <span data-sin-cobro', 'la fila no se traduce'],
  // «Estamos soltando».
  ['mandaoSoltandoDiceLaVerdad', W, "and c.status in ('pending', 'held')", "and c.status in ('captured')", 'la vuelta retenida no cuenta'],
  ['mandaoSoltandoDiceLaVerdad', W, 'join delivery_legs l on l.operation_id = o.id and l.seq > 1', 'join delivery_legs l on l.operation_id = o.id', 'cuenta la ida también'],
  ['mandaoSoltandoDiceLaVerdad', W, 'sh.requested_by = $2::uuid', 'sh.requested_by is not null', 'se mira el Mandao de cualquiera'],
  ['mandaoSoltandoDiceLaVerdad', V, 'soltando: !!o.soltando', 'soltando: false', 'la vista no lo pasa'],
  ['mandaoSoltandoDiceLaVerdad', PG, 's?.estado === "sin_repartidor" && s.vuelta && !s.retenido ? await vueltaRetenida(u.id, n) : null', 'null', 'la página no le pregunta al servidor'],
  // Revisión Opus de 9w-12k2: la vuelta que el barrido ya no suelta.
  ['mandaoSoltandoDiceLaVerdad', W, "c.failure_code = 'soltar:dejada' or (c.status = 'pending' and c.pi is null)", "false", 'la vuelta trabada dice «en unos minutos»'],
  ['mandaoSoltandoDiceLaVerdad', W, "and c.kind = 'leg' and not c.after_delivery", "", 'cuenta cobros que el barrido no suelta'],
  ['mandaoSoltandoDiceLaVerdad', PG, 'vistaSeg(vu === "trabada" ? { ...s, retenido: true } : s, e', 'vistaSeg(s, e', 'con la vuelta trabada no dice que el equipo lo revisa'],
  ['mandaoSoltandoDiceLaVerdad', P, 'sin_repartidor: s.soltando && !s.retenido ? E2("No encontramos repartidor. Estamos soltando', 'sin_repartidor: false ? E2("No encontramos repartidor. Estamos soltando', 'con la vuelta retenida dice «se soltó»'],
  // «Resolver a mano» sobre lo propio; la corrida en inglés.
  ['adminAManoNoSobreLoPropio', D, 'x.mano = false; }', 'void x; }', 'se ofrece sobre el dinero propio'],
  ['adminAManoNoSobreLoPropio', D, 'if (f.p && mias.has(f.p)) suyoDrv.add(f.id);', 'void f;', 'la reversión de un pago propio no cuenta como suya'],
  ['adminAManoNoSobreLoPropio', D, 'if ([f.p, f.d].some((u) => !!u && mias.has(u))) suyoDrv.add(f.id);', 'void f;', 'la devolución de un tramo propio no cuenta como suya'],
  ['adminAManoNoSobreLoPropio', RP, 'n1(c.pagos, "payout", "payouts")', 'n1(c.pagos, "pago", "pagos")', 'la corrida dice «pago» en inglés'],
  ['adminAManoNoSobreLoPropio', RP, 'n1(c.cobros, "charge", "charges")', 'n1(c.cobros, "cobro", "cobros")', '«Cobrar ahora» dice «cobros» en inglés'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0];
  console.log(`  ${ok ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
