// Prueba al revés del mandato D de Auto, pieza D-4 (21 dic): recordatorioUnaVez (los recordatorios del carro: interruptor antes de reclamar, reclamo en
// una sentencia con ciclo y aplazamiento, tope, hora local, exclusiones, unaVez; «Ya lo hice» con el ciclo; retiros nuevos con registro propio y
// línea base) y vehiculoSoloSuyo sobre lib/recordatorios-veh.ts y vehicle_recall_seen. Se inyecta el defecto, el guardián debe fallar; se restaura.
// Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/veh-recordatorios.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const RV = 'apps/web/lib/recordatorios-veh.ts', VH = 'apps/web/lib/vehiculos.ts', RT = 'apps/web/lib/retiros.ts', BR = 'apps/web/lib/barrido.ts', CF = 'apps/web/lib/citas-flujo.ts',
  AV = 'apps/web/app/(app)/cuenta/avisos/Avisos.tsx', M8 = 'packages/db/migrations/0508_auto_d_retiros_vistos.sql', MAPA = 'packages/db/mapa-de-datos.json';
const G = 'recordatorioUnaVez', V = 'vehiculoSoloSuyo';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  [G, RV, '  if ((await valor("veh_recordatorios")) !== 1) return 0; // el interruptor', '  // sin interruptor'], // sin el interruptor del Super Admin
  [G, RV, 'order by r.next_check_on limit ${POR_CORRIDA} for update of r skip locked) s', 'order by r.next_check_on for update of r skip locked) s'], // sin tope por corrida
  [G, RV, 'order by r.next_check_on limit ${POR_CORRIDA} for update of r skip locked) s', 'order by r.next_check_on limit ${POR_CORRIDA}) s'], // sin candado (dos barridos)
  [G, RV, " and x.cycle = s.cycle and x.snooze_until is not distinct from s.snooze_until", ''], // el reclamo pisa un «Ya lo hice» simultáneo
  [G, RV, "                and (r.notified_cycle is distinct from r.cycle or r.notified_snooze is distinct from r.snooze_until)\n", ''], // avisa dos veces el mismo ciclo
  [G, RV, ' between ${cfgSql("veh_recordatorio_hora")} and 21', ' between 0 and 23'], // de noche
  [G, RV, "(v.removed_at is null and ${ACTIVA} and coalesce(u.notif_prefs->>'veh', '') <> 'false') as avisa", "(v.removed_at is null and ${ACTIVA}) as avisa"], // sin la pref
  [G, RV, "(v.removed_at is null and ${ACTIVA} and coalesce(u.notif_prefs->>'veh', '') <> 'false') as avisa", "(${ACTIVA} and coalesce(u.notif_prefs->>'veh', '') <> 'false') as avisa"], // vehículo quitado
  [G, RV, "cuenta_estado(u.status, u.status_until) in ('active', 'muted') and u.purged_at is null", "u.purged_at is null"], // cuenta fusionada o suspendida
  [G, RV, 'unaVez: `veh_rec:${x.id}:${x.ciclo}:${x.snz ?? 0}`', 'unaVez: `veh_rec:${x.id}`'], // la llave sin ciclo: el segundo ciclo nunca sale
  [G, RV, "and r.removed_at is null and r.cycle = $3", "and r.removed_at is null"], // dos «Ya lo hice» = dos reinicios
  [G, RV, 'if (v.base || !N.get(v.id) || !v.avisa) continue;', 'if (!N.get(v.id) || !v.avisa) continue;'], // la línea base avisa (tormenta el primer día)
  [G, RV, "not b.base and x.campaign !~ '^#'", "x.campaign !~ '^#'"], // lo ya existente al agregar queda como avisado
  [G, 'apps/web/app/(app)/n/[id]/acciones-oficio.ts', '  if (r.ok) await retirosVistos(u.id, r.id).catch(() => undefined);\n', ''], // agregar desde la ficha sin línea base
  [G, M8, 'primary key (vehicle_id, campaign)', 'primary key (vehicle_id, campaign, user_id)'], // la fusión repite el aviso
  [G, RT, 'b.replace(/[ -]/g, "")', 'b'], // el cruce sin las formas
  [G, VH, "        and (x.notified_cycle is distinct from x.cycle or x.notified_snooze is distinct from x.snooze_until)`", '`'], // una lectura nueva re-avisa
  [G, BR, '        ["vehRetiros", async () => (await import("./recordatorios-veh")).barrerRetirosVeh()],\n', ''], // el barrido sin retiros
  [G, CF, '      await (await import("./recordatorios-veh")).alEntregar(c, o.id);', '      // sin recordatorios'], // «Ya lo recogí» no los hace nacer
  [G, AV, '["veh", E2("Recordatorios de tu carro"', '["cit", E2("Recordatorios de tu carro"'], // sin el interruptor de la persona
  [V, RV, "where id = $1::uuid and user_id = $2 and removed_at is null`, [vehiculo, userId])).rowCount) return null;", "where id = $1::uuid and removed_at is null`, [vehiculo])).rowCount) return null;"], // un vehículo ajeno
  [V, 'apps/web/lib/apartados.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select * from vehicle_recall_seen";'], // otro archivo lee los retiros vistos
  [V, MAPA, '"vehicle_recall_seen": { "reglas": [ { "col": "user_id", "accion": "borrar", "fusion": "mover" }', '"vehicle_recall_seen": { "reglas": [ { "col": "user_id", "accion": "borrar", "fusion": "no" }'], // no se mueve al fusionar
  // Revisión de D
  [G, RV, "                and r.next_check_on <= (now() at time zone 'UTC')::date + 1\n", ''], // el barrido recorre el índice entero cada minuto
  [G, RV, 'and r.removed_at is null and r.cycle = $3\n        and ((r.notified_cycle', 'and r.removed_at is null\n        and ((r.notified_cycle'], // aplazar desde un aviso viejo
  [G, RV, ' or coalesce(r.next_check_on <= ${HOY(TZ_R)}, false))`, [id, userId, ciclo]', ' or true)`, [id, userId, ciclo]'], // aplazar lo que aún no toca
  [G, RV, '    await candado(c, userId); // antes de tomar la fila', '    // sin candado'], // «Ya lo hice» sin el candado: interbloqueo con la entrega
  [G, RV, '  await candado(c, o.uid);', '  // sin candado'], // la entrega sin el candado de la persona
  [G, RV, '${MARCA_SQL("uv")} from b join', "upper('#') from b join"], // la marca escrita distinta de la buscada
  [G, CF, '  if (porCobrar.rowCount) return;\n', ''], // «lo pagas en el negocio» con un cobro con tarjeta por capturar
  [G, CF, 'cita_eta:${o.id}:${valor}:${antes.n + 1}`', 'cita_eta:${o.id}:${valor}`'], // A → B → A no avisa
  [G, RV, 'export const APLAZAR_DIAS = 14;', '// dos semanas\nexport const APLAZAR_DIAS = 14;', false], // control: un comentario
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
