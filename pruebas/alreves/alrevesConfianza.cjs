// Prueba al revés de tapadoEnLaPuerta, selloUnCamino y lecturaDelEquipoAnotada (23 dic, S-53, S-54 y S-55): un defecto por regla; el guardián tiene que fallar
// con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/tapar-formas.cjs y sello-lecturas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, T = 'tapadoEnLaPuerta', S = 'selloUnCamino', L = 'lecturaDelEquipoAnotada', LIB = 'apps/web/lib', AD = 'apps/web/app/admin', DM = 'packages/db/migrations';
const M0 = `${DM}/1220_tapado_en_la_base.sql`, M1 = `${DM}/1221_sello_un_solo_camino.sql`, M2 = `${DM}/1222_lecturas_del_equipo.sql`, AC = `${AD}/acciones-colas.ts`;
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [T, `${LIB}/compa/modelo.ts`, 'taparDato(', 'String(', 'no pasa entero por taparDato', true],
  [T, `${LIB}/reportar-contenido.ts`, 'tapar(', 'String(', 'guarda la nota de un reporte sin tapar()', true],
  [T, M0, 'seguro social|social security|', 'xx|', 'ya no mira las formas claras', true],
  [T, `${LIB}/compa/tapar.ts`, "export const TAPADO = \"[tapado]\"", "export const TAPADO = \"[tapado]\"; const ROTO = (", 'no pude probar tapar()'],
  [S, AC, 'if (accion === "aprobar" && !(marcas.existe && marcas.representa && marcas.coincide)) return', 'if (accion === "aprobar" && !marcas.existe) return', 'no exige las tres comprobaciones'],
  [S, AC, 'if (st?.plan !== "pro") return', 'if (!st) return', 'siga en Pro'],
  [S, AC, "where id = $1::bigint and status = 'review'`", 'where id = $1::bigint`', 'ya no está en revisión'],
  [S, AC, 'if (!viva.rowCount) return', 'if (false) return', 'aunque la solicitud'],
  [S, `${AD}/acciones-negocios.ts`, 'update business_stats_cache set verified = false,', 'update business_stats_cache set verified = true,', 'en más de un lugar'],
  [S, M1, "'tolatino_app' in (session_user, current_user) and new.verified", 'false and new.verified', 'sin su solicitud aprobada'],
  [S, M1, "'tolatino_app' in (session_user, current_user) and new.status = 'ok'", "false and new.status = 'ok'", 'sin las tres comprobaciones'],
  [L, `${LIB}/admin-usuarios.ts`, '  await anotarLectura(s, "user", u.id, u.city_id);\n', '', 'abrir la ficha de una persona'],
  [L, `${LIB}/soporte-equipo.ts`, '  await anotarLectura(s, "support_case", c.num, c.ciudad);\n', '', 'abrir un caso de Soporte'],
  [L, `${LIB}/admin-colas.ts`, 'await anotarLectura(s, "case", q.id, q.city_id);', 'void anotarLectura(s, "case", q.id, q.city_id);', 'abrir un caso de las colas'],
  [L, `${LIB}/lecturas-equipo.ts`, '[s.id, cosa, id, ciudad]);', '[s.id, cosa, id, ciudad]).catch(() => undefined);', 'no se traga el error'],
  [L, M2, " and old.at < now() - make_interval(months => cfg_int('retener_lecturas_meses')) then return old", ' then return old', 'solo inserción'],
  [L, M2, '  perform pg_advisory_xact_lock(', '  -- perform pg_advisory_xact_lock(', 'sin tomar antes su candado'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
