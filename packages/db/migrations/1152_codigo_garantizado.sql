-- 1152 · 24 dic · otp_codes.garantizado (S-94): el código salió por la vía garantizada de un aparato conocido (uno por hora, 3 al día), con el cupo común ya gastado. No cuenta en ese cupo.
-- compatible: columna nueva con valor por defecto; la app anterior no la usa. Repetible.
begin;
set local lock_timeout = '5s';
alter table otp_codes add column if not exists garantizado boolean not null default false;
commit;
