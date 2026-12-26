// Prueba al revés de controlEnTodoLector (22 dic, CA-7a, porción P; guardianes/fragmentos/control-en-todo-lector.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Un caso con texto original null crea el archivo y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'controlEnTodoLector', L = 'apps/web/lib/', DM = 'packages/db/migrations/';
const VP = L + 'visible-publico.ts', AO = 'apps/web/app/panel/acciones-oficios.ts', AM = 'apps/web/app/panel/acciones-menu.ts', AP = 'apps/web/app/admin/acciones-permisos.ts', AS = 'apps/web/app/admin/acciones-catalogo-sub.ts';
const M4 = DM + '0534_nadie_se_quita_el_control.sql', M8 = DM + '0859_cocinas_de_casa.sql', M63 = DM + '1263_especialidad_de_cada_servicio.sql', MPF = require("../lib/ultima-fn.cjs").archivoUltimaFn("perfil_fuerza"), M30 = DM + '1330_articulo_permitido_una_sola.sql', M0 = DM + '0570_control_de_subcategoria.sql', M9 = DM + '0807_licencia_vigente.sql', M39 = DM + '1379_permiso_guarda_su_plan.sql', M60 = M39, NUEVA = DM + '9999_alreves_control.sql';
const C = ' and ${CONTROL_OK("i")}', SIN = 'sin el control', LIC = 'permiso_vigente ya no exige';
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [L + 'alreves-lector.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select i.id from items i where i.business_id = $1 and i.sell`, [n]);\n', 'un lector nuevo sin el predicado', SIN],
  [L + 'citas-salud.ts', C, '', 'la cita de salud se reserva sin permiso', SIN],
  [L + 'visitas.ts', C, '', 'la visita se reserva sin permiso', SIN],
  [L + 'solicitudes.ts', 'and ${CAND_SERVICIO[modo]}' + C, 'and ${CAND_SERVICIO[modo]}', 'un candidato de Auto sin permiso', SIN],
  [L + 'encargos.ts', '(i.sell and ${CONTROL_OK("i")} and', '(i.sell and', 'un encargo por el carrito de algo que pide permiso', SIN],
  [L + 'apartados-encargo.ts', ' and ${CONTROL_OK("items")}', '', 'un encargo de la tienda de algo que pide permiso', SIN],
  [L + 'compa/contexto-negocio.ts', C, '', 'El Compa habla de lo que no sale', SIN],
  [VP, 'and ${CONTROL_OK(i)} and ${i}.removed_at is null and ${PLAN_OFRECIDO(i)}', 'and ${i}.removed_at is null and ${PLAN_OFRECIDO(i)}', 'SERVICIO_VIVO sin control', 'SERVICIO_VIVO deja salir'],
  [VP, "and ${CONTROL_OK(i)} and ${i}.removed_at is null and ${i}.sell and ${i}.status <> 'hidden'", "and ${i}.removed_at is null and ${i}.sell and ${i}.status <> 'hidden'", 'SERVICIO_BELLEZA sin control: una cita se reservaría sin permiso', 'SERVICIO_BELLEZA deja salir'],
  [VP, "PLATO_VIVO = (i: string) => `${i}.module = 'menu' and (not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or", "PLATO_VIVO = (i: string) => `${i}.module = 'menu' and (not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is not null or", 'un plato con otra copia de la regla', 'PLATO_VIVO deja salir'],
  [VP, "=>\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[]))", "=>\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id not in (select ct.id from service_templates ct where ct.control = 'permiso'))", 'lo de abogado no llega a la regla', 'CONTROL_OK ya no manda'],
  [L + 'categoria.ts', ' and ${NOVEDAD_CONTROL_OK(p)}', '', 'la oferta de un artículo con control', 'saldría la oferta'],
  [M60, "(l.member_id is null\n                  or (l.member_id = p_member and", "(true or l.member_id is null\n                  or (l.member_id = p_member and", 'vale la licencia de un empleado', LIC],
  [M60, "l.member_id = p_member and exists", "exists", 'vale la de otra persona del equipo', LIC],
  [M60, " and m.status = 'active')))", ")))", 'vale la de quien ya salió del equipo', LIC],
  [M60, 'and licencia_vale(l.id, p_at)))', '))', 'una licencia vencida', LIC],
  [M39, '(l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))', 'true', 'la fecha no cuenta', LIC],
  [M39, "\n       and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)", '', 'el permiso local sin fecha', LIC],
  [M39, 'and (k.alcohol is not true or al.license_id is not null)', '', 'la de licor sin su ficha', LIC],
  [M39, ' or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at)', ' or true', 'sin fecha vale para siempre', LIC],
  [M60, 'and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))', '', 'la de licor sin su cuenta', LIC],
  [M39, '(al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))', 'true', 'la ficha de licor sin verificar', LIC],
  [M9, 'estado_negocio(b.id) is distinct from p_state', 'c.state is distinct from p_state', 'el estado de la ciudad en vez del del negocio', 'articulo_en_estado ya no exige'],
  [M60, "(p_class <> 'licor' or k.alcohol)", 'true', 'el licor con una licencia que no es de licor', LIC],
  [M9, 'where b.id = p_business\n    $$ $f$', 'limit 1\n    $$ $f$', 'el estado de otro negocio', 'estado_negocio ya no sale'],
  [M30, "(b.category_id = 'NEG-PRO'\n                                                     or not exists", "(not exists", 'lo escrito a mano en Profesionales', 'lo escrito a mano sin subcategoría'],
  [M9, "and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s)); end $$;\n\ncreate or replace function articulo", "and b.subcategory_ids <@ s); end $$;\n\ncreate or replace function articulo", 'la de un negocio no dice lo que la lista', 'negocio_en_permiso ya no dice lo mismo'],
  [M60, "and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state)", '', 'la licencia de otro estado', LIC],
  [M60, "(r.scope = 'US' and not k.local_issuer)", "r.scope = 'US'", 'la de una autoridad local vale en todo el país', LIC],
  [M60, 'unnest(array[estado_negocio(p_business), coalesce(p_state, estado_negocio(p_business))])', 'unnest(array[estado_negocio(p_business)])', 'el estado del cliente no cuenta', LIC],
  [M9, "i.created_at, coalesce(p_state, '--'))", 'i.created_at, coalesce(p_state, c.state))', 'sin saber el estado de la dirección, pasa', 'articulo_en_estado ya no exige'],
  [L + 'visitas.ts', 'if (destino && !(await atiendeEnDestino(c, s.id, destino)))', 'if (destino && !destino)', 'la visita a otro estado sin permiso', 'sin mirar el permiso en su estado'],
  [L + 'solicitudes.ts', ' and ($8::text is null or articulo_en_estado(i.id, ${ESTADO_TEXTO("$8")}))', '', 'el traslado desde otro estado sin permiso', 'sin mirar el permiso en su estado'],
  [MPF, 'or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))\n                              and not (i.price', 'or true)\n                              and not (i.price', 'la fuerza del perfil cuenta lo que no sale', 'perfil_fuerza cuenta'],
  [MPF, 'not (select negocio_en_permiso(b.id))', 'not negocio_en_permiso(i.business_id)', 'la fuerza del perfil lo pregunta por artículo', 'perfil_fuerza cuenta'],
  [VP, "=>\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[])", "=>\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not negocio_en_permiso(${i}.business_id)", 'el negocio se pregunta en cada artículo', 'leídas una vez por consulta'],
  [M9, "b.subcategory_ids && s and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s)), '{}')", "b.subcategory_ids <@ s), '{}')", 'un negocio sin subcategorías entra en la lista', 'negocios_en_permiso ya no es'],
  [M0, "if a.ctl <> 'normal' and a.ctl <> b.ctl then", "if false then", 'fusionar en una sin permiso', 'puede quitar el permiso de lo que mueve'],
  [M0, "(b.desde > a.desde or b.gracia > a.gracia)", "(b.gracia > a.gracia)", 'fusionar en una que lo pide desde después', 'puede quitar el permiso de lo que mueve'],
  [M0, "b.ctl <> old.into_control and a.ctl <> b.ctl", "false", 'separar de una que lo pide desde después', 'puede quitar el permiso de lo que mueve'],
  [NUEVA, null, 'begin;\ndrop trigger subcategory_merges_control on subcategory_merges;\ncommit;\n', 'quitar el candado de las fusiones', 'falta el disparador subcategory_merges_control'],
  [L + 'hoy.ts', ' and post_en_hoy(q) and ${NOVEDAD_CONTROL_OK("q")}', ' and post_en_hoy(q)', 'el aviso de Hoy nombra lo que no sale', 'saldría la oferta'],
  [L + 'novedades.ts', ' and ${NOVEDAD_CONTROL_OK("p")}) as lista', ') as lista', 'el aviso a seguidores nombra lo que no sale', 'el aviso a los seguidores nombra'],
  [M30, "when 'abogado' then t.status = 'off' else", "when 'abogado' then false else", 'lo de abogado apagado sale', 'articulo_permitido ya no decide'],
  [NUEVA, null, 'begin;\ndrop trigger items_origen_fijo on items;\ncommit;\n', 'quitar el candado de la plantilla', 'falta el disparador items_origen_fijo'],
  [NUEVA, null, "begin;\nalter function platos_x() set tolatino.catalogo_mueve = 'on';\ncommit;\n", 'otra función que mueve de subcategoría', 'solo Fusionar y Separar'],
  [AO, 'if ((antes?.sub && sub !== antes.sub) || (antes?.tpl && tpl !== antes.tpl)) return no(', 'if (antes?.sub && sub !== antes.sub) return no(', 'el dueño quita el sugerido', 'oficioGuardar deja quitar'],
  [AM, 'av, group_ids, template_id, age_min, in_store_only, alcohol_class, alcohol_ml, shop_kind, ebt, size_label, tax_class, attrs, alcohol_abv, restricted, sort + 1,', 'av, group_ids, null, age_min, in_store_only, alcohol_class, alcohol_ml, shop_kind, ebt, size_label, tax_class, attrs, alcohol_abv, restricted, sort + 1,', 'la copia pierde la plantilla', 'la copia de un plato pierde template_id'],
  [AS, '    if (!s.puede("cat", "encender")) return SIN_ENCENDER(E2);\n', '', 'cambia el control quien solo edita', 'cambiar el control de un sugerido pide'],
  [M0, "\n   where c.catalog_on;", ";", 'el control actúa con la categoría apagada', 'ya no es «con control y con su categoría encendida»'],
  [M0, "from subcategorias_controladas k where k.control = 'permiso';", "from subcategorias_controladas k;", 'una de abogado pide una licencia', 'ya no es «en permiso'],
  [M0, 'from subcategorias_controladas k), ', "from subcategorias_controladas k where k.control = 'permiso'), ", 'lo de abogado sale en los lectores', 'ya no trae todas las que tienen control'],
  [M0, 'from subcategorias_controladas k), ', "from subcategory_controls k), ", 'otra definición en la lista', 'decide con otra definición'],
  [M0, "s.category_id = new.id and k.control_at is null", "s.category_id = new.id", 'encender otra vez vuelve a tocar la fecha', 'apagar y encender no exime'],
  [M0, "case when tg_op = 'UPDATE' then old.control_at end", "case when false then old.control_at end", 'la fecha se mueve al cambiar el control', 'apagar y encender no exime'],
  [M0, "case when tg_op = 'UPDATE' then old.control_at end", "case when tg_op = 'UPDATE' and new.control = 'permiso' then old.control_at end", 'pasar a abogado empieza de nuevo', 'apagar y encender no exime'],
  [L + 'permisos-negocio.ts', 'from subcategorias_piden_permiso p join businesses b', 'from subcategory_controls p join businesses b', 'el panel decide con el control en crudo', 'lee el control de una subcategoría en crudo'],
  // 24 dic · Quien declara que cocina en su casa (0859).
  [VP, "\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[])", "\n  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end", 'lo que declara no cuenta en ningún lector', 'leídas una vez por consulta'],
  [M30, "where b.id = p_business and b.category_id = 'NEG-FOOD' and b.works_from_home", "where false", 'la regla no mira lo que declara', 'vende sin el permiso de comida casera'],
  [M8, "and b.works_from_home)", "and false)", 'la lista de cocinas vacía', 'vende sin el permiso de comida casera'],
  [M30, "and now() < k.plazo)", ")", 'lo de antes sigue para siempre', 'vende sin el permiso de comida casera'],
  // C-0a (0570) · La subcategoría que revisa un abogado.
  [M30, "(p.control = 'abogado' or not permiso_vigente(", "(p.control = 'permiso' and not permiso_vigente(", 'lo de abogado sale igual', 'articulo_permitido ya no decide'],
  [M0, "or (tg_op = 'UPDATE' and (new.control, new.license_need, new.control_at, new.control_grace_until) is distinct from", "or (tg_op = 'UPDATE' and (new.control, new.license_need, new.control_at) is distinct from", 'el control se vuelve a escribir en su sitio de antes', 'habría dos sitios'],
  [L + 'alreves-perfil.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`select p.control from subcategory_profiles p where p.subcategory_id = $1`, []);\n', 'un lector del control en su sitio de antes', 'desde la 0570 vive en subcategory_controls'],
  [L + 'alreves-quita.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`delete from subcategory_controls where subcategory_id = $1`, []);\n', 'otro archivo quita el control', 'solo subControl'],
  [L + 'onb/alta-catalogo.ts', ' and ${SIN_ABOGADO("v.id")}', '', 'el alta y el panel sugieren lo de abogado', 'los sugeridos del alta y del panel'],
  [L + 'onb/alta-catalogo.ts', ' and ${SIN_ABOGADO("s.id")}', '', 'el alta ofrece la subcategoría', 'las subcategorías del alta'],
  ['apps/web/app/(app)/publica/acciones.ts', ' and ${SIN_ABOGADO("v.id")}', '', 'Publica la guarda', 'lo que Publica guarda'],
  ['apps/web/app/(app)/publica/page.tsx', ' where ${SIN_ABOGADO("v.id")}', '', 'Publica la ofrece', 'las opciones de Publica'],
  [L + 'oficios.ts', 'plantillasDe(await sinAbogado([...perfiles.keys()]))', 'plantillasDe([...perfiles.keys()])', 'Auto y Hogar sugieren lo de abogado', 'los sugeridos de Auto y Hogar'],
  [AO, '!(await sinAbogado([sub], c)).length)', 'false)', 'el panel guarda un servicio nuevo ahí', 'guardar un servicio en el panel'],
  [L + 'admin-especialidades.ts', 'and not (${SIN_ABOGADO("s.id")})', 'and false', 'el equipo se la pone a un negocio', 'la especialidad que pone el equipo'],
  [AP, 'if (razon && (razon.es.length < 5 || razon.en.length < 5)) return', 'if (razon && razon.es.length < 5) return', 'abogado sin su motivo en inglés', 'con su motivo ES/EN y su auditoría'],
  [L + 'citas.ts', '(${SERVICIO_BELLEZA("i")} or ${ESTA_EN_LA_CITA("i", "$2")})', '(${SERVICIO_BELLEZA("i")} or ${ESTA_EN_LA_CITA("i", "$2")} or i.sell)', 'reservar de nuevo se salta el control', 'reservar pasa por SERVICIO_BELLEZA'],
  [VP, "and oc.business_id = ${i}.business_id and (${i}.id::text in", "and oc.business_id = ${i}.business_id and (true or ${i}.id::text in", 'con una operación se lee cualquier artículo', 'ESA operación de ESE negocio'],
  [VP, 'where oc.id = ${op}::bigint and oc.business_id = ${i}.business_id and', 'where oc.id = ${op}::bigint and', 'con la operación de otro negocio', 'ESA operación de ESE negocio'],
  [L + 'noche-reservas.ts', 'await servicio(c, negocio, String(o.det.item), o.id)', 'await servicio(c, negocio, String(o.det.item))', 'Noche no puede proponer otra hora', 'el negocio no puede proponer'],
  [L + 'inscripciones.ts', 'await servicio(db(), negocio, String(o.det.item_id), o.id)', 'await servicio(db(), negocio, String(o.det.item_id))', 'el panel no ofrece otro grupo', 'el negocio no puede proponer'],
  [L + 'visitas-inm.ts', 'await itemDe(c, x, String(o.det.item_id), o.id)', 'await itemDe(c, x, String(o.det.item_id))', 'una visita no puede cambiar de hora', 'el negocio no puede proponer'],
  [L + 'viajes.ts', 'await salidasDe(negocio, ymd, db(), o.id)', 'await salidasDe(negocio, ymd)', 'un viaje no puede cambiar de salida', 'el negocio no puede proponer'],
  [L + 'noche-reservas.ts', '(${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")})', '(${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")} or i.sell)', 'pedir de nuevo se salta el control', 'se lee como (CONTROL_OK or DE_LA_OPERACION)'],
  [L + 'citas-salud.ts', '${CONTROL_OK("i")}', '(${CONTROL_OK("i")} or ${DE_LA_OPERACION("i", "$3")})', 'otro motor se salta el control', 'solo en los motores contados en DE_LA_OP'],
  [L + 'panel.ts', 'join license_kind_categories kc on kc.kind = k.key where kc.category_id = $1', 'where k.category_id = $1', 'una licencia que nadie pide se ofrece a toda la categoría', 'usa license_kind_categories'],
  [AP, ' || !s.puede("cat", "encender")) return no(', ') return no(', 'cambia una regla quien solo edita', 'se cambian con cat:encender'],
  [AP, '  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));\n', '', 'una regla sin motivo', 'se cambian con cat:encender'],
  [AP, 'if (!k || k.alcohol) return', 'if (!k) return', 'una regla con una licencia de licor', 'una regla nueva es de una licencia que existe'],
  [AP, "and control = 'permiso' and license_need = $2 and status = $3", "and license_need = $2 and status = $3", 'encender juntos toma lo que no es de permiso', 'solo los de ese permiso'],
  [AP, "and control = 'permiso' and license_need = $2 and status = $3", "and (control = 'permiso' or license_need = $2) and status = $3", 'encender juntos toma otros permisos', 'solo los de ese permiso'],
  [AP, 'if (encender && k.on !== true) return', 'if (false) return', 'encender juntos con la categoría apagada', 'con su categoría encendida'],
  [AP, "status = 'on' limit 1 for share`, [clase])).rowCount) return", "limit 1 for share`, [clase])).rowCount) return", 'encender juntos con la regla apagada', 'con una regla viva'],
  [AP, 'if (T.length !== vistos) return', 'if (T.length < vistos) return', 'encender juntos más de los que se vieron', 'los que la pantalla enseñaba'],
  [AP, 'return !x.edad && !!p && (', 'return !!p && (', 'encender juntos se salta la edad', 'sin saltarse edad ni forma de cobrar'],
  [AP, '[van, encender ? "on" : "off", s.id]', '[T.map((x) => x.id), encender ? "on" : "off", s.id]', 'encender juntos escribe también los que no pasaron', 'escribe solo los que pasaron'],
  [L + 'alreves-regla.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`update license_rules set status = \'on\'`);\n', 'otro archivo escribe las reglas', 'solo app/admin/acciones-permisos.ts'],
  [AS, '(control === "abogado" && x.control !== "abogado") || !regla ? "off" : x.status', '!regla ? "off" : x.status', 'pasar a abogado sin apagar', 'se queda encendido'],
];
const correr = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; } catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); } };
let bien = 0;
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ «${que}»: el texto a cambiar aparece ${orig.split(a).length - 1} veces en ${f}`); continue; }
  let l; fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  try { l = correr(); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.find((x) => x.includes(msg));
  if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${que}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
