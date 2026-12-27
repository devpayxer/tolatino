-- 0695 · S-82 (24 dic) · «Tu apartado venció» decía siempre «No se cobró nada», también cuando el dinero ya se había cobrado y vuelve. Lo que pasó con el dinero lo arma la app dentro de {que}.
-- Solo cambia el texto que puso la 0055; uno que el equipo ya cambió se queda. Idempotente. compatible: la app anterior sigue mandando {que}.
-- Vuelta atrás: volver a poner '{que} No se cobró nada.' / '{que} Nothing was charged.'.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update notif_templates set body = '{"es": "{que}", "en": "{que}"}'::jsonb where key = 'apt_vence' and body = '{"es": "{que} No se cobró nada.", "en": "{que} Nothing was charged."}'::jsonb;
commit;
