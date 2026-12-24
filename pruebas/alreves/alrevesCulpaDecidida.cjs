// Prueba al revés del guardián culpaDecidida (23 dic; docs/diseno/plan/doordash-culpas.md). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'culpaDecidida';
const ST = 'apps/web/lib/drive-staff.ts', D = 'apps/web/lib/drive-dinero.ts', DD = 'apps/web/lib/drive-despacho.ts', M = 'packages/db/migrations/0858_dd_decidido.sql', M2 = 'packages/db/migrations/0861_dd_recogida_segura.sql';
const casos = [
  [ST, "x.status in ('needs_response', 'under_review', 'lost', 'accepted')", "x.status in ('needs_response')", 'con una disputa viva'],
  [ST, 'const d = (await qAcceso<{ uid: string | null; biz: string; disputa: boolean }>({ sistema: "drive" },', 'const d = (await db().query<{ uid: string | null; biz: string; disputa: boolean }>(', 'con una disputa viva'],
  [ST, 'if (await esSuNegocio(db(), s.id, d.biz)) return no(', 'if (false) return no(', 'ni el de su negocio'],
  [ST, '  const k = await puedeCulpa(s, x.entrega);\n  if (!k.ok) return k;\n  // Una hoja', '  // Una hoja', 'devolverCulpaDoorDashStaff: primero permiso'],
  [ST, '  const k = await puedeCulpa(s, x.entrega);\n  if (!k.ok) return k;\n  const r = await creditoDoorDash(', '  const r = await creditoDoorDash(', 'creditoDoorDashStaff: primero permiso'],
  [ST, 'if (!Object.hasOwn(DETALLE_CULPA, String(x.cierre))) return no(', 'if (!x.cierre) return no(', 'solo responde'],
  [ST, 'from drive_deliveries where id = $1::bigint for update`', 'from drive_deliveries where id = $1::bigint`', 'se traban'],
  [ST, 'x.visto.cliente !== v.cliente || ', '', 'compara los montos que vio'],
  [D, 'if (decidido && decidido !== x.cierre) throw', 'if (false) throw', 'el cierre es el que se decidió'],
  [D, 'x.cierre === "culpa_cliente") && extra.retenido > 0) throw', 'x.cierre === "culpa_cliente") && false) throw', 'el cierre es el que se decidió'],
  [D, 'r.cierre === "perdido" ? ["full", "extra"] : ["full"]', '["full"]', 'lo de más que el cliente aceptó'],
  [DD, 'return { no: "ya_recogida" as const };', 'void 0;', 'no se pide otra vez'],
  [DD, '  if (d.status === "cancelled" && d.recogida) { await aSoporteTrasRecoger(entrega); return; }\n', '', 'nunca se cierra solo'],
  [DD, 'for (const x of [...C, ...M])', 'for (const x of [...C])', 'termina lo decidido'],
  [D, 'x.ref.trim().toUpperCase()', 'x.ref.trim()', 'sin distinguir mayúsculas'],
  [D, 'if (ya && (ya.entrega !== x.entrega || ya.n !== n)) return no(', 'if (ya && false) return no(', 'sin distinguir mayúsculas'],
  [ST, '[op])).rowCount) return EN_DISPUTA;', '[op])).rowCount) void 0;', 'la disputa se mira otra vez'],
  [ST, 'if (antes > 0) return no(', 'if (false) return no(', 'una hoja, un monto'],
  [D, '{ hint: "drive_disputa" }', '{ hint: "x" }', 'la disputa se mira en cada intento'],
  [D, 'r.refund = Math.min(r.refund, await quedaPorDevolver(', 'void (await quedaPorDevolver(', 'se pide lo que queda'],
  [DD, 'if (!r?.ok) await avisarAtascada(', 'if (false) await avisarAtascada(', 'el equipo de dinero lo sabe'],
  [M, "old.status <> 'confirmed' or new.status <> 'done'", "new.status <> 'done'", 'lo decidido no cambia'],
  [M, 'd.picked_up_at is null or ', '', 'lo decidido no cambia'],
  [M2, 'drive_estado_orden(new.status) >= 5', "new.status = 'picked_up'", 'cualquier paso posterior'],
  [M2, "elsif new.status = 'cancelled' then", 'elsif false then', 'cualquier paso posterior'],
  [DD, "picked_up_at = coalesce(picked_up_at, case when accepted_at is not null or $2 = 'cancelled' then $9::timestamptz end), ", '', 'la hora de recogida que dice DoorDash'],
  [DD, '    if (recogido) {\n', '    if (false) {\n', 'nunca a otro viaje solo'],
  [M2, 'after insert on drive_events', 'after update on drive_events', 'aunque llegue después de'],
  [M2, ' or d.picked_up_at is not null)) then', ')) then', 'otro repartidor no toma'],
  ['apps/web/lib/repartidor-ofertas.ts', 'D.driveRecogido(c, o.id)', 'D.driveVivo(c, o.id)', 'no se asigna, no se ofrece'],
  ['apps/web/lib/repartidor-auto.ts', ' or dd.picked_up_at is not null)', ')', 'la oferta sola no sale'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
