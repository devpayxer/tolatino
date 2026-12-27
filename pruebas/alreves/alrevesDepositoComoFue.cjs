// Prueba al revés de depositoComoFue (24 dic; guardianes/fragmentos/deposito-como-fue.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor: pruebas/e2e/deposito-y-llave.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'depositoComoFue', L = 'apps/web/lib/', D = L + 'cita-deposito.ts', DC = L + 'deposito-comun.ts', F = L + 'citas-flujo.ts', C = L + 'citas.ts', V = L + 'visitas.ts', CO = L + 'cobros.ts', PA = L + 'pagos/pasarela.ts', OH = 'packages/db/migrations/0795_otra_hora_deposito_por_decir.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [D, 'depositoCobrado(p) ? "cobrado" : p === "held" ? "despues"', 'depositoCobrado(p) || p === "held" ? "cobrado" : p === "held" ? "despues"', 'solo lo que la base tiene cobrado'],
  [D, '"cita_ok_dep" : "cita_dep_cobrado", { dep: monto }, { unaVez: dep })', '"cita_ok_dep" : "cita_dep_cobrado", { dep: monto }, {})', 'solo cuando se cobró, y una vez'],
  [D, 'await AVISOS.negocio(numero, "biz_cita_dep_no", {', 'await AVISOS.negocio(numero, "biz_cita_no", {', 'una vez al negocio'],
  [D, 'if (!cerrada) await AVISOS.cliente(numero, "cita_dep_no"', 'await AVISOS.cliente(numero, "cita_dep_no"', 'una vez al negocio'],
  [D, 'cerrada = o.st === "done",', 'cerrada = false,', 'con la cita ya cerrada'],
  [D, 'await anotarNunca(o.id, dep, !cerrada);', 'await anotar(o.id, dep, null);', 'una vez al negocio'],
  [D, "not exists (select 1 from notif_once n where n.key = left($2::text || ':' || m.user_id::text, 200))", 'false', 'le quedó también al negocio'],
  [OH, "and old.status = 'change_proposed'", "and old.status = 'pending'", 'al aceptar la otra hora'],
  [OH, `'{"depPorDecir":"espera"}'::jsonb;`, `'{}'::jsonb;`, 'al aceptar la otra hora'],
  [L + 'citas-panel.ts', '"done", "nos"].includes(r.st)', '"done"].includes(r.st)', 'por pagoDicho'],
  [D, 'await anotar(o.id, ok, e === "sin" ? null : "espera");', 'await anotar(o.id, ok, null);', 'la cita queda por decir'],
  [F, 'await cobrarOperacion(o.id); await (await import("./cita-deposito")).decirDeposito(numero); }', 'await cobrarOperacion(o.id); await avisarCliente(numero, "cita_ok_dep"); }', 'al confirmar, el aviso del depósito'],
  [C, 'if (o.st === "confirmed" && o.dep > 0) return', 'if (false) return', 'la cita que se confirma sola dice'],
  [V, '...(auto && dep > 0 ? { depPorDecir: "nuevo" } : {}),', '', 'guarda que falta decir su depósito'],
  [L + 'citas-panel.ts', 'import "server-only";', 'import "server-only";\nexport const otra = (avisar: (...a: unknown[]) => void) => avisar("u", "cita_dep_cobrado", {});', 'solo desde lib/cita-deposito.ts'],
  [L + 'barrido.ts', '["citasDeposito", async () => (await import("./cita-deposito")).barrerDepositos()],', '', 'el barrido dice el depósito'],
  [DC, 'CAPTURA_TERMINAL.has(codigo ?? "") ? "failed" : pago', 'CAPTURA_TERMINAL.has(codigo ?? "") ? "held" : pago', 'no se dice retenido'],
  [C, 'pago: pagoDicho(r.status, r.pago, r.pfallo)', 'pago: r.pago', 'por pagoDicho'],
  [DC, "status = 'visible' for update`", "status = 'visible'`", 'las fotos de la cita se bloquean'],
  [C, 'if (!(await fotosListas(c, userId, fotos))) {', 'if (false) {', 'las fotos se comprueban antes de retener'],
  [V, 'if (!(await fotosListas(c, userId, fotos))) {', 'if (false) {', 'las fotos se comprueban antes de retener'],
  [V, 'const yaD = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2`', 'const yaD = (await c.query<{ number: string; status: string }>(`select number, status from operations where user_id = $1 and client_key = $2 and false`', 'con el candado puesto se vuelve a mirar'],
  [V, 'pago: `visita-${f.clave}-`, ', '', 'del intento con su tarjeta'],
  [C, 'llave: `cita-${f.clave}-${pm.slice(-24)}` };', 'llave: `cita-${f.clave}` };', 'del intento con su tarjeta'],
  [V, 'meta: { booking_key: f.clave,', 'meta: { appointment: numero,', 'del intento con su tarjeta'],
  [L + 'pagos/intento-tarjeta.ts', "else if ((await db().query(`select 1 from payment_actions where pi = $1 and status = 'soltada'`, [f.pi])).rowCount)", 'else if (false)', 'se suelta antes de retener otra'],
  [F, ' if (o.dep) await (await import("./cita-deposito")).decirDeposito(numero); };', ' };', 'se dice en el momento'],
  [CO, 'const libro = x.llave ? await gastarLlave(pi, { ...x, llave: x.llave }) : "suelta";', 'const libro: string = "suelta";', 'la llave se gasta antes de soltar'],
  [CO, 'if (libro === "guardada") return { e: "retenida", alertada: false };', '', 'la llave se gasta antes de soltar'],
  [CO, '  if (libro === "no_se_sabe") return noSeSabe(pi, x);\n', '', 'la llave se gasta antes de soltar'],
  [CO, '      if (x.sinGuardar) return "suelta";\n', '', 'si la base no contesta'],
  [C, '    if (retenido && !mandado) { await c.query("rollback to savepoint retenida")', '    if (retenido && !mandado) { await c.query("rollback")', 'se suelta antes de dejar el candado'],
  [V, '      await c.query("savepoint retenida");', '      ', 'se suelta antes de dejar el candado'],
  [V, '    mandado = true;\n', '', 'se suelta antes de dejar el candado'],
  [C, 'if (retenido) { await c.query("rollback to savepoint retenida"); await soltarSuelta(retenido.pi, { ...retenido, sinGuardar: true }); retenido = null; } await c.query("rollback"); return no("Una de las fotos', 'await c.query("rollback"); if (retenido) { await soltarSuelta(retenido.pi, retenido); retenido = null; } return no("Una de las fotos', 'si una foto ya no está'],
  [PA, 'if (ya?.status === "canceled") return otraVez(ya.id);', '', 'nunca se contesta como retenido'],
  [PA, 'if (eco.repetida && pi.status === "requires_capture" && ', 'if (false && ', 'nunca se contesta como retenido'],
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
