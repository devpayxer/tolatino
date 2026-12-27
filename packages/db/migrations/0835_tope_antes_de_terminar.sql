-- 0835 · 23 dic · Hogar (dinero): lo que se cobra o se retiene antes de terminar un trabajo se compara otra vez con el tope del estado (deposit_rules, 0536) al aprobar el presupuesto.
--   · deposit_rules.holds_count: en ese estado, lo retenido en la tarjeta cuenta para el tope igual que lo cobrado. Encendido de fábrica; se cambia por estado, con una migración.
--   · operations.deposit_max_cents: el depósito que se permite en esta cita desde la última vez que se aprobó algo; lo escribe la aprobación en su misma transacción (lib/deposito-tope.ts). Lo que
--     el negocio tenga del depósito por encima vuelve a la tarjeta: se calcula contra lo que hay en ese momento, no contra lo que sobraba al aprobar. Nulo = la cita no ha pasado por esta regla
--     (las que aprobó la versión anterior de la app: no se les devuelve ni se les suelta nada solo).
-- compatible: una columna con valor de fábrica y otra nula que la app anterior no lee ni escribe.
-- Vuelta atrás: las columnas pueden quedarse; la app anterior no las lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table deposit_rules add column if not exists holds_count boolean not null default true;
alter table operations add column if not exists deposit_max_cents integer;
alter table operations drop constraint if exists operations_deposit_max_check;
alter table operations add constraint operations_deposit_max_check check (deposit_max_cents is null or (deposit_max_cents >= 0 and kind = 'appointment')) not valid;
commit;
