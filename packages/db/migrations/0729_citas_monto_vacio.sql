-- 0729 · 24 dic · Citas de Auto y Hogar: un monto opcional que el negocio no puso es nulo, no 0 (lib/monto.ts). Se cobra igual (el 0 ya se leía como «no puesto»); así la pantalla no enseña
-- encendido «Más depósito en trabajos grandes» sin monto, ni un mínimo que nadie escribió. No toca ningún depósito que el negocio sí puso.
-- compatible: solo datos; la app anterior lee el nulo igual que el 0. Repetible: la segunda vez no encuentra nada.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update booking_policies set deposit_min_price_cents = nullif(deposit_min_price_cents, 0),
       deposit_big_over_cents = case when deposit_big_cents > 0 then nullif(deposit_big_over_cents, 0) end,
       deposit_big_cents = case when deposit_big_over_cents > 0 then nullif(deposit_big_cents, 0) end
 where deposit_min_price_cents = 0 or deposit_big_cents = 0 or deposit_big_over_cents = 0;
commit;
