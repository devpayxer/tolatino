// Prueba al revés de cambiarHoraSuPagina (22 dic; guardianes/fragmentos/cambiar-hora-su-pagina.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje;
// se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/visita-cambiar.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cambiarHoraSuPagina', P = 'apps/web/lib/cambio-cita.ts', V = 'apps/web/lib/visitas-cambio.ts', E = 'apps/web/app/(app)/cita/[num]/Estado.tsx', F = 'apps/web/lib/citas-flujo.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [E, '["edit", E2("Cambiar", "Change"), () => limpio ? setHoja("hora") : router.push(paginaCambiar(c.negocio.id, c.numero, sal ? "salud" : c.rubro))]', '["edit", E2("Cambiar", "Change"), () => limpio ? setHoja("hora") : router.push(`/n/${c.negocio.id}/cita?cambiar=${c.numero}`)]', 'arma a mano'], // el fallo real
  [P, ': rubro ? "visita" : "cita"}?cambiar=', ': rubro ? "cita" : "cita"}?cambiar=', 'no manda Auto y Hogar'],
  [V, "await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);", '', 'sin tomar antes el candado'],
  [V, 'await suya(c, userId, negocio, numero, true)', 'await suya(c, userId, negocio, numero, false)', 'sin tomar antes el candado'],
  [V, 'and o.user_id = $2 and o.business_id = $3', 'and $2 <> $3', 'sea de quien la cambia'],
  [P, 'rubro === "salud" ? "consulta" : rubro ?', 'rubro === "salud" ? "cita" : rubro ?', 'no manda Auto y Hogar'],
  [F, 'cita_chg_ok: "sal_cita_chg_ok", ', '', 'cita_chg_ok no sale en su versión neutra'],
  [F, 'cita_chg_no: "sal_cita_chg_no"', '', 'cita_chg_no no sale en su versión neutra'],
  [F, 'biz_cita_chg: "biz_sal_chg"', '', 'biz_cita_chg no sale en su versión neutra'],
  [F, 'const x = await contexto(c, negocio, CON_CITA, { loAceptado: true }); if', 'const x = await contexto(c, negocio, undefined, { loAceptado: true }); if', 'deja fuera a Doctores'], // el fallo real
  [F, 'if (per.lic != null && i >= per.lic) return no(', 'if (false) return no(', 'hoy no podría tomar la cita'],
  [V, ' && (p.lic == null || p.lic > 0)', '', 'hoy no podría tomar la cita'],
  [V, 'salud ? enteroONulo(o.det.svcId) : null', 'null', 'hoy no podría tomar la cita'],
  [V, 'if (!(await moverHora(c,', 'await c.query(`update operations set total_cents = 0 where id = $1::bigint`, [o.id]);\n      if (!(await moverHora(c,', 'toca el dinero'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
