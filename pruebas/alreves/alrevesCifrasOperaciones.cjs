// Seguridad · S-36 · Prueba al revés de cifrasDeOperaciones: (1) se siembra cada defecto (una clave o una columna de más en operations_cifras, «details»
// entero, la vista con otra tabla, una columna de persona en la lista, otra vista de la lista que lee «details») y el guardián cae por ESO; se restaura.
// (2) Contra la base de la corrida, en una transacción que se deshace: una operación con de todo en «details» sale por la vista solo con sus cifras, y el
// rol de Analítica no lee ni escribe nada más.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'cifrasDeOperaciones';
const J = 'packages/db/lectura.json', M8 = 'packages/db/migrations/1300_cifras_de_mayoreo.sql';
const D = 'packages/db/migrations', ultima = fs.readdirSync(path.join(R, D)).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort().pop();
const NUEVA = `${D}/${String(Number(ultima.slice(0, 4)) + 1).padStart(4, '0')}_zz_alreves_cifras.sql`;
let bien = 0, total = 0;
const di = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${G} ${que}${ok ? '' : ' → ' + extra.slice(0, 260)}`); };
const guardian = () => { const r = spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8' }); return { falla: r.status !== 0, out: String(r.stderr) + String(r.stdout) }; };
{ const r = guardian(); di(!r.falla, 'en verde sobre el árbol sin tocar', r.out); }
const casos = [
  [M8, "o.details->>'como' as como,", "o.details->>'como' as como, o.details->>'para' as para,", /saca «o\.details->>'para' as para»/, 'una clave de más'],
  [M8, "         case when coalesce(o.details->'seguro'", "         o.details->'seguro' as seguro, case when coalesce(o.details->'seguro'", /saca «o\.details->'seguro' as seguro»/, 'el seguro entero'],
  [M8, "         case when coalesce(o.details->'seguro'", "         o.details->'seguro'->>'kind' as seguro_kind, case when coalesce(o.details->'seguro'", /saca «o\.details->'seguro'->>'kind' as seguro_kind»/, 'la clase del seguro'],
  [M8, "case when coalesce(o.details->'seguro'->>'kind', '') <> 'none' then o.details->'seguro'->>'acepta' end", "case when o.details->'seguro'->>'kind' <> 'none' then o.details->'seguro'->>'acepta' end", /ya no saca «case when coalesce/, 'la cita ya purgada deja de contar'],
  [M8, "(o.details ? 'mayoreo') as mayoreo", "o.details->'mayoreo' as mayoreo", /saca «o\.details->'mayoreo' as mayoreo»/, 'lo que dice el mayoreo'],
  [M8, 'o.cancelled_by, o.cancel_reason,', 'o.cancelled_by, o.cancel_reason, o.details,', /saca «o\.details»/, '«details» entero'],
  [M8, 'o.cancelled_by, o.cancel_reason,', 'o.cancelled_by, o.cancel_reason, o.customer_note,', /saca «o\.customer_note»/, 'una columna de más'],
  [M8, '    from operations o;', '    from operations o join users u on u.id = o.user_id;', /sin otra tabla/, 'otra tabla'],
  [J, '"lee": ["business_id", "cancelled_at",', '"lee": ["details", "business_id", "cancelled_at",', /operations\.details no es una cifra/, '«details» en la lista'],
  [J, '"lee": ["created_at", "home_city_id", "id", "is_test",', '"lee": ["created_at", "email", "home_city_id", "id", "is_test",', /users\.email no es una cifra/, 'el correo en la lista'],
];
for (const [f, a, b, esperado, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { di(false, que, `no encontré una sola vez en ${f}: ${a}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  di(r.falla && esperado.test(r.out), `al revés (${que})`, r.out);
}
for (const [sql, esperado, que] of [
  ["create or replace view operations_cifras as select o.id, o.details->>'nota' as nota from operations o;", /saca «o\.details->>'nota' as nota»/, 'una migración nueva la redefine'],
  ["create or replace view evt_sobreventa as select o.id, o.details from operations o;", /la vista evt_sobreventa está en la lista de Analítica y lee «details»/, 'otra vista de la lista'],
]) {
  const ruta = path.join(R, NUEVA);
  if (fs.existsSync(ruta)) { di(false, que, 'el archivo ya existe'); continue; }
  fs.writeFileSync(ruta, `begin;\n${sql}\ncommit;\n`);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  di(r.falla && esperado.test(r.out), `al revés (${que})`, r.out);
}
// (2) Contra la base.
let base = null; try { base = ENT.DB; } catch { base = null; }
if (!base) di(false, 'contra la base', 'sin base de la corrida (PRUEBAS_DB_CONT)');
else {
  const sql = `\\set ON_ERROR_STOP 1
begin;
select set_config('zz.op', (select o.id::text from operations o order by o.id limit 1), true) is not null as hay \\gset
set local session_replication_role = replica;
update operations set details = '{"rubro":"zzr","k":"zzk","para":"zzpara","nota":"zznota","seguro":{"kind":"zzkind","acepta":true,"insurer":"zzaseg","last4":"zz44"}}'::jsonb where id = current_setting('zz.op')::bigint;
create function pg_temp.zz(s jsonb) returns text language plpgsql as $$ begin
  update operations set details = jsonb_build_object('rubro', 'salud') || case when s is null then '{}'::jsonb else jsonb_build_object('seguro', s) end where id = current_setting('zz.op')::bigint;
  return coalesce((select seguro_acepta from operations_cifras where id = current_setting('zz.op')::bigint), 'nulo'); end $$;
select 'seguro:' || concat_ws(' ', pg_temp.zz('{"acepta":true}'), pg_temp.zz('{"acepta":false}'), pg_temp.zz('{"kind":"ppo","acepta":true}'), pg_temp.zz('{"kind":"none","acepta":false}'), pg_temp.zz(null));
update operations set details = '{"rubro":"zzr","k":"zzk","para":"zzpara","nota":"zznota","seguro":{"kind":"zzkind","acepta":true,"insurer":"zzaseg","last4":"zz44"}}'::jsonb where id = current_setting('zz.op')::bigint;
set local role tolatino_lectura;
select 'fila:' || row_to_json(v)::text from operations_cifras v where id = current_setting('zz.op')::bigint;
do $$ declare q text; r text := ''; begin
  foreach q in array array['select details from operations', 'select email from users', 'update operations_cifras set status = status', 'delete from operations_cifras'] loop
    begin execute q || case when q like 'select%' then ' limit 0' else ' where false' end; r := r || 'PUDO '; exception when insufficient_privilege then r := r || 'negado '; end;
  end loop; perform set_config('zz.r', r, true); end $$;
select 'puertas:' || current_setting('zz.r');
rollback;`;
  const r = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { input: sql, encoding: 'utf8' });
  const fila = /^fila:(.*)$/m.exec(r.stdout)?.[1] ?? '', todo = String(r.stdout) + String(r.stderr);
  di(/"rubro":"zzr"/.test(fila) && /"k":"zzk"/.test(fila) && /"seguro_acepta":"true"/.test(fila), 'base: la vista da las cifras', todo);
  di(!!fila && !/zzpara|zznota|zzkind|zzaseg|zz44/.test(fila), 'base: y nada más de «details»', todo);
  di(/^seguro:true false true nulo nulo$/m.test(r.stdout), 'base: una cita ya purgada (solo «acepta») cuenta igual; quien paga por su cuenta, no', todo);
  di(/^puertas:negado negado negado negado $/m.test(r.stdout), 'base: el rol de Analítica no lee «details» ni el correo, y no escribe', todo);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`\n${bien}/${total} al revés · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
