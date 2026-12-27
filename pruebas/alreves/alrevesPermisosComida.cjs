// Prueba al revés de permisosDeComida (23 dic; guardianes/fragmentos/permisos-de-comida.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo
// queda limpio. Un caso con texto original null crea el archivo y después lo quita.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'permisosDeComida', L = 'apps/web/lib/', DM = 'packages/db/migrations/', M = DM + '0690_permisos_de_comida.sql', NUEVA = DM + '9999_alreves_comida.sql';
const PN = L + 'permisos-negocio.ts', LC = L + 'licencias.ts', AC = 'apps/web/app/panel/acciones.ts', CAT = 'apps/web/app/admin/Catalogo.tsx', ACT = 'apps/web/app/admin/acciones-catalogo.ts', ADM = L + 'admin-catalogo.ts';
const COL = 'apps/web/app/admin/acciones-colas.ts', NEG = 'apps/web/app/admin/acciones-negocios.ts', PCO = 'apps/web/app/admin/Colas.tsx', P360 = 'apps/web/app/admin/N360.tsx';
// [archivo, texto a cambiar (una vez) o null, por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  [COL, 'if (x?.visto !== l.visto) return', 'if (accion === "valid" && x?.visto !== l.visto) return', 'la cola vence o rechaza sin comparar', 'sin comparar con lo que miró'],
  [NEG, 'if (visto !== l.visto) return', 'if (accion === "valid" && visto !== l.visto) return', 'la ficha 360 retira sin comparar', 'sin comparar con lo que miró'],
  [L + 'licencias-comun.ts', '${l}.issued_by, ', '', 'no compara quién la dio', 'ya no lleva «${l}.issued_by»'],
  [L + 'licencias-comun.ts', 'vn.name, vn.address', 'vn.name', 'no compara la dirección', 'ya no lleva «vn.address»'],
  [PCO, 'decidirLicencia(k.id, "expired", m, { visto: l.visto })', 'decidirLicencia(k.id, "expired", m)', 'la cola no manda lo que miró al vencerla', 'no manda lo que se miró'],
  [P360, 'licencia(n.id, l.id, "revoked", m, l.visto)', 'licencia(n.id, l.id, "revoked", m)', 'la ficha 360 no manda lo que miró al retirarla', 'no manda lo que se miró'],
  [COL, '    if (accion === "valid" && l.local && !vence && l.sin_fecha) return E2(LIC_SIN_FECHA.es, LIC_SIN_FECHA.en);\n', '', 'una local se verifica sin fecha', 'valdría para siempre'],
  [PCO, '...(l.pideFecha ? [] : [{ l: E2("Verificada", "Verified")', '...(false ? [] : [{ l: E2("Verificada", "Verified")', 'la cola ofrece «Verificada» sin fecha', 'ofrece «Verificada» sin fecha'],
  [NEG, 'if (accion === "valid" && l.local) return', 'if (false) return', 'la ficha 360 verifica una local', 'da por buena una licencia de autoridad local'],
  [P360, 'l.falta && !l.alcohol && !l.local ? [verificar(l)]', 'l.falta && !l.alcohol ? [verificar(l)]', 'la ficha 360 pone la fecha de una local', 'ofrece «Verificar» en una licencia'],
  [P360, '...(!l.local ? [verificar(l)]', '...(l ? [verificar(l)]', 'la ficha 360 ofrece «Verificar» en una local', 'ofrece «Verificar» en una licencia'],
  [COL, 'av.local ? "biz_licencia_ok_local" : "biz_licencia_ok"', '"biz_licencia_ok"', 'su aviso habla del registro oficial', 'coincide con un registro oficial'],
  [PN, ' g where g.confirmed`', ' g`', 'la guía sin confirmar sale al panel', 'llegaría al negocio'],
  [PN, 'select g.clase, g.quien, g.url from (', 'select g.clase, g.quien, g.url, g.confirmed from (', 'el panel recibe si está confirmada', 'llegaría al negocio'],
  [L + 'alreves-guia.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`select issuer from license_guides`);\n', 'otro archivo lee la guía', 'lee license_guides'],
  [L + 'alreves-dio.ts', null, 'import { db } from "./db";\nexport const x = () => db().query(`select issued_by from licenses`);\n', 'otro archivo lee quién la dio', 'lee licenses.issued_by'],
  [LC, "`${FILAS} where l.business_id = $1 and l.member_id is null", "`${FILAS_CASA} where l.business_id = $1 and l.member_id is null", 'la página pública lleva el texto del negocio', 'llegaría a la página pública'],
  [AC, '    if (local && !dio) return "quien";\n', '', 'se manda sin decir quién la dio', 'ya no exige en el servidor'],
  [AC, '    if (local && !num) return "numero";\n', '', 'se manda sin número', 'ya no exige en el servidor'],
  [AC, 'if (l.number === n && l.quien === dio)', 'if (l.number === n)', 'cambia quién la dio y sigue verificada', 'sin volver a revisión'],
  [AC, "issued_by = $3, expires_on = null, status = 'review'", "issued_by = $3, status = 'review'", 'conserva la fecha de la anterior', 'sin volver a revisión'],
  [M, "('licencia_alimentos_movil', 'US', 'comida_movil'), ", '', 'una clase sin su regla US', 'ya no tiene su regla US'],
  [NUEVA, null, "begin;\nupdate license_rules set status = 'off' where license_class = 'alimentos';\ncommit;\n", 'otra migración apaga la regla', 'se quedaría sin salida'],
  [NUEVA, null, "begin;\ninsert into license_kind_categories (kind, category_id) values ('comida_casera', 'NEG-FOOD');\ncommit;\n", 'se ofrece a toda la categoría', 'se ofrecería a toda la categoría'],
  [M, "'#', v.sort, true", "'#', v.sort, false", 'deja de ser de autoridad local', 'ya no son de autoridad local'],
  [M, 'boolean not null default false,\n  updated_at', 'boolean not null default true,\n  updated_at', 'las guías nacen confirmadas', 'nace confirmada'],
  [CAT, '              + (sinReglaT ? ` ${sinReglaT}` : "")\n', '', 'la hoja de encender no las nombra', 'ya no nombra las clases'],
  [ACT, 'permisos_sin_regla: sinRegla.map(', 'x_sin: sinRegla.map(', 'la auditoría no las nombra', 'la auditoría de encender'],
  [ADM, "where r.license_class = p.clase and r.status = 'on')", 'where r.license_class = p.clase)', 'una regla apagada cuenta como regla', 'SIN_REGLA ya no dice'],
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
