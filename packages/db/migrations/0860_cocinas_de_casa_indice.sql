-- 24 dic (0859) · El índice de cocinas_de_casa(): son pocas entre todos los negocios. Solo, sin transacción y sin bloquear la tabla.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists businesses_cocina_de_casa on businesses (id) where category_id = 'NEG-FOOD' and works_from_home;
