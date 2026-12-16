-- Sandbox · contenido de muestra extra (16 dic). SOLO SANDBOX (decisión I; regla 13: nunca corre contra producción).
-- «Hoy en el barrio» solo tenía novedades de un negocio (Sabor Dominicano, semilla 0008). Aquí se suman 8 negocios de muestra (is_demo) de Hazleton, de
-- categorías distintas, con 2 o 3 novedades cada uno (tipos «hoy», «novedad» y «aviso»; sin ofertas: una oferta se cobra, y esta no trae su producto).
-- Para que entren en Hoy el negocio necesita el módulo Novedades encendido (modules_on 'nov'); ya son Pro. Se enciende SOLO en estos negocios de muestra.
-- Las fotos salen de las del propio negocio (la semilla ya las trae de Pexels; hoy.ts cae a ellas cuando la novedad no tiene foto).
-- No está en infra/pruebas/semilla/ (esa carpeta la carga también el CI). Lo corre infra/pruebas/deploy.sh ANTES de vivo.sql; vivo.sql las pone al día
-- cada día (están en su lista de novedades de muestra). Repetible: llave negocio + título; otra vuelta no cambia nada.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $contenido$
begin
  -- Mismo candado que vivo.sql: solo una base que DICE que es el sandbox.
  if to_regprocedure('public.legal_entorno()') is null or legal_entorno() <> 'pruebas' then
    raise exception 'candado: esta base no dice que es el sandbox (legal_entorno() <> pruebas); el contenido de muestra no corre aqui';
  end if;
end $contenido$;

update businesses set modules_on = array(select distinct x from unnest(modules_on || array['nov']) x)
 where is_demo and city_id = 'hzl' and not ('nov' = any(modules_on))
   and id in ('barberia-el-primo', 'panaderia-la-espiga', 'auto-taller-la-familia', 'cantina-don-beto', 'boutique-yaritza', 'bodega-don-pepe', 'ingles-para-todos', 'parroquia-santa-maria');

insert into business_posts (business_id, city_id, kind, title, body, aviso, publish_at, created_at)
select v.negocio, 'hzl', v.kind, v.titulo, v.cuerpo, v.aviso::jsonb, now() - v.hace, now() - v.hace
  from (values
    ('barberia-el-primo', 'hoy', 'Hay sillas libres hasta las 3 PM', 'Entra sin cita, te atendemos en 15 minutos.', null, interval '1 hour'),
    ('barberia-el-primo', 'novedad', 'Llegó Yuniel, barbero de fades', 'Ya atiende de martes a sábado. Cita por la app o llama al local.', null, interval '9 hours'),
    ('barberia-el-primo', 'aviso', 'Este sábado abrimos desde las 8 AM', 'Hay fila de primera comunión y queremos que nadie espere.', '{"day": "Sábado", "hrs": "ext", "hrsT": "8 AM – 6 PM"}', interval '19 hours'),

    ('panaderia-la-espiga', 'hoy', 'Pan de agua caliente a las 7', 'Salen dos tandas. Si llamas antes, te guardamos el tuyo.', null, interval '2 hours'),
    ('panaderia-la-espiga', 'novedad', 'Bizcocho de tres leches por encargo', 'Se pide con 48 horas. Hay de 8 y de 12 porciones.', null, interval '8 hours'),

    ('auto-taller-la-familia', 'novedad', 'Revisión de frenos sin costo esta semana', 'Te decimos cómo están antes de tocar nada, y el precio por adelantado.', null, interval '3 hours'),
    ('auto-taller-la-familia', 'hoy', 'Tenemos turno para cambio de aceite hoy', 'Llega antes de las 4 PM y sales en media hora.', null, interval '11 hours'),
    ('auto-taller-la-familia', 'aviso', 'El viernes cerramos a las 4 PM', 'Reunión de proveedores. El sábado abrimos normal.', '{"day": "Viernes", "hrs": "early", "hrsT": "8 AM – 4 PM"}', interval '20 hours'),

    ('cantina-don-beto', 'novedad', 'Este viernes toca banda en vivo', 'Entrada libre antes de las 10 PM. Cocina abierta hasta tarde.', null, interval '4 hours'),
    ('cantina-don-beto', 'aviso', 'Los jueves abrimos hasta las 2 AM', 'Karaoke latino desde las 9 de la noche.', '{"day": "Jueves", "hrs": "late", "hrsT": "5 PM – 2 AM"}', interval '14 hours'),

    ('boutique-yaritza', 'novedad', 'Llegaron los vestidos de la temporada', 'Tallas de la 4 a la 16. Pasa a probártelos sin compromiso.', null, interval '5 hours'),
    ('boutique-yaritza', 'hoy', 'Quedan pocas carteras de la nueva colección', 'Son piezas únicas, una por color.', null, interval '13 hours'),

    ('bodega-don-pepe', 'hoy', 'Llegó el plátano maduro y la yuca fresca', 'Del camión de esta mañana. Alcanza hasta el mediodía.', null, interval '2 hours'),
    ('bodega-don-pepe', 'novedad', 'Ya tenemos el queso frito para freír', 'Dos tamaños. Pregunta en el mostrador.', null, interval '10 hours'),
    ('bodega-don-pepe', 'aviso', 'El domingo abrimos de 8 AM a 2 PM', 'Después de la misa, pasa por tus compras de la semana.', '{"day": "Domingo", "hrs": "early", "hrsT": "8 AM – 2 PM"}', interval '21 hours'),

    ('ingles-para-todos', 'novedad', 'Abrimos inscripciones para el grupo de las noches', 'Lunes y miércoles, de 6 a 8 PM. Nivel principiante, cupo de 12 personas.', null, interval '6 hours'),
    ('ingles-para-todos', 'hoy', 'Quedan 4 lugares en la clase de esta noche', 'Puedes venir a probar una clase sin pagar.', null, interval '15 hours'),

    ('parroquia-santa-maria', 'aviso', 'Misa en español el domingo a las 12 del día', 'Después hay café y pan en el salón parroquial.', '{"day": "Domingo", "hrs": "ext", "hrsT": "12 PM"}', interval '7 hours'),
    ('parroquia-santa-maria', 'novedad', 'Colecta de abrigos para el invierno', 'Se reciben abrigos y cobijas limpias en la oficina, de lunes a viernes.', null, interval '16 hours')
  ) as v (negocio, kind, titulo, cuerpo, aviso, hace)
  join businesses b on b.id = v.negocio and b.is_demo and b.city_id = 'hzl'
 where not exists (select 1 from business_posts p where p.business_id = v.negocio and p.title = v.titulo);

commit;
