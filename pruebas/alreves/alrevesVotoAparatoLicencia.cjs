// Prueba al revés de unVotoPorAparato y licenciaSeVuelveAComprobar (24 dic, 1236): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/encuesta-un-voto.cjs y pruebas/e2e/licencia-recomprobar.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, A = 'unVotoPorAparato', L = 'licenciaSeVuelveAComprobar', LIB = 'apps/web/lib', AD = 'apps/web/app/admin', AP = 'apps/web/app/(app)';
const V = `${LIB}/voto-aparato.ts`, H = `${LIB}/comunidad-hilo.ts`, N = `${LIB}/novedades.ts`, M = 'packages/db/migrations/1236_licencia_se_vuelve_a_comprobar.sql', CO = `${LIB}/licencias-comun.ts`;
// [guardián, archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [A, V, ' and pts_mismo_dispositivo(${yo}, ${otra}, ${dev}))`', ')`', 'regla de los puntos'],
  [A, V, '[`encuesta:${donde}:${post}`]', '[`encuesta:${Math.random()}`]', 'ya no es de su encuesta'],
  [A, H, '    await candadoEncuesta(c, "comunidad", id);\n', '', 'sin el candado'],
  [A, N, '    await candadoEncuesta(c, "novedad", id);\n', '', 'sin el candado'],
  [A, H, 'if (!v.aparato) {', 'if (!v.mio) {', 'aunque ya se votó'],
  [A, N, 'if (v.aparato) return no(YA_VOTO_APARATO.es, YA_VOTO_APARATO.en);', '', 'aunque ya se votó'],
  [A, H, 'no(YA_VOTO_APARATO.es, YA_VOTO_APARATO.en)', 'no("", "")', 'no se le dice por qué'],
  [A, `${LIB}/comunidad.ts`, 'const ver = mio != null || cerrada, n', 'const ver = mio != null || cerrada || aparato, n', 'salen antes de votar'],
  [A, N, 'n: x.poll_mine != null ? x.poll_n[i] ?? 0 : 0', 'n: x.poll_n[i] ?? 0', 'salen antes de votar'],
  [L, `${LIB}/ninos.ts`, "case when recomprobar then 'review' else 'expired' end", "'expired'", 'la guardería dice que venció'],
  [A, `${AP}/comunidad/acciones.ts`, 'Number(opt), await dispositivo(true), await dondeEsta(q.u))', 'Number(opt), null, await dondeEsta(q.u))', 'aparato de la petición'],
  [A, `${AP}/n/[id]/acciones-novedades.ts`, 'Number(opt), await dispositivo(true))', 'Number(opt), null)', 'aparato de la petición'],
  [A, `${LIB}/puntos.ts`, 'export async function sumar(', 'const otroVoto = `insert into com_poll_votes (post_id) values (1)`; void otroVoto;\nexport async function sumar(', 'fuera de votarEncuesta'],
  [L, M, 'if new.expires_on is null then new.recomprobar := false; end if;', '', 'sin su fecha'],
  [L, M, 'new.expires_on > licencia_comprobar_hasta(new.city_id) or', 'false or', 'pasar de los 12 meses'],
  [L, M, "if current_user = 'tolatino_app' and new.no_vence", 'if false and new.no_vence', 'marcar un tipo'],
  [L, M, 'create trigger licenses_vencimiento_recomprobar before insert or update on licenses', 'create trigger licenses_vencimiento_recomprobar before insert on licenses', 'falta un disparador'],
  [L, `${AD}/acciones-colas.ts`, 'if (sinVence && l.pasa_tope) return', 'if (false) return', 'a más de 12 meses'],
  [L, `${AD}/acciones-negocios.ts`, 'if (otraVez && l.pasa_tope) return', 'if (false) return', 'a más de 12 meses'],
  [L, `${AD}/acciones-colas.ts`, 'x?.sinVence === true', 'true', 'sin que el equipo lo elija'],
  [L, `${AD}/acciones-negocios.ts`, 'then ${otraVez ? "true" : "false"} else recomprobar end', 'then false else recomprobar end', 'sin decir si es la del documento'],
  [L, M, "interval '12 months')::date", "interval '36 months')::date", 'ya no son 12 meses'],
  [L, `${AD}/acciones-permisos.ts`, '    if (noVence) return E2(', '    if (false) return E2(', 'volver a marcar'],
  [L, `${AD}/N360.tsx`, '    ...(!l.alcohol && !l.local ? [verificar(l, true)] : []),', '    ...(!l.local ? [verificar(l, true)] : []),', 'en una de licor o de autoridad local'],
  [L, `${LIB}/licencias.ts`, ' || tocaComprobar({ ...x, recomprobar }) ?', ' ?', 'dice que venció'],
  [L, `${LIB}/licencias.ts`, '${a.otra ? "comprobar_" : ""}', '', 'los avisos de volver a comprobar'],
  [L, CO, 'con la FMCSA. La fecha que pongas aquí no lo sustituye.', 'con la FMCSA cada dos años. La fecha que pongas aquí no lo sustituye.', 'da plazos'],
  [L, 'apps/web/app/panel/Licencias.tsx', 'if (vivas.some((x) => x.kind === "usdot"))', 'if (false)', 'no lleva la nota'],
];
let bien = 0;
for (const [g, f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
