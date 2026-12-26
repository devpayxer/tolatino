/* Seguridad · S-130 · El freno de todo reintento de cobro (con p = payments): la pasarela ya no la deja cobrar (los códigos de cobros › CAPTURA_TERMINAL, los mismos) y el equipo ya tiene su
   alerta cobrar:<cobro>. No se reintenta ni ocupa el sitio de las demás del negocio. Sin la alerta anotada se vuelve a intentar, para que nunca quede retenida en silencio. Lo llevan estimados,
   mercado, layaway y rentas; pagos y apartados, el mismo escrito. Guardián reintentoConFreno. */
export const YA_NO_SE_COBRA = `(coalesce(p.failure_code, '') in ('canceled', 'requires_payment_method', 'charge_expired_for_capture', 'no_existe') and exists (select 1 from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = 'cobrar:' || p.id::text))`;
