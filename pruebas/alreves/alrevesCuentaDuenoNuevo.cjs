// Prueba al revés del guardián cuentaDelDuenoNuevo (1144, 24 dic): una cuenta de cobro por dueño y lo cobrado antes, con la suya.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([cuentaDelDuenoNuevo]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuentaDelDuenoNuevo', M = 'packages/db/migrations/1144_cuenta_de_cobro_por_dueno.sql', M5 = 'packages/db/migrations/1145_cobro_recuerda_su_cuenta.sql';
const MS = require('../lib/ultima-fn.cjs').archivoUltimaFn('event_settlements_antes'); // la última que la define (hoy la 1332)
const casos = [
  [G, M, "after update of owner_user_id on businesses", "after insert on businesses"],
  [G, M, "    delete from stripe_accounts where business_id = new.id;\n", ""],
  [G, M, "cuenta_que_queda(p.owner_user_id) = cuenta_que_queda(new.owner_user_id) and ", ""],
  [G, M, "new.payouts_paused := true;", "    null;"],
  [G, M, "using ((select acceso_ve_todo())) with check", "using (true) with check"],
  [G, M, "create trigger stripe_accounts_past_no_borra before delete", "create trigger stripe_accounts_past_no_borra before truncate"],
  [G, M5, "create trigger payments_cuenta before insert or", "create trigger payments_cuenta before"],
  [G, M5, "if old.cuenta_cobro is not null then new.cuenta_cobro := old.cuenta_cobro; end if;", ""],
  [G, M5, "    (select c.destination from card_attempts c where c.payment_intent = new.stripe_payment_intent and c.destination is not null order by c.id desc limit 1),\n", ""],
  [G, M, " and o.at >= d.ends_at order", " order"],
  [G, MS, "evt_liq_deuda_de(new.business_id, a.stripe_account_id, new.id)", "evt_liq_deuda(new.business_id, new.id)"],
  [G, M, "where s.business_id = biz and s.destination = acct and", "where s.business_id = biz and"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "cuentaCrear(k.clave,", "cuentaCrear(a.negocio.id,"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "if (!(await mismoDueno(c, a.negocio.id, k.dueno))) return null;", ""],
  [G, "apps/web/lib/cuenta-cobro-dueno.ts", " for update`", "`"],
  [G, "apps/web/lib/cuenta-cobro-dueno.ts", "update(r.dueno ?? \"sin-dueno\")", "update(\"\")"],
  [G, "apps/web/lib/rentas.ts", "p.cta ?? (await cuentaDe(db(), p.biz))", "await cuentaDe(db(), p.biz)"],
  [G, "apps/web/lib/rentas.ts", "return s ? (s.cobra ? s.cuenta : null) : cuentaDe(db(), negocio);", "return cuentaDe(db(), negocio);"],
  [G, "apps/web/lib/estimados.ts", "destino: p.cta ?? (t.on ? t.cuenta : null)", "destino: t.on ? t.cuenta : null"],
  [G, "apps/web/lib/estimados.ts", "t = suya ? { on: suya.cobra, cuenta: suya.cuenta } : await tarjetaDe(o.biz)", "t = await tarjetaDe(o.biz)"],
  [G, "apps/web/lib/mercado.ts", "destino: cuenta, pm: p.pm", "destino: T.cuenta, pm: p.pm"],
  [G, "apps/web/lib/drive-dinero.ts", "coalesce(operacion_cuenta_cobro(r.operation_id), (select k.cuenta from negocio_cuenta_cobro(r.business_id) k)) as acct", "(select k.cuenta from negocio_cuenta_cobro(r.business_id) k) as acct"],
  [G, "apps/web/lib/cobros.ts", " and stripe_account_id = $6`", "`"],
  [G, "apps/web/lib/evt-liquidacion.ts", "evt_liq_deuda_de($1, $2) as d`, [biz, dest]", "evt_liq_deuda($1) as d`, [biz]"],
  [G, "apps/web/lib/evt-liquidacion.ts", "exists (select 1 from evt_liq_cuenta(s.event_date_id) a where evt_liq_otro_lado(s.event_date_id, a.stripe_account_id)) as modo", "exists (select 1 from stripe_accounts a where a.business_id = s.business_id and evt_liq_otro_lado(s.event_date_id, a.stripe_account_id)) as modo"],
  [G, "apps/web/lib/pagos-banco.ts", " and stripe_account_id = (select a.stripe_account_id from stripe_accounts a where a.business_id = $1::text)", ""],
  [G, "apps/web/lib/conciliacion.ts", "union select stripe_account_id, simulated from stripe_accounts_past where payouts_enabled and restored_at is null", ""],
  [G, "apps/web/lib/pagos/intento-tarjeta.ts", " || (f.destino && f.destino !== (x.destino ?? null))", ""],
  [G, M, "    insert into business_owner_changes (business_id, from_owner, to_owner) values (new.id, old.owner_user_id, new.owner_user_id);\n", "    null;\n"],
  [G, M, "    if cuenta_que_queda(a.owner_user_id) = ", "    if a.owner_user_id is null or cuenta_que_queda(a.owner_user_id) = "],
  [G, "apps/web/lib/evt-liquidacion.ts", " and ($3::boolean or evt_liq_de_hoy(d.id))", " and $3::boolean is not null"],
  [G, "apps/web/lib/cobros.ts", " and not cuenta_de_dueno_anterior($1, p.cuenta_cobro) order by", " order by"],
  [G, "apps/web/lib/cobros.ts", " and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))", ""],
  [G, "apps/web/lib/pagos/pasarela.ts", "!(await soltarOtraCuenta(x.idem, x.destino, x.usuario.id))", "false"],
  [G, "apps/web/lib/rentas.ts", "a.pm, a.destino]);", "a.pm, null]);"],
  [G, "apps/web/app/panel/acciones-cobros.ts", "if (k.anterior && k.dueno !== a.yo.id) return no(", "if (false) return no("],
  [G, "apps/web/lib/datos/exportar.ts", "cuenta_de_dueno_anterior($1, p.cuenta_cobro) else", "false else"],
  [G, "apps/web/lib/drive-panel.ts", " and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(r.operation_id))", ""],
  [G, "apps/web/lib/reparto-paga.ts", " or not operacion_de_dueno_anterior($1, l.operation_id)", " or true"],
  [G, "apps/web/lib/cobros.ts", " or not operacion_de_dueno_anterior($1, l.operation_id)", " or true"],
  [G, "packages/db/migrations/1147_cambiar_banco_con_codigo.sql", "and o.at > p_at order", "order"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
