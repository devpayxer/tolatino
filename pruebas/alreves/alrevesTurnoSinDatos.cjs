// Prueba al revés de turnoSinDatos (23 dic · Iglesias, Ig-6): se mete cada defecto, el guardián debe fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'turnoSinDatos', M = 'packages/db/migrations/', M1 = M + '1025_turnos_de_ayuda.sql', M2 = M + '1026_turnos_de_ayuda_funciones.sql', M3 = M + '1027_avisos_de_turno.sql', L = 'apps/web/lib/turnos.ts', C = 'apps/web/lib/turnos-comun.ts', X = 'apps/web/lib/datos/exportar.ts', PT = 'apps/web/app/panel/[id]/turnos/PanelDeTurnos.tsx';
const casos = [
  [M1, '  status text not null default \'vivo\'', '  phone text,\n  status text not null default \'vivo\'', 'el turno guarda un teléfono'],
  [M1, "and nick !~ '[0-9@/:]'", '', 'la base acepta un teléfono como apodo'],
  [C, "/^\\p{L}[\\p{L}\\p{M} .'’-]{1,19}$/u", '/^.{2,20}$/u', 'la app acepta un teléfono como apodo'],
  [M3, '"es":"Tu turno cambió"', '"es":"Tu turno en {negocio} cambió"', 'el aviso dice el lugar'],
  [M3, "('turno_hora', 'tx', 'cit', false, 'nunca', true, true,", "('turno_hora', 'tx', 'cit', true, 'sin_push', true, true,", 'el aviso sale por SMS'],
  [M3, 'push_private and not sms and', 'not sms and', 'el equipo puede quitarle lo privado'],
  [L, '"turno_cambio", {}, { href: "/cuenta/turnos", sinSms: true }', '"turno_cambio", {}, { href: "/cuenta/turnos", sinSms: true, ref: ["turno", a.turno] }', 'el aviso lleva el turno'],
  [L, 'console.error(`[turnos] ${que}: ${', 'console.error(e, `[turnos] ${que}: ${', 'el registro lleva el error entero'],
  ['apps/web/lib/avisos.ts', 'if (tpl.startsWith("turno_")) { console', 'if (tpl.startsWith("tturno_")) { console', 'un aviso de turno que falla deja la persona en el registro'],
  ['apps/web/lib/avisos.ts', '${tpl}: el push no se encoló', '${tpl} ${id}: el push no se encoló', 'el push de un turno que no se encola deja el número del aviso en el registro'],
  [L, 'negocio, "apuntar", {})', 'negocio, "apuntar", { apodo })', 'la auditoría lleva el apodo'],
  [M2, "exception when unique_violation then return 'otro';", "exception when no_data_found then return 'otro';", 'el choque del índice sale con su detalle'],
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
