// Prueba al revés del encargo 9w-12r1 (7 dic; dos líneas de LAUNCH «→ 9w-12»): una devolución grande del equipo espera la segunda firma de OTRA persona
// (devolucionGrandeSegundaFirma) y, con «varias» en Stripe y una hecha, el dinero del repartidor tiene «Elegir cuál vale» (variasRepartidorEligeCualVale).
// Solo textos (sin base): cada caso siembra el defecto y su guardián lo caza ([guardián] en la salida); los controles no caen; cada archivo se restaura
// siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12r1.cjs.
// Uso: node pruebas/alreves/alreves9w12r1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const MIG = 'packages/db/migrations/0310_devolucion_segunda_firma_y_varias_repartidor_12r1.sql', RD = 'apps/web/lib/repartidor-dinero.ts', AC = 'apps/web/app/admin/acciones-reparto.ts';
const RV = 'apps/web/lib/revision-pasarela.ts', UI = 'apps/web/app/admin/Reparto9w.tsx', DC = 'apps/web/lib/devolucion-consulta.ts', CF = 'apps/web/lib/config.ts';
const casos = [
  // (A) La segunda firma.
  ['devolucionGrandeSegundaFirma', 'la base no pone por aprobar lo que pasa del umbral', MIG, "    if sin + new.amount_cents > cfg_int('reparto_devolucion_firma_cents') then\n      new.status := 'awaiting';", "    if sin + new.amount_cents > cfg_int('reparto_devolucion_firma_cents') then\n      new.status := 'pending';", true],
  ['devolucionGrandeSegundaFirma', 'el umbral sin el candado del envío (dos a la vez lo pasan)', MIG, "    perform pg_advisory_xact_lock(hashtextextended('devolucion-envio:' || coalesce(op::text, 'c' || new.charge_id::text), 0));\n", '', true],
  ['devolucionGrandeSegundaFirma', 'el candado del cobro antes que el del envío (cruces)', MIG, "    perform pg_advisory_xact_lock(hashtextextended('devolucion-envio:' || coalesce(op::text, 'c' || new.charge_id::text), 0));\n    select * into c from leg_charges x where x.id = new.charge_id for update;", "    select * into c from leg_charges x where x.id = new.charge_id for update;\n    perform pg_advisory_xact_lock(hashtextextended('devolucion-envio:' || coalesce(op::text, 'c' || new.charge_id::text), 0));", true],
  ['devolucionGrandeSegundaFirma', 'la base deja aprobar a cualquiera', MIG, "    if not devolucion_firma_puede(old.id, new.second_by) then raise exception", "    if false then raise exception", true],
  ['devolucionGrandeSegundaFirma', 'la base aprueba sin nota', MIG, 'if new.second_by is null or new.second_note is null then raise exception', 'if new.second_by is null then raise exception', true],
  ['devolucionGrandeSegundaFirma', 'una por aprobar se manda a Stripe', MIG, "  if old.status = 'awaiting' then\n    if (new.stripe_refund_id", "  if old.status = 'awaitingx' then\n    if (new.stripe_refund_id", true],
  ['devolucionGrandeSegundaFirma', 'la firma la pone quien pidió el envío', MIG, 'r.created_by, sh.requested_by, d.user_id, c.driver_user, c.payer_user', 'r.created_by, d.user_id, c.driver_user, c.payer_user', true],
  ['devolucionGrandeSegundaFirma', 'la firma la pone alguien del negocio', MIG, "       and not coalesce(es_su_negocio(p_staff, array_remove(array[sh.business_id, d.business_id], null)), false)\n", '', true],
  ['devolucionGrandeSegundaFirma', 'la firma la pone alguien del negocio del repartidor', MIG, 'array_remove(array[sh.business_id, d.business_id], null)', 'array_remove(array[sh.business_id], null)', true],
  ['devolucionGrandeSegundaFirma', 'la firma la pone alguien de otra ciudad', MIG, " and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or r.city_id = any(m.cities)))", ')', true],
  ['devolucionGrandeSegundaFirma', 'el umbral se edita desde Configuración', MIG, "update config_keys set editable = false, bloqueo", "update config_keys set editable = true, bloqueo", true],
  ['devolucionGrandeSegundaFirma', 'la app deja firmar a alguien del negocio del repartidor', RD, 'esSuNegocio(c, s.id, d.negocio, d.negocioRep)', 'esSuNegocio(c, s.id, d.negocio)', true],
  ['devolucionGrandeSegundaFirma', 'firma alguien que ya no es del equipo', MIG, "m.user_id = p_staff and m.status = 'active'", 'm.user_id = p_staff', true],
  ['devolucionGrandeSegundaFirma', 'una rechazada cuenta en lo devuelto', MIG, "where r.charge_id = c.id and r.status not in ('failed', 'rejected');", "where r.charge_id = c.id and r.status <> 'failed';", true],
  ['devolucionGrandeSegundaFirma', 'la app deja firmar a quien pidió la devolución', RD, 'esSuPersona(c, s.id, d.pidio, d.pide, d.usuario, d.cobra, d.paga)', 'esSuPersona(c, s.id, d.pide, d.usuario, d.cobra, d.paga)', true],
  ['devolucionGrandeSegundaFirma', 'la app deja firmar a alguien del negocio', RD, '      if (await esSuNegocio(c, s.id, d.negocio, d.negocioRep)) return "negocio" as const;\n', '', true],
  ['devolucionGrandeSegundaFirma', 'la app decide una que ya se decidió', RD, '      if (d.st !== "awaiting") return "decidida" as const;\n', '', true],
  ['devolucionGrandeSegundaFirma', 'la app decide sin tomar la fila', RD, "where r.id = $1::bigint for update of r`, [id])).rows[0];", "where r.id = $1::bigint`, [id])).rows[0];", true],
  ['devolucionGrandeSegundaFirma', 'la firma sin auditoría', RD, 'action: "repartidor.devolucion_firma"', 'action: "repartidor.devolucion"', true],
  ['devolucionGrandeSegundaFirma', 'el barrido manda también las por aprobar', RD, "select r.id::text from leg_charge_refunds r where r.status = 'pending' and r.manual_at is null", "select r.id::text from leg_charge_refunds r where r.status in ('pending', 'awaiting') and r.manual_at is null", true],
  ['devolucionGrandeSegundaFirma', 'la acción sin permiso de aprobar', AC, '  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));\n  if (!ID.test(String(id ?? ""))) return no(E2("Esa devolución ya no está."', '  if (!s) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));\n  if (!ID.test(String(id ?? ""))) return no(E2("Esa devolución ya no está."', true],
  ['devolucionGrandeSegundaFirma', 'el umbral no sale de Configuración', CF, '  | "reparto_devolucion_firma_cents"\n', '', true],
  ['devolucionGrandeSegundaFirma', 'control: otro comentario en la migración', MIG, 'Una rechazada no cuenta en lo devuelto.', 'Una rechazada tampoco cuenta en lo devuelto.', false],
  // (B) «Elegir cuál vale» para el dinero del repartidor.
  ['variasRepartidorEligeCualVale', 'el dinero del repartidor no llega a su decisión', RV, '  if (DEL_REPARTIDOR(t)) return decidirRepartidor(', '  if (DEL_REPARTIDOR(t) && !s) return decidirRepartidor(', true],
  ['variasRepartidorEligeCualVale', 'decide sin tomar la fila (dos a la vez)', RV, "z.status = 'pending' and z.manual_at is null for update of z", "z.status = 'pending' and z.manual_at is null", true],
  ['variasRepartidorEligeCualVale', 'decide la reversión sin tomarla', RV, "status in ('pending', 'failed') and manual_at is null for update`", "status in ('pending', 'failed') and manual_at is null`", true],
  ['variasRepartidorEligeCualVale', 'dos decisiones para la misma intención', RV, '         on conflict (subject_kind, subject_id) do nothing returning id::text`, [t, id, a.alerta', '         returning id::text`, [t, id, a.alerta', true],
  ['variasRepartidorEligeCualVale', 'sin auditoría de lo que salió de más', RV, '          salio_de_mas: sobra.map', '          sobra: sobra.map', true],
  ['variasRepartidorEligeCualVale', 'la reversión acepta «ninguno»', RV, ' || t === "leg_charge_refunds" || t === "driver_payout_reversals";', ';', true],
  ['variasRepartidorEligeCualVale', 'la base cierra con cualquier id', MIG, "r.decision = 'vale' and r.stripe_id = sid", "r.decision = 'vale'", true],
  ['variasRepartidorEligeCualVale', 'la base no mira la reversión', MIG, 'create trigger driver_payout_reversals_varios_revision before update of status on driver_payout_reversals', 'create trigger driver_payout_reversals_varios_revision after insert on driver_payout_reversals', true],
  ['variasRepartidorEligeCualVale', 'Pagos y costos sin «Elegir cuál vale»', UI, '      ...(a.revisar && !a.suya ? [{ l: E2("Elegir cuál vale", "Choose which counts")', '      ...(false ? [{ l: E2("Elegir cuál vale", "Choose which counts")', true],
  ['variasRepartidorEligeCualVale', 'a mano dice «míralo en Stripe» (sin salida)', DC, 'no se marca a mano (el dinero se contaría dos veces). Elige cuál vale', 'míralo en Stripe. No se marca a mano (el dinero se contaría dos veces). Mira', true],
  ['variasRepartidorEligeCualVale', 'quien pidió la devolución elige cuál vale de la suya', 'apps/web/lib/dinero-alertas.ts', ', d.user_id::text, z.created_by::text] from', ', d.user_id::text] from', true],
  ['variasRepartidorEligeCualVale', 'quien mandó una devolución de un cobro elige cuál vale', 'apps/web/lib/dinero-alertas.ts', 'o.user_id::text, z.actor_id::text] from refunds z', 'o.user_id::text] from refunds z', true],
  ['variasRepartidorEligeCualVale', 'control: otro texto en el mensaje', RV, 'la reversión quedó hecha con esa y lo retenido del repartidor se soltó, una vez.', 'la reversión quedó hecha con esa y lo retenido del repartidor se liberó, una vez.', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
    fs.writeFileSync(ruta, orig.replace(a, () => b));
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
