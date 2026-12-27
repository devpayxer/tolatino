// Prueba al revés del encargo REP (11 dic; rep9w2 rojo): los barridos que repiten un aviso de dinero toman solo lo que todavía falta (barridoSoloLoQueFalta):
// los pagos fallidos del repartidor sin su aviso o su alerta (barrerPagos) y las disputas unidas tarde a las que algún dueño le falta el aviso
// (barrerAlertasDinero), con la MISMA llave que escribe el aviso; y las pruebas del dinero del repartidor cuentan solo los avisos de sus personas.
// Solo textos (sin base): cada caso siembra el defecto de la clase cazada y su guardián lo caza ([guardián] en la salida); los controles no caen; cada
// archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/rep9w2.cjs (4) y din9e2.cjs (9).
// Uso: node pruebas/alreves/alrevesSoloLoQueFalta.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const RD = 'apps/web/lib/repartidor-dinero.ts', DA = 'apps/web/lib/dinero-alertas.ts', DI = 'apps/web/lib/disputas.ts', AV = 'apps/web/lib/avisos.ts', E = 'pruebas/e2e/rep9w2.cjs';
const G = 'barridoSoloLoQueFalta';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  [G, 'los fallidos vuelven a ser «los 500 más viejos de la ventana»', RD,
    "        and (not exists (select 1 from notif_once o where o.key = 'drv-po-falla:' || d.id || ':' || d.user_id)\n             or not exists (select 1 from money_alerts a where a.kind = 'payout_failed' and a.subject_id = 'driver_payouts:' || d.id))\n", '', true],
  [G, 'los fallidos sin mirar la marca del aviso', RD, "(not exists (select 1 from notif_once o where o.key = 'drv-po-falla:' || d.id || ':' || d.user_id)\n             or ", '(', true],
  [G, 'los fallidos sin mirar la alerta', RD, "\n             or not exists (select 1 from money_alerts a where a.kind = 'payout_failed' and a.subject_id = 'driver_payouts:' || d.id))", ')', true],
  [G, 'aviso Y alerta («and»): uno que tiene el aviso pero no la alerta ya no se toma', RD, "\n             or not exists (select 1 from money_alerts", "\n             and not exists (select 1 from money_alerts", true],
  [G, 'la marca que mira la selección sin la persona', RD, "o.key = 'drv-po-falla:' || d.id || ':' || d.user_id)", "o.key = 'drv-po-falla:' || d.id)", true],
  [G, 'la selección sin la ventana de dos días', RD, "where d.failed_at >= now() - interval '2 days' and d.status in", 'where d.status in', true],
  [G, 'el aviso de pagoFallido con otra llave (la selección no vería su marca)', RD, 'unaVez: `drv-po-falla:${id}`', 'unaVez: `drv-pago-falla:${id}`', true],
  [G, 'la alerta de pagoFallido con otro sujeto', RD, 'alertar("payout_failed", `driver_payouts:${id}`', 'alertar("payout_failed", `pago:${id}`', true],
  [G, 'las disputas unidas tarde vuelven a ser «las 50 más viejas del día»', DA,
    "\n        and exists (select 1 from business_members m where m.business_id = d.business_id and m.status = 'active' and m.kind = 'owner'\n                      and not exists (select 1 from notif_once o where o.key = 'disputa-' || d.id || ':' || m.user_id))", '', true],
  [G, 'las disputas: la marca sin el dueño', DA, "o.key = 'disputa-' || d.id || ':' || m.user_id))", "o.key = 'disputa-' || d.id))", true],
  [G, 'el aviso de la disputa con otra llave', DI, 'unaVez: `disputa-${r.id}`', 'unaVez: `dsp-${r.id}`', true],
  [G, 'el aviso al negocio de hoy con otra llave', DI, 'biz}/cobros`, unaVez: `disputa-${r.id}`', 'biz}/cobros`, unaVez: `dsp-${r.id}`', true],
  [G, 'el aviso al negocio de hoy sin llave', DI, 'biz}/cobros`, unaVez: `disputa-${r.id}`', 'biz}/cobros`', true],
  [G, 'el aviso de la cita con otra llave', DI, 'CITA_ABRE, { monto: soloCobros(money(monto), EN_COBROS) }, `disputa-${r.id}`', 'CITA_ABRE, { monto: soloCobros(money(monto), EN_COBROS) }, `dsp-${r.id}`', true],
  [G, 'avisar cambia el formato de su marca', AV, 'const llave = o.unaVez ? `${o.unaVez}:${userId}`.slice(0, 200) : null;', 'const llave = o.unaVez ? `${userId}:${o.unaVez}`.slice(0, 200) : null;', true],
  [G, 'la prueba cuenta los avisos de toda la base', E, "ok(deEllos('drv_pago_enviado').length === 11,", "ok(avisados.filter((a) => a.t === 'drv_pago_enviado').length === 11,", true],
  [G, 'control: un comentario más en barrerPagos', RD, '  const U = await import("./barrido-uno"), B = new U.Fallos("pagosRepartidor");', '  // nota\n  const U = await import("./barrido-uno"), B = new U.Fallos("pagosRepartidor");', false],
  [G, 'control: la prueba cuenta los de una persona', E, "ok(deEllos('drv_pago_enviado').length === 11,", "ok(avisados.filter((a) => a.t === 'drv_pago_enviado' && D.includes(a.u)).length === 11,", false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [g, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
