-- 1148 · Seguridad · S-94 · Cada código que sale a un teléfono queda atado al aparato que lo pidió (apps/web/lib/codigos.ts).
-- `aparato` es una huella (HMAC con el secreto del servidor) de su cookie tl_dev, que solo lee el servidor; `conocido`: ese aparato ya había entrado a la cuenta
-- de ese teléfono. Los códigos vivos al aplicar esto no tienen aparato: vencen solos en 10 minutos y se pide otro.
-- compatible: solo suma dos columnas y un índice. Idempotente.
begin;
set local lock_timeout = '5s';
alter table otp_codes add column if not exists aparato text, add column if not exists conocido boolean not null default false;
create index if not exists otp_codes_aparato_idx on otp_codes (aparato, created_at desc) where aparato is not null;
commit;
