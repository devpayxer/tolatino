// Prueba al revés del encargo 9dd-10 (13 dic, LAUNCH «Cargo de servicio (SF, 11 dic)»): nunca se cobra un monto que la persona no vio. Cada caso siembra
// el defecto de su clase y su guardián lo caza ([guardián] en la salida): (1) precioVistoEnElPedido — el pedido sin comparar el envío, la propina y el
// total que se mostraron, o comparándolos «si vienen», o tomándolos como monto; (2) claveNuevaConOtroMonto — la misma clave con otro monto (la pantalla
// que no la cambia, el pedido que no suelta la verificación vieja, la retención que la reusa, la base sin 'soltada'); (3) pedidoTotalesFijos — el precio
// del pedido que se puede cambiar después de pedir; (4) avisoCambioComision — el cambio de comisión sin aviso o con un aviso repetido o a quien no le toca.
// Los controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. De punta a punta: pruebas/e2e/din9dd10.cjs.
// Uso: node pruebas/alreves/alrevesPrecioVisto.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const K = 'apps/web/lib/margenes-calculo.ts', P = 'apps/web/lib/pedir.ts', T = 'apps/web/app/(app)/n/[id]/pagar/Pagar.tsx', C = 'apps/web/lib/cobros.ts';
const M = 'packages/db/migrations/0434_pedido_precio_congelado.sql', L = 'apps/web/lib/comision-aviso.ts', A = 'apps/web/app/admin/acciones-planes.ts', BA = 'apps/web/lib/barrido.ts';
const AY = 'docs/ayuda/cliente-cargo-de-servicio.md', AY2 = 'docs/ayuda/panel-cargo-de-servicio.md', M2 = 'apps/web/lib/mercado.ts';
// La línea de la ayuda en inglés que explica «The price changed» (sale dos veces en ella: se quita entera).
const LIN_EN = fs.readFileSync(path.join(R, AY), 'utf8').split('\n').find((l) => l.includes('The price changed')) ?? '(no está)';
const G1 = 'precioVistoEnElPedido', G2 = 'claveNuevaConOtroMonto', G3 = 'pedidoTotalesFijos', G4 = 'avisoCambioComision';
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer]
  // (1) El precio visto.
  [G1, 'sin precio visto, el pedido se envía igual', K, 'if (!visto || typeof visto !== "object") return false;', 'if (!visto || typeof visto !== "object") return true;', true],
  [G1, 'la propina no se compara', K, 'for (const k of ["envio", "propina", "total"] as const)', 'for (const k of ["envio", "total"] as const)', true],
  [G1, 'el precio visto es opcional', P, '  visto: PrecioVisto;', '  visto?: PrecioVisto;', true],
  [G1, 'el pedido no compara el precio visto', P, 'if (!precioVistoVale(p.visto, precio)) {', 'if (false && !precioVistoVale(p.visto, precio)) {', true],
  [G1, 'el pedido cobra la propina que manda el cliente', P, 'const precio: PrecioVisto = { envio, propina, total };', 'const precio: PrecioVisto = { envio, propina: p.visto.propina, total };', true],
  [G1, '«el precio cambió» sin el precio nuevo', P, '{ cargos: true, precio }); }', '{ cargos: true }); }', true],
  [G1, 'la pantalla no manda la propina que mostró', T, 'visto: { envio: dl ? envioC : 0, propina: tipC, total }', 'visto: { envio: dl ? envioC : 0, propina: 0, total }', true],
  [G1, 'la ayuda sin «The price changed»', AY, LIN_EN, '', true],
  // (2) La clave con su monto.
  [G2, 'la pantalla no cambia la clave con otro total', T, 'anterior = intento.current.clave; intento.current = { clave: uuid(), total };', 'anterior = intento.current.clave; intento.current = { clave: intento.current.clave, total };', true],
  [G2, 'la pantalla no manda la clave anterior', T, 'clave, modo, ...(anterior ? { anterior } : {}),', 'clave, modo,', true],
  [G2, 'el pedido no suelta la verificación del intento anterior', P, '    if (typeof p.anterior === "string" && UUID.test(p.anterior) && p.anterior !== p.clave) await soltarVerificacionVieja(c, userId, p.anterior);\n', '\n', true],
  [G2, 'se suelta la verificación de un intento que sí es pedido', C, "if ((await c.query(`select 1 from operations where user_id = $1::uuid and client_key = $2`, [userId, clave])).rowCount) return 0;", '', true],
  [G2, 'se suelta una verificación que ya tiene cobro en el libro', C, "left(a.base_idem, 41) = $2::text\n        and not exists (select 1 from payments p where p.stripe_payment_intent = a.pi)", 'left(a.base_idem, 41) = $2::text', true],
  [G2, 'la retención reusa la verificación con otro monto', C, 'and a.amount_cents <> $3::int and not exists', 'and a.amount_cents = $3::int and not exists', true],
  [G2, 'la retención sigue aunque Stripe no suelte la vieja', C, 'ultimo: false })).e !== "liberada")\n    return { ok: false, codigo: "red",', 'ultimo: false })).e === "nunca")\n    return { ok: false, codigo: "red",', true],
  [G2, 'se anota soltada sin soltarla', C, 'if (r.e === "liberada") await db().query(`update payment_actions set status = \'soltada\'', 'await db().query(`update payment_actions set status = \'soltada\'', true],
  [G2, 'la base deja volver de soltada', M, "or (old.status = 'verificada' and new.status in ('vencida', 'soltada'))", "or (old.status in ('verificada', 'soltada') and new.status in ('vencida', 'soltada'))", true],
  [G2, 'la base no acepta soltada', M, "'vencida', 'soltada'));\n", "'vencida'));\n", true],
  // (3) El precio del pedido, congelado.
  [G3, 'la propina se puede cambiar después de pedir', M, 'old.tip_cents, old.discount_cents', 'new.tip_cents, old.discount_cents', true],
  [G3, 'el total se queda fuera del disparador', M, 'before update of subtotal_cents, tax_cents, delivery_cents, tip_cents, discount_cents, total_cents on operations', 'before update of subtotal_cents, tax_cents, delivery_cents, tip_cents, discount_cents on operations', true],
  [G3, 'el mercado sin el precio congelado', M, "when (old.kind in ('order', 'market_order'))", "when (old.kind in ('order'))", true],
  [G3, 'el código del mercado reescribe el total', M2, 'export async function', "const _x = 'update operations set total_cents = 0';\nexport async function", true],
  // (4) El aviso del cambio de comisión.
  [G4, 'el aviso se repite a cada vuelta', L, "          if (await avisarNegocio(b.id, \"biz_comision_cambio\", v, { href: `/panel/${b.id}/cobros`, ref: [\"fee_rule\", `${x.fuente}:${x.id}`], unaVez: `${k}${b.id}` })) {\n            await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${k}${b.id}`]);", "          if (await avisarNegocio(b.id, \"biz_comision_cambio\", v, { href: `/panel/${b.id}/cobros`, ref: [\"fee_rule\", `${x.fuente}:${x.id}`] })) {", true],
  [G4, 'el aviso va también a negocios sin tarjeta', L, 'join stripe_accounts a on a.business_id = b.id and a.charges_enabled', 'left join stripe_accounts a on a.business_id = b.id', true],
  [G4, 'el aviso va a negocios cerrados', L, "where b.status = 'active' and", 'where true and', true],
  [G4, 'se avisa un cambio de Márgenes anulado', L, ' and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)', '', true],
  [G4, 'Comisiones programa sin avisar', A, 'after(() => avisarCambiosDeComision({ fuente: "fee", id })', 'void (() => avisarCambiosDeComision({ fuente: "fee", id })', true],
  [G4, 'Márgenes cambia la comisión sin avisar', A, 'if (r.programada) after(() => avisarCambiosDeComision({ fuente: "margen", id: r.id })', 'if (false) after(() => avisarCambiosDeComision({ fuente: "margen", id: r.id })', true],
  [G4, 'el barrido no termina los avisos', BA, '["avisoComision", async () => (await import("./comision-aviso")).avisarCambiosDeComision()],', '', true],
  [G4, 'la ayuda del negocio sin el aviso', AY2, 'Cambia la comisión', 'Cambio de comisión', true],
  // Controles: no deben caer.
  [G1, 'control: otra palabra en la ayuda del cliente', AY, 'no se envía ni se retiene nada', 'no se manda ni se retiene nada', false],
  [G2, 'control: otro texto en el motivo de la suelta', C, 'Verificación del banco de un pedido cuyo monto cambió antes de enviarse', 'Verificación del banco de un pedido con otro monto antes de enviarse', false],
  [G3, 'control: otro texto en el error de la base', M, "'pedido: el precio que vio la persona se congela al pedir y no cambia'", "'pedido: el precio que vio la persona queda congelado al pedir'", false],
  [G4, 'control: otra palabra en el aviso de la ayuda', AY2, 'Desde el aviso, **Cobros** te lleva a tus números.', 'Desde el aviso, **Cobros** te muestra tus números.', false],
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
