// Prueba al revés del guardián carteraSinPedidoSuelto (31 dic, C-7b: Apple Pay, Google Pay y Cash App).
const GU = 'apps/web/app/(app)/pago/acciones.ts';
const CA = 'apps/web/lib/pagos/carteras.ts', PA = 'apps/web/lib/pagos/pasarela.ts', PE = 'apps/web/lib/pedir.ts', CO = 'apps/web/lib/cobros.ts', VE = 'apps/web/lib/pagos/verificacion.ts', M = 'packages/db/migrations/1509_carteras.sql';
const bien = require('../lib/alreves-casos.cjs')('carteraSinPedidoSuelto', [
  [CA, "flag_en_ciudad('pagos.cash_app', b.city_id)", 'true', 'su interruptor'],
  [CA, '(p.hoy && !p.alcohol)', 'true', 'solo para un pedido de hoy'],
  [CA, 'if (real !== dicha) return no(', 'if (!real) return no(', 'nunca la pantalla'],
  [PE, 'hoy: !E && !AP && !PCM, alcohol', 'hoy: true, alcohol', 'para otro día no puede'],
  [PE, 'await carteraVale(b.id,', 'await carteraValeNo(b.id,', 'antes de retener'],
  [PA, 'm.cartera !== (x.cartera ?? null)', 'false', 'el pago que la declara'],
  [PA, ' || m.cartera === "cashapp";', ';', 'se aprueba en su app'],
  [PA, 'return_url: VOLVER()', '', 'a dónde volver'],
  [CO, '...(x.cartera ? { cartera: x.cartera } : {}),\n    ...(aNombreDe ? { aNombreDe } : {}), usuario: { id: x.userId, negocio: x.negocio }', '...(aNombreDe ? { aNombreDe } : {}), ...(x.cartera ? { cartera: x.cartera } : { usuario: { id: x.userId, negocio: x.negocio } })', 'a nombre de quien paga'],
  [CO, 'update payments set cartera = $2', 'update payments set cartera = null, method = $2', 'queda en el cobro'],
  [VE, "(a.status = 'verificada' and a.kind = 'en_sesion'", "(a.status = 'verificada' and a.kind = 'nada'", 'ya no suelta lo aprobado'],
  [GU, 'if (cartera) return no(', 'if (cartera && !pm) return no(', 'una cartera no se guarda'],
  [GU, 'if (cartera === "sin_respuesta") return no(', 'if (!pm) return no(', 'una cartera no se guarda'],
  [M, "('pagos.cash_app', false", "('pagos.cash_app', true", 'nacen apagadas'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
