// Prueba al revés del mandato D de Auto, pieza D-1 Base (21 dic): vehiculoSoloSuyo (el carro de la persona sin RLS: solo lib/vehiculos.ts nombra el
// odómetro, los servicios propios y los recordatorios; user_vehicles, además, sus lectores de antes; toda consulta con user_id; una validación; quitar
// apaga y no borra; el candado de la persona; el odómetro solo inserta; el millaje del taller con SU cita y solo sube; el relleno sin updated_at; el
// mapa de datos de las tres tablas). Se inyecta el defecto, el guardián debe fallar; se restaura. Solo textos (sin base).
// Lo que pasa de verdad en el servidor y en la base: pruebas/e2e/veh-base.cjs y pruebas/e2e/fusion9b.cjs.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const VH = 'apps/web/lib/vehiculos.ts', OP = 'apps/web/lib/oficios-publico.ts', V = 'apps/web/lib/visitas.ts', S = 'apps/web/lib/solicitudes.ts', CP = 'apps/web/lib/citas-panel.ts',
  MAPA = 'packages/db/mapa-de-datos.json', BR = 'apps/web/lib/barrido.ts';
const G = 'vehiculoSoloSuyo';
// [guardián, archivo, texto, defecto, ¿debe caer? (por defecto sí)]
const casos = [
  // (1) Quién nombra las tablas
  [G, CP, 'import "server-only";', 'import "server-only";\nconst _x = "select plate from user_vehicles";'], // el panel del negocio lee el vehículo
  [G, 'apps/web/lib/apartados.ts', 'import "server-only";', 'import "server-only";\nconst _x = "select miles from vehicle_odometer";'], // otro archivo lee el odómetro
  [G, OP, 'import "server-only";', 'import "server-only";\nconst _x = "select vin from user_vehicles";'], // oficios-publico vuelve a leer user_vehicles
  [G, 'apps/web/app/(app)/n/[id]/acciones-oficio.ts', '"use server";', '"use server";\nconst _x = "select * from vehicle_reminders";'], // una acción lee los recordatorios
  // (2) user_id en cada consulta
  [G, VH, 'where id = $1::uuid and user_id = $2 and removed_at is null`, [id, userId])).rows[0] ?? null;', 'where id = $1::uuid and removed_at is null`, [id])).rows[0] ?? null;'], // «mio» sin la persona
  [G, V, 'and v.user_id = $3 and v.removed_at is null`, [op, veh.id, userId]);', 'and v.removed_at is null`, [op, veh.id]);'], // la cita guarda un vehículo ajeno
  [G, S, 'from user_vehicles where id = $1::uuid and user_id = $2::uuid`, [gana.veh, gana.uid])', 'from user_vehicles where id = $1::uuid`, [gana.veh])'], // la urgencia lee un vehículo ajeno
  // (3) Una validación
  [G, OP, 'return agregar(userId, p);', 'await db().query(`insert into user_vehicles (user_id) values ($1)`, [userId]); return agregar(userId, p);'], // otra puerta que inserta
  [G, VH, 'if (!esId(id)) return NO_EXISTE;\n  const V = validarVehiculo(p);', 'if (!esId(id)) return NO_EXISTE;\n  const V = { ok: true as const, v: p as never };'], // editar sin validar
  // (4) Quitar, el candado y «mios»
  [G, VH, 'return tx(async (c) => {\n    await candado(c, userId);\n    const r = await c.query(`update user_vehicles set removed_at', 'return tx(async (c) => {\n    const r = await c.query(`update user_vehicles set removed_at'], // quitar sin candado
  [G, VH, "set status = 'apagado', updated_at = now() where vehicle_id = $1::uuid", "set updated_at = now() where vehicle_id = $1::uuid"], // quitar deja los recordatorios activos
  [G, VH, '`update user_vehicles set removed_at = now(), is_default = false, updated_at = now() where id = $1::uuid and user_id = $2 and removed_at is null`', '`delete from user_vehicles where id = $1::uuid and user_id = $2`'], // quitar borra
  [G, VH, 'order by uv.is_default desc, uv.created_at desc, uv.id`', 'order by uv.is_default desc, uv.created_at desc, uv.id limit 10`'], // mios corta en 10
  // (5) Odómetro y millaje del taller
  [G, VH, 'await unPredeterminado(c, userId);\n    return true;', 'await c.query(`update vehicle_odometer set miles = 0 where user_id = $1`, [userId]);\n    await unPredeterminado(c, userId);\n    return true;'], // se cambia una lectura
  [G, VH, " and o.status = 'confirmed'\n", "\n"], // el millaje del taller sin la cita confirmada
  [G, VH, 'and (mileage is null or mileage < $3)`, [x.v, x.u, mi]);', '`, [x.v, x.u, mi]);'], // el taller baja el millaje del vehículo
  // (6) El relleno
  [G, VH, 'update operations o set vehicle_id = v.id from user_vehicles v, users u', 'update operations o set vehicle_id = v.id, updated_at = now() from user_vehicles v, users u'], // mueve updated_at
  [G, VH, "v.id = case when o.details->'veh'->>'id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (o.details->'veh'->>'id')::uuid end", "v.id = (o.details->'veh'->>'id')::uuid"], // cast crudo
  [G, VH, 'and u.purged_at is null`, [ids]);\n    const b', '`, [ids]);\n    const b'], // enlaza cuentas purgadas
  [G, BR, '        ["vehiculosRelleno", async () => (await import("./vehiculos")).rellenarVehiculoCitas()],\n', ''], // el barrido sin el relleno
  // (7) El mapa de datos
  [G, MAPA, '"exporta": "vehiculos_servicios_propios", "fusion": "mover", "set": { "what": "\'{\\"es\\":\\"—\\",\\"en\\":\\"—\\"}\'::jsonb", "note": "null", "removed_at"', '"exporta": "vehiculos_servicios_propios", "fusion": "mover", "set": { "what": "\'{\\"es\\":\\"—\\",\\"en\\":\\"—\\"}\'::jsonb", "removed_at"'], // «Lo hice yo» conserva la nota al borrar la cuenta
  [G, MAPA, '"exporta": "vehiculos_recordatorios", ', ''], // los recordatorios no se exportan
  [G, MAPA, '"exporta": "vehiculos_millaje", "fusion": "mover"', '"exporta": "vehiculos_millaje", "fusion": "no"'], // el odómetro no se mueve al fusionar
  // (8) Revisión de D: la corrección del dueño, el orden de los candados y la 0503
  [G, VH, "      await c.query(`update vehicle_odometer set removed_at = now() where vehicle_id = $1::uuid and user_id = $2 and removed_at is null and miles > $3`, [id, userId, v.mi]);\n", ''], // la lectura del dedazo sigue mandando
  [G, VH, 'and user_id = $2 and removed_at is null and miles > $3`, [id, userId, v.mi]);', 'and user_id = $2 and miles > $3`, [id, userId, v.mi]);'], // otro update del odómetro (sin la forma exacta)
  [G, VH, 'select miles, at from vehicle_odometer where vehicle_id = $1::uuid and user_id = $2 and removed_at is null order by miles desc', 'select miles, at from vehicle_odometer where vehicle_id = $1::uuid and user_id = $2 order by miles desc'], // la retirada sigue contando
  [G, VH, '      await candado(k, quien.userId);\n', ''], // el millaje de la persona sin su candado
  [G, VH, '    await candado(k, duena);\n', ''], // el millaje del taller sin el candado de la persona
  ['migracionGrandeSinBloqueo', 'packages/db/migrations/0503_auto_d_vehiculos.sql', '-- Casa rodante (r) y tráiler (t).\n', 'alter table operations add column if not exists x_prueba uuid;\n-- Casa rodante (r) y tráiler (t).\n'], // el candado de operations al principio
  ['migracionGrandeSinBloqueo', 'packages/db/migrations/0503_auto_d_vehiculos.sql', 'select tolatino_privilegios();\ncommit;', 'update businesses set updated_at = now() where false;\nselect tolatino_privilegios();\ncommit;'], // algo que espera detrás del candado
  [G, VH, 'export const MAX_VEHICULOS = 10;', '// el tope\nexport const MAX_VEHICULOS = 10;', false], // control: un comentario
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
