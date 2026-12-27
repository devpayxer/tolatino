// Al revés del guardián apartadoSoltado (TIE-0 · S4): se rompe cada regla y el guardián tiene que decirlo. Molde: alrevesTiendaConCita.cjs.
// Uso: node pruebas/alreves/alrevesApartadoSoltado.cjs
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'apartadoSoltado';
const S = 'apps/web/lib/apartado-soltar.ts', A = 'apps/web/app/panel/acciones-apartados.ts', L = 'apps/web/lib/layaway.ts';
const casos = [ // [archivo, texto, defecto, lo que debe decir]
  [A, `  const x = typeof id === "string" ? await accesoPanel(id, "ord") : null;
  if (!x) return SIN;
  const cobros`, `  const x = (typeof id === "string" ? await accesoPanel(id, "cat") : null)!;
  const cobros`, 'por la puerta del panel'],
  [A, 'x.partes.includes("pay");\n  const r = await (await import("@/lib/apartado-soltar"))', 'x.partes.includes("ord");\n  const r = await (await import("@/lib/apartado-soltar"))', 'lo dice la sesión'],
  [A, "faltan }, (c) => c.query(", "faltan }, () => db().query(", 'la auditoría va en la misma transacción'],
  [S, 'if (!s.puede("tx", "aprobar")) return no(', 'if (!s.puede("tx", "ver")) return no(', 'primero tx:aprobar'],
  [S, 'ciudades: s.ciudadesRol', 'ciudades: []', 'solo las ciudades de su rol'],
  [S, '($2::text is null or o.business_id = $2) and', '($2::text is null or true) and', 'solo un apartado de ese negocio'],
  [S, 'if (q.k === "equipo") {', 'if (q.k === "negocio") {', 'suelta lo suyo'],
  [S, 'from payments where operation_id = $1::bigint order by payments.id for update`', 'from payments where operation_id = $1::bigint order by payments.id`', 'los candados'],
  [S, 'if (z.enc) return no(', 'if (false) return no(', 'su propio «Cancelar»'],
  [S, 'if (z.st !== "confirmed") return no(', 'if (z.st === "done") return no(', 'solo se suelta lo confirmado'],
  [S, 'if (z.etapa === "on_the_way") return no(', 'if (false) return no(', 'lo que ya salió'],
  [S, '(z.app || o.plan) && !q.cobros', 'z.app && !q.cobros', 'hace falta «Cobros»'],
  [S, 'if (z.paga) return no(', 'if (false) return no(', 'mientras se cobra una cuota'],
  [S, 'await seDebe(c, { opId: o.id, idem: llave,', 'await seDebe(db(), { opId: o.id, idem: llave,', 'queda escrito antes'],
  [S, 'await saldar(llave)', 'await pendiente(q, o)', 'con lo ya escrito'],
  ['apps/web/lib/barrido.ts', '(await import("./apartado-soltar")).barrerSoltados()', 'undefined', 'antes de «deudas»'],
  [S, 'fee_kept_cents = 0, ', '', 'no deja cargo'],
  [S, 'await volver(c, o.id, sin);', '', 'las existencias y la auditoría'],
  [S, ' and not (l.id = any($2::bigint[]))', '', 'lo que ya no está no vuelve'],
  [S, 'motivoCxNegTexto(mo.m, null), cli', 'motivoCxNegTexto(mo.m, mo.t), cli', 'el texto libre'],
  [L, 'if (vivo !== "active" && vivo !== "late") return no(', 'if (vivo === "paid") return no(', 'con el candado puesto'],
  [L, 'if (x.kind === "balance" && x.lst === "cancelled") await soltarCuotas(x.op);', '', 'un plan cancelado no cobra'],
  [L, '  await soltarCuotas(opId);\n', '', 'un plan cancelado no cobra'],
  [L, '["cancelled", "declined", "expired"].includes(x.ost)', 'x.ost !== "pending"', 'D4'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
