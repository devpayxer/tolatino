-- Super Admin › menú: la sección «gam» decía «Gamification» también en español (LAUNCH 9b «QA6, Super Admin»). El inglés no cambia.
-- Idempotente: solo toca el nombre en español que sembró 0007 (que vuelve a ponerlo cada vez que corre; esta va después).
begin;
update admin_sections set name = jsonb_set(name, '{es}', '"Gamificación"') where key = 'gam' and name->>'es' = 'Gamification';
commit;
