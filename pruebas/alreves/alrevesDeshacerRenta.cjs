// Prueba al revés del guardián deshacerDevuelveTodo (Seguridad · S-70): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'deshacerDevuelveTodo', RE = 'apps/web/lib/rentas.ts', PA = 'apps/web/app/panel/acciones-rentas.ts';
let bien = 0, total = 0;
const casos = [
  [RE, 'if (await esSuPersona(db(), q.actorId, x.uid)) return no(', 'if (q.por === "admin" && await esSuPersona(db(), q.actorId, x.uid)) return no(', 'a sí mismo'],
  [RE, "    await c.query(`select 1 from rentals where id = $1::bigint for update`, [x.rid]);\n    await c.query(`select 1 from payments", '    await c.query(`select 1 from payments', 'se toman, en ese orden'],
  [RE, "    await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [x.op]);\n", '', 'se toman, en ese orden'],
  [RE, 'if (h.vale && !h.antes) return no(', 'if (!h.vale) return no(', 'hasta que llega su día'],
  [RE, 'if (y.enCamino || (await c.query(`select 1 from hold_renewals', 'if ((await c.query(`select 1 from hold_renewals', 'en camino, no'],
  [RE, "if ((await c.query(`select 1 from disputes d", "if (false && (await c.query(`select 1 from disputes d", 'disputa del banco'],
  [RE, 'if (!d.ok) throw new NoSeDeshace(d.msg);', '', 'o ninguna'],
  [RE, 'for (const id of r.ids) await CO.ejecutarDevolucionPago(id, { nadieMira: true });', '', 'sale de lo que pasó'],
  [RE, 'if (v === "revisa") return {', 'if (false) return {', 'sale de lo que pasó'],
  [RE, "filter (where q.status = 'done'), 0))", "filter (where q.status in ('done', 'pending')), 0))", 'devuelto de verdad'],
  [RE, 'return v.falta > 0 || v.retenido; };', 'return v.falta > 0; };', 'el depósito retenido'],
  [RE, 'if (y.des && (await sinVolver(c, x.op))) return no(', 'if (false) return no(', 'ya volvió'],
  [RE, 'const y = await tomarRenta(c, x);\n      await c.query(`select pg_advisory_xact_lock(hashtext(\'cobro-fuera:renta:', 'const y = x;\n      await c.query(`select pg_advisory_xact_lock(hashtext(\'cobro-fuera:renta:', '«Un día más»'],
  [RE, 'actor: userId, toque: clave } }, c);', 'actor: userId, toque: clave } });', '«Un día más»'],
  [PA, 'if (a.que === "deshacer" && !puedeParte(x.partes, "pay")) return', 'if (false) return', 'pide «Cobros y plan»'],
  [RE, 'const n = ok ? await loCobrado(x.op) : null;', 'const n = ok ? { es: "No se cobró nada.", en: "Nothing was charged." } : null;', 'solo si es verdad'],
];
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
