/* 9t · Lo que la página pública de un negocio muestra de lo que vende, en UNA sola definición: la usan las fichas (lib/pedir.ts, lib/citas.ts,
   lib/oficios-publico.ts, lib/salud-publico.ts, lib/pro-publico.ts y, desde 9t-2, lib/fiestas-publico.ts, lib/trans-publico.ts,
   lib/noche-publico.ts, lib/inscripciones-publico.ts y lib/fe-publico.ts) y Buscar › «Platos y servicios» (lib/buscar-platos.ts). Si una ficha deja de
   mostrar algo, Buscar deja de encontrarlo en el mismo cambio. Guardián buscarPlatosComoLaFicha: las fichas leen de aquí (sin copia del filtro) y
   Buscar también. Solo texto SQL (sin valores): `i` es el alias de items, `s` el de item_sections, `m` el de business_members. */

/* CA-7a, P1 y P3 (docs/diseno/plan/ca7a.md; decisión DH: permiso, abogado, normal) · EL control de un artículo del catálogo. La regla está en la base
   (articulo_permitido, 0533) y se lee en vivo de la plantilla y de la subcategoría: un cambio de control vale en la siguiente consulta y, al vencer un permiso, lo suyo se
   oculta solo (permiso_vigente, 0532, compara la fecha cada vez). Cortocircuito: solo se llama con lo que puede tener control (plantilla o subcategoría en una de las dos
   listas, que la base lee una vez por consulta con plantillas_con_control y subcategorias_en_permiso; o sin subcategoría en un negocio con todas las suyas en permiso, negocios_en_permiso, 0537); lo normal no la llama. Lo llevan las
   definiciones de abajo (PLATO_VIVO, PRODUCTO_MERCADO_VIVO y ARTICULO_TIENDA_VIVO, con el texto escrito tal cual: el extractor de sql9u no llega un nivel más en
   lib/platos-guardados.ts) y cada lector que no pasa por ellas (guardián controlEnTodoLector: el texto es idéntico). Lo ya confirmado sigue: ninguna lista de citas u órdenes lo lee.
   Seguridad · S-91 (1263) · Delante, la especialidad del servicio: solo pregunta por el que la tiene pendiente (falta_especialidad_at). */
export const CONTROL_OK = (i: string) =>
  `(not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(${i}.business_id, ${i}.template_id, ${i}.subcategory_id, ${i}.created_at))`;
/* S-106 · Las especialidades a la vista de un negocio, en su orden: las que no tienen control y las que su control le permite, con la MISMA regla que sus artículos
   (subcategorias_a_la_vista, 1207: escrita aparte de articulo_permitido por velocidad; que digan lo mismo lo comprueban su prueba y su guardián). Toda lectura pública de businesses.subcategory_ids pasa por aquí: enseñar el nombre, contar, filtrar, el
   mapa, Buscar, la comunidad y El Compa (guardián especialidadesALaVista). El panel del dueño y el Super Admin leen la columna: ven todo lo elegido. Atajo: la función solo se
   llama si alguna tiene control (la lista se lee una vez por consulta); lo normal no cuesta más que la columna. `b` es el alias de businesses. */
export const SUBS_A_LA_VISTA = (b: string) =>
  `(case when ${b}.subcategory_ids && (select subcategorias_en_permiso())::text[] then subcategorias_a_la_vista(${b}.id) else ${b}.subcategory_ids end)`;
/* ¿Tiene a la vista alguna de estas? Primero la columna (usa su índice GIN) y después lo que está a la vista. `ids` es un parámetro ($n) o un text[] de la consulta. */
export const TIENE_SUB_A_LA_VISTA = (b: string, ids: string) => `(${b}.subcategory_ids && ${ids}::text[] and ${SUBS_A_LA_VISTA(b)} && ${ids}::text[])`;
/* El documento de Buscar con sus especialidades a la vista. Va SIEMPRE junto a `search_doc @@ …`, que usa el índice: esto se mira solo en lo que ya encajó. */
export const DOC_A_LA_VISTA = (b: string) =>
  `(case when ${b}.subcategory_ids && (select subcategorias_en_permiso())::text[] then documento_a_la_vista(${b}.id) else ${b}.search_doc end)`;
/* Las etiquetas (filter_values) de un negocio con sus especialidades a la vista: sin las que SOLO le da una que no lo está (la que tiene por otra vía se queda). La base lo decide al
   leer (filtros_a_la_vista, 1207) y, por fuera, sin las de una forma cerrada en su lugar (formas_a_la_vista, 0787). Toda lectura pública de la columna pasa por aquí: enseñarlas, filtrar y contar; quien compara con una etiqueta fija que ninguna especialidad da
   (pickup, noche, esp…) puede leer la columna (guardián especialidadesALaVista). El panel y el Super Admin leen la columna. */
export const FILTROS_A_LA_VISTA = (b: string) =>
  `formas_a_la_vista(${b}.id, ${b}.category_id, (case when ${b}.subcategory_ids && (select subcategorias_en_permiso())::text[] then filtros_a_la_vista(${b}.id) else ${b}.filter_values end))`;
/* ¿Tiene a la vista estas etiquetas? `op`: '@>' todas, '&&' alguna. Primero la columna (usa su índice) y después lo que está a la vista. */
export const CON_FILTRO = (b: string, op: "@>" | "&&", ks: string) => `(${b}.filter_values ${op} ${ks}::text[] and ${FILTROS_A_LA_VISTA(b)} ${op} ${ks}::text[])`;
/* S-41 · La vivienda que se declara «para mayores de 62» sale cuando To'Latino confirma la declaración; la que no la declara, siempre. `pl` es el alias de
   property_listings. Lo leen la ficha, Buscar, la reserva de visitas y los filtros (guardián anuncioDeViviendaRevisado). */
export const MAYORES_OK = (pl: string) => `${pl}.senior_status in ('none', 'ok')`;
/* 24 dic (S-58) · El anuncio que pide licencia para publicarse (un carro, siempre; una propiedad, si su subcategoría la pide): sale y recibe solicitudes solo con la licencia al día, o con la
   renovación enviada a tiempo y en revisión (hasta 10 días). Lo decide la base en cada consulta (anuncio_permitido, 1303): al vencer se oculta solo y al renovar vuelve solo. `a` es el alias
   de vehicle_listings o property_listings. ANUNCIO_OK, para un negocio; ANUNCIO_OK_CIUDAD, para una lista: la base lo cuenta una vez por consulta (`ciudad` es el parámetro).
   Guardián anuncioConSuLicencia. */
export const ANUNCIO_OK = (a: string, tipo: "auto" | "inm") => `anuncio_permitido(${a}.business_id, '${tipo}')`;
/* Para la lista de UN negocio (`negocio` es el parámetro): la base lo pregunta una vez, no por cada carro. */
export const ANUNCIO_OK_NEGOCIO = (negocio: string, tipo: "auto" | "inm") => `(select anuncio_permitido(${negocio}, '${tipo}'))`;
export const ANUNCIO_OK_CIUDAD = (a: string, tipo: "auto" | "inm", ciudad: string) => `${a}.business_id <> all ((select negocios_sin_anuncios('${tipo}', ${ciudad}))::text[])`;
/* La novedad u oferta ligada a un artículo que su control no deja salir tampoco sale (la que no lleva artículo, sí). `p` es el alias de business_posts. */
export const NOVEDAD_CONTROL_OK = (p: string) => `(${p}.item_id is null or novedad_permitida(${p}.item_id))`;

/* Menú (Comida): el plato que no se quitó y que To'Latino no ocultó. CA-2a (cambio 2) · Uno que salió de una plantilla (template_id) y sigue sin precio
   no sale, en ninguna categoría: la regla del disparador items_plantilla_sin_precio (0519), que además impide venderlo. Arreglo de CA-5 (0522) · Lo
   mismo con lo propio del alta (subcategory_id sin plantilla: lo que el dueño escribe a mano al publicar); el panel no pone subcategoría a lo suyo. Escrita aquí y en
   PRODUCTO_MERCADO_VIVO tal cual (sin llamar a otra función: el extractor de sql9u no llega a desplegar las consultas de lib/platos-guardados.ts con un
   nivel más; guardián servicioSinPrecioOculto). */
export const PLATO_VIVO = (i: string) => `${i}.module = 'menu' and (not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(${i}.business_id, ${i}.template_id, ${i}.subcategory_id, ${i}.created_at)) and ${i}.removed_at is null and ${i}.status = 'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;
/* 9t · Mercados (lib/merc-publico.ts mercPublico): el producto que no se quitó y que To'Latino no ocultó (lo de 21+ o solo en la tienda también sale,
   con «Cómo llegar»). Tiendas, y la tienda de Auto, Hogar y Transporte (lib/apartados.ts tiendaVenta): lo que se vende en la app (sin 21+ ni solo en la
   tienda, ni alcohol: EL predicado de 9al-5,
   el texto de lib/alcohol-comun.ts › esAlcoholSql escrito aquí tal cual: con la llamada, el extractor de sql9u no llega a desplegar las consultas de
   lib/platos-guardados.ts (consultasSinComprobar); el guardián alcoholVentaDecidida exige que sea idéntico). Las fichas y los platos guardados (lib/platos-guardados.ts) leen esto mismo.
   CA-2a · En Mercados, un producto de plantilla sin precio no sale (la regla de PLATO_VIVO). ARTICULO_TIENDA_VIVO no lo repite: exige sell y status
   'live', y la base (0519, items_plantilla_sin_precio) rechaza un producto de plantilla vivo, a la venta y a $0. */
export const PRODUCTO_MERCADO_VIVO = (i: string) => `${i}.module = 'shop' and (not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(${i}.business_id, ${i}.template_id, ${i}.subcategory_id, ${i}.created_at)) and ${i}.removed_at is null and ${i}.status = 'live' and not ((${i}.template_id is not null or ${i}.subcategory_id is not null) and ${i}.price_cents <= 0)`;
export const ARTICULO_TIENDA_VIVO = (i: string) => `${i}.module = 'shop' and (not ${i}.falta_especialidad or especialidad_a_tiempo(${i}.id)) and (((${i}.template_id is null or ${i}.template_id <> all ((select plantillas_con_control())::bigint[])) and case when ${i}.subcategory_id is not null then ${i}.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(${i}.business_id, ${i}.template_id, ${i}.subcategory_id, ${i}.created_at)) and ${i}.removed_at is null and ${i}.sell and not ${i}.in_store_only and ${i}.age_min = 0 and not coalesce(${i}.age_min > 0 or ${i}.alcohol_class is not null or ${i}.restricted = 'alcohol', false) and ${i}.status = 'live'`;
/* La sección del menú que se ve en la página («Se ve en tu página»). */
export const SECCION_MENU_VISIBLE = (s: string) => `${s}.module = 'menu' and ${s}.removed_at is null and ${s}.visible`;

/* Servicios de Auto y Hogar, Doctores y Profesionales: se vende en línea, no lo ocultó To'Latino y no es un extra. E-1 (cambio 2), CA-2a: un servicio ligado
   a una subcategoría o plantilla y sin precio (lib/oficios.ts tienePrecio: $0, salvo el diagnóstico con su precio aparte) nunca sale, aunque algo lo hubiera
   dejado a la venta o la categoría se haya apagado. */
export const SERVICIO_VIVO = (i: string) => `${i}.module = 'svc' and ${i}.svc_kind is distinct from 'auto' and ${CON_PRECIO_CATALOGO(i)} and ${CONTROL_OK(i)} and ${i}.removed_at is null and ${PLAN_OFRECIDO(i)} and ${i}.sell and ${i}.status = 'live' and not ${i}.is_extra`;
/* Hogar H-1b (P3) · «Un plan se contrata solo si es de una vez al mes»: el motor (lib/planes.ts) hace una visita y un cobro cada mes. Lo que no lo es (su fr, o el
   plan_cada de su plantilla, 0592) no se ofrece ni se contrata hasta H-5; lo ya contratado sigue. Lo que no es un plan pasa siempre. Lo leen opcionesPlan y
   empezarPlan, los sugeridos (PLANTILLA_MENSUAL) y el panel (Tu herramienta). */
export const PLAN_MENSUAL = (i: string) =>
  `(coalesce(${i}.svc_kind, '') <> 'plan' or (coalesce(${i}.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = ${i}.template_id and tp.plan_cada <> 'mes')))`;
/* Lo que sale en la página: además, un plan «por temporada» que ya existía, con «Llamar». Lo repite tal cual perfil_fuerza (0592, con `i`). Lleva escrito
   el texto de PLAN_MENSUAL (no lo llama) para que sql9u siga enumerando las consultas de SERVICIO_VIVO; guardián planSoloMensual: son el mismo. */
export const PLAN_OFRECIDO = (i: string) =>
  `((coalesce(${i}.svc_kind, '') <> 'plan' or (coalesce(${i}.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = ${i}.template_id and tp.plan_cada <> 'mes'))) or ${i}.svc_attrs->>'fr' = 'temp')`;
/* La misma regla para una plantilla del catálogo: sin decir cada cuánto, es de cada mes. */
export const PLANTILLA_MENSUAL = (t: string) => `(coalesce(${t}.svc_kind, '') <> 'plan' or coalesce(${t}.plan_cada, 'mes') = 'mes')`;
/* CA-2a (cambio 1 de la revisión de docs/diseno/plan/catalogo-abierto.md; antes AUTO_CON_PRECIO, solo NEG-AUTO) · «Sin precio no se vende»: un servicio
   ligado a una subcategoría o a una plantilla no sale a $0 (salvo el diagnóstico con su precio aparte). 22 dic (hallazgo E) · Ya NO depende de que la
   categoría tenga la experiencia encendida (catalog_on): esas dos columnas solo las pone el catálogo, así que apagar una categoría (Auto incluida) no deja
   salir ni reservar a $0 lo que nació sin precio. Es la regla de PLATO_VIVO, PRODUCTO_MERCADO_VIVO y el disparador de la 0522. Solo lee la fila (la de Doctores,
   abajo, mira además la categoría del negocio, y solo en lo que está a $0). La otra excepción (decisión CZ, 0531): lo que el negocio marcó «Gratis» (items.is_free); $0 sin la marca sigue sin salir. La marca solo la
   escribe oficioGuardar, de lo que el dueño toca. La repiten tal cual perfil_fuerza (0531, con `i`) y, en el código, tienePrecio (lib/oficios.ts); guardián servicioSinPrecioOculto. La leen
   las fichas y Buscar (SERVICIO_VIVO) y cada motor al reservar (visitas, citas-salud, fiestas-reservas, viajes, noche-reservas, inscripciones). */
export const CON_PRECIO_CATALOGO = (i: string) =>
  `not (${i}.price_cents <= 0 and (${i}.subcategory_id is not null or ${i}.template_id is not null) and not (coalesce(${i}.svc_kind, '') = 'diag' and coalesce((${i}.svc_attrs->>'alt')::int, 0) > 0) and not ${i}.is_free and not ((coalesce(${i}.svc_kind, '') = 'cotiza' or (coalesce(${i}.svc_kind, '') = 'free' and (${i}.svc_attrs->'seg'->>0) is not null)) and exists (select 1 from businesses bk where bk.id = ${i}.business_id and bk.category_id = 'NEG-SALUD')))`;
/* 24 dic (decisión KE) · La tercera excepción de CON_PRECIO_CATALOGO, solo en Doctores: «gratis con tu seguro» con al menos un seguro marcado, y «se cotiza». Salen sin
   número y dicen «Pregunta el precio» (salud-compat); una consulta, un precio fijo o un «gratis con tu seguro» sin seguros, a $0, siguen sin salir, y las demás
   categorías, igual. Guardianes servicioSinPrecioOculto y saludPrecioDeclarado (7). Pruebas: doc-sin-precio y cat-abierto-precio (parte 6). */
/* E-1 (cambios 5 y 18), CA-2a · Cuántos servicios tiene un negocio para el panel, el Super Admin, Publica y la fuerza del perfil. Con filas de servicio del
   catálogo (ligadas a una subcategoría o plantilla, quitadas o no), o con filas de servicio en una categoría que cuenta también las filas sin ligar
   (categories.counts_loose_rows, 0529 y 1184: Auto y Profesionales, que las tienen; que una categoría tenga su catálogo cargado no cambia su cuenta): los que se ven en su página (con precio). Todo lo demás, y los negocios viejos que solo tienen el JSON: el JSON
   category_attrs.items, como antes. No mira catalog_on (hallazgo E): apagar la categoría no cambia la cuenta. `b` es el alias de businesses. La función SQL
   perfil_fuerza (0531) repite esta regla. */
export const SERVICIOS_CONTADOS = (b: string) =>
  `(case when exists (select 1 from items ic where ic.business_id = ${b}.id and ic.module = 'svc' and (ic.subcategory_id is not null or ic.template_id is not null))
           or (exists (select 1 from items ic where ic.business_id = ${b}.id and ic.module = 'svc')
               and exists (select 1 from categories k where k.id = ${b}.category_id and k.counts_loose_rows))
         then (select count(*) from items ic where ic.business_id = ${b}.id and ${SERVICIO_VIVO("ic")})
         else coalesce(case when jsonb_typeof(${b}.category_attrs->'items') = 'array' then jsonb_array_length(${b}.category_attrs->'items') end, 0) end)::int`;

/* Servicios de Belleza (citas): lo que se reserva con alguien (rentas, ventas y autos tienen su propio módulo). Los extras se listan aparte. S-1 · Lo del
   catálogo sin precio no sale ni se reserva, servicio o extra: la ficha, Buscar, la lista de la categoría y la reserva leen esto. */
export const SERVICIO_BELLEZA = (i: string) => `${i}.module = 'svc' and ${CON_PRECIO_CATALOGO(i)} and ${CONTROL_OK(i)} and ${i}.removed_at is null and ${i}.sell and ${i}.status <> 'hidden' and coalesce(${i}.svc_kind, '') not in ('renta', 'venta', 'auto')`;

/* C-0a · El artículo de UNA operación ya hecha de ese mismo negocio. Quien propone o cambia la hora, la salida o el grupo de esa operación lo lee sin el control:
   `(CONTROL_OK or DE_LA_OPERACION)` (citas, Noche, inscripciones, visitas de inmuebles y autos, salidas de Transporte). `op` es el parámetro con su id, que pone el
   servidor; nulo = se reserva de nuevo y solo vale el control. */
export const DE_LA_OPERACION = (i: string, op: string) =>
  `(${op}::bigint is not null and exists (select 1 from operations oc where oc.id = ${op}::bigint and oc.business_id = ${i}.business_id and (${i}.id::text in (oc.details->>'svcId', oc.details->>'item', oc.details->>'item_id') or exists (select 1 from operation_lines ol where ol.operation_id = oc.id and ol.item_id = ${i}.id))))`;
/* Lo mismo con la vivienda para mayores: la visita ya hecha sigue aunque su propiedad vuelva a revisión. */
export const MAYORES_O_SUYA = (pl: string, i: string, op: string) => `(${MAYORES_OK(pl)} or ${DE_LA_OPERACION(i, op)})`;
/* Lo de una cita ya reservada, para cambiarla de hora: lo mismo que SERVICIO_BELLEZA menos el control, y solo si está en esa cita. */
export const ESTA_EN_LA_CITA = (i: string, op: string) => `(${DE_LA_OPERACION(i, op)} and ${i}.module = 'svc' and ${CON_PRECIO_CATALOGO(i)} and ${i}.removed_at is null and ${i}.sell and ${i}.status <> 'hidden')`;

/* Quien recibe citas y sale en la página (lib/citas.ts gente(): activo, en la página, sin ocultar por To'Latino, que recibe citas). */
export const PERSONA_RECIBE = (m: string) => `${m}.status = 'active' and ${m}.show_on_page and ${m}.hidden_by_admin is null and ${m}.takes_bookings`;
/* Un servicio de Belleza sale si alguien que recibe lo hace: los marcados en staff_services o, sin nadie marcado, cualquiera que recibe
   (lib/citas.ts servicios(): `hacen`). */
export const ALGUIEN_LO_HACE = (i: string) =>
  `exists (select 1 from business_members m where m.business_id = ${i}.business_id and ${PERSONA_RECIBE("m")}
            and (not exists (select 1 from staff_services ss where ss.item_id = ${i}.id) or exists (select 1 from staff_services ss where ss.item_id = ${i}.id and ss.member_id = m.id)))`;

/* 9t-2 · Las demás categorías que venden con servicios: Fiestas (lib/fiestas-publico.ts), Transporte (lib/trans-publico.ts) e Iglesias
   (lib/fe-publico.ts) listan lo que cumple SERVICIO_VIVO; Noche y Educación/Niños/Deporte, además, solo lo de su tipo (abajo). Las fichas y
   Buscar leen esto mismo. */
/* Educación, Niños y Deporte (lib/inscripciones-publico.ts): cursos, programas o membresías con su forma de cobrar. */
export const CURSO_INSC = (i: string) => `${i}.svc_kind in ('curso', 'mes', 'semana', 'clase', 'hora')`;
/* Noche (lib/noche-publico.ts): sus tipos; la Lista solo con la lista encendida («Esta noche», noche_settings.list_on) y la noche especial solo
   con su evento de To'Latino en vivo (una fecha que sale al público y no terminó). */
export const SERVICIO_NOCHE = (i: string) =>
  `${i}.svc_kind in ('cover', 'lista', 'mesa', 'vip', 'fecha', 'evento')
        and (${i}.svc_kind <> 'lista' or exists (select 1 from noche_settings ns where ns.business_id = ${i}.business_id and ns.list_on))
        and (${i}.svc_kind <> 'evento' or exists (select 1 from events e where e.id::text = ${i}.svc_attrs->>'event_id' and e.business_id = ${i}.business_id
                                                   and exists (select 1 from event_dates d where d.event_id = e.id and d.listable and d.ends_at > now())))`;
