// Prueba al revés de alcoholSoloConLicencia, parte LICENCIA (9al-1 · plan alcohol.md §9.2; BQ): la licencia de licor vende solo si es del negocio, está
// verificada en licenses ('valid') y por el equipo contra el registro del PLCB (al.verified_at), y no venció EN LA FECHA DE SU CIUDAD; nunca por un
// derivado ni por otra rama (cuerpo fijo). La verifica el equipo de la ciudad que la app declaró; la anulación no aborta por el motivo; reglas y zonas
// con su equipo y acceso; el artículo de alcohol es restringido 21+; el barrido no traga un aviso y corre en el barrido central. Cada caso mete el defecto en la última definición de lo que cuida (0438, 0439, lib/licencias.ts, lib/barrido.ts) y el guardián tiene que fallar con SU mensaje; después
// se restaura y el guardián vuelve a quedar limpio (verde al deshacer). De punta a punta: pruebas/e2e/alc9al1licencia.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholSoloConLicencia) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-licencia.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholSoloConLicencia';
const MIG = archivoUltimaFn('alcohol_licencia_vigente'), ANT = archivoUltimaFn('alcohol_licenses_antes'), EST = archivoUltimaFn('licenses_alcohol_estado');
const REG = archivoUltimaFn('alcohol_rules_antes'), ZON = archivoUltimaFn('alcohol_zonas_sin_entrega_antes'), M439 = 'packages/db/migrations/0439_alcohol_articulos_reglas.sql';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-licencia.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, mensaje que tiene que salir]
const casos = [
  [MIG, '     and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)\n', '', 'quitar expires_on >=', 'el vencimiento se compara con la fecha de la ciudad en cada consulta'],
  [MIG, "     and l.status = 'valid'\n", "     and l.status in ('valid', 'review')\n", "aceptar status = 'review'", "solo status = 'valid'"],
  [MIG, '   where l.business_id = p_business\n', '   where l.business_id = p_business and exists (select 1 from business_stats_cache s where s.business_id = p_business and s.alcohol_ok)\n', 'leer el derivado', 'no lee un derivado'],
  [MIG, '     and l.member_id is null\n', '', 'aceptar licencia de una persona del equipo', 'solo la licencia del NEGOCIO (member_id is null)'],
  [MIG, '     and al.verified_at is not null\n', '', 'quitar verified_at', 'solo la verificada por el equipo contra el registro del PLCB'],
  // Una rama nueva que abre otra puerta (union): el cuerpo es de una sola rama.
  [MIG, '   order by al.expires_on desc, l.id\n', '  union select x.id from licenses x where x.business_id = p_business and x.status = \'valid\'\n   order by al.expires_on desc, l.id\n', 'añadir una rama union', 'una sola rama (sin union ni or)'],
  // Otra tabla en el cuerpo (lo que ninguna afirmación nombra): el cuerpo es fijo.
  [MIG, '    join alcohol_licenses al on al.license_id = l.id and al.business_id = l.business_id\n', '    join alcohol_licenses al on al.license_id = l.id\n', 'aflojar el join del negocio', 'cambió fuera de lo afirmado'],
  // Quién verifica: la ciudad del negocio y el acceso declarado.
  [ANT, ' and (cardinality(s.cities) = 0 or new.city_id = any(s.cities))) then\n      raise exception \'alcohol: la licencia la verifica el equipo', ') then\n      raise exception \'alcohol: la licencia la verifica el equipo', 'verificar desde otra ciudad', 'verifica el equipo de la ciudad del negocio'],
  [ANT, "    perform acceso_exigir_equipo(new.verified_by, 'alcohol_licenses.verificar');\n", '', 'verificar sin el acceso declarado', 'quien verifica es quien la app declaró'],
  // El motivo de la anulación: copiar el status_reason tal cual vuelve a abortar con un «ok».
  [EST, "          case when new.checked_at is distinct from old.checked_at and char_length(btrim(coalesce(new.status_reason, ''))) >= 3\n               then left(btrim(new.status_reason), 300) end,\n",
    "          left(nullif(btrim(coalesce(new.status_reason, '')), ''), 300),\n", 'copiar el motivo tal cual', 'el motivo del evento solo si es de ESTE cambio'],
  // Reglas y zonas: el equipo de todas las ciudades / de su ciudad, con su acceso.
  [REG, "    perform acceso_exigir_equipo(new.created_by, 'alcohol_rules.version');\n", '', 'regla sin el acceso declarado', 'alcohol_rules_antes: una versión la pone el equipo de todas las ciudades'],
  [ZON, "    perform acceso_exigir_equipo(new.created_by, 'alcohol_zonas.agregar');\n", '', 'zona sin el acceso declarado', 'alcohol_zonas_sin_entrega_antes: una zona la pone y la retira'],
  // El artículo: una clase de alcohol sin la marca de restringido 21+.
  [M439, "      and (alcohol_class is null or (restricted = 'alcohol' and age_min = 21))) not valid;\n", "      and (alcohol_class is null or age_min = 21)) not valid;\n", 'artículo de alcohol sin restricted', 'items_alcohol_forma'],
  // El barrido: tragarse el aviso que no salió, o no tener su entrada en el barrido central.
  ['apps/web/lib/licencias.ts', '    if (quedo === false) throw new Error(`el aviso ${tpl} no quedó (se reintenta en la siguiente corrida)`);\n', '', 'tragar el aviso que no quedó', 'no traga el error de un aviso'],
  // El pendiente: volver al «like» que recorre notif_once, o pedirle a una dueña sin cuenta.
  ['apps/web/lib/licencias.ts', "      where not exists (select 1 from notif_once n where n.key = 'alc_lic:' || e.license_id || ':' || e.expires_on || ':' || e.marca || ':' || m.user_id)\n",
    "      where not exists (select 1 from notif_once n where n.key like 'alc_lic:' || e.license_id || ':' || e.expires_on || ':' || e.marca || ':%')\n", 'marca con like', 'por igualdad sobre la clave de notif_once'],
  ['apps/web/lib/licencias.ts', " and m.kind = 'owner' and m.user_id is not null\n      where not exists (select 1 from notif_once n where n.key = 'alc_lic:'", " and m.kind = 'owner'\n      where not exists (select 1 from notif_once n where n.key = 'alc_lic:'", 'dueña sin cuenta', 'reintenta por dueña (activa, con cuenta)'],
  // Lo mismo en el aviso de las demás licencias (22 dic, permisos por estado).
  ['apps/web/lib/licencias.ts', " and m.kind = 'owner' and m.user_id is not null\n      where not exists (select 1 from notif_once n where n.key = 'lic:'", " and m.kind = 'owner'\n      where not exists (select 1 from notif_once n where n.key = 'lic:'", 'dueña sin cuenta, en las demás licencias', 'barrerLicenciasFecha avisa por dueña'],
  ['apps/web/lib/licencias.ts', " and m.kind = 'owner' and m.user_id is not null\n      where not exists (select 1 from notif_once n where n.key = 'lic_fecha:'", " and m.kind = 'owner'\n      where not exists (select 1 from notif_once n where n.key = 'lic_fecha:'", 'dueña sin cuenta, en el plazo de la que no tiene fecha', 'avisarPlazos avisa por dueña'],
  ['apps/web/lib/barrido.ts', '        ["licenciasAlcohol", () => lic.barrerLicenciasAlcohol()],\n', '', 'sacarlo del barrido central', 'el barrido central corre el de la licencia de licor'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} (licencia) con: ${ORDEN}`);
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
