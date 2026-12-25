// Prueba al revés de baseSeCuidaSola (14 dic · Seguridad · S-09, S-20 y S-04). Cada caso quita o afloja una protección (la regla de la línea con
// alcohol y su disparador, la exigencia de quién pide en las lecturas de los papeles y en el despacho, el candado de la semilla de pruebas y sus
// pruebas) y el guardián tiene que fallar con SU mensaje; después se restaura y los guardianes quedan limpios. Contra Postgres:
// pruebas/infra/migrar.test.sh (el candado) y la base de la corrida (las e2e de alcohol y del despacho).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'baseSeCuidaSola';
const M09 = 'packages/db/migrations/0448_alcohol_linea_no_se_quita.sql', M20 = 'packages/db/migrations/0449_papeles_lecturas_exigen_quien.sql', M32 = 'packages/db/migrations/1132_papeles_vuelven_a_revision.sql'; // 1132 redefine driver_papeles_falta y driver_documentos_vigentes
const OF = 'apps/web/lib/repartidor-ofertas.ts', MI = 'packages/db/migrar.sh', MT = 'pruebas/infra/migrar.test.sh', SE = 'infra/pruebas/semilla/0000_entorno.sql';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const S09 = 'Seguridad · S-09', S20 = 'Seguridad · S-20', S04 = 'Seguridad · S-04';
const casos = [
  // S-09 · la línea con alcohol conserva su clase y sus ml
  [M09, '     and (new.alcohol_class is distinct from old.alcohol_class or new.alcohol_ml is distinct from old.alcohol_ml) then', '     and new.alcohol_class is null then', S09],
  [M09, "    raise exception 'alcohol: una línea con alcohol conserva su clase y sus ml / an alcohol line keeps its class and ml'\n      using errcode = '23514', hint = 'alc_congelado';\n", '    return old;\n', S09],
  [M09, 'begin\n  if old.alcohol_class is not null', 'begin\n  if acceso_es_dueno() then return new; end if;\n  if old.alcohol_class is not null', S09],
  [M09, 'before update of alcohol_class, alcohol_ml, item_id on operation_lines', 'before update of alcohol_class on operation_lines', S09],
  [M09, 'when (old.alcohol_class is not null) execute', 'when (old.alcohol_class is not null and old.status = \'ok\') execute', S09],
  // S-20 · las lecturas de los papeles exigen quién pide; el despacho declara
  [M20, '(p_usuario is not null and acceso_usuario() is not distinct from p_usuario)', '(p_usuario is not null and acceso_usuario() = p_usuario)', S20],
  [M20, "  perform acceso_exigir_lectura(u, 'driver_antecedentes_vigentes');\n", '', S20],
  [M20, 'returns void language plpgsql stable set search_path = public, pg_temp as $$', 'returns void language plpgsql stable as $$', S20],
  [M32, "  perform acceso_exigir_lectura(u, 'driver_documentos_vigentes');\n", "  perform 1;\n", S20],
  [M32, "  perform acceso_exigir_lectura(u, 'driver_papeles_falta');\n", "  perform acceso_exigir_persona(u, 'driver_papeles_falta');\n", S20],
  [OF, 'tramo: (await qAcceso<{ t: string }>({ usuario: userId }, `select despacho_aceptar(', 'tramo: (await db().query<{ t: string }>(`select despacho_aceptar(', S20],
  [OF, 'const fase = (await qAcceso<{ f: string | null }>(DESPACHO, `select despacho_fase(', 'const fase = (await db().query<{ f: string | null }>(`select despacho_fase(', S20],
  [OF, '  const C = (await qAcceso<Candidato & { plat: number; plng: number }>(DESPACHO,\n', '  const C = (await db().query<Candidato & { plat: number; plng: number }>(\n', S20],
  [OF, '    if (a) await ponerAcceso(c, DESPACHO);', '    if (a) void DESPACHO;', S20],
  // S-04 · el candado de la semilla de pruebas y sus pruebas
  [MI, "          if legal_entorno() = 'pruebas' then return; end if;\n", "          return;\n", S04],
  [MI, "          if to_regprocedure('public.legal_entorno()') is null then raise exception", "          if false then raise exception", S04],
  [MI, "          if personas or exists (select 1 from schema_seeds where name like 'pruebas/%') then", "          if false then", S04],
  [MI, " where phone is not null or email is not null)' into personas;", " where false)' into personas;", S04],
  [MI, '    || { echo "[migrar] ✗ la semilla de pruebas no corre contra esta base: no dice que es de pruebas (candado). No se aplicó nada." >&2; exit 1; }\n', '    || true\n', S04],
  [MT, 'ok "candado: una base que dice otro entorno no recibe la semilla de pruebas"', 'ok "una base que dice otro entorno"', S04],
  [SE, "('entorno', '\"pruebas\"'::jsonb,", "('entorno_', '\"pruebas\"'::jsonb,", S04],
];
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
// Cada caso es único y cada texto que se cambia está UNA vez en su archivo (si no, el caso no sabe qué rompe).
{ const vistos = new Set(); for (const [f, a] of casos) { const k = `${f}|${a}`; if (vistos.has(k)) { total++; console.log(`  ✗ caso repetido en ${f}: ${a.slice(0, 70)}`); } vistos.add(k); } }
for (const [f, a] of casos) { const t = fs.readFileSync(path.join(R, f), 'utf8'); if (t.split(a).length !== 2) { total++; console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${a.slice(0, 70)}`); } }
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${a.trim().split('\n')[0].slice(0, 60)}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
