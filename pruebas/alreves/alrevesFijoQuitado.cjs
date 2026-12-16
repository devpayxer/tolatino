// Prueba al revés de los guardianes del 14 dic (Seguridad · S-07, S-18 y S-15): el repartidor fijo sin documentos ni cobros de independiente
// (fijoSinDineroIndep), «quitado» cuenta como «soltado» en la búsqueda de un tramo (quitadoComoSoltado) y las posiciones del repartidor con su tope en el
// contador compartido (topeCompartido). Se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura siempre y los guardianes
// quedan limpios. Solo textos (no toca la base).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const D = 'apps/web/lib/repartidor-dinero.ts', AC = 'apps/web/app/repartidor/acciones.ts', PG = 'apps/web/app/repartidor/page.tsx',
  OF = 'apps/web/lib/repartidor-ofertas.ts', M = 'packages/db/migrations/0450_quitado_cuenta_como_soltado.sql', RU = 'apps/web/app/api/ruta/posicion/route.ts',
  DOC = 'apps/web/app/api/repartidor/documento/[id]/route.ts';
const casos = [
  // fijoSinDineroIndep: la pantalla vuelve a abrir las vistas del independiente a cualquiera que escriba la dirección
  ['fijoSinDineroIndep', PG, 'const c = fijoSolo && cPedida != null && VISTAS_INDEP.has(cPedida) ? null : cPedida;', 'const c = cPedida;'],
  // … Cobrar ahora y Movimientos salen de las vistas que se niegan
  ['fijoSinDineroIndep', PG, 'new Set(["docs", "cobros", "cobrar", "movs"])', 'new Set(["docs", "cobros"])'],
  // … los papeles se piden y van a la pantalla de un fijo sin perfil
  ['fijoSinDineroIndep', PG, 'sinAlta ? Promise.resolve(null) : misPapeles(u.id)', 'misPapeles(u.id)'],
  // … y su cuenta de pagos
  ['fijoSinDineroIndep', PG, '&& perfil && !sinAlta ? await miSaldo(u.id)', '&& perfil ? await miSaldo(u.id)'],
  // … Cobrar ahora (la acción) deja de preguntar
  ['fijoSinDineroIndep', AC, "  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To'Latino\n  const r = await cobrarAhora(", '  const r = await cobrarAhora('],
  // … y Movimientos
  ['fijoSinDineroIndep', AC, "  if (u && (await soloFijo(u.id))) return null; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros ni movimientos de To'Latino\n", ''],
  // … la verificación de antecedentes se pide sin el alta empezada (las dos acciones)
  ['fijoSinDineroIndep', AC, "  if (await fijoSinAlta(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · la verificación es del alta: solo con el alta empezada\n  const { consentirAntecedentes", '  const { consentirAntecedentes'],
  ['fijoSinDineroIndep', AC, "  if (await fijoSinAlta(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · la verificación es del alta: solo con el alta empezada\n  const { enlaceAntecedentes", '  const { enlaceAntecedentes'],
  // … fijoSinAlta deja de mirar el perfil
  ['fijoSinDineroIndep', D, "and not exists (select 1 from driver_profiles p where p.user_id = $1::uuid) as f", 'as f'],
  // … el documento vuelve a entregarse a su dueño fijo sin alta
  ['fijoSinDineroIndep', DOC, '  if (!p.delEquipo && (await soloFijo(me.id))) return no();\n', ''],
  // … soloFijo deja de mirar el alta de independiente
  ['fijoSinDineroIndep', D, "and not exists (select 1 from driver_profiles p where p.user_id = $1::uuid and p.indep_status <> 'none') as f", 'as f'],
  // … la cuenta de pagos se abre sin preguntar
  ['fijoSinDineroIndep', D, '  if (await soloFijo(userId)) return no(SOLO_INDEP.es, SOLO_INDEP.en);\n', ''],
  // … el 360° vuelve a mostrar el saldo de un fijo
  ['fijoSinDineroIndep', D, '  if (await soloFijo(userId)) return null;\n', ''],
  // … la acción de la cuenta de pagos deja de preguntar
  ['fijoSinDineroIndep', AC, "  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · el fijo sin alta de independiente no tiene cobros de To'Latino\n", ''],
  // … y la de ver un documento
  ['fijoSinDineroIndep', AC, '  if (await soloFijo(u.id)) return { ok: false, msg: SOLO_INDEP }; // Seguridad · S-07 · ni documentos de independiente\n', ''],
  // quitadoComoSoltado: reasignarTramo deja de anotar a quien lo llevaba
  ['quitadoComoSoltado', OF, "(select jsonb_build_object('quitado', d.user_id) from delivery_legs x join delivery_drivers d on d.id = x.driver_id where x.id = $1::bigint)", 'null'],
  // … la búsqueda de los cercanos vuelve a mirar solo «lo soltó»
  ['quitadoComoSoltado', M, "           and not despacho_lo_dejo(l.id, p.user_id)\n", "           and not exists (select 1 from delivery_leg_events e where e.leg_id = l.id and e.actor_id = p.user_id and e.actor_role = 'driver' and e.to_status = 'searching')\n"],
  // … despacho_lo_dejo deja de contar lo quitado
  ['quitadoComoSoltado', M, " or (e.actor_role in ('business', 'admin') and e.from_status in ('accepted', 'at_pickup') and e.detail->>'quitado' = p_user::text)", ''],
  // topeCompartido (S-15): las posiciones sin su tope compartido
  ['topeCompartido', RU, '  if (!(await dentroDelTope("ruta_pos", token, 1, 1))) return json({ activa: true, aceptadas: 0, rechazadas: 0, espera: 1 }, 429);\n', ''],
  // … o con el tope después de leer el cuerpo
  ['topeCompartido', RU, '"ruta_pos", token, 1, 1', '"ruta_pos", token, 1, 60'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
  if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
