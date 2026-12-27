// Prueba al revés de licenciaVigente (23 dic · Seguridad · S-36): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, L = 'apps/web/lib/', DM = 'packages/db/migrations/', G = 'licenciaVigente';
const M7 = DM + '0807_licencia_vigente.sql', M21 = DM + '0821_servicios_de_abogado.sql', M34 = DM + '1234_licencia_vale.sql', M79 = DM + '1379_permiso_guarda_su_plan.sql', M60 = DM + '1260_permiso_vigente_una_sola.sql', VAL = " and l.status = 'valid' and licencia_vale(l.id)";
const GUARDA = 'language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$';
const FIRMA = '(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable';
const FIRMA_P = '(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable';
const CUERPO = fs.readFileSync(path.join(R, M7), 'utf8').match(/function licencia_vale[\s\S]*?\$\$([\s\S]*?)\$\$/)[1];
// [archivo, texto a cambiar o null (se crea), por qué, qué defecto]
const casos = [
  // La clase: un lector que da por buena una licencia solo por su sello.
  [L + 'pro-publico.ts', "l.member_id = m.id" + VAL, "l.member_id = m.id and l.status = 'valid'", 'la ficha de Profesionales'],
  [L + 'transporte.ts', " and l.status = 'valid' and licencia_con_fecha(l.id, ${momento})", " and l.status = 'valid'", 'el transporte'],
  [L + 'ninos.ts', "l.status = 'valid' and licencia_vale(l.id) and", "l.status = 'valid' and", 'la guardería'],
  [L + 'admin-analitica.ts', "l.status = 'valid' and licencia_vale(l.id))::int as vigentes,", "l.status = 'valid')::int as vigentes,", 'las cifras'],
  [L + 'trans-publico.ts', "l.status = 'valid' and licencia_vale(l.id)", "l.status in ('valid', 'review')", 'escrito con una lista'],
  ['apps/web/app/panel/acciones.ts', "l.status = 'valid' and licencia_vale(l.id) as vigente", "l.status = 'valid' as vigente", 'la renovación en el panel'],
  [L + 'ninos.ts', "(l.status = 'valid') desc", "(l.id > 0) desc", 'una excepción que ya no hace falta'],
  [DM + '1302_quien_puede_atender.sql', "l.status = 'valid' and licencia_vale(l.id, p_at)))", "l.status = 'valid'))", 'quien atiende, solo por su sello'],
  [L + 'alreves-lic.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select 1 from licenses where business_id = $1 and status = \'valid\'`, [n]);\n', 'un lector nuevo sin alias'],
  [L + 'alreves-lic.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`select 1 from tickets t join licenses zl on true where zl.business_id = $1 and zl.status <> \'valid\' and t.status = \'valid\'`, [n]);\n', 'un lector nuevo con otro alias y al revés'],
  [L + 'alreves-lic.ts', null, 'import { db } from "./db";\nexport const x = (n: string) => db().query(`update license_rules set persona_basta = true where license_class = $1`, [n]);\n', 'la app deja que baste la de una persona'],
  [DM + '9999_alreves_lic.sql', null, "begin;\ncreate or replace function x() returns boolean language sql stable as $$ select exists (select 1 from licenses l where l.status = 'valid') $$;\ncommit;\n", 'una función nueva de la base'],
  [DM + '9999_alreves_lic.sql', null, "begin;\nupdate license_rules set persona_basta = true where license_class = 'ea';\ncommit;\n", 'otra clase con la licencia de una persona'],
  // La cuenta.
  [DM + '9999_alreves_lic.sql', null, "begin;\ncreate or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$ select exists (select 1 from licenses l left join alcohol_licenses al on al.license_id = l.id where l.id = p_licencia and l.status = 'valid' and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at)) and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))) or false) $$;\ncommit;\n", 'dos cuentas distintas de lo mismo', 'ninguno de los revisados'],
  [DM + '9999_alreves_lic.sql', null, "begin;\nCREATE OR REPLACE FUNCTION public.licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $function$ select exists (select 1 from licenses l where l.id = p_licencia and licencia_vale(l.id)) $function$;\ncommit;\n", 'en mayúsculas', 'ninguno de los revisados'],
  [DM + '9999_alreves_lic.sql', null, "begin;\ndrop function licencia_vale(bigint, timestamptz);\ncreate function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$ select true $$;\ncommit;\n", 'quitada y puesta de nuevo', 'ninguno de los revisados'],
  [DM + '9999_alreves_lic.sql', null, "begin;\ndrop function if exists licencia_vale(bigint, timestamptz);\ncommit;\n", 'quitada', 'ninguno de los revisados'],
  [DM + '9999_alreves_lic.sql', null, "begin;\nCREATE OR REPLACE FUNCTION permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$ select true $$;\ncommit;\n", 'el permiso, en mayúsculas', 'solo donde persona_basta'],
  [DM + '9999_alreves_lic.sql', null, "begin;\ncreate or replace function licencia_vale(p_licencia bigint) returns boolean language sql stable as $$ select licencia_vale(p_licencia, now()) $$;\ncommit;\n", 'otra función al lado, con otra firma', 'quedarían dos funciones'],
  [DM + '9999_alreves_lic.sql', null, "begin;\ncreate or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$ select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state) $$;\ncommit;\n", 'una migración posterior deshace el permiso', 'solo donde persona_basta'],
  // Cada forma de escribirlo.
  ...[
    [`create or replace function "public"."licencia_vale"${FIRMA} as $$ select true $$;`, 'entre comillas y con su esquema'],
    [`create or replace function public . licencia_vale${FIRMA} as $$ select true $$;`, 'con espacios en el esquema'],
    [`create or replace function /* la cuenta */ licencia_vale${FIRMA} as $$ select true $$;`, 'con un comentario en medio'],
    [`create or replace function licencia_vale${FIRMA} as 'select true';`, 'el cuerpo entre comillas simples'],
    [`create or replace function licencia_vale${FIRMA} as 'select true';\ncreate function zz_otra() returns int language sql as $$ select 1 $$;`, '… y otra función detrás'],
    [`create or replace function licencia_vale${FIRMA} return true;`, 'con return'],
    [`create or replace function licencia_vale${FIRMA} begin atomic select true; end;`, 'con begin atomic'],
    ['drop routine licencia_vale(bigint, timestamptz);', 'drop routine'],
    ['drop function if exists zz_otra(int), licencia_vale(bigint, timestamptz);', 'quitada con otra'],
    ['alter function licencia_vale(bigint, timestamptz) rename to zz_vieja;', 'con otro nombre'],
    ['alter function zz_otra(bigint, timestamptz) rename to licencia_vale;', 'otra con su nombre'],
    [`create function licencia_vale(p_licencia bigint) returns boolean language sql stable as $function$${CUERPO}$function$;`, 'otra al lado con el mismo cuerpo y $function$'],
    [`create or replace function "public"."permiso_vigente"${FIRMA_P} as $$ select true $$;`, 'el permiso, entre comillas'],
    [`create or replace function permiso_vigente${FIRMA_P} as 'select true';`, 'el permiso, con el cuerpo entre comillas simples'],
    ['drop routine permiso_vigente(text, text, timestamptz, text);', 'el permiso, quitado'],
  ].map(([s, que]) => [DM + '9999_alreves_lic.sql', null, `begin;\n${s}\ncommit;\n`, que]),
  [M79, 'l.expires_on >= fecha_en_ciudad(l.city_id, p_at)', 'l.expires_on > fecha_en_ciudad(l.city_id, p_at)', 'el día del vencimiento no vale'],
  [M79, 'l.expires_on >= fecha_en_ciudad(l.city_id, p_at)', 'l.expires_on >= current_date', 'el día no es el de la ciudad'],
  [M79, "\n       and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)", '', 'el permiso local sin fecha'],
  [M79, 'and (k.alcohol is not true or al.license_id is not null)', '', 'la de licor sin su ficha'],
  [M79, ' or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at)', '', 'sin su plazo'],
  [M79, 'and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))', '', 'el licor sin su ficha'],
  // El envoltorio de la 1379: el que guarda su plan, y solo ese.
  [M79, "begin return (\n  select exists (\n    select 1 from licenses l left", "begin return true or (\n  select exists (\n    select 1 from licenses l left", 'algo de más delante del cuerpo', 'ninguno de los revisados'],
  [M79, "l.expires_on is not null))\n); end $$;", "l.expires_on is not null))\n) or true; end $$;", 'algo de más detrás del cuerpo', 'ninguno de los revisados'],
  [M79, "l.expires_on is not null))\n); end $$;", "l.expires_on is not null))\n); end $$ security definer;", 'otra cabecera detrás del cuerpo', 'no sé leer lo que le hace a licencia_vale'],
  [M79, "l.expires_on is not null))\n); end $$;", "l.expires_on is not null))\n); end $$ set plan_cache_mode = auto;", 'el plan, deshecho detrás del cuerpo', 'no sé leer lo que le hace a licencia_vale'],
  [DM + '9999_alreves_lic.sql', null, `begin;\ncreate or replace function estado_negocio(p_business text) returns text ${GUARDA} begin return (select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business); end $$ set search_path = otro, public;\ncommit;\n`, 'el estado, con otra cabecera detrás', 'no sé leer lo que le hace a estado_negocio'],
  [M79, `returns text ${GUARDA}`, 'returns text language plpgsql stable as $$', 'el estado vuelve a planear', 'estado_negocio no guarda su plan'],
  [M79, `p_state text default null) returns boolean ${GUARDA}`, 'p_state text default null) returns boolean language plpgsql stable security definer as $$', 'el permiso con otro envoltorio', 'permiso_de_persona no guarda su plan'],
  [DM + '9999_alreves_lic.sql', null, `begin;\ncreate or replace function licencia_vale${FIRMA} as $$${CUERPO}$$;\ncommit;\n`, 'una migración posterior la deja como antes', 'licencia_vale no guarda su plan'],
  [DM + '9999_alreves_lic.sql', null, "begin;\nalter function permiso_de_persona(text, text, uuid, timestamptz, text) reset all;\ncommit;\n", 'un alter le quita el envoltorio', 'no sé leer lo que le hace a permiso_de_persona'],
  [DM + '9999_alreves_lic.sql', null, "begin;\nalter function estado_negocio(text) security definer volatile;\ncommit;\n", 'un alter le cambia el dueño con que corre', 'no sé leer lo que le hace a estado_negocio'],
  [DM + '9999_alreves_lic.sql', null, `begin;\ncreate or replace function estado_negocio(p_business text) returns text security definer ${GUARDA} begin return (select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business); end $$;\ncommit;\n`, 'otra cabecera con el mismo final', 'estado_negocio con otra firma'],
  [DM + '9999_alreves_lic.sql', null, `begin;\ncreate or replace function estado_negocio(p_business text) returns text ${GUARDA.replace('$$', '$f$$')} begin return (select c.state from businesses b join cities c on c.id = b.city_id where b.id = p_business); end $f$;\ncommit;\n`, 'el estado de la ciudad, con otra etiqueta', 'estado_negocio cambió'],
  [M7, "if to_regprocedure('licencia_vale(bigint, timestamptz)') is null then", 'if true then', 'pisa la cuenta de la otra migración'],
  [M79, "where l.id = p_licencia and l.status = 'valid'", 'where l.id = p_licencia', 'la que nadie verificó'],
  [M34, "l.status = 'valid' and licencia_vale(l.id)), '{}')", "l.status = 'valid'), '{}')", 'el sello cuenta la vencida'],
  [M34, "and licencia_vale(l.id) and (b.category_id = 'NEG-PRO'", "and (b.category_id = 'NEG-PRO'", 'el filtro cuenta la vencida'],
  [L + 'licencias.ts', 'await c.query(`select licencias_refrescar($1)`, [x.b]);', '', 'el barrido no pone al día el sello'],
  // La de una persona del equipo.
  [M60, ' and r.persona_basta)', ')', 'basta la de una persona en cualquier clase'],
  [M60, "m.business_id = p_business and m.status = 'active'\n", 'm.business_id = p_business\n', 'cuenta quien salió del equipo'],
  [M21, 'boolean not null default false', 'boolean not null default true', 'todas las clases nacen así'],
  [M21, "('abogado', 'PA', 'abogado')) v(", "('abogado', 'PA', 'abogado'), ('ea', 'US', 'abogado')) v(", 'una clase más'],
  [M21, "('abogado', 'PA', 'abogado')", "('abogado', 'US', 'abogado')", 'la de abogado vale en todo el país'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a === null ? fs.existsSync(ruta) : !orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${String(a).slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { if (a === null) fs.unlinkSync(ruta); else fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
