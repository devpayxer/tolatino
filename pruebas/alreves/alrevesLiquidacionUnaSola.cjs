// 24 dic (1372) · Prueba al revés de liquidacionUnaSola: se deshace cada regla y el guardián tiene que fallar; se restaura.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'liquidacionUnaSola', U = require('../lib/ultima-fn.cjs').archivoUltimaFn, MT = U('evt_tramo_calc'), ML = U('evt_liq_calc'), M = 'packages/db/migrations/1372_liquidacion_por_dueno_un_solo_cuerpo.sql';
let bien = 0, total = 0;
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 }); return [false, '']; } catch (e) { const s = `${e.stdout ?? ''}${e.stderr ?? ''}`; return [s.includes(`[${G}]`), s]; } };
const casos = [
  [ML, 'select * from evt_tramo_calc(fid, null::bigint)', 'select * from evt_tramo_calc(fid, 0::bigint)', 'vuelve a tener su propia cuenta'],
  [MT, "= fid and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)\n  ), viva", '= fid\n  ), viva', 'cuenta ventas de otro'],
  [MT, " and d.status = 'cancelled' and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo))", " and d.status = 'cancelled')", 'cuenta ventas de otro'],
  [MT, 'not v.keep_transfer and v.lines_of is null', 'v.lines_of is null', "que paga To'Latino"],
  [MT, "d where d.id = fid and d.status = 'cancelled') as cx", "d join events e on e.id = d.event_id where d.id = fid and e.status = 'cancelled') as cx", 'cuenta la fecha cancelada'],
  [MT, 'evt_tramo_calc(fid bigint, p_tramo bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,\n                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)\nlanguage sql stable security definer', 'evt_tramo_calc(fid bigint, p_tramo bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,\n                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)\nlanguage sql stable', 'evt_tramo_calc: sin security definer'],
  [ML, 'evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,\n                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)\nlanguage sql stable security definer', 'evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,\n                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)\nlanguage sql stable', 'evt_liq_calc: sin security definer'],
  [M, 'revoke execute on function evt_liq_calc(bigint), evt_tramo_calc(bigint, bigint) from public;\n', '', 'cualquiera puede llamar'],
  [MT, 'sum(greatest(0, amt - dev - lost2 - fee2))', 'sum(greatest(0, amt - dev - fee2))', 'el neto no es el bruto'],
  ['apps/web/lib/frenar.ts', '(evt_tramo_calc(s.event_date_id, s.tramo)).base', '(evt_liq_calc(s.event_date_id)).base', 'la app pregunta por evt_tramo_calc'],
  ['apps/web/lib/frenar.ts', "s.tramo = evt_tramo(o.business_id, o.sent_at) and s.status in ('paid', 'reversed')", "s.status in ('paid', 'reversed')", 'esconde las ventas del otro'],
];
for (const [f, a, b, texto] of casos) {
  total++; const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar tiene que estar una vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b)); let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const va = r[0] && r[1].includes(texto); if (va) bien++; console.log(`  ${va ? '✓' : '✗'} ${G} al revés (${a.trim().slice(0, 60)})`);
}
{ // una migración nueva que la define otra vez
  total++; const ruta = path.join(R, 'packages/db/migrations/9998_alreves.sql'); fs.writeFileSync(ruta, 'create or replace function evt_liq_calc(fid bigint) returns int language sql as $$ select 1 $$;\n');
  let r; try { execSync('git add -N packages/db/migrations/9998_alreves.sql', { cwd: R, stdio: 'pipe' }); r = correr(); } finally { execSync('git rm -q --cached -f packages/db/migrations/9998_alreves.sql', { cwd: R, stdio: 'pipe' }); fs.rmSync(ruta, { force: true }); }
  const va = r[0] && /ya no se define/.test(r[1]); if (va) bien++; console.log(`  ${va ? '✓' : '✗'} ${G} al revés (una migración nueva la define otra vez)`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
