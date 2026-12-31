// Prueba al revés de Hogar (23 dic): topeAntesDeTerminar. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en la base y con las devoluciones: pruebas/e2e/deposito-tope.cjs; la cuenta: pruebas/e2e/deposito-tope-cuenta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), { execSync } = require('child_process');
const LOTE = require('../lib/guardian-lote.cjs');
const R = ENT.RAIZ, SOLO_TEXTOS = !!process.env.ALREVES_SOLO_TEXTOS;
const G = 'topeAntesDeTerminar', C = 'apps/web/lib/deposito-tope-comun.ts', D = 'apps/web/lib/deposito-tope.ts', M = 'packages/db/migrations/0835_tope_antes_de_terminar.sql', E = 'apps/web/lib/estimados.ts', R2 = 'apps/web/lib/renovar-retencion.ts';
const casos = [
  [G, C, 'cuentan.length > 0 && R > cabe', 'false'], // lo ya retenido de más se queda
  [G, C, 'Math.min(quiere, ...cuentan)', 'quiere'], // se retiene todo lo que falta
  [G, C, 'T > r.over', 'T > 100000'], // el monto escrito en el código
  [G, D, 'if (!o || o.rubro !== "hogar") return [];', 'if (!o) return [];'], // alcanza a Auto
  [G, D, 'L.some((r) => !r) ? "cero"', 'L.some((r) => !r) ? []'], // un estado sin regla queda sin tope
  [G, D, "coalesce(o.details#>>'{estados,neg}', estado_negocio(b.id), ci.state)", 'ci.state'], // el estado de hoy, no el de la reserva
  [G, C, 'x.viejo ? 0', 'false ? 0'], // toca lo que se aprobó antes
  [G, D, 'if (t.viejo) return;', ''],
  [G, D, "and o.status = 'confirmed' for update", "and o.status = 'confirmed'"], // se cierra entre mirar y anotar
  [G, D, "d.status in ('needs_response', 'under_review')", 'false'], // no espera la disputa
  [G, D, "sum(cobro_queda(p.id)", "sum(p.amount_cents - p.refunded_cents"], // sale otra vez lo que devolvió el banco
  [G, D, "r.status = 'failed' and r.chargeback_at is null and r.idem_key like 'dtp-%'), 0)", "false), 0)"], // la que Stripe rechazó sale otra vez
  [G, D, "and k.status in ('pending', 'done') and k.idem_key not like 'dtp-%'", "and false"], // la que el equipo repitió se resta dos veces
  [G, D, 'kinds: ["deposit"]', 'kinds: ["deposit", "estimate"]'],
  [G, D, '`dtp-${opId}-${o.n}`', '`dtp-${opId}`'], // la segunda se confunde con la primera
  [G, 'apps/web/lib/barrido.ts', '["depositoTope", async', '["depositoTopeNo", async'],
  [G, 'apps/web/lib/deposito-sobra.ts', 'export async function barrerSobras', 'const mal = `update operations set deposit_max_cents = 0`;\nexport async function barrerSobras'], // lo escribe otro
  [G, M, 'default true', 'default false'],
  // 25 dic · Quien aprueba
  [G, C, 'r.max - queda - M', 'r.max - queda'], // lo recibido en persona no cuenta
  [G, E, 'if (t.suelta) await marcarSoltadas(c, ids, t.suelta);', ''], // se retiene la nueva y la vieja sigue
  [G, E, '    await anotarAlAprobar(c, o, vivas, t, total, h.pi);\n', ''],
  [G, E, 'if (!topeVisto(t, vio))', 'if (false)'], // aprueba con otras cifras en la pantalla
  [G, E, 'if (mas?.tope && !topeVisto(mas.tope, vio))', 'if (false)'],
  [G, E, '    const vivas = await tomarRetenidas(c, biz, numero);\n    const o = await abrirEstimado(c, biz, numero, userId);', '    const o = await abrirEstimado(c, biz, numero, userId);\n    const vivas = await tomarRetenidas(c, biz, numero);'], // la cita antes que el cobro: se bloquean entre sí
  [G, E, '  if (r.ok && hogar) await cumplirTope(hogar);\n  if (r.ok && aviso)', '  if (r.ok && aviso)'],
  [G, E, '(p.soltando ? 0', '(false ? 0'],
  [G, D, 'c.query<Pasada>(PASADAS, [null])', 'c.query<Pasada>(PASADAS, ["0"])'], // el barrido no mira todas
  [G, D, 'L.length !== ids.length || ', ''],
  [G, D, 'P, (p) => `pago ${p.id}`, soltarPasada)', '[], (p) => `pago ${p.id}`, soltarPasada)'.replace('soltarPasada)', 'async () => undefined)')], // el barrido no insiste
  [G, D, ' order by p.id for no key update of p', ''],
  [G, R2, '    await tomarCita(c, x);\n    const fijo', '    const fijo'],
  // 31 dic · El máximo, dicho antes de aprobar: la hoja de siempre y las dos veces de la nueva (cliente.limpio)
  [G, 'apps/web/app/(app)/cita/[num]/EstimadoCliente.tsx', '{seDice(selT) && <div', '{false && <div'],
  [G, 'apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx', '{seDice(p.selT) && <p', '{false && <p'],
  [G, 'apps/web/app/(app)/cita/[num]/limpio/Estimado.tsx', '${seDice(p.selT) ? ` ${p.topeL(p.selT)}` : ""}', ''],
  [G, R2, '    await tomarCita(c, x);\n    // S-86', '    // S-86'],
  [G, 'apps/web/app/panel/Estimado.tsx', 'dichoTope(ta,', 'String(ta,'], // el negocio no lee las dos cifras
  [G, 'apps/web/lib/planes.ts', 'await anotarEstados(c, op);', ''],
  [G, 'apps/web/lib/visitas.ts', 'await anotarEstados(c, op);', ''],
  [G, E, 'const mas = mas0 && ta?.toca ? { sube: mas0.sube, retiene: ta.retener, tope: ta } : mas0;', 'const mas = mas0;'], // «Algo más» vuelve a retener todo
  [G, E, 'tope: st.tope }), falta = t.retener;', 'tope: st.tope }), falta = Math.max(0, st.dinero.objetivo);'],
  [G, E, 'tarjeta = cu ? cu.on && !!cu.cuenta : (await tarjetaDe(o.biz)).on', 'tarjeta = (await tarjetaDe(o.biz)).on'], // dice una cuenta y retiene con otra
  [G, E, 'if (t.toca && t.retener > 0 && !pi) throw new Error("estimados: el tope pedía retener y no se retuvo nada");', ''],
  [G, C, 'p.reglas !== "cero" && t.tope === null', 't.tope === null'], // un estado sin regla retiene todo
  [G, C, 'retener = cabe < MIN_TARJETA ? 0 : cabe', 'retener = cabe'],
  [G, D, 'return reglas !== "cero" && !reglas.length ? null', 'return reglas === "cero" || !reglas.length ? null'],
  [G, D, "\n              + coalesce((select sum(p.amount_cents - p.refunded_cents) from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status in ('captured', 'partially_refunded')), 0)", ''], // lo cobrado antes de tiempo no cuenta
  [G, 'apps/web/lib/deposito-comun.ts', "jsonb_build_object('neg', estado_negocio(o.business_id),", "jsonb_build_object("],
  [G, D, '/* Los estados que tocan', '/* Los estados que tocan hoy', false], // control: un comentario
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
