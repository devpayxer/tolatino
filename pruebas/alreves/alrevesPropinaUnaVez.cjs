// Prueba al revés del guardián propinaUnaVez (30 dic, C-7a: la propina al recoger y la de después).
const PE = 'apps/web/lib/pedir.ts', PD = 'apps/web/lib/propina-despues.ts', BA = 'apps/web/lib/barrido.ts', AC = 'apps/web/lib/admin-comida.ts', M = 'packages/db/migrations/1501_propina_al_recoger_y_despues.sql';
const bien = require('../lib/alreves-casos.cjs')('propinaUnaVez', [
  [PE, 'b.tip_pick && conTarjeta)', 'b.tip_pick)', 'solo va con tarjeta'],
  [PE, "coalesce(ds.ask_tip, true) and flag_en_ciudad('comida.propina_recoger', b.city_id) as tip_pick", 'coalesce(ds.ask_tip, true) as tip_pick', 'el interruptor de SU ciudad'],
  [PD, '    if (!vio.vale)', '    if (false)', 'el monto que vio'],
  [PD, '    if (!f.puede) return await sale(NO_TOCA);\n', '', 'si se puede'],
  [PD, "await c.query(`select pg_advisory_xact_lock(hashtextextended('propina:' || $1::text, 0))`, [x.numero]);", '', 'el candado del pedido'],
  [PD, ' and not operacion_de_dueno_anterior(o.business_id, o.id)', '', 'cambió de dueño'],
  [PD, 'comision: 0,', 'comision: Math.round(centavos / 10),', 'sin comisión'],
  [PD, 'pasarela.cobrar(p.pi, p.n, 0)', 'pasarela.cobrar(p.pi, p.n, Math.round(p.n / 10))', 'sin comisión'],
  [PD, 'idem: `prop-${x.clave}-', 'idem: `prop-${Date.now()}-', 'repetirlo cobra dos veces'],
  [PD, "where o.user_id = $1::uuid and o.number = $2", "where $1::uuid is not null and o.number = $2", 'un pedido suyo'],
  [PD, 'idem: `prd-${x.id}`', 'idem: `prd-${x.id}-${Date.now()}`', 'una sola llave por propina'],
  [BA, '["propinas",', '["propinasNo",', 'el barrido ya no termina'],
  [AC, 'if (!s.puede("tx", "aprobar")) return no("Tu rol no devuelve dinero."', 'if (false) return no("Tu rol no devuelve dinero."', 'con permiso de dinero'],
  ['apps/web/lib/soporte-equipo.ts', "p.user_id = $2::uuid and p.kind <> 'tip' and", 'p.user_id = $2::uuid and', 'no es el cobro del pedido'],
  ['apps/web/lib/cobros.ts', "and not exists (select 1 from payments t where t.id = $3::bigint and t.kind = 'tip')`, [l.op, l.st, u.pid]", '`, [l.op, l.st]', 'no es el cobro del pedido'],
  ['apps/web/lib/stripe-eventos.ts', 'if (p && p.kind !== "tip") await', 'if (p) await', 'no es el cobro del pedido'],
  [AC, 'if (p.disputa) return no(', 'if (false) return no(', 'sin disputa'],
  [AC, 'idem: `adm-${x.clave}`', 'idem: `adm-${Date.now()}`', 'una vez por toque'],
  [M, " and exists (select 1 from pg_trigger t where t.tgrelid = 'public.payments'::regclass and t.tgname = 'payments_propina_catering' and t.tgenabled in ('O', 'A')) then", ' then', 'solo si sus reglas'],
  [M, 'if catering_de(o.id) then return new; end if;', 'return new;', 'solo deja pasar sin mirar'],
  [M, 'o.user_id <> new.user_id or ', '', 'que el pedido sea suyo'],
  [M, 'new.fee_cents <> 0 or ', '', 'que vaya sin comisión'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
