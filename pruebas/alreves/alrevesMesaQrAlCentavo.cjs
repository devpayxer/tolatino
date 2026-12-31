// Prueba al revés del guardián mesaQrAlCentavo (31 dic, C-11b: el QR de la mesa).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mesaQrAlCentavo';
const { archivoUltimaFn: U } = require('../lib/ultima-fn.cjs');
const L = 'apps/web/lib/', C = L + 'mesa-qr.ts', K = L + 'mesa-qr-cobro.ts', P = L + 'mesa-qr-panel.ts', E = L + 'mesa-qr-equipo.ts', A = 'apps/web/app/panel/acciones-mesa-qr.ts', Y = 'apps/web/app/(app)/mesa-qr/acciones.ts', M = 'packages/db/migrations/1490_mesa_qr_base.sql';
const casos = [
  ['apps/web/lib/mesa-qr-panel.ts', 'case when $2::boolean then null else m.codigo end as codigo', 'm.codigo'],
  ['apps/web/lib/mesa-qr-panel.ts', 'if (soloLectura()) return', 'if (false) return'],
  [U('mesa_pagos_antes'), 'if new.monto_cents > s.falta then raise', 'if false then raise'],
  [U('mesa_pagos_antes'), 'where id = new.cuenta_id for update;\n  if c.estado is null', 'where id = new.cuenta_id;\n  if c.estado is null'],
  [U('mesa_pagos_antes'), ' - ya_fee', ''],
  [U('mesa_pagos_antes'), ' - ya_tax', ''],
  [U('mesa_pagos_antes'), " and p.status = 'captured' and p.amount_cents = new.monto_cents + new.tip_cents", ''],
  [U('mesa_suma'), "g.estado in ('en_camino', 'pagado') and (p_persona", "g.estado in ('pagado') and (p_persona"],
  [U('mesa_suma'), "l.quitada_at is null and r.estado in ('aceptada', 'preparando', 'servida') and (p_persona", "l.quitada_at is null and (p_persona"],
  [U('mesa_lineas_antes'), 'new.tax_pct := t;', ''],
  [U('mesa_lineas_antes'), 'if r.created_at <> now() or r.user_id', 'if r.user_id'],
  [U('mesa_lineas_antes'), "if new.quitada_porque is null or", 'if'],
  [U('mesa_rondas_antes'), "then 'aceptada' else 'nueva' end", "then 'aceptada' else 'aceptada' end"],
  [U('mesa_rondas_antes'), " or new.estado <> 'cancelada') then raise", ') then raise'],
  [U('mesa_cuentas_antes'), "if new.estado = 'pagada' and not (s.total > 0 and (s.falta = 0 or s.pagado > 0 and s.falta < 50)) then raise", 'if false then raise'],
  [U('mesa_lineas_antes'), 'and s.pagado > 0 and s.total - old.total_cents', 'and false and s.total - old.total_cents'],
  [U('mesa_entrar'), 'if mesa_debe(p_persona, m.business_id) is not null then raise', 'if false then raise'],
  [U('mesa_recibe'), ' and a.pausa_equipo is null', ''],
  [M, "like 'sistema:%', false) or exists (select 1 from mesa_rondas r where r.id = mesa_datos.ronda_id and (coalesce(", "like 'sistema:%', false) or acceso_ve_todo() or exists (select 1 from mesa_rondas r where r.id = mesa_datos.ronda_id and (coalesce("],
  [M, "case when t = 'mesa_personas' then 'false' else suya || ' or ' || mia end", "suya || ' or ' || mia"],
  [M, 'create unique index if not exists mesa_cuentas_abierta_uq', 'create index if not exists mesa_cuentas_abierta_uq'],
  [M, "('comida.mesa_qr', false,", "('comida.mesa_qr', true,"],
  [C, 'const v = montoVisto({ total: x.visto }, { total: a.total });', 'const v = montoVisto({ total: a.total }, { total: a.total });'],
  [C, ' || it.edad > 0 || it.alc', ''],
  [C, 'R.filter((r) => r.mia)', 'R'],
  [L + 'mesa-qr-lee.ts', ' and ($2::uuid is null or r.user_id = $2::uuid)', ''],
  [K, 'montoVisto({ total: x.visto }, { total: monto })', 'montoVisto({ total: monto }, { total: monto })'],
  [K, 'leerCuenta(c, x.cuenta, true)', 'leerCuenta(c, x.cuenta)'],
  [K, 'await CF.devolverSinAplicar(a, pi,', 'await Promise.resolve([a, pi],'],
  [K, ' || g.sub + g.tax + g.tip !== a.monto', ''],
  [K, "  await tanda(\"decir\", decirRonda);", "  await tanda(\"decir\", (id) => pagarMesa(id, {} as PagoIn));"],
  [K, "and business_id = $2 and kind = 'dine_in'", "and $2::text is not null and kind = 'dine_in'"],
  [L + 'barrido.ts', '.barrerMesas()', '.barrerNada()'],
  [P, 'q.biz === negocio, como', 'true, como'],
  [P, 'and q.business_id = $2 and l.quitada_at', 'and l.quitada_at'],
  [E, "mesa_nombre(q.mesa_id) as mesa", "(select m.codigo from salon_mesas m where m.id = q.mesa_id) as mesa"],
  [E, 'if (await esSuPersona(c, s.id, p.u)) return SUYO', 'void p'],
  [E, "      await auditar(c, { actor: s.id, action: \"mesa.perdonar\"", "      await Promise.resolve({ actor: s.id, action: \"mesa.perdonar\""],
  [A, 'entrar(id, "pay")', 'entrar(id, "ord")'],
  [A, 'if (!(await mismoOrigen())) return null; ', ''],
  [Y, 'const u = await quien(); if (!u) return NO;\n  return cancelarRonda(u.id', 'const u = { id: "" };\n  return cancelarRonda(u.id'],
];
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replaceAll(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
