-- 1041 · 23 dic · Bienes Raíces, Br-2 (docs/diseno/plan/bienes-raices-completa.md §5, regla 2 de vivienda justa) · Se revisa TODO lo que el negocio escribe, y otra vez con cada frase nueva.
--   Antes: solo los textos de una propiedad, y solo al guardarla. Lo ya publicado no se volvía a mirar.
--   · fair_housing_texts: qué texto público de un negocio de Bienes Raíces (o qué publicación de Comunidad sobre vivienda) hay que revisar, y qué salió. No guarda el texto, solo dónde está:
--     se lee de su tabla al revisarlo. checked_at nulo = falta revisarlo. kept_hash = una persona del equipo dijo que ESE texto se queda: solo se vuelve a mirar si cambia.
--   · vivienda_marcar(): un disparador por tabla deja el texto «por revisar» en cuanto se escribe, se retira o se vuelve a mostrar, entre por la pantalla que entre. Quien decide es la app (lib/vivienda-textos.ts),
--     con la lista única de lib/vivienda-justa.ts; la base no repite ninguna frase.
--   · Una frase nueva, o una que se vuelve a encender, deja todo por revisar otra vez.
--   · mod_flags acepta la regla 'vivienda': una publicación de Comunidad dudosa va a la cola de siempre, con su aviso y su apelación.
--
-- compatible: tabla y disparadores nuevos; la app anterior no los lee y sus escrituras siguen igual.
-- Vuelta atrás: la app anterior sigue; la tabla y los disparadores pueden quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

create table if not exists fair_housing_texts (
  id           bigint generated always as identity primary key,
  source       text not null check (source in ('item', 'about', 'post', 'coupon', 'reply', 'bio', 'section', 'note', 'com')),
  source_id    text not null check (char_length(source_id) between 1 and 80),
  business_id  text references businesses (id),
  city_id      text references cities (id),
  marked_at    timestamptz not null default now(),
  checked_at   timestamptz,
  result       text check (result in ('ok', 'sure', 'doubt')),
  phrase       text check (char_length(phrase) <= 120),
  kept_hash    text,
  constraint fair_housing_texts_uno unique (source, source_id),
  constraint fair_housing_texts_revisado check (checked_at is null or result is not null)
);
create index if not exists fair_housing_texts_falta_idx on fair_housing_texts (marked_at, id) where checked_at is null;
create index if not exists fair_housing_texts_negocio_idx on fair_housing_texts (business_id) where result in ('sure', 'doubt');
create index if not exists fair_housing_texts_ciudad_idx on fair_housing_texts (city_id);

create or replace function vivienda_marcar() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare n jsonb := to_jsonb(new); biz text := n->>(tg_argv[1]); sid text := n->>(tg_argv[2]); ciudad text;
begin
  if tg_argv[0] = 'com' then
    ciudad := n->>'city_id'; biz := null;
  else
    select b.city_id into ciudad from businesses b where b.id = biz and b.category_id = 'NEG-INMUEBLE';
    if not found then return null; end if;
  end if;
  insert into fair_housing_texts (source, source_id, business_id, city_id) values (tg_argv[0], sid, biz, ciudad)
    on conflict (source, source_id) do update set checked_at = null, marked_at = now(), business_id = excluded.business_id, city_id = excluded.city_id;
  return null;
end $$;

drop trigger if exists items_vivienda on items;
create trigger items_vivienda after insert or update of name, descr, status, removed_at on items for each row execute function vivienda_marcar('item', 'business_id', 'id');
drop trigger if exists businesses_vivienda on businesses;
create trigger businesses_vivienda after insert or update of about, name, category_id on businesses for each row when (new.category_id = 'NEG-INMUEBLE') execute function vivienda_marcar('about', 'id', 'id');
drop trigger if exists business_posts_vivienda on business_posts;
create trigger business_posts_vivienda after insert or update of title, body, status, hidden_at on business_posts for each row execute function vivienda_marcar('post', 'business_id', 'id');
drop trigger if exists coupons_vivienda on coupons;
create trigger coupons_vivienda after insert or update of title, terms, status on coupons for each row execute function vivienda_marcar('coupon', 'business_id', 'id');
drop trigger if exists reviews_vivienda on reviews;
create trigger reviews_vivienda after update of reply, status on reviews for each row when ((new.reply, new.status) is distinct from (old.reply, old.status) and coalesce(new.reply, old.reply) is not null) execute function vivienda_marcar('reply', 'business_id', 'id');
drop trigger if exists business_members_vivienda on business_members;
create trigger business_members_vivienda after insert or update of bio, status on business_members for each row execute function vivienda_marcar('bio', 'business_id', 'id');
drop trigger if exists item_sections_vivienda on item_sections;
create trigger item_sections_vivienda after insert or update of name, visible, removed_at on item_sections for each row execute function vivienda_marcar('section', 'business_id', 'id');
drop trigger if exists compa_business_settings_vivienda on compa_business_settings;
create trigger compa_business_settings_vivienda after insert or update of owner_note on compa_business_settings for each row execute function vivienda_marcar('note', 'business_id', 'business_id');
-- Comunidad: solo las publicaciones que hablan de vivienda (la app decide si ofrecen una y si excluyen a alguien).
drop trigger if exists com_posts_vivienda on com_posts;
create trigger com_posts_vivienda after insert or update of body, status on com_posts for each row
  when (new.body ~* '(cuarto|rec[aá]mara|habitaci[oó]n|apartamento|\mapto|\mcasa|\mrent|alquil|\mroom|bedroom|apartment|\mhouse|sublet)') execute function vivienda_marcar('com', 'business_id', 'id');

create or replace function vivienda_repasar_todo() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.active and (tg_op = 'INSERT' or not old.active) then update fair_housing_texts set checked_at = null, marked_at = now() where checked_at is not null; end if;
  return null;
end $$;
drop trigger if exists fair_housing_phrases_repasar on fair_housing_phrases;
create trigger fair_housing_phrases_repasar after insert or update of active on fair_housing_phrases for each row execute function vivienda_repasar_todo();

alter table mod_flags drop constraint if exists mod_flags_rule_key_check;
alter table mod_flags add constraint mod_flags_rule_key_check check (rule_key in ('phone', 'pii', 'spam', 'hate', 'rev5', 'img', 'autohide', 'red', 'estafa', 'migra', 'autolesion', 'evt', 'vivienda')) not valid;

-- Lo ya publicado, por revisar una vez.
insert into fair_housing_texts (source, source_id, business_id, city_id)
  select x.s, x.i, b.id, b.city_id from businesses b cross join lateral (
      select 'about' as s, b.id as i
      union all select 'item', i.id::text from items i where i.business_id = b.id and i.removed_at is null
      union all select 'post', p.id::text from business_posts p where p.business_id = b.id and p.status = 'live'
      union all select 'coupon', c.id::text from coupons c where c.business_id = b.id and c.status <> 'ended'
      union all select 'reply', r.id::text from reviews r where r.business_id = b.id and r.reply is not null
      union all select 'bio', m.id::text from business_members m where m.business_id = b.id and m.bio is not null
      union all select 'section', s.id::text from item_sections s where s.business_id = b.id and s.removed_at is null
      union all select 'note', b.id from compa_business_settings n where n.business_id = b.id) x
   where b.category_id = 'NEG-INMUEBLE'
on conflict (source, source_id) do nothing;
insert into fair_housing_texts (source, source_id, city_id)
  select 'com', p.id::text, p.city_id from com_posts p
   where p.status = 'visible' and p.body ~* '(cuarto|rec[aá]mara|habitaci[oó]n|apartamento|\mapto|\mcasa|\mrent|alquil|\mroom|bedroom|apartment|\mhouse|sublet)'
on conflict (source, source_id) do nothing;

insert into notif_templates (key, grp, pref, sms, title, body) values
  ('biz_vivienda_quitado', 'biz', null, true, '{"es":"Quitamos un texto de tu página","en":"We removed a text from your page"}', '{"es":"{item}: {motivo} Escríbelo de nuevo sin preferir ni excluir a nadie por quién es.","en":"{item}: {motivo} Write it again without preferring or excluding anyone because of who they are."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
