# Hogar H-2 · Pedir por oficio (plan corto)

Migraciones: **0750-0769** (rango de H-2; no usar 0720-0749, que son de la segunda subida del plazo).

Sale de `hogar-completa.md` §6, aprobado con la DR. Va después del plazo del negocio (toca los mismos plazos de `solicitudes.ts`). Leído el código el 23 dic sobre la rama de H-1b.

**Se hace en dos subidas, y no se quita nada de lo aprobado:**
- **H-2a:** piezas 1 a 7 y 10 (unas 8 horas de trabajo).
- **H-2b:** llevarlo al local y mudanza (unas 3 horas), con su propia revisión: es lo que más toca datos personales. Mientras tanto la mudanza queda como hoy.

## Con quién se comparó
| De quién | Qué se toma |
|---|---|
| **Angi** | Dos caminos claros: precio a la vista y reservar, o pedir y comparar ([cómo funciona](https://www.angi.com/how-it-works)) |
| **Thumbtack** | Lo que pasa cuando el trabajo no se hace queda escrito y se devuelve ([devoluciones](https://help.thumbtack.com/article/refund-policy-customers)) |
| **Housecall Pro** | Opciones con precio que el cliente elige ([opciones](https://help.housecallpro.com/en/articles/2883373-create-multi-option-estimates)) |

## Lo elegido (lo más seguro y se puede cambiar; se anota en REVISION)
1. «No se puede hacer», con el técnico ya en la casa: el cliente paga solo la visita que vio antes de reservar (si era gratis, nada) y vuelve lo que sobre del depósito.
2. Topes de «hasta 3»: los mismos números de Auto, contados aparte para Hogar y editables en Configuración.
3. Si solo hay un negocio que hace ese trabajo, la pantalla dice cuántos hay; no se invita a negocios del plan gratis.
4. «Yarda» es yarda cúbica (mulch, tierra, piedra); para largo queda el pie lineal. «Cuadro de techo» = 100 pies cuadrados, dicho así al cliente.
5. Una empresa de mudanza no recibe solicitudes de mudanza hasta declarar su licencia; la revisión del documento llega con H-3.

## Las piezas

### 1. Registro de solicitudes por rubro, sin cambiar nada
**Sensible** · unas 0.75 h

Una sola tabla en código (forma que se cotiza, qué exige, topes, interruptor, a quién se le pide) que lean Auto y Hogar en vez de rubroDe, PQ_K, PRE_K y literales. Hogar empieza a guardar form.origen y subcategory_id. Es el registro que S-6 reutiliza; no abre otras categorías. Semilla de Hogar ligada a plantillas para poder probar.

Archivos: `apps/web/lib/solicitudes-comun.ts`, `apps/web/lib/solicitudes.ts`, `apps/web/lib/oficios-texto.ts`, `packages/db/migrations (nueva: trigger de 0512 también para Hogar)`, `infra/pruebas/contenido.sql (bloque de Hogar, solo is_demo)`, `docs/mapas (motor de solicitudes)`

Comprobaciones:
- Auto igual que hoy: pq4e, pre4e, c2a-cotizar, traslado, auto-fam-cotiza en verde sin tocarlas
- Hogar sin cambios visibles: hogar-sin-cambios y mis-cotizaciones en verde
- Una categoría que no es Auto ni Hogar sigue recibiendo null y ninguna puerta se le abre
- Una solicitud nueva de Hogar guarda origen y subcategoría; una vieja sin origen se abre y se manda otra vez
- trasladoDosLugares y cotizaAutoSinLugar en verde sin editarlos
- La semilla no corre fuera del sandbox (candado legal_entorno)

De la revisión previa (comprobado en el código):
- `subcategory_id` lo llenan en Hogar «hasta 3» y pre-estimado (del servicio pedido); la urgencia no la lleva. La analítica de Auto no cambia.

### 2. Hasta 3 presupuestos de Hogar por el mismo trabajo
**Sensible** · unas 1.5 h

Candidatos por la subcategoría del servicio pedido (item_subcategoria, con caída a especialidades si es nula), por cercanía, con topes por persona y por negocio al día, una abierta por servicio, «solo dueños» en el servidor, preguntas contestadas y visibles para los dos lados, foto según el perfil, recálculo al mandar otra vez, aviso al vencer e interruptor en Configuración. Comparación (carril-servicios.md S-6): Angi y Thumbtack.

Archivos: `apps/web/lib/solicitudes.ts (candHogar, cuentaPq, abiertaDe, pedirPqHogar, solicitudCliente, vencerSolicitudes, solicitudVista)`, `apps/web/app/(app)/n/[id]/presupuestos/page.tsx`, `apps/web/app/(app)/n/[id]/presupuestos/Presupuestos.tsx`, `apps/web/app/(app)/pre/[num]/Solicitud.tsx`, `packages/db/migrations (nueva: interruptor y aviso de vencido)`, `pruebas/e2e (nueva hogar-hasta-3)`

Comprobaciones:
- Quien pide baño no recibe a quien solo hace techo, aunque compartan otra especialidad
- Fuera de zona no se puede elegir ni forzando la petición; el orden es por cercanía
- El cuarto negocio, uno repetido o uno fuera de la lista lo rechaza el servidor
- Tope por persona, tope diario del negocio y una abierta por servicio; dos toques a la vez crean una sola
- Un inquilino no puede pedir un servicio solo para dueños
- Dirección, teléfono y nota de acceso no llegan al negocio hasta que lo eligen; las fotos solo a los elegidos
- Preguntas contestadas: las ven cliente y negocio y se borran con la cuenta
- Mandar otra vez vuelve a mirar zona, servicio vivo y tope
- Si vence sin respuesta, el cliente recibe el aviso una vez
- Un solo candidato: la pantalla lo dice, no promete tres

De la revisión previa (comprobado en el código):
- «Mandar otra vez» pasa por las mismas reglas que pedir, también en Hogar: interruptor, zona, servicio vivo, una abierta y topes; el reenvío se anota en `form.re` y cuenta en el día. `cuentaPq` y `abiertaDe` reciben el rubro. Prueba: reenviar hasta llegar al tope.
- «Una abierta» en Hogar se mira por la subcategoría del servicio pedido, no por el id del servicio: el mismo trabajo pedido desde la ficha de otro negocio es el mismo.
- El aviso de vencido de «hasta 3» es solo de Hogar (`r.rubro`); Auto queda como hoy, con su prueba.
- Una empresa de mudanza (NEG-HOGAR-47) sin licencia declarada no entra en los candidatos ni al pedir ni al mandar otra vez, y su panel se lo dice (lo elegido 5). Falta decir en el plan qué pasa con su reserva directa: por ahora sigue como hoy.

### 3. Unidades: pie lineal, cuadro de techo, yarda y punto eléctrico
**Sensible** · unas 1 h

Cuatro unidades en regla, precio, pregunta, panel y catálogo; las 26 plantillas por medida y las 2 de zócalos declaran la suya; una unidad que falta o no existe se pide o se rechaza, nunca vale pie² en silencio.

Archivos: `apps/web/lib/oficios.ts`, `apps/web/lib/oficios-texto.ts`, `apps/web/lib/attrs-plantilla.ts`, `packages/db/catalogo/hogar.json y su generador`, `apps/web/app/panel/Oficios.tsx`, `apps/web/app/(app)/n/[id]/visita/Visita.tsx`, `packages/db/migrations (nueva: check de 0535 y plantillas)`, `guardianes/run.mjs (llantaPorCantidad, ampliar)`

Comprobaciones:
- Precio × cantidad, cobro mínimo, depósito y tope de $20,000 correctos en cada unidad
- Cada unidad tiene su pregunta y su plural en ES y EN; ninguna cae a «ejes»
- Unidad desconocida: el servidor la rechaza al guardar
- Una cita reservada antes conserva unidad y total
- Un servicio ya publicado con precio no cambia de unidad solo
- «No sé la medida» sigue pidiendo estimado antes de cerrar (sinMedida)
- Ficha, visita, panel, cita y Super Admin dicen la misma unidad
- llantaPorCantidad ampliado con su «al revés»; hogar-medida en verde

**Las unidades (claves, topes por reserva y cómo se leen).** `salida` no cambia: sigue siendo salida de aire.

| Clave | Junto al precio | Tope | Al cliente se le dice |
|---|---|---|---|
| `pie2` | pie² | 20,000 | |
| `pie` | pie lineal | 5,000 | Se mide el largo, no el ancho |
| `cuarto` | cuarto | 20 | |
| `cuadro` | cuadro | 200 | 1 cuadro = 100 pies cuadrados de techo |
| `yarda` | yarda cúbica | 200 | 1 yarda cúbica cubre unos 100 pies cuadrados con 3 pulgadas |
| `punto` | punto | 100 | 1 punto = una toma, una luz o una salida de pared |
| `salida` | salida | 60 | |

**Qué plantilla usa cada una:** `punto`, luces empotradas (05 y 20) y las dos de cableado (55); `pie`, zócalos (09 y 12); `cuarto`, pintura (14), alfombra (13) y empaque (48); `pie2`, las demás. `cuadro` y `yarda` no tienen plantilla todavía: las pone el negocio en techos (23) y jardinería (34), que desde ahora admiten «por medida», igual que carpintería (09), canaletas (24) y cercas (31).

De la revisión previa (comprobado en el código):
- La migración copia la unidad de la plantilla a los borradores del alta (sin precio, sin vender y sin unidad). Los que ya tenían precio sin unidad quedan escritos en pie². Los que cobran por otra unidad que la de su plantilla no se cambian: salen en el registro de la migración.
- El editor no trae unidad puesta: la pide, y el servidor rechaza la que falta o no existe.
- «Reservar otra vez» lleva la unidad; si el negocio la cambió, el número de antes se descarta y se pregunta de nuevo.
- «Lo que el cliente vio» incluye la unidad: si cambió, no se reserva aunque el total dé igual.
- Vuelta atrás: la app anterior leería una unidad nueva como pie². Antes de volver, se dejan de vender esos servicios (cabecera de la 0753).

### 4. Opciones con precio y secciones
**Sensible** · unas 1.5 h

El negocio edita las opciones en su panel con las reglas de Belleza. Las de la plantilla le llegan como borrador y no se publican hasta que pone sus precios. La sección de la plantilla ordena su lista.

Archivos: `apps/web/app/panel/acciones-oficios.ts`, `apps/web/app/panel/Oficios.tsx`, `apps/web/app/panel/Servicios.tsx (sacar el editor compartido)`, `apps/web/lib/oficios.ts`, `apps/web/lib/onb/alta-catalogo.ts`, `apps/web/lib/total-servicio.ts (solo leer)`, `pruebas/e2e (nueva hogar-opciones)`

Comprobaciones:
- Opciones sugeridas sin precio no salen en la ficha ni obligan a elegir
- Ninguna combinación deja el servicio en $0 o menos (peorCombinacion)
- Un servicio «Gratis» no lleva opciones que cobren
- Si el precio de una opción cambia mientras el cliente mira, no reserva sin verlo
- Hasta 3 grupos; más o datos raros los rechaza el servidor
- Una cita vieja conserva las opciones y el precio con que se reservó
- Editar un servicio de Auto no borra sus opciones
- Cambiar la plantilla no cambia lo ya publicado
- Desaparece «escríbenos» del panel

De la revisión previa (comprobado en el código):
- En un servicio por medida o por hora, el precio de una opción se suma al de la unidad y se multiplica por la cantidad (`calcularVisita`). El editor dice «por pie²» o «por hora» junto al precio de cada opción y enseña un total de ejemplo; lo que se cobra una vez va como extra. Prueba de dinero con medida, opción y mínimo.
- La elección viaja por posición. «Lo que el cliente vio» lleva también los nombres de las opciones elegidas y el servidor los compara: reordenarlas o reemplazarlas con el mismo precio no reserva otra cosa.
- Las opciones sugeridas sin precio no se guardan en `svc_opts`: el editor las lee de la plantilla y solo entran al guardar con el precio confirmado. Un +$0 confirmado sí vale.

### 5. Avisos y marcas a la vista
**No sensible** · unas 0.5 h

El aviso de la subcategoría en visita, pre-estimado, hasta 3 y urgencia; las preguntas también en la urgencia, sin frenar el envío; las marcas informativas en ficha y panel.

Archivos: `apps/web/app/(app)/n/[id]/Oficios.tsx (PreguntasServicio)`, `apps/web/app/(app)/n/[id]/visita/Visita.tsx`, `apps/web/app/(app)/n/[id]/preestimado/PreEstimado.tsx`, `apps/web/app/(app)/n/[id]/presupuestos/Presupuestos.tsx`, `pantalla y lib/solicitudes.ts pedirEm de la urgencia`

Comprobaciones:
- Los 3 avisos de Hogar (11, 27, 53) salen en las cuatro entradas, ES y EN
- Una marca se lee como dato del negocio, nunca como «verificado»
- En la urgencia las preguntas son opcionales y no retrasan el envío; el 911 sigue primero (emergencia911)
- Belleza no pinta el aviso dos veces
- Capturas en teléfono y computadora

### 6. El buscador entiende el problema
**No sensible** · unas 1 h

Del problema a la subcategoría aunque nadie tenga el servicio ligado; palabras ES y EN en destape, plomería, electricidad, electrodomésticos y limpieza; lo peligroso va a la urgencia o al 911.

Archivos: `apps/web/lib/buscar.ts (entender, sugerirCatalogo)`, `apps/web/lib/buscar-platos.ts`, `apps/web/lib/busqueda-datos.json (por su generador)`, `packages/db/catalogo/hogar.json`, `packages/db/migrations (alias)`, `página y api de Buscar`

Comprobaciones:
- «se me tapó el fregadero», «gotea el techo», «no prende la luz», «no enfría la nevera», «cortar la grama» y sus frases en inglés llevan a su oficio
- Sin oferta: lo dice y ofrece el oficio, sin lista vacía
- «huele a gas», «chispas» y «humo» enseñan 911 y urgencia primero
- Otras categorías dan lo mismo que hoy (buscarEntiendeFaltas)
- La consulta usa índice y queda en el presupuesto de velocidad
- Nada apagado por el control de subcategoría sale por un alias

Cómo quedó: las palabras y las reglas viven en `packages/taxonomy/problemas-hogar.json` → `scripts/catalogo/generar-problemas.mjs` → migración 0754 (`search_problem_words`, `search_problems`); las lee `lib/buscar-problema.ts` en una consulta. No se tocaron los alias de las plantillas (solo cuentan con un servicio ligado). Manda el oficio solo si lo escrito no encuentra entero algo de otra categoría y con el catálogo de Hogar encendido; la línea del 911 sale siempre. Prueba: `hogar-buscar-problema`.

### 7. «No se puede hacer», con el técnico ya en la casa
**Sensible** · unas 0.75 h

Salida del negocio después de «Llegué»: motivo de una lista corta, qué se cobra según lo decidido, qué vuelve del depósito y aviso al cliente con «Pedirlo otra vez». Distinta de «No había nadie».

Archivos: `apps/web/lib/citas-flujo.ts`, `apps/web/lib/cita-cierre.ts`, `apps/web/lib/citas-salidas.ts`, `apps/web/app/panel/Citas.tsx`, `apps/web/app/(app)/cita/[num]/Estado.tsx`, `packages/db/migrations (aviso)`

Comprobaciones:
- Solo con la cita en «in» o «work», nunca antes de llegar
- Se cobra solo lo que el cliente ya había visto; el resto del depósito vuelve una sola vez
- Con un estimado aprobado o ya pagado no se cierra por esta vía sin resolver ese dinero
- Dos toques a la vez, o a la vez que el cliente cancela: un solo resultado
- El cliente ve el motivo y puede contestar por Ayuda
- No cuenta como «no llegó» de ninguno de los dos
- Queda en la auditoría y en Super Admin

De la revisión previa (comprobado en el código):
- Necesita su propio cierre: `cerrarCita` totaliza lo reservado, y el disparador de la sobra y `cita_en_persona` solo miran `status_detail = 'done'`. La base calcula la sobra y el resto en persona también para este detalle; el depósito aún retenido se cobra o se suelta antes; un estimado enviado sin respuesta pasa a `superseded`. Se amplía `citaCierraConTotal`.
- Antes de construir, este plan lleva una tabla de qué se cobra por cada forma (visita, visita gratis si lo arreglan, fijo, por hora, por medida, presupuesto, emergencia, gratis y plan), leída de lo copiado en la cita (`details.k` y lo reservado), nunca del servicio de hoy. Cada fila es una prueba.
- Un detalle nuevo se leería como «Terminada»: se decide y se prueba qué hace cada lector (panel, reseñas, Mis actividades, Ayuda, visita del plan y analítica). La Ayuda deja disputar el cobro.

### 8. Llevarlo al local (puede quedar fuera)
**Sensible** · unas 1.25 h

Servicios de Hogar que el cliente lleva (w='deja' explícito): una sola función «a domicilio» para toda la app, sin pedir casa, con pasos de recibido y listo para recoger.

Archivos: `apps/web/lib/visitas.ts`, `apps/web/lib/citas-salidas.ts`, `apps/web/lib/visitas-cambio.ts`, `apps/web/lib/ayuda-etapa.ts`, `apps/web/lib/citas-flujo.ts`, `apps/web/lib/oficios.ts`, `apps/web/app/panel/Citas.tsx`, `apps/web/app/panel/Oficios.tsx`, `apps/web/app/(app)/cita/[num]/Estado.tsx`, `apps/web/app/(app)/cita/[num]/AyudaCita.tsx`

Comprobaciones:
- Todo servicio de Hogar sin w='deja' se comporta igual que hoy, también los que tienen w='espera'
- Con «deja» no se pide ni se guarda la dirección del cliente y no hay filtro de zona
- No salen «va en camino», «llegué» ni «no había nadie»; sí recibido y listo
- Regla de cancelar y depósito, la de un taller
- Ninguna copia suelta de «rubro hogar = domicilio» (buscar la clase)
- Los textos nombran el aparato, no «tu carro»

De la revisión previa (comprobado en el código):
- `limpiarOficio` no guarda `w` en Hogar: tiene que conservar «deja». Prueba: guardar el precio dos veces y sigue siendo de mostrador. El «espera» que escribe el alta no convierte nada.

### 9. Mudanza con dos lugares (puede quedar fuera, entera)
**Sensible** · unas 2 h

Origen y destino, fecha, escaleras o elevador en cada lado e inventario corto de lista cerrada, tanto en «hasta 3» como al reservar por hora, fijo o visita. Usa las columnas del traslado sin mezclar su modo con Auto ni tocar la mudanza de Transporte.

Archivos: `apps/web/lib/solicitudes.ts`, `apps/web/lib/visitas.ts`, `apps/web/lib/lugar-auto.ts`, `apps/web/lib/catalogo-sub.ts`, `apps/web/app/(app)/n/[id]/presupuestos/Presupuestos.tsx`, `apps/web/app/(app)/n/[id]/visita/Visita.tsx`, `apps/web/app/panel/Solicitudes.tsx`, `packages/db/mapa-de-datos.json`, `packages/db/migrations (checks de 0499 y avisos)`, `guardianes/run.mjs (trasladoDosLugares, ampliar)`

Comprobaciones:
- Antes de confirmar, el negocio ve solo la zona de cada lugar; las dos direcciones, solo el elegido y con la cita confirmada
- El destino va en sus columnas, nunca dentro de form
- Solo cotiza quien cubre el origen; el destino puede estar fuera de la ciudad
- Los 11 servicios de Mudanzas piden los dos lugares, no solo los 5 de presupuesto
- Fecha pasada o imposible rechazada, también al mandar otra vez
- Borrar y exportar la cuenta cubre destino, inventario y escaleras
- traslado y traslado-ui de Auto en verde sin cambios
- Ningún texto dice «vehículo» o «carro»
- La mudanza de Transporte sigue igual

De la revisión previa (comprobado en el código):
- El destino pasa por `lugarCita`, que hoy solo se pide en los modos `pre` y `tr`: zona antes, exacto solo con la cita confirmada. El inventario es de claves cerradas y ninguna clave de `form` admite el texto de un lugar.
- El candado de la licencia (lo elegido 5) va en la pieza 2, no aquí.

### 10. Super Admin, ayuda y cierre
**Sensible** · unas 1.25 h

Filtros de Hogar en la cola de cotizaciones, editar opciones, sección, alias y aviso de una plantilla con motivo y auditoría, ayuda ES/EN, revisión de dos miradas, verificación única y capturas.

Archivos: `apps/web/lib/admin-cotizaciones.ts`, `apps/web/app/admin/CatalogoSub.tsx`, `apps/web/app/admin/acciones-catalogo-sub.ts`, `docs/ayuda`, `docs/mapas`, `docs/PROGRESS.md`, `docs/REVISION.md`

Comprobaciones:
- Cada acción exige el permiso del Catálogo, valida en el servidor y deja auditoría con motivo (catalogoPorSubcategoria)
- Del problema al oficio (pieza 6): ver y apagar una regla o una palabra en el Super Admin (`active` ya está en la base; hoy solo se cambia por migración)
- Una plantilla nunca guarda precio, tampoco en sus opciones
- Un rol de una ciudad ve solo su ciudad en el filtro de Hogar
- Los filtros de Auto siguen iguales
- Triángulo: cada función se ve en la página, el panel y Super Admin
- Pruebas nuevas también sobre base recién sembrada (limpia.sh)
- Ayuda ES/EN de cada función y hasta 5 capturas para el fundador, en teléfono y computadora

## Lo que hay hoy y cambia el plan (comprobado en el código)
- FALSO «39 plantillas por medida»: son 26 en packages/db/catalogo/hogar.json (kind «area», ninguna con attrs.u). Las 39 apariciones de 'area' en 0530 incluyen 13 listas `kinds` de perfiles.
- EXAGERADO «fallo de dinero: se cobran como pie²». Nacen a $0 y sell=false (lib/onb/alta-catalogo.ts, ponerFilas) y para venderse pasan por oficioGuardar, cuyo editor enseña la unidad. El riesgo real es que lo no declarado cae a pie² en silencio: app/panel/Oficios.tsx:148 y :151 (`u: a0.u ?? "pie2"`) y lib/oficios-texto.ts:21. Un limpiador de ductos «por salida» puede publicar «por pie²» sin notarlo.
- FALSO «el aviso ya llega al cliente en visita, pre-estimado, pieza y hasta 3». askServicio lo devuelve (lib/catalogo-sub.ts:193-260), pero solo lo pinta cita/Booking.tsx:312 (Belleza). PreguntasServicio (n/[id]/Oficios.tsx:426-445) pinta seguro y preguntas, no el aviso. Hogar tiene 3 avisos escritos (NEG-HOGAR-11, 27 y 53) que nadie ve.
- YA HECHO EN PARTE «las preguntas no llegan» (hogar-completa.md): visita/Visita.tsx:244 y preestimado/PreEstimado.tsx:150 las pintan, el servidor las guarda y el panel las muestra (app/panel/Solicitudes.tsx:104). Falta: «hasta 3» de Hogar (presupuestos/page.tsx solo llama askServicio en Auto), la urgencia, y que el cliente vea lo que contestó (pre/[num]/Solicitud.tsx:88-107 no lista form.resp; SolicitudAuto.tsx:95 sí). Todas son opcionales y exigen template_id + perfil + catalog_on.
- NO ES UN OLVIDO que las opciones no se copien: la cabecera de 0528 lo decidió («el cliente elegiría 4 cuartos pagando lo de uno»). La hoja del cliente ya pinta y exige opciones (n/[id]/Oficios.tsx:256-335) y calcularVisita ya las cobra. Falta escribirlas: ni acciones-oficios.ts:60-160 ni alta-catalogo.ts tocan svc_opts. Copiarlas a $0 y publicarlas sería el error que 0528 evitó.
- CIERTO y peor de lo dicho: candHogar (lib/solicitudes.ts:656-672) casa por `b.subcategory_ids && o.subs` y toma el primer «pres» por i.sort. A quien pide baño le puede cotizar el servicio de techo de otro negocio. Ordena por nombre, aunque ya calcula las millas.
- YA HECHO: el filtro de zona de «hasta 3» existe (ST_DWithin con service_radius_mi en candHogar; `ok=false` sale marcado y no se elige). Falta ordenar por cercanía y tratar la casa sin punto, que hoy vale ok=true. «Por zona» del plan es menos trabajo de lo que parece.
- YA HECHO: «otros» (solicitudVista) ya filtra por item_subcategoria y zona, con caída a las especialidades del negocio. Es la regla que candHogar debe copiar.
- Los rótulos sol_pq_* ya son genéricos («negocios», 0494:117-124), no de talleres. Lo cerrado a Auto son las cuentas: cuentaPq y abiertaDe (solicitudes.ts ~777-783) llevan rubro='auto' fijo.
- «El registro por categoría ya existe en buena parte» confunde el perfil del catálogo con el registro de solicitudes. Hoy es rubroDe (solicitudes.ts:650), más PQ_K, PRE_K y literales NEG-HOGAR / NEG-AUTO, con un comentario que dice que se queda así a propósito. El registro es S-6 (carril-servicios.md:130-138). H-2 pasa Auto y Hogar sin cambiar conducta y no abre el check de rubro a otra categoría.
- La cita de carril-servicios.md:133 a rubroDe en :600 está vieja: hoy es :650.
- CIERTO: no hay pie lineal, cuadro ni yarda. El check de plantillas (0535:61) y limpiarOficio (lib/oficios.ts ~150-200) solo admiten pie2, cuarto y salida. Solo 2 servicios dicen pie lineal en el nombre (Zócalos, 09 y 12) y están como «fijo».
- CIERTO: el traslado está cerrado a Auto en la base (service_requests_tr_chk, 0499:59; ask_check 0499:70-75) y no hay mudanza con dos lugares en Hogar. «Lo del traslado de Auto» se reutiliza en la idea y las columnas (tow_dest, dest_geom), no tal cual.
- CIERTO: Hogar siempre va a la casa (visitas.ts:84) y sugerirCatalogo (lib/buscar.ts:210) solo compara nombres de subcategoría y categoría.
- YA HECHO en la cola de Super Admin: cotizacionesAdmin trae `rubro` y filtra por modo (admin-cotizaciones.ts:14, :49). Lo que solo conoce Auto son los filtros por familia y subcategoría (leerFiltroCot: /^NEG-AUTO-…/).
- SIN COMPROBAR: nada se vio en pantalla ni se corrió prueba o guardián; las pruebas no se leyeron enteras; de citas-flujo.ts solo ~335-412. Los números con «~» son aproximados.

## Avisos para quien construye
- «No se puede hacer», con el técnico ya en la casa, está asignado a H-2 en hogar-1b.md:45 y ningún lector lo trajo. Hoy el negocio solo tiene «nadie» (noshow, el depósito se queda, citas-flujo.ts) o cerrar como hecha. hogar-completa.md §7 también manda a H-2 «secciones y marcas».
- Los negocios de ejemplo de Hogar no tienen servicios ligados: contenido.sql:325-365 liga y completa solo NEG-AUTO. En el sandbox casi no se verán preguntas, avisos, alias ni «mismo trabajo». Sin ampliar esa semilla a Hogar (sin precios en plantillas, solo is_demo), H-2 no se puede enseñar al fundador, y casar estricto dejaría un solo candidato.
- pedirPqHogar no guarda form.origen (el servicio que se pidió). Sin él no funcionan la regla de «una abierta por servicio», el trigger de subcategory_id (0512, hoy solo rubro auto) ni recalcular candidatos al mandar otra vez (hoy solo filtra negocio_se_fue). Las solicitudes viejas sin origen necesitan salida: caer al filtro actual.
- GUARDIANES QUE FIJAN TEXTO: llantaPorCantidad (run.mjs:4267) exige literal la línea TOPE_UNIDAD y el cuerpo de calcularVisita; una unidad nueva lo pone rojo y hay que ampliarlo en el mismo commit, con su «al revés». cotizaAutoSinLugar (:4180) exige literal service_requests_lugar_chk, y trasladoDosLugares (:3888) el texto de candAuto, pedirPqAuto, solicitudCliente y lugar-auto.ts: el registro no debe reescribir esas líneas.
- La unidad «salida» se lee «salida de aire / vent». A los 2 servicios de cableado de NEG-HOGAR-55 les preguntaría «¿CUÁNTAS SALIDAS DE AIRE?»; las luces empotradas (05 y 20) van por luz. Hace falta una cuarta clave, «punto» (toma o luz), además de las tres del plan.
- cantidadPregunta (oficios-texto.ts ~140) termina en «¿CUÁNTOS EJES?» para cualquier unidad que no conoce. En la base, details.n de Hogar ya admite 5 dígitos y no mira `u` (0587:62-65): operations no necesita migración.
- limpiarOficio borra svc_attrs.w de Hogar al guardar, y el alta escribe w='espera' por defecto en lo que no es a domicilio. «Se deja en el local» solo puede leerse de w='deja' explícito; «distinto de dom» convertiría en taller a negocios que van a la casa.
- «Hogar = a domicilio» está copiado en visitas.ts:84, citas-salidas.ts:45-46 (función y SQL), visitas-cambio.ts:35, ayuda-etapa.ts:17, panel/Citas.tsx:88 y :107, cita/[num]/Estado.tsx y AyudaCita.tsx:288. Además `recibido` rechaza rubro distinto de auto (citas-flujo.ts). Cambiar uno solo dejaría «va en camino» y «no había nadie» en una cita de mostrador.
- Callejón: en «hasta 3» de Hogar «solo dueños» se pinta (compatCasa) pero no bloquea ni lo revisa el servidor. Un inquilino recibe tres precios y la visita lo rechaza después.
- «Hasta 3» de Hogar exige foto siempre, aunque el perfil diga fotos opcionales (Mudanzas, 47).
- Un «hasta 3» vencido sin respuesta no avisa al cliente: vencerSolicitudes (solicitudes.ts:175-190) solo avisa mode='pre'. La lista «otros» usa PRE_K, que no incluye «pres»: no ofrece negocios que solo cotizan por visita.
- Mudanza a medias en dos sitios: 47 tiene 5 «pres», 3 por hora, 2 fijos y 1 visita. Los que no son «pres» se reservan directo y guardan solo la casa de salida. Dar destino solo a «hasta 3» deja mal los otros 6. Además Transporte ya tiene su mudanza que se cotiza (lib/viajes.ts, con retención y destino en texto).
- La mudanza choca con tr_chk y ask_check (0499) y con avisos y textos que dicen «vehículo» y «carro» (biz_tr, lugar-auto.ts). lugar_chk se cumple con home_id. Toda clave nueva de form (inventario, escaleras) debe entrar en mapa-de-datos.json:108 (lo que se quita al borrar la cuenta) y :556 (lo que se exporta).
- El problema del cliente apenas tiene palabras: 197 alias (189 distintos) y casi nada en plomería (02), destape (03), electricidad, electrodomésticos y limpieza. Un alias solo cuenta si un negocio activo tiene ese sugerido ligado y con precio: «se me tapó el fregadero» sin oferta ligada no da nada. Gas, chispas o humo deben llevar a la urgencia o al 911, no a una lista.
- El panel dice «Para cambiar estas opciones, escríbenos» (app/panel/Oficios.tsx:235): se quita con el editor. acciones-servicios.ts:52-73 (3 grupos, peorCombinacion, gratisCobra) y Servicios.tsx:371+ ya hacen lo que falta y se reutilizan.
- Orden y migraciones: PROGRESS.md:12 pone antes de H-2 el plazo del negocio, que toca los mismos plazos de solicitudes.ts; empezar antes choca (CF). Los rangos 0570-0599 de esta rama están agotados y 0600-0689 y 0720-0749 reservados: H-2 necesita rango propio.
- BASE DE LAS HORAS: H-1b hizo 7 piezas entre 07:39 y 12:23 UTC del 23 dic según sus commits, de 17 a 60 min cada una, frente a 4-5 h planeadas. Con ese ritmo H-2 completo suma 11,5 h (el plan dice 11-14) y sin las piezas 8 y 9, 8,25 h. Es hora de trabajo de los modelos hasta cerrar aquí; la espera del CI y el turno de subida van aparte.
- SE PUEDEN DEJAR FUERA sin nada a medias: la 8 (hoy nada promete dejar algo en el local) y la 9 entera (la mudanza queda como hoy; nunca partirla). De la 5, las marcas. De la 10, editar opciones y alias en Super Admin, solo si se dice que por ahora salen por migración. NO se pueden dejar fuera: 1 y 2 juntas, 3, 4, el aviso de la 5, la 6 y la 7. La 8 y la 9 están en el plan aprobado: quitarlas lo decide el fundador.
