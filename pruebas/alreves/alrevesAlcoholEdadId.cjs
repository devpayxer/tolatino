// Prueba al revés de alcoholEdadId (9al-2 · decisión BQ; F3 del fundador; plan docs/diseno/plan/alcohol.md §9.1 #8, #12, #13 y §9.2): la edad y la
// identificación del alcohol guardan el RESULTADO, nunca el documento. Cada caso mete el defecto (guardar la fecha, mandarla a la base o a la consola,
// aceptar «ok» sin los cinco sí, aceptar la revisión de otro repartidor o de la persona del pedido, quitar la espera, el tope, la RLS o la solo inserción…)
// y el guardián tiene que fallar con SU mensaje (un «no» que no se registra tras un «ok», la fecha por cualquier nombre o propiedad, hoy en UTC, 21→20…); después se restaura y los guardianes quedan limpios. De punta a punta: alc9al2.
// (Lo de «Entregado» sin revisión y «dejar en la puerta» con alcohol es de 9al-6 / 9al-8: sus casos van con lib/repartidor.ts.)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'alcoholEdadId';
const M = 'packages/db/migrations/0440_alcohol_edad_id.sql', E = 'apps/web/lib/alcohol-edad.ts', I = 'apps/web/lib/alcohol-id.ts';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const casos = [
  // (1) las columnas: ni fecha, ni número, ni imagen de un ID
  [M, "  context       text not null check (context in ('checkout', 'cuenta')),\n", "  context       text not null check (context in ('checkout', 'cuenta')),\n  declared_dob  date,\n", 'guarda una fecha, un número o una imagen de un ID'],
  [M, "  id_state      text check (id_state ~ '^[A-Z]{2}$'),\n", "  id_state      text check (id_state ~ '^[A-Z]{2}$'),\n  id_photo_key  text,\n", 'guarda una fecha, un número o una imagen de un ID'],
  // (1b) solo por su función: marcas, cuerpos que rechazan, sin insert/update/delete para la app
  [M, "  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_edad', true), '') = '1') then", "  if false then", 'lo primero es exigir la marca tl.alc_edad'],
  [M, "  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_id', true), '') = '1') then", "  if not (acceso_es_dueno() or true) then", 'lo primero es exigir la marca tl.alc_id'],
  [M, "  perform set_config('tl.alc_id', '1', true);\n", '', 'pone la marca tl.alc_id justo antes de insertar'],
  [M, "  raise exception 'alcohol: % es de solo inserción / insert only', tg_table_name using errcode = 'check_violation';\n", '  return null;\n', 'alcohol_solo_insercion: su cuerpo solo rechaza'],
  [M, "  raise exception 'alcohol: la declaración de edad es de solo inserción / the age statement is insert only' using errcode = 'check_violation';\nend $$;", '  return new;\nend $$;', 'age_attestations_inmutable: solo deja poner la operación una vez'],
  [M, "revoke insert, update, delete on age_attestations, alcohol_id_checks from tolatino_app;\n", '', 'la app no inserta, ni cambia, ni borra'],
  // (2) «ok» exige los cinco sí
  [M, 'and id_expiry_ok and age_ok and name_ok and photo_ok and sober_ok)),', 'and id_expiry_ok and name_ok and photo_ok and sober_ok)),', 'alcohol_id_checks_ok'],
  [I, 'resultado = !s.age ? "menor" : !s.exp ? "id_vencida" : !(s.name && s.photo) ? "no_coincide" : !s.sober ? "tomado" : "ok";', 'resultado = !s.age ? "menor" : !s.exp ? "id_vencida" : !(s.name && s.photo) ? "no_coincide" : "ok";', '«ok» solo con los cinco sí'],
  [I, 'name: e.nombreCoincide === true, photo:', 'name: !!e.nombreCoincide, photo:', 'solo `true` cuenta como sí'],
  [I, 'exp: k(vence) >= k(hoy),', 'exp: true,', 'vigente solo si vence hoy o después'],
  // (3) quién revisa y cuándo
  [M, "d.business_id = o.business_id and d.user_id = p_by and d.status = 'active') then", "d.business_id = o.business_id and d.status = 'active') then", 'solo el repartidor asignado a ESE pedido'],
  [M, "d.id = o.driver_id and d.business_id = o.business_id and", "d.id = o.driver_id and", 'solo el repartidor asignado a ESE pedido'],
  [M, "if o.stage is distinct from 'on_the_way' then raise exception", "if o.stage = 'delivered' then raise exception", 'con el pedido en camino'],
  [M, "    if o.stage is distinct from 'ready' then raise exception 'alcohol_id: el pedido todavía no está listo'; end if;\n", '', 'el pedido listo (stage ready)'],
  [M, "m.user_id = p_by and m.status = 'active')) then", "m.user_id = p_by)) then", 'solo el dueño o un miembro activo del negocio'],
  [M, "  if p_by = o.user_id then raise exception 'alcohol_id: nadie revisa su propio pedido'; end if;\n", '', 'nadie revisa la identificación de su propio pedido'],
  [M, "  if o.status <> 'confirmed' then raise exception 'alcohol_id: el pedido ya no está activo'; end if;\n", '', 'solo un pedido activo (status confirmed)'],
  [M, "  perform acceso_exigir_persona(p_by, 'alcohol_id_registrar');\n", '', 'lo primero es exigir quién pide'],
  [M, "  if not (acceso_es_dueno() or (p_by is not null and acceso_usuario() is not distinct from p_by)) then\n    raise exception 'alcohol_id: la revisión la registra solo quien la hizo' using errcode = '42501';\n  end if;\n", '', 'la registra solo la MISMA persona que revisó'],
  [M, "(p_by is not null and acceso_usuario() is not distinct from p_by)", "(p_by is not null and acceso_usuario() = p_by)", 'la registra solo la MISMA persona que revisó'],
  [M, 'where op.id = p_op for update;', 'where op.id = p_op;', 'el pedido con for update'],
  [M, "if n >= cfg_int('alcohol_id_intentos') and", "if n >= cfg_int('alcohol_id_intentos') + 1000 and", 'tope de revisiones por pedido'],
  [M, " and (p_result = 'ok' or ult.result is distinct from 'ok') then\n", ' then\n', 'salvo el «no» que deja sin valor un «ok»'],
  [M, "  if not o.alcohol then raise exception 'alcohol_id: el pedido no lleva alcohol'; end if;\n", '', 'solo un pedido con alcohol'],
  // (3b) un «no» nunca se pierde (la ALTA de la revisión): la «ok» repetida sin mirar lo que llega, la «ok» que sigue valiendo tras un «no», la «ok» tras
  // menor/tomado/no_coincide
  [M, "\n  if p_result = 'ok' then\n", "\n  if p_result = 'ok' or true then\n", 'un «no» se registra siempre'],
  [M, "\n     and not exists (select 1 from alcohol_id_checks x where x.operation_id = p_op and x.result <> 'ok' and x.id > c.id)", '', 'alcohol_revision_ok: la última «ok» SIN ningún «no» posterior'],
  [M, "c.result in ('menor', 'tomado', 'no_coincide')", "c.result in ('menor')", 'ningún «ok»'],
  [I, 'return { revisiones, ok: v.rows[0]?.ok === true };', 'return { revisiones, ok: revisiones.some((x) => x.resultado === "ok") };', 'revisionDe: «ok» lo dice la base'],
  // (3c) lo que ve quien pide
  [M, 'case when acceso_ve_todo() then st_y(c.geo::geometry) end', 'st_y(c.geo::geometry)', 'la ubicación, solo para el equipo y el sistema'],
  [M, "\n     and (acceso_ve_todo() or o.user_id = acceso_usuario() or c.by_user_id = acceso_usuario() or o.business_id = acceso_negocio())\n", '\n', 'filtra por quién pide'],
  [M, 'case when acceso_ve_todo() or o.business_id = acceso_negocio() or c.by_user_id = acceso_usuario() then c.by_user_id end', 'c.by_user_id', 'quién revisó, solo para el equipo, el negocio o quien revisó'],
  // (4) la edad
  [M, "\n       and not exists (select 1 from age_attestations m where m.user_id = p_user and m.result = 'menor' and m.id > a.id))", ')', 'edad_21_vigente'],
  [M, "return jsonb_build_object('ok', false, 'motivo', 'espera',", "perform jsonb_build_object('ok', false, 'motivo', 'espera',", 'tras un «menor», la espera'],
  [M, "if n >= cfg_int('alcohol_edad_intentos_dia') then", "if n >= cfg_int('alcohol_edad_intentos_dia') * 100 then", 'el tope del día'],
  [M, "  perform pg_advisory_xact_lock(hashtextextended('alcohol_edad:' || p_user::text, 0));\n", '', 'el candado por persona antes de leer y escribir'],
  [M, ' new.customer_user_id := o.user_id;', '', 'la persona del pedido salen del pedido'],
  [M, 'new.declared_at := clock_timestamp();', 'new.declared_at := now();', 'la hora del reloj (clock_timestamp)'],
  [M, "  if not (acceso_es_dueno() or (p_user is not null and acceso_usuario() is not distinct from p_user)) then\n", "  if not (acceso_es_dueno() or acceso_ve_todo() or (p_user is not null and acceso_usuario() is not distinct from p_user)) then\n", 'la declara solo la MISMA persona'],
  [E, 'if (c.m === 2 && c.d === 29 && !bisiesto(c.y)) c = { y: c.y, m: 3, d: 1 };', 'if (c.m === 2 && c.d === 29 && !bisiesto(c.y)) c = { y: c.y, m: 2, d: 28 };', '29 de febrero'],
  [E, 'let c: Dia = { y: nac.y + 21,', 'let c: Dia = { y: nac.y + 20,', '21 años (ni uno menos)'],
  [E, '      if (clave(nac) > clave(hoy)) return { ok: false as const, motivo: "fecha" as const, msg: TEXTO.fecha };\n', '', 'una fecha de nacimiento en el futuro se rechaza (no cuenta'],
  [I, '        if (k(nac) > k(hoy)) return no(FECHAS.es, FECHAS.en);\n', '', 'revisarId: una fecha de nacimiento en el futuro se rechaza'],
  [E, "select hoy_en_ciudad(c.id)::text as hoy from cities c where c.id = $1", "select (now() at time zone 'UTC')::date::text as hoy from cities c where c.id = $1", 'declararEdad: hoy, el de la ciudad'],
  [I, "select hoy_en_ciudad(o.city_id)::text as hoy from operations o", "select (now() at time zone 'UTC')::date::text as hoy from operations o", 'revisarId: hoy, el de la ciudad del pedido'],
  [E, 'const hoy = hoyTxt ? diaDeTexto(hoyTxt) : null;', 'const hoy = hoyTxt ? diaDeTexto(new Date().toISOString().slice(0, 10)) : null;', 'no del reloj del servidor ni de UTC'],
  [E, 'where o.id = $1::bigint and o.user_id = $2::uuid', 'where o.id = $1::bigint', 'con pedido, la ciudad del día es la del pedido'],
  [E, '  if (!iso) return null;\n', '  if (!iso && !/^\\d{1,2}\\/\\d{1,2}\\/\\d{4}$/.test(x)) return null;\n', 'el servidor acepta solo AAAA-MM-DD'],
  [E, 'despuesDeMenor: r.despues_de_menor === true,', 'despuesDeMenor: false,', 'devuelve a quien llama si ya declaró antes menos de 21'],
  // (5) solo inserción, RLS y el alcohol que no se quita
  [M, 'create trigger alcohol_id_checks_inmutable before update or delete on alcohol_id_checks', 'create trigger alcohol_id_checks_inmutable before delete on alcohol_id_checks', 'alcohol_id_checks: solo inserción'],
  [M, 'create trigger age_attestations_antes before insert on age_attestations', 'create trigger age_attestations_antes before update on age_attestations', 'age_attestations: se escribe solo por su función'],
  [M, 'alter table age_attestations force row level security;\n', 'alter table age_attestations force row level security;\nalter table age_attestations no force row level security;\n', 'age_attestations: RLS forzada'],
  [M, 'create trigger operations_alcohol_no_se_quita before update of alcohol on operations', 'create trigger operations_alcohol_no_se_quita before update of number on operations', 'un pedido con alcohol no deja de tenerlo'],
  // (6) la fecha tecleada no sale del servidor: por ningún nombre ni propiedad, ni en c.query ni en qAcceso, ni en lo que se devuelve o lanza; ni a la
  // consola, ni a otro archivo; la revisión no sube imágenes
  [E, '[userId, ciudad, resultado, contexto, DECLARACION_EDAD.version, opciones.operacion ?? null]', '[userId, ciudad, resultado, contexto, DECLARACION_EDAD.version, opciones.operacion ?? null, fecha]', 'la fecha tecleada va a la base'],
  [E, '[ciudad])).rows[0]?.hoy', '[ciudad, { y: nac.y }])).rows[0]?.hoy', 'la fecha tecleada va a la base'],
  [E, '`select edad_21_vigente($1::uuid) as v`, [userId]);', '`select edad_21_vigente($1::uuid) as v`, [userId, String(r0.nacimiento)]);', 'la fecha tecleada va a la base'],
  [I, 'p?.lng ?? null, p?.lat ?? null])).rows[0]?.r;', 'p?.lng ?? null, p?.lat ?? null, e.vista ? e.nacimiento : null])).rows[0]?.r;', 'la fecha tecleada va a la base'],
  [I, '[opId, userId, quien, quien === "repartidor" ? "puerta" : "mostrador", resultado, tipo,', '[opId, userId, quien, quien === "repartidor" ? "puerta" : "mostrador", resultado, nac, tipo,', 'la fecha tecleada va a la base'],
  [E, 'resultado, vigente: resultado === "ok",', 'resultado, vigente: resultado === "ok", nacimiento: fecha,', 'en lo que devuelve o lanza'],
  [I, '  if (e.vista && (!nac || !vence)) return no(FECHAS.es, FECHAS.en);\n', '  if (e.vista && (!nac || !vence)) throw new Error(String(e.vence));\n', 'en lo que devuelve o lanza'],
  [E, '      const resultado = cumple21(nac, hoy) ? "ok" as const : "menor" as const;\n', '      const resultado = cumple21(nac, hoy) ? "ok" as const : "menor" as const;\n      console.info("edad", resultado);\n', 'no escribe en la consola'],
  [I, 'import { cumple21, diaDeTexto, leerDia } from "./alcohol-edad";\n', 'import { cumple21, diaDeTexto, leerDia } from "./alcohol-edad";\nimport { guardarObjeto } from "./medios";\nvoid guardarObjeto;\n', 'no sube ni guarda imágenes'],
  [null, 'apps/web/lib/alcohol-atajo.ts', 'import { db } from "./db";\nexport const atajo = (op: string, u: string) => db().query(`select alcohol_id_registrar($1::bigint, $2::uuid, \'repartidor\', \'puerta\', \'ok\', \'licencia\', null, true, true, true, true, true, null, null)`, [op, u]);\n', 'se escriben solo desde lib/alcohol-edad.ts y lib/alcohol-id.ts'],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// Cada caso es único (ningún par archivo + texto se repite) y cada texto que se cambia está UNA vez en su archivo (si no, el caso no sabe qué rompe).
{ const vistos = new Set(); for (const [f, a] of casos) { const k = `${f}|${a}`; if (vistos.has(k)) { total++; console.log(`  ✗ caso repetido en ${f}: ${a.slice(0, 70)}`); } vistos.add(k); } }
for (const [f, a] of casos) if (f) { const t = fs.readFileSync(path.join(R, f), 'utf8'); if (t.split(a).length !== 2) { total++; console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${a.slice(0, 70)}`); } }
for (const [f, a, b, msg] of casos) {
  if (f === null) { // un archivo nuevo de la app: se crea, se corre el guardián y se quita
    const ruta = path.join(R, a);
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ${a} ya existe`); continue; }
    fs.writeFileSync(ruta, b);
    let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
    const l = lineas.find((x) => x.includes(msg) && x.includes(a));
    caso(!!l, `${G} al revés (un archivo nuevo: ${path.basename(a)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
    continue;
  }
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
