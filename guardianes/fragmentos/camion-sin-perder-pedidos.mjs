// 27 dic (C-9, LM; plan docs/diseno/plan/comida-parte-2.md, T1 a T12) · Guardián camionSinPerderPedidos: un camión publica solo dentro de su ciudad y con su permiso al día, nadie sabe por dónde anduvo, y a quien ya pagó en
// una parada nunca se le cambia el lugar en silencio ni se le deja sin su comida y sin su dinero (dinero, permisos y datos: CE, nace con su «al revés»).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesCamionSinPerderPedidos.cjs. Lo que pasa de verdad: pruebas/e2e/camion-base.cjs.
const G = "camionSinPerderPedidos";
export const NOMBRE = G;
export function camionSinPerderPedidos({ existsSync, falla, sinComent, ultimaFn }) {
  const M = "packages/db/migrations/1433_camion_y_sus_paradas.sql";
  if (!existsSync(M)) return falla(G, M, 0, "falta la base del camión");
  const m = sinComent(M), fn = (n) => ultimaFn(n) ?? "";
  const pide = (t, que) => { for (const [x, d] of que) if (!t.includes(x)) falla(G, M, 0, d); };
  // (1) Nace apagado; las paradas son públicas, quién pidió no.
  pide(m, [["('comida.camion', false,", "el camión nace encendido"],
    ["create policy lee on camion_pedidos for select to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from operations o where o.id = operation_id and o.user_id = (select acceso_usuario())));", "quién pidió en una parada lo puede leer cualquiera"],
    ["create policy pone on camion_pedidos for insert to tolatino_app with check (exists (select 1 from operations o where o.id = operation_id and o.user_id = (select acceso_usuario())));", "un pedido de una parada lo puede poner otra persona"],
    ["create policy cambia on camion_paradas for update to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false))", "otro negocio puede cambiar una parada"]]);
  if (/create policy (cambia|escribe) on camion_pedidos/.test(m)) falla(G, M, 0, "un pedido de una parada se puede cambiar a mano (solo con camion_mover y camion_acepta)");
  // (2) T5 · No hay recorrido: ni la ubicación del teléfono ni un historial de puntos.
  if ((m.match(/geography\(/g) ?? []).length !== 2) falla(G, M, 0, "el camión guarda otro punto además del que publicó y del que repite (su recorrido)");
  // (3) Publicar: la ciudad (T6), el permiso (T7), el interruptor, y una parada a la vez.
  pide(fn("camion_paradas_antes"), [["for update", "dos paradas a la vez se cruzan"], ["not flag_en_ciudad('comida.camion', n.city_id) or n.modules_off ? 'camion' then raise", "se publica con el camión apagado"], ["not camion_permiso(n.id, new.desde) then raise", "se publica sin el permiso al día (T7)"],
    ["(tg_op = 'INSERT' or mueve) and not camion_en_ciudad(new.city_id, new.punto) then raise", "se publica fuera de la ciudad (T6): el impuesto sería el de otro sitio"], ["p.desde < new.hasta and p.hasta > new.desde) then raise", "un camión puede estar en dos sitios a la vez"],
    ["camion_faltan(old.id) > 0 and not camion_irse(old.id) then raise", "el camión se va con pedidos por recoger sin que nadie decida qué pasa"], ["not sis or old.estado <> 'publicada' or clock_timestamp() < old.hasta then raise", "se da por no llegada antes de que termine, o la da el negocio (T9)"],
    ["new.vez <> old.vez + 1", "el lugar cambia sin preguntarles a los que pidieron (T3)"]]);
  pide(fn("camion_en_ciudad"), [[", c.state) = c.state", "una parada de otro estado cobra el impuesto de este"]]);
  pide(fn("camion_permiso"), [["l.status = 'valid' and licencia_vale(l.id, p_at)", "un permiso vencido vale para publicar"]]);
  // (4) El pedido: con la parada tomada, el cupo, y pagado en la app.
  pide(fn("camion_pedidos_antes"), [["where id = new.parada_id for update", "dos pedidos a la vez pasan del cupo, o entran en una parada que se cancela"], ["new.hora > p.hasta - interval '30 minutes'", "la última hora no deja los 30 minutos de gracia"], ["o.pay_mode is distinct from 'app'", "se pide en una parada sin pagar"], ["clock_timestamp() >= p.hasta - interval '30 minutes'", "se pide cuando el camión ya se va"],
    ["camion_en_hora(p.id, new.hora) >= p.cupo then raise", "una hora llena sigue recibiendo pedidos"], ["new.lugar := p.lugar; new.vez := p.vez", "el pedido guarda el lugar que mandó la pantalla"]]);
  pide(fn("camion_pedidos_antes"), [["or not camion_recibe(p.id)", "se pide en una parada con el permiso vencido, en pausa o apagada"]]);
  pide(fn("camion_recibe"), [["camion_permiso(p.business_id, greatest(p.desde, now()))", "se sigue cobrando con el permiso vencido o retirado (T7)"], ["s.pause_until > now()", "se pide para hoy con los pedidos en pausa"], ["camion_encendido(p.business_id)", "se pide con el camión apagado"]]);
  pide(fn("camion_acepta"), [["perform 1 from operations where id = p_op for update;", "acepta mientras el barrido devuelve, y dice que sí de algo cancelado"]]);
  pide(fn("camion_inventario_vuelve"), [["p.dia = (new.sent_at at time zone zona_ciudad(p.city_id) - interval '6 hours')::date", "el inventario de otro día vuelve dos veces"], ["i.stock_left + l.cant", "lo de hoy no vuelve al inventario"]]);
  if (!/create trigger operations_camion_vuelve after update of status on operations for each row\s+when \(new\.kind = 'order' and new\.status in \('cancelled', 'declined', 'expired'\)/.test(m)) falla(G, M, 0, "un pedido de parada que se cancela no devuelve el inventario de hoy");
  if (!m.includes("deferrable initially deferred for each row when (new.clase = 'parada') execute function camion_con_su_parada()")) falla(G, M, 0, "un pedido de camión puede quedar sin su parada");
  // (5) Cambió de lugar: cada quien contesta, con 30 minutos como poco; sin respuesta, vuelve.
  pide(fn("camion_paradas_despues"), [["greatest(new.desde, clock_timestamp() + interval '30 minutes')", "no quedan 30 minutos para contestar el cambio de lugar"]]);
  pide(m, [["for each row when (new.vez > old.vez) execute function camion_paradas_despues()", "cambia de lugar y a quien pidió no se le pregunta"], ["function camion_mover(p_parada bigint, p_lugar text, p_punto geography) returns integer language plpgsql set search_path", "cualquiera mueve la parada (camion_mover va con los permisos de quien la llama)"]]);
  // T12 · Irse antes: con su interruptor apagado de fábrica, y a quien no le toca o está en sus 30 minutos se le devuelve; mientras vuelve, no se le cuenta «no lo recogió».
  pide(m, [["('comida.camion_irse', false,", "irse con pedidos por recoger nace encendido"], ["not p_acepto or p_hora + interval '30 minutes' > p_se_va", "no quedan los 30 minutos de gracia de cada quien (T12)"], ["flag_en_ciudad('comida.camion_irse', p.city_id)", "irse con pedidos por recoger no mira su interruptor"]]);
  pide(fn("camion_espera"), [["p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, true)", "el camión se fue y a quien le toca su dinero se le cierra como «no lo recogió»"]]);
  // (6) T4 · Cancelar con pedidos dentro devuelve dinero: en el panel, solo quien lleva «Cobros»; en el equipo, nunca lo suyo.
  const PN = "apps/web/lib/camion-panel.ts", AC = "apps/web/app/panel/acciones-camion.ts", EQ = "apps/web/lib/camion-equipo.ts", tr = (f, x, d) => { if (!existsSync(f) || !sinComent(f).includes(x)) falla(G, f, 0, d); };
  tr(PN, "and ($4::boolean or camion_faltan(id) = 0)`, [m, cobros]", "alguien sin «Cobros» cancela una parada con pedidos y devuelve el dinero");
  tr(PN, "for update`, [id, negocio]); return c.query", "un pedido que entra mientras se cancela no se cuenta");
  tr(PN, "camion_vuelven(id) = $3::int and ($4::boolean or $3::int = 0))`, [n, cobros]", "se va sin confirmar a cuántos se les devuelve, o devuelve alguien sin «Cobros» (T12)");
  tr(AC, 'vio, !!(await accesoPanel(a.negocio.id, "pay"))', "«Me voy» no mira de verdad el permiso «Cobros»");
  tr(AC, '!!(await accesoPanel(a.negocio.id, "pay"))', "la acción no mira de verdad el permiso «Cobros»");
  tr(EQ, "if (await esSuPersona(c, s.id, ...U)) return no(", "alguien del equipo cancela la parada donde pidió y se devuelve a sí mismo");
  pide(fn("camion_acepta"), [["acceso_exigir_persona((select o.user_id from operations", "otro contesta por la persona"], ["q.contesta_hasta <= clock_timestamp()", "se acepta el cambio cuando ya se está devolviendo"]]);
  pide(fn("camion_espera"), [["p.estado not in ('aqui', 'terminada') or q.vez < p.vez", "se le cuenta «no lo recogió» a quien pidió en un camión que no ha llegado"]]);
  pide(fn("camion_cancela"), [["p.tarde_at is not null", "el camión va tarde y no se puede cancelar gratis (T2)"], ["q.vez < p.vez", "cambió de lugar y no se puede decir que no (T3)"]]);
  pide(fn("camion_por_devolver"), [["acceso_exigir_sistema(", "cualquiera pide la lista de lo que se devuelve"], ["p.estado in ('cancelada', 'no_llego') or q.vez < p.vez and q.contesta_hasta <= clock_timestamp() or p.estado = 'terminada' and p.se_fue_at < p.hasta and camion_le_toca(q.hora, p.se_fue_at, q.vez >= p.vez)", "cancelada, no llegó o sin respuesta: alguien se queda sin su dinero (T3, T4, T9)"]]);
}
