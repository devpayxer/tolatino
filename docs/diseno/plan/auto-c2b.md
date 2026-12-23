# Auto · C-2b completo: llantas por medida y cantidad, traslado de vehículos y flotas (plan del 20 dic, revisado por otro modelo)

> Decisión CT (20 dic): **se hace completo**. Este plan lo escribió un modelo contra el código real (commit 02df558c) y otro lo revisó antes de
> construir; los 14 cambios de la revisión están al final y MANDAN donde difieran del texto. Comparado (regla 4): Discount Tire, Costco Tire y
> Tire Rack; uShip y Montway; YourMechanic Fleet y Fleetio. Mapas: `docs/mapas/`.

## Primera parte (construida el 20 dic; sube con su verificación)
- **Cantidad en los servicios «por llanta», «por sensor» y «por eje»:** una regla (`unidadDe`), `calcularVisita` valida la cantidad adentro y cobra
  (precio + opciones) × cantidad con los extras una vez; depósito sobre ese total; la cita, el panel y el Super Admin la muestran. Guardián
  `llantaPorCantidad`.
- **Migración 0496:** las plantillas de las subcategorías que se cotizan piden ciudades, no direcciones; la dirección se pide por la puerta del lugar.
- **Panel:** «Respondidas» de 5 en 5; los avisos de validación salen al intentar mandar.
- **Cuenta del usuario (mandato D):** «Mis cotizaciones».

## Segunda parte (el mandato siguiente, en sesión nueva: llantas por medida, traslado y flotas)
Lo que sigue es el plan revisado. De su parte «1 · LLANTAS» ya está hecha la cantidad; queda la medida, «precio según la medida» y «Preguntar precio».
**Números de migración:** la primera parte ocupó 0496 (plantillas sin dirección) y 0497 (catálogo de Auto versión 2). Donde este plan dice
«0496» y «0497» para la segunda parte, léase **0498** y **0499**.

REGLAS QUE SE QUEDAN
- El servidor calcula todo el dinero; la pantalla solo muestra lo que devuelve calcularVisita (la misma función al mostrar y al enviar).
- La cotización y la pieza de Auto siguen «al taller»: service_requests_auto_al_taller_chk NO cambia y cotizaAutoSinLugar no se toca.
- El lugar entra solo por lib/lugar-auto.ts (lugarDe / lugarCita / lugarMio). Lo exacto lo ve solo el negocio con la cita confirmada, nunca la vista de solo lectura.
- Topes de C-2a (sol_pq_n ≤ 3, sol_pq_abiertas, sol_pq_dia, sol_pq_max_neg), candado «pq:», una abierta por servicio y el índice de clave valen igual para lo nuevo.

1 · LLANTAS (13, y cualquier servicio «por goma»)
Hoy: «por llanta» = svc_kind 'goma' (oficios.ts:15) o svc_attrs.per 'goma' en fijo/desde/goma (oficios.ts:21,145); también existe per 'eje' y 'sensor'. calcularVisita (visitas.ts:35) ignora per: cobra 1 llanta, el depósito (visitas.ts:173, depositoDe oficios-publico.ts:104) va sobre 1 y la línea sale con qty 1 (visitas.ts:225).
- Regla única en lib/oficios-texto.ts (sin server-only): unidadDe(s) = 'goma' si k='goma' sin per o per='goma'; 'sensor' y 'eje' si per lo dice; null si no. Topes: goma 1-6, sensor 1-6, eje 1-3.
- PedidoVisita gana n (cantidad) y medida. calcularVisita: (precio + opciones) × n + extras una vez; la duración NO se multiplica (la pone el negocio para el trabajo). Sin unidad, n tiene que ser 1 (si no, rechazo).
- enviarVisita: valida n en el servidor; la medida se normaliza a NNN/NNRNN (acepta «P225/65R17», «225 65 17») y pasa el mismo regex de la base (user_vehicles_tire_size_check); «No la sé» vale (el precio de estos servicios no depende de la medida). Si hay vehículo, actualiza user_vehicles.tire_size de SU vehículo dentro de la transacción (where id and user_id). details: n y medida. Línea: qty n, precio unitario, total unidad × n. El depósito sale de depositoDe sobre el total (sin cambiar depositoDe).
- Panel, cliente y admin ven «4 llantas · 225/65R17» en la cita (citas-panel.ts:117 y su vista).
- Llantas nuevas o usadas (plantillas llantas_nuevas_instaladas y llantas_usadas_instaladas): atributo nuevo svc_attrs.pm («precio según la medida»). Un servicio pm no se reserva directo: la ficha ofrece «Preguntar precio» (y, si el negocio tiene Tienda con gomas, «Ver las de tu medida», que ya filtra por items.attrs.size en Tienda.tsx:43).
- «Preguntar precio» = el motor pz de C-2a con forma de llanta: medida (obligatoria, normalizada), cantidad 1-6, preferencia nueva / usada / cualquiera; el servidor escribe la pieza «Llanta 225/65R17» (para la abierta por pieza y NOMBRE_LINEA). Candidatos: negocios con un servicio pm vivo de la misma subcategoría (CAND_ORIGEN y CAND_SERVICIO ganan la variante 'llanta', solicitudes.ts:591). La respuesta es el precio POR LLANTA instalada (formaPz igual; tope por unidad). apartarPieza (apartados.ts:259) crea la línea con qty = n de la solicitud (lo lee el servidor) y total = precio × n. Se paga en caja.
- Qué se reusa tal cual: motor pz, piezaVigente, apartados, Tienda. Qué NO entra: catálogo de llantas por marca y modelo, «medida que le queda a tu carro» por año, marca y modelo (sin base de datos de medidas), pago en línea de las llantas, medidas LT y de flotación (el regex de la base no las admite: a DESPUES).

2 · TRASLADO DE VEHÍCULOS (39)
Hoy: las 10 plantillas del 39 son cotiza con w='dom' y van por el pq «al taller» sin lugar; la plantilla traslado_local pregunta «¿Dónde se recoge y a dónde se lleva?» y la dirección se pide ahora por la puerta del lugar.
- Decisión: modo nuevo 'tr' (número Q-, rubro auto) que corre dentro de pedirPqAuto (solicitudes.ts:743), con el mismo candado. El origen va en address_text/address_ref/address_geom (lugar_chk ya lo exige mientras está abierta). El destino va en tow_dest (texto: ya tiene la regla de quién lo ve, la puerta única y el borrado) más una columna nueva dest_geom.
- Origen: lugarDe(c, userId, entrada, negocio-de-la-ficha). Destino: lugarDe sin negocio (puede ser otro estado). Candidatos: los de candAuto, más que el ORIGEN quede dentro de la zona del transportista (ST_DWithin como candEm), ordenados por cercanía al origen.
- Formulario: dos veces «Dónde está tu carro» (recoger / entregar), fecha deseada (hoy a +90 días), «¿Enciende?» y «¿Rueda?» (form.enc, form.rueda), vehículo (el perfil lo pide) y nota. Abierto o cerrado sale del servicio elegido.
- Antes de ser elegido, el transportista ve: la zona aproximada del origen (ZONA_GRADOS, ~500 m) y las millas hasta ella; la zona aproximada del destino; y las millas del recorrido origen a destino «en línea recta» (sin servicio de rutas). Nunca la dirección ni la referencia. lugarCita (lugar-auto.ts:98) gana destZona y ruta, y da tow_dest y dest_geom exactos solo con ok.
- Al elegir: usarPre devuelve también el destino; enviarVisita guarda origen en address_* y destino en tow_dest + dest_geom de la cita (franja de 2 h para recoger). ligarCita, vencer, solicitudCliente «mandar otra vez», la lista de respondidas, fotos-privadas y admin-cotizaciones pasan de mode in ('pq','pz') a la lista común MODOS_AUTO = ('pq','pz','tr') (hoy son 37 menciones en 9 archivos).
- Respuesta del transportista: la del pq (rango o «hay que verlo»; con rango igual arriba y abajo es precio exacto, como Montway). Sin precio por milla (decisión 5 de C-2).
- NO entra: rastreo en vivo del camión, inspección con fotos al recoger y entregar (Bill of Lading), traslado de varios vehículos en una solicitud, pago en línea.

3 · FLOTAS (30)
Hoy: perfil 30 ask.veh 'opt', así que se liga el carro personal (suyo, solicitudes.ts:52) y candAuto filtra por su clase. Las preguntas de las plantillas piden cantidad y tipo en texto libre.
- El perfil 30 pasa a ask.veh 'no' y gana ask.pq 'flota'. El formulario lleva form.flota = { n 1-200, tipos (las clases del vehículo: c, s, v, m, d; al menos 1), cada: una | sem | mes | tri | sem6 } validado en el servidor. Candidatos: los que atienden TODAS las clases marcadas (category_attrs.veh, con v contado como s).
- Se quitan las preguntas de plantilla que repiten eso o piden un lugar («¿Dónde están los vehículos?»). El servicio a domicilio pide el lugar al reservar, como hoy.
- NO entra: cuentas de empresa, varios usuarios, facturación, crédito o net-30, inventario de la flota, recordatorios por millas.

MIGRACIONES
- 0496_auto_c2b.sql (Opus): service_requests_mode_check admite 'tr'. tr_chk: tr ⇒ rubro auto, número Q- y tow_dest con dest_geom. dest_geom geography(Point) en service_requests y operations, con su regla de pares (dest_geom ⇒ tow_dest). La regla de ask de subcategory_profiles admite la llave 'pq' ∈ {flota, traslado}. Perfiles: 30 (veh no, pq flota) y 39 (pq traslado). Plantillas: se quitan las preguntas de lugar de 39 y 30; pm=true en las dos de llantas y en los items vivos que nacieron de ellas. request_targets_forma trata 'tr' como pq. Check en operations: details->>'n' entre 1 y 6 si existe.
- 0497_tr_idx.sql (CONCURRENTLY, como la 0492): índice parcial de service_requests (city_id, created_at) where mode = 'tr' and status in ('sent','answered'), para la moderación por ciudad.
- mapa-de-datos.json: dest_geom → null en las dos tablas; form «quita:» + medida; details «quita:» + medida. tow_dest ya se anula.

PIEZAS, EN SERIE PORQUE TOCAN EL MISMO MOTOR
1 Base 0496/0497 y mapa (Opus). Prueba: los checks aceptan y rechazan; el borrado de cuenta anula dest_geom y medida.
2 Llantas: cálculo y cita (Opus): oficios-texto.ts unidadDe, visitas.ts, oficios-publico.ts (normalizar la medida), citas-panel.ts. Prueba: 4 × $25 = $100; depósito sobre $100; n=7 y n=2 sin unidad se rechazan; la medida se guarda en SU vehículo y no en el de otro.
3 Llantas: precio por medida (Opus): solicitudes-comun.ts admiteLlanta, solicitudes.ts (variante 'llanta' de pz), apartados.ts (qty de la solicitud). Prueba: la línea queda precio × n; el cliente no puede mandar precio ni cantidad al apartar.
4 Traslado (Opus): solicitudes.ts (tr en pedirPqAuto y candAuto, MODOS_AUTO), lugar-auto.ts, visitas.ts (insert de tow_dest y dest_geom), usarPre. Prueba: un candidato ve zona y millas y nunca texto ni punto; el elegido con cita confirmada ve los dos lugares; un origen fuera de su zona no lo hace candidato.
5 Flotas (Sonnet, sigue el patrón de 4): form.flota y el filtro por clases. Prueba: tipos fuera de la lista o n=0 se rechazan.
6 Pantallas del cliente (Sonnet): Booking con cantidad y medida («No la sé» y dónde se lee en la llanta), «Preguntar precio» de llantas, formulario de traslado (dos selectores del lugar de C-1, fecha, enciende y rueda), formulario de flota; la comparación muestra las millas del recorrido. Solo packages/ui, ES/EN, capturas de teléfono y escritorio.
7 Panel (Sonnet): cita con cantidad y medida; responder traslado (zona de origen y destino, millas, fecha, si rueda) y flota; precio por llanta en la respuesta de llanta; chip «El precio depende de la medida» (pm) en Oficios.tsx.
8 Super Admin (Sonnet): moderación con tr (solo zona), perfiles con ask.pq a la vista en CatalogoSub.
9 Ayuda (docs/ayuda: llantas, traslado, flotas), guardianes con su «al revés», una ronda de revisión por otro modelo de 1-4, verificación completa y UNA subida.

GUARDIANES
- Nacen: llantaPorCantidad (dinero: n solo con unidad y dentro de sus topes, el total sale de calcularVisita, depósito sobre el total, línea con qty × unidad, la medida solo al vehículo propio) y trasladoDosLugares (datos personales: origen con negocio y destino sin negocio por lugarDe, el origen dentro de la zona del candidato, nadie ve dest_geom ni tow_dest sin ok, el borrado los anula).
- Se endurecen, en el mismo commit que su código y con su «al revés»: lugarDelCarro (dest_geom entra en la puerta única y en el borrado; nuevo texto del insert de la cita), pqTopesYUnaAbierta (el tope del negocio cuenta 'tr'), piezaRespuestaForma (la línea toma qty de la solicitud y el precio de la respuesta) y purgaDentroDeJson (medida).
- No se toca: cotizaAutoSinLugar.

TRES PUNTAS
Ficha y cliente: piezas 6 y 2. Panel: pieza 7. Super Admin: pieza 8 más los topes e interruptor de Configuración que ya existen (sol_pq_auto apaga cotizar, traslado y flotas; sol_pz apaga piezas y llantas).

COSTO
2.5 a 3 días (el resumen viejo decía 1-1.5: el modo tr y los guardianes que hay que reescribir lo suben). Unos 25-30 % de los tokens de la semana. Opus en 1-4 más la revisión, Sonnet en 5-8.

## Los 14 cambios de la revisión (mandan sobre el texto de arriba)
1. Escribir tr_chk así: (mode <> 'tr') or (rubro = 'auto' and number ~ '^Q-' and (status not in ('sent','answered') or (tow_dest is not null and dest_geom is not null))). Que lugarDelCarro (7) vigile también esa condición. La prueba del borrado debe cubrir una tr en 'sent', en 'answered' y en 'used'.
2. Para tr (y para destZona y ruta), exigir r.status in ('sent','answered') y t.status in ('sent','rng','see'), o ser el accepted_business_id. Si no, null. Añadir ese filtro al guardián con su «al revés»: un destino 'closed' o una solicitud 'used' o 'cancelled' no devuelve zona. Decir en el plan que el elegido, al terminar su cita, conserva solo la zona del origen y nada del destino.
3. calcularVisita devuelve null si n no es un entero dentro del tope de unidadDe(s) (o si es distinto de 1 sin unidad). Tipar n en PedidoVisita como number. En enviarVisita y horasVisita, n sale de Number() con Math.trunc, nunca del objeto crudo. Prueba: n='4', 4.5, NaN, 0 y 7 por horasVisita y por enviarVisita. Con warr, n=1 forzado o rechazar warr en servicios con unidad.
4. preparar() rechaza s.a?.pm (con el mensaje 'Pregunta el precio primero'). Excepción: una cita con pre-estimado o presupuesto ligado de ese mismo servicio (usarPre). Añadir pm a ATTRS, a oficios.ts:21 y a su validación. Añadir al guardián llantaPorCantidad: 'un servicio pm no entra por enviarVisita sin pre'.
5. En 0496, ampliar tow_dest_chk a 160 en las dos tablas (ALTER; compatible con la app vieja). Alternativa: recortar el destino a 120 en el servidor con la misma limpieza que usa lugarDe. Prueba con calle de 120 y zip.
6. Añadir en la pieza 4 la lista de estos 9 sitios con su caso. Claves de aviso nuevas biz_tr y tr_resp (ES/EN). Plazo de tr = sol_pq_h. Pedir lugarCita para tr en :472. Guardián: ningún literal 'pq' fuera de MODOS_AUTO en solicitudes.ts, con su «al revés».
7. candidatosPq recibe la entrada de lugar del origen (EntradaLugar), la resuelve con lugarDe sin negocio y filtra o marca 'ok:false' a quien no cubre ese punto, como candHogar marca la casa. Ordenar y mostrar millas desde ese origen, calculadas en el servidor. Decir qué pasa con un negocio sin geo_publico: no candidato y razón visible al Super Admin. Prueba: lista y envío coinciden.
8. Cada pieza (2, 3, 4) lleva en su mismo commit el endurecimiento del guardián que toca, con su «al revés»: pieza 2 = garantiaSinCargo, reservaPorServicio y llantaPorCantidad; pieza 3 = piezaRespuestaForma; pieza 4 = lugarDelCarro, pqTopes y trasladoDosLugares. La pieza 9 solo hace la ronda de revisión y la verificación completa. Añadir garantiaSinCargo y reservaPorServicio a la lista de guardianes que se endurecen.
9. Con un pre de modo tr, el origen y el destino salen solo de la solicitud (se ignora f.lugar) y la pantalla de reserva los muestra sin editar. Cambiar el origen = pedir otra solicitud. Prueba: f.lugar distinto con pre tr se ignora.
10. Pieza 2 y pieza 8: mostrar '4 llantas · 225/65R17' también en citas.ts (cliente) y admin-tx. Extender lugarMio con destino (lectura de tow_dest y dest_geom solo del dueño). En mapa-de-datos añadir dest_geom a 'no' y a la regla de borrado de las dos tablas, y añadir dest_geom al arreglo de columnas del guardián lugarDelCarro (7).
11. Orden: desplegar primero el código (ignora lo desconocido) y después la migración que enciende pm y cambia las preguntas. Cambiar las preguntas dejando las posiciones (reemplazar por vacías o mover al final) o aceptar el desfase solo por una ventana corta y decirlo en REVISION. CHECK nuevos en dos pasos (NOT VALID, luego VALIDATE). 0497 debe reemplazar cola_cot por una versión con tr (CONCURRENTLY, archivo propio), no sumar otro índice. Todo con if not exists.
12. candAuto recibe las clases de form.flota (nuevo parámetro) y se usa igual al pedir y al mandar otra vez. Decidir y escribir qué pasa con diag y fijo del 30: o se conserva veh 'opt' para ellos, o se acepta que no llevan vehículo. Añadir una prueba: 'mandar otra vez' respeta las clases.
13. En el formulario tr, aviso visible 'No escribas direcciones aquí: ya van aparte y el transportista las ve al confirmar'. Opcional: rechazar en tr una nota con patrón de calle y número. Documentarlo en docs/ayuda.
14. Quitar de 0496 el cambio a request_targets_forma. Medir antes de construir una muestra de 10 direcciones fuera de PA con dir_resolver contra la base de pruebas con geo cargada, y fijar la decisión: si no resuelve, el destino admite solo ciudad y estado con pin, o el traslado queda limitado a lo que resuelve la base.

## Lo que se verifica antes de construir (de la revisión)
- Que `dir_resolver` y `geo_zips` resuelvan destinos fuera de Pensilvania (10 direcciones de muestra con la base de pruebas con geo cargada); si no,
  el destino del traslado admite ciudad y estado con pin.
