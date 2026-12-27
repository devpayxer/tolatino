// Prueba al revés del encargo «sf» (11 dic, decisión BO): el cargo de servicio al cliente (8 %, mín $0.99, máx $4.99, solo con tarjeta), el pedido pequeño
// ($2 bajo $12) y la comisión del pedido salen de los Márgenes de cada ciudad (Super Admin › Planes › Márgenes) y son DINERO. Cada caso siembra el defecto
// de la clase (cobrar en efectivo, una regla que no rige, otra cuenta en la base o en la app, el pedido que no lo suma, lo deja fuera del application_fee o
// toma el monto del cliente, la comisión del mercado sin los cargos, los márgenes editables o sin límite, la comisión sin sus 30 días, otro archivo que los
// escribe, la lectura suelta de «-5», el cambio sin permiso, sin ciudad del rol, sin candado, sin motivo o con uno fijo, la pantalla sin explicación y la
// ayuda sin inglés) y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios.
// Lo que pasa con el dinero, de punta a punta en pruebas/e2e/din9sf-cargos.cjs.
// Uso: node pruebas/alreves/alrevesCargoServicio.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const M = 'packages/db/migrations/0415_margenes_cargo_servicio.sql', K = 'apps/web/lib/margenes-calculo.ts', L = 'apps/web/lib/margenes.ts', P = 'apps/web/lib/pedir.ts';
const M2 = 'apps/web/lib/mercado.ts', C = 'apps/web/lib/cobros.ts', A = 'apps/web/app/admin/acciones-planes.ts', T = 'apps/web/app/(app)/n/[id]/pagar/Pagar.tsx';
const AY = 'docs/ayuda/cliente-cargo-de-servicio.md', AY2 = 'docs/ayuda/admin-margenes.md';
const G = 'cargoServicioDelServidor', D = 'adminDineroConMotivo';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) La base decide, comprueba y congela.
  [G, 'la base deja cobrar el cargo en efectivo', M, "  if coalesce(new.pay_mode, '') <> 'app' then\n", '  if false then\n', true],
  [G, 'la base acepta una regla que no rige en la ciudad', M, '  if new.margin_rule_id is distinct from v.regla_id then', '  if false then', true],
  [G, 'la base acepta cargos en una cita o un boleto', M, "  if new.kind not in ('order', 'market_order') then", "  if new.kind not in ('order', 'market_order', 'appointment', 'tickets') then", true],
  [G, 'LA cuenta de la base sin redondeo', M, '((p_base::bigint * p_bp + 5000) / 10000)::integer', '((p_base::bigint * p_bp) / 10000)::integer', true],
  [G, 'la base cobra pedido pequeño también en efectivo', M, 'case when not coalesce(p_tarjeta, false) or coalesce(p_base, 0) <= 0 or p_base >= p_bajo then 0 else p_pequeno end', 'case when coalesce(p_base, 0) <= 0 or p_base >= p_bajo then 0 else p_pequeno end', true],
  [G, 'la base ya no comprueba los cargos al insertar', M, 'create trigger operations_cargos_antes before insert on operations', 'create trigger operations_cargos_antes before update on operations', true],
  [G, 'los cargos se pueden cambiar después de pedir', M, 'create trigger operations_cargos_fijos before update of service_fee_cents, small_order_fee_cents, margin_rule_id on operations', 'create trigger operations_cargos_fijos before update of service_fee_cents on operations', true],
  [G, 'los márgenes se pueden editar', M, 'create trigger margin_rules_inmutable before update or delete on margin_rules', 'create trigger margin_rules_inmutable before delete on margin_rules', true],
  [G, 'la anulación se puede borrar', M, 'create trigger margin_rule_voids_inmutable before update or delete on margin_rule_voids', 'create trigger margin_rule_voids_inmutable before update on margin_rule_voids', true],
  [G, 'una comisión nueva rige al día siguiente', M, "interval '30 days' - interval '5 minutes'", "interval '1 days' - interval '5 minutes'", true],
  [G, 'con un cambio programado entra otro', M, "    raise exception 'margenes: la ciudad tiene un cambio programado; anúlalo antes de hacer otro' using errcode = '23514', hint = 'margen_programado';\n", '', true],
  [G, 'la comisión sin su tope de 30 % en la base', M, 'check (commission_bp between 0 and 3000)', 'check (commission_bp between 0 and 9000)', true],
  [G, 'el mínimo puede pasar del máximo', M, 'constraint margin_rules_min_max check (service_min_cents <= service_max_cents)', 'constraint margin_rules_min_max check (true)', true],
  [G, 'una migración le quita la comprobación a los pedidos', M, '\nselect tolatino_privilegios();', '\ndrop trigger if exists operations_cargos_antes on operations;\nselect tolatino_privilegios();', true],
  // (2) La misma cuenta en el servidor de la app.
  [G, 'la cuenta de la app distinta de la base', K, 'Math.floor((b * r.bp + 5000) / 10000)', 'Math.floor((b * r.bp) / 10000)', true],
  [G, 'la app cobra el cargo también en efectivo', K, 'if (!tarjeta || !(base > 0)) return { servicio: 0, pequeno: 0 };', 'if (!(base > 0)) return { servicio: 0, pequeno: 0 };', true],
  [G, 'el pedido no suma los cargos al total', P, 'const total = sub - desc + tax + envio + propina + K.servicio + K.pequeno;', 'const total = sub - desc + tax + envio + propina;', true],
  [G, 'el pedido toma el monto del cliente', P, 'const K = cargosDe(RC, sub - desc, conTarjeta);', 'const K = cargosDe(RC, sub - desc, conTarjeta); if (p.servicio) K.servicio = Number(p.servicio);', true],
  [G, 'el pedido deja los cargos fuera del application_fee', P, 'regla: RC.regla, cargos: K.servicio + K.pequeno }', 'regla: RC.regla }', true],
  [G, 'el pedido no congela la regla', P, 'ret?.ok ? K.servicio : 0, ret?.ok ? K.pequeno : 0, ret?.ok ? RC.regla : null', 'ret?.ok ? K.servicio : 0, ret?.ok ? K.pequeno : 0, null', true],
  [G, 'el mercado envía con una regla que ya no rige', M2, 'if (conTarjeta && !reglaVistaVale(p.regla, RC.regla))', 'if (false)', true],
  // B1 · Una pantalla vieja que no manda la regla se cobraría sin haber visto los cargos.
  [G, 'B1 · el pedido vuelve a «si viene, compara» (sin la regla, se cobra)', P, 'if (conTarjeta && !reglaVistaVale(p.regla, RC.regla))', 'if (conTarjeta && p.regla !== undefined && !reglaVistaVale(p.regla, RC.regla))', true],
  [G, 'B1 · el mercado vuelve a «si viene, compara»', M2, 'if (conTarjeta && !reglaVistaVale(p.regla, RC.regla))', 'if (conTarjeta && p.regla !== undefined && !reglaVistaVale(p.regla, RC.regla))', true],
  [G, 'B1 · la regla vista ausente cuenta como la de fábrica', K, 'if (vista !== null && typeof vista !== "string") return false;\n  return vista === rige;', 'return (vista ?? null) === rige;', true],
  [G, 'B1 · la regla vista vuelve a ser opcional', P, '  regla: string | null;                                     // BO', '  regla?: string | null;                                    // BO', true],
  [G, 'B1 · el mercado no le dice a la pantalla que traiga la regla nueva', M2, '), cargos: true }; }', ') }; }', true],
  [G, 'B1 · la base deja pasar con tarjeta un pedido que dice $0 y sin regla', M, 'nombra := new.service_fee_cents is not null or new.small_order_fee_cents is not null;', 'nombra := new.service_fee_cents <> 0 or new.small_order_fee_cents <> 0;', true],
  [G, 'B1 · los cargos vuelven a tener valor por omisión (olvidarlos = $0)', M, 'alter table operations alter column service_fee_cents drop default;', 'alter table operations alter column service_fee_cents set default 0;', true],
  [G, 'B1 · el trigger de los cargos no corre en modo réplica (NULL contra el NOT NULL)', M, 'alter table operations enable always trigger operations_cargos_antes;\n', '', true],
  [G, 'B1 · otra migración lo deja solo para réplica (deja de correr en la app)', M, '\nselect tolatino_privilegios();', '\nalter table operations enable replica trigger operations_cargos_antes;\nselect tolatino_privilegios();', true],
  [G, 'B1 · la base no mira que el total lleve los cargos', M, 'if new.total_cents is distinct from', 'if false and new.total_cents is distinct from', true],
  [G, 'B1 · un pedido se inserta sin nombrar los cargos', P, 'coupon_post_id,\n                               service_fee_cents, small_order_fee_cents, margin_rule_id)', 'coupon_post_id)', true],
  ['cuponDelServidor', 'M2 · el total del pedido sin los cargos pasa el guardián del cupón', P, 'const total = sub - desc + tax + envio + propina + K.servicio + K.pequeno;', 'const total = sub - desc + tax + envio + propina;', true],
  [G, 'M3 · lo de más del mercado con la comisión de fee_rules', M2, 'const fee = Math.min(await comisionDeRegla(c, "merc", mas, p.regla), mas);', 'const fee = Math.min(await comision(c, "merc", mas), mas);', true],
  [G, 'M4 · la fila extra del mercado no anota su parte del cargo', M2, 'service_cents = least($4::int, $3::int, $2::int)', 'service_cents = least(service_cents, $3::int, $2::int)', true],
  [G, 'el mercado cobra al final sin los cargos', M2, 'feeTot = Math.min(await comisionDeRegla(db(), "merc", Math.min(t.sub, resto), t.regla) + cargos, resto);', 'feeTot = Math.min(await comisionDeRegla(db(), "merc", Math.min(t.sub, resto), t.regla), resto);', true],
  [G, 'la retención no mete los cargos en el application_fee', C, 'const fee = Math.min(com + cargos, x.total), servicio = Math.min(cargos, fee);', 'const fee = Math.min(com, x.total), servicio = Math.min(cargos, fee);', true],
  // (3) y (4) Quién escribe.
  [G, 'Cobros escribe los márgenes', C, 'const ID_REGLA = /^\\d{1,18}$/;', "const ID_REGLA = /^\\d{1,18}$/; const _x = `update margin_rules set reason = 'x'`;", true],
  [G, 'otro archivo escribe la parte del cliente del cobro', L, 'const ID = /^\\d{1,18}$/;', 'const ID = /^\\d{1,18}$/; const _y = `update payments set service_cents = 0`;', true],
  [G, 'el tope de la app distinto del de la base', L, 'comisionBp: { min: 0, max: 3000 }', 'comisionBp: { min: 0, max: 5000 }', true],
  [G, 'dos cambios a la vez se pisan (sin candado)', L, "await c.query(`select pg_advisory_xact_lock(hashtext('margen:' || $1))`, [ciudad]);\n      const a = await vigente", 'await c.query(`select 1`);\n      const a = await vigente', true],
  [G, 'los márgenes de una ciudad que no es del rol', L, '  if (s.ciudadesRol.length && !s.ciudadesRol.includes(ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn\'t in your role.");\n  const m = limpiarMotivo(String(motivo ?? "").replace(/\\s+/g, " ").trim());\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambian', '  const m = limpiarMotivo(String(motivo ?? "").replace(/\\s+/g, " ").trim());\n  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambian', true],
  [D, 'se cambia sin el permiso de dinero', L, 'if (!s.puede("plan", "aprobar") || !s.puede("tx", "aprobar")) return no("No tienes permiso para cambiar los márgenes', 'if (!s.puede("plan", "ver")) return no("No tienes permiso para cambiar los márgenes', true],
  [D, 'se cambia sin motivo en la auditoría', L, 'after: { regla: r.id, ...v, desde: r.desde }, reason: m });', 'after: { regla: r.id, ...v, desde: r.desde }, reason: null });', true],
  [D, 'la acción manda un motivo fijo', A, 'nuevoMargen(s, String(ciudad ?? ""), v, String(motivo ?? ""), vista ? String(vista) : null, confirmado);', 'nuevoMargen(s, String(ciudad ?? ""), v, "Cambio", vista ? String(vista) : null, confirmado);', true],
  // (5) La lectura estricta.
  [G, 'la comisión vuelve a leer «-5» como 5 %', A, 'bp = centesimasDeTexto(pct);', 'bp = Math.round(Number(String(pct ?? "").replace(/[^0-9.]/g, "")) * 100);', true],
  [G, 'la lectura de porcentajes deja pasar signos y letras', K, 'const m = /^(\\d{1,6})(?:\\.(\\d{1,2}))?$/.exec(x);', 'const m = /(\\d{1,6})(?:\\.(\\d{1,2}))?/.exec(x);', true],
  // (6) Lo que ve el cliente y la ayuda.
  [G, 'el resumen antes de pagar sin la explicación del cargo', T, 'data-cargos-info', 'data-cargos', true],
  [G, 'la ayuda sin inglés', AY, '\n## English\n', '\n## Inglés\n', true],
  // Controles: no deben caer.
  [G, 'control: otra palabra en un error de la base', M, "'margenes: ese cambio no es de esa ciudad'", "'margenes: ese cambio no es de la ciudad'", false],
  [G, 'control: otra palabra en la ayuda del equipo', AY2, 'Un solo lugar', 'Un único lugar', false],
  [D, 'control: otro texto en un mensaje de la app', L, '"Eso es lo que ya vale: no cambia nada."', '"Eso es lo que ya vale; no cambia nada."', false],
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
