// E5 (BM) · Prueba al revés de rlsTablasDelicadas: (1) se siembra cada defecto (una tabla de la tanda 1 sin RLS o sin force, una política que deja ver
// todo, la vista que lee como su dueño, una función que toca una tabla con RLS y vuelve a correr como quien la llama, una tabla delicada nueva fuera de
// la lista, una consulta por db() suelto, quién pide declarado a mano o fuera de una transacción, la purga/fusión/exportación sin declarar) y el guardián
// tiene que fallar; se restaura. (2) Contra la base de la corrida, en UNA transacción que se deshace, como tolatino_app (set local role): sin declarar no
// ve ninguna fila; la persona solo las suyas; el negocio las de sus operaciones; el equipo y el sistema todas; un id mal armado nada; no puede escribir
// la fila de otra persona; la lectura no ve nada aunque declare; op_tiene_privado responde sin abrir la fila.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'rlsTablasDelicadas';
const J = 'packages/db/rls.json', M1 = 'packages/db/migrations/0391_rls_tablas_delicadas.sql', AC = 'apps/web/lib/acceso-db.ts', RP = 'apps/web/lib/repartidor-papeles.ts',
  PA = 'apps/web/lib/papeles-admin.ts', PU = 'apps/web/lib/datos/purgar.ts', FU = 'apps/web/lib/datos/fusionar.ts', EX = 'apps/web/lib/datos/exportar.ts', IN = 'apps/web/lib/inscripciones.ts',
  CF = 'apps/web/lib/citas-flujo.ts', AU = 'apps/web/app/admin/acciones-usuarios.ts', NUEVA = nuevaMigracion(),
  M53 = 'packages/db/migrations/0453_acceso_exigir_persona_cerrada.sql', M68 = 'packages/db/migrations/0468_acceso_firmado.sql', INS = 'apps/web/instrumentation.ts';
// 14 dic · La migración sembrada es la MÁS NUEVA (un número después de la última), como lo sería una de verdad: con un número fijo viejo (0399), una
// función que una migración posterior redefine (driver_papeles_falta en 0449) dejaba de ser la «última definición» y el caso ya no medía nada.
function nuevaMigracion() {
  const d = 'packages/db/migrations', u = fs.readdirSync(path.join(R, d)).filter((x) => /^\d{4}_.*\.sql$/.test(x) && !x.includes('_zz_')).sort().pop();
  return `${d}/${String(Number(u.slice(0, 4)) + 1).padStart(4, '0')}_zz_alreves_rls.sql`;
}
const casos = [
  [J, '    "op_private": {', '    "zz_op_private": {'],
  [J, '"driver_background_events": { "clase": "antecedentes", "politica": "sistema"', '"driver_background_events": { "clase": "antecedentes", "politica": "persona"'],
  [J, '    "payments": { "clase": "pago", "tanda": 2,', '    "payments": { "clase": "pago", "tanda": 1,'],
  [M1, 'alter table op_private force row level security;\n', ''],
  [M1, 'alter table driver_background_events enable row level security;\n', ''],
  [M1, 'create policy acceso on driver_documents to tolatino_app\n  using (acceso_ve_todo() or user_id = acceso_usuario())', 'create policy acceso on driver_documents to tolatino_app\n  using (true)'],
  [M1, 'create policy acceso on driver_background_checks to tolatino_app', 'create policy acceso on driver_background_checks'],
  [M1, '|sistema:[a-z0-9][a-z0-9_.-]{0,59})$\' $$;', '|sistema:[a-z0-9][a-z0-9_.-]{0,59}|usuario:.*)$\' $$;'],
  [M1, 'alter view driver_documents_now set (security_invoker = true);\n', ''],
  [M1, 'create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql security definer set search_path', 'create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql set search_path'],
  [M1, "  perform acceso_exigir_sistema('papeles_barrido'); -- el barrido\n", ''],
  [M1, "  perform acceso_exigir_sistema('antecedentes_aplicar');", "  perform acceso_exigir_persona(null, 'antecedentes_aplicar');"],
  [M1, "acceso_texto() ~ '^sistema:[a-z0-9][a-z0-9_.-]{0,59}$') then\n    raise exception 'acceso: % la llama solo el sistema", "acceso_ve_todo()) then\n    raise exception 'acceso: % la llama solo el sistema"],
  [M1, "declare k driver_background_checks; a text;\nbegin\n  perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir');", "declare k driver_background_checks; a text;\nbegin\n  begin perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); exception when others then null; end;"],
  [M1, "  perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); -- la persona de Confianza que decide, la misma que declaró", "  -- perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); -- la persona de Confianza que decide, la misma que declaró"],
  [M1, "  perform acceso_exigir_persona(u, 'driver_indep_al_dia');", "  perform 1; perform acceso_exigir_persona(u, 'driver_indep_al_dia');"],
  [M1, "where r.rolname = session_user), false) $$;", "where r.rolname = current_user), false) $$;"],
  // Seguridad · S-21 · acceso_exigir_persona responde sí o no (nunca nulo): comparación cerrada, persona no nula, coalesce y ruta fija.
  [M53, 'acceso_usuario() is not distinct from p_usuario), false) then', 'acceso_usuario() = p_usuario), false) then'],
  [M53, '(p_usuario is not null and acceso_usuario() is not distinct from p_usuario)', '(acceso_usuario() is not distinct from p_usuario)'],
  [M53, 'if not coalesce(acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() is not distinct from p_usuario), false) then', 'if not (acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() = p_usuario)) then'],
  [M53, 'returns void language plpgsql stable set search_path = public, pg_temp as $$', 'returns void language plpgsql stable as $$'],
  [M1, "returns boolean language sql stable set search_path = pg_catalog, pg_temp\n  as $$ select coalesce((select r.rolsuper from pg_catalog.pg_roles r", "returns boolean language sql stable\n  as $$ select coalesce((select r.rolsuper from pg_roles r"],
  ['infra/produccion/compose-base.yml', '      POSTGRES_USER: tolatino\n', '      POSTGRES_USER: tolatino_migra\n'],
  ['packages/db/migrar.sh', '-U tolatino -d tolatino -qAt', '-U tolatino_migra -d tolatino -qAt'],
  ['infra/pruebas/docker-compose.yml', '      POSTGRES_USER: tolatino\n', '      POSTGRES_USER: tolatino_migra\n'],
  // acceso_texto() sin ruta fija, en su definición vigente (0468: la que verifica la firma; 0392 fijaba la de 0391).
  [M68, 'parallel restricted security definer set search_path = pg_catalog, pg_temp as $$', 'parallel restricted security definer as $$'],
  ['packages/db/migrations/0392_acceso_ruta_fija.sql', 'alter function acceso_exigir_equipo(uuid, text) set search_path = public, pg_temp;', 'alter function acceso_exigir_equipo(uuid, text) set search_path = pg_temp, public;'],
  [PA, 'export async function papelesPorVencer(', 'export async function zzComillas() { return db().query("select 1 from driver_documents limit 1"); }\nexport async function papelesPorVencer('],
  [PA, 'export async function papelesPorVencer(', "export async function zzSimples(c: { query: (s: string) => unknown }) { await Promise.resolve(); return c.query('select count(*) from op_private'); }\nexport async function papelesPorVencer("],
  [M1, 'alter function driver_documents_antes() security definer set search_path = public, pg_temp;\n', ''],
  [M1, 'returns boolean language sql stable security definer set search_path = public, pg_temp\n  as $$ select exists (select 1 from op_private', 'returns boolean language sql stable\n  as $$ select exists (select 1 from op_private'],
  [AC, "select set_config('tolatino.acceso', $1, true) is not null", "select set_config('tolatino.acceso', $1, false) is not null"],
  [AC, 'if (x?.en_tx !== true) throw ', 'if (x?.en_tx === null) throw '],
  [AC, 'const ETIQUETA = /^[a-z0-9][a-z0-9_.-]{0,59}$/;', 'const ETIQUETA = /^.{1,60}$/;'],
  [RP, 'await qAcceso(BARRIDO, `update driver_documents set aviso_dias = $2', 'await db().query(`update driver_documents set aviso_dias = $2'],
  [RP, 'const conFila = new Set(viejos.length ? (await qAcceso<{ k: string }>(BARRIDO, `select object_key', 'const conFila = new Set(viejos.length ? (await db().query<{ k: string }>(`select object_key'],
  [PA, 'qAcceso<', 'db().query<'],
  [PA, 'qAcceso<PapelPorVencer>({ equipo: s.id }, SQL_POR_VENCER,', 'db().query<PapelPorVencer>(SQL_POR_VENCER,'],
  [PU, '    await ponerAcceso(c, { sistema: "purga" }); // E5 · también las tablas con RLS\n', ''],
  [FU, '  await ponerAcceso(c, { sistema: "fusion" });', '  await Promise.resolve();'],
  [EX, ' await ponerAcceso(t, { sistema: "exportar" }); return hacer(t);', ' return hacer(t);'],
  [AU, '    await ponerAcceso(c, { equipo: s.id }); //', '    //'],
  [IN, 'await ponerAcceso(c, { usuario: userId });', 'await Promise.resolve();'],
  // Seguridad · S-03 · quién pide va firmado y la base solo cree lo que verifica.
  [AC, "set_config('tolatino.acceso_firma', $2, true) is not null as ok`,\n    [texto, firmaAcceso(texto, x.pid, x.us, llave)]", "set_config('zz', $2, true) is not null as ok`,\n    [texto, '']"],
  [AC, 'if (!LLAVE.test(h)) throw new Error(', 'if (!LLAVE.test(h)) return Buffer.from("0"); if (!h) throw new Error('],
  [AC, '.update(`${texto}|${pid}|${microsegundos}`, "utf8")', '.update(`${texto}`, "utf8")'],
  [M68, "then\n    return '';\n  end if;\n  return t;", "then\n    return t;\n  end if;\n  return t;"],
  [M68, "revoke all on table acceso_llave from tolatino_app, tolatino_lectura, tolatino_monitor;\n", ''],
  [M68, 'stable parallel restricted security definer set search_path = pg_catalog, pg_temp as $$', 'stable parallel safe set search_path = pg_catalog, pg_temp as $$'],
  [M68, 'alter function acceso_usuario() parallel restricted;\n', ''],
  [INS, '.entornoActual() === "produccion" && !/^[0-9a-f]{64,128}$/i', '.entornoActual() === "zz" && !/^[0-9a-f]{64,128}$/i'],
  ['infra/produccion/deploy.sh', '  export DB_ACCESO_LLAVE="$(envval DB_ACCESO_LLAVE)"\n', ''],
  ['packages/db/roles.sh', 'insert into acceso_llave (id, llave)', 'insert into zz_llave (id, llave)'],
  ['infra/pruebas/deploy.sh', "\n  DB_ACCESO_LLAVE=$(grep -m1 '^DB_ACCESO_LLAVE=' \"$ENV_FILE\" | cut -d= -f2-) \\", ''],
  ['infra/produccion/compose-app.yml', '      DB_ACCESO_LLAVE: ${DB_ACCESO_LLAVE}\n', ''],
  [CF, 'async function borrarNotas() {\n', 'async function borrarNotas() {\n  await db().query(`select set_config(\'tolatino.acceso\', \'sistema:x\', false)`);\n'],
];
// Cada una con lo que el guardián tiene que nombrar (no basta con que falle: tiene que fallar por ESO).
const nuevas = [
  ['create table zz_alreves_kid_notes (id bigint primary key, note_enc bytea);', /clase delicada/],
  ['create table zz_alreves_messages (id bigint primary key, body text);', /clase delicada/],
  ['alter table businesses add column if not exists bank_last4 text;', /dato delicado/],
  ['create or replace function zz_escribe_como_dueno() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin update driver_documents set aviso_dias = 0 where false; end $$;', /acceso_exigir/],
  ["create or replace function zz_dinamico() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin execute format('update %I set aviso_dias = 0 where false', 'driver_documents'); end $$;", /acceso_exigir/],
  ['create or replace function zz_vacia() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin truncate zz_algo; end $$;', /acceso_exigir/],
  ['create or replace function zz_comillas() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin update "driver_documents" set aviso_dias = 0 where false; end $$;', /acceso_exigir/],
  ["create or replace function zz_copia() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin copy driver_documents (aviso_dias) from '/tmp/x'; end $$;", /acceso_exigir/],
  ["create or replace function zz_tarde() returns void language plpgsql security definer set search_path = public, pg_temp as $$ declare x int; begin x := 1; begin perform acceso_exigir_sistema('zz'); end; delete from driver_documents where false; end $$;", /acceso_exigir/],
  ["create or replace function driver_papeles_falta(u uuid) returns text language sql stable as $$ select '' from driver_documents limit 0 $$;", /no corre como su dueño/],
  ['create or replace view zz_alreves_docs as select user_id from driver_documents;', /security_invoker/],
  ['alter table op_private no force row level security;', /RLS encendida y forzada/],
  ['drop policy if exists acceso on driver_documents;', /una sola política/],
  ["create or replace function zz_cadena() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin raise notice '--'; update driver_documents set aviso_dias = 0 where false; end $$;", /acceso_exigir/],
  ['create or replace function zz_borra() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin drop table if exists zz_x; end $$;', /acceso_exigir/],
  ['create or replace function zz_altera() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin alter table driver_documents disable trigger all; end $$;', /acceso_exigir/],
  ['create or replace function zz_llama() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin call zz_proc(); end $$;', /acceso_exigir/],
  ["create or replace function acceso_exigir_sistema(p_que text) returns void language plpgsql stable as $$\nbegin\n  if not (acceso_es_dueno() or acceso_texto() ~ '^sistema:[a-z0-9][a-z0-9_.-]{0,59}$') then\n    raise exception 'acceso: % sistema', p_que using errcode = '42501';\n  end if;\nend $$;", /acceso_exigir_sistema\(\) sin search_path fijo/],
  // Seguridad · S-21 · una exigencia con «if not (…)» compara quién pide de forma cerrada (sí o no, nunca nulo), en cualquier función.
  ["create or replace function zz_exige_abierta(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or acceso_usuario() = p_by) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_negocio(p_b text) returns void language plpgsql stable as $$ begin if not (p_b = acceso_negocio()) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function acceso_exigir_zz(p_u uuid) returns boolean language sql stable as $$ select acceso_usuario() <> p_u $$;", /S-21/],
  ["create or replace function zz_exige_espacios(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or acceso_usuario ( ) = p_by) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_select(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or p_by = (select acceso_usuario())) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_positiva(p_by uuid) returns void language plpgsql stable as $$ begin if acceso_usuario() <> p_by then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  // Seguridad · S-03 · la base vuelve a creer el texto sin firma, otra función o una política lo lee directo, o la llave queda al alcance de la app.
  ["create or replace function acceso_texto() returns text language sql stable parallel safe set search_path = pg_catalog, pg_temp as $$ select coalesce(current_setting('tolatino.acceso', true), '') $$;", /última acceso_texto\(\) verifica la firma/],
  ["create or replace function zz_lee() returns text language sql stable as $$ select current_setting('tolatino.acceso', true) $$;", /zz_lee\(\) lee «tolatino\.acceso» sin pasar por la verificación/],
  ["create policy zz on op_private to tolatino_app using (current_setting('tolatino.acceso', true) <> '') with check (true);", /política lee «tolatino\.acceso» directo/],
  ['grant select on acceso_llave to tolatino_app;', /acceso_llave la lee solo el dueño/],
  ['grant select on all tables in schema public to tolatino_lectura;', /acceso_llave la lee solo el dueño/],
  ["create or replace function acceso_negocio() returns text language sql stable parallel safe as $$ select null::text $$;", /acceso_negocio\(\) parallel restricted/],
  ["create or replace function zz_exige_elsif(p_b text) returns void language plpgsql stable as $$ begin if p_b is null then return; elsif acceso_negocio() != p_b then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
];
let bien = 0, total = 0;
const guardian = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return { falla: false, out: '', lineas: [] }; } catch (e) { const lineas = String(e.stderr).split('\n').filter((l) => l.includes(`[${G}]`) && !l.startsWith('⚠')); return { falla: true, out: lineas[0] || String(e.stderr).split('\n').find((l) => l.includes('[')) || '', lineas }; } };
for (const [f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r.falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 60)})${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (r.falla) bien++;
}
for (const [sql, esperado] of nuevas) {
  total++;
  const ruta = path.join(R, NUEVA);
  if (fs.existsSync(ruta)) { console.log(`  ✗ ${G}: ${NUEVA} ya existe (no la piso)`); continue; }
  fs.writeFileSync(ruta, `begin;\n${sql}\ncommit;\n`);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (migración nueva: ${sql.slice(0, 90)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}

// (2) Contra la base, en una transacción que se deshace (nada queda): el dueño siembra, y como tolatino_app (set local role) se mira qué ve cada quien.
let base = null; try { base = ENT.DB; } catch { base = null; }
if (!base) { total++; console.log(`  ✗ ${G}: sin base de la corrida (PRUEBAS_DB_CONT): la parte contra la base no corrió`); }
else {
  const [t1, t2] = require('../lib/telefono-libre.cjs').telefonosLibres('570555', 2).map((x) => '+1' + x); // dos libres (la transacción se deshace)
  // Seguridad · S-03 · Quién pide va firmado (lib/acceso-db.ts): aquí se firma igual, con la llave de la base, en una función temporal; y una firma hecha
  // en OTRA transacción de esta misma conexión (firma_vieja) para comprobar que no sirve en esta.
  const sql = `\\set ON_ERROR_STOP 1
select encode(hmac(convert_to('sistema:alreves|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), (select llave from acceso_llave where id = 1), 'sha256'), 'hex') as firma_vieja \\gset
begin;
update feature_flags set enabled = true, scope = 'all' where key = 'reparto.independientes';
with a as (insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('${t1}', now(), 'Uno', 'Rls', 'hzl', true), ('${t2}', now(), 'Dos', 'Rls', 'hzl', true) returning id, phone)
select set_config('zz.u1', (select id::text from a where phone = '${t1}'), true) is not null and set_config('zz.u2', (select id::text from a where phone = '${t2}'), true) is not null as sembrado;
insert into driver_profiles (user_id, city_id, display_name) values (current_setting('zz.u1')::uuid, 'hzl', 'Uno'), (current_setting('zz.u2')::uuid, 'hzl', 'Dos');
insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on)
  select u::uuid, 'hzl', 'license', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200 from unnest(array[current_setting('zz.u1'), current_setting('zz.u2')]) u;
select set_config('zz.op', (select o.id::text from operations o where o.user_id is not null and o.business_id is not null and not exists (select 1 from op_private p where p.operation_id = o.id) order by o.id limit 1), true) is not null as op;
select set_config('zz.ou', (select user_id::text from operations where id = current_setting('zz.op')::bigint), true) is not null and set_config('zz.ob', (select business_id from operations where id = current_setting('zz.op')::bigint), true) is not null as op2;
insert into op_private (operation_id, reason, note_enc) values (current_setting('zz.op')::bigint, 'destinatario', null);
select set_config('zz.k', coalesce((select encode(llave, 'hex') from acceso_llave where id = 1), ''), true) is not null as llave;
create function pg_temp.zz_firmar(t text) returns boolean language sql volatile as $f$ select set_config('tolatino.acceso', t, true) is not null and set_config('tolatino.acceso_firma', encode(hmac(convert_to(t || '|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), decode(current_setting('zz.k'), 'hex'), 'sha256'), 'hex'), true) is not null $f$;
set local role tolatino_app;
select 'sin:' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private) || ':' || (select count(*) from driver_documents_now) || ':' || op_tiene_privado(current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
select 'u1:' || (select count(*) from driver_documents where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_documents where user_id <> current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_documents_now where user_id = current_setting('zz.u2')::uuid);
with x as (update driver_documents set aviso_dias = aviso_dias where user_id = current_setting('zz.u2')::uuid returning 1) select 'upd:' || count(*) from x;
savepoint s1;
\\set ON_ERROR_STOP 0
insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values (current_setting('zz.u2')::uuid, 'hzl', 'insurance', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200);
\\set ON_ERROR_STOP 1
rollback to savepoint s1;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.ou'));
select 'ou:' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || (select count(*) from op_private p join operations o on o.id = p.operation_id where o.user_id <> current_setting('zz.ou')::uuid);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
select 'ob:' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private p join operations o on o.id = p.operation_id where o.business_id is distinct from current_setting('zz.ob'));
select pg_temp.zz_firmar('sistema:alreves');
select 'sis:' || ((select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) = 2) || ':' || ((select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) = 1);
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
select 'eq:' || ((select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) = 2);
select pg_temp.zz_firmar('equipo:no-es-uuid');
select 'malo:' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1') || ' or true');
select 'inyecta:' || (select count(*) from driver_documents);
select set_config('tolatino.acceso', 'sistema:alreves', true) is not null and set_config('tolatino.acceso_firma', '', true) is not null;
select 'sinfirma:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || acceso_ve_todo();
select set_config('tolatino.acceso_firma', encode(hmac(convert_to('sistema:alreves|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), gen_random_bytes(32), 'sha256'), 'hex'), true) is not null;
select 'otrallave:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select set_config('tolatino.acceso_firma', :'firma_vieja', true) is not null;
select 'otratx:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select set_config('tolatino.acceso_firma', encode(hmac(convert_to('sistema:alreves|' || (pg_backend_pid() + 1) || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), decode(current_setting('zz.k'), 'hex'), 'sha256'), 'hex'), true) is not null;
select 'otraconex:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1')) and set_config('tolatino.acceso', 'sistema:alreves', true) is not null;
select 'cambiado:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('sistema:alreves');
select 'firmado:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
do $g$ begin perform 1 from acceso_llave; perform set_config('zz.k1', 'lee', true); exception when insufficient_privilege then perform set_config('zz.k1', 'negado', true); end $g$;
select 'llave:' || current_setting('zz.k1');
reset role;
-- Las funciones como su dueño que escriben exigen quién pide. Con la SESIÓN de la app (no set role: el dueño pasa por ser la sesión).
set local session authorization tolatino_app;
select pg_temp.zz_firmar('');
do $g$ begin perform papeles_barrido(1); perform set_config('zz.g1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g1', 'negado', true); when others then perform set_config('zz.g1', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform antecedentes_aplicar(0, 'clear', 'clear', null); perform set_config('zz.g2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g2', 'negado', true); when others then perform set_config('zz.g2', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u2'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g3', 'negado', true); when others then perform set_config('zz.g3', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g4', 'negado', true); when others then perform set_config('zz.g4', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
do $g$ begin perform antecedentes_retirar(0, gen_random_uuid()); perform set_config('zz.g5', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g5', 'negado', true); when others then perform set_config('zz.g5', 'otro:' || sqlstate, true); end $g$;
select set_config('zz.st', gen_random_uuid()::text, true) is not null;
select pg_temp.zz_firmar('equipo:' || current_setting('zz.st'));
do $g$ begin perform antecedentes_decidir(0, current_setting('zz.st')::uuid, 'approve'); perform set_config('zz.g7', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g7', 'negado', true); when others then perform set_config('zz.g7', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform antecedentes_aplicar(0, 'clear', 'clear', null); perform set_config('zz.g8', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g8', 'negado', true); when others then perform set_config('zz.g8', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('');
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g9', 'negado', true); when others then perform set_config('zz.g9', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g10', 'negado', true); when others then perform set_config('zz.g10', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $g$ begin perform acceso_exigir_persona(null, 'zz'); perform set_config('zz.g11', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g11', 'negado', true); when others then perform set_config('zz.g11', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('sistema:alreves');
do $g$ begin perform papeles_barrido(1); perform set_config('zz.g6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g6', 'negado', true); when others then perform set_config('zz.g6', 'otro:' || sqlstate, true); end $g$;
select 'exige:' || current_setting('zz.g1', true) || ':' || current_setting('zz.g2', true) || ':' || current_setting('zz.g3', true) || ':' || current_setting('zz.g4', true) || ':' || current_setting('zz.g5', true) || ':' || current_setting('zz.g6', true) || ':' || current_setting('zz.g7', true) || ':' || current_setting('zz.g8', true) || ':' || current_setting('zz.g9', true) || ':' || current_setting('zz.g10', true) || ':' || current_setting('zz.g11', true);
reset session authorization;
set local role tolatino_lectura;
select pg_temp.zz_firmar('sistema:alreves');
select 'lec:' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private) || ':' || (select count(*) from driver_documents_now);
rollback;
`;
  const r = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { input: sql, encoding: 'utf8' });
  const out = String(r.stdout), err = String(r.stderr);
  const v = (k) => (new RegExp(`^${k}:(.*)$`, 'm').exec(out) ?? [])[1] ?? null;
  const ver = [
    ['sin', (x) => x === '0:0:0:true', 'sin declarar quién pide: ninguna fila (papeles, op_private, la vista); op_tiene_privado sí responde'],
    ['u1', (x) => x === '1:0:0', 'la persona ve solo sus papeles (ni los de otra, ni por la vista)'],
    ['upd', (x) => x === '0', 'la persona no puede tocar el papel de otra (update: 0 filas)'],
    ['ou', (x) => x === '1:0', 'la persona ve lo privado de SU operación y nada de las de otros'],
    ['ob', (x) => x === '1:0:0', 'el negocio ve lo privado de sus operaciones; ningún papel de repartidor; nada de otros negocios'],
    ['sis', (x) => x === 'true:true', 'el sistema (barrido, webhook, purga) ve todo'],
    ['eq', (x) => x === 'true', 'el equipo ve todo'],
    ['malo', (x) => x === '0:0', 'un id mal armado no ve nada'],
    ['inyecta', (x) => x === '0', 'un texto pegado al id no ve nada'],
    ['sinfirma', (x) => x === '0:0:false', 'Seguridad · S-03 · el texto sin su firma: nada visible (y acceso_ve_todo() falso)'],
    ['otrallave', (x) => x === '0:0', 'Seguridad · S-03 · firmado con otra llave: nada visible'],
    ['otratx', (x) => x === '0:0', 'Seguridad · S-03 · la firma de OTRA transacción (misma conexión): nada visible'],
    ['otraconex', (x) => x === '0:0', 'Seguridad · S-03 · la firma de otra conexión (otro pid): nada visible'],
    ['cambiado', (x) => x === '0:0', 'Seguridad · S-03 · la firma de un texto y otro texto declarado: nada visible'],
    ['firmado', (x) => x === '2:1', 'Seguridad · S-03 · el mismo texto, firmado para esta transacción: el sistema ve todo'],
    ['llave', (x) => x === 'negado', 'Seguridad · S-03 · el rol de la app no lee la llave (acceso_llave)'],
    ['exige', (x) => /^negado:negado:negado:paso:negado:paso:otro:P0001:negado:negado:negado:negado$/.test(x), 'las funciones como su dueño que escriben exigen quién pide: sin declarar (barrido, webhook, y la de la persona: driver_indep_al_dia; Seguridad · S-21), declarado como negocio (la de la persona), la persona sin id (acceso_exigir_persona(null)), otra persona, otro del equipo, el equipo llamando lo del sistema (antecedentes_aplicar) → 42501; la persona lo suyo, el sistema y la persona del equipo que decide con su propio id (antecedentes_decidir pasa la exigencia y choca después: la verificación 0 no existe) sí'],
    ['lec', (x) => x === '0:0:0', 'la lectura no ve nada aunque declare al sistema (ni por la vista driver_documents_now)'],
  ];
  if (r.status !== 0) { total++; console.log(`  ✗ base: la transacción de prueba no corrió (${r.status}): ${err.trim().slice(0, 300)}`); }
  for (const [k, ok, que] of ver) { total++; const x = v(k); const si = x !== null && ok(x); console.log(`  ${si ? '✓' : '✗'} base: ${que}${si ? '' : ` → ${k}: ${x ?? '(sin salida)'}`}`); if (si) bien++; }
  total++;
  const negada = /new row violates row-level security policy/.test(err);
  console.log(`  ${negada ? '✓' : '✗'} base: la persona no puede escribir una fila de otra (with check)${negada ? '' : ' → ' + err.trim().slice(0, 200)}`); if (negada) bien++;
}
console.log(`\n${bien}/${total} al revés`);
require('../lib/alreves-fin.cjs')(R, { heredar: true });
if (bien !== total) process.exit(1);
