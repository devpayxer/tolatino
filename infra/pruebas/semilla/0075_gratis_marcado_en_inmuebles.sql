-- 23 dic (Br-1, D8; CZ) · SOLO SANDBOX · Los servicios de muestra de Bienes Raíces que de verdad son gratis lo dicen con su marca. «Título y cierre» y «Administración de tu propiedad»
-- quedan sin marcar a propósito: no tienen precio y la página dice que se pregunte.
begin;
update items i set is_free = true from businesses b
 where b.id = i.business_id and b.category_id = 'NEG-INMUEBLE' and i.module = 'svc' and i.price_cents = 0 and i.removed_at is null and not i.is_free
   and i.name->>'es' in ('Consulta para primer comprador', 'Precalificación con ITIN', 'Orientación sobre desalojo', 'Recuperar tu depósito', 'Reparaciones que el dueño no hace', 'Vende tu casa · análisis de precio', 'Oferta en efectivo');
-- La cuota la calcula To'Latino y va aparte: el texto de muestra no trae otra cifra que la contradiga.
update items i set descr = jsonb_build_object('es', regexp_replace(i.descr->>'es', '\s*Cuota estimada con [^:]*: \$[0-9,]+ al mes( con impuestos)?\.', ''), 'en', regexp_replace(i.descr->>'en', '\s*Estimated payment with [^:]*: \$[0-9,]+ a month( with taxes)?\.', ''))
  from businesses b where b.id = i.business_id and b.category_id = 'NEG-INMUEBLE' and i.descr->>'es' ~ 'Cuota estimada con ';
commit;
