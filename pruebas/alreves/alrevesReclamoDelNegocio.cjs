// Prueba al revés del guardián reclamoDelNegocio (1 ene: el negocio reclama una devolución al momento).
const R = 'apps/web/lib/ayuda-reclamo.ts', S = 'packages/db/migrations/1515_reclamo_del_negocio.sql';
const bien = require('../lib/alreves-casos.cjs')('reclamoDelNegocio', [
  [R, 'if (!i || (negocio && !i.hoy))', 'if (!i)', 'cada quien la suya'],
  [R, '!s.puede("colas", "aprobar") || !s.puede("tx", "aprobar") || ', '', 'aprueba dinero'],
  [R, 'if (await esSuNegocio(c, s.id, ...P.negocios)) return SUYO_DECIDIR;', '', 'decide lo suyo'],
  [R, 'salida === "business" ? null : await costoParaElNegocio(c, k.dev)', 'salida === "business" ? null : 1000', 'lo que de verdad le costó'],
  [R, `if (x) await c.query(\`insert into refund_claim_payout_sends (payout_id, outcome) values ($1::bigint, 'sent')\`, [x.id]);`, '', 'se anota antes de salir'],
  [R, 'if (p.horas >= H) {', 'if (false) {', 'pregunta primero'],
  [R, ' and not cobro_en_disputa(r.payment_id)', '', 'disputa abierta'],
  ['apps/web/lib/drive-dinero.ts', '`drive-reclamo-${x.reclamo}`', '`drive-ayuda-${x.reclamo}`', 'llave propia'],
  ['apps/web/lib/ayuda-momento.ts', 'if (x?.st === "failed") await (await import("./ayuda-reclamo")).reclamoDeFallida(devolucion);', '', 'equipo de dinero'],
  [S, " or i.claim_until <= now()", '', 'cuida el plazo'],
  [S, 'k.cost_cents <> new.amount_cents or ', '', 'el de ese reclamo'],
  [S, "create policy acceso on refund_claims to tolatino_app using ((select acceso_ve_todo()))", 'create policy acceso on refund_claims to tolatino_app using (true)', 'solo el equipo y el sistema'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
