// Prueba al revés del guardián pedidoTarde (24 dic, S-89; docs/diseno/plan/s89-pedido-que-no-queda-listo.md). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pedidoTarde';
const L = 'apps/web/lib/', K = L + 'pedido-tarde-comun.ts', Y = L + 'mayoreo-tarde.ts', T = L + 'pedido-tarde.ts', C = L + 'pedido-cancelar.ts', AP = 'apps/web/app/panel/acciones-pedidos.ts', AC = 'apps/web/app/(app)/pedido/[num]/acciones.ts', M = 'packages/db/migrations/0864_pedido_que_no_queda_listo.sql';
const casos = [
  [K, 'coalesce(${ENC_PROMETIDA}, o.promised_at, o.ready_at)', 'coalesce(${ENC_PROMETIDA}, o.ready_at)', 'la hora prometida es la primera'],
  [K, 'EFECTIVA_SQL = `greatest(${VIGENTE_SQL}, ', 'EFECTIVA_SQL = `greatest(${VIGENTE_SQL} + make_interval(mins => o.extra_min), ', 'se suman una sola vez'],
  [K, 'and now() >= ${VIGENTE_SQL} - case', 'and now() >= ${PROMETIDA_SQL} - case', 'se propone otra hora desde la vigente'],
  [K, '\n  and exists (select 1 from operation_delays td where td.operation_id = o.id and td.warned_at <= now() - ${PLAZO_CANCELA_SQL}))`', ')`', 'avisó antes al negocio'],
  [K, 'and not ${ESPERA_DOORDASH_SQL} and not ${DRIVE_SOPORTE} and (now()', 'and (now()', 'no espera a DoorDash'],
  [K, 'when td.accepted_at is not null then now() >= greatest(td.new_at, ${PROMETIDA_SQL}) + ${AVISO_CLIENTE_SQL}', 'when td.accepted_at is not null then true', 'si aceptó otra hora'],
  [K, 'and not ${RECOGIDO} and (not', 'and (not', 'lo recogido o lo que ya salió'],
  [K, 'PLAZO_SOLO_SQL = `greatest(${PLAZO_CANCELA_SQL}, ', 'PLAZO_SOLO_SQL = `greatest(interval \'0\', ', 'los plazos no se cruzan'],
  [K, '(td.times >= ${OTRA_HORA_VECES} or td.new_at > now())', '(td.new_at > now())', 'dos veces como mucho'],
  [K, "then greatest(${HASTA_SQL}, ${RECORDADO_SQL} + interval '45 minutes') end", 'then ${RECORDADO_SQL} end', 'no se cierra antes de la hora que se le dijo'],
  [K, 'and not o.alcohol then 2', 'then 2', 'el alcohol no pasa la noche'],
  [C, 'q.k === "cliente" ? CLIENTE_CANCELA_SQL', 'q.k === "cliente" ? "true"', 'cada quien con su reloj'],
  [C, 'disputa: z.disputa, tarde: z.tarde }', 'disputa: z.disputa, tarde: true }', 'se mira otra vez'],
  [C, '    if (o.disputa) return {', '    if (false) return {', 'con una disputa el cliente no lo cancela'],
  [C, 'return o.tarde ? null : {', 'return true ? null : {', 'sin pasar su hora no se cancela'],
  [C, 'and ($6::uuid is null or o.user_id = $6::uuid)', '', 'solo un pedido suyo'],
  [AC, 'cancelarTardeCliente(u.id, num)', 'cancelarTardeCliente(String(visto), num)', 'la de la sesión'],
  [AP, 'await (await import("@/lib/pedido-tarde")).cerrarNoRecogido(', 'void (await import("@/lib/pedido-cancelar")).cancelarTardeSolo("1"), await (await import("@/lib/pedido-tarde")).cerrarNoRecogido(', 'cancelarTardeSolo solo se usa en'],
  [T, '.find((x) => x.min === min)', '[0]', 'una de la lista del servidor'],
  [T, 'if (h.at.getTime() !== vio?.getTime()) return no(', 'if (!h.at) return no(', 'la hora que decía el botón'],
  [T, 'and x.at > ${PROMETIDA_SQL} and', 'and', 'después de la prometida'],
  [T, 'o.user_id = $1::uuid and o.number = $2', '$1::text is not null and o.number = $2', 'contesta solo quien pidió'],
  [T, 'd.new_at is not null and d.accepted_at is null and ${pared("d.new_at")} = $3', 'd.new_at is not null and $3::text is not null', 'la hora que se vio'],
  [T, "    if (o.alcohol) return no(", "    if (false) return no(", 'el alcohol no pasa la noche'],
  [T, "if (o.veces >= GUARDA_VECES) return", "if (false) return", 'tres veces como mucho'],
  [T, 'const alc = o.alcohol ? await alcoholAlEstante(c, o0.id, o.app)', 'const alc = o.alcohol ? { monto: 0, ids: [] as string[] }', 'solo vuelve el alcohol'],
  [T, 'alcoholDevuelto(op, c) - z.ya, z.saldo)', 'alcoholDevuelto(op, c), z.saldo)', 'el alcohol se devuelve por su parte'],
  [M, 'case when p_alcohol then least(', 'case when p_alcohol then greatest(', 'tope de madrugada'],
  [T, 'idem: `alc-vuelta-${op}`', 'idem: `alc-${Date.now()}`', 'la llave de su vuelta'],
  [T, ' where operation_delays.hold_until is null`', '`', 'no se cambia sola'],
  [T, "    if (o.ayuda) return no(", "    if (false) return no(", 'con ayuda abierta'],
  [T, "    if (o.disputa) return no(", "    if (false) return no(", 'con una disputa'],
  [T, "    await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o0.id]);\n", '', 'los cobros tomados por id'],
  [T, "'pedido.no_recogido'", "'otra.cosa'", 'en la auditoría'],
  [T, 'await D.cerrarAlertaSola("listo_stuck"', 'void ("listo_stuck"', 'la alerta se cierra sola'],
  [AP, 'if (a.kind !== "owner" && !a.partes.includes("all") && !a.partes.includes("pay")) return no("Cerrar un pedido', 'if (false) return no("Cerrar un pedido', '«Cobros»'],
  [L + 'encargos.ts', "and (o.mayoreo or coalesce(o.cancel_reason, '') <> 'no_recogido')", '', 'no devuelve lo que nadie recogió'],
  [K, "o.kind = 'market_order' and o.mayoreo", "o.kind = 'market_order'", 'de los pedidos y del mayoreo'],
  [Y, '($2::uuid is null or o.user_id = $2::uuid)', '($2::uuid is null or true)', 'solo quien lo pidió'],
  [Y, 'q.k === "cliente" ? z.alCliente : z.solo', 'true', 'el mismo reloj'],
  [Y, '    if (!toca) return', '    if (false) return', 'el mismo reloj'],
  [Y, '    await tomarCobro(c, numero);\n', '', 'el cobro tomado'],
  [Y, '    if (z.disputa) return', '    if (false) return', 'con una disputa'],
  [Y, '"no_recogido" && z.ayuda) return', '"no_recogido" && false) return', 'con ayuda abierta'],
  [Y, '    await cajasVuelven(c, o.id);\n', '', 'las cajas vuelven'],
  [Y, 'idem: `ccx-${o.id}`', 'idem: `may-${Date.now()}`', 'con la llave de los encargos'],
  [T, 'if (x.may && !k.startsWith("mas"))', 'if (false)', 'se avisa al mayorista'],
  [L + 'vendido-hoy.ts', "'no_recogido' and not o.mayoreo and", "'no_recogido' and", 'no cuenta como vendido'],
  [AC, 'cancelarTardeCliente(u.id, num)', 'cancelarTardeCliente(u.id, num), void (await import("@/lib/mayoreo-tarde")).cancelarMayoreoTardeSolo(num)', 'cancelarMayoreoTardeSolo solo se usa en'],
  [L + 'barrido.ts', 'barrerPedidosTarde()', 'nada()', 'tiene que correr'],
  [L + 'mayoreo.ts', 'const antes = paso === "aceptar" && !sabe ?', 'const antes = paso === "listo" && !sabe ?', 'ni «Aceptar» ni «Tengo menos»'],
  [L + 'mayoreo.ts', 'const antes = sabe ? null : await sinRecogerAntes(c, o.uid);', 'const antes = null as { veces: number; dias: number } | null;', 'ni «Aceptar» ni «Tengo menos»'],
  [L + 'mayoreo.ts', 'return x.veces >= x.tope ?', 'return x.veces > 99 ?', 'se cuentan los pedidos sin recoger'],
  ['apps/web/app/panel/acciones-mayoreo.ts', 'if (p.on && !r.on && p.leido !== true) return', 'if (false) return', 'haber leído'],
  [M, "check (times between 0 and 2)", "", 'una tercera hora'],
  [M, " check (hold_times between 0 and 3)", "", 'más de tres esperas'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
