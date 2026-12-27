// Prueba al revés de zonaUnaSolaRegla (23 y 26 dic; guardianes/fragmentos/zona-una-sola-regla.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; los controles no caen.
// Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/zona-una-regla.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'zonaUnaSolaRegla', L = 'apps/web/lib/', Z = L + 'zona-llega.ts', M = 'packages/db/migrations/0730_zona_una_regla.sql', M2 = 'packages/db/migrations/0732_aviso_de_rebaja.sql', F = 'guardianes/fragmentos/zona-una-sola-regla.mjs';
const NI = 'apps/web/app/(app)/n/[id]/', FI = NI + 'Oficios.tsx', VI = NI + 'visita/Visita.tsx', PL = NI + 'plan/Plan.tsx', LA = L + 'lugar-auto.ts';
const CI = L + 'cita-cierre.ts', ANC = 'import "server-only";\n', con = (q) => `${ANC}export const _sembrado = \`${q}\`;\n`;
const MIDE = 'mide la zona de un negocio por su cuenta', VACIO = 'da por buena una dirección o un negocio sin punto';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control), guardián]
const casos = [
  [M, 'case when p_negocio is null or p_destino is null then false', 'case when p_negocio is null or p_destino is null then true', 'falta un punto = no', G],
  [M, 'coalesce(p_radio_mi, 20)', 'coalesce(p_radio_mi, 9999)', 'radio vacío = 20 millas', G],
  [M, 'p_sin_limite boolean default false', 'p_sin_limite boolean default true', 'sin límite solo si se pide', G],
  [M, 'coalesce(p_geo, (select', 'coalesce(null, (select', 'el punto de la casa y, si falta, el centro de su código postal', G],
  [M2, 'commit;', 'create or replace function negocio_llega(p_negocio geography, p_radio_mi numeric, p_destino geography, p_sin_limite boolean default false) returns boolean language sql immutable as $$ select true $$;\ncommit;', 'falta un punto = no', G],
  [Z, "then 'sin_punto_negocio'", "then 'dentro'", 'las cuatro respuestas', G],
  [Z, '${b}.geo_publico, ${b}.service_radius_mi, ', '${b}.geo, ${b}.service_radius_mi, ', 'con el punto público', G],
  [Z, 'punto_de_casa(${a}.geo, ${a}.zip)', '${a}.geo', 'sale de punto_de_casa', G],
  [CI, ANC, con('select 1 from businesses b where ST_DWithin($1, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344)'), MIDE, G], // una consulta nueva
  [CI, ANC, con('select 1 from businesses b where st_dwithin(b.geo_publico, $1, $2::int * 1609)'), MIDE, G],
  [CI, ANC, con('select st_distance(a.geo, b.geo_publico) / 1609.344 <= $1 as llega from businesses b, user_addresses a'), MIDE, G],
  [CI, ANC, con('select (a.geo is null or negocio_llega(b.geo_publico, 5, a.geo)) as ok from businesses b, user_addresses a'), VACIO, G],
  [F, '[L + "viajes.ts", [2, 6, OTRA]]', '[L + "viajes.ts", [3, 6, OTRA]]', 'solo puede encoger', G],
  [L + 'visitas.ts', '${ZONA("b", PUNTO_CASA("a"))} as zona', 'coalesce(a.geo is null or b.geo_publico is null or ST_DWithin(a.geo, b.geo_publico, coalesce(b.service_radius_mi, 20) * 1609.344), true) as zona', MIDE, G], // lo que había
  // (4) sin saber si llega, nada nace confirmado
  [L + 'visitas.ts', 'if (casa.zona === "fuera") {', 'if (false) {', 'fuera de la zona no se envía', G],
  [L + 'visitas.ts', "const auto = pol.auto && (!casa || casa.zona === \"dentro\"),", 'const auto = pol.auto,', 'solo se confirma al instante', G],
  [L + 'planes.ts', 'if (casa.zona !== "dentro") return no(', 'if (casa.zona === "fuera") return no(', 'un plan solo empieza', G],
  [L + 'oficios-publico.ts', 'when b.id is not null then ${ZONA("b", PUNTO_CASA("a"))}', "when b.id is not null then 'dentro'", 'la casa se mide con ZONA', G],
  [FI, 'return { ok: true, warn: true, confirma: true,', 'return { ok: true, warn: true,', 'la ficha no dice «llega» sin saberlo', G],
  [VI, 'const alInstante = op.pol.auto && !(cp && "confirma" in cp);', 'const alInstante = op.pol.auto;', 'solo cuando el servidor la va a confirmar', G],
  [PL, 'z === "sin_punto_negocio" || z === "sin_punto_destino" ? { ok: false,', 'z === "sin_punto_negocio" ? { ok: false,', 'la pantalla del plan no deja empezar', G],
  [LA, '${ZONA("b", "st_setsrid(st_point($2::float8, $3::float8), 4326)::geography")} as zona', "'dentro' as zona", 'debe exigir que el punto quede dentro de su zona', 'lugarDelCarro'],
  [M2, 'commit;', 'create view zona_v as select b.id from businesses b, user_addresses a where st_dwithin(a.geo, b.geo_publico, b.service_radius_mi * 1609.344);\ncommit;', MIDE, G],
  [F, '[L + "punto.ts", [1, 1, BUSCA]]', '[L + "punto.ts", [1, 1, ""]]', 'sin su porqué', G],
  [CI, ANC, con('select case when a.geo is null or b.geo_publico is null then null else round(st_distance(a.geo, b.geo_publico) / 1609.344) end as mi from businesses b, user_addresses a'), null, G], // enseñar las millas está bien
  [CI, ANC, con('select 1 from businesses b, cities c where st_dwithin(b.geo_publico, c.center, $1 * 1609.34)'), null, G], // buscar cerca, también
];
let bien = 0;
for (const [f, a, b, msg, G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
