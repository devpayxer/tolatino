// Prueba al revés de equipoUnaSolaPuerta (23 dic, Equipo E-1; guardianes/fragmentos/equipo-una-sola-puerta.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/equipo-una-puerta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'equipoUnaSolaPuerta', L = 'apps/web/lib/', M = 'packages/db/migrations/1240_equipo_hoy.sql', V = 'packages/db/migrations/1353_equipo_hoy_con_cuenta_activa.sql'; // la vista vigente es la 1353; la función, la 1240
const SOLA = 'por su cuenta: se usa equipo_hoy', CASA = 'pregunta si alguien es del negocio', VIVA = 'equipo_hoy: activa, con cuenta';
// [archivo, texto (una vez; null = archivo nuevo), defecto, mensaje que tiene que salir]
const casos = [
  [V, ' and m.panel_off_at is null', '', VIVA],
  [V, ' and m.leaving is null', '', VIVA],
  [V, "m.status = 'active' and ", '', VIVA],
  [V, " and b.status <> 'merged'", '', VIVA],
  [V, "then array['all']::text[] when", "then coalesce(m.panel_access, '{}') when", 'la dueña, todo'],
  [V, " when m.kind = 'renter' then partes_de_renta(m.panel_access)", '', 'quien renta un espacio abre'],
  [V, "case when x = 'ord' then 'own' else x end", 'x', 'las partes de quien renta'],
  [V, "where k = 'own'", "where k in ('own', 'cat')", 'las partes de quien renta'],
  [V, " and cuenta_estado(u.status, u.status_until) in ('active', 'muted')", '', VIVA],
  [M, " and e.partes && (p_partes || 'all'::text)", '', 'alguna de esas partes'],
  [L + 'panel.ts', 'm.kind, m.partes\n       from equipo_hoy m', 'm.kind, m.panel_access as partes\n       from business_members m', SOLA],
  [L + 'soporte.ts', "select 1 from equipo_hoy e where e.business_id = c.business_id", "select 1 from business_members e where e.business_id = c.business_id", 'los casos del negocio'],
  [L + 'mensajes.ts', "select 1 where equipo_hoy_puede($1, $2::uuid, array['msg'])", "select 1 from business_members where business_id = $1 and user_id = $2 and status = 'active'", CASA],
  ['apps/web/lib/zz-equipo.ts', null, "export const q = `select 1 from business_members m where m.business_id = $1 and m.user_id = $2 and m.status = 'active' order by (m.kind = 'owner') desc`;\n", CASA],
  ['apps/web/lib/zz-equipo.ts', null, "export const q = `select user_id from business_members where business_id = $1 and 'ord' = any(panel_access)`;\n", SOLA],
  ['packages/db/migrations/9998_zz.sql', null, "create or replace function zz(p uuid) returns boolean language sql as $$ select exists (select 1 from business_members m where m.user_id = p and m.panel_access && array['ord']) $$;\n", 'una función nueva lee panel_access'],
  [L + 'puerta.ts', "from equipo_hoy m join events e on e.business_id = m.business_id\n          where m.user_id = $1 and m.partes && array['all', 'evt']::text[]", "from business_members m join events e on e.business_id = m.business_id\n          where m.user_id = $1 and m.status = 'active' and m.panel_access && array['all', 'evt']::text[]", SOLA],
  ['apps/web/app/api/puerta/vivo/route.ts', "select equipo_hoy_puede($1, $2::uuid, '{evt}') and cuenta_entra($2::uuid) as si", "select $1 <> '' and cuenta_entra($2::uuid) as si", 'el Monitor de la puerta en vivo'],
  ['apps/web/app/api/puerta/vivo/route.ts', 'if (parte === null) pronto();', '', 'cuando cambia el equipo'],
  ['apps/web/app/api/puerta/vivo/route.ts', 'if (await mira()) try { ctl', 'if (!cerrado) try { ctl', 'en cada latido'],
  ['apps/web/app/api/puerta/vivo/route.ts', 'if (!si) {', 'if (false) {', 'en cada latido'],
  ['packages/db/migrations/1245_quitar_sin_dejar_citas.sql', "p_parte <> 'equipo' and not exists", 'not exists', 'el cambio de equipo se avisa siempre'],
  [L + 'llamada.ts', "equipo_hoy_puede(s.business_id, $2::uuid, array['ord', 'dlv']) as neg", 'true as neg', 'la llamada de un envío'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null) { const n = orig.split(a).length - 1; if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; } }
  let l = [];
  try { fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b)); if (a === null) execSync(`git add -N ${f}`, { cwd: R });
    execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); }
  finally { if (a === null) { try { execSync(`git reset -q -- ${f}`, { cwd: R }); } catch { /* sin nada que soltar */ } fs.rmSync(ruta, { force: true }); } else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
