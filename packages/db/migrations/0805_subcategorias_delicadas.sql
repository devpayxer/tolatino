-- Seguridad · S-36 · La única lista de qué es delicado en la app: dos datos por subcategoría y, para leer cada uno, una función por subcategoría y otra por negocio:
--   subcategories.delicada   la solicitud es delicada                 subcategoria_delicada(id)    negocio_delicado(id)
--   subcategories.compa_lee  El Compa puede leer los mensajes         subcategoria_compa_lee(id)   negocio_compa_lee(id)
-- Regla: Doctores e Iglesias, siempre; en las demás categorías, si alguna de sus subcategorías lo es; en Profesionales, también si no eligió ninguna. El Compa, al revés: lee solo si puede en todas. Sin valor cuenta
-- como delicada y sin El Compa: la que se crea nace sin valor hasta que alguien lo decide. Aquí se le da su valor a cada una del catálogo de las 17 categorías; una ya decidida no se vuelve a tocar.
-- Y los avisos de un negocio delicado: sal_* y biz_sal_* (Doctores e Iglesias: neutros y privados en la pantalla bloqueada) y del_* y biz_del_* (los demás: el nombre del negocio, sin el texto).
-- Compatible con la app anterior: dos columnas que aceptan nulo, cuatro funciones y quince avisos que ella no lee. Repetible.
-- Vuelta atrás: la app anterior corre igual sin tocar nada. Para quitarlo del todo, con esa app sirviendo: drop de las cuatro funciones y de las dos columnas; los avisos se quedan (hay
-- notificaciones que los nombran) y nadie los manda.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table subcategories add column if not exists delicada boolean;
alter table subcategories add column if not exists compa_lee boolean;
comment on column subcategories.delicada is 'Si lo que se trata en esta subcategoría es delicado. Nulo = sin decidir: cuenta como delicada. Se lee por subcategoria_delicada() y negocio_delicado(), nunca la columna suelta.';
comment on column subcategories.compa_lee is 'Si El Compa puede leer los mensajes de un negocio de esta subcategoría. Nulo = sin decidir: no puede. Se lee por subcategoria_compa_lee() y negocio_compa_lee(), nunca la columna suelta.';

update subcategories set delicada = true where delicada is null and (category_id in ('NEG-SALUD', 'NEG-FE')
  -- Profesionales: legal e inmigración, consulado, notaría, traducción, impuestos y cuentas, seguros y dinero (01-37), empleo, recursos humanos, investigador y cumplimiento de choferes.
  or id ~ '^NEG-PRO-(0[1-9]|[12][0-9]|3[0-7]|49|50|52|55)$'
  -- Fuera de esas tres, donde lo que se cuenta es la salud, la familia o la casa en riesgo: terapias, necesidades especiales, WIC y acogida (Niños), traslados médicos, y ayuda al
  -- inquilino, desalojo y ejecución hipotecaria (Bienes Raíces). Lo de crédito, ITIN, empeño y estética queda por decidir: en un negocio con varias subcategorías, una basta para apagarle El Compa.
  or id in ('NEG-NINOS-27', 'NEG-NINOS-28', 'NEG-NINOS-33', 'NEG-NINOS-35', 'NEG-TRANS-09', 'NEG-INMUEBLE-30', 'NEG-INMUEBLE-31', 'NEG-INMUEBLE-34'));
-- El resto del catálogo de fábrica (created_by nulo), no.
update subcategories set delicada = false where delicada is null and created_by is null and id ~ '^NEG-[A-Z]+-[0-9]{2}$';
-- El Compa: hoy lee en las que no son delicadas. Son dos datos aparte: cada uno se puede decidir sin el otro.
update subcategories set compa_lee = not delicada where compa_lee is null and delicada is not null and created_by is null;

create or replace function subcategoria_delicada(p_subcategoria text) returns boolean language sql stable as $$
  select coalesce((select s.delicada from subcategories s where s.id = p_subcategoria), true)
$$;
comment on function subcategoria_delicada(text) is 'Si una subcategoría es delicada. Sin valor o si no existe: sí.';

create or replace function negocio_delicado(p_negocio text) returns boolean language sql stable as $$
  select coalesce((
    select b.category_id in ('NEG-SALUD', 'NEG-FE')
        or (b.category_id = 'NEG-PRO' and cardinality(b.subcategory_ids) = 0)
        or exists (select 1 from unnest(b.subcategory_ids) x (id) where subcategoria_delicada(x.id))
      from businesses b where b.id = p_negocio), true)
$$;
comment on function negocio_delicado(text) is 'Si un negocio es delicado: Doctores e Iglesias, siempre; los demás, si alguna de sus subcategorías lo es; Profesionales, también sin ninguna. Si no existe: sí.';

create or replace function subcategoria_compa_lee(p_subcategoria text) returns boolean language sql stable as $$
  select coalesce((select s.compa_lee from subcategories s where s.id = p_subcategoria), false)
$$;
comment on function subcategoria_compa_lee(text) is 'Si El Compa puede leer los mensajes en una subcategoría. Sin valor o si no existe: no.';

create or replace function negocio_compa_lee(p_negocio text) returns boolean language sql stable as $$
  select coalesce((
    select b.category_id not in ('NEG-SALUD', 'NEG-FE')
       and not (b.category_id = 'NEG-PRO' and cardinality(b.subcategory_ids) = 0)
       and not exists (select 1 from unnest(b.subcategory_ids) x (id) where not subcategoria_compa_lee(x.id))
      from businesses b where b.id = p_negocio), false)
$$;
comment on function negocio_compa_lee(text) is 'Si El Compa puede leer los mensajes de un negocio: Doctores e Iglesias, nunca; los demás, solo si puede en todas sus subcategorías; Profesionales sin ninguna, no. Si no existe: no.';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_msg', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Tienes un mensaje nuevo","en":"You have a new message"}', '{"es":"Te contestaron en To’Latino. Léelo en la app, en Mensajes.","en":"You got a reply on To’Latino. Read it in the app, in Messages."}'),
  ('biz_sal_msg', 'biz', null, true, 'sin_push', true, true, 'negocio', false, 'mensajes', '{"es":"Tienes un mensaje nuevo","en":"You have a new message"}', '{"es":"Te escribieron en To’Latino. Léelo y contesta en Mensajes.","en":"Someone wrote to you on To’Latino. Read it and reply in Messages."}'),
  ('biz_sal_compa', 'biz', null, false, 'nunca', true, true, 'negocio', false, null, '{"es":"Tienes un mensaje por contestar","en":"You have a message to answer"}', '{"es":"El Compa te lo pasó: eso lo decides tú. Contesta en Mensajes.","en":"El Compa passed it to you: that is your call. Reply in Messages."}'),
  ('sal_novedad', 'tx', 'hoy', false, 'nunca', false, true, 'cliente', false, null, '{"es":"Hay una novedad para ti","en":"There is an update for you"}', '{"es":"Un lugar que sigues publicó algo nuevo. Ábrelo para verlo.","en":"A place you follow posted something new. Open it to see it."}'),
  ('sal_oferta', 'tx', 'of', false, 'nunca', false, true, 'cliente', false, null, '{"es":"Hay una oferta para ti","en":"There is a deal for you"}', '{"es":"Un lugar que sigues publicó una oferta. Ábrela para verla.","en":"A place you follow posted a deal. Open it to see it."}'),
  ('sal_hoy', 'tx', 'hoy', false, 'nunca', true, true, 'cliente', false, null, '{"es":"Hoy en un lugar que sigues","en":"Today at a place you follow"}', '{"es":"Publicó algo que sale 24 horas en Hoy en el barrio. Ábrelo para verlo.","en":"It posted something that shows for 24 hours in Today nearby. Open it to see it."}'),
  ('sal_busqueda', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Ya hay algo que buscabas","en":"Something you looked for is here"}', '{"es":"Nos pediste que te avisáramos. Ábrelo para verlo en To’Latino.","en":"You asked us to let you know. Open it to see it on To’Latino."}'),
  ('sal_recomendado', 'tx', null, false, 'nunca', true, true, 'cliente', false, null, '{"es":"Ya está un lugar que recomendaste","en":"A place you recommended is here"}', '{"es":"Ya tiene su página en To’Latino. Gracias por traerlo.","en":"It now has its page on To’Latino. Thanks for bringing it."}'),
  ('del_msg', 'tx', null, false, 'nunca', true, false, 'cliente', false, null, '{"es":"Mensaje de {negocio}","en":"Message from {negocio}"}', '{"es":"Tienes un mensaje nuevo. Léelo en la app.","en":"You have a new message. Read it in the app."}'),
  ('biz_del_msg', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'mensajes', '{"es":"Un cliente te escribió","en":"A customer wrote to you"}', '{"es":"{cliente} te escribió en To’Latino. Léelo y contesta en Mensajes.","en":"{cliente} wrote to you on To’Latino. Read it and reply in Messages."}'),
  ('biz_del_compa', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"El Compa te pasó un mensaje de {cliente}","en":"El Compa passed you a message from {cliente}"}', '{"es":"Eso lo decides tú: léelo y contéstale en Mensajes.","en":"That is your call: read it and reply in Messages."}'),
  ('del_novedad', 'tx', 'hoy', false, 'nunca', false, false, 'cliente', false, null, '{"es":"Novedad de {negocio}","en":"Update from {negocio}"}', '{"es":"{negocio} publicó algo nuevo. Míralo en su página.","en":"{negocio} posted something new. See it on their page."}'),
  ('del_oferta', 'tx', 'of', false, 'nunca', false, false, 'cliente', false, null, '{"es":"Oferta de {negocio}","en":"Deal from {negocio}"}', '{"es":"{negocio} publicó una oferta. Mírala en su página.","en":"{negocio} posted a deal. See it on their page."}'),
  ('del_hoy', 'tx', 'hoy', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Hoy en un negocio que sigues","en":"Today at a business you follow"}', '{"es":"{negocio} publicó algo que sale 24 horas en Hoy en el barrio.","en":"{negocio} posted something that shows for 24 hours in Today nearby."}'),
  ('del_busqueda', 'tx', null, false, 'nunca', true, false, 'cliente', false, null, '{"es":"Ya hay algo que buscabas en {ciudad}","en":"Something you looked for is in {ciudad}"}', '{"es":"Te avisamos: {negocio} ya está en To''Latino ({ciudad}).","en":"Heads up: {negocio} is now on To''Latino ({ciudad})."}')
on conflict (key) do nothing;

commit;
