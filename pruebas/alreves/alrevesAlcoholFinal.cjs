// Prueba al revés de alcoholFinal (9al-9 · plan alcohol.md §9.1 y §9.2; BQ, F5, F7): el cierre del guardián del alcohol. Lo que la auditoría de las 13
// afirmaciones encontró sin cuidar: alcoholNoSeVende, sinFechaDeNacimiento y sinImagenDeID se conservan (su huella; Noche con alcohol es F5, después de
// abrir); la llave alcohol.abogado_ok no la nombra ninguna otra sentencia de migración, ni la semilla, ni un script; los disparadores del alcohol no se
// quitan (con esquema o cascade), no se reemplazan, no se apagan (disable trigger user, enable replica, session_replication_role), su función no se
// borra y los de solo inserción tienen su contra truncate (y reparto_solo_insercion solo lanza); la app no escribe la clase de una línea; hoy Drive nunca
// lleva alcohol (sin drive_prohibido_bq, sin drive_ok leído, solo «repartidor»; la lista de Envíos y Mandao trae el alcohol); clasificar quita el EBT; el
// mercado sin cupones; ninguna columna de fecha de nacimiento, de ID o de archivo que no se conozca. Cada caso mete UN defecto y el guardián tiene que
// fallar con SU mensaje (y solo ese); después se restaura y vuelve a quedar limpio.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholFinal) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-final.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholFinal';
const RUN = 'guardianes/run.mjs', M447 = 'packages/db/migrations/0447_operations_alcohol_idx.sql', M440 = 'packages/db/migrations/0440_alcohol_edad_id.sql';
const FIN447 = 'create index concurrently if not exists operations_alcohol_ciudad_idx on operations (city_id, sent_at desc) where alcohol;';
const mas = (sql) => [M447, FIN447, `${FIN447}\n${sql}`];
const QL = archivoUltimaFn('alcohol_quien_lleva'), QO = archivoUltimaFn('alcohol_quien_lleva_op'), DP = archivoUltimaFn('drive_prohibido'), RS = archivoUltimaFn('reparto_solo_insercion');
const COL = "  where_at      text not null check (where_at in ('puerta', 'mostrador', 'mesa')),";
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, RUN), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-final.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  // (1) F5: alcoholNoSeVende literal; Noche sin botella ni trago.
  [RUN, "if (m && /'(menu|shop|pedidos)'/.test(m[1]))", "if (m && /'(menu|shop)'/.test(m[1]))", 'aflojar alcoholNoSeVende (el alta de Noche con Pedidos)', 'alcoholNoSeVende cambió'],
  ['apps/web/lib/cobro/noche.ts', '  kinds: ["cover", "lista", "mesa", "vip", "evento", "fecha"],', '  kinds: ["cover", "lista", "mesa", "vip", "evento", "fecha", "botella"],', 'Noche vende botellas', 'KINDS_NOCHE no lleva botella ni trago'],
  ['apps/web/lib/cobro/noche.ts', '  kinds: ["cover", "lista", "mesa", "vip", "evento", "fecha"],', '  kinds: SEIS,', 'la lista de Noche deja de estar a la vista (el guardián no ve qué vende)', 'no encuentro las formas de cobro de Noche'],
  // (12) sinFechaDeNacimiento y sinImagenDeID no cambian.
  [RUN, 'fecha_nac\\w*|nacimiento|edad|age)\\s+(date', 'fecha_nac\\w*|edad|age)\\s+(date', 'aflojar sinFechaDeNacimiento (sin «nacimiento»)', 'sinFechaDeNacimiento cambió'],
  [RUN, '      if (!/noche|night/i.test(f)) continue;', '      if (!/noche-reservas/i.test(f)) continue;', 'aflojar sinImagenDeID (menos archivos)', 'sinImagenDeID cambió'],
  // (4) La llave del abogado.
  [...mas("insert into public.platform_config (key, value) values ('alcohol.abogado_ok', 'true'::jsonb);"), 'abrir el candado con una migración (con esquema)', 'una migración nombra alcohol.abogado_ok'],
  [...mas("insert into platform_config (key, value) select 'alcohol.abogado' || '_ok', 'true'::jsonb;"), 'abrir el candado por partes', 'una migración nombra alcohol.abogado_ok'],
  ['infra/pruebas/semilla/0053_legal.sql', "  ('entorno', '\"pruebas\"'::jsonb,", "  ('alcohol.abogado_ok', 'true'::jsonb, 'x', 'semilla'),\n  ('entorno', '\"pruebas\"'::jsonb,", 'la semilla pone la llave del abogado', 'el código, la semilla o un script nombran alcohol.abogado_ok'],
  // (5) y (13) Los disparadores, activos de verdad.
  [...mas('drop trigger operations_alcohol_edad on public.operations cascade;'), 'quitar un disparador con esquema y cascade', 'una migración posterior quita operations_alcohol_edad'],
  [...mas('create or replace trigger operation_lines_alcohol_venta after insert on operation_lines for each row when (false) execute function operation_lines_alcohol_venta();'), 'reemplazar un disparador por uno que nunca corre', 'operation_lines_alcohol_venta se reemplaza o se renombra'],
  [...mas('alter trigger payments_alcohol_obo on payments rename to payments_alcohol_obo_viejo;'), 'renombrar un disparador', 'payments_alcohol_obo se reemplaza o se renombra'],
  [...mas('alter table operations disable trigger user; update operations set alcohol = false where id = 0; alter table operations enable trigger user;'), 'apagar los disparadores de operations «para cargar datos» (y prenderlos después)', 'apaga disparadores de operations'],
  [...mas('alter table only public.payments enable replica trigger payments_alcohol_obo;'), 'dejar un disparador solo para réplica', 'apaga disparadores de payments'],
  [...mas("set session_replication_role = replica;"), 'apagar los disparadores de la sesión', 'pone session_replication_role'],
  [...mas('drop function if exists operations_alcohol_entregado() cascade;'), 'borrar la función (cascade se lleva el disparador)', 'borra la función operations_alcohol_entregado'],
  ['packages/db/migrations/0439_alcohol_articulos_reglas.sql', 'create trigger alcohol_rules_sin_truncate before truncate', 'create trigger alcohol_rules_sin_truncatex before truncate', 'vaciar las reglas con truncate', 'falta el disparador alcohol_rules_sin_truncate'],
  [RS, "begin raise exception '% es solo de inserción', tg_table_name; end $$;", "begin if tg_op = 'DELETE' then raise exception '% es solo de inserción', tg_table_name; end if; return new; end $$;", 'la historia deja editar (solo rechaza borrar)', 'reparto_solo_insercion solo lanza'],
  // (6) La clase de una línea la copia la base.
  ['apps/web/lib/mercado.ts', 'update operation_lines set weight_final = $2, weigh_photo_id = $3::uuid', 'update operation_lines set alcohol_class = null, weight_final = $2, weigh_photo_id = $3::uuid', 'la app vacía la clase de una línea', 'la app escribe operation_lines.alcohol_class'],
  // (10) Hoy Drive nunca lleva alcohol.
  [...mas('create or replace function drive_prohibido_bq(p_business text) returns jsonb language sql stable as $$ select null::jsonb $$;'), 'abrir Drive al alcohol sin el OK (F7)', 'existe drive_prohibido_bq'],
  [DP, 'x.age_min > 0', "x.age_min > 0 and not flag_en_ciudad('alcohol.drive', b.city_id)", 'Drive lleva 21+ con un interruptor', 'drive_prohibido consulta la licencia, la regla del negocio o un interruptor'],
  [DP, "'clase', 'alcohol', 'es'", "'clase', 'edad', 'es'", 'Drive ya no rechaza el 21+ como alcohol', 'drive_prohibido ya no rechaza todo artículo de 21+'],
  [...mas('create or replace function alcohol_drive_ok(p text) returns boolean language sql stable as $$ select coalesce((select r.drive_ok from business_alcohol_rules r where r.business_id = p order by r.id desc limit 1), false) $$;'), 'la base lee drive_ok', 'la base lee drive_ok o uber_ok'],
  [archivoUltimaFn('business_alcohol_rules_antes'), 'if new.drive_ok is distinct from coalesce(prev.drive_ok, false) or new.uber_ok', 'if false and new.drive_ok is distinct from coalesce(prev.drive_ok, false) or new.uber_ok', 'el negocio enciende drive_ok', 'drive_ok y uber_ok solo los cambia el equipo'],
  ['apps/web/lib/drive-clases.ts', 'export const CLASES_RESTRINGIDAS = [', 'export const COLUMNA_DRIVE = "drive_ok";\nexport const CLASES_RESTRINGIDAS = [', 'una lib lee drive_ok', 'una lib nombra drive_ok o uber_ok'],
  [QL, "              then 'repartidor' end\n", "              then 'repartidor' else 'drive' end\n", 'quien lleva: Drive', 'alcohol_quien_lleva responde algo distinto'],
  [QO, "then 'repartidor' end;", "then 'repartidor' else 'independiente' end;", 'quien lleva el pedido: el independiente', 'alcohol_quien_lleva_op responde algo distinto'],
  ['packages/db/migrations/0270_envios_mandao_tramos.sql', '{"k":"alcohol","es":"Alcohol o cigarrillos"', '{"k":"cigarrillos","es":"Alcohol o cigarrillos"', 'Envíos y Mandao sin el alcohol en la lista', 'la lista de fábrica de lo que no se manda'],
  // (11) Sin EBT ni cupones.
  ['apps/web/app/panel/acciones-alcohol.ts', 'age_min = 21, ebt = false, in_store_only = true', 'age_min = 21, in_store_only = true', 'clasificar alcohol sin quitar el EBT', 'le quita el EBT en la misma sentencia'],
  ['apps/web/lib/mercado.ts', 'export async function crearPedidoMercado(', 'const cuponMercado = (x: number) => x;\nvoid cuponMercado(0);\nexport async function crearPedidoMercado(', 'cupón en el mercado', 'el pedido del mercado aplica un cupón'],
  // (12) Privacidad: columnas.
  [M440, COL, `  id_number     text,\n${COL}`, 'guardar el número de la ID', 'alcohol_id_checks.id_number: la app no guarda'],
  [M440, COL, `  visto_on      date,\n${COL}`, 'una fecha nueva en una tabla de alcohol', 'alcohol_id_checks.visto_on es una fecha que este guardián no conoce'],
  [M440, COL, `  foto_key      text,\n${COL}`, 'guardar una foto en la revisión', 'alcohol_id_checks.foto_key guarda un archivo'],
  [...mas('alter table users add column if not exists fecha_nacimiento date;'), 'la fecha de nacimiento en la cuenta', 'users.fecha_nacimiento: la app no guarda'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} (el cierre del alcohol) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
