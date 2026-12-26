// Prueba al revés de licenciaValeUnaSola (23 dic, S-58): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/licencia-vale.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'licenciaValeUnaSola', LIB = 'apps/web/lib', M = 'packages/db/migrations/1234_licencia_vale.sql', M5 = 'packages/db/migrations/1235_licencia_con_fecha.sql', MA = 'packages/db/migrations/1302_quien_puede_atender.sql', M7 = 'packages/db/migrations/1379_permiso_guarda_su_plan.sql'; // licencia_vale vive ahora en la 1379
// [guardián, archivo, texto, defecto, mensaje que tiene que salir, varias]
const casos = [
  [G, `${LIB}/trans-publico.ts`, " and licencia_vale(l.id)", "", 'sin mirar si valen'], // viajes.ts ya no lee licencias: lo pregunta a permisoDelGuardado
  // …y permisoDelGuardado › permisoViaje › viaje_permiso › permiso_vigente acaba en permiso_de_persona (hoy en la 1379): si ahí deja de mirarse que la licencia valga, lo caza licenciaVigente.
  ['licenciaVigente', M7, "\n             and licencia_vale(l.id, p_at)))", "))", 'permiso_de_persona: la licencia vale en ese momento'],
  [G, `${LIB}/ninos.ts`, "licencia_vale(l.id)", "true", 'sin mirar si valen', true],
  [G, `${LIB}/admin-analitica.ts`, "not licencia_vale(l.id)", "l.next_review < now()::date", 'usa next_review para decidir', true],
  [G, M7, "       and (k.alcohol is not true or al.license_id is not null)\n", "", 'el sello saldría donde no se puede vender'],
  [G, M7, "       and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)", "       and true", 'el sello saldría donde no se puede vender'],
  [G, M7, "(l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))", "true", 'ya no pide verificada y con su fecha'],
  [G, M7, "al.verified_at is not null and ", "", 'ya no pide verificada y con su fecha'],
  [G, M, " and l.status = 'valid' and licencia_vale(l.id)", " and l.status = 'valid'", 'no salen de licencia_vale', true],
  [G, `${LIB}/licencias.ts`, 'todas.filter((x) => x.vale)', 'todas', 'cuenta licencias que no valen'],
  [G, `${LIB}/ficha.ts`, 'val = lic.filter((l) => l.vale)', 'val = lic.filter((l) => l.status === "valid")', 'sin decir «Por verificar»'],
  [G, `${LIB}/ficha.ts`, 'texto: rev ?', 'texto: false ?', 'sin decir «Por verificar»'],
  [G, `${LIB}/licencias.ts`, 'licencia_vale(l.id) as vale`', "(l.status = 'valid') as vale`", 'cuenta licencias que no valen'],
  [G, M5, "select licencia_vale(p_licencia, p_at) and exists (", "select exists (", 'licencia_con_fecha ya no empieza'],
  [G, `${LIB}/transporte.ts`, "and licencia_con_fecha(l.id, ${momento})", "", 'sin mirar si valen'],
  [G, `${LIB}/licencias.ts`, "await c.query(`select licencias_refrescar($1)`, [x.b]); ", "", 'no rehace las marcas de la tarjeta'],
  // (6) quién atiende, el día de la cita (1302)
  [G, MA, "l.status = 'valid' and licencia_vale(l.id, p_at))", "l.status = 'valid' and licencia_vale(l.id))", 'valga en ese momento y cumpla el permiso'],
  [G, MA, "permiso_de_persona(p_business, k.clase, p_member, p_at) is not true", "permiso_vigente(p_business, k.clase, p_at) is not true", 'valga en ese momento y cumpla el permiso'],
  [G, MA, "(hoy + d + time '12:00') at time zone tz", "now()", 'por el día de la cita'],
  [G, MA, "l.member_id is not null and l.status <> 'withdrawn' and (l.status = 'valid' or l.verified_at is not null)", "l.member_id is not null and l.status = 'valid' and licencia_vale(l.id)", 'atendería cualquiera'],
  [G, MA, "p_member, p_at) is not true)\n$$", "p_member, p_at) is not true) or p_item is null\n$$", 'valga en ese momento y cumpla el permiso'],
  [G, `${LIB}/citas-flujo.ts`, ' && o.det?.rubro !== "pro")) return true;', ')) return true;', 'a la hora de la cita'],
  [G, `${LIB}/citas-salud.ts`, "W.some((p) => p.lic == null || p.lic >= 0)", "W.length > 0", 'ofrece a quien no puede'],
  [G, MA, " or cardinality(clases_del_articulo(p_item, (hoy + n - 1 + time '12:00') at time zone tz)) > 0", "", 'deja sin mirar a un negocio'],
  [G, `${LIB}/citas.ts`, "  if (p.lic != null && i >= p.lic) return [];", "", 'rangos() da horas'],
  [G, `${LIB}/citas.ts`, '["NEG-SALUD", "NEG-PRO"];', '["NEG-SALUD"];', 'hasta qué día puede atender'],
  [G, `${LIB}/citas-salud.ts`, "G: T.filter((p) => p.lic == null || p.lic > 0)", "G: T", 'ofrece a quien no puede'],
  [G, `${LIB}/citas-salud.ts`, "    const lic = porLicencia(P, i);\n    if (lic) {", "    const lic = null as Bi | null;\n    if (lic) {", 'no se dice que ese día'],
  [G, `${LIB}/citas-pro.ts`, "    const lic = porLicencia(P, i);\n", "    const lic = null as Bi | null;\n", 'no se dice que ese día'],
  [G, `${LIB}/citas-salud.ts`, "quienToma(await gente(c, x, s.id), s.who, cat)", "quienToma(await gente(c, x), s.who, cat)", 'sin el servicio de la cita'],
  [G, `${LIB}/citas-salud.ts`, "lic: d ? d.get(p.id) ?? -1 : null", "lic: null", 'sin mirar la licencia que ese servicio pide'],
  [G, `${LIB}/citas-negocio.ts`, "(await gente(c, x, enteroONulo(o.det?.svcId))).find", "(await gente(c, x)).find", 'sin el servicio de la cita'],
  [G, `${LIB}/citas-flujo.ts`, ">= p.lic) return SIN_LIC_ESE_DIA;", ">= 99) return SIN_LIC_ESE_DIA;", 'a un día en que su licencia ya no vale'],
  [G, `${LIB}/citas-flujo.ts`, "$3::uuid, o.scheduled_at) as ok", "$3::uuid, now()) as ok", 'a la hora de la cita'],
  [G, `${LIB}/citas-flujo.ts`, "      if (ok && !(await puedeAtenderla(c, o)))", "      if (false as boolean)", 'se confirma una cita'],
  [G, `${LIB}/citas-flujo.ts`, "      if (!(await puedeAtenderla(c, o)))", "      if (false as boolean)", 'se confirma una cita'],
];
let bien = 0;
for (const [g, f, a, b, msg, varias] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1 && !(varias && n > 0)) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, varias ? orig.split(a).join(b) : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${g} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
