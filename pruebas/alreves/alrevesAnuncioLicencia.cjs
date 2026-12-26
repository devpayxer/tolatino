// Prueba al revés de anuncioConSuLicencia (24 dic, S-58): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base).
// Lo que pasa de verdad: pruebas/e2e/anuncio-licencia.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'anuncioConSuLicencia', L = 'apps/web/lib', M = 'packages/db/migrations/1303_anuncio_con_su_licencia.sql', M2 = 'packages/db/migrations/1304_anuncio_de_propiedad.sql';
// [archivo, texto, defecto, mensaje que tiene que salir]
const casos = [
  [`${L}/autos-publico.ts`, ' and ${ANUNCIO_OK_NEGOCIO("$1", "auto")}', '', 'lee carros sin mirar'],
  [`${L}/inventario-buscar.ts`, ' and ${ANUNCIO_OK_CIUDAD("v", "auto", "$1")}', '', 'lee carros sin mirar'],
  [`${L}/visitas-inm.ts`, '(${ANUNCIO_OK("v", "auto")} or $3::bigint is not null) and ', '', 'lee carros sin mirar'],
  [`${L}/compa/contexto-negocio.ts`, '${ANUNCIO_OK_NEGOCIO("$1", "auto")} and ', '', 'lee carros sin mirar'],
  [`${L}/visible-publico.ts`, "`anuncio_permitido(${a}.business_id, '${tipo}')`", '`true`', 'ya no pregunta a la base'],
  [`${L}/visitas-inm.ts`, "('prueba', 'oferta') and not anuncio_permitido", "('prueba') and not anuncio_permitido", 'ya no mira la licencia del dealer'],
  [`${L}/visitas-inm.ts`, '    if (o.sinLic) return sinLicMsg(true);\n', '', 'puede confirmar una solicitud'],
  [`${L}/visitas-inm.ts`, '    if (o.sinLic) return sinLicMsg(false);\n', '', 'se acepta otra hora'],
  [`${L}/visitas-inm.ts`, 'if (que === "oferta" && x.rubro === "dealer" && !op', 'if (que === "oferta" && x.rubro === "inm" && !op', 'recibe ofertas'],
  [`${L}/visitas-inm.ts`, '"biz_vis_lic", {', '"biz_vis_cx", {', 'se avisa a las dos partes'],
  [`${L}/barrido.ts`, 'vis.avisarSinLicencia()', 'Promise.resolve(0)', 'nadie avisa'],
  [M, "  if tg_op = 'INSERT' then new.gracia_hasta := null; return new; end if;", "  if tg_op = 'INSERT' then return new; end if;", 'nace con días de más'],
  [M, "  if current_user = 'tolatino_app' then new.gracia_hasta := old.gracia_hasta; end if;\n", '', 'la app puede escribir'],
  [M, "new.checked_at is distinct from old.checked_at or ", "(new.checked_at is distinct from old.checked_at and new.status <> 'valid') or ", 'después de que el equipo decidió'],
  [M, " and licencia_vale(old.id) and not exists", ' and not exists', 'a una licencia que ya no valía'],
  [M, 'old.expires_on) + 10; -- otro', 'old.expires_on) + 30; -- otro', 'ya no son 10 días como mucho'],
  [M, " and new.renovacion_num is not null and not old.recomprobar and regexp_replace(upper(new.renovacion_num), '[^A-Z0-9]', '', 'g') is distinct from regexp_replace(upper(old.number), '[^A-Z0-9]', '', 'g') then", ' then', 'sin su número de trámite'],
  [M, 'new.gracia_hasta := null; new.renovacion_num := null; return new;', 'new.gracia_hasta := null; return new;', 'para la renovación siguiente'],
  [M, 'new.gracia_hasta := old.expires_on + 10;', 'new.gracia_hasta := old.expires_on + 60;', 'ya no son 10 días desde que vence'],
  [M, 'create trigger licenses_gracia before insert or update on licenses', 'create trigger licenses_gracia before update on licenses', 'no mira todos los cambios'],
  [M, 'l.gracia_hasta >= fecha_en_ciudad(l.city_id, p_at)', 'l.gracia_hasta >= p_at::date', 'en la fecha de su ciudad'],
  [M, "permiso_para_anunciar(p_business, 'dealer_autos', p_at)", 'true', 'sale sin la licencia de dealer'],
  [M2, "permiso_para_anunciar(p_business, 'dealer_autos', p_at)", 'true', 'quién puede tener anuncios publicados cambió'],
  [M2, " and p.license_need = 'corredor_inmuebles'", '', 'quién puede tener anuncios publicados cambió'],
  [M2, "p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm')", 'p.item_id = p_item and false', 'la novedad de un anuncio en pausa'],
  [`${L}/autos-para-ti.ts`, ' and ${ANUNCIO_OK("v", "auto")}', '', 'lee carros sin mirar'],
  [`${L}/inmuebles-publico.ts`, ' and ${ANUNCIO_OK_NEGOCIO("$1", "inm")}', '', 'lee propiedades sin mirar'],
  [`${L}/inventario-buscar.ts`, ' and ${ANUNCIO_OK_CIUDAD("p", "inm", "$1")}', '', 'lee propiedades sin mirar'],
  [`${L}/visitas-inm.ts`, '(${ANUNCIO_OK("pl", "inm")} or $3::bigint is not null) and ', '', 'lee propiedades sin mirar'],
  [`${L}/compa/contexto-negocio.ts`, ' or ${ANUNCIO_OK_NEGOCIO("$1", "inm")}', '', 'lee propiedades sin mirar'],
  [`${L}/inmuebles.ts`, "k.license_need = 'corredor_inmuebles' and not", 'not', 'ya no piden la misma licencia'],
  [M, "v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto')", 'v.item_id = p_item and false', 'la novedad de un carro en pausa'],
  ['packages/db/migrations/1388_novedad_con_todas_sus_reglas.sql', "v.item_id = p_item and not anuncio_permitido(v.business_id, 'auto')", 'v.item_id = p_item and false', 'la novedad de un carro en pausa'],
  ['packages/db/migrations/1388_novedad_con_todas_sus_reglas.sql', "p.item_id = p_item and not anuncio_permitido(p.business_id, 'inm')", 'p.item_id = p_item and false', 'la novedad de una propiedad en pausa'],
  [`${L}/ninos.ts`, 'import "server-only";', 'import "server-only";\nexport const X_AL_REVES = "gracia_hasta";', 'no decide un sello'],
  [`${L}/autos-publico.ts`, '${ANUNCIO_OK_NEGOCIO("$1", "auto")}', '(${ANUNCIO_OK_NEGOCIO("$1", "auto")} or true)', 'un «or» al lado'],
  ['packages/db/migrations/1302_quien_puede_atender.sql', 'begin;', 'begin;\ndrop trigger if exists licenses_gracia on licenses;', 'otra migración cambia'],
  ['packages/db/migrations/1302_quien_puede_atender.sql', 'begin;', 'begin;\ncreate or replace function novedad_permitida(p_item bigint) returns boolean language sql as $$ select true $$;', 'otra migración cambia'],
  ['packages/db/migrations/1302_quien_puede_atender.sql', 'begin;', 'begin;\nalter table licenses disable trigger user;', 'otra migración cambia'],
  ['packages/db/migrations/1302_quien_puede_atender.sql', 'begin;', 'begin;\nselect gracia_hasta from licenses limit 0;', 'otra migración cambia'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n < 1 || (n !== 1 && a !== 'begin;')) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${G} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
