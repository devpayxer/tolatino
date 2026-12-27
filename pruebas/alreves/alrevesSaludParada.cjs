// Prueba al revés de saludParada (24 dic, Doctores · DO-3; guardianes/fragmentos/salud-parada.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-parada.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludParada', L = 'apps/web/lib/salud-parada.ts', AC = 'apps/web/app/admin/acciones-negocios.ts', M = 'packages/db/migrations/1087_doctores_parada.sql', C = 'apps/web/app/(app)/cita/[num]/';
const PASO = 'suspender por licencia o seguridad: con su permiso', AVISO = 'el aviso sale primero a quien va antes', NADA = 'el aviso no dice el motivo', LLAMA = 'decir que ya se le habló';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [AC, 'if (x?.cat !== "NEG-SALUD") return', 'if (!x) return', PASO],
  [AC, 'n = await P.pararCitas(c, b.id, s.id);', 'n = 0;', PASO],
  [AC, 'action: "negocio.suspender_seguridad"', 'action: "negocio.suspender_otro"', PASO],
  ['apps/web/lib/negocio-se-fue.ts', 'const TANDA = 200;', 'const TANDA = 200; export const x9 = (pararCitas: (n: number) => void) => pararCitas(1);', 'solo la suspensión por licencia o seguridad cancela'],
  [L, "in ('', 'seg', 'road')", "in ('', 'seg', 'road', 'in')", 'no se cancela la cita que se está atendiendo'],
  [L, "coalesce(o.duration_min, 30)) > now()`", "coalesce(o.duration_min, 30)) > now() - interval '9 days'`", 'no se cancela la cita que se está atendiendo'],
  [L, "cancelled_by = 'admin', cancelled_at", "cancelled_by = 'user', cancelled_at", "la cancela To'Latino"],
  [L, 'order by o.scheduled_at, o.id limit 200', 'order by o.id limit 200', AVISO],
  [L, '=== false) throw new Error("el aviso', '=== undefined) throw new Error("el aviso', AVISO],
  [M, 'Ábrela para ver qué sigue.', 'El consultorio fue suspendido.', NADA],
  [M, "'crit', null, true,", "'tx', 'cit', true,", NADA],
  [M, 'new.safety_stop_at := null;', 'new.updated_at := now();', 'la marca se quita'],
  [L, "where id = $1 and safety_stop_at is not null and status = 'suspended' for no key update", 'where id = $1 for no key update', 'el barrido solo cancela'],
  [L, "to_char(o.scheduled_at at time zone ci.timezone, 'FMHH12:MI AM') as hora", "o.details->'svc'->>'es' as hora", 'Colas enseña el nombre y la hora'],
  [AC, 'if (await esSuNegocio(c, s.id, q.biz)) return E2("Este negocio es tuyo: lo', 'if (false) return E2("Este negocio es tuyo: lo', LLAMA],
  [AC, 'action: "cita.parada_llamada"', 'action: "otra"', LLAMA],
  [C + 'Estado.tsx', 'E2("Este consultorio no puede atenderte ese día.', 'E2("Este consultorio está suspendido.', 'a la persona no se le dice por qué'],
  [C + 'Estado.tsx', 'c.cxRazon !== "chg" && !urg && !sal?.parada', 'c.cxRazon !== "chg" && !urg', 'a la persona no se le dice por qué'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
