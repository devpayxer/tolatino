// Prueba al revés del guardián cobroTardeNoSePierde (24 dic, 0829). Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const X = ENT.RAIZ, G = 'cobroTardeNoSePierde';
const L = 'apps/web/lib/', R = L + 'repartidor.ts', C = L + 'cobro-tardio.ts', O = L + 'repartidor-ofertas.ts', P = 'apps/web/app/repartidor/Repartidor.tsx', AP = 'apps/web/app/panel/acciones-repartidores.ts', AA = 'apps/web/app/admin/acciones-repartidores.ts', M = 'packages/db/migrations/0829_cobro_tardio.sql';
const casos = [
  [R, 'if (!o) return paso === "entregado" ? guardar(op) : {', 'if (!o) return {', 'de quien ya no tiene el pedido se guarda'],
  [R, 'if (o.status !== "confirmed") return paso === "entregado" ? guardar(o.id) : {', 'if (o.status !== "confirmed") return {', 'que se canceló se guarda'],
  [R, 'if (dejado?.n !== Number(efectivo)) return guardar(o.id);', '', 'no se contesta «listo»'],
  [C, 'const y = L.find((l) => l.status === "open");', 'const y = undefined as (typeof L)[number] | undefined;', 'una sola declaración abierta'],
  [C, 'cuenta_que_queda(a.driver_user) = cuenta_que_queda($2::uuid) order by', '$2::uuid is not null order by', 'solo de quien tuvo el pedido'],
  [C, "if (await tope()) return { ok: false, msg: TOPE_DIA, espera: true };", '', 'un tope por persona y día'],
  [C, 'if (cents !== null && a.anotado === cents) return { ok: true, hecho: true };', '', 'no se guarda otra vez'],
  [C, '    if (corrige) {', '    if (false) {', 'nunca se suma'],
  [C, "(l.in_order or ${cuentaAparteSql()}))`;", "true)`;", 'un solo efectivo en el corte'],
  [L + 'reparto-comun.ts', '.settled_cents - coalesce(${l}.was_cents, 0))', '.settled_cents)', 'un solo efectivo en el corte'],
  [C, 'corrige ? f.anotado : toca ? null : f.antes]', 'corrige ? f.anotado : null]', 'un solo efectivo en el corte'],
  [R, 'case when pr.hay then pr.era else o.cash_collected_cents end', 'o.cash_collected_cents', 'el corte del día en que se decide'],
  [R, 'sum(${negocioDeSql("k.dado")})::int as efectivo', 'sum(k.dado)::int as efectivo', 'la cuenta de siempre'],
  [L + 'reparto-comun.ts', '`least(${x}, ${suyoSql(a)})`', 'x', 'la cuenta de siempre'],
  [C, `or $2::date is null and t."porEntregar"`, '', 'falta por entregar sigue saliendo'],
  [R, ' or d.id = any($3::bigint[])', '', 'falta por entregar sigue saliendo'],
  [C, ' && !a.otra && cents === a.total)', ' && !a.otra)', 'lo que nadie contradice'],
  [C, 'a.mio && a.cerrado && !a.otra', 'a.mio && a.cerrado', 'lo que nadie contradice'],
  [C, 'includes(cents)))) return { ok: true, id: L[0]!.id, nuevo: false, msg: YA_DECIDIDO }', 'includes(cents)) || true)) return { ok: true, id: L[0]!.id, nuevo: false, msg }', 'un monto nuevo se guarda'],
  [C, 'not l.in_order and ${devolverSql()} > 0', 'false', 'queda por devolver'],
  [C, 'if (mal) return { ok: false, msg: mal };\n    const hay', 'const hay', 'nunca el repartidor'],
  [C, 'hay !== Number(monto)', 'false', 'el monto que se vio'],
  [M, 'cuenta_que_queda(x.driver_user) = cuenta_que_queda(new.handed_by)', 'false', 'se marcan una vez'],
  [M, "and x.status = 'resolved' and cuenta_que_queda(x.driver_user) = cuenta_que_queda(a.driver_user)", 'and false', 'no vuelve a parar el pedido'],
  [R, 'x.pay_mode === "entrega" && !x.aclarar ?', 'x.pay_mode === "entrega" ?', 'no se le pide cobrar'],
  [R, 'return efectivo == null ? { ok: false, msg: NO_COBRES } as const : guardar(o.id);', 'return { ok: false, msg: NO_COBRES } as const;', 'no se le pide cobrar'],
  [L + 'repartidor-admin.ts', 'if (cobro) return { ok: false,', 'if (false) return { ok: false,', 'se resuelve decidiendo'],
  [C, 'if (f.inc && !hereda && !debeDevolver)', 'if (f.inc && !debeDevolver)', 'se resuelve decidiendo'],
  [C, 'if (f.inc && !hereda && !debeDevolver)', 'if (f.inc && !hereda)', 'se resuelve decidiendo'],
  [C, 'x.refund_at >= i.created_at)', 'false)', 'con dinero por devolver no se cierra'],
  [C, 'and ${ultimoCobroSql("lw")})\n     - (select', ')\n     - (select', 'lo último decidido'],
  [C, 'and ${ultimoCobroSql(l)} then', 'then', 'lo último decidido'],
  [C, '- ${entregadoSql(l)} else 0', 'else 0', 'lo último decidido'],
  [R, 'n + t.debe, 0)', 'n + (t.porEntregar ? t.efectivo : 0), 0)', 'lo último decidido'],
  [C, '${quedaSinEntregarSql()} > 0 or', 'true or', 'no se vuelve a pedir'],
  [P, 'resto.push(r.fin ? { ...x, alto: r.msg } : x)', 'resto.push(x)', 'los reintentos se espacian'],
  [P, 'x.no || x.alto ? x : conEspera(x)', 'x', 'los reintentos se espacian'],
  ['apps/web/app/repartidor/acciones.ts', 'if (!(await dentroDelTope("ruta_pos", `paso:${u.id}`, TOPE_PASO)))', 'if (false)', 'repPaso con su tope'],
  [C, 'if (decision === "cobro") await porDevolver(f.id);', '', 'devolver ese efectivo'],
  [M, "new.phone_at <= least(coalesce(a.to_at, now()), now()) + interval '5 minutes'", 'true', 'nunca en el futuro'],
  [C, '($1::text is null or l.business_id = $1) and ', '', 'se ven solo los cobros de su negocio'],
  [C, ' and (cardinality($2::text[]) = 0 or l.city_id = any($2::text[]))', '', 'se ven solo los cobros de su negocio'],
  [C, '(c): Promise<Hecho> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', '(c): Promise<Hecho> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', 'se deciden solo los cobros de su negocio'],
  [C, '(c): Promise<Marca> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', '(c): Promise<Marca> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', 'en su negocio o sus ciudades'],
  [C, '(c): Promise<Hecho> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', '(c): Promise<Hecho> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2)', 'se deciden solo los cobros de su negocio'],
  [C, '(c): Promise<Marca> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2) and (cardinality($3::text[]) = 0 or city_id = any($3::text[]))', '(c): Promise<Marca> => {\n    const op = (await c.query<{ op: string }>(`select operation_id::text as op from delivery_late_steps where id = $1::bigint and ($2::text is null or business_id = $2)', 'en su negocio o sus ciudades'],
  [AP, 'listarCobros({ negocio: a.negocio.id,', 'listarCobros({ negocio: id,', 'salen de la sesión'],
  [AP, 'resolverCobro({ negocio: a.negocio.id,', 'resolverCobro({ negocio: id,', 'salen de la sesión'],
  [AP, 'if (!conCobros(a)) return no(', 'if (false) return no(', 'pide además «Cobros»'],
  [C, 'if (equipo ? !q.equipo.puede("tx", "aprobar") : !q.cobros) return', 'if (false) return', 'quien puede mover dinero'],
  [AA, 'if (!s.puede("tx", "aprobar")) return no(E2("Tu rol no decide', 'if (false) return no(E2("Tu rol no decide', 'el permiso de dinero'],
  [AA, 'if (!s || !s.puede("dlv", "editar")) return null;', 'if (!s) return null;', 'ver y decidir piden'],
  ['apps/web/lib/repartidor-pase.ts', 'if (await cobroPorAclarar(c, p.op)) return { ok: false, msg: COBRO_ABIERTO };', '', 'no se abre ni se confirma'],
  ['apps/web/lib/repartidor-pase.ts', 'if (tengo && (await cobroPorAclarar(c, op))) return { ok: false, msg: COBRO_ESPERA } as const;', '', 'no se abre ni se confirma'],
  [C, "h.status = 'open' and op_cobro_por_aclarar($1::bigint)", "h.status = 'open' and false", 'se cierra el cambio de repartidor'],
  [C, 'if (!l?.mio) return', 'if (!l) return', 'solo el repartidor de ese cobro'],
  [C, 'l.driver_user = any (sus_cuentas(cuenta_que_queda($1::uuid))::uuid[]) and (l.status', '$1::uuid is not null and (l.status', 've solo sus cobros'],
  [C, 'await c.query(`select 1 from operations where id = (select operation_id from delivery_late_steps where id = $1::bigint) for update`, [x.id]);', '', 'primero se toma el pedido'],
  [M, 'create trigger operations_cobro_abierto before update', 'create trigger operations_cobro_otro before update', 'paran el pedido'],
  [P, 'if (!r.guardado && !(r.fin && x.efectivo === undefined)) { resto.push(r.fin ? { ...x, alto: r.msg } : x); continue; }', '', 'la cola suelta un paso solo'],
  [P, 'if (Date.now() - enviando.current < 90000) return;', '', 'dos envíos de la cola a la vez'],
  [M, "and s.status = 'open' and s.blocks)", "and (s.status = 'open' and s.blocks or s.outcome = 'cobro' and not s.in_order))", 'solo mientras está sin decidir'],
  [M, 'new.driver_id is not null and new.driver_id is distinct from old.driver_id then', 'false then', 'no pasa a otro repartidor'],
  [M, 'new.cash_collected_cents is not null and new.cash_collected_cents is distinct from old.cash_collected_cents then', 'false then', 'no se cobra otra vez'],
  [M, "new.cancelled_by is not distinct from 'admin' then return new", 'true then return new', 'solo cancela el equipo'],
  [M, 'create trigger drive_deliveries_aclarar_cobro before insert on drive_deliveries for each row execute function drive_deliveries_cobro_abierto();', '', 'paran el pedido y a DoorDash'],
  [R, 'if (driverId !== null && (await cobroPorAclarar(c, o.id))) return', 'if (false) return', 'miran si hay un cobro'],
  [O, 'if (await cobroPorAclarar(c, op)) {', 'if (false) {', 'miran si hay un cobro'],
  [L + 'repartidor-auto.ts', 'and not op_cobro_por_aclarar(o.id)', '', '«Ofrecer solo»'],
  [M, 'cuenta_que_queda(x.driver_user) = cuenta_que_queda(new.resolved_by)', 'x.driver_user = new.resolved_by', 'no deja que decida el repartidor'],
  [C, 'if (await esSuPersona(c, quien, ...f.uids)) return { puede: [], porque: PROPIO };', '', 'nadie decide lo suyo'],
  [C, 'if (!equipo && f.caso === "alcohol") return', 'if (false) return', 'es solo del equipo'],
  [C, 'await auditar(c, {', 'void auditar(c, {', 'la misma transacción'],
  [AP, 'mas: string | null } | null> {\n  const a = await entrar(id, "ord");', 'mas: string | null } | null> {\n  const a = await entrar(id, "ord", "dlv");', '«Entrega» sola no alcanza'],
  [AA, 'if (!s || !s.puede("dlv", "editar")) return no(E2("Tu rol solo puede ver Repartidores.", "Your role can only view Couriers."));\n  if (!s.puede("tx"', 'if (!s) return no("");\n  if (!s.puede("tx"', 'ver y decidir piden'],
  [L + 'datos/fusion-dinero.ts', "exists (select 1 from delivery_late_steps s where s.driver_user = u.id and s.status = 'open')", "(select sum(s.cash_cents) from delivery_late_steps s where s.driver_user = u.id) > 0", 'se lee en el corte'],
  [L + 'repartidor-admin.ts', 'export async function levantarSancion(', 'export const suelta = (c: PoolClient) => c.query(`update delivery_late_steps set warned_at = now()`);\nexport async function levantarSancion(', 'solo en lib/cobro-tardio.ts'],
  [C, 'await cerrarEntrega(c, { id: f.op }, monto, ef,', 'await cerrarOtro(c, { id: f.op }, monto, ef,', 'con la misma función'],
  [L + 'barrido.ts', 'barrerCobrosTarde()', 'nada()', 'corre en el barrido'],
  [C, 'set alert_at = now() where id', "set alert_at = now(), status = 'resolved' where id", 'nunca decide un cobro'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(X, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  let l;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: X, stdio: 'pipe' }); }
  catch (e) { l = String(e.stderr).split('\n').find((x) => x.includes(`[${G}]`) && x.includes(dice)); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)}) → ${(l ?? 'no lo cazó').trim().slice(0, 170)}`);
  if (l) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(X, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
