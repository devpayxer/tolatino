# Cliente nuevo, sección 3 · pagar, pedido, citas y reservas, Mi cuenta y avisos: lista de funciones de hoy, marcada

Regla LV: diseño nuevo con las mismas funciones. `[x]` = está en la pantalla nueva y hace lo mismo. `[~]` = está, con otra forma o en otro sitio; se dice cuál.
`[ ]` = falta; lo decide el fundador. Todo va detrás de `cliente.limpio`, apagado. Rutas bajo `apps/web/app/(app)/`. Marcado leyendo el código; lo visto en pantalla está en las capturas.
Comparado (BU), como dice el plan: DoorDash y Uber Eats (pagar y pedido), Fresha y Airbnb (cuenta).
- [x] P-01 · Sin sesión: va a /entrar?volver=/pedido/{num} · !u
- [x] P-02 · 404 si el pedido no existe o no es suyo · !p0
- [x] P-03 · Refresco cada 20 s del pedido · status pending sin sinRespuesta, o confirmed
- [x] P-04 · Al abrir sube al inicio · siempre
- [x] P-05 · Hoja para activar avisos del teléfono (una vez, a 1.2 s) · en las 3 variantes de pantalla (MomentoAvisos); solo teléfono/app
- [x] P-06 · Franja «Estamos revisando tu pago. Te contestamos antes de {hora}» · revisionDeSuPago
- [x] P-07 · Franja «{negocio} no está recibiendo nada nuevo» (texto según aceptado y si puede cancelar/pedir ayuda) · franjaSeFue
- [x] P-08 · Tarjeta «Elige otra tarjeta» con monto y motivo · pago.estado failed + confirmed + faltaTarjeta>0 + cobro no apagado
- [x] P-09 · Elegir tarjeta / «Cambiar» / «Pagar {monto}» · dentro de la anterior
- [x] P-10 · Error de cobro dentro de la tarjeta · respuesta no ok
- [x] P-11 · «Listo: {monto} en tu {tarjeta}. Tu pedido sigue.» · pago con otra ok
- [x] P-12 · Hoja «Método de pago»: tarjetas, predeterminada, «rechazada», «Usar {tarjeta}», Escape/X cierran · al elegir/cambiar tarjeta
- [x] P-13 · Formulario agregar tarjeta (número, MM/AA, CVC, CP, nombre, Guardar para la próxima, «Falta: …», nota sandbox, Reintentar si Stripe falla) · paso add; campos Stripe o simulador
- [x] P-14 · Hoja 3-D Secure «Tu banco pide confirmar»: Confirmar con mi banco / No fui yo (simulador) / «La verificación terminó» · respuesta con verificar; móvil hoja, escritorio ventana
- [x] P-15 · Bloque «TU CÓDIGO PARA RECOGER» (sobre la pantalla normal) · codigo: venta con fecha, o encargo/semana/parada sin delivery
- [x] P-16 · Teléfono: barra fija con X (va a /n/{negocio}), nombre del negocio y «PEDIDO #» · lg:hidden
- [~] P-17 · Escritorio: «Volver a {negocio}» + número; columna derecha fija con líneas y botones · lg: computadora: flecha y «Pedido #»; lo que pediste y los botones, en la columna derecha
- [x] P-18 · Contenedor de la pantalla · variante normal
- [x] P-19 · Héroe: icono, rótulo, título y subtítulo del estado; dato de hora y chip de dinero · siempre
- [x] P-20 · Estado pending/sent: «GRACIAS POR TU PEDIDO» · «Pedido enviado» + plazo de respuesta («lo confirma en unos minutos» si no hay plazo) · st=0
- [~] P-21 · Estado accepted (recoger): «Pedido aceptado» · «La cocina ya lo tiene» · stage accepted, no delivery: el rótulo y los pasos son los del dibujo
- [x] P-22 · Estado preparing: «En la cocina» + «Estará listo a las {hora}» · stage preparing
- [x] P-23 · Estado ready: «Listo para recoger» + dirección (o «se ve al confirmar») + nota de recogida / número · stage ready
- [x] P-24 · Estado picked_up/done: «LISTO» · «Recogido · Buen provecho» · fin
- [x] P-25 · Delivery preparing: «Preparando tu pedido» (+ hora de salida) · dl, accepted/preparing/ready
- [x] P-26 · Delivery on_the_way: «En camino» (DoorDash + nombre / app externa / repartidor llegó / en la puerta o en la mano) · dl stage on_the_way
- [x] P-27 · Delivery delivered: «Entregado» · dl fin
- [x] P-28 · Encargo/apertura/semana/parada: textos propios (Esperando respuesta con hasta cuándo contesta, Encargo aceptado, Preparando tu encargo, Listo, Recogido; «POR ENCARGO»/«PARA OTRO DÍA») · p.encargo
- [x] P-29 · Encargo con entrega: «Va en camino», «Entregado», «Tu encargo está listo» · E.entrega
- [x] P-30 · Encargo sin salir pasada la franja: «PASÓ LA FRANJA · Todavía no ha salido» · E.noSalio y abierto
- [x] P-31 · Línea «guarda»: hasta cuándo le guardan el pedido listo · confirmed, ready, no delivery, abierto
- [x] P-32 · «El negocio pidió {N} minutos más» · masMin>0, abierto, no ready/on_the_way
- [x] P-33 · Dato grande: LISTO A LAS / LISTO DESDE LAS / LLEGA / PARA EL / ERA PARA / AHORA PARA / RECOGIDO / ENTREGADO / CANCELADO A LAS · según estado
- [~] P-34 · Chip de dinero: cobro pendiente, retenido (se cobra al aceptar / sin soltar), pagado, no se pudo cobrar, liberado, devuelto, pagado y devuelto, sin cobro, efectivo al recibir, en el local · p.pago / estado: el dinero va como frase bajo el total («Cobrado a tu Visa 4242: …»)
- [x] P-35 · Cerrado sin respuesta (expired/sinRespuesta): «SIN RESPUESTA · No contestaron a tiempo» + qué pasó con el dinero · cerrado
- [x] P-36 · Rechazado (declined): «No pudieron tomar tu pedido/encargo» + motivo del negocio · declined
- [x] P-37 · Cancelado: «Pedido cancelado» + quién/motivo + dinero (retención, cobrado, devuelto, nada) · cancelled
- [x] P-38 · Encargo con tarjeta rechazada: «No se pudo cobrar tu tarjeta», hacerlo otra vez · E.sinCobro
- [x] P-39 · Encargo no entregado: nota de que envío y propina no se devuelven · noEntregado enc_nadie
- [x] P-40 · Cierre por el equipo o negocio (no lo canceló la persona): motivo y dinero; «Tu pedido no se entregó» · cierreDelCliente
- [x] P-41 · Cierre por tarde o no recogido: «Nadie lo recogió» / «Se canceló solo»/«Lo cancelaste» · cierre.tarde
- [x] P-42 · DoorDash falló: «DoorDash no pudo entregarlo» (sin seguimiento de pasos) · drive.fase fallo
- [x] P-43 · Cambio propuesto por alergia: «TE TOCA DECIDIR · El negocio propone un cambio» · alergia ajuste + pending
- [x] P-44 · Venció el plazo para aprobar el cambio · ajuste + cancelled por system
- [x] P-45 · Héroe «VA TARDE» / «El negocio propone otra hora» / «Tu pedido tiene otra hora» (incluye esperando a DoorDash) · tarde (confirmed)
- [x] P-46 · «QUÉ PUEDES HACER»: Seguir esperando / Me sirve / Cancelar (y devolución), con plazos (desde cuándo, se cancela solo) y qué vuelve · tarde y abierto; data-tarde=propone, acepto, puede, espera
- [x] P-47 · Confirmación en línea «¿Cancelar el pedido?» Sí, cancelar / No, volver; error en alerta · al tocar Cancelar en tarde
- [x] P-48 · Aviso «No estaba listo» → /pedido/{num}/ayuda?de=compa (cerrado como no recogido, 7 días) · cierre no_recogido y ayuda.puede
- [x] P-49 · Aviso «No estaba listo» (dice que está listo / venta con fecha) · ayuda.soloNoListo
- [x] P-50 · Aviso «No me llegó» (lleva mucho en camino) · ayuda.soloNoLlego, no encargo (o apertura)
- [x] P-51 · Aviso «Pedir ayuda» si no está de acuerdo con que nadie lo recibió · enc_nadie y ayuda.puede
- [x] P-52 · Alcohol: «Ten tu identificación a la mano» / en camino · alc fase recoger/camino, abierto
- [x] P-53 · Alcohol no entregado: héroe EN PROCESO/DEVUELTO con monto y línea de tiempo (vertical móvil, horizontal escritorio) · alc fase vuelta/devuelto
- [~] P-54 · Línea de tiempo (OrderTracker) recoger 5 pasos / delivery 4 / encargo, con hora real de cada etapa; vertical móvil, horizontal escritorio · no cerrado, no fallo, no alcohol devuelto: pasos con barra; la hora real bajo cada uno
- [x] P-55 · Mapa en vivo del repartidor (SSE /api/ruta/vivo, reintenta 10 s; refresca al terminar) · delivery confirmed, servidor permite
- [x] P-56 · Mapa: esperando primera posición / EN VIVO / «ÚLTIMA POSICIÓN hace N» (señal perdida) · v.pos
- [x] P-57 · «Este pedido ya había entrado… no lleva tu petición de alergia» · ?alergia=no y en curso
- [x] P-58 · «TU PETICIÓN DE ALERGIA»: alérgenos, nota, estado; borrada · peticion de alergia
- [x] P-59 · Aprobar el cambio / No, cancelar (→ /cancelar), con «Decide antes de las»; error · ajuste + pending
- [x] P-60 · «ENTREGA» / «ERA PARA ENTREGAR EN»: calle, apto, puerta o en mano, nota de entrega, nota del pedido · delivery
- [x] P-61 · Franja «Llega {para}. Se entrega en la mano.» · E.entrega abierto
- [x] P-62 · «TU CÓDIGO PARA RECIBIR» · rep9n.codigo y repartidor, abierto
- [x] P-63 · «TU REPARTIDOR TE ESCRIBIÓ» (mensajes) · rep9n.mensajes
- [x] P-64 · Botón «Ver la foto de la entrega» (pestaña nueva) · rep9n.foto
- [x] P-65 · «LO LLEVA DOORDASH»: quién, vehículo, hora de llegada, nota sin teléfono, foto al entregar · drive abierto
- [x] P-66 · «Seguir en el mapa» / «Seguir en {app}» (enlace externo) · ENT.seguimiento, abierto, no fin
- [x] P-67 · Cerrado sin delivery: solo «TU NOTA» · cerrado y nota
- [x] P-68 · «RECOGES EN»: dirección / zona / se ve al confirmar, nota de recogida, nota propia · recoger abierto
- [x] P-69 · «LO QUE PEDISTE PERSONALIZADO» con textos y fotos (abren en pestaña) · encargo.personal
- [x] P-70 · Resumen «Tu pedido»: nº artículos, líneas con detalle y precio, Subtotal, Envío/Gratis, Propina, Cupón, impuesto, Total · siempre
- [x] P-71 · Cargo de servicio con ⓘ que abre la explicación · p.servicio
- [~] P-72 · Cargo por pedido pequeño con ⓘ · p.pequeno: el ? abre la misma explicación
- [x] P-73 · «Escribir al negocio» → /cuenta/mensajes/{negocio}?op={num} · no fin
- [x] P-74 · «Llamar al repartidor» (teléfono de To'Latino + PIN) y error · llamarRep y sin chat
- [x] P-75 · «Llamar» + «Chat» con el repartidor: hilo, frases rápidas, 160 letras, Enviar, Cerrar chat, refresco cada 8 s, «La entrega ya no está activa» · chatRep != null
- [x] P-76 · «Llamar al negocio» (tel:) · negocio.telefono
- [x] P-77 · «Escribir una reseña» → /n/{negocio}/resena?pedido= · status done
- [x] P-78 · «Ayuda con el pedido» → /ayuda · sin solicitud y ayuda.puede
- [x] P-79 · Solicitud enviada («{negocio} responde antes del {hora}») · a.status open
- [x] P-80 · «{negocio} respondió» con su respuesta y «¿No se arregló? Pedir que To'Latino lo revise» · answered
- [x] P-81 · «To'Latino está revisando tu solicitud» (porque pidió, o no respondió en N h) · escalated
- [x] P-82 · «Solicitud resuelta por To'Latino» + resolución · resolved
- [x] P-83 · Número de solicitud, motivo, platos y «Ver tu foto» · hay solicitud; foto si la subió
- [x] P-84 · «¿No llegó o algo vino mal? Pide ayuda aquí…» (7 días) · venta con fecha, antes de poder pedir
- [x] P-85 · «Volver a pedir» (llena el carrito; semana → /semana/{id}; fogon → menú; encargo abre su hoja); error sin conexión · fin o cerrado
- [x] P-86 · «Cancelar pedido/encargo» → /cancelar + «sin costo hasta que lo acepten / hasta {hora}» · cancelaPedido(p)
- [x] P-87 · «La preparación ya empezó: para cancelarlo, habla con el negocio» · encargo sin cancelar, abierto
- [x] P-88 · Pantalla «confirmado para recoger» · fog, no delivery, confirmed, accepted/preparing o ready hoy, sin tarde ni ayuda (pedido/[num]/FogonListo.tsx:40-45; pedido/[num]/limpio/Fecha.tsx:32)
- [~] P-89 · «CONFIRMADO» + fecha/hora, dónde, «Cómo llegar» (mapa del teléfono) · no es el día (pedido/[num]/FogonListo.tsx:42-43; pedido/[num]/limpio/Fecha.tsx:38,45-46) («Pedido confirmado» + «Lo recoges: {cuándo}»; suma mini mapa)
- [~] P-90 · Día de recoger: «HOY RECOGES», hora grande, código grande, «RECOGES EN», guarda; barra fija «Cómo llegar» · hoy && codigo (pedido/[num]/FogonListo.tsx:42-43; pedido/[num]/limpio/Fecha.tsx:41,45-46) («Hoy recoges a las H», sin la fecha; «Cómo llegar» en la fila del lugar, sin barra fija)
- [~] P-91 · Volver (móvil → /cuenta/pedidos; escritorio → /n/{id}), número y negocio · siempre (pedido/[num]/FogonListo.tsx:45; pedido/[num]/limpio/Fecha.tsx:36,56) (volver va a /cuenta/pedidos también en computadora (antes /n/{id}); «Pedido #N», negocio en la columna)
- [~] P-92 · Resumen de líneas y cargos · siempre (pedido/[num]/limpio/Cuenta.tsx:10-20; pedido/[num]/limpio/Fecha.tsx:56) (montos con .00; suma envío, propina, cupón, «?» de los cargos y frase de cómo se pagó)
- [x] P-93 · «Escribir al negocio» · siempre (pedido/[num]/limpio/Fecha.tsx:50)
- [x] P-94 · «Cambiar la hora» abre hoja · f.cambia (pedido/[num]/limpio/Fecha.tsx:51)
- [x] P-95 · Hoja con días/franjas (Lleno) y «Guardar la hora»; X y fondo cierran; aviso de error · hoja (pedido/[num]/limpio/Fecha.tsx:48)
- [~] P-96 · «Cancelar» → /cancelar · cancelaPedido (pedido/[num]/limpio/Fecha.tsx:53; pedido/[num]/FogonListo.tsx:44) (fila que suma «Gratis hasta el…»)
- [x] P-97 · «Si algo sale mal» (ayuda desde la hora) · siempre (pedido/[num]/limpio/Fecha.tsx:55)
- [~] P-98 · Pantalla de la parada (marco móvil con barra fija / escritorio 2 columnas, volver a pedidos o al negocio) · encargo parada: devuelto, o en curso sin tarjeta/tarde/ayuda/alergia (pedido/[num]/CamionPedido.tsx:54-57; pedido/[num]/limpio/Fecha.tsx:36-56) (una sola pantalla para teléfono y computadora, sin barra fija; volver siempre a /cuenta/pedidos (antes al negocio en computadora))
- [x] P-99 · Refresco cada 20 s · no cancelado (pedido/[num]/CamionPedido.tsx:33)
- [~] P-100 · Devuelto: EL CAMIÓN SE FUE ANTES / NO LLEGÓ / PARADA CANCELADA (motivo) / CANCELADO, «Te devolvimos {x}» 5 a 10 días · status cancelled (pedido/[num]/CamionPedido.tsx:54; pedido/[num]/limpio/Fecha.tsx:38) (sin el rótulo (SE FUE ANTES / NO LLEGÓ…); arriba va el nombre del negocio; el título y la explicación son los mismos)
- [~] P-101 · «CAMBIÓ DE LUGAR ¿Te sirve el lugar nuevo?» con plazo · c.cambio (pedido/[num]/CamionPedido.tsx:54; pedido/[num]/limpio/Fecha.tsx:38) (sin el rótulo «CAMBIÓ DE LUGAR»; título y plazo iguales)
- [~] P-102 · «TODAVÍA NO LLEGA / El camión va tarde» (cancelar gratis o devolución automática a las {hasta}) · c.tarde (pedido/[num]/CamionPedido.tsx:57; pedido/[num]/limpio/Fecha.tsx:38,44) (sin el rótulo; «Cancelar gratis» como botón principal)
- [~] P-103 · «LA PARADA TERMINÓ / El camión ya se fue» · estado terminada (pedido/[num]/CamionPedido.tsx:54-55; pedido/[num]/limpio/Fecha.tsx:38,46) (sin el rótulo «LA PARADA TERMINÓ»; mismo texto y guarda)
- [~] P-104 · «YA LLEGÓ / El camión está aquí» · estado aqui (pedido/[num]/CamionPedido.tsx:54; pedido/[num]/limpio/Fecha.tsx:38) (sin el rótulo «YA LLEGÓ»; mismo texto)
- [~] P-105 · «PAGADO/ESPERANDO RESPUESTA · Recoges {día} a las {H}» · resto (pedido/[num]/CamionPedido.tsx:54; pedido/[num]/limpio/Fecha.tsx:38) (sin el rótulo PAGADO/ESPERANDO; mismo título y explicación)
- [~] P-106 · «Tu código» · confirmed, no cancelado (pedido/[num]/CamionPedido.tsx:54; pedido/[num]/limpio/Fecha.tsx:41) («Tu código para recoger»)
- [x] P-107 · Antes/Ahora del lugar (tachado) · c.cambio (pedido/[num]/limpio/Fecha.tsx:42)
- [x] P-108 · Pasos Pagado / Llega el camión / Listo · confirmed, sin pregunta (pedido/[num]/CamionPedido.tsx:55; pedido/[num]/limpio/Fecha.tsx:40)
- [x] P-109 · Caja de lugar con «Cómo llegar» y guarda · no cancelado ni cambio (pedido/[num]/CamionPedido.tsx:55-56; pedido/[num]/limpio/Fecha.tsx:45-46)
- [~] P-110 · Mini mapa de la parada (ESTÁ AQUÍ / LA PARADA), toca para llegar · aqui o cambio (pedido/[num]/limpio/Fecha.tsx:45-46) (el mapa sale siempre que hay lugar, sin rótulo ESTÁ AQUÍ/LA PARADA y ya no se toca; para llegar, el botón de la fila)
- [~] P-111 · Barra: «Ver sus otras paradas» / «Sí, recojo ahí» / «Cómo llegar» · cancelado / cambio / aqui o tarde (pedido/[num]/limpio/Fecha.tsx:43,46-47) (los mismos botones, dentro de la página (sin barra fija))
- [x] P-112 · «Cancelar» o «Cancelar gratis» → /cancelar · cancelaPedido (pedido/[num]/limpio/Fecha.tsx:44,53)
- [~] P-113 · Resumen, «Escribir al negocio», «Si algo sale mal», aviso de error · abierto (pedido/[num]/limpio/Fecha.tsx:48,50,55-56) (resumen en la columna con .00; «Escribir», ayuda y aviso de error iguales)
- [x] PA-01 · Sin sesión → entrar; 404 si no es suyo; si ya hay solicitud vuelve al pedido · u / a.a
- [~] PA-02 · Hoja de El Compa ANTES del formulario, sobre la pantalla del pedido (?de=compa la salta) · El Compa encendido, sin solicitud: igual, sobre la pantalla nueva
- [x] PA-03 · Cabecera móvil con Volver (paso anterior o pedido); escritorio «Volver al pedido» + h1 · móvil/escritorio
- [x] PA-04 · «La ayuda se pide cuando ya recibiste el pedido, hasta 7 días» + llama al negocio · !puede
- [x] PA-05 · Nota «Todo es una solicitud a {negocio}: responde en {N} h» · paso home
- [x] PA-06 · Motivos: Falta algo, Llegó algo equivocado, frío, dañado, Llegó tarde, No me llegó, No estaba listo, Problema con el pago, Otro (lista según delivery/soloNoLlego/soloNoListo/noEntregado/noRecogido) · paso home
- [~] PA-07 · Paso «¿QUÉ PLATOS?» con Menos/Más por línea; «Seguir» · motivo por plato: todo en una página: marcas el plato y, si hay más de uno, la cantidad
- [~] PA-08 · Resumen «LOS PLATOS» · det con platos: se ve marcado en la misma página
- [x] PA-09 · «¿QUÉ TE GUSTARÍA?»: reponer / devolver (texto según tarjeta, plazo 3–5 días) / solo avisar · motivo distinto de pago/otro
- [x] PA-10 · Detalle 300 letras (obligatorio en «Otro») · det
- [x] PA-11 · Foto opcional de cómo llegó (quién la ve), bloquea enviar mientras sube · encargo (conFoto) y motivo dañado/equivocado/falta
- [x] PA-12 · Plazo: «responde en N h… To'Latino revisa» · det
- [x] PA-13 · «Enviar solicitud» («Enviando…»), al terminar vuelve al pedido; barra fija móvil, botón inline escritorio · det
- [x] PA-14 · Error de envío o conexión · fallo
- [x] PC-01 · Sin sesión → entrar; 404 si no es suyo · u/p
- [~] PC-02 · Cabecera «Ayuda con el pedido» + número · negocio, volver al pedido · siempre: la cabecera dice «Pedido #»
- [x] PC-03 · «¿Cancelar el pedido/encargo?» con «Gratis: aún no lo aceptan» o «Para el {x}. Gratis hasta el {hora}» · libre (pending, o encargo dentro del límite)
- [x] PC-04 · Qué se devuelve o libera (incluye envío y propina) · libre, encargo
- [x] PC-05 · La pantalla se vuelve a consultar al vencer la hora límite · encargo con límite en 24 h
- [x] PC-06 · Motivo opcional (4 chips) · libre
- [x] PC-07 · Cuenta: Subtotal, Envío, Propina, impuesto, Cupón, cargos y TE DEVOLVEMOS / SE LIBERA / NO PAGAS NADA · libre
- [~] PC-08 · «Sí, cancelar el pedido/encargo» («Cancelando…») → vuelve al pedido; «No, seguir» · libre: botones del dibujo: «Sí, cancelar» y «No, volver»
- [x] PC-09 · Error de cancelar · respuesta no ok
- [x] PC-10 · «Ya no se puede cancelar» con motivo (cancelado, entregado, en camino, listo, aceptado, preparación empezada) y «Volver al pedido» · !libre
- [x] G-01 · Sin sesión o sin nombre: va a Entrar y vuelve aquí · page.tsx
- [x] G-02 · Menú apagado o vacío: a la página del negocio, pestaña menú · page.tsx
- [x] G-03 · Pedido vacío: «Tu pedido está vacío» y «Volver al menú»
- [~] G-04 · Título «Finalizar pedido» o «Finalizar encargo», negocio y cuántos artículos; volver al menú: el título es «Pagar»
- [x] G-05 · Delivery o Recoger, solo los modos que da el servidor; se recuerda por negocio; quita el error
- [x] G-06 · Encargo: Entrega/Recoger si se puede; «solo con entrega» (data-solo-entrega); solo recoger; por qué no hay entrega (data-sin-entrega)
- [x] G-07 · Dirección: título, apto y entrega; «Cambiar» o «Agregar» van a Direcciones y vuelven
- [x] G-08 · Dirección que no se ubica en el mapa, fuera de zona, mínimo no alcanzado o plato de un solo modo: se dice y no se envía
- [x] G-09 · Encargo fuera de zona (data-fuera-zona)
- [x] G-10 · Recoger: dirección del local y nota de recoger; «Cómo llegar» si hay punto en el mapa
- [x] G-11 · Cocina en casa: la dirección se ve al confirmar; para otro día, solo la zona
- [x] G-12 · Cuándo: lo antes posible con su hora, u horas de hoy; «abre a las…»; «no toma pedidos programados»
- [x] G-13 · Platos que se sirven hasta una hora: aviso y tope de horas
- [x] G-14 · «Otro día» y «Pedir para hoy»
- [x] G-15 · Día y hora (data-para-cuando): cargando, error, sin días, día lleno, sin cupo (data-llenos), lugares que quedan, horas llenas, franja de entrega, cancelas gratis hasta (data-cancela-hasta), falta elegir
- [x] G-16 · Mezcla de encargo y normal (data-mezcla)
- [x] G-17 · Parada de camión: cuál, hora, cambiar de parada, lleno o cerró (ParaParada)
- [x] G-18 · Condiciones del encargo antes de enviar (data-encargo-condiciones, data-nadie-abre)
- [x] G-19 · Cómo entregar: en la mano o en la puerta; con alcohol, encargo u otro día solo en la mano (data-en-la-mano, data-alcohol-sin-puerta)
- [x] G-20 · Al llegar: toca el timbre, no toques, llámame, escríbeme
- [x] G-21 · Instrucciones para el repartidor, 200 letras con contador
- [x] G-22 · Guardar para esta dirección
- [~] G-23 · Propina 15, 18 (la de fábrica), 20 % con su monto, y otra con monto escrito (0 vale; tope; mal escrito se dice) · solo delivery si el negocio la acepta · data-propina-otra: porcentaje y debajo su monto
- [x] G-24 · Texto de la propina: equipo del negocio, efectivo o DoorDash
- [x] G-25 · DoorDash: qué datos recibe, casilla de avisos, error si falta, «Cómo usamos tus datos» (data-avisos-drive)
- [x] G-26 · DoorDash no lleva esto: «solo recoger» con «Cambiar a recoger»
- [x] G-27 · Alcohol: edad (fecha o ya confirmada), casilla, errores, solo tarjeta (EdadAlcohol)
- [x] G-28 · Alcohol rechazado: motivo, quitar el alcohol, recoger o tarjeta (RechazoAlcohol)
- [x] G-29 · Pago: tarjeta, efectivo al recibir o pagas en el local, según lo que acepte (data-pago)
- [x] G-30 · Tarjeta guardada, agregar, cambiar; «tu banco la rechazó» (hoja MetodoPago)
- [x] G-31 · 3-D Secure (Verificacion) y llave contra el doble pedido (useLlave)
- [x] G-32 · Cupón: escribir, aplicar, quitar, error; escrito sin aplicar se revisa antes de enviar (data-cupon)
- [x] G-33 · Alergia: qué, otra cosa; si el negocio no atiende alergias, se dice (AlergiaPedido, data-alergia)
- [x] G-34 · Artículos: cantidad, nombre, unidad, opciones, campos del encargo, nota y precio
- [x] G-35 · Resumen: subtotal, envío (data-envio-linea) o gratis, propina, cupón (data-cupon-linea), impuesto con su %, cargo de servicio (data-cargo-servicio) y pedido pequeño (data-pedido-pequeno) con su explicación (data-cargos-info), total
- [x] G-36 · Barra de envío gratis (EnvioGratis)
- [x] G-37 · Nota de pago: qué se retiene o cobra y cuándo; no recogido (data-no-recogido)
- [x] G-38 · Términos y Privacidad, solo si falta aceptarlos (data-acepta-pedido)
- [~] G-39 · Botón: su texto según el caso, «Enviando…», apagado sin pedidos o mientras se busca DoorDash: «Enviar pedido» del dibujo
- [x] G-40 · Error arriba, con «Corregir» (encargo) o «Volver al menú»
- [x] G-41 · El negocio no toma más pedidos este mes, con su porqué
- [x] G-42 · Total que cambió en el servidor: no se envía y se ve el nuevo

## Cita, ayuda de cita y reserva: repaso contra la vista nueva (cliente.limpio)

## C · /cita/{num}
- [x] C-01 · Sin sesión → entrar; 404; vence citas C- antes de leer; marca parada vista · u, c
- [x] C-02 · Hoja de avisos del teléfono (una vez) · siempre
- [x] C-03 · Franja «pago en revisión» / «negocio no recibe nada nuevo» · FranjaSeFue
- [~] C-04 · Cabecera: X → /n/{id}?tab=svc, título del estado, «CITA #num · NEGOCIO» (una sola columna 560px también en escritorio) · siempre (el número y el negocio van en gris bajo el título; la barra dice «Tu cita»; 2 columnas desde 1024)
- [x] C-05 · Refresco cada 15 s · pend, alt, otra hora, o en el taller (in/est/work/xtra/ready o día de la cita)
- [x] C-06 · Flash de éxito (3.2 s) y alerta de error · tras acciones
- [x] C-07 · «Listo: le pediste el cambio a {quien}» · ?cambio=1 y c.chg
- [~] C-08 · Tarjeta de estado: icono, título, línea, píldora · siempre (foto o inicial en vez de icono; la píldora sale solo si no repite el título)
- [x] C-09 · pend: «Solicitud enviada» + plazo de respuesta · st pend
- [x] C-10 · ok: «Cita confirmada» fecha, hora, con quién · st ok
- [x] C-11 · alt: «Te propone otra hora» + qué pasa con el depósito · st alt
- [x] C-12 · no: «No pudo tomarla» + dinero · st no
- [x] C-13 · exp: «Sin respuesta» / «Tu cita se cerró» / «quedó sin marcar» / «ya pasó» · st exp, sinMarcar
- [x] C-14 · cx: título según razón (negocio con motivo, nadie llegó, no aceptaste/venció la otra hora, licencia vencida, parada, cancelada a tiempo/tarde con depósito) + devolución · st cx
- [x] C-15 · done: «Cita terminada» + depósito descontado y sobrante que vuelve · st done
- [x] C-16 · Auto/Hogar en curso: va en camino (franja), revisando, trabajando, listo/revisa el trabajo (cobros al confirmar, cierre solo) · rubro, ok, paso road/in/work/ready
- [x] C-17 · «Revisa lo que encontraron» / «Encontraron algo más» · paso est / xtra
- [x] C-18 · «El trabajo está en pausa» · c.parar
- [x] C-19 · No había nadie / No pudieron entrar / plan repone · done + noshow a domicilio
- [x] C-20 · «Marcaron que no llegaste» / «Quedó que sí fuiste» · done noshow local; falto.aceptado
- [x] C-21 · Doctores: textos propios (seguro, qué llevar, pagaste en la consulta, no llegaste) · salud
- [x] C-22 · «No aceptan tu seguro»: hora guardada hasta {hora} · salud.seg + pend
- [x] C-23 · Profesionales: consulta, total por escrito, contratado, terminado, no contrataste · pro
- [x] C-24 · Profesionales salidas (cambio de precio, sin total, sin terminar, venció) · cabezaSalida
- [x] C-25 · Urgencia: cabecera (va en camino, ¿llegó?, dijeron que no había nadie, buscando a otro, nadie puede) · urgencia

### Preguntas y acciones arriba
- [x] C-26 · «¿Sí fuiste / estuviste?» / «¿No fue así?» con plazo → /cita/{num}/ayuda · c.falto.puede (por código; sin captura)
- [x] C-27 · Urgencia: aviso 911 según rubro, refresco cada 30 s, «Ver tu urgencia»/«Ver a quién llamar» · urg
- [x] C-28 · Urgencia: «Buscar a otro», «Pedir otra urgencia», «Llamar a {x}», «Ya no la necesito» · c.pregunta/dice/nadie
- [x] C-29 · «¿QUÉ QUIERES HACER?»: Seguir sin seguro (precio) / Cambiar de seguro / Buscar otro lugar · sal.seg && pend
- [x] C-30 · Enlace «La repone la visita del {fecha}» · c.repuesta
- [x] C-31 · «¿Se hizo?»: Sí, se hizo / No llegó / No me atendieron; o revisión del equipo · c.pregunta
- [x] C-32 · «¿Nadie llegó?» botón «No llegó» (abre hoja) · a domicilio, pasada franja
- [x] C-33 · «Si nadie llega, podrás marcarlo desde las {h}» · hoy antes de la franja
- [x] C-34 · Foto del lugar, motivo y nota del negocio, «Pedir ayuda» · ausencia (no pudieron entrar)
- [x] C-35 · «Le avisaste que llegas N min tarde. Tolerancia» · ok && late
- [x] C-36 · «Pediste cambiarla a …» con plazo de respuesta · c.chg
- [x] C-37 · Otra hora propuesta: Aceptar esta hora / Buscar otra / No, gracias, con plazo · c.alt
- [x] C-38 · Calificar: 5 estrellas → /n/{id}/resena?pedido&e=, o «Tu reseña está publicada · Ver» · done sin noshow (no con disputa sin total)
- [x] C-39 · Doctores «TU PRÓXIMA CITA»: Pedir la cita / No me avises o Quitar · salud.volver && done
- [x] C-40 · Fila «SOLICITUD #» con su estado → ayuda · c.ayuda
- [x] C-41 · «Ayuda con el depósito» · cerrada con depósito cobrado, sin solicitud
- [x] C-42 · «Elegir otro presupuesto» / «Ver tu presupuesto» → /pre/{n} · no/cx que salió de presupuesto
- [x] C-43 · Parada de consultorio: Pedirla otra vez, cercanos (millas), Buscar más, Ayuda · salud.parada
- [x] C-44 · «Ver la visita que la repone» / «Ver tu plan» · cancelada de plan
- [x] C-45 · «Buscar otra hora» · no/exp/cx sin plan
- [x] C-46 · «Listo aprox. {hora}» · c.eta
- [x] C-47 · «QUÉ TRAER / TEN A MANO» y «CÓMO PREPARARTE» · doctores ok/pend/alt
- [x] C-48 · Línea de tiempo (solicitud, confirmación, cita, calificas; variantes auto/hogar y profesionales con hora) · siempre
- [~] C-49 · «TU CITA»: foto o inicial de silla/negocio, con quién, dirección o «A DOMICILIO» · siempre («Tu cita» es la fila del sitio, con «Cómo llegar» a la derecha)
- [~] C-50 · Filas: servicio/opciones, extras, cuándo, con, vehículo, placa, VIN, seguro, respuestas, dónde, entregar en, para, nota, presupuesto, total; variantes pro y salud (paciente, sesión, precio) · según datos («Cuándo» se parte en Día y Hora; « · » pasa a coma)
- [x] C-51 · Fotos adjuntas de la cita · c.fotos
- [~] C-52 · Tarjeta «DINERO»: barra depósito/resto y filas (no cobrado, retenido, pagado, vuelve, detenido, se queda, devuelto, disputa del banco, en la oficina, gobierno, plan, gratis) · hay plata; se oculta si hay estimado activo («Tu dinero» en la columna derecha)
- [x] C-53 · Recibo: PAGASTE EN TOTAL / POR PAGAR / rebaja / de dónde salió · c.est.dinero.recibo
- [x] C-54 · Por qué no se cambia la hora · plan/traslado/flota/urgencia
- [x] C-55 · Botón «Al calendario» (.ics) · ok
- [~] C-56 · «Cómo llegar» · ok local, o auto/hogar en curso (botón gris en la fila del sitio)
- [x] C-57 · «Voy tarde» abre hoja; antes de 2 h avisa «Disponible 2 h antes» · ok, no bellDom/hogar
- [x] C-58 · «Cambiar hora» (avisos si hay propuesta, cambio pendiente o ya empezó) → pantalla de cambiar · ok
- [x] C-59 · pend: «Cambiar» y «Cancelar solicitud» · st pend
- [~] C-60 · done: «Volver a reservar», «Ayuda con la cita/visita/trámite»; pro: «Pedir otra cita/consulta»; plan: «Ver tu plan», «Sí estaba» (?estaba=1) · st done («Volver a reservar» es el botón grande bajo las filas)
- [x] C-61 · cancelada de plan: «Ver tu plan» y «Ayuda con la visita» (a /soporte si la canceló la persona) · dead && dePlan
- [x] C-62 · Plan de meses fijos: «Cambiar el día» (hoja DiaFija) · vp.fijos
- [x] C-63 · «Llamar» (tel:) y «Mensaje» → /cuenta/mensajes · siempre; Llamar si hay teléfono
- [x] C-64 · «No me siento seguro»: hoja con 911 (tel:911), «Avisar a To'Latino», caso abierto · hogar y el servidor lo permite
- [x] C-65 · «Ayuda con la cita/visita/trámite» · ok sin solicitud y pedirAyuda.puede
- [x] C-66 · «Si no te atienden, podrás decirlo desde las {h}» · pedirAyuda.desde
- [x] C-67 · «Borrar los datos de mi niño» con confirmación · done/cancelada con c.purga
- [x] C-68 · «Cancelar cita» · cancelaCitaOk, sin vpFija

### Hojas (dialog; móvil abajo, escritorio centrada)
- [x] C-69 · Cancelar: texto del costo (gratis / depósito se queda / razón), «Sí, cancelar» / «No, mantenerla»; si cambia el costo se vuelve a decidir · hoja cx
- [x] C-70 · Visita de plan tarde o ya pagada el mes: cambiar de día / usar el mes que viene / cancelar y devolver / sí cancelar · vpTarde/vpDos
- [x] C-71 · «Ya la pagaste»: Escribirle al negocio / Pedir ayuda / Cerrar · pagada
- [x] C-72 · Cambiar el día: DateStrip + franjas, «Cambiar a este día», hasta 60 días, sin días libres, error · vpFija
- [x] C-73 · ¿Nadie llegó? «Sí, no llegó» / «No, seguir esperando» · hoja nl
- [x] C-74 · ¿Cuánto tarde llegas? 5/10/15 min · hoja late

### Estimado (auto/hogar: EstimadoCliente, ok o done)
- [x] C-75 · «Hasta cuándo contestas» · est abierto o extra
- [x] C-76 · «Algo más»: foto, precio, piezas, mano de obra, qué retiene, «Sí, hazlo» / «No, déjalo así»; en revisión sin botones · extra pendiente
- [x] C-77 · Estimado/Precio completo por categorías (ahora/pronto/puede esperar), líneas marcables con foto, «APROBADA/NO APROBADA», bajó de precio · est
- [x] C-78 · Comparación con tu pre-estimado · c.pre
- [x] C-79 · Aviso «cambiaron el estimado» (nueva versión) · v cambia
- [x] C-80 · Totales, «SE RETIENE AL APROBAR / PAGAS AL TERMINAR», tope del estado, mínimo de la visita, sin cargo · abierto
- [x] C-81 · Fila de tarjeta (elegir/cambiar, banco rechazó) → Método de pago; 3-D Secure · conTarjeta
- [x] C-82 · «Aprobar N arreglos · $», «Pagar solo la visita», «No hacer arreglos», «Llamar a …», «Solo la visita…» · abierto
- [x] C-83 · Confirmación «¿Seguro que no quieres ningún arreglo?» · sin selección
- [x] C-84 · Listo: «Al recogerlo/Al terminar», desglose, garantía, «Ya lo recogí»/«Todo bien · se cobran $» · paso ready
- [x] C-85 · «Tu dinero»: líneas, retenido/pagado, recibo, tope, banco, cuenta · est o extras

### Profesionales (CasoPro)
- [x] C-86 · «LO QUE TE TOCA AHORA» (la oficina dejó el caso): fecha límite, Llamar, Buscar otro · sinterminar por oficina
- [x] C-87 · «¿Sí estuviste?» → «Sí estuve» · p.siEstuve
- [x] C-88 · Cambio de precio: total nuevo vs aceptado, motivo, Aceptar / No, seguir / Llamar · hired con cambio
- [x] C-89 · Total por escrito: honorario, crédito, gobierno, extras con checkbox, versión y vigencia; Aceptar y contratar / Llamar / No, gracias · quote/hired/done
- [x] C-90 · Cerrar consulta/trámite/trabajo: confirmación, motivo obligatorio, copia del expediente, «Falta: el motivo» · consulted/hired

## CA · /cita/{num}/ayuda (formulario y estado; AyudaCita también la usan boletos, mercado, apartado y otros por prefijo)
- [x] CA-01 · Sin sesión → entrar; 404 · u,c,a
- [x] CA-02 · ?estaba=1 y «Sí fui» van directo al formulario; hoja de El Compa antes en el resto (?de=compa la salta) · momento
- [~] CA-03 · Cabecera móvil (volver a la operación según prefijo del número) / escritorio h1 con título según rubro · siempre (una sola barra en todos los anchos)
- [x] CA-04 · Garantía del trabajo (vigente/vencida, qué cubre) · v.trabajo
- [x] CA-05 · No se puede pedir: texto según motivo (tarde 7 días o N meses, aún no); «podrás decirlo desde las»; Soporte si es de plan · !puede
- [x] CA-06 · Aviso «Posible estafa» (va directo a To'Latino, pausa) · motivo ver/mudar/cobro iglesia
- [x] CA-07 · Aviso niño en peligro 911 / ChildLine · motivo cuidado
- [x] CA-08 · Nota honesta por rubro (quién devuelve qué) · rubro
- [x] CA-09 · «Tu cita/orden/visita…» con total/depósito/pagado y «Ver» · formulario
- [x] CA-10 · Fotos hasta 4 (obligatorias u opcionales; privadas en salud/pro/niños), quitar, subiendo · formulario
- [~] CA-11 · «¿Qué pasó?»: motivos (chips, por rubro/momento), texto 500 (mín 15), monto opcional, nota de Fiscalía · formulario (motivos en filas de un toque; texto con etiqueta visible)
- [~] CA-12 · «¿Qué quieres?» (radios por rubro: devolver, reponer, otra visita, avisar…) · no «no me atendieron» (va antes del texto y las fotos)
- [x] CA-13 · «CÓMO FUNCIONA» (3 pasos con plazos) · formulario
- [~] CA-14 · «TE FALTA», botón «Enviar solicitud»/«Enviar ampliación», «RESPONDE EN N H»; barra fija móvil · formulario (un solo aviso de lo que falta (el primero), en la barra o sobre el botón)
- [x] CA-15 · Estado PENDIENTE: «Esperando a {quien}», hasta cuándo · a.status open
- [x] CA-16 · Estado ACEPTÓ (devolución, directo, otra visita, etc.) · decision ok
- [x] CA-17 · Estado TE PROPONEN UN CAMBIO · alt
- [x] CA-18 · Estado NO PUDO · no
- [x] CA-19 · Estado EN REVISIÓN DE TO'LATINO (prioridad si directa; no devuelto) · escalated
- [x] CA-20 · Estado TERMINADA (me devolvieron, cerrada sola, resolución) · resolved
- [x] CA-21 · Caja «REBAJA ACORDADA» · acuerdo
- [x] CA-22 · Respuesta del negocio con foto y «Llamar a» · respondio
- [x] CA-23 · «RESPUESTA DE TO'LATINO» y lo devuelto · closedBy admin
- [x] CA-24 · «LO QUE MANDASTE» (antes/ahora si se amplió) con fotos · estado
- [x] CA-25 · Línea Enviada → Respuesta → Terminada · estado
- [x] CA-26 · Botones: Me lo devolvieron / No me lo devolvieron · fuera pending answered
- [x] CA-27 · Botones: Entendido / Aceptar $ / Pedir revisión a To'Latino · ok/alt/no
- [x] CA-28 · «Reservar la visita sin cargo» / «Ver tu visita sin cargo»; aviso si hoy no se puede · garantía
- [x] CA-29 · «Ampliar mi solicitud» / «Reclamar la garantía» reabre formulario · v.ampliar

## R · /reserva/{num}
- [x] R-01 · Sin sesión → entrar; 404 · u,r
- [x] R-02 · Franja pago en revisión / negocio se fue · FranjaSeFue
- [x] R-03 · Hoja de avisos del teléfono · siempre
- [x] R-04 · Sube al inicio; refresco cada 20 s · pend/alt/ok/in
- [~] R-05 · Móvil: cabecera con X (→ /n/{id}?tab=rsv), nombre, «RESERVACIÓN #» · lg:hidden («Volver» (aria «Cerrar») y nombre en la barra; el número en gris bajo el título)
- [~] R-06 · Escritorio: «Volver a {negocio}», 2 columnas (detalles/recuerda/botones a la derecha desde 1100px) · lg (2 columnas desde 1024; no sale el texto «Volver a {negocio}», queda la flecha)
- [x] R-07 · pend: «ESPERANDO RESPUESTA · Solicitud enviada» + plazo «te guardamos la mesa» · st pend
- [x] R-08 · ok: «Tu mesa está confirmada», hasta cuándo la guardan; «Cambio confirmado» si chgOk · ok
- [x] R-09 · alt: «Te proponen otra hora/día» · alt
- [x] R-10 · no: «no tiene mesa a esa hora» · no
- [x] R-11 · exp: «No respondieron a tiempo» · exp
- [x] R-12 · in: «Ya estás en tu mesa» · in
- [x] R-13 · done: «Gracias por venir» · done
- [x] R-14 · nos: «Marcaron que no llegaste» + garantía + «ya le dijimos que sí fuiste» · nos
- [x] R-15 · cx: cancelada por la persona / por no tomar la hora / por el restaurante (con su motivo) · cx
- [x] R-16 · Texto de la garantía de tarjeta (pendiente, disputado, cobrando, cobrado, devuelto, falló, sin cargo) · r.gar
- [~] R-17 · «TU MESA»: fecha, hora, personas, área y chip de estado · siempre (caja con Día, Hora, personas y área; píldora solo si no repite el título)
- [x] R-18 · «Se liberó una mesa»: Tomar la mesa (→ /reservar?hold=) / No, gracias · espera ofrecida
- [x] R-19 · Flash de éxito y alerta de error (dentro de la hoja si está abierta) · tras acciones
- [x] R-20 · «CARGO PENDIENTE»: monto, causa, texto opcional, «No estoy de acuerdo» · gar.st due
- [x] R-21 · Hora propuesta: Aceptar / Buscar otra hora / No, gracias, con plazo · alt
- [x] R-22 · Otra hora para mesa confirmada: Aceptar / Me quedo, con plazo · ok && prop
- [x] R-23 · Cambio solicitado PENDIENTE / NO CONFIRMADO con «Entendido» · r.chg
- [x] R-24 · «HORAS CON MESA ESE DÍA» (chips → reservar) · no/exp/cancelada por el negocio
- [x] R-25 · «OTROS RESTAURANTES CON MESA»: foto, rating, millas, hora · lost y hay
- [x] R-26 · «Avísame si se libera a esa hora» / «Estás en la lista de espera» + Salir · lost, espera puede/anotada
- [x] R-27 · Línea de pasos con hora real · pend/ok/alt/in/done/nos
- [x] R-28 · «¿VAS TARDE?» 5/10/15 min, «Avisar a {negocio}»; ya avisado · ok, hoy, faltan ≤120 min
- [~] R-29 · «DETALLES»: nombre, personas, área, ocasión, necesidades, nota; «Te avisamos por SMS al …» · siempre; SMS si r.sms («Detalles» se juntó con la caja de la mesa)
- [x] R-30 · «RECUERDA»: tolerancia, cambiar/cancelar gratis hasta N h, garantía o sin depósito · ok/pend
- [x] R-31 · «Calendario» (.ics) · ok
- [x] R-32 · «Compartir» (nativo o copia; «Copiamos los datos») · ok
- [~] R-33 · «Cómo llegar» (mapa) · ok con lat y sin alConfirmar (botón en la fila de la dirección)
- [x] R-34 · «Llamar» (tel:) · ok; y «Llamar a {n}» en otros no cancelados
- [x] R-35 · «Sí fuimos» · siFuimos puede
- [x] R-36 · «Reservar otra vez» · cancelada/lost/done/nos
- [x] R-37 · «Escribir al negocio» · no cancelada por la persona
- [x] R-38 · «Cambiar solicitud/reservación» (→ ?tab=rsv&editar=) · pend, u ok sin cambio y futura
- [~] R-39 · «Cancelar solicitud/reservación» · cancelaReserva (sin rojo, como en la cita)
- [x] R-40 · Hoja cancelar (móvil abajo z-90; escritorio ventana): costo (gratis / tardía / cargo $), motivo opcional (4 chips), «Sí, cancelar (con cargo de $)», «No, mantenerla» · cx

## Funciones de Mi cuenta y /avisos (hoy)

## Marco compartido (todas las páginas de Mi cuenta y /avisos) — prefijo KX
- [x] KX-01 · raíz de cada pantalla con su código · siempre · cuenta/Marco.tsx:110 · data-screen-label="USR-… · desktop" o "· móvil"
- [~] KX-02 · encabezado fijo con título y subtítulo · teléfono y no es inicio (home) · cuenta/Marco.tsx:112 · data-screen-label="Mi cuenta · encabezado" (sin subtítulo cuando solo contaba lo de las pestañas; en la portada del teléfono no hay encabezado ni buscador)
- [x] KX-03 · «Volver» a `back` o /cuenta · teléfono; se oculta con solo (cuenta suspendida) · cuenta/Marco.tsx:113 · aria-label Volver/Back
- [x] KX-04 · menú lateral completo, con la sección actual marcada · escritorio (oculto con solo) · cuenta/Marco.tsx:119 · data-screen-label="Mi cuenta · navegación", role=link, aria-current="page"
- [~] KX-05 · tarjeta (iniciales, nombre, badge FUNDADORES #n o N.º n EN ciudad) lleva a /cuenta · escritorio · cuenta/Marco.tsx:121 · yo.nombre / yo.badge (fila chica arriba del menú (iniciales, nombre, insignia))
- [~] KX-06 · menú «MI ACTIVIDAD»: Resumen /cuenta, Pedidos, Citas y reservas, Mis cotizaciones, Boletos (/cuenta/boletos), Guardados, Reseñas, Empleos, Mensajes, Vecinos. «MI CUENTA»: Perfil, Direcciones, Mi casa, Mis vehículos, Mis seguros, Mis turnos (siempre, aun sin turnos), Avisos, Ajustes, Invita vecinos, Ayuda (/ayuda), Ayuda y soporte (/soporte) · escritorio; sin contadores · cuenta/Marco.tsx:66 · textos exactos (orden del dibujo, «Resumen» pasa a «Mi cuenta», suma Boletos y Pagos; lista sin rótulos de grupo)
- [x] KX-07 · «Cerrar sesión» del menú con hoja de confirmar · escritorio · cuenta/Marco.tsx:130 · «¿Cerrar sesión?» / «Para volver a entrar te pedimos tu teléfono.»
- [x] KX-08 · h1 + subtítulo; enlace «Volver» si hay back · escritorio · cuenta/Marco.tsx:138 · data-screen-label="Mi cuenta · título"
- [~] KX-09 · botón de acción junto al título (Mi perfil, Agregar, Reportar) · SOLO escritorio y si la pantalla pasa act · cuenta/Marco.tsx:142 · Button secondary («Agregar» sale arriba también en el teléfono; lo demás solo en computadora)
- [x] KX-10 · tarjetas de la derecha (título, texto, filas, botón) · SOLO escritorio · cuenta/Marco.tsx:99 · data-screen-label = label o "Mi cuenta · tarjeta"
- [x] KX-11 · barra fija abajo con el botón principal · SOLO teléfono y si hay bar · cuenta/Marco.tsx:168 · data-screen-label="Mi cuenta · barra"
- [x] KX-12 · aviso emergente, 3.2 s (abajo en teléfono, arriba en escritorio) · tras cada acción · cuenta/Marco.tsx:84 · role="status"
- [x] KX-13 · hoja de confirmar: título, sub, cuerpo opcional, botón sí; cierra con X (Cerrar), fondo o «Cancelar» (salvo sinNo); hoja abajo en teléfono, ventana 560 en escritorio · ui.setHoja · cuenta/Marco.tsx:186 · role="dialog" aria-label=título
- [x] KX-14 · nota info/ok/warn/danger con acción opcional; si es fallo: role=alert y se desplaza a la vista · según pantalla · cuenta/Marco.tsx:211 · role="alert" (b.fallo)
- [x] KX-15 · interruptor de fila (clic, Enter, espacio) · filas con tog · cuenta/Marco.tsx:234 · role="switch" name=título de la fila
- [~] KX-16 · monto a la derecha y debajo cómo se pagó · filas con v/vs · cuenta/Marco.tsx:233 · [data-como-se-pago] (en Pedidos el monto va en la línea de la fecha, con cómo se pagó (mismo data-como-se-pago))
- [~] KX-17 · estado vacío con ícono, texto y botón opcional · listas vacías · cuenta/Marco.tsx:299 · data-screen-label="Mi cuenta · vacío" (ilustración si hay; botón a lo ancho de la columna)
- [~] KX-18 · botones; en teléfono borrar/quitar (ícono close/trash, no primario, si hay más de uno) salen como enlaces rojos abajo · type acts · cuenta/Marco.tsx:311 · data-screen-label="Mi cuenta · acciones" (donde «Agregar» ya está arriba, el botón largo de abajo no se repite; el de arriba lleva su nombre completo)
- [x] KX-19 · campos con etiqueta, OPCIONAL, chips, textarea, error o ayuda debajo (tope 60 por defecto) · type form · cuenta/Marco.tsx:316 · data-screen-label="Mi cuenta · formulario", aria-invalid, role=alert
- [x] KX-20 · sin señal o si el servidor falla: no sale, no borra nada y lo dice · al cerrar sesión · cuenta/useSalir.tsx:28 · «No se pudo cerrar tu sesión. Revisa tu conexión y prueba otra vez.»
- [x] KX-21 · segunda confirmación con cuántos escaneos de puerta / pasos de entrega quedan sin enviar (intenta subirlos antes); «Cerrar sesión de todos modos» · hay cola local de esta cuenta · cuenta/useSalir.tsx:35 · «Te queda trabajo sin enviar»
- [x] KX-22 · al salir borra lo guardado en el teléfono y va a /entrar · éxito · cuenta/useSalir.tsx:43 · POST /api/cuenta/salir

## Inicio /cuenta — prefijo K
- [x] K-01 · sin sesión o sin nombre: a /entrar?volver=/cuenta (igual en todas las páginas con su ruta) · sin first_name · cuenta/page.tsx:28 · redirect
- [x] K-02 · aviso «Tu cuenta se borra el {día}» + «Ver» → /cuenta/ajustes/borrar · users.delete_at · cuenta/Inicio.tsx:32 · «Tu cuenta se borra el»
- [x] K-03 · una nota por sanción viva (adv = advertencia; mute7/nopub = no puedes publicar hasta {día}), máx. 3, «Ver y apelar» → /cuenta/moderacion · sanctions sin levantar ni vencer · cuenta/Inicio.tsx:34 · «Ver y apelar»
- [x] K-04 · tarjeta de vecino: foto/iniciales, nombre, apodo, ciudad (por defecto Hazleton, PA), badge; tocar → /cuenta/perfil · siempre · cuenta/Inicio.tsx:35 · data-screen-label="Mi cuenta · tu tarjeta de vecino"
- [x] K-05 · celda RANGO «n · nombre» → /comunidad/rango; sin Comunidad «Únete» → /comunidad · community_profiles welcome + adult · cuenta/Inicio.tsx:36 · «RANGO»
- [x] K-06 · celda MONEDAS (0 sin comunidad) → /comunidad/monedas o /comunidad · siempre · cuenta/Inicio.tsx:37 · «MONEDAS»
- [x] K-07 · celda RESEÑAS → /cuenta/resenas · siempre · cuenta/Inicio.tsx:38 · «RESEÑAS»
- [~] K-08 · una fila por negocio (TU NEGOCIO · ABRIR MI PANEL, o ERES DEL EQUIPO · ABRIR EL PANEL) → /panel/{id}; va arriba, teléfono y escritorio · negocios.length · cuenta/Inicio.tsx:40 · filaNegocio.ts (fila morada «Abrir mi panel / Abrir el panel» bajo tu tarjeta)
- [~] K-09 · «COMPLETA TU CUENTA»: Teléfono verificado, Tu nombre, Tu foto, Correo para tus recibos; las pendientes llevan a /cuenta/perfil; «Te faltan N cosas»; botón «Agregar» · falta algo · cuenta/Inicio.tsx:44 · data-screen-label="Mi cuenta · completa tu cuenta" (chips solo de lo pendiente y una línea «Listo: …»)
- [x] K-10 · sección «Tu carro en el taller» (SIGUE EL PROGRESO EN VIVO): fila por carro con estado listo/espera(est,xtra)/taller y texto (Pasa por tu carro · Revisa lo que encontraron · Listo aprox. {día hora} · Trabajando en tu carro) → /cita/{num} · r.taller · cuenta/Inicio.tsx:47 · «Tu carro en el taller»
- [x] K-11 · sección «Tu semana»; «Ver reservas» → /cuenta/citas si hay mesa o cita · siempre · cuenta/Inicio.tsx:53 · «Tu semana»
- [x] K-12 · agenda, máximo 6 cosas de los próximos 7 días · r.agenda · cuenta/Inicio.tsx:54 · data-screen-label="Mi cuenta · tu semana"
- [x] K-13 · pedido en curso o encargo futuro (día y hora, nunca AHORA; «tu pedido»/«tu encargo»; «SIGUE EL ESTADO EN VIVO») → x.href · kind ped · cuenta/Inicio.tsx:55 · tagPed
- [x] K-14 · boletos (n boletos, «TU QR ESTÁ EN BOLETOS · FUNCIONA SIN SEÑAL», tag BOLETOS) · kind bol · cuenta/Inicio.tsx:59 · «BOLETOS»
- [x] K-15 · RSVP (n personas, «VAS · RSVP») · kind rsvp · cuenta/Inicio.tsx:61 · «RSVP»
- [x] K-16 · evento privado «CONFIRMADO · DEPÓSITO PAGADO» · kind evp · cuenta/Inicio.tsx:63 · «CONFIRMADO»
- [x] K-17 · entrevista, CONFIRMADA o «CONFÍRMALA EN TU SOLICITUD» · kind iv, st ok o no · cuenta/Inicio.tsx:65 · «ENTREVISTA»
- [x] K-18 · mesa/cita con estado; meta: NO ACEPTAN TU SEGURO · DECIDE / SOLICITUD ENVIADA · ESPERANDO / TE PROPONEN OTRA HORA · kind mesa/cita; st pend/alt · cuenta/Inicio.tsx:66 · tagMesa
- [x] K-19 · vacío «Lo que viene está en tus accesos» · agenda vacía y hay cosas ocultas (Doctores) · cuenta/Inicio.tsx:69 · texto exacto
- [x] K-20 · vacío «Tu semana está libre» + «Explorar negocios» → /negocios · agenda vacía · cuenta/Inicio.tsx:70 · «Tu semana está libre»
- [~] K-21 · «Pendiente de ti» (N COSAS); cada fila abre p.href · r.pend no vacío · cuenta/Inicio.tsx:72 · «Pendiente de ti» («Te espera», 4 a la vista y «Ver los N»)
- [x] K-22 · variantes: reserva espera respuesta (salc) / mensaje nuevo (salm), sin nombrar al consultorio · salud oculta · cuenta/Inicio.tsx:72 · «Una reserva espera tu respuesta», «Tienes un mensaje nuevo»
- [x] K-23 · «{negocio} te escribió» con cita del texto, NUEVO · kind msg · cuenta/Inicio.tsx:74 · «te escribió»
- [x] K-24 · «no acepta tu seguro · CITA · ÁBRELA PARA DECIDIR» · alt + seg · cuenta/Inicio.tsx:75 · «no acepta tu seguro»
- [x] K-25 · «te propone otra hora» (CITA o RESERVACIÓN según href) · kind alt · cuenta/Inicio.tsx:76 · «te propone otra hora»
- [x] K-26 · invitación a entrevista con puesto, día y hora · kind iv · cuenta/Inicio.tsx:77 · «te invita a una entrevista»
- [x] K-27 · «todavía no responde» (MESA PARA n o CITA), Solicitud enviada · kind esp · cuenta/Inicio.tsx:78 · «todavía no responde»
- [x] K-28 · «¿Cómo te fue en X?» + botón «Escribir reseña» · resto (por reseñar) · cuenta/Inicio.tsx:79 · «Escribir reseña»
- [~] K-29 · accesos en cuadrícula de 3: Pedidos(n en curso), Reservas(n próximas), Boletos (/cuenta/boletos), Guardados, Reseñas, Empleos(n), Direcciones, Mis cotizaciones(n cotizadas) · SOLO teléfono; contador si >0. No hay acceso a Mensajes ni a Vecinos en el inicio del teléfono · cuenta/Inicio.tsx:82 · data-screen-label="Mi cuenta · accesos" (8 accesos en teléfono y computadora; entra Mensajes, Direcciones queda en «Tu cuenta»; Vecinos y Pagos en «Tu cuenta»)
- [x] K-30 · «TU APOYO AL BARRIO · ESTE MES»: frase según gasto / reservas / nada, y celdas PEDIDOS, RESERVAS, RESEÑAS · siempre · cuenta/Inicio.tsx:92 · data-screen-label="Mi cuenta · tu apoyo al barrio"
- [x] K-31 · «Tu cuenta»: Perfil → /cuenta/perfil · SOLO teléfono (bloque tel) · cuenta/Inicio.tsx:96 · «NOMBRE, FOTO, CORREO»
- [x] K-32 · Direcciones (n GUARDADAS) · teléfono · cuenta/Inicio.tsx:97 · «GUARDADAS»
- [x] K-33 · Mi casa → /cuenta/casas · teléfono · cuenta/Inicio.tsx:98 · «Mi casa»
- [x] K-34 · Mis vehículos → /cuenta/vehiculos · teléfono · cuenta/Inicio.tsx:99 · «Mis vehículos»
- [x] K-35 · Mis seguros → /cuenta/seguros · teléfono · cuenta/Inicio.tsx:100 · «Mis seguros»
- [x] K-36 · Mis turnos → /cuenta/turnos · teléfono y turnos+volver > 0 · cuenta/Inicio.tsx:101 · «Mis turnos»
- [x] K-37 · Avisos → /cuenta/avisos · teléfono · cuenta/Inicio.tsx:102 · «QUÉ TE LLEGA Y CUÁNDO»
- [x] K-38 · Ajustes → /cuenta/ajustes · teléfono · cuenta/Inicio.tsx:103 · «IDIOMA · MI CIUDAD · PRIVACIDAD»
- [x] K-39 · Invita vecinos → /cuenta/invitar · teléfono · cuenta/Inicio.tsx:104 · «TU ENLACE PARA INVITAR»
- [x] K-40 · Ayuda → /ayuda · teléfono · cuenta/Inicio.tsx:105 · «CENTRO DE AYUDA · ES / EN»
- [x] K-41 · Ayuda y soporte → /soporte; subtítulo con N CASOS ABIERTOS, EL COMPA · IA AL INSTANTE, EN ESPAÑOL · horario · teléfono; casos>0; compa encendido · cuenta/Inicio.tsx:107 · «Ayuda y soporte»
- [x] K-42 · «Publica tu negocio» (PRO 30 DÍAS GRATIS) → /publica · teléfono y no es dueño de ninguno · cuenta/Inicio.tsx:109 · «Publica tu negocio»
- [x] K-43 · «Reparte con To'Latino» → /repartidor (teléfono con las filas; escritorio bloque aparte) · interruptor reparto.independientes de su ciudad · cuenta/Inicio.tsx:90 · «Reparte con To'Latino»
- [x] K-44 · «Mi puesto» (o «Tengo un código de puesto»; N APARTADOS POR CONTESTAR) → /puesto · teléfono; lleva puesto o mercados.puestos encendido · cuenta/Inicio.tsx:111 · «Mi puesto»
- [x] K-45 · «Cerrar sesión» con hoja · teléfono · cuenta/Inicio.tsx:112 · «Cerrar sesión»
- [~] K-46 · botón «Mi perfil» · escritorio · cuenta/Inicio.tsx:116 · «Mi perfil» (no va como botón: en computadora la foto abre el perfil)
- [~] K-47 · tarjeta derecha «Tu enlace para invitar» + «Invitar» · escritorio · cuenta/Inicio.tsx:117 · data-screen-label="Mi cuenta · invita" (va como fila «Invita vecinos» de «Tu cuenta» (sin tarjeta aparte))

## Pedidos /cuenta/pedidos — KP
- [x] KP-01 · parámetros ?f=todo|curso|hechos|cx y ?antes= (cursor) · URL · cuenta/pedidos/page.tsx:15 · f
- [x] KP-02 · filtros «Todos · n», En curso, Entregados, Cancelados (n incluye apartados de puesto) · siempre · cuenta/pedidos/Pedidos.tsx:31 · chips
- [x] KP-03 · «Pasteles a la medida»: TIENE PRECIO (precio, VALE HASTA) / ESPERA PRECIO → /pastel/p/{id} · f todo o curso, sin ?antes · cuenta/pedidos/Pedidos.tsx:34 · «Pasteles a la medida»
- [x] KP-04 · «Comida por semana»: FALTA TU RESPUESTA / ACTIVO / EN PAUSA → /semana/p/{id} · f todo o curso, sin ?antes · cuenta/pedidos/Pedidos.tsx:40 · «Comida por semana»
- [x] KP-05 · sección «Apartados» (PAGAS EN EL LOCAL según caso) → /apartado/{num} · f todo, primera página · cuenta/pedidos/Pedidos.tsx:47 · «Apartados»
- [x] KP-06 · estados de apartado: CONFIRMADO, ESPERANDO, EN PLAN, LISTO, FALTA ALGO; fecha PARA EL / CONTESTAN ANTES DEL / VENCE · a.st, encargo, plan, ship · cuenta/pedidos/Pedidos.tsx:50 · textos
- [x] KP-07 · total y cómo se paga: EN PLAN DE PAGOS, SE COBRA CUANDO LO ENVÍAN, PAGO RETENIDO, PAGO EN LÍNEA, comoSePago, AL RECOGER · cobro · cuenta/pedidos/Pedidos.tsx:58 · data-como-se-pago
- [x] KP-08 · botones «Cómo llegar» (no envío y con lat/dir) y «Ver el negocio» → /n/{biz} · apartado · cuenta/pedidos/Pedidos.tsx:63 · textos
- [x] KP-09 · apartados en el mercado (bloque de puestos-bloques) · puestos.length · cuenta/pedidos/Pedidos.tsx:68 · ver KP-10
- [x] KP-10 · «Apartados en el mercado» (PAGAS EN EL PUESTO): número, día, líneas, estado (ESTADOS), total → /puesto/apartado/{num} · puestos (f todo, sin ?antes) · cuenta/pedidos/puestos-bloques.ts:11 · «Apartados en el mercado»
- [x] KP-11 · vacío «Todavía no tienes pedidos» / «Nada por aquí» + «Pedir comida» → /negocios · sin nada · cuenta/pedidos/Pedidos.tsx:69 · textos
- [x] KP-12 · pedidos agrupados: «En curso» arriba (curso/camino) y luego por mes · d.filas · cuenta/pedidos/Pedidos.tsx:74 · «En curso» / mes
- [x] KP-13 · fila: negocio, estado, #núm · DELIVERY/PARA RECOGER · fecha o «ENCARGO PARA EL», 2 artículos «y n más», total, cómo se pagó; abre /pedido/{num} o /mercado/{num} · o.merc · cuenta/pedidos/Pedidos.tsx:79 · textos
- [x] KP-14 · estados: curso EN CURSO, camino EN CAMINO, dev DEVUELTO A LA TIENDA, hecho ENTREGADO/RECOGIDO, no NO LO ACEPTARON, exp SIN RESPUESTA, resto CANCELADO · o.st · cuenta/pedidos/Pedidos.tsx:20 · textos
- [x] KP-15 · «Volver a pedir» → /n/{biz}?tab=menu; «Escribir reseña» → /n/{biz}/resena?pedido= · hecho; reseña solo si !rev · cuenta/pedidos/Pedidos.tsx:84 · textos
- [x] KP-16 · «Ver más pedidos» (cursor) · d.sig · cuenta/pedidos/Pedidos.tsx:88 · «Ver más pedidos»
- [x] KP-17 · «Volver a los más recientes» · ?antes · cuenta/pedidos/Pedidos.tsx:89 · texto exacto
- [~] KP-18 · subtítulo n PEDIDOS · RECIBOS Y ESTADO · siempre · cuenta/pedidos/Pedidos.tsx:90 · USR-PEDIDOS (no sale en la vista nueva (repetía las pestañas o secciones))

## Citas y reservas /cuenta/citas — KC
- [x] KC-01 · ?f=past y ?antes= · URL · cuenta/citas/page.tsx:17 · f
- [~] KC-02 · chips «Próximas · n», «Pasadas · n» · siempre · cuenta/citas/Citas.tsx:23 · chips (nombre y el número en gris solo si es mayor que 0; el nombre accesible sigue igual)
- [x] KC-03 · nota «Algunas se confirman al instante…» · próximas con filas · cuenta/citas/Citas.tsx:24 · texto
- [x] KC-04 · estados: pend, alt, ok, in, taller, espera, listo, rev, nadie, done, nos, no, exp, sm, cx (etiquetas en el código) · c.st · cuenta/citas/Citas.tsx:12 · textos
- [x] KC-05 · frase por estado: esperando respuesta, proponen cambio, no pudo (cita/restaurante), en el taller, esperan tu OK, carro listo, revisa y confirma, sin marcar (con/sin plan), no respondieron (depósito devuelto/no se cobró) · c.st · cuenta/citas/Citas.tsx:26 · textos
- [x] KC-06 · fila con caja de fecha (oscura si próxima), negocio, servicio «con X» o «Mesa para n», día y hora; abre /privado, /noche, /viaje, /fiesta, /cita o /reserva/{num} · tipo · cuenta/citas/Citas.tsx:32 · c.num
- [x] KC-07 · «Volver a reservar» → /n/{biz}?tab=svc o rsv; «Escribir reseña» · done; reseña si !rev · cuenta/citas/Citas.tsx:34 · textos
- [x] KC-08 · vacíos próximas/pasadas + «Buscar dónde» → /negocios · sin filas · cuenta/citas/Citas.tsx:36 · textos
- [x] KC-09 · sección «Inscripciones, planes, rentas y apartados» (abiertos en Próximas, cerrados en Pasadas): Plan /plan/, Renta /renta/, Apartado /apartado/, Inscripción /insc/, Visita /vis/; estados en ST; línea de cobro del plan · misPlanesRentas, sin ?antes · cuenta/citas/Citas.tsx:39 · texto exacto
- [x] KC-10 · «Ver más» (siempre navega a ?f=past&antes=) · d.sig · cuenta/citas/Citas.tsx:54 · «Ver más»
- [x] KC-11 · «Volver a las más recientes» · ?antes · cuenta/citas/Citas.tsx:55 · texto

## Mensajes /cuenta/mensajes — KM
- [x] KM-01 · nota: hablas con negocios, tu número no se comparte · siempre · cuenta/mensajes/Mensajes.tsx:28 · texto
- [x] KM-02 · una fila por negocio: foto, NUEVO, contexto · hace cuánto · «SE BORRA EL», último mensaje («Tú:», «Respuesta automática:») → /cuenta/mensajes/{neg}?de=msj · hilos; unread; borra · cuenta/mensajes/Mensajes.tsx:29 · «NUEVO»
- [x] KM-03 · vacío «Sin mensajes» + «Buscar negocios»; o «No hay más» + «Volver al principio» · sin hilos; ?antes · cuenta/mensajes/Mensajes.tsx:34 · textos
- [x] KM-04 · «Ver más antiguas» (?antes=) · d.mas · cuenta/mensajes/Mensajes.tsx:35 · texto
- [x] KM-05 · «Mensajes con vecinos» → /comunidad/mensajes · siempre · cuenta/mensajes/Mensajes.tsx:36 · texto
- [x] KM-06 · lista en vivo; subtítulo «n NUEVOS» o «CON LOS NEGOCIOS» · siempre · cuenta/mensajes/Mensajes.tsx:38 · USR-MENSAJES

## Chat con un negocio /cuenta/mensajes/[negocio] — KH
- [x] KH-01 · ?op= (pedido/reserva de origen), ?srv= (servicio), ?de=msj; 404 si no hay conversación posible · URL · cuenta/mensajes/[negocio]/page.tsx:17 · notFound
- [x] KH-02 · píldora de contexto (tocar → /n/{id}); «Consulta general» / «Conversación nueva» · siempre · cuenta/mensajes/[negocio]/Chat.tsx:93 · data-screen-label="Mi cuenta · chat con el negocio"
- [x] KH-03 · burbujas propias/negocio; auto, sistema y ocultos en suave; hora, quién contestó · msjs · cuenta/mensajes/[negocio]/Chat.tsx:94 · textos
- [x] KH-04 · «Ver traducción» bajo mensajes del negocio en otro idioma · lang distinto · cuenta/mensajes/[negocio]/Chat.tsx:96 · LineaTr
- [x] KH-05 · «Mensaje oculto por To’Latino.» / «Foto quitada por To’Latino.» · oculto; fotoEst quitada · cuenta/mensajes/[negocio]/Chat.tsx:99 · textos
- [x] KH-06 · foto 180×140 que se abre aparte; «Foto en revisión»; «EN REVISIÓN ·» para quien la mandó|fotoEst revision · [data-msg-foto="si" · cuenta/mensajes/[negocio]/Chat.tsx:101 · "espera"]
- [x] KH-07 · «EL COMPA · IA ·» o «RESPUESTA AUTOMÁTICA ·» · m.de auto / compa · cuenta/mensajes/[negocio]/Chat.tsx:103 · textos
- [x] KH-08 · «El Compa está escribiendo…» (máx. 25 s) · r.compa o c.compaEscribe · cuenta/mensajes/[negocio]/Chat.tsx:105 · texto
- [x] KH-09 · conversación vacía: saludo y ABIERTO AHORA / AHORA CERRADO · sin mensajes · cuenta/mensajes/[negocio]/Chat.tsx:105 · texto
- [x] KH-10 · escribir (máx. 1000), enviar con botón o Enter; bloquea teléfonos («sin teléfonos en los mensajes»); aviso si tapó un dato o foto en revisión · c.puede · cuenta/mensajes/[negocio]/Chat.tsx:62 · aria-label «Escribe a {negocio}…», botón «Enviar»
- [x] KH-11 · no se puede escribir: sin caja y nota con el motivo · !c.puede / c.motivo · cuenta/mensajes/[negocio]/Chat.tsx:107 · c.motivo
- [x] KH-12 · «Agregar una foto»; subiendo; miniatura con «Quitar foto» y nota de revisión; se puede mandar solo la foto · con caja · cuenta/mensajes/[negocio]/Chat.tsx:108 · aria-label «Agregar una foto», [data-chat-adjunto], input[type=file]
- [x] KH-13 · errores de subida: no es foto / no se pudo subir · archivo · cuenta/mensajes/[negocio]/Chat.tsx:38 · textos
- [x] KH-14 · teléfono: sección «Conversación» con «Reportar»/«Cancelar» · hay hilo · cuenta/mensajes/[negocio]/Chat.tsx:83 · «Reportar»
- [x] KH-15 · escritorio: botón «Reportar» · hay hilo · cuenta/mensajes/[negocio]/Chat.tsx:115 · «Reportar»
- [x] KH-16 · motivos: (Una respuesta de El Compa), Spam o publicidad, Ofensivo o amenaza, Pide datos o dinero, Otra cosa; «lo revisa en 48 horas» · tocó Reportar · cuenta/mensajes/[negocio]/Chat.tsx:81 · textos
- [x] KH-17 · nota Doctores: no escribas síntomas; se borran a 12 meses; fecha de borrado · c.salud / c.borra · cuenta/mensajes/[negocio]/Chat.tsx:85 · texto
- [x] KH-18 · franja fija «Emergencia: 911. Crisis emocional: 988.» · c.emergencia · cuenta/mensajes/[negocio]/Chat.tsx:88 · data-screen-label="Chat · emergencia" role=note
- [x] KH-19 · tarjeta EL NEGOCIO (nombre, categoría, ★) + «Ver el negocio» · escritorio · cuenta/mensajes/[negocio]/Chat.tsx:116 · data-screen-label="Chat · el negocio"
- [x] KH-20 · llegan mensajes en vivo (SSE) y se baja al último · siempre · cuenta/mensajes/[negocio]/Chat.tsx:59 · —

## Direcciones /cuenta/direcciones — KD
- [x] KD-01 · ?volver= (ruta propia) para regresar a donde estaba · URL · cuenta/direcciones/page.tsx:20 · volver
- [x] KD-02 · lista: Casa/Trabajo/Otra, PREDETERMINADA, calle en mayúsculas, instrucciones; tocar → editar · dirs · cuenta/direcciones/Direcciones.tsx:26 · «PREDETERMINADA»
- [x] KD-03 · avisos por dirección: no encontrada en el mapa / fuera de zona / pin puesto por ti · ubicada, ciudad, pin · cuenta/direcciones/Direcciones.tsx:27 · textos
- [x] KD-04 · «Usar por defecto» (si hay volver, regresa) · no es default · cuenta/direcciones/Direcciones.tsx:29 · «Usar por defecto»
- [x] KD-05 · vacío «Sin direcciones» · 0 · cuenta/direcciones/Direcciones.tsx:31 · texto
- [~] KD-06 · «Agregar dirección» → /cuenta/direcciones/nueva · siempre · cuenta/direcciones/Direcciones.tsx:32 · texto (un solo «Agregar» arriba, también en el teléfono, con nombre accesible «Agregar dirección»)
- [~] KD-07 · «Agregar»; volver a `volver` o /cuenta · escritorio · cuenta/direcciones/Direcciones.tsx:36 · «Agregar» (un solo «Agregar» arriba, también en el teléfono, con nombre accesible «Agregar dirección»)
- [x] KD-08 · tarjeta ZONA DE ENTREGA con códigos postales · escritorio y zona · cuenta/direcciones/Direcciones.tsx:37 · data-screen-label="Direcciones · zona"

## Dirección nueva/editar /cuenta/direcciones/[id] — KDE
- [x] KDE-01 · «nueva» o editar; ajena → 404 · id · cuenta/direcciones/[id]/page.tsx:20 · notFound
- [x] KDE-02 · chips Casa/Trabajo/Otra · siempre · cuenta/direcciones/[id]/Editor.tsx:44 · chips
- [x] KDE-03 · calle y número, apartamento (opcional, 20), código postal, mapa con pin · siempre · cuenta/direcciones/[id]/Editor.tsx:47 · [data-pieza="direccion"]
- [x] KDE-04 · instrucciones (opcional, 160) · siempre · cuenta/direcciones/[id]/Editor.tsx:53 · textarea
- [x] KDE-05 · aviso «Fuera de la zona de entrega» · zip fuera de zona · cuenta/direcciones/[id]/Editor.tsx:55 · texto
- [x] KDE-06 · interruptor «Usar por defecto» (encendido si es la primera) · siempre · cuenta/direcciones/[id]/Editor.tsx:56 · role=switch
- [x] KDE-07 · errores «Escribe la calle y el número.» / «El código postal tiene 5 números.» y del servidor · validación · cuenta/direcciones/[id]/Editor.tsx:26 · textos
- [x] KDE-08 · error general arriba / sin conexión · servidor · cuenta/direcciones/[id]/Editor.tsx:42 · role=alert
- [x] KDE-09 · al guardar vuelve a `volver` con ?dir={id} · éxito · cuenta/direcciones/[id]/Editor.tsx:36 · «Guardar dirección»
- [x] KDE-10 · «¿Borrar esta dirección?» → «Borrar» · editar (escritorio «Borrar», teléfono «Borrar dirección») · cuenta/direcciones/[id]/Editor.tsx:40 · textos
- [x] KDE-11 · guardar en barra inferior · teléfono · cuenta/direcciones/[id]/Editor.tsx:63 · Mi cuenta · barra
- [x] KDE-12 · sugerencias al escribir (≥3 letras, flechas, Enter, Escape), «FALTA EL NÚMERO» · combobox · ../_dir/DireccionCampo.tsx:76 · [data-pieza="sugerencias"], role=option
- [x] KDE-13 · «No la encontramos así…» · sin resultados · ../_dir/DireccionCampo.tsx:104 · role=status
- [x] KDE-14 · «Usar mi ubicación» (buscando / sin permiso / no hay dirección) · GPS · ../_dir/DireccionCampo.tsx:108 · [data-accion="mi-ubicacion"]
- [x] KDE-15 · mapa con pin ajustable y «Volver al punto de la dirección»; aviso si queda muy lejos · origen · ../_dir/DireccionCampo.tsx:124 · [data-pieza="mapa-pin"]
- [x] KDE-16 · muestra lugar y estado bajo el código postal · sugerencia elegida · ../_dir/DireccionCampo.tsx:122 · texto

## Guardados /cuenta/guardados — KG
- [x] KG-01 · ?f=biz|items|vac|nov|pub|evt|vel · URL · cuenta/guardados/page.tsx:20 · f
- [~] KG-02 · chips con contador: Negocios, Platos y productos, Vacantes, Novedades, Comunidad, Eventos, Avisos de velorio (solo si hay o f=vel) · siempre · cuenta/guardados/Guardados.tsx:35 · «Negocios · n» (nombre y el número en gris solo si es mayor que 0; el nombre accesible sigue igual)
- [x] KG-03 · vacío negocios + «Explorar negocios» · 0 · cuenta/guardados/Guardados.tsx:38 · texto
- [x] KG-04 · «Editar»/«Listo» (negocios) · hay negocios · cuenta/guardados/Guardados.tsx:40 · «Editar»
- [x] KG-05 · tarjetas de negocio (verificado, ★, Abierto/Cerrado, foto) → /n/{id} · no editando · cuenta/guardados/Guardados.tsx:42 · data-screen-label="Mi cuenta · negocios"
- [x] KG-06 · editando: «Quitar» (guardado) y «Dejar de seguir» (seguido), etiqueta LO SIGUES · editando · cuenta/guardados/Guardados.tsx:46 · textos
- [x] KG-07 · plato/producto: abre su hoja en el negocio (menu, svc o shop) · disponible; si no, /n/{biz} · cuenta/guardados/Guardados.tsx:58 · URL
- [x] KG-08 · botón «Pedir» / «Ver» / «Apartar» · mod, ord, agotado · cuenta/guardados/Guardados.tsx:60 · textos
- [x] KG-09 · vacío «Sin platos guardados» · 0 · cuenta/guardados/Guardados.tsx:61 · texto
- [x] KG-10 · precio (/lb), AGOTADO, NO DISPONIBLE · estado · cuenta/guardados/Guardados.tsx:66 · textos
- [x] KG-11 · «Editar»→«Quitar» platos · editando · cuenta/guardados/Guardados.tsx:68 · «Quitar»
- [x] KG-12 · vacantes: tipo, paga, «+ PROPINAS»; «Quitar»; vacío + «Explorar negocios» · f=vac · cuenta/guardados/Guardados.tsx:73 · textos
- [x] KG-13 · novedades → /n/{biz}?tab=nov; «Quitar»; vacío · f=nov · cuenta/guardados/Guardados.tsx:77 · textos
- [x] KG-14 · publicaciones → /comunidad/p/{id}; «Quitar»; vacío «Ir a la Comunidad» · f=pub · cuenta/guardados/Guardados.tsx:82 · textos
- [x] KG-15 · avisos de velorio (SE CANCELÓ o próximo servicio) → /aviso/{id}; «Quitar»; vacío · f=vel · cuenta/guardados/Guardados.tsx:87 · textos
- [x] KG-16 · vacío eventos + «Ver eventos» · f=evt · cuenta/guardados/Guardados.tsx:92 · texto
- [x] KG-17 · «Vas · n» con «VAS · n» y «Ya no voy» · RSVP · cuenta/guardados/Guardados.tsx:96 · «Ya no voy»
- [x] KG-18 · «Guardados · n» con «Quitar» · eventos guardados · cuenta/guardados/Guardados.tsx:98 · textos
- [x] KG-19 · aviso de éxito o «No se pudo. Prueba de nuevo.»; uno a la vez · acciones · cuenta/guardados/Guardados.tsx:29 · role=status

## Mis vehículos /cuenta/vehiculos — KV
- [x] KV-01 · tarjetas: nombre, PRINCIPAL, tipo · millas · gomas · placa/VIN enmascarados → /cuenta/vehiculos/{id} · vehs · cuenta/vehiculos/Vehiculos.tsx:57 · «PRINCIPAL»
- [x] KV-02 · «n retiros para tu modelo y año» · retiros · cuenta/vehiculos/Vehiculos.tsx:59 · texto
- [x] KV-03 · botones Millaje, Editar, Usar este (no principal), Quitar · por carro · cuenta/vehiculos/Vehiculos.tsx:60 · textos
- [x] KV-04 · hoja «¿Quitar el …?» · Quitar · cuenta/vehiculos/Vehiculos.tsx:52 · role=dialog
- [x] KV-05 · vacío «Sin vehículos» + «Agregar vehículo» · 0 · cuenta/vehiculos/Vehiculos.tsx:62 · texto
- [x] KV-06 · nota privacidad · siempre · cuenta/vehiculos/Vehiculos.tsx:63 · texto
- [x] KV-07 · «Agregar» (escritorio) / «Agregar vehículo» al final · hay carros · cuenta/vehiculos/Vehiculos.tsx:68 · textos
- [x] KV-08 · hoja agregar/editar; pie «Falta: …», «Guardar vehículo»/«Guardando…», error arriba o bajo placa/VIN · hoja veh · cuenta/vehiculos/Vehiculos.tsx:69 · data-screen-label="Mis vehículos · vehículo", [data-te-falta]
- [x] KV-09 · hoja «Millaje de hoy» (MILLAS EN EL TABLERO) «Guardar millaje»; «Revisa el millaje.» · hoja mi · cuenta/vehiculos/Vehiculos.tsx:75 · #veh-mi
- [x] KV-10 · formulario: marcas (8 chips + «Otra marca ▾»), modelo (chips o texto), año (chips + «Más antiguo ▾»), millaje opcional, tipo (7), gomas con «Usar {sugerida}», placa y VIN opcionales con error · en la hoja · n/[id]/Oficios.tsx:507 · chips role=button, aria-label Marca/Modelo/Millaje, #veh-goma #veh-placa #veh-vin

## Historial del vehículo /cuenta/vehiculos/[id] — KVH
- [x] KVH-01 · carro ajeno → 404 · id · cuenta/vehiculos/[id]/page.tsx:20 · notFound
- [x] KVH-02 · ficha TIPO, MILLAJE («Actualizar»), GOMAS, PLACA · VIN · vista normal · cuenta/vehiculos/[id]/Historial.tsx:114 · «Actualizar»
- [x] KVH-03 · «Retiros para tu modelo y año» (n NHTSA); cada uno con «No lo manejes», qué hacer y campaña · make != otra y retiros · cuenta/vehiculos/[id]/Historial.tsx:120 · textos
- [x] KVH-04 · nota NHTSA/VIN · siempre · cuenta/vehiculos/[id]/Historial.tsx:123 · texto
- [x] KVH-05 · sección «Recordatorios» + «Nuevo»; vacío explicativo · siempre · cuenta/vehiculos/[id]/Historial.tsx:125 · «Nuevo»
- [x] KVH-06 · recordatorio: YA TOCA / APLAZADO, fecha/millas, «Cada…»; Reservar, Ya lo hice, En 2 semanas (si toca), No me avises · recs · cuenta/vehiculos/[id]/Historial.tsx:87 · textos
- [x] KVH-07 · hoja «¿No te avisamos de esto?» · No me avises · cuenta/vehiculos/[id]/Historial.tsx:76 · role=dialog
- [x] KVH-08 · «Reservar» abre el href del servidor · recordatorio · cuenta/vehiculos/[id]/Historial.tsx:78 · —
- [x] KVH-09 · llegar con ?rec&c&hecho=1 abre la hoja del millaje · desde aviso · cuenta/vehiculos/[id]/Historial.tsx:69 · URL
- [x] KVH-10 · hoja «¿Cuántas millas tiene hoy?» (opcional) → «Ya lo hice»; «Ya estaba al día» · hecho · cuenta/vehiculos/[id]/Historial.tsx:152 · data-screen-label, #rec-mi
- [x] KVH-11 · formulario nuevo recordatorio (qué, fecha, millas, repetir meses) con «Crear recordatorio» / «Volver» · nuevo · cuenta/vehiculos/[id]/Historial.tsx:94 · textos
- [x] KVH-12 · formulario «Lo hice yo» (qué, fecha, millaje, nota) «Guardar en el historial» / «Volver» · anotar · cuenta/vehiculos/[id]/Historial.tsx:104 · textos
- [x] KVH-13 · historial de citas: fecha, servicio, ENTREGADO/EN EL TALLER/CONFIRMADA, millas de entrada, aprobado, garantía vigente o vencida, total y número → /cita/{num} · citas · cuenta/vehiculos/[id]/Historial.tsx:56 · textos
- [x] KVH-14 · vacío «Sin citas todavía» · 0 · cuenta/vehiculos/[id]/Historial.tsx:129 · texto
- [x] KVH-15 · «Ver más citas» (cursor, Cargando…) · sigue · cuenta/vehiculos/[id]/Historial.tsx:130 · texto
- [x] KVH-16 · «Recomendado pendiente» con urgencia NECESARIO AHORA/PRONTO/PUEDE ESPERAR, «Recordármelo», → cita · pendiente · cuenta/vehiculos/[id]/Historial.tsx:131 · textos
- [x] KVH-17 · «Lo hice yo» + «Anotar»; filas con «Quitar» (hoja «¿Quitar lo que anotaste?»); nota si vacío · siempre · cuenta/vehiculos/[id]/Historial.tsx:135 · «Anotar»
- [x] KVH-18 · «Ver más» de lo anotado · sigue · cuenta/vehiculos/[id]/Historial.tsx:139 · texto
- [x] KVH-19 · «Lo que pediste» → /pre/{num}; «Ver todas» → /cuenta/cotizaciones · sols · cuenta/vehiculos/[id]/Historial.tsx:140 · textos
- [x] KVH-20 · botones «Anotar lo que hice», «Actualizar millaje» · vista normal · cuenta/vehiculos/[id]/Historial.tsx:142 · textos
- [x] KVH-21 · hoja millaje · hojaMi · cuenta/vehiculos/[id]/Historial.tsx:146 · data-screen-label

## Mi casa /cuenta/casas — KCA
- [x] KCA-01 · ?dir= recién guardada abre el formulario «Agregar casa» · URL dir libre · cuenta/casas/Casas.tsx:21 · —
- [x] KCA-02 · sin dirección libre, «Agregar» lleva a /cuenta/direcciones/nueva?volver=/cuenta/casas · sin libres · cuenta/casas/Casas.tsx:24 · «Agregar tu dirección»
- [x] KCA-03 · casas: dirección, n YA TOCA / SIN DIRECCIÓN / PRINCIPAL, meta, equipos guardados → /cuenta/casas/{id} · casas · cuenta/casas/Casas.tsx:61 · textos
- [x] KCA-04 · Editar (viva), Usar esta (no principal), Quitar · por casa · cuenta/casas/Casas.tsx:64 · textos
- [x] KCA-05 · hoja «¿Quitar esta casa?» · Quitar · cuenta/casas/Casas.tsx:35 · role=dialog
- [x] KCA-06 · vacío «Sin casa guardada» + «Agregar casa»/«Agregar tu dirección» · 0 · cuenta/casas/Casas.tsx:65 · texto
- [x] KCA-07 · formulario: dirección (chips), tipo*, ¿eres dueño?*, cuartos, baños, pies², año, mascotas, calefacción y edad, calentador y edad, estacionar/entrar (120) · agregar/editar · cuenta/casas/Casas.tsx:43 · chips
- [x] KCA-08 · nota «Falta: …»; «Guardar casa» apagado sin dirección/tipo/dueño; «Volver» · form · cuenta/casas/Casas.tsx:57 · texto
- [x] KCA-09 · error del servidor o sin conexión · guardar · cuenta/casas/Casas.tsx:44 · texto
- [x] KCA-10 · «Agregar» (escritorio) y «Agregar casa» abajo · lista · cuenta/casas/Casas.tsx:71 · textos

## Una casa /cuenta/casas/[id] — KCH
- [x] KCH-01 · casa ajena → 404 · id · cuenta/casas/[id]/page.tsx:18 · notFound
- [x] KCH-02 · «Lo que toca» + «Nuevo»; nota si vacío · siempre · cuenta/casas/[id]/Casa.tsx:91 · textos
- [x] KCH-03 · recordatorio: YA TOCA/APLAZADO, «Buscar quien lo haga», «Ya lo hice», «En 2 semanas» (si toca), «No me avises» (hoja) · recs · cuenta/casas/[id]/Casa.tsx:47 · textos
- [x] KCH-04 · «Equipos» + «Agregar»; vacío «Sin equipos» · siempre · cuenta/casas/[id]/Casa.tsx:93 · textos
- [x] KCH-05 · equipo: marca/modelo/año, garantía de fábrica vigente/vencida, nota; «Recordármelo» (si tiene tarea sin recordatorio), Editar, Quitar (hoja) · equipos · cuenta/casas/[id]/Casa.tsx:53 · textos
- [x] KCH-06 · «Garantías vigentes» → /cita/{num}/ayuda · gars · cuenta/casas/[id]/Casa.tsx:95 · texto
- [x] KCH-07 · historial: TERMINADO/CONFIRMADA, negocio, total, garantía → /cita/{num}; vacío «Sin trabajos todavía» · hist · cuenta/casas/[id]/Casa.tsx:57 · textos
- [x] KCH-08 · «Ver más» del historial (Cargando…) · sigue · cuenta/casas/[id]/Casa.tsx:100 · «Ver más»
- [x] KCH-09 · «Lo hice yo» + «Anotar»; filas con costo y equipo, «Quitar» (hoja); nota vacía · siempre · cuenta/casas/[id]/Casa.tsx:101 · textos
- [x] KCH-10 · «Ver más» de apuntes · sigue · cuenta/casas/[id]/Casa.tsx:106 · «Ver más»
- [x] KCH-11 · formulario equipo: qué es (chips de tipos), nombre, marca, modelo, año, garantía (fecha), nota; «Guardar equipo» / «Volver» · modo equipo · cuenta/casas/[id]/Casa.tsx:65 · textos
- [x] KCH-12 · formulario anotar: qué, fecha, ¿a cuál equipo?, costo (error si mal escrito), nota; «Guardar en el historial» · modo anotar · cuenta/casas/[id]/Casa.tsx:74 · textos
- [x] KCH-13 · formulario recordatorio: qué (si libre), fecha, repetir cada meses; «Crear recordatorio» · modo rec · cuenta/casas/[id]/Casa.tsx:82 · textos
- [x] KCH-14 · error arriba del formulario · fallo · cuenta/casas/[id]/Casa.tsx:63 · texto

## Mis seguros /cuenta/seguros — KS
- [x] KS-01 · sin seguros se abre directo el formulario (el vacío de KS-09 casi no se ve) · 0 seguros · cuenta/seguros/Seguros.tsx:20 · —
- [x] KS-02 · chips Medicaid, Medicare, CHIP, Trabajo/privado, No tengo seguro (con nota) · formulario · cuenta/seguros/Seguros.tsx:39 · chips
- [x] KS-03 · chips PLAN o COMPAÑÍA · según tipo · cuenta/seguros/Seguros.tsx:41 · chips
- [x] KS-04 · número opcional (20); solo se guardan los últimos 4 · con seguro · cuenta/seguros/Seguros.tsx:42 · input
- [x] KS-05 · Para mí / hijo / otra persona · formulario · cuenta/seguros/Seguros.tsx:44 · chips
- [x] KS-06 · «Guardar seguro»; errores «Elige tu seguro.» / «Elige tu plan.»; «Seguro guardado.» · formulario · cuenta/seguros/Seguros.tsx:27 · role=alert
- [x] KS-07 · «Volver» a la lista · hay seguros · cuenta/seguros/Seguros.tsx:47 · «Volver»
- [x] KS-08 · lista: nombre, PRINCIPAL, ••• últimos4, para quién; «Usar este», «Quitar» (hoja «¿Quitar este seguro?») · seguros · cuenta/seguros/Seguros.tsx:50 · textos
- [x] KS-09 · vacío «Sin seguros» · 0 (tras quitar el último) · cuenta/seguros/Seguros.tsx:55 · texto
- [x] KS-10 · «Agregar otro seguro»; «Agregar» (escritorio) · lista · cuenta/seguros/Seguros.tsx:57 · textos
- [x] KS-11 · nota de privacidad en ambas vistas · siempre · cuenta/seguros/Seguros.tsx:46 · texto

## Mis turnos /cuenta/turnos — KT
- [x] KT-01 · turnos: fecha·hora, lugar, dirección, apodo, personas; estados vivo APARTADO, llego, cancelado, cerrado, vencido · turnos · cuenta/turnos/MisTurnos.tsx:19 · EST
- [x] KT-02 · «Ver el lugar» → /n/{neg}, «Cancelar» · vivo y no ocupado · cuenta/turnos/MisTurnos.tsx:21 · textos
- [x] KT-03 · hoja «¿Cancelar este turno?» → «Cancelar turno» · Cancelar · cuenta/turnos/MisTurnos.tsx:16 · role=dialog
- [x] KT-04 · vacío «No tienes turnos» · 0 · cuenta/turnos/MisTurnos.tsx:22 · texto
- [x] KT-05 · filas «Puedes volver desde…» / «Por 24 horas eliges primero» · volver · cuenta/turnos/MisTurnos.tsx:23 · texto
- [x] KT-06 · nota de privacidad (se borran a 7 días) · siempre · cuenta/turnos/MisTurnos.tsx:24 · texto

## Mis cotizaciones /cuenta/cotizaciones — KQ
- [x] KQ-01 · vacío + «Ver negocios» · 0 · cuenta/cotizaciones/Cotizaciones.tsx:26 · texto
- [x] KQ-02 · estados esperando, respuestas, elegida (TOMADA si urgencia), vencida, cancelada, equipo · x.estado · cuenta/cotizaciones/Cotizaciones.tsx:20 · textos
- [x] KQ-03 · fila: Pieza/Traslado/Cotización/Urgencia/Pre-estimado #num, qué, Auto/Hogar, fecha, «n negocios · n respondieron» → /pre/{num} · filas · cuenta/cotizaciones/Cotizaciones.tsx:31 · #num
- [x] KQ-04 · «Ver más» / «Cargando…»; error «No se pudo cargar» · sigue · cuenta/cotizaciones/Cotizaciones.tsx:35 · texto

## Reseñas /cuenta/resenas — KR
- [~] KR-01 · chips «Escritas · n», «Por escribir · n» (?f=pend) · siempre · cuenta/resenas/Resenas.tsx:15 · chips (nombre y el número en gris solo si es mayor que 0; el nombre accesible sigue igual)
- [~] KR-02 · escrita: estrellas, fecha, VERIFICADA, texto, respuesta, «+n ÚTIL», RESPONDIDA / OCULTA POR TO’LATINO con motivo → /n/{biz}/resena/tuya · escritas · cuenta/resenas/Resenas.tsx:17 · textos («+n útil» no sale con 0; con más, «n lo vieron útil» en la línea de abajo)
- [x] KR-03 · «Ver mi reseña» · escrita · cuenta/resenas/Resenas.tsx:22 · texto
- [x] KR-04 · vacío escritas · 0 · cuenta/resenas/Resenas.tsx:23 · texto
- [x] KR-05 · por escribir: RESERVACIÓN/PEDIDO, fecha, «Escribir reseña» → /n/{biz}/resena?pedido= · pend · cuenta/resenas/Resenas.tsx:25 · texto
- [x] KR-06 · vacío «Nada por reseñar» · 0 · cuenta/resenas/Resenas.tsx:28 · texto

## Empleos /cuenta/empleos — KE
- [x] KE-01 · vacío + «Explorar negocios» · 0 · cuenta/empleos/Empleos.tsx:24 · texto
- [x] KE-02 · sección «Abiertas» (sent, seen, contact, interview) · st · cuenta/empleos/Empleos.tsx:25 · «Abiertas»
- [x] KE-03 · sección «Cerradas» · resto · cuenta/empleos/Empleos.tsx:26 · «Cerradas»
- [x] KE-04 · fila: puesto, etiqueta TAG_APP, negocio · núm · fecha, entrevista (· confírmala) → /solicitud/{num} · solicitudes · cuenta/empleos/Empleos.tsx:19 · a.num

## Vecinos /cuenta/vecinos — KVE
- [x] KVE-01 · ?l=siguiendo|seguidores|bloqueados y ?c= cursor · URL · cuenta/vecinos/page.tsx:19 · l
- [x] KVE-02 · menor de 18: nota, sin listas · !ok y menor · cuenta/vecinos/Vecinos.tsx:33 · texto
- [x] KVE-03 · sin Comunidad: «Entrar a la Comunidad» → /comunidad · !ok · cuenta/vecinos/Vecinos.tsx:34 · texto
- [x] KVE-04 · chips Siguiendo, Seguidores, Bloqueados y silenciados · en comunidad · cuenta/vecinos/Vecinos.tsx:29 · chips
- [x] KVE-05 · nota explicativa por lista · siempre · cuenta/vecinos/Vecinos.tsx:55 · textos
- [x] KVE-06 · fila: foto, nombre, rango o marca de anfitrión, lugar → /comunidad/v/{id} (no en bloqueados) · items · cuenta/vecinos/Vecinos.tsx:53 · x.id
- [x] KVE-07 · «Dejar de seguir» / «Seguir de nuevo» · siguiendo · cuenta/vecinos/Vecinos.tsx:42 · textos
- [x] KVE-08 · LO SIGUES o «Seguir también» · seguidores · cuenta/vecinos/Vecinos.tsx:45 · textos
- [x] KVE-09 · BLOQUEADO/SILENCIADO con «Desbloquear»/«Quitar silencio»; luego DESBLOQUEADO/SIN SILENCIO con «Deshacer» · bloqueados · cuenta/vecinos/Vecinos.tsx:47 · textos
- [x] KVE-10 · vacíos por lista / «No hay más» + «Ir a la Comunidad»/«Volver al principio» · 0 · cuenta/vecinos/Vecinos.tsx:62 · textos
- [x] KVE-11 · «Ver más» · d.mas · cuenta/vecinos/Vecinos.tsx:63 · texto

## Invita vecinos /cuenta/invitar — KI
- [x] KI-01 · código «NOMBRE-N» (o enlace) y texto a compartir con /i/{code} · siempre · cuenta/invitar/Invitar.tsx:20 · código
- [x] KI-02 · WhatsApp (wa.me) · siempre · cuenta/invitar/Invitar.tsx:22 · «WhatsApp»
- [x] KI-03 · SMS · siempre · cuenta/invitar/Invitar.tsx:23 · «Mensaje»
- [x] KI-04 · copiar → «Enlace copiado.»/«No se pudo copiar.» · siempre · cuenta/invitar/Invitar.tsx:24 · «Copiar enlace»
- [x] KI-05 · hoja nativa de compartir · siempre · cuenta/invitar/Invitar.tsx:26 · «Compartir»
- [x] KI-06 · nota Capitán, sin premios en dinero · siempre · cuenta/invitar/Invitar.tsx:27 · texto
- [x] KI-07 · «Tus invitados» n; PARTICIPA / SE UNIÓ · invitados · cuenta/invitar/Invitar.tsx:28 · textos
- [x] KI-08 · vacío «Todavía no invitas a nadie» · 0 · cuenta/invitar/Invitar.tsx:32 · texto

## Correo /cuenta/correo — KCO
- [x] KCO-01 · confirma con ?t= (un solo uso); pide sesión de la misma persona · URL · cuenta/correo/page.tsx:15 · t
- [x] KCO-02 · «Tu correo está confirmado» + «Ir a mi perfil» · ok · cuenta/correo/Correo.tsx:12 · texto
- [x] KCO-03 · «Ese enlace no sirve» + motivo + «Pedir otro» · !ok · cuenta/correo/Correo.tsx:13 · texto

## Perfil /cuenta/perfil — KPF
- [x] KPF-01 · nota «To'Latino quitó tu foto: motivo» · p.quitada · cuenta/perfil/Perfil.tsx:53 · texto
- [x] KPF-02 · «Así te ven»: foto, Nombre I., apodo; «Agregar/Cambiar foto», «Quitar» · siempre; Quitar si foto · cuenta/perfil/Perfil.tsx:54 · textos, input[type=file]
- [x] KPF-03 · subir foto («Foto lista.» / error) · archivo · cuenta/perfil/Perfil.tsx:34 · role=status
- [x] KPF-04 · formulario NOMBRE (24), APELLIDO (24), ¿CÓMO TE DICEN? (20), CORREO (120) con VERIFICADO/SIN VERIFICAR; errores por campo · siempre · cuenta/perfil/Perfil.tsx:57 · placeholders Ana, Rodríguez, Ej.: Anita, ana@correo.com
- [x] KPF-05 · «Confirma tu correo» + «Mandar el enlace» (sandbox «Abrir el enlace») · correo sin verificar y sin cambiar · cuenta/perfil/Perfil.tsx:64 · textos
- [x] KPF-06 · TELÉFONO · verificado, «Cambiar» → /cuenta/perfil/telefono · siempre · cuenta/perfil/Perfil.tsx:67 · «Cambiar»
- [x] KPF-07 · MI CIUDAD, «Ver» → /cuenta/ajustes/ciudad · siempre · cuenta/perfil/Perfil.tsx:68 · «Ver»
- [x] KPF-08 · nota privacidad (+ frase DoorDash) · drive encendido · cuenta/perfil/Perfil.tsx:69 · texto
- [x] KPF-09 · «Guardar cambios» (apagado sin cambios) y «Descartar» · escritorio · cuenta/perfil/Perfil.tsx:70 · textos
- [x] KPF-10 · «Guardar cambios»/«Guardando…» en barra · teléfono · cuenta/perfil/Perfil.tsx:75 · Mi cuenta · barra

## Cambiar número /cuenta/perfil/telefono — KTL
- [x] KTL-01 · indicador de 2 pasos · siempre · cuenta/perfil/telefono/Telefono.tsx:40 · «PASO 1 DE 2»
- [x] KTL-02 · número actual · paso 1 · cuenta/perfil/telefono/Telefono.tsx:52 · texto
- [x] KTL-03 · número nuevo; errores «Escribe los 10 números.», «Es el mismo número que ya tienes.», del servidor (cuenta existente) · paso 1 · cuenta/perfil/telefono/Telefono.tsx:53 · placeholder (570) 555-0199
- [x] KTL-04 · 3 filas «Qué pasa al cambiarlo» · paso 1 · cuenta/perfil/telefono/Telefono.tsx:54 · texto
- [x] KTL-05 · «Mandarme el código» (escritorio en acts, teléfono en barra) · 10 dígitos · cuenta/perfil/telefono/Telefono.tsx:60 · texto
- [x] KTL-06 · nota Sandbox con el código · pruebas · cuenta/perfil/telefono/Telefono.tsx:62 · «Sandbox: el código es»
- [x] KTL-07 · código 6 dígitos · paso 2 · cuenta/perfil/telefono/Telefono.tsx:63 · placeholder 482913
- [x] KTL-08 · «¿No te llegó?» → «Reenviar» · paso 2 · cuenta/perfil/telefono/Telefono.tsx:64 · «Reenviar»
- [x] KTL-09 · «Cambiar el número» · paso 2 · cuenta/perfil/telefono/Telefono.tsx:65 · texto
- [x] KTL-10 · «Confirmar cambio» → /cuenta/perfil · 6 dígitos · cuenta/perfil/telefono/Telefono.tsx:66 · texto
- [x] KTL-11 · número de cuenta baneada: «PEDIR QUE LO REVISEN» (20–máx letras), «Pedir que lo revisen», «Usar otro número» · rev · cuenta/perfil/telefono/Telefono.tsx:46 · textos
- [x] KTL-12 · estado de la revisión (en espera o mantenida) con número · rev sin ficha · cuenta/perfil/telefono/Telefono.tsx:49 · texto

## Avisos (configuración) /cuenta/avisos — KA
- [x] KA-01 · «En este teléfono»: no disponible con su porqué (app vieja, sin https, iPhone sin instalar, navegador) · est · cuenta/avisos/Avisos.tsx:79 · texto
- [x] KA-02 · interruptor «Avisos en este teléfono» (REVISANDO/ENCENDIDOS/BLOQUEADOS/APAGADOS) · disponible · cuenta/avisos/Avisos.tsx:80 · role=switch
- [x] KA-03 · nota bloqueados; «Abrir Ajustes» en app · negado · cuenta/avisos/Avisos.tsx:83 · texto
- [x] KA-04 · «Tus teléfonos con avisos»: nombre, desde, último aviso, ESTE, «Apagar» · disp · cuenta/avisos/Avisos.tsx:86 · «Apagar»
- [x] KA-05 · notas «Esto siempre te llega» y «Qué te llega» · siempre · cuenta/avisos/Avisos.tsx:89 · textos
- [x] KA-06 · interruptores ord, cit · siempre · cuenta/avisos/Avisos.tsx:51 · «Cómo va tu pedido», «Respuesta a tus reservaciones»
- [x] KA-07 · veh y casa · siempre · cuenta/avisos/Avisos.tsx:54 · «Recordatorios de tu carro», «Recordatorios de tu casa»
- [x] KA-08 · comcm, comrs, comrx, com, compush, dig (hora configurada), msg · siempre · cuenta/avisos/Avisos.tsx:58 · textos
- [x] KA-09 · evt, evtR (hora), evtG + nota de lo que no se apaga · siempre · cuenta/avisos/Avisos.tsx:66 · textos
- [x] KA-10 · emp, res (reseñas), hoy, of (ofertas), mailR, mailW · siempre · cuenta/avisos/Avisos.tsx:69 · textos
- [x] KA-11 · mkt Novedades (apagado de fábrica; «SIN SMS» si sms_promociones off) · siempre · cuenta/avisos/Avisos.tsx:75 · role=switch name «Novedades de To'Latino»
- [x] KA-12 · guarda al tocar; si falla, se revierte y avisa · interruptores · cuenta/avisos/Avisos.tsx:45 · «No se pudo guardar. Prueba de nuevo.»
- [x] KA-13 · Soporte: lo de tus casos siempre llega, con horario · siempre · cuenta/avisos/Avisos.tsx:99 · texto
- [x] KA-14 · interruptor «Hablar con El Compa por WhatsApp y SMS» · siempre · cuenta/avisos/Avisos.tsx:103 · role=switch
- [x] KA-15 · «Tus alertas» · siempre · cuenta/avisos/Avisos.tsx:107 · texto
- [x] KA-16 · mesas esperadas (ESPERANDO / SE LIBERÓ) con «Quitar» · mesas · cuenta/avisos/Avisos.tsx:108 · textos
- [x] KA-17 · horas esperadas en consultorio: «Ver las horas» (si avisada), «Quitar» · horas · cuenta/avisos/Avisos.tsx:113 · textos
- [x] KA-18 · tu número en la fila de hoy, «Ver mi lugar» · lugar · cuenta/avisos/Avisos.tsx:118 · texto
- [x] KA-19 · alertas de búsqueda y vacantes, YA TE AVISAMOS, «Quitar» · alertas · cuenta/avisos/Avisos.tsx:121 · texto
- [x] KA-20 · nota «No tienes alertas…» · nada · cuenta/avisos/Avisos.tsx:125 · texto
- [x] KA-21 · interruptor «De 10 PM a 7 AM» · siempre · cuenta/avisos/Avisos.tsx:126 · role=switch
- [x] KA-22 · tarjeta «Nunca publicidad por aquí.» · escritorio · cuenta/avisos/Avisos.tsx:128 · data-screen-label="Avisos · regla"

## Ajustes /cuenta/ajustes — KAJ
- [x] KAJ-01 · Idioma: «Español»/«English» (cookie tl_lang + cuenta) · siempre · cuenta/ajustes/Ajustes.tsx:32 · botones
- [x] KAJ-02 · interruptor «Letra más grande» · siempre · cuenta/ajustes/Ajustes.tsx:33 · role=switch name, [data-letra]
- [x] KAJ-03 · Mi ciudad → ciudad · siempre · cuenta/ajustes/Ajustes.tsx:36 · «CAMBIA CADA 30 DÍAS»
- [x] KAJ-04 · Avisos · siempre · cuenta/ajustes/Ajustes.tsx:37 · «Avisos»
- [x] KAJ-05 · Privacidad y seguridad · siempre · cuenta/ajustes/Ajustes.tsx:38 · texto
- [x] KAJ-06 · Pagos → /cuenta/pagos · siempre · cuenta/ajustes/Ajustes.tsx:40 · «Pagos»
- [x] KAJ-07 · fila de tu negocio (primero del menú) o «¿Tienes negocio?» → /publica · negocio · cuenta/ajustes/Ajustes.tsx:41 · textos
- [x] KAJ-08 · «Pasar mi negocio» → /cuenta/ajustes/negocio/{id}/pasar (de otro equipo) · dueño (uno por negocio) · cuenta/ajustes/Ajustes.tsx:44 · texto
- [x] KAJ-09 · «Cerrar sesión» con hoja · siempre · cuenta/ajustes/Ajustes.tsx:47 · texto
- [x] KAJ-10 · «Borrar mi cuenta» → borrar · siempre · cuenta/ajustes/Ajustes.tsx:48 · texto

## Mi ciudad /cuenta/ajustes/ciudad — KCI
- [x] KCI-01 · ciudad actual, n negocios, BLOQUEADA 30 DÍAS · !c.ok · cuenta/ajustes/ciudad/Ciudad.tsx:20 · texto
- [x] KCI-02 · DESDE y PUEDES CAMBIARLA (Ahora o fecha) · siempre · cuenta/ajustes/ciudad/Ciudad.tsx:21 · textos
- [x] KCI-03 · «Ciudades abiertas» con «Cambiar a esta» o «Desde el {fecha}» (toast 30 días) · otras · cuenta/ajustes/ciudad/Ciudad.tsx:24 · textos
- [x] KCI-04 · hoja «¿Cambiar tu ciudad a X?» → «Cambiar» · c.ok · cuenta/ajustes/ciudad/Ciudad.tsx:17 · role=dialog
- [x] KCI-05 · nota una sola ciudad · sin otras · cuenta/ajustes/ciudad/Ciudad.tsx:26 · texto
- [x] KCI-06 · «Mirar otra ciudad» → /ciudad · siempre · cuenta/ajustes/ciudad/Ciudad.tsx:27 · texto

## Borrar mi cuenta /cuenta/ajustes/borrar — KB
- [x] KB-01 · ya programado: «Tu cuenta se borra el …» (texto distinto si lo programó el equipo) · delete_at; d.admin · cuenta/ajustes/borrar/Borrar.tsx:60 · texto
- [x] KB-02 · «Cancelar el borrado» → /cuenta · programado y no admin · cuenta/ajustes/borrar/Borrar.tsx:62 · texto
- [x] KB-03 · indicador de 3 pasos · no programado · cuenta/ajustes/borrar/Borrar.tsx:90 · «PASO n DE 3»
- [x] KB-04 · motivo opcional (5 chips) · paso 1 · cuenta/ajustes/borrar/Borrar.tsx:93 · «Ya no la uso»
- [x] KB-05 · atajo «Ver avisos» · motivo avisos · cuenta/ajustes/borrar/Borrar.tsx:96 · texto
- [x] KB-06 · atajo «Mi ciudad» · motivo ciudad · cuenta/ajustes/borrar/Borrar.tsx:97 · texto
- [x] KB-07 · «Seguir» · paso 1 · cuenta/ajustes/borrar/Borrar.tsx:98 · «Seguir»
- [x] KB-08 · «Tu negocio(s)»: deja de recibir clientes, queda sin dueño, pierde Pro, estado del traspaso; «Pasarlo a otra persona»/«Ver el traspaso» → …/pasar · paso 2 y programado · cuenta/ajustes/borrar/Borrar.tsx:34 · textos
- [x] KB-09 · «Lo que tienes en curso»: SIGUE / SE CANCELA, enlace; «Ver los otros n en Mi cuenta» · curso · cuenta/ajustes/borrar/Borrar.tsx:45 · textos
- [x] KB-10 · fila «Se quita lo que escribiste» (conteos) y «Pierdes tus n monedas» · >0 · cuenta/ajustes/borrar/Borrar.tsx:55 · textos
- [x] KB-11 · lo que se va (perfil, reseñas, solicitudes, pedidos) · paso 2 · cuenta/ajustes/borrar/Borrar.tsx:104 · textos
- [x] KB-12 · nota 30 días · paso 2 · cuenta/ajustes/borrar/Borrar.tsx:110 · texto
- [x] KB-13 · «Seguir» (con llave) o «Mandarme el código»; «Atrás» · paso 2 · cuenta/ajustes/borrar/Borrar.tsx:111 · textos
- [x] KB-14 · «Borrar con {Face ID/huella}», «Mejor con un código», «Mejor no» · llave y dispositivo · cuenta/ajustes/borrar/Borrar.tsx:114 · textos
- [x] KB-15 · nota Sandbox código · pruebas · cuenta/ajustes/borrar/Borrar.tsx:119 · texto
- [x] KB-16 · código 6 dígitos, enviado al teléfono, error · paso 3 · cuenta/ajustes/borrar/Borrar.tsx:120 · placeholder 482913
- [x] KB-17 · «Borrar mi cuenta» / «Mejor no» → ajustes · paso 3 · cuenta/ajustes/borrar/Borrar.tsx:121 · textos

## Privacidad y seguridad /cuenta/ajustes/privacidad — KPR
- [x] KPR-01 · «Quién te ve»: teléfono solo el negocio; reseñas con inicial · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:62 · textos
- [x] KPR-02 · fila DoorDash · drive · cuenta/ajustes/privacidad/Privacidad.tsx:65 · texto
- [x] KPR-03 · llaves de acceso: nombre, SINCRONIZADA, última vez/agregada, «Quitar» (hoja); nota si no hay · llaves · cuenta/ajustes/privacidad/Privacidad.tsx:69 · «Llaves de acceso»
- [x] KPR-04 · «Agregar {método} en este dispositivo» / «Guardando…» · se ofrecen y el dispositivo puede · cuenta/ajustes/privacidad/Privacidad.tsx:73 · texto
- [x] KPR-05 · «Si alguien más usa tu teléfono»: interruptor «Ocultar lo de Doctores en Mi cuenta» · salud != null · cuenta/ajustes/privacidad/Privacidad.tsx:76 · role=switch
- [x] KPR-06 · interruptor «Buscar con la voz» · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:81 · role=switch
- [x] KPR-07 · sesiones: rótulo (navegador/app versión), ESTA, última vez, «Cerrar» (sin confirmación) · no la actual · cuenta/ajustes/privacidad/Privacidad.tsx:84 · «Cerrar»
- [x] KPR-08 · «Ver más» (de 20 en 20, «QUEDAN n») · >20 · cuenta/ajustes/privacidad/Privacidad.tsx:86 · texto
- [x] KPR-09 · «Dispositivos donde ya saliste» con «Olvidar» (hoja «¿Olvidar …?»), «Ver más», nota · salidos · cuenta/ajustes/privacidad/Privacidad.tsx:88 · textos
- [x] KPR-10 · «Descargar mis datos» → …/datos · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:95 · texto
- [x] KPR-11 · «Términos que aceptaste» → …/terminos · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:96 · texto
- [x] KPR-12 · «Borrar mi cuenta» · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:97 · texto
- [x] KPR-13 · «El Compa» → /ayuda/privacidad-de-el-compa · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:99 · texto
- [x] KPR-14 · → /privacidad · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:101 · texto
- [x] KPR-15 · nota · siempre · cuenta/ajustes/privacidad/Privacidad.tsx:102 · texto

## Descargar mis datos /cuenta/ajustes/privacidad/datos — KDA
- [x] KDA-01 · línea fija + nota «Lo de otras personas no viene» con «Borrar mi cuenta» · siempre · cuenta/ajustes/privacidad/datos/Datos.tsx:56 · texto
- [x] KDA-02 · vacío «Todavía no pediste tu archivo» · sin archivos · cuenta/ajustes/privacidad/datos/Datos.tsx:60 · texto
- [x] KDA-03 · estados del archivo: ARMANDO, LISTO (peso, vence, una vez), BAJADO, VENCIDO, NO SALIÓ · x.estado · cuenta/ajustes/privacidad/datos/comun.ts:17 · «Tu archivo está listo», «Estamos armando tu archivo»
- [x] KDA-04 · uno vivo a la vez y uno cada N días («Puedes pedir otro archivo el …») · viva / otro · cuenta/ajustes/privacidad/datos/comun.ts:27 · texto
- [x] KDA-05 · «Bajar» (POST, una vez); aviso sin señal · listo · cuenta/ajustes/privacidad/datos/Datos.tsx:59 · «Bajar»
- [x] KDA-06 · «Pedir con {método}» / «Mejor con un código» · puede y llave · cuenta/ajustes/privacidad/datos/Datos.tsx:65 · textos
- [x] KDA-07 · «Pedir mi archivo» (manda código), nota cada N días · puede · cuenta/ajustes/privacidad/datos/Datos.tsx:68 · texto
- [x] KDA-08 · código SMS, «Pedir mi archivo» / «Mejor no», Sandbox · paso código · cuenta/ajustes/privacidad/datos/Datos.tsx:61 · placeholder 482913

## Términos /cuenta/ajustes/privacidad/terminos — KTE
- [x] KTE-01 · nota + lista: término, versión, «ACEPTADO {fecha}» · L · cuenta/ajustes/privacidad/terminos/Terminos.tsx:13 · «ACEPTADO»
- [x] KTE-02 · vacío «Todavía no hay términos anotados» · 0 · cuenta/ajustes/privacidad/terminos/Terminos.tsx:15 · texto

## Pagos /cuenta/pagos — KPG
- [x] KPG-01 · tarjetas: marca ·· 4, VENCE, PREDETERMINADA, «Quitar» (sin agregar aquí) · tarjetas · cuenta/pagos/Pagos.tsx:72 · «Quitar»
- [x] KPG-02 · vacío «Sin tarjetas guardadas» · 0 · cuenta/pagos/Pagos.tsx:73 · texto
- [x] KPG-03 · hoja «¿Quitar …?» → «Quitar tarjeta»; «Tarjeta quitada.» · sin dependencias · cuenta/pagos/Pagos.tsx:28 · textos
- [x] KPG-04 · hoja con lo que paga esa tarjeta (pro, plan, renta, patrocinio, semana, mandao, retención, mesa, comida, cobro), enlaces, EN CURSO, botón soltar; «Usar otra tarjeta» o «Entendido» (sin Cancelar) · depende · cuenta/pagos/Pagos.tsx:39 · «todavía paga esto» / «todavía no se puede quitar»
- [x] KPG-05 · hoja «Método de pago» para elegir/agregar la sustituta (nota: hoy no se cobra) · Usar otra tarjeta · cuenta/pagos/Pagos.tsx:93 · data-screen-label="Método de pago"
- [x] KPG-06 · nota Stripe · siempre · cuenta/pagos/Pagos.tsx:74 · texto
- [x] KPG-07 · «Movimientos»: Cobrado, Retenido, Se soltó, Devuelto/en camino/sin hacer, No pasó el cobro; negocio, fecha, número, tarjeta, monto −/+; enlace · mov · cuenta/pagos/Pagos.tsx:77 · textos
- [x] KPG-08 · vacío «Sin movimientos» · 0 · cuenta/pagos/Pagos.tsx:86 · texto
- [x] KPG-09 · «Ver más antiguos» (?c=) y «Volver al principio» · mov.mas / ?c · cuenta/pagos/Pagos.tsx:87 · textos
- [x] KPG-10 · lista para elegir («Tu banco la rechazó», Vence, Predeterminada), «Agregar tarjeta…», «Usar {tarjeta}», nota reembolso; Cerrar/Escape · paso list · pago/MetodoPago.tsx:187 · textos
- [x] KPG-11 · alta: número, MM/AA, CVC, código postal, nombre; errores, «Falta: …», «Usar esta tarjeta»; Stripe cargando/fallo con «Reintentar»; notas sandbox; guardarSiempre (sin interruptor aquí) · paso add · pago/MetodoPago.tsx:218 · [data-bloque-tarjeta], [data-pago-fallo], [data-stripe]

## Silla (cuenta de cobro) /cuenta/silla/[id] — KSI
- [x] KSI-01 · solo quien renta esa silla; ?vuelta=1 regreso de Stripe · id · cuenta/silla/[id]/page.tsx:18 · 404
- [x] KSI-02 · conectada: banco terminado en …, «Ver mi silla» → /n/{neg}/silla/{n} · estado enabled · cuenta/silla/[id]/Silla.tsx:25 · texto
- [x] KSI-03 · «Conectar mi cuenta» / «Terminar de conectar» / «Abriendo…» → Stripe · none/pending/restricted · cuenta/silla/[id]/Silla.tsx:26 · texto
- [x] KSI-04 · SILLA, ESTADO (Conectada, Stripe pide un dato, Sin terminar, Sin conectar), DEPÓSITO · siempre · cuenta/silla/[id]/Silla.tsx:28 · textos
- [x] KSI-05 · nota «Todavía falta completar el alta» y error · vuelta / error · cuenta/silla/[id]/Silla.tsx:31 · role=alert

## Avisos de moderación /cuenta/moderacion — KMO
- [x] KMO-01 · ?k=&id= abre uno; pide sesión (no nombre); noindex · URL · cuenta/moderacion/page.tsx:17 · k,id
- [x] KMO-02 · vacío «Nada por aquí» · nada · cuenta/moderacion/Moderacion.tsx:95 · texto
- [x] KMO-03 · «Avisos de derechos de autor» → /cuenta/derechos/{num} · derechos · cuenta/moderacion/Moderacion.tsx:97 · texto
- [x] KMO-04 · «Tus fotos sin publicar»: miniatura, motivo, estado (UNA PERSONA LA VA A MIRAR, PUBLICADA, SE MANTIENE, EN REVISIÓN, NO SE PUBLICÓ, OCULTA), plazo · fotoRev · cuenta/moderacion/Moderacion.tsx:101 · textos
- [x] KMO-05 · «Lo que ocultamos o sancionamos»: APELACIÓN EN REVISIÓN / LEVANTADA / SE MANTIENE / APELA HASTA EL · items · cuenta/moderacion/Moderacion.tsx:108 · textos
- [x] KMO-06 · «Apelaciones decididas» · decididas · cuenta/moderacion/Moderacion.tsx:115 · texto
- [x] KMO-07 · «No encontramos este aviso» + «Ver mis avisos» · id no encontrado · cuenta/moderacion/Moderacion.tsx:36 · texto
- [x] KMO-08 · nota de foto: rechazada / oculta por reportes / en revisión · fr.estado · cuenta/moderacion/Moderacion.tsx:50 · textos
- [x] KMO-09 · nota del aviso: levantada, terminada, volvió, oculto automático, efecto de sanción, «Solo tú lo ves» · a.fin, a.auto · cuenta/moderacion/Moderacion.tsx:56 · textos
- [x] KMO-10 · TU {cosa}, CUÁNDO, TERMINA/TERMINÓ, PUEDES APELAR HASTA, DÓNDE («Abrir») · según dato · cuenta/moderacion/Moderacion.tsx:62 · textos
- [x] KMO-11 · fila de la foto (miniatura solo si en revisión) · fr / media · cuenta/moderacion/Moderacion.tsx:70 · «SOLO TÚ LA VES»
- [x] KMO-12 · tu apelación/pedido {núm}: en espera 72 h, Tenías razón, Se mantiene; LO QUE ESCRIBISTE, ENVIADA, DECIDIDA · apelacion · cuenta/moderacion/Moderacion.tsx:72 · «Tu apelación ·»
- [x] KMO-13 · oculto por derechos de autor: «Contestar» · a.derechos · cuenta/moderacion/Moderacion.tsx:81 · texto
- [x] KMO-14 · formulario POR QUÉ ES UN ERROR / POR QUÉ ESTÁ BIEN, contador y mínimo, «Enviar apelación»/«Pedir revisión»/«Enviando…» · puede apelar (14 días, una vez) · cuenta/moderacion/Moderacion.tsx:83 · getByLabel, botón
- [x] KMO-15 · nota plazo vencido · !puedeApelar y sin fin · cuenta/moderacion/Moderacion.tsx:89 · texto

## Aviso de derechos de autor /cuenta/derechos/[numero] — KDR
- [x] KDR-01 · «No encontramos este aviso» + «Ver mis avisos» · ajeno · cuenta/derechos/Contestar.tsx:18 · texto
- [x] KDR-02 · estado: lo ocultamos / algo sigue oculto / ya se ve · items.status · cuenta/derechos/Contestar.tsx:21 · textos
- [x] KDR-03 · QUIÉN AVISÓ, LA OBRA, DESDE; lista de cosas OCULTO / SE VE · siempre · cuenta/derechos/Contestar.tsx:23 · textos
- [x] KDR-04 · estados de la respuesta: received, sent (fechas), lawsuit, rejected, incomplete (motivo) · contra.status · cuenta/derechos/Contestar.tsx:26 · textos
- [x] KDR-05 · «Contestar» (plazo): nombre, dirección, teléfono, 3 declaraciones, firma, advertencia, «Mandar mi respuesta» · a.puede · cuenta/derechos/Contestar.tsx:31 · PanelBloques

## Bandeja de notificaciones /avisos — KN
- [x] KN-01 · abrirla apaga el número de la campana; ?antes= cursor · sesión con nombre · avisos/page.tsx:18 · —
- [x] KN-02 · vacío «No tienes notificaciones» · 0 · avisos/Bandeja.tsx:61 · texto
- [x] KN-03 · «Nuevas» + «Marcar todo como leído» · sin leer · avisos/Bandeja.tsx:62 · texto exacto
- [x] KN-04 · «Anteriores» · leídas · avisos/Bandeja.tsx:63 · texto
- [x] KN-05 · aviso: ícono por plantilla, título, NUEVA, hace cuánto, texto · siempre · avisos/Bandeja.tsx:57 · «NUEVA»
- [x] KN-06 · tocar: marca leído y va al href del servidor · fila · avisos/Bandeja.tsx:32 · role=link
- [x] KN-07 · botones de recordatorio de carro: Reservar, Ya lo hice (va con &hecho=1), En 2 semanas, No me avises (sin hoja de confirmar) · tpl veh_recordatorio · avisos/Bandeja.tsx:47 · textos
- [x] KN-08 · casa: Buscar quien lo haga, Ya lo hice, En 2 semanas, No me avises (sin hoja) · tpl casa_recordatorio · avisos/Bandeja.tsx:38 · textos
- [x] KN-09 · lo nuevo entra en vivo · abierta · avisos/Bandeja.tsx:31 · —
- [x] KN-10 · «Ver más» · d.sig · avisos/Bandeja.tsx:64 · texto
- [x] KN-11 · «Volver a las más recientes» · ?antes · avisos/Bandeja.tsx:65 · texto
- [x] KN-12 · nota + «Avisos» → /cuenta/avisos; volver a /cuenta · siempre · avisos/Bandeja.tsx:66 · APP-NOTIF
