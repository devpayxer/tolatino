-- 1128 · Seguridad · S-47 (videos). La regla: un video está en su dirección pública (v/) mientras se ve en la página; su original vive siempre en privado/v/.
-- (1) business_videos: las tres huellas (el archivo como llegó, el MP4 procesado y la portada), el código del motivo, y dónde están sus archivos:
--     privado_at (su original está comprobado en privado/v/), copia_publica_at (hay, o puede haber, copia en v/) y publico_at (la copia está puesta y la página lo
--     muestra); sin_original_at: ya terminó y sus archivos no están completos, no se vuelve a buscar. El estado suma «oculto»: lo escondió el equipo de To'Latino, con su motivo; solo el equipo lo restaura.
-- (2) Un negocio tiene como mucho UN video publicado y UN aprobado por publicar: el que está sale cuando el nuevo ya está puesto, y la página no se queda sin video.
-- (3) video_se_ve: la única definición de «se ve» (aprobado, negocio activo y Pro). La usan la página (que además pide publico_at) y quien pone y saca.
-- (4) videos_por_conciliar: lo que el barrido tiene que poner, sacar o copiar (apps/web/lib/video-archivo.ts, tarea «videos»), por índices parciales.
-- (5) edge_purges admite las direcciones de v/. (6) La revisión del almacén de videos, por tandas y con su cursor. (7) Los dos avisos al dueño.
-- Los videos aprobados de hoy conservan su sitio: quedan con publico_at y el barrido copia su original sin dejar de mostrarlos.
-- compatible: columnas opcionales, checks más anchos y tablas nuevas; lo que suba o apruebe la app anterior lo completa el barrido.
-- Vuelta atrás: la app anterior funciona con esto puesto; ninguna columna se quita. Ojo: no conoce publico_at; con dos aprobados a la vez (uno por poner) puede
-- mostrar el que todavía no tiene copia. Antes de volver atrás se deja terminar el barrido de videos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ════════════════════ (1) Las columnas ════════════════════
alter table business_videos add column if not exists sha_origen text;
alter table business_videos add column if not exists sha_mp4 text;
alter table business_videos add column if not exists sha_portada text;
alter table business_videos add column if not exists motivo_codigo text;
alter table business_videos add column if not exists privado_at timestamptz;
alter table business_videos add column if not exists sin_original_at timestamptz;
alter table business_videos add column if not exists copia_publica_at timestamptz;
alter table business_videos add column if not exists publico_at timestamptz;
alter table business_videos add column if not exists oculto_por uuid references users (id);
alter table business_videos add column if not exists oculto_at timestamptz;
alter table business_videos add column if not exists oculto_motivo text;
alter table business_videos add column if not exists conciliar_desde timestamptz not null default now();
alter table business_videos add column if not exists conciliar_fallos int not null default 0;
-- Los checks del estado: suman «oculto» (con su cuándo y su motivo).
do $$ declare k text; begin
  for k in select conname from pg_constraint where conrelid = 'business_videos'::regclass and contype = 'c'
            and (pg_get_constraintdef(oid) like '%quitado%') and conname not in ('business_videos_estado_ck', 'business_videos_revisado_ck') loop
    execute format('alter table business_videos drop constraint %I', k);
  end loop;
end $$;
alter table business_videos drop constraint if exists business_videos_estado_ck;
alter table business_videos add constraint business_videos_estado_ck check (status in ('revision', 'aprobado', 'rechazado', 'quitado', 'reemplazado', 'oculto')) not valid;
alter table business_videos validate constraint business_videos_estado_ck;
alter table business_videos drop constraint if exists business_videos_revisado_ck;
alter table business_videos add constraint business_videos_revisado_ck check ((status in ('aprobado', 'rechazado', 'oculto')) = (reviewed_at is not null) or status in ('quitado', 'reemplazado')) not valid;
alter table business_videos validate constraint business_videos_revisado_ck;
alter table business_videos drop constraint if exists business_videos_oculto_ck;
alter table business_videos add constraint business_videos_oculto_ck check (status <> 'oculto' or (oculto_at is not null and oculto_motivo is not null)) not valid;
alter table business_videos validate constraint business_videos_oculto_ck;
alter table business_videos drop constraint if exists business_videos_motivo_ck;
alter table business_videos add constraint business_videos_motivo_ck check (motivo_codigo in ('menores', 'desnudez', 'violencia', 'reglas', 'otro')) not valid;
alter table business_videos validate constraint business_videos_motivo_ck;
alter table business_videos drop constraint if exists business_videos_huellas_ck;
alter table business_videos add constraint business_videos_huellas_ck check (sha_origen ~ '^[0-9a-f]{64}$' and sha_mp4 ~ '^[0-9a-f]{64}$' and sha_portada ~ '^[0-9a-f]{64}$') not valid;
alter table business_videos validate constraint business_videos_huellas_ck;
-- Lo que ya hay: sus archivos están en v/; los aprobados siguen puestos.
update business_videos set copia_publica_at = created_at, publico_at = case when status = 'aprobado' then coalesce(reviewed_at, created_at) end
 where privado_at is null and copia_publica_at is null;

-- ════════════════════ (2) Uno publicado y uno por publicar ════════════════════
create unique index if not exists business_videos_un_publicado on business_videos (business_id) where status = 'aprobado' and publico_at is not null;
create unique index if not exists business_videos_un_por_publicar on business_videos (business_id) where status = 'aprobado' and publico_at is null;
drop index if exists business_videos_un_aprobado;
create index if not exists business_videos_url_idx on business_videos (url);
create index if not exists business_videos_sin_original_idx on business_videos (conciliar_desde, id) where privado_at is null and sin_original_at is null;
create index if not exists business_videos_con_copia_idx on business_videos (conciliar_desde, id) where copia_publica_at is not null or publico_at is not null;
create index if not exists business_videos_por_poner_idx on business_videos (conciliar_desde, id) where status = 'aprobado' and publico_at is null;

-- ════════════════════ (3) ¿Se ve? ════════════════════
create or replace function video_se_ve(p_id bigint) returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce((select v.status = 'aprobado'
                      and exists (select 1 from businesses b where b.id = v.business_id and b.status = 'active')
                      and exists (select 1 from business_stats_cache s where s.business_id = v.business_id and s.plan = 'pro')
                     from business_videos v where v.id = p_id), false)
$$;

-- ════════════════════ (4) Lo que falta poner, sacar o copiar ════════════════════
create or replace function videos_por_conciliar(p_max int) returns table (id bigint) language sql stable set search_path = public, pg_temp as $$
  select x.id from (
    (select v.id, 1 as o, v.conciliar_desde as d from business_videos v
      where (v.copia_publica_at is not null or v.publico_at is not null) and v.conciliar_desde <= now() and not video_se_ve(v.id) order by v.conciliar_desde, v.id limit p_max)
    union
    (select v.id, 2, v.conciliar_desde from business_videos v
      where v.status = 'aprobado' and v.publico_at is null and v.conciliar_desde <= now() and video_se_ve(v.id) order by v.conciliar_desde, v.id limit p_max)
    union
    (select v.id, 3, v.conciliar_desde from business_videos v where v.privado_at is null and v.sin_original_at is null and v.conciliar_desde <= now() order by v.conciliar_desde, v.id limit p_max)) x
   group by x.id order by min(x.o), min(x.d), x.id limit p_max
$$;

-- ════════════════════ (5) El borde ════════════════════
alter table edge_purges drop constraint if exists edge_purges_path_check;
alter table edge_purges add constraint edge_purges_path_check check (path ~ '^/medios/(n/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|w[0-9]{1,5}\.webp)|v/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|jpg))$') not valid;
alter table edge_purges validate constraint edge_purges_path_check;

-- ════════════════════ (6) La revisión del almacén ════════════════════
create table if not exists video_pasadas (
  id           bigint generated always as identity primary key,
  empezo_at    timestamptz not null default now(),
  termino_at   timestamptz,
  prefijo      text not null check (prefijo in ('v/', 'privado/v/')),
  despues      text check (char_length(despues) <= 1024),
  vistos       int not null default 0 check (vistos >= 0),
  sin_explicar int not null default 0 check (sin_explicar >= 0),
  aviso_at     timestamptz
);
create unique index if not exists video_pasadas_abierta_idx on video_pasadas ((true)) where termino_at is null;
-- Un archivo de v/ o de privado/v/ sin fila que lo explique: no se borra; se anota y se avisa.
create table if not exists video_sin_explicar (
  clave      text primary key check (char_length(clave) between 1 and 1024),
  bytes      bigint check (bytes >= 0),
  visto_at   timestamptz not null default now(),
  pasada_id  bigint not null references video_pasadas (id),
  resuelto_at timestamptz
);
create index if not exists video_sin_explicar_abiertas_idx on video_sin_explicar (visto_at desc) where resuelto_at is null;
do $$ declare t text; begin
  foreach t in array array['video_pasadas', 'video_sin_explicar'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists acceso on %I', t);
    execute format('create policy acceso on %I to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()))', t);
  end loop;
end $$;

-- ════════════════════ (7) Los avisos al dueño ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_video_oculto', 'biz', null, false, 'nunca', true, false,
   '{"es":"Ocultamos tu video","en":"We hid your video"}',
   '{"es":"El video de {negocio} dejó de salir: {motivo}. Puedes subir otro desde tu panel.","en":"The {negocio} video no longer shows: {motivo}. You can upload another one from your dashboard."}'),
  ('biz_video_vuelve', 'biz', null, false, 'nunca', true, false,
   '{"es":"Tu video vuelve a salir","en":"Your video is back"}',
   '{"es":"Restauramos el video de {negocio}: vuelve a tu tarjeta y a tu página.","en":"We restored the {negocio} video: it is back on your card and your page."}')
on conflict (key) do nothing;

revoke execute on function video_se_ve(bigint), videos_por_conciliar(int) from public;
grant execute on function video_se_ve(bigint), videos_por_conciliar(int) to tolatino_app;
select tolatino_privilegios();
commit;
