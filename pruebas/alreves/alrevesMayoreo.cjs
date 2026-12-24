// Prueba al revés del guardián mayoreoPrecioDeLaBase (22 dic, Productos P-3: el pedido al por mayor) y de las dos políticas nuevas de rlsTablasDelicadas.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mayoreoPrecioDeLaBase', RL = 'rlsTablasDelicadas';
const L = 'apps/web/lib/', M = L + 'mayoreo.ts', K = L + 'mayoreo-comun.ts', E = L + 'encargos.ts', CI = L + 'encargos-ciclo.ts', S = 'packages/db/migrations/0557_mayoreo.sql', AP = 'apps/web/app/panel/acciones-mayoreo.ts', PL = 'apps/web/app/admin/acciones-planes.ts';
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs'); // 23 dic · 0691 redefine las dos con la tasa exacta de la línea
const LIN = archivoUltimaFn('operation_lines_mayoreo'), CTA = archivoUltimaFn('mayoreo_cuenta'), I = 'impuestoPorClase';
const casos = [
  [G, M, 'unit = pr.cents + E.extra;', 'unit = l.visto;'],
  [G, M, 'if (l.visto !== unit) cambio.push(', 'if (false) cambio.push('],
  [G, M, 'if (p.total !== est) alto(', 'if (false) alto('],
  [G, M, '(cajas.get(it.id) ?? 0) + q', 'q'],
  [G, M, 'if (falta) alto(', 'if (falta && modo === "delivery") alto('],
  [G, M, 'if (conTarjeta && est > r.tope) alto(', 'if (conTarjeta && sub > r.tope) alto('],
  [G, M, 'if (r.soloNegocios && !comp?.giro) alto(', 'if (false) alto('],
  [G, M, ', bp: r.bp }, c)', ' }, c)'],
  [G, K, 'e.c < cents) {', 'true) {'],
  [G, K, 'oferta != null && oferta < cents', 'oferta != null'],
  [G, M, "await c.query(`select 1 from payments where operation_id = $1::bigint and kind = 'full' order by payments.id for update`, [id]);\n", ''],
  [G, M, 'if (visto !== t.total) return', 'if (false) return'],
  [G, M, 'if (l.falta) return', 'if (false) return'],
  // 23 dic
  [G, AP, 'leerDinero(x?.c, PRECIO_CAJA)', '({ ok: true as const, v: Math.round(Number(x?.c) * 100) })'],
  [G, AP, 'if (pide) return pide;', ''],
  [G, E, "p.kind = 'full' and o.mayoreo and o.status in ('cancelled', 'declined', 'expired')", "p.kind = 'full' and o.mayoreo and o.status = 'cancelled'"],
  [G, E, 'p.id limit 50`', 'p.id`'],
  [G, L + 'barrido.ts', '(await import("./encargos")).barrerMayoreoSinSoltar()', '0'],
  [G, L + 'mayoreo-equipo.ts', 'if (!s.puede("tx", "aprobar")) return no(', 'if (false) return no('],
  [G, L + 'mayoreo-equipo.ts', 'and o.mayoreo and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))', 'and o.mayoreo and $2::text[] is not null'],
  [G, L + 'mayoreo-equipo.ts', 'if (await esSuPersona(db(), s.id, o.uid)) return no(', 'if (false) return no('],
  [G, L + 'mayoreo-equipo.ts', 'if (await esSuNegocio(db(), s.id, o.bid)) return no(', 'if (false) return no('],
  [G, L + 'mayoreo-equipo.ts', 'action: "pedido.cancelar_equipo"', 'action: "otra"'],
  [G, E, "d.status in ('needs_response', 'under_review', 'lost', 'accepted')", "d.status = 'x'"],
  [G, L + 'pedido-cancelar.ts', 'return MQ.cancelarMayoreoEquipo(s, {', 'await MQ.cancelarMayoreoEquipo(s, {'],
  [G, E, 'if (motivo === "menos" && !(o.status === "pending" && o.detalle === "menos")', 'if (false && !(o.status === "pending" && o.detalle === "menos")'],
  [G, M, 'if (z.aparte !== aparte) return no(', 'if (false) return no('],
  [G, M, 'monto = Math.min(monto, z.queda);', ''],
  [G, M, "r.status in ('pending', 'done') and r.idem_key not like 'mfal-%'", "r.status = 'done' and r.idem_key not like 'mfal-%'"],
  [G, M, 'delete from compradores where user_id = $1::uuid', 'update compradores set giro = giro where user_id = $1::uuid'],
  [G, L + 'datos/exportar.ts', 'k.operation_id where o.user_id = $1::uuid', 'k.operation_id where $1::uuid is not null'],
  [G, M, 'const llave = `mfal-${lineaId}`;', 'const llave = `mfal-${lineaId}-${Date.now()}`;'],
  [G, E, 'coalesce(m.q_propuesta, m.q_pedida) - m.q_falta', 'm.q_pedida'],
  [G, CI, '      await cajasVuelven(c, opId);\n', ''],
  [G, L + 'reparto-comun.ts', ' and not ${a}.mayoreo', ''],
  [G, L + 'mercado.ts', "and kind = 'market_order' and not mayoreo and", "and kind = 'market_order' and"],
  [G, L + 'cobros.ts', 'const com = x.bp != null ?', 'const com = false ?'],
  [G, S, 'z.c0 <= z.c', 'false'],
  [G, LIN, 'or new.qty > old.qty', ''],
  [G, S, 'not mayoreo_puede_salir(new.id)', 'false'],
  [G, S, 'before insert on drive_deliveries for each row execute function mayoreo_sin_reparto()', 'before insert on drive_deliveries for each row when (false) execute function mayoreo_sin_reparto()'],
  [G, M, 'where operation_id = $1::bigint and not $2::boolean', 'where operation_id = $1::bigint and $2::boolean is not null'],
  [G, AP, 'if (!conDinero(a, "pay")) return SIN_DINERO;', ''],
  // Lo que se debe ahora, lo que ve el equipo, los topes y las cuentas congeladas.
  [G, M, 'cliente: equipo ? null : o.cliente', 'cliente: o.cliente'],
  [G, M, 'dir: !equipo && to?.street', 'dir: to?.street'],
  [G, M, "case when $2::boolean then '' else coalesce((select k.nombre", "case when $2::boolean and false then '' else coalesce((select k.nombre"],
  [G, 'apps/web/app/panel/[id]/[[...r]]/page.tsx', 'W.mayoreoPanel(d.id, !!acc.soloVer)', 'W.mayoreoPanel(d.id, false)'],
  [G, CTA, 'l.unit_price_cents * (l.qty - m.q_falta)', 'l.unit_price_cents * l.qty'],
  [G, S, 'new.tax_cents, new.total_cents)\n     is distinct from', 'new.tax_cents)\n     is distinct from'],
  [G, L + 'mi-cuenta.ts', 'case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end', 'o.total_cents'],
  [G, L + 'admin-tx.ts', 'case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end', 'o.total_cents'],
  [G, L + 'encargos-admin.ts', 'case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end', 'o.total_cents'],
  [G, M, 'if (todo && o.status !== "done") return no(', 'if (false) return no('],
  [G, M, 'if (todo) monto = (await', 'if (false) monto = (await'],
  [G, M, 'const tope = await topePersona(c, userId, b, "market_order", { conDeposito: conTarjeta });', 'const tope = null;'],
  [G, M, 'if (tope) { await c.query("rollback"); return { ok: false, msg: tope }; }', ''],
  [G, M, "    const r = await reglasMayoreo(c, p.negocio), b = await base(c, p.negocio);\n", "    const r = await reglasMayoreo(c, p.negocio), b = await base(c, p.negocio);\n    await leerCajas(c, p.negocio, r.tz, userId, []);\n"],
  [G, L + 'mercado.ts', 'const tope = await topePersona(c, userId, { id: b.id, name: b.name }, "market_order", { conDeposito: conTarjeta });', 'const tope = null;'],
  [G, L + 'comision-aviso.ts', 'least($7::int, mayoreo_comision_de(b.id, false)) end as despues', '$7::int end as despues'],
  // Mayorista confirmado.
  [G, S, 'mayoreo_comision_bp(new.business_id) then raise', 'new.mayoreo_bp then raise'],
  [G, S, 'then least(d.mayor, d.merc) else', 'then d.mayor else'],
  [G, S, "coalesce(mayorista_estado(p_negocio) = 'confirmado', false)", 'true'],
  [G, S, "f.kind = 'merc' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc", "f.kind = 'mayor' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc"],
  [G, S, 'coalesce((select m.comision_bp from margen_vigente(b.city_id) m),', 'coalesce((select null::int),'],
  [G, S, "check (kind not in ('merc', 'mayor') or fixed_cents = 0)", 'check (fixed_cents >= 0)'],
  [G, S, 'es_su_negocio(new.staff_id, array[new.business_id]) or ', ''],
  [G, S, 'before update or delete on mayorista_confirmaciones', 'before delete on mayorista_confirmaciones'],
  [G, S, 'after update of category_id, subcategory_ids on businesses', 'after update of name on businesses'],
  [G, M, 'mayoreo_comision_bp(b.id) as bp', '500 as bp'],
  [G, PL, 'if (!s || !s.puede("plan", "aprobar")) return { ok: false, mensaje: E2("Tu rol no confirma', 'if (!s) return { ok: false, mensaje: E2("Tu rol no confirma'],
  [G, PL, "    await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [id]);\n", ''],
  [RL, S, "create policy acceso on compradores to tolatino_app\n  using (coalesce((select acceso_texto()) like 'sistema:%', false)", 'create policy acceso on compradores to tolatino_app\n  using ((select acceso_ve_todo())'],
  [RL, S, 'alter table operation_comprador force row level security;\n', ''],
  // Porción C · El impuesto por clase: sin tasa no se vende, y la línea guarda la tasa exacta, que no cambia.
  [G, M, 'if (it.tax === null) throw new Alto(', 'if (false) throw new Alto('],
  [G, M, 'puede: x.puede && x.tax !== null &&', 'puede: x.puede &&'],
  [G, M, 'tasa_articulo_o_nula(i.id,', 'tasa_articulo(i.id,'],
  [G, CTA, 'tasa_de_linea(l) / 100', 'l.tax_pct / 100'],
  [G, LIN, 'new.tax_pct, new.tax_pct_exact,', 'new.tax_pct, old.tax_pct_exact,'],
  [I, M, 'tasa_de_linea(l)::float8 as tax', 'l.tax_pct::float as tax'],
  // A-1 · Lo del mercado de siempre no toca un pedido de mayoreo.
  [G, L + 'mercado.ts', "o.kind = 'market_order' and not o.mayoreo and o.status = 'cancelled'", "o.kind = 'market_order' and o.status = 'cancelled'"],
  [G, L + 'mercado.ts', "o.kind = 'market_order' and not o.mayoreo and ${CERRADO_SQL}", "o.kind = 'market_order' and ${CERRADO_SQL}"],
  [G, L + 'pedido-cancelar.ts', ' and not o.mayoreo and', ' and'],
  [G, L + 'encargo-no-entregado.ts', ' and not o.mayoreo and', ' and'],
  // DF · El cargo de servicio baja con lo que de verdad se recibe y nunca sube.
  [G, S, 'least(p_vio_servicio, k.servicio)', 'k.servicio'],
  [G, S, 'least(p_vio_pequeno, k.pequeno)', 'k.pequeno'],
  [G, S, 'from margin_rules r where r.id = p_regla', 'from margin_rules r where r.id = (select max(m.id) from margin_rules m)'],
  [G, S, 'v.bajo, v.peq, p_recibido, true) k', 'v.bajo, v.peq, p_recibido, false) k'],
  [G, S, 'cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, z.sub) k', 'cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, o.subtotal_cents) k'],
  [G, L + 'mercado.ts', 'z."vioPeq", z.sub) k', 'z."vioPeq", z.est) k'],
  [G, L + 'mercado.ts', 'igual = !cerrado || r.anotado === r.svc + r.peq', 'igual = true'],
  [G, L + 'mercado.ts', 'envio = r.sub > 0 || cerrado ? r.envio : 0', 'envio = r.envio'],
  [G, L + 'mercado.ts', '      if (!q.quedan) {', '      if (false) {'],
  [G, L + 'mercado.ts', 'const D = await cierra(), n = dineroNegocio(D);', 'const D: DevCancelar[] = [], n = dineroNegocio(D);'],
  [G, L + 'mercado.ts', 'const extra = await marcarSoltadas(c, opId);', 'const extra: Marcada[] = [];'],
  [G, L + 'mercado.ts', 'const L = await saldar(idem); // la que', 'const L: DevCancelar[] = []; // la que'],
  [G, L + 'mercado.ts', '(paso === "mandar" || paso === "mas" || paso === "listo") && (o.detail', '(paso === "mandar" || paso === "mas") && (o.detail'],
  [G, L + 'mercado.ts', 't.servicio + t.pequeno - ya.svc)', 't.servicio + t.pequeno)'],
  [G, M, 'cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, $2::int) k', '(select o.service_fee_cents as servicio, o.small_order_fee_cents as pequeno where $2::int > 0) k'],
  [G, M, 'comisionMayor(t.sub, o.bp) + t.cargos, t.cargos);', 'comisionMayor(t.sub, o.bp) + t.cargos, 0);'],
  [G, L + 'cobros.ts', 'service_cents = least($4::int, $3::int, $2::int), updated_at', 'service_cents = $4::int, updated_at'],
  [G, L + 'admin-tx.ts', '(select x.cargos from mayoreo_cuenta(o.id) x)', 'o.service_fee_cents'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
for (const [g, f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r[0] ? '✓' : '✗'} ${g} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
  if (r[0]) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
