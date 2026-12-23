// Prueba al revés de velorioConPermiso (Ig-7, 23 dic; guardianes/fragmentos/velorio-con-permiso.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-velorio.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'velorioConPermiso';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "    if p.notice_id is null then raise exception", "    if false then raise exception", "sin el permiso de la familia anotado"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "    if ult is null or ult < hoy then raise exception", "    if ult is null then raise exception", "una fecha de hoy en adelante"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  if not m and new.status <> 'cancelled' and not (velorio_publicador(new.business_id) and", "  if not m and tg_op = 'INSERT' and not (velorio_publicador(new.business_id) and", "crear y cambiar un aviso exigen"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  if not (velorio_publicador(n.business_id) and flag", "  if not (true and flag", "tocar una fecha exige"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "l.kind = lower(c.state) || '_funeraria' and l.status = 'valid'", "l.kind like '%_funeraria' and l.status = 'valid'", "la licencia de su estado"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", " and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now())))", ")", "una licencia vencida"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "coalesce((select st.verified from business_stats_cache st where st.business_id = b.id), false)", "true", "su sello de verificada"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "if new.photo_id is not null and not coalesce(p.photo_ok, false) then", "if false then", "la foto pide la casilla"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "if new.search_on and not coalesce(p.search_ok, false) then", "if false then", "los buscadores piden la casilla"],
  ["packages/db/migrations/1029_iglesias_aviso_de_velorio.sql", "  search_ok     boolean not null default false,", "  search_ok     boolean not null default true,", "nacen en no"],
  ["packages/db/migrations/1030_iglesias_velorio_funciones.sql", "velorio_publicador(w.business_id) and flag_en_ciudad('iglesias_velorio', w.city_id))\n", "true)\n", "lo visible mira en vivo"],
  ["packages/db/migrations/1031_iglesias_velorio_cola.sql", "('iglesias_velorio', false, true,", "('iglesias_velorio', true, true,", "nace apagado"],
  ["apps/web/app/panel/acciones-velorio.ts", "await accesoPanel(negocio, \"cat\")", "await accesoPanel(negocio)", "exige mismo sitio y acceso"],
  ["apps/web/lib/velorio.ts", "txAcceso({ negocio: neg.id }", "txAcceso({ sistema: \"panel\" }", "declara al negocio"],
  ["apps/web/lib/velorio.ts", "JSON.stringify({ negocio: neg.id, estado: st?.s, version: st?.v })", "JSON.stringify(p)", "solo ids y estados"],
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
