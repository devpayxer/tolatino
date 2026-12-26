// Prueba al revés de equipoNoVeTurno (23 dic · Iglesias, Ig-6): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'equipoNoVeTurno', M = 'packages/db/migrations/', M1 = M + '1025_turnos_de_ayuda.sql', M2 = M + '1026_turnos_de_ayuda_funciones.sql', M3 = M + '1027_avisos_de_turno.sql', L = 'apps/web/lib/turnos.ts', C = 'apps/web/lib/turnos-comun.ts', X = 'apps/web/lib/datos/exportar.ts', PT = 'apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx';
const casos = [
  [M1, "create policy acceso on aid_turns to tolatino_app\n  using (coalesce(", "create policy acceso on aid_turns to tolatino_app\n  using ((select acceso_ve_todo()) or coalesce(", 'el equipo lee la tabla'],
  [M2, "s.user_id = p_miembro and s.status = 'active'", 'false', 'el equipo abre la lista del lugar'],
  [X, 'new Set(["aid_turns", "aid_turn_again", ', 'new Set(["aid_turns", ', 'el archivo del equipo dice cuándo puede volver'],
  [X, ', TABLA_FILA, TABLA_ESPERA])', ', TABLA_ESPERA])', 'el archivo del equipo trae la fila de un consultorio'],
  [X, ', TABLA_FILA, TABLA_ESPERA])', ', TABLA_FILA])', 'el archivo del equipo trae la lista de espera de un consultorio'],
  [X, '.filter((q) => !(q.tabla && SOLO_DE_LA_PERSONA.has(q.tabla)))', '', 'el archivo del equipo trae los turnos'],
  [X, "tpl not in ('turno_hora', 'turno_cambio') and `", '`', 'el archivo del equipo trae los avisos'],
  [X, '" and false order by "', '" order by "', 'una consulta de otra forma los deja salir'],
  ['apps/web/lib/admin-notif.ts', " and n.tpl not in ('turno_hora', 'turno_cambio')", '', 'Envíos dice de quién es'],
  ['apps/web/lib/admin-notif.ts', "and n.tpl not in ('turno_hora', 'turno_cambio') and n.created_at > now() - interval '7 days'", "and n.created_at > now() - interval '7 days'", 'las cifras por plantilla cuentan los turnos'],
  ['apps/web/lib/push/admin.ts', "from push_cifras_dia where tpl not in ('turno_hora', 'turno_cambio') and", 'from push_cifras_dia where', 'las cifras de push cuentan los turnos'],
  ['apps/web/lib/push/admin.ts', "from push_deliveries where tpl not in ('turno_hora', 'turno_cambio') and", 'from push_deliveries where', 'el total por proveedor los cuenta'],
  ['apps/web/lib/datos/fusionar.ts', 'await c.query(`select aid_turnos_fusionar($1, $2)`, [o.desde, o.hacia]);', '', 'fusionar deja los turnos'],
  [L, 'from aid_turn_counts where', 'from aid_turns where', 'el Super Admin lee los turnos'],
  ['packages/db/rls.json', '"aid_turns": { "clase": "ayuda", "politica": "turno"', '"aid_turns": { "clase": "ayuda", "politica": "persona"', 'la política de siempre (el equipo entra)'],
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
