// Prueba al revés del guardián garantiaDeMesa (24 dic, C-11a). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'garantiaDeMesa';
const L = 'apps/web/lib/mesa-garantia.ts', RS = 'apps/web/lib/reservas.ts', Q = 'packages/db/migrations/1281_mesa_garantia.sql', AP = 'apps/web/app/panel/acciones-reservas.ts', AT = 'apps/web/app/admin/acciones-tx.ts';
const casos = [
  [Q, "'mesa_garantia', false, true,", "'mesa_garantia', true, true,", 'nace apagada'],
  [L, 'if (!g.on || !(await garantiaEncendida(c, negocio))) return null;', 'if (!g.on) return null;', 'una sola función dice'],
  [L, "status = 'active' for share`", "status = 'active'`", 'se guarda sin tomarla'],
  [L, 'GARANTIA_TOPE = 2500;', 'GARANTIA_TOPE = 10000;', 'el tope es de $25'],
  [L, 'if (!a || a.visto !== p.monto || a.cxH !== p.cxH) return falta(', 'if (!a || a.visto !== p.monto) return falta(', 'el monto y el plazo que se leyeron'],
  [L, "where user_id = $1::uuid and stripe_pm_id = $2 and status = 'active' for share`, [userId, a.pm]", "where $1::uuid is not null and stripe_pm_id = $2 and status = 'active'`, [userId, a.pm]", 'una tarjeta activa de esa persona'],
  [RS, '      if (tarjeta && !tarjeta.ok) return tarjeta;\n', '', 'antes de guardar la mesa'],
  [Q, "interval '48 hours' then", "interval '30 days' then", 'solo debe quien no llegó'],
  [Q, 'if new.amount_cents > old.amount_cents then raise exception', 'if false then raise exception', 'el monto nunca sube'],
  [Q, ' or new.notice_owed is not null) then', ') then', 'ni sin que su aviso haya salido'],
  [L, '  if (!ok) return false;\n', '', 'desde que el aviso salió'],
  [L, '    if (!g?.toca) return null;\n', '    if (!g) return null;\n', 'con todo tomado'],
  [L, "case when forgiven_at is null then 'charged' else 'owed_back' end", "'charged'", 'se debe entero'],
  [L, '? "due" : "failed";', '? "due" : "due";', 'un no del banco termina ahí'],
  ['apps/web/lib/barrido.ts', '["garantiasMesa", async', '["garantiasMesaX", async', 'lo termina el barrido'],
  [L, '    if (x.fallo) return;', '', 'no se repite sola'],
  [Q, "if not flag_en_ciudad('mesa_garantia', g.city_id) then", 'if false then', 'nadie llega a deber'],
  [L, '    if (!deCobros && g.st === "charged") return SOLO_COBROS;\n', '', 'es de Cobros'],
  [L, 'puedeCobrarNuevo({ negocio: g.negocio }, c)', 'puedeCobrarNuevo({ negocio: g.negocio, persona: g.uid }, c)', 'con todo tomado'],
  [L, 'await tomar(c, "negocio", [negocio, numero])', 'await tomar(c, "equipo", [numero, []])', 'perdona solo lo suyo'],
  [L, 'tarjeta: deQuien === "cliente" ? (', 'tarjeta: deQuien ? (', 'nunca ve la tarjeta'],
  [L, 'if (await esSuNegocio(c, s.id, g.negocio)) return', 'if (false) return', 'nunca sobre lo suyo'],
  [AT, 'if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide cobros."', 'if (!s) return { ok: false, mensaje: E2("Tu rol no decide cobros."', 'decidir pide su permiso'],
  [RS, 'if (cargo !== null && visto !== cargo) return no(', 'if (false) return no(', 'el monto que el cliente leyó'],
  ['apps/web/lib/tarjeta-depende.ts', "m.pm = $2 and m.status in ('active', 'due', 'disputed', 'charging')", "m.pm = $2 and m.status in ('active')", 'no se quita mientras tanto'],
  [L, '  n += await alertasDeDisputa(B);\n', '', 'avisa al equipo antes'],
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
