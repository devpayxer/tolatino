// 24 dic (KG + JP, pieza 4) · Un plan VENDIDO ANTES del registro por mes: el que acaba de nacer con empezarPlan se queda sin sus filas de plan_months (y su visita, sin el mes anotado), como los
// que ya estaban. Para las pruebas que fijan la regla de siempre, que sigue igual para esos planes; la de los nuevos la fija pruebas/e2e/plan-meses-cambio.cjs.
// q(texto): una consulta como dueño de la base de pruebas. plan_months no se borra nunca (disparador): aquí se apaga solo dentro de esta sentencia.
module.exports = async (q, numero) => {
  if (!/^PL-\d{1,10}$/.test(numero)) throw new Error(`no es un plan: ${numero}`);
  await q(`do $f$ begin
    perform set_config('session_replication_role', 'replica', true);
    delete from plan_months m using plan_subscriptions s, operations o where s.id = m.plan_id and o.id = s.operation_id and o.number = '${numero}';
    update operations set details = details - 'mes' where kind = 'appointment' and details->>'plan' = '${numero}';
    perform set_config('session_replication_role', 'origin', true);
  end $f$`);
};
