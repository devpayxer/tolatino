// Prueba al revés de reporteDeNegocio (23 dic, carril Confianza, pieza 1): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al
// final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/reportar-negocio.cjs.
const ENT = require('../lib/entorno.cjs');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'reporteDeNegocio', L = 'apps/web/lib', AD = 'apps/web/app/admin';
const RC = `${L}/reportar-negocio.ts`, AR = `${L}/admin-rep-neg.ts`, CO = `${L}/reportar-negocio-comun.ts`, AC = `${AD}/acciones-colas.ts`, M = 'packages/db/migrations/1223_reportar_negocio_y_propiedad.sql';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [RC, 'const n = tapar(', 'const n = ((x: string) => ({ texto: x }))(', 'no pasa por tapar()'],
  [RC, '    if (x.suyo) return', '    if (false) return', 'no comprueba en orden'],
  [RC, '[LLAVE_REP(kind, id)]', '["una"]', 'no comprueba en orden'],
  [RC, '    if (!lim.ok) return lim;\n    if (x.hoy', '    if (x.hoy', 'no comprueba en orden'],
  [RC, 'es_su_negocio($1::uuid, array[$2::text]) or', '', 'su otra cuenta o su equipo'],
  [RC, " where content_reports.status <> 'open'`", '`', 'reabre solo uno ya cerrado'],
  [RC, "where b.id = $1 and b.status = 'active'`", 'where b.id = $1`', 'no se ve en público'],
  [RC, '    return { ok: true, ya: false };\n', "    await c.query(`update businesses set status = 'hidden' where id = $1`, [t.biz]);\n    return { ok: true, ya: false };\n", 'no oculta nada solo'],
  [AC, 'if (accion === "ocultar" && !s.puede("neg", "retirar")) return', 'if (accion === "ocultar" && !s.puede("colas", "aprobar")) return', 'permiso de retirar negocios'],
  [AC, '[LLAVE_REP(d.k, d.i)]', '["otra"]', 'decidir no va en orden'],
  [AC, '!s.cities.includes(x.ciudad)', '!x.ciudad', 'decidir no va en orden'],
  [AC, 'select distinct cuenta_que_queda(y.reporter_user_id)::text', 'select y.reporter_user_id::text', 'avisa dos veces'],
  [AC, '"biz_rep_oculto", { nombre: r.nombre, motivo: mm }', '"biz_rep_oculto", { nombre: r.nombre, motivo: mm, n: r.rep.length }', 'algo más que el nombre'],
  [AR, 'select reason, note, created_at::text as at', 'select reason, note, reporter_user_id, created_at::text as at', 'enseña quién reportó'],
  [AC, 'if (!h.ok) return h.mensaje;', '', 'caminos distintos'],
  [AC, 'q.business_id, accion !== "ocultar")', 'q.business_id, true)', 'decidir no va en orden'],
  [archivoUltimaFn('caso_partes'), "    when 'property' then", "    when 'propiedad' then", 'de quién es una propiedad reportada'],
  [`${L}/admin-colas.ts`, 'q.business_id && !suyoN && !suyoP ? await datosRepNeg(', 'q.business_id ? await datosRepNeg(', 'quien es del negocio reportado lee'],
  [AC, "r.status = 'open' and r.reporter_user_id = any ((select sus_cuentas(cuenta_que_queda($3::uuid)))::uuid[])", "r.status = 'open' and r.id = 0 and $3 <> ''", 'decidir su propio reporte'],
  [M, "'suplanta', ", '', 'no lo acepta la base'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg} · ${a.trim().slice(0, 50)}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
