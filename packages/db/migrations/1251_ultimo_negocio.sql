-- 1251 · Equipo: cuándo abrió cada persona del equipo el panel de su negocio por última vez, para entrar en /panel al negocio que usó y no siempre al primero.
-- No cambia ningún permiso: solo ordena entre los negocios que equipo_hoy ya le abre.
-- compatible: una columna nueva, vacía y sin valor por defecto: la app anterior no la lee ni la escribe.
-- Vuelta atrás: puede quedarse. Nada se borra. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table business_members add column if not exists panel_visto_at timestamptz;
comment on column business_members.panel_visto_at is 'La última vez que esta persona abrió el panel de este negocio (como mucho una vez por minuto si es el que ya usaba).';
select tolatino_privilegios();
commit;
