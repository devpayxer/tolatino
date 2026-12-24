// Prueba al revés de turnoSeBorra (23 dic · Iglesias, Ig-6): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'turnoSeBorra', M = 'packages/db/migrations/', M1 = M + '1025_turnos_de_ayuda.sql', M2 = M + '1026_turnos_de_ayuda_funciones.sql', M3 = M + '1027_avisos_de_turno.sql', L = 'apps/web/lib/turnos.ts', C = 'apps/web/lib/turnos-comun.ts', X = 'apps/web/lib/datos/exportar.ts', PT = 'apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx';
const casos = [
  [M1, 'check (purge_at = on_date + 7)', 'check (purge_at >= on_date + 7)', 'se puede guardar más de 7 días'],
  [M2, 'delete from aid_turns t where t.purge_at <= hoy_en_ciudad(t.city_id)', 'update aid_turns t set nick = nick where false', 'el barrido no borra'],
  [M2, "perform aid_avisos_fuera(null, now() - interval '7 days');", '', 'los avisos se quedan'],
  [M2, 'delete from push_outbox where notification_id = any (v);', '', 'la cola de envío se queda'],
  [M2, 'delete from aid_turns where user_id = new.id;', '', 'borrar la cuenta deja los turnos'],
  [M2, "or (new.status in ('deleted_pending', 'deleted') and old.status is distinct from new.status)", '', 'si lo pide el equipo, los turnos se quedan'],
  [M2, 'case when count(*) >= 5 then count(*)::integer end', 'count(*)::integer', 'se guarda cuántos cuando son 1 a 4'],
  ['packages/db/migrations/1358_aviso_no_llego_se_va.sql', "old.tpl in ('turno_hora', 'turno_cambio') and ", '', 'se puede borrar cualquier entrega'],
  ['apps/web/lib/barrido.ts', '(await import("./turnos")).barrerTurnos()', '0', 'el barrido no lo corre'],
  [X, 'turnos_de_ayuda|ayuda_puedes_volver', 'nada', 'queda anotado cuántos turnos traía su archivo'],
  ['docs/legal/us/privacidad.es.md', 'se borran a los 35 días', 'se guardan un tiempo', 'privacidad no dice las copias'],
];
let malos = 0;
for (const [f, de, a, que] of casos) {
  const p = path.join(R, f), antes = fs.readFileSync(p, 'utf8');
  if (!antes.includes(de)) { malos++; console.log(`✗ ${que}: no encuentro el trozo en ${f}`); continue; }
  let fallo = false;
  try {
    fs.writeFileSync(p, antes.replace(de, () => a));
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { fallo = String(e.stdout).includes(G) || String(e.stderr).includes(G); }
  } finally { fs.writeFileSync(p, antes); }
  if (!fallo) malos++; console.log(`${fallo ? '✓' : '✗'} ${que}`);
}
console.log(malos ? `${malos} mal` : `${G}: los ${casos.length} defectos los caza`); process.exit(malos ? 1 : 0);
