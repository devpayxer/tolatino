// Prueba al revés de alcoholDinero (9al-3 · decisión BQ, plan docs/diseno/plan/alcohol.md §5 y §9.2: «retener sin aNombreDe · renovar sin heredarlo»).
// Un pedido con alcohol se cobra a nombre del negocio (Stripe on_behalf_of = su cuenta, la misma del destino); la renovación de una retención hereda el
// vendedor de la vieja; la base lo exige al confirmar (0441, payments_alcohol_obo). Cada caso mete el defecto y el guardián tiene que fallar con SU mensaje;
// después se restaura y los guardianes quedan limpios. Cada texto a cambiar aparece UNA sola vez en su archivo (si no, el caso es rojo: no se sabría cuál
// se cambió). El guardián lo integra Fable en guardianes/run.mjs desde guardianes/fragmento-alcoholDinero.mjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholDinero';
const PAS = 'apps/web/lib/pagos/pasarela.ts', COB = 'apps/web/lib/cobros.ts', REN = 'apps/web/lib/renovar-retencion.ts', MIG = 'packages/db/migrations/0441_alcohol_dinero.sql';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) Retener sin aNombreDe: el pedido con alcohol saldría a nombre de To'Latino.
  [COB, '    ...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio } });', '    usuario: { id: x.userId, negocio: x.negocio } });', 'retenerPedido: con alcohol pasa aNombreDe a la pasarela'],
  [COB, 'return { ...r, comision: fee, servicio, ...(r.ok && aNombreDe ? { aNombreDe } : {}) };', 'return { ...r, comision: fee, servicio };', 'retenerPedido: con alcohol pasa aNombreDe a la pasarela'],
  [COB, 'const aNombreDe = x.alcohol === true ? await vendedorDelNegocio(c, x.negocio) : null;', 'const aNombreDe = x.alcohol === true ? x.cuenta : null;', 'retenerPedido: con alcohol el vendedor es la cuenta de cobro del negocio'],
  [COB, '     x.r.aNombreDe ?? null]);', '     null]);', 'registrarRetencion: anota payments.stripe_on_behalf_of'],
  [PAS, '        on_behalf_of: obo ?? undefined, metadata: x.meta, expand: ["payment_method"],\n      }, { idem: `ret-${idem}` });', '        metadata: x.meta, expand: ["payment_method"],\n      }, { idem: `ret-${idem}` });', 'pasarela.retener: manda on_behalf_of solo con vendedor'],
  [PAS, 'transfer_data: { destination: x.destino }, on_behalf_of: obo ?? undefined, metadata: x.meta, expand: ["payment_method"],\n      }, { idem: `fue-${x.idem}` });', 'transfer_data: { destination: x.destino }, on_behalf_of: obo ?? x.destino, metadata: x.meta, expand: ["payment_method"],\n      }, { idem: `fue-${x.idem}` });', 'pasarela.cobrarFuera: manda on_behalf_of solo con vendedor'],
  [PAS, 'ACCT.test(aNombreDe) && aNombreDe === destino ? aNombreDe : "malo");', 'ACCT.test(aNombreDe) ? aNombreDe : "malo");', 'vendedor: on_behalf_of solo si es la MISMA cuenta que el destino'],
  [PAS, 'values ($1, $2, $3, $4, $5, $6, $8, $7::jsonb)`,\n        [id, x.centavos, x.comision, x.destino, r ? "failed" : pide ? "requires_action" : "requires_capture", x.pm, JSON.stringify(x.meta), obo]);', 'values ($1, $2, $3, $4, $5, $6, null, $7::jsonb)`,\n        [id, x.centavos, x.comision, x.destino, r ? "failed" : pide ? "requires_action" : "requires_capture", x.pm, JSON.stringify(x.meta)]);', 'pasarela.retener: el simulador guarda on_behalf_of como Stripe'],
  [PAS, '    if (obo) x = { ...x, idem: llaveDeVendedor(x.idem, obo) };\n    // 9k · 3-D Secure', '    // 9k · 3-D Secure', 'pasarela.retener: un vendedor es otro cobro, con su propia llave'],
  [MIG, "  if p.stripe_on_behalf_of is null then\n    raise exception 'payments_alcohol_obo: el cobro % es de la operación % con alcohol", "  if false then\n    raise exception 'payments_alcohol_obo: el cobro % es de la operación % con alcohol", 'payments_alcohol_obo: con alcohol, exige el vendedor (obo_falta)'],
  // (2) Renovar sin heredarlo: la retención nueva de un pedido con alcohol saldría a nombre de otro (o de To'Latino).
  [REN, '    const aNombreDe = await vendedorDelPago(x.pago);\n', '    const aNombreDe = null as string | null;\n', 'renovarRetencion: la renovación hereda el vendedor de la retención vieja'],
  [REN, 'idem: x.idem, ...(aNombreDe ? { aNombreDe } : {}), meta: { ...x.meta, renews: x.pi,', 'idem: x.idem, meta: { ...x.meta, renews: x.pi,', 'renovarRetencion: la renovación hereda el vendedor de la retención vieja'],
  [REN, '    await c.query(`update payments n set stripe_on_behalf_of = v.stripe_on_behalf_of from payments v where n.id = $1::bigint and v.id = $2::bigint and v.stripe_on_behalf_of is not null and n.stripe_on_behalf_of is null`, [nuevo, x.pago]);\n', '', 'cerrarNueva: la fila nueva de la renovación lleva el vendedor de la vieja'],
  [MIG, '  elsif p.stripe_on_behalf_of <> previa then', '  elsif false then', 'payments_alcohol_obo: un pedido no cambia de vendedor (obo_cambia)'],
  [null, 'packages/db/migrations/0999_alreves_alcohol_dinero.sql', 'begin;\ndrop trigger if exists payments_alcohol_obo on payments;\ncommit;\n', 'payments_alcohol_obo: ninguna migración posterior lo quita'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// Sin defectos, el guardián tiene que estar limpio (si no, un caso «rojo» no diría nada).
{ const l0 = correr(); caso(l0.length === 0, `${G} limpio antes de meter defectos`, l0.length ? l0[0].trim().slice(0, 200) : ''); }
for (const [f, a, b, msg] of casos) {
  if (f === null) { // una migración nueva: se crea, se corre el guardián y se quita
    const ruta = path.join(R, a);
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${a} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(path.basename(a)));
    caso(!!l, `${G} al revés (archivo nuevo ${path.basename(a)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { total++; console.log(`  ✗ el texto a cambiar aparece ${n} veces en ${f} (tiene que ser 1): ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
