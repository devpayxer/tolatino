// Al revés del guardián cancelarPideCobros (23 dic, S-50): cada caso rompe una parte; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..'), G = 'cancelarPideCobros';
const L = 'apps/web/lib/', A = 'apps/web/app/panel/', I = L + 'inscripciones.ts', DC = L + 'devolucion-cancelar.ts';
const PIDE = 'const sinPermiso = faltaCobros(o, pagar); if (sinPermiso) return sinPermiso;\n';
const casos = [
  // un motor deja de pedirlo
  [L + 'noche-reservas.ts', PIDE, '\n', 'cancelarNocheNegocio cancela'],
  [L + 'fiestas-reservas.ts', PIDE, '\n', 'cancelarFechaNegocio cancela'],
  [L + 'viajes.ts', 'const sinPermiso = faltaCobros(ops, pagar); if (sinPermiso) return sinPermiso;\n', '\n', 'cancelarSalida cancela'],
  [L + 'evento-privado.ts', 'const sinPermiso = faltaCobros({ ...o, pay: o.pst ?? o.pay }, pagar); if (sinPermiso) return sinPermiso;\n', '\n', 'cancelarEvpNegocio cancela'],
  [I, 'const sinPermiso = faltaCobros({ ...o, amount: o.amount ?? o.mat }, pagar); if (sinPermiso) return sinPermiso;\n', '\n', 'cancelarInscNegocio cancela'],
  [L + 'envios-cancelar.ts', 'const sinPermiso = faltaCobros(', 'const _s = faltaCobros(', 'cancelarEnvioConDevolucion cancela'],
  // lo mira después de escribir
  [L + 'viajes.ts', '    const sinPermiso = faltaCobros(ops, pagar);', '    await c.query(`update trip_runs set seats_booked = 0 where id = $1::bigint`, [run]);\n    const sinPermiso = faltaCobros(ops, pagar);', 'cancelarSalida escribe antes'],
  // la acción miente sobre el permiso
  [A + 'acciones-noche.ts', '!!(await accesoPanel(id, "pay"))', 'true', 'la acción no le pasa el permiso'],
  // la regla se afloja
  [DC, '(o.status === "confirmed" && o.pay === "held") || ', '', 'la regla de cuándo'],
  [DC, 'pagar !== true && (Array', 'pagar === false && (Array', 'la regla de cuándo'],
  // una acción nueva que devuelve sin mirar nada, por una importación dinámica
  [A + 'acciones-noche.ts', null, '\nexport async function nocheDevolverZz(id: string) { const M = await import("@/lib/cobros"); return M.devolverOperacion({ opId: id } as never); }\n', 'nocheDevolverZz acaba devolviendo'],
  [A + 'acciones-citas.ts', '  const pagar = typeof id === "string" && !!(await accesoPanel(id, "pay"));', '  const pagar = true;', 'citaAyudaResponder acaba devolviendo'],
  // lo que una renta cobró de más deja de salir de la regla
  [L + 'cobros.ts', "when 'deposito' then p.kind = 'security' else false end", "else true end", 'solo devuelve entero lo que la regla'],
  // quitar a alguien del equipo devuelve sus citas
  [L + 'equipo-salida.ts', 'if (cancela.some((v) => v.dinero) && !x.pay) return no(', 'if (false) return no(', 'quitar a alguien con citas pagadas'],
  [A + 'acciones-equipo.ts', 'pay: !!(await accesoPanel(id, "pay")) })', 'pay: true })', 'quitar a alguien con citas pagadas'],
  // Drive deja de ser solo del dueño
  [A + 'acciones-drive.ts', '  if (!(a.kind === "owner" || a.partes.includes("all"))) return no("Cancelar el viaje', '  if (false) return no("Cancelar el viaje', 'DoorDash es solo del dueño'],
  // el cobro se lee en la misma sentencia que el candado
  [L + 'evento-privado.ts', '  if (lock && !(await c.query(`select 1 from operations o', '  if (false && !(await c.query(`select 1 from operations o', 'leerEvp: el candado'],
  // antes de su fecha
  [I, '    if (o.det.starts_on && !empezo(o)) return TODAVIA(String(o.det.starts_on));\n', '', 'marcarInsc: antes de su fecha'],
  [I, '    if (g.inicio > g.hoy) return no(', '    if (false) return no(', 'marcarGrupo: antes de su fecha'],
  [L + 'inscripciones-comun.ts', '(inicio ? inicio <= hoy : detalle === "started")', '(detalle === "started")', 'lo dice la fecha'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)).join('\n'); }
};
for (const [f, a, b, dice] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (a !== null && !orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const caza = r.includes(dice);
  console.log(`  ${caza ? '✓' : '✗'} ${G} al revés (${dice})${r ? ' → ' + r.trim().split('\n')[0].slice(0, 190) : ''}`);
  if (caza) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
