// Prueba al revés de driveFirmarCola (9dd-10 · LAUNCH «Liberación a dos firmas sin cola ni aviso», ref. 91c762ea): la cola «Por firmar» de la liberación a dos firmas
// de DoorDash y su aviso al equipo de dinero. Dinero y permisos: cada defecto de la clase se siembra (la cola con un rol que no es del dinero, la primera firma que no
// abre su caso o lo abre fuera de la transacción, la segunda que no lo decide, el aviso dentro de la transacción, a quien pidió la firma, sin marca de «una vez», sin
// candado, a otro rol; el barrido que no cierra lo vencido; el detalle que ofrece firmar a quien no debe o nombra a quien no es) y su guardián lo caza ([guardián] en la
// salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa de verdad, con la base: pruebas/e2e/dlv9dd3.cjs (sección 14: el caso, el aviso una vez, nunca a quien pidió, el barrido) y pruebas/e2e/col9dd10.cjs (la cola en el navegador).
// Uso: node pruebas/alreves/alrevesDriveFirmarCola.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const CO = 'apps/web/lib/colas.ts', LI = 'apps/web/lib/drive-liberar.ts', FI = 'apps/web/lib/drive-firmas.ts', DS = 'apps/web/lib/drive-despacho.ts', AC = 'apps/web/lib/admin-colas.ts',
  UI = 'apps/web/app/admin/ColasDrive.tsx', M = 'packages/db/migrations/0436_drive_por_firmar.sql',
  M455 = require('../lib/ultima-fn.cjs').archivoUltimaFn('caso_partes'); // la última definición de caso_partes (0455, S-02; hoy 1031, Ig-7)
const G = 'driveFirmarCola', V = 'colaConVista', B = 'colasEnLaBase', N = 'equipoNoActuaSobreSuNegocio', P = 'avisoConPlantilla';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // 1 · Quién la ve y su plazo.
  [G, 'la cola la ve también Soporte (un rol sin el permiso del dinero)', CO, 'roles: ["admin", "finanzas", "lectura"], regla: ["Una persona del equipo firmó', 'roles: ["admin", "finanzas", "soporte", "lectura"], regla: ["Una persona del equipo firmó', true],
  [G, 'la cola sin su plazo de Configuración', CO, 'slaCfg: "cola_sla_firmar", roles: ["admin", "finanzas", "lectura"]', 'roles: ["admin", "finanzas", "lectura"]', true],
  [G, 'queue_roles de «firmar» con Soporte', M, "'{admin,finanzas,lectura}'::text[]))", "'{admin,finanzas,soporte,lectura}'::text[]))", true],
  [B, 'la cola nueva sin ampliar el CHECK de queue_items', M, "perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['firmar']);", 'perform 1;', true],
  [N, 'caso_partes sin la rama de «drive_delivery» (el caso sale «desconocido»)', M455, "    when 'drive_delivery' then", "    when 'drive_deliveryx' then", true],
  // 2 · Las dos transacciones de la liberación.
  [G, 'la primera firma no abre su caso en «Por firmar»', LI, '      await abrirColaFirma(c, { entrega: x.entrega, ciudad: d.ciudad, negocio: d.negocio });\n', '', true],
  [G, 'la primera firma abre su caso fuera de la transacción (después del commit)', LI, '      await abrirColaFirma(c, { entrega: x.entrega, ciudad: d.ciudad, negocio: d.negocio });\n      return { r: "espera"', '      return { r: "espera"', true],
  [G, 'la segunda firma libera y no decide el caso', LI, '    await cerrarColaFirma(c, { entrega: x.entrega, actorId: x.actorId, motivo });\n', '', true],
  [G, 'el aviso sale DENTRO de la transacción de la primera firma', LI, '      await abrirColaFirma(c, { entrega: x.entrega, ciudad: d.ciudad, negocio: d.negocio });\n      return { r: "espera"', '      await abrirColaFirma(c, { entrega: x.entrega, ciudad: d.ciudad, negocio: d.negocio });\n      await avisarFirmaPendiente(FIRMA_HORAS, x.entrega);\n      return { r: "espera"', true],
  [G, 'la primera firma no avisa nunca (se queda sin aviso hasta el barrido)', LI, '    await avisarFirmaPendiente(FIRMA_HORAS, x.entrega).catch(() => undefined);\n', '', true],
  // 3 · El aviso.
  [G, 'el aviso llega también a quien pidió la firma', FI, '  if (await esSuPersona(db(), u, x.quien)) return false;\n', '', true],
  [G, 'el aviso llega a la clienta del pedido', FI, '  if (await esSuPersona(db(), u, x.cliente)) return false;\n', '', true],
  [G, 'el aviso llega a alguien del negocio del pedido', FI, '  if (await esSuNegocio(db(), u, x.negocio)) return false;\n', '', true],
  [G, 'el aviso va a todos los candidatos sin filtrar', FI, 'for (const u of cand) if (await puedeRecibir(u, x)) ids.push(u);', 'ids.push(...cand);', true],
  [G, 'el aviso sin su marca de «una vez» (se repite cada minuto)', FI, "        and not exists (select 1 from notifications n where n.ref_kind = 'drive_firma' and n.ref_id = q.id::text || ':' || f.fid)\n", '', true],
  [G, 'el aviso sin el candado del caso (dos corridas a la vez lo mandan dos veces)', FI, "      await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`drive_aviso:drive_firma:${marca}`]);\n", '', true],
  [G, 'el aviso llega también a Soporte', FI, "m.role in ('admin', 'finanzas')", "m.role in ('admin', 'finanzas', 'soporte')", true],
  [G, 'el aviso sin el enlace al caso', FI, 'href: `/admin/colas?caso=${x.qid}`, ref: ["drive_firma", marca]', 'ref: ["drive_firma", marca]', true],
  [P, 'el aviso con una plantilla que no existe', FI, 'avisarMuchos(ids, "din_aviso", v,', 'avisarMuchos(ids, "din_firma", v,', true],
  // 4 · La segunda firma, el barrido.
  [G, 'decidir el caso de una entrega toca también los ya decididos', FI, "and subject_id = $1 and status = 'open'`, [x.entrega, x.actorId, x.motivo]", 'and subject_id = $1`, [x.entrega, x.actorId, x.motivo]', true],
  [G, 'el barrido no distingue lo vencido de lo que salió de soporte', FI, "then 'sin_soporte' else 'caducada' end,\n", "then 'sin_soporte' else 'sin_soporte' end,\n", true],
  [G, 'el barrido decide con una persona (decided_by)', FI, 'set status = \'decided\', decided_by = null, decided_at = now(),', 'set status = \'decided\', decided_by = (select user_id from staff_members limit 1), decided_at = now(),', true],
  [G, 'el barrido de Drive no corre «Por firmar»', DS, '  const nf = await firmasDelBarrido();\n', '  const nf = 0;\n', true],
  [G, 'el barrido de Drive lo corre después de la salida de «Drive apagado»', DS, '  const nf = await firmasDelBarrido();\n  // Revisión 6', '  // Revisión 6', true],
  // 5 · El detalle.
  [G, 'el detalle ofrece firmar a quien ya firmó', AC, 'f.mia && !f.suya && s.puede("tx", "aprobar")', 'f.mia && s.puede("tx", "aprobar")', true],
  [G, 'el detalle ofrece firmar sin el permiso del dinero', AC, '!f.suya && s.puede("tx", "aprobar") &&', '!f.suya &&', true],
  [G, 'el detalle ofrece firmar a quien no nombró la primera persona', AC, 'const puedeFirmar = !!f && f.mia && ', 'const puedeFirmar = !!f && ', true],
  [G, 'el detalle ofrece firmar lo que es de su negocio', AC, '&& !suyoP && !suyoN && !pk.desconocido;', '&& !suyoP && !pk.desconocido;', true],
  [G, 'el detalle firma nombrando a otra persona (la que la primera nombró, no la que firmó)', UI, 'driveLiberar(f.entrega, m, f.quienId)', 'driveLiberar(f.entrega, m, f.paraId ?? "")', true],
  [G, 'la pantalla ofrece «Firmar y liberar» sin esperar al servidor', UI, 'const puede = "puedeFirmar" in k && !!k.puedeFirmar;', 'const puede = true;', true],
  [G, '«suya» compara la misma cuenta, no la persona', FI, 'cuenta_que_queda($2::uuid) = cuenta_que_queda(uuid_o_nulo(f.quien)) as suya', 'f.quien = $2::text as suya', true],
  [V, 'la cola «firmar» sin título en la lista', AC, '      : x.queue === "firmar" ? { title:', '      : x.queue === "firmarx" ? { title:', true],
  [V, 'la cola «firmar» sin detalle en Colas', UI, 'if (k.queue === "firmar") return E2(`Por firmar', 'if ((k.queue as string) === "firmarx") return E2(`Por firmar', true],
  // 6 · Revisión de Fable (13 dic): bloqueo de la migración, ampliar_check que falla, aviso por firma, el barrido con el candado de la entrega, la vista con la regla del servidor.
  [G, 'la migración sin lock_timeout (los checks se quitan y se ponen bajo bloqueo exclusivo)', M, "set local lock_timeout = '5s';\n", '', true],
  [G, 'ampliar_check vuelve en silencio si no encuentra el check', M, "raise exception 'ampliar_check: no existe el check % de %', nombre, t;", 'return;', true],
  [G, 'el aviso se marca por caso, no por firma (una nueva primera firma no avisa a la persona nombrada)', FI, 'const marca = `${x.qid}:${x.fid}`;', 'const marca = `${x.qid}`;', true],
  [G, 'el barrido cierra sin el candado de la entrega (una segunda firma a la vez queda «caducada»)', FI, 'order by d.id for update of d`', 'order by d.id`', true],
  [G, 'el detalle muestra solo la firma más reciente (quien fue nombrado antes pierde el botón)', FI, "(e.after->>'segunda' = $2::text) desc, e.at desc, e.id desc", 'e.at desc, e.id desc', true],
  // Controles: no deben caer.
  [G, 'control: otro texto en el aviso', FI, 'una liberación de DoorDash espera una segunda firma', 'una liberación de DoorDash espera la otra firma', false],
  [G, 'control: otro texto en el motivo del cierre sin persona', FI, 'La entrega ya no está en soporte', 'La entrega salió de soporte', false],
  [G, 'control: otro texto en lo que dice el detalle', UI, 'Esa firma ya no vale', 'Esa firma ya venció', false],
  [G, 'control: otro número de candidatas por barrido', FI, 'order by q.opened_at limit 50', 'order by q.opened_at limit 40', false],
];
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [g, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f);
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${g} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
