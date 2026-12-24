// Prueba al revés de turnoSoloHoy (23 dic · Iglesias, Ig-6): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'turnoSoloHoy', M = 'packages/db/migrations/', M1 = M + '1025_turnos_de_ayuda.sql', M2 = M + '1026_turnos_de_ayuda_funciones.sql', M3 = M + '1027_avisos_de_turno.sql', L = 'apps/web/lib/turnos.ts', C = 'apps/web/lib/turnos-comun.ts', X = 'apps/web/lib/datos/exportar.ts', PT = 'apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx';
const casos = [
  [M2, 'and t.on_date = hoy_en_ciudad(ciudad) and t.status in', 'and t.status in', 'la lista enseña otros días'],
  [M2, 'and t.on_date = hoy and t.status in', 'and t.status in', '«Llegó» vale para otro día'],
  [M2, 'case when p_lista then m.aid_list else', "case when p_lista then m.aid_list or m.kind = 'owner' else", 'el dueño abre la lista sin el permiso'],
  [M2, "m.status = 'active' and m.panel_off_at is null and b.status", 'b.status', 'quien ya no es del equipo abre la lista'],
  [M2, 'insert into aid_turn_opens (business_id, city_id, user_id, what) values', 'perform 1; -- insert into aid_turn_opens values', 'abrir la lista no se anota'],
  [M2, 'apodo text, cuantos integer, estado text)', 'apodo text, cuantos integer, estado text, persona uuid)', 'la lista dice la persona'],
  [M2, "t.status in ('vivo', 'vencido') and t.created_at", "t.status = 'nadie' and t.created_at", 'apuntar en la puerta con la hora empezada no ocupa lugar'],
  [M2, 'h.hasta)))', 'h.hora + 720)))', 'se apunta en un cupo que ya terminó'],
  [M2, "and now() < aid_inicio(city_id, on_date, at_min) + interval '20 minutes';", ';', 'cancelar un turno pasado lo saca del conteo'],
  [M1, 'add column if not exists aid_list boolean not null default false', 'add column if not exists aid_list boolean not null default true', 'el permiso nace prendido'],
  [M1, "('iglesias.turnos', false, true,", "('iglesias.turnos', true, true,", 'el interruptor nace encendido'],
  [M2, 'hoy date := hoy_en_ciudad(ciudad); quien uuid', 'hoy date := current_date; quien uuid', '«hoy» con la hora del servidor'],
  ['apps/web/lib/admin-negocios.ts', 'import "server-only";', 'import "server-only";\nexport const Q_TURNOS = `select nick from aid_turns`;', 'otro archivo lee la tabla'],
  [L, 'where t.user_id = $1 order by', 'where $1::uuid is not null order by', '«Mis turnos» sin su dueño'],
  [PT, 'Destrúyela al terminar.', 'Gracias.', 'la hoja sin su aviso'],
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
