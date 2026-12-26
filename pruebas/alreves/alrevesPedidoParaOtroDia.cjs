// Prueba al revés del guardián pedidoParaOtroDia (26 dic, F-1: pedir para la próxima apertura) y de la maqueta /diseno-fogon (maquetas9wSoloPruebas).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pedidoParaOtroDia', W = 'maquetas9wSoloPruebas';
const A = 'apps/web/lib/apertura.ts', P = 'apps/web/lib/pedir.ts', J = 'apps/web/app/panel/acciones-apertura.ts', M = 'packages/db/migrations/1390_pedir_para_la_proxima_apertura.sql', D = 'apps/web/app/diseno-fogon';
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs'), MA = archivoUltimaFn('apartar_para_otro_dia'), MV = archivoUltimaFn('operations_apartado_vuelve'), ME = archivoUltimaFn('operation_encargos_antes');
const casos = [
  [G, ME, 'new.cobro_pct, new.clase) is distinct from', 'new.cobro_pct) is distinct from'],
  [G, ME, 'perform encargo_candado(new.business_id, new.fecha);', ''],
  [G, ME, "o.status <> 'pending'", 'false'],
  [G, ME, 'o.respond_by > least(new.prep_from, cita_tope_envio(now()))', 'o.respond_by > new.prep_from'],
  [G, ME, 'aperturas_del_dia(new.business_id, new.fecha) >= tope', 'false'],
  [G, ME, 'aperturas_del_dia(new.business_id, new.fecha, o.scheduled_at) >= media', 'false'],
  [G, ME, "and s.dias > 0", ''],
  [G, M, "and e.clase = 'encargo'", ''],
  [G, MA, 'business_id = e.business_id for no key update', 'business_id = e.business_id'],
  [G, MA, 'i.stock_par - apartado_del_dia(p_item, dia)', 'i.stock_par'],
  [G, MV, 'where operation_id = new.id and vuelto_at is null returning', 'where operation_id = new.id returning'],
  [G, MV, "('no_recogido', 'enc_nadie', 'enc_no_llevado')", "('no_recogido')"],
  [G, M, "new.status in ('cancelled', 'declined', 'expired') and old.status", "new.status in ('cancelled', 'declined') and old.status"],
  [G, A, 'await c.query(`select encargo_candado($1, $2::date)`, [x.negocio, x.fecha]);', ''],
  [G, A, 'if (h?.llena) return no(', 'if (false) return no('],
  [G, A, 'least($2::timestamptz, cita_tope_envio(now()))', '$2::timestamptz'],
  [G, A, 'clock_timestamp() < t.cierra', 'true'],
  [G, A, 'z.contesta <= least(t.prep, cita_tope_envio(now()))', 'z.contesta <= t.prep'],
  [G, A, 'if (p.alcohol) return no(', 'if (false) return no('],
  [G, P, 'if (modo === "delivery" && !conTarjeta) {', 'if (false) {'],
  [G, P, 'const F1 = formaDePago(b, modo, conTarjeta', 'const F1 = sinForma(b, modo, conTarjeta'],
  [G, P, 'if (AP) await apartarApertura(c, opId, cuenta);', ''],
  [G, J, 'accesoPanel(negocio, "ord")', 'accesoPanel(negocio, "cat")'],
  [G, J, "'apertura.ajustes'", "'otra'"],
  [W, `${D}/page.tsx`, 'if (ENTORNO === "produccion") notFound();', ''],
  [W, `${D}/PanelFogon.tsx`, 'import { FOTO as CLI } from "./ClienteFogon2";', 'import { FOTO as CLI } from "./ClienteFogon2";\nimport { db } from "@/lib/db";'],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${a.slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
