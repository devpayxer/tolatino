# Cliente nuevo, sección 6 · presupuestos, urgencias, viajes, planes y comida para otro día: lista de funciones de hoy, marcada

Regla LV: diseño nuevo con las mismas funciones. `[x]` = está en la pantalla nueva y hace lo mismo. `[~]` = está, con otra forma o en otro sitio; se dice cuál.
`[ ]` = falta; lo decide el fundador. Todo va detrás de `cliente.limpio`, apagado. Rutas bajo `apps/web/app/(app)/`. Marcado leyendo el código; lo visto en pantalla está en las capturas.
Comparado (BU), como dice el plan: Thumbtack y Angi (presupuestos), Hotplate (ventas con fecha).

Repasada el 31 dic contra el código, después de igualar las pantallas al modelo aprobado (MJ).

## Sección 6 · Lo que hacen HOY las pantallas (inventario, rama claude/carril-cliente-pedidos)

## 1. /emergencia (carpeta `emergencia/`)
- [x] EM-01 · Título «Auxilio en carretera» o «Emergencia en casa»; se ve sin cuenta; ?r=auto (o ek que empieza por u:) = auto; ?b= negocio de origen; ?ek= tipo preelegido · siempre · page.tsx:1-43 · APP-NEG-AUTO-EMERGENCIA / APP-NEG-HOGAR-EMERGENCIA (emergencia/limpio/Vista.tsx:46)
- [x] EM-02 · Hogar: volver a /n/{id}?tab=svc o / · siempre · Emergencia.tsx:78 · «Volver» (emergencia/limpio/Vista.tsx:45-46)
- [~] EM-03 · Hogar: título y subtítulo «se manda a los Pro 24/7 que llegan a tu casa» · siempre · Emergencia.tsx:79-80 · «Emergencia en casa» — se fueron el subtítulo y los pasos: ya no dice que se manda a los Pro 24/7 que llegan a tu casa; queda «El primero que acepta, va…» en la columna (emergencia/limpio/Vista.tsx:70-71)
- [x] EM-04 · Hogar: nota 911 (gas, chispas, humo) · siempre · Emergencia.tsx:83 · «Emergencia · 911» (emergencia/limpio/Piezas.tsx:15-16)
- [~] EM-05 · Hogar: tarjeta «Tu casa» obligatoria, Agregar/Cambiar (hoja HojaCasa si viene de un negocio; si no, /cuenta/direcciones?volver=/emergencia) · siempre; sin sesión manda a /entrar · Emergencia.tsx:85-90 · «TU CASA · OBLIGATORIO» — fila «Agrega tu casa» y botón con ese texto; sin «OBLIGATORIO» ni «Hace falta para saber quién llega» (emergencia/limpio/Vista.tsx:36,60)
- [x] EM-06 · CONSERVAR casa sin ubicar: aviso CASA_SIN_PUNTO · casa.zona = sin_punto_destino · Emergencia.tsx:45,102 (texto lib/zona-texto.ts:5) · CASA_SIN_PUNTO (emergencia/limpio/Vista.tsx:52; Emergencia.tsx:50)
- [~] EM-07 · Hogar: «¿Qué pasa?», chips ELIGE UNO · siempre · Emergencia.tsx:94-96 · «ELIGE UNO» — «¿Qué pasa?» con botones grandes y dibujo; sin «ELIGE UNO» ni frase de ayuda (emergencia/limpio/Vista.tsx:50-51)
- [~] EM-08 · Hogar: alcance con «Salida con recargo: {rango}» · tipo elegido y hay quien llegue · Emergencia.tsx:99-101 · data-pieza="alcance" — «La salida, ya con el recargo de urgencia» + cuántos (emergencia/limpio/Vista.tsx:51)
- [x] EM-09 · Hogar: «Ningún negocio Pro 24/7 llega ahora a tu casa» · sin alcance · Emergencia.tsx:45,102 · data-pieza="sin-alcance" (emergencia/limpio/Vista.tsx:52)
- [x] EM-10 · Hogar: preguntas del servicio (seguro Sí/No y hasta 3) y aviso fijo · según el tipo · Emergencia.tsx:104-107 · PreguntasServicio (ver COM-02) (emergencia/limpio/Vista.tsx:55)
- [~] EM-11 · Hogar: nota opcional (300) y «Cómo entrar · si no estás» (80) · siempre · Emergencia.tsx:108-113 · «CUÉNTALES · OPCIONAL» — «Cuéntales si quieres» y «Cómo entrar»; contador solo pasado 240; sale solo cuando alguien puede llegar (emergencia/limpio/Vista.tsx:63-65)
- [~] EM-12 · Hogar: hasta 3 fotos, subir y quitar, «Subiendo…», error «No se pudo subir la foto.» · siempre · Emergencia.tsx:53,119-123 · «Quitar foto» — sin contador; salen solo cuando alguien puede llegar (emergencia/limpio/Vista.tsx:66)
- [~] EM-13 · Hogar: «Cómo funciona», 3 pasos (se manda, el primero que acepta va, hoy no se cobra; la salida se paga al terminar) · siempre · Emergencia.tsx:63-65,128 · «CÓMO FUNCIONA» — sin título «Cómo funciona» ni 3 pasos; en la columna «Hoy no se cobra nada», «La salida · Se paga al terminar» (si hay rango) y «Si hace falta más trabajo, te dan el precio antes» (emergencia/limpio/Vista.tsx:70-73)
- [~] EM-14 · Hogar: barra «TE FALTA ·» (Elige qué pasa / Agrega tu casa) o «HOY NO SE COBRA NADA»; botón «Pedir ayuda ahora»/«Enviando…» a pedirEmergencia y /pre/{numero}; sin sesión /entrar?volver= · teléfono fija, escritorio en línea · Emergencia.tsx:46-48,61,70-72,136 · «Emergencia · barra» — el propio botón dice lo que falta («Escoge qué pasa», «Agrega tu casa»); sin «Te falta» (emergencia/limpio/Vista.tsx:36)
- [x] EM-15 · CONSERVAR límite diario/abiertas: error del servidor (role=alert) y lista «llama directo» · tope o nadie (acciones.ts devuelve llamar; lib/solicitudes.ts:369-370 sol_em_dia) · Emergencia.tsx:50-62, acciones.ts:1-53 · LlamaDirecto (emergencia/limpio/Vista.tsx:65-66)
- [~] EM-16 · Auto: volver, título «Auxilio en carretera», «a donde estés» · r=auto · EmergenciaAuto.tsx:98-100 · APP-NEG-AUTO-EMERGENCIA — se fue el subtítulo «a donde estés» (emergencia/limpio/Vista.tsx:45-46)
- [x] EM-17 · CONSERVAR servicio a domicilio: «Dónde está tu carro» (direcciones guardadas, otra, mi ubicación, pin, referencia) · siempre · EmergenciaAuto.tsx:101-102 · data-pieza="lugar-carro" (COM-04) (emergencia/limpio/Vista.tsx:56)
- [x] EM-18 · Auto: nota 911 · siempre · EmergenciaAuto.tsx:103 · «Emergencia · 911» (emergencia/limpio/Vista.tsx:48)
- [~] EM-19 · Auto: chips del tipo de problema · siempre · EmergenciaAuto.tsx:106-108 · «ELIGE UNO» (emergencia/limpio/Vista.tsx:48) — botones grandes; sin «ELIGE UNO» (emergencia/limpio/Vista.tsx:48)
- [~] EM-20 · Auto: «Buscando quién llega…» (espera 400 ms), error de alcance, «SALIDA {rango}» · lugar y tipo elegidos · EmergenciaAuto.tsx:111-114 · data-pieza="alcance" / "error-alcance" — rango de salida dicho como etiqueta + monto (emergencia/limpio/Vista.tsx:49-51)
- [x] EM-21 · Auto: «Ningún negocio Pro 24/7 llega ahora…» y «Llamar al negocio» (tel:) si no hay lista y vino de un negocio · sin alcance · EmergenciaAuto.tsx:68,88,115-116 · data-pieza="sin-alcance" (emergencia/limpio/Vista.tsx:52)
- [~] EM-22 · Auto: chips «Tu vehículo» (el predeterminado marcado) · tiene vehículos · EmergenciaAuto.tsx:118 · «TU VEHÍCULO» — «Tu carro si quieres» con «Agregar/Otro» (emergencia/limpio/Vista.tsx:61)
- [x] EM-23 · Auto: «¿A dónde lo llevamos?» opcional (120) · tipo u:grua · EmergenciaAuto.tsx:120-121 · «A dónde lo llevamos» (emergencia/limpio/Vista.tsx:59)
- [x] EM-24 · Auto: nota 300 (oculta si nadie llega) · hay alcance · EmergenciaAuto.tsx:124-125 · «CUÉNTALES · OPCIONAL» (emergencia/limpio/Vista.tsx:58)
- [~] EM-25 · Auto: hasta 3 fotos, subir/quitar, error · siempre · EmergenciaAuto.tsx:75,131-135 · «Quitar foto» — sin contador; salen solo cuando alguien puede llegar (emergencia/limpio/Vista.tsx:66)
- [~] EM-26 · Auto: cómo funciona (se paga al negocio al terminar) · siempre · EmergenciaAuto.tsx:85-87,140 · «CÓMO FUNCIONA» — en la columna: hoy no se cobra y la salida se paga al terminar (emergencia/limpio/Vista.tsx:70-73)
- [x] EM-27 · Auto: error de envío · falla el servidor · EmergenciaAuto.tsx:143 · data-pieza="error-envio" (emergencia/limpio/Vista.tsx:65)
- [~] EM-28 · Auto: «TE FALTA» (Dinos dónde está tu carro / Elige qué pasa) · incompleto · EmergenciaAuto.tsx:67,90 · data-pieza="falta" (emergencia/limpio/Vista.tsx:37) — el botón dice «Escoge qué pasa» / «Dinos dónde está tu carro» (emergencia/limpio/Vista.tsx:36)
- [x] EM-29 · Auto: barra y «Pedir ayuda ahora» a /pre/{n}; sin sesión /entrar · teléfono barra, escritorio en línea · EmergenciaAuto.tsx:37,83,91-92,147 · «Emergencia · barra» (emergencia/limpio/Vista.tsx:38,74)
- [~] EM-30 · «Llama directo»: tarjetas «ATIENDE 24/7 · A MENOS DE 1 MI / A n MI», teléfono bonito, tel: o /n/{id} · tope o nadie · LlamaDirecto.tsx:16,31,41 · data-llamar, «Emergencia · llama directo» — «Atiende 24/7, a menos de 1 mi» + Llamar (emergencia/limpio/llamar.ts)
- [~] EM-31 · Barra «Ver a quién llamar» que baja a la lista · hay lista · LlamaDirecto.tsx:43 · data-pieza="barra-llamar" — el botón de la barra va sin la frase de arriba (emergencia/limpio/Vista.tsx:36)
- [x] EM-32 · Confirmación de precio: «EL PRECIO CAMBIÓ» / «CONFIRMA EL PRECIO», precio nuevo, máximo visto, cuántos pueden ir, «Todavía no se ha mandado nada.» · el precio de salida subió o no se vio · PrecioCambio.tsx:19-25 · data-pieza="precio-cambio" (role=alert) (emergencia/limpio/Vista.tsx:74)
- [x] EM-33 · «Mandarla con este precio» / «Ahora no» (auto vuelve a preguntar alcance; hogar refresca) · en EM-32 · PrecioCambio.tsx:28-29 · texto exacto (emergencia/limpio/Piezas.tsx:20-35)
- [x] EM-34 · Refresco al cambiar la casa · hogar · Emergencia.tsx (efectos l.30-62) · refrescar(router) (Emergencia.tsx:40, misma lógica)

### Estado de urgencia (UrgenciaEstado.tsx; lo usan /pre/[num] y la cita)
- [x] EM-35 · «BUSCANDO A OTRO» (no tienes que hacer nada) · sent tras caerse uno · UrgenciaEstado.tsx:28-31 · «Estamos buscando a otro» (textos compartidos cabezaSolicitud/cabezaCita) — en /pre los textos y botones salen de emergencia/limpio/Estado.tsx; en la cita, de UrgenciaEstado.tsx
- [~] EM-36 · «YA NO VA NADIE» / «NADIE DISPONIBLE» (mandar otra vez, llamar) · nobody · UrgenciaEstado.tsx:33-36 · texto (textos compartidos cabezaSolicitud/cabezaCita) — en /pre: «Nadie pudo ir», con mandar otra vez y llamar (emergencia/limpio/Estado.tsx)
- [x] EM-37 · «La cancelaste» / «{negocio} la canceló» / «Se canceló» · cancelled · UrgenciaEstado.tsx:41-42 · texto (textos compartidos cabezaSolicitud/cabezaCita) — en /pre los textos y botones salen de emergencia/limpio/Estado.tsx; en la cita, de UrgenciaEstado.tsx
- [~] EM-38 · «DIJERON QUE NO HABÍA NADIE», «TERMINADA», «CANCELADA», «CERRADA» · según visita · UrgenciaEstado.tsx:48-55 · texto (textos compartidos cabezaSolicitud/cabezaCita) — en /pre desde emergencia/limpio/Estado.tsx; en «Dicen que no había nadie» ya no sale «no te cuesta nada» (emergencia/limpio/Estado.tsx:63-64)
- [~] EM-39 · «¿YA LLEGÓ?» (prometió llegar a las X) / «MARCÓ QUE LLEGÓ» / «YA LLEGÓ» · hora prometida pasada o marcada · UrgenciaEstado.tsx:56-58 · texto (UrgenciaEstado.tsx:89-97) — en /pre: «¿Ya llegó?» / «Ya llegó»; con la hora pasada ya no dice que buscar a otro no cuesta nada (emergencia/limpio/Estado.tsx:39-40)
- [x] EM-40 · «VA EN CAMINO», «LA TOMÓ OTRO» · confirmed / taken · UrgenciaEstado.tsx:70-81 · texto (UrgenciaEstado.tsx:122-125) — en /pre los textos y botones salen de emergencia/limpio/Estado.tsx; en la cita, de UrgenciaEstado.tsx
- [~] EM-41 · Botones «Buscar a otro», «Pedir otra urgencia» (/emergencia), «Llamar a {negocio}», «Ya no la necesito» · según estado · UrgenciaEstado.tsx:87-95 · data-pieza="urgencia-botones" (UrgenciaEstado.tsx:141-147) — botones y filas en emergencia/limpio/Estado.tsx:62-77; «Pedir otra urgencia» ya no llega con el tipo escogido (emergencia/limpio/Estado.tsx:34)
- [x] EM-42 · «La dirección» que el negocio dijo que no encuentra y «La dirección está bien» · negocio avisó · UrgenciaEstado.tsx:104-117 · data-pieza="urgencia-direccion" (UrgenciaEstado.tsx:141-147) — en /pre los textos y botones salen de emergencia/limpio/Estado.tsx; en la cita, de UrgenciaEstado.tsx
- [x] EM-43 · Versión dentro de la cita: refresco 30 s, 911, «Ver a quién llamar» / «Ver tu urgencia» · sent/taken/confirmed · UrgenciaEstado.tsx:123-131 · «Emergencia · 911» (UrgenciaEstado.tsx:138)

## 2. /pre/[num] (carpeta `pre/[num]/`)
- [x] PRE-01 · Sin sesión a /entrar?volver=; número ajeno = 404; modo pieza/traslado/(cotizar y auto) usa SolicitudAuto, si no Solicitud (con urgencia si es emergencia) · siempre · page.tsx:16 · «Tu pre-estimado» (pre/[num]/limpio/Vista.tsx:60-62)

### Hogar y pre-estimado (Solicitud.tsx)
- [~] PRE-02 · Cabecera «PRE-ESTIMADO #» / «PRESUPUESTOS #» / «EMERGENCIA #» y «Volver al negocio» · siempre · Solicitud.tsx:154-156 · APP-NEG-AUTO-PREEST-ESTADO / APP-NEG-HOGAR-PREEST-ESTADO — título «Urgencia/Presupuesto/Precio con fotos N», sin «#» ni negocio/dirección bajo el título (pre/[num]/limpio/Vista.tsx:60)
- [x] PRE-03 · Refresco: 5 s urgencia enviada, 30 s tomada, 15 s resto (solo en vivo) · st sent/answered/taken · Solicitud.tsx:38-40 · setInterval (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [~] PRE-04 · «ENVIADO · Esperando a {quien}», «Responde a más tardar el …» (plazo) · sent · Solicitud.tsx:49-51 · «ENVIADO» (cabeza compartida; pre/[num]/limpio/Vista.tsx:62) — «Ya lo tienen», «contesta antes del {fecha}» (pre/[num]/limpio/Vista.tsx)
- [x] PRE-05 · «TU PRE-ESTIMADO» (rango) · rng · Solicitud.tsx:52,64 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-06 · «HAY QUE VERLO» · see · Solicitud.tsx:53,64 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-07 · «NO LO HACEN» + otros negocios · no · Solicitud.tsx:54,65 · texto (pre/[num]/limpio/Vista.tsx:60-62)
- [x] PRE-08 · «SIN RESPUESTA» (mandar otra vez u otro negocio) · exp · Solicitud.tsx:55 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-09 · «RESERVASTE» (la cita lleva el pre-estimado) · used · Solicitud.tsx:56,66 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-10 · «VENCIÓ» (valía 7 días) · ven · Solicitud.tsx:58 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-11 · «YA NO ESTÁ DISPONIBLE», no se cobró · fue · Solicitud.tsx:60 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-12 · «CANCELADO · Ya no lo necesitas» · cx · Solicitud.tsx:61 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [~] PRE-13 · Varios (pq): «ENVIADA a N», plazo «Tienen hasta el…» · sent · Solicitud.tsx:73 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62) — a varios ya no sale la fecha límite, sale «Contestan en N horas» (pre/[num]/limpio/Vista.tsx)
- [x] PRE-14 · pq: «RESPONDIERON k DE n» · part · Solicitud.tsx:74 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [~] PRE-15 · pq: «YA RESPONDIERON TODOS · Desde X / Nadie lo hace» · all · Solicitud.tsx:75 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62) — «Ya tienes N precios» / «Nadie te dio un precio»; sin «Desde $X» arriba (pre/[num]/limpio/Vista.tsx)
- [x] PRE-16 · pq: «SIN PRECIO / SIN RESPUESTA», «YA NO ESTÁ DISPONIBLE», «RESERVASTE», «CANCELADA», «VENCIÓ» · exp/fue/used/cx/ven · Solicitud.tsx:72,76-79 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-17 · pq: «ELIGE OTRO» / «SIN OTRO PRECIO» (uno se cayó, el precio de otro sigue) · solto · Solicitud.tsx:69,82-84 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-18 · Urgencia: «BUSCANDO QUIEN VAYA» · sent · Solicitud.tsx:87-90 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [~] PRE-19 · Urgencia: «ACEPTÓ · VA EN CAMINO», «Llega en unos N min. Salida $ (recargo)» · taken · Solicitud.tsx:91,104 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62) — «Ya va alguien» / «Viene en camino», «Llega cerca de las X»; salida y recargo en «Lo que mandaste» (emergencia/limpio/Estado.tsx, pre/[num]/limpio/Vista.tsx)
- [x] PRE-20 · Urgencia: «NADIE DISPONIBLE · Nadie aceptó en {min}», «CANCELADA», «CERRADA» por el equipo con motivo · exp/cx/cerrada · Solicitud.tsx:92-103 · texto (cabeza compartida; pre/[num]/limpio/Vista.tsx:62)
- [x] PRE-21 · Tarjeta de estado · siempre · Solicitud.tsx:160 · «Pre-estimado · estado» (pre/[num]/limpio/Vista.tsx:62)
- [~] PRE-22 · 911 y bloques de urgencia (dirección, botones EM-41/42) · urgencia · Solicitud.tsx:166 · «Emergencia · 911» (pre/[num]/limpio/Vista.tsx:65,72-73) — el aviso del 911 ya no sale en los estados cerrados (emergencia/limpio/Estado.tsx:57); dirección y botones igual
- [~] PRE-23 · «Ver en camino» / «Ver tu visita» a /cita/{cita} · urgencia tomada con cita · Solicitud.tsx:169 · texto (pre/[num]/limpio/Vista.tsx:67) — queda «Ver tu visita» (emergencia/limpio/Estado.tsx)
- [~] PRE-24 · Lista «a quién» (LLAMA DIRECTO / SE LO MANDAMOS A; «ESPERANDO · SALIDA $ · LLEGA EN ~N MIN») · urgencia · Solicitud.tsx:171-173 · «Emergencia · a quién» — «Le avisamos a» con salida y minutos, sin «Esperando» (emergencia/limpio/Estado.tsx:72)
- [~] PRE-25 · Comparar presupuestos: filas por negocio, se toca para reservar (desactivada salvo rng/see) · pq · Solicitud.tsx:179-181 · «Presupuestos · comparar» — tarjetas con «Preguntar» y «Escoger»; sin la frase «Compara y escoge uno» (pre/[num]/limpio/Vista.tsx)
- [~] PRE-26 · Estado de cada fila: YA NO ESTÁ DISPONIBLE, ESPERANDO RESPUESTA, NO HACE ESTE TRABAJO, VENCIÓ, NO RESPONDIÓ, NO PUEDE TOMARLO, CERRADO, CANCELADO SIN RESPUESTA, VISITA $, ELEGIDO, EL MÁS BAJO, HAY QUE VERLO · por st del destino · Solicitud.tsx:182-184 · texto — estados en frase solo mientras está abierta; ya escogida, vencida o cancelada no se dibuja la lista; sin insignia «Elegido»; «El más bajo» solo con 2 precios o más (pre/[num]/limpio/Vista.tsx)
- [x] PRE-27 · Qué incluye / qué puede cambiar y «Vale hasta el…» por fila · fila con precio · Solicitud.tsx:189-192 · data-pieza cot-inc / cot-chg (pre/[num]/limpio/Vista.tsx:39)
- [~] PRE-28 · Respuesta: «RESPUESTA DE», nota, LO QUE INCLUYE EL RANGO, LO QUE PUEDE CAMBIARLO, «Válido 7 días», «Suele tardar» · rng/see · Solicitud.tsx:196-205 · «Pre-estimado · respuesta» — con rango está todo; en «Hay que verlo» de un solo negocio ya no salen «Puede cambiarlo», «Tardan» ni «Vale hasta» (pre/[num]/limpio/Vista.tsx)
- [~] PRE-29 · CTA «Reservar con este pre-estimado» / «Reservar el diagnóstico · $» / «Reservar la visita · $» / «Reservar para que lo vean» a /n/{b}?tab=svc&of=&pre= · rng/see · Solicitud.tsx:113-121 · texto — «Reservar» / «Reservar el diagnóstico» / «la visita» / «para que lo vean»; el precio va en la caja de arriba (pre/[num]/limpio/Vista.tsx)
- [~] PRE-30 · Pasos (Enviado, Respuesta, Reservas / En camino) · siempre · Solicitud.tsx:108-114 · OrderTracker (pre/[num]/limpio/Vista.tsx:63) — en presupuestos no hay pasos, lo dice la cabecera; en urgencia: Aceptó, En camino, Llegó (emergencia/limpio/Estado.tsx)
- [x] PRE-31 · «LO QUE MANDASTE»: VEHÍCULO, CASA, DÓNDE ESTÁ TU CARRO (CONSERVAR domicilio), DESTINO, QUÉ PASA/SERVICIO, DÓNDE, MEDIDAS, respuestas, SEGURO, LUCES, CÓDIGO, EQUIPO, LES CONTASTE, CÓMO ENTRAR, PARA y fotos · según lo enviado · Solicitud.tsx:123-138,211 · «LO QUE MANDASTE» (pre/[num]/limpio/Vista.tsx:86-87)
- [~] PRE-32 · «LO HACEN EN TU CIUDAD» a /n/{id}?tab=svc · no lo hacen · Solicitud.tsx:219-220 · texto (pre/[num]/limpio/Vista.tsx:79) — filas de negocios sin el título «Lo hacen en tu ciudad» (pre/[num]/limpio/Vista.tsx)
- [~] PRE-33 · «Buscar otro negocio» a /c/{categoria}; «Ya no lo/los/la necesito»; «Pedirlo/Mandarlo/Mandarla otra vez» (reenviar); «Pedir otra urgencia» (/emergencia?r=&ek=); «Preguntar algo» (/cuenta/mensajes/{id}); «Ver tu visita/cita» (/cita/) · según st · Solicitud.tsx:140-150 · texto — «Ya no lo necesito» (un solo texto), «Buscar otro negocio», «Preguntar algo», «Ayuda» (pre/[num]/limpio/Vista.tsx); «Pedir otra urgencia» sin tipo escogido
- [~] PRE-34 · Confirmación «¿Cancelar esta solicitud?» (No, dejarla abierta / Sí, cancelarla) · al tocar «Ya no…» · Solicitud.tsx:226-229 · data-pieza="cancelar-solicitud" (pre/[num]/limpio/Vista.tsx:80) — hoja «¿Ya no lo necesitas?» con «Sí, cerrarla» / «No, volver» (pre/[num]/limpio/Vista.tsx, SeguroHoja)
- [x] PRE-35 · CONSERVAR límites: error al reenviar (solicitudes abiertas y por día; lib/solicitudes.ts:395-397,795-797) y PrecioCambio al reenviar urgencia · tope/precio · Solicitud.tsx:42-48 · role=alert, data-pieza="precio-cambio" (pre/[num]/limpio/Vista.tsx:64,71)
- [~] PRE-36 · Pie de tranquilidad (no se cobra nada / rango no es precio final) según caso · siempre · Solicitud.tsx:231 · texto (pre/[num]/limpio/Vista.tsx:87) — el pie sale solo mientras la solicitud está abierta (pre/[num]/limpio/Vista.tsx)
- [x] PRE-37 · Escritorio en columnas; teléfono en una · lg · Solicitud.tsx:152-231 · lg: (pre/[num]/limpio/Vista.tsx:58-88)

### Auto: pieza, cotización, traslado, flota (SolicitudAuto.tsx)
- [~] PRE-38 · Cabecera «PIEZA # / TRASLADO # / FLOTA # / COTIZACIONES #», «Volver al negocio» (o /) · siempre · SolicitudAuto.tsx:155-159 · APP-NEG-AUTO-PIEZA-ESTADO / APP-NEG-AUTO-COTIZAR-ESTADO — título sin «#» ni subtítulo de vehículo (siguen en las filas) (pre/[num]/limpio/Vista.tsx:60)
- [x] PRE-39 · Refresco cada 15 s · sent/answered · SolicitudAuto.tsx:39 · setInterval (misma lógica; pre/[num]/limpio/Vista.tsx:62-80)
- [~] PRE-40 · Pieza: ENVIADA (plazo), RESPONDIERON k DE n, YA RESPONDIERON TODOS / Nadie la tiene, LA APARTASTE, SIN PRECIO/SIN RESPUESTA, CANCELADA · por st · SolicitudAuto.tsx:47-62 · «Cotización · estado» (l.163) (misma lógica; pre/[num]/limpio/Vista.tsx:62-80) — misma lógica; a varios, «Contestan en N horas» en vez de la fecha límite (pre/[num]/limpio/Vista.tsx)
- [~] PRE-41 · Cotización: ENVIADA, RESPONDIERON, TODOS (Desde X / Hay que verlo / Nadie lo hace), RESERVASTE, CANCELADA · por st · SolicitudAuto.tsx:64-69 · texto (misma lógica; pre/[num]/limpio/Vista.tsx:62-80) — misma lógica; a varios, «Contestan en N horas» en vez de la fecha límite (pre/[num]/limpio/Vista.tsx)
- [~] PRE-42 · «VENCIÓ · valían 7 días», «YA NO ESTÁ DISPONIBLE», «CERRADA» por el equipo · ven/fue/cerrada · SolicitudAuto.tsx:72-77 · texto (misma lógica; pre/[num]/limpio/Vista.tsx:62-80) — «Los precios vencieron»; a varios ya no dice que valían 7 días (pre/[num]/limpio/Vista.tsx)
- [x] PRE-43 · «ELIGE OTRO» / «SIN OTRO PRECIO» · uno se cayó · SolicitudAuto.tsx:79-84 · texto (misma lógica; pre/[num]/limpio/Vista.tsx:62-80)
- [~] PRE-44 · Recorrido «N mi en línea recta de recoger a entregar» · traslado · SolicitudAuto.tsx:171 · data-recorrido (SolicitudAuto.tsx:179) — fila «Distancia: unas N millas en línea recta» (pre/[num]/limpio/Vista.tsx)
- [~] PRE-45 · Comparar: tarjetas con EL MÁS BAJO y ELEGIDO; texto de las no útiles (Ya no está disponible, Esperando respuesta, No la tiene, No hace este traslado/trabajo, Venció, No respondió, No puede tomarlo, Cancelado, Cerrado) · por destino · SolicitudAuto.tsx:120-126,169-170 · «Cotización · comparar» — «El más bajo» con 2 precios o más; al escoger ya no se dibuja la comparación; textos de por qué no, mientras está abierta (pre/[num]/limpio/Vista.tsx)
- [~] PRE-46 · Pieza: precio, «por llanta», total de llantas, LA TIENE / LA CONSIGUE EN N DÍAS, CONDICIÓN, GARANTÍA, «El precio vale hasta» · pieza contestada · SolicitudAuto.tsx:131-137 · data-por-llanta, data-total-llantas — «cada una, instalada», «Las N: $», «La tiene: Hoy» (pre/[num]/limpio/Vista.tsx)
- [~] PRE-47 · «Apartar con este» a /pre/{n}/apartar?n= · pieza disponible · SolicitudAuto.tsx:91,138 · texto — «Apartar» abre una hoja en la misma pantalla (pre/[num]/limpio/Vista.tsx)
- [~] PRE-48 · Cotización: rango o «Hay que verlo», TARDA, QUÉ INCLUYE, QUÉ PUEDE CAMBIARLO, vigencia · contestada · SolicitudAuto.tsx:143-149 · texto — en formato de tarjeta nueva (pre/[num]/limpio/Vista.tsx:37-43)
- [~] PRE-49 · «Reservar con este» a /n/{id}?tab=svc&of=&pre= · rng/see · SolicitudAuto.tsx:90,150 · texto — «Escoger» en vez de «Reservar con este» (pre/[num]/limpio/Vista.tsx:43)
- [x] PRE-50 · «LO QUE MANDASTE»: RECOGER, ENTREGAR, RECORRIDO, FECHA DESEADA, ¿ENCIENDE?, ¿RUEDA?, VEHÍCULOS, TIPOS, CADA CUÁNTO, VEHÍCULO, PIEZA, MEDIDA, CANTIDAD, PREFERENCIA, Nº DE PARTE, LADO, VIN, PLACA, LES CONTASTE, SEGURO y fotos · según formulario · SolicitudAuto.tsx:95-110,176 · «LO QUE MANDASTE» (pre/[num]/limpio/Vista.tsx:37-43)
- [x] PRE-51 · Acciones: Buscar otro negocio, Ya no la(s) necesito, Mandarla/Pedirla otra vez, Ver tu apartado (/apartado/) o Ver tu cita · por st · SolicitudAuto.tsx:112-117 · texto (pre/[num]/limpio/Vista.tsx:37-43)
- [~] PRE-52 · «N mi hasta donde recoge» / «Misma ciudad» por destino · traslado · SolicitudAuto.tsx:118 · texto — millas «a N mi» solo en quien ya contestó; se fueron «Misma ciudad» y «hasta donde recoge» (pre/[num]/limpio/Vista.tsx)
- [x] PRE-53 · Confirmación de cancelar · al tocar «Ya no…» · SolicitudAuto.tsx:182-185 · data-pieza="cancelar-solicitud" (pre/[num]/limpio/Vista.tsx:37-43)
- [~] PRE-54 · Pie según pieza / flota / resto · siempre · SolicitudAuto.tsx:187 · texto (pre/[num]/limpio/Vista.tsx:37-43) — el pie sale solo mientras está abierta (pre/[num]/limpio/Vista.tsx)

### Apartar pieza (apartar/)
- [~] PRE-55 · Sin sesión a /entrar; sin opciones vuelve a /pre/{n} · guardas · apartar/page.tsx:15,17 · redirect (pre/[num]/apartar/limpio/Vista.tsx) — ahora es hoja sobre /pre/{n}; la página de apartar redirige a /pre/{n}?apartar= (pre/[num]/apartar/limpio/Vista.tsx)
- [~] PRE-56 · Cabecera y volver a /pre/{n} · siempre · apartar/ApartarPieza.tsx:88-92 · APP-NEG-AUTO-PIEZA-APARTAR — hoja «Apartar en {negocio}» (pre/[num]/apartar/limpio/Vista.tsx)
- [~] PRE-57 · Resumen de la pieza con precio por llanta x cantidad · llantas · ApartarPieza.tsx:54 · data-por-llanta — vuelve a verse el precio por llanta; el total va en el botón (pre/[num]/apartar/limpio/Vista.tsx)
- [x] PRE-58 · DÍA (tira de fechas; «La consiguen en N días») · siempre · ApartarPieza.tsx:22-34,57-58 · «DÍA» (pre/[num]/apartar/limpio/Vista.tsx:18-20)
- [x] PRE-59 · HORA EN QUE PASAS; «Cerrado ese día.»; «Te la guardan N horas» · día elegido · ApartarPieza.tsx:60-63 · texto (pre/[num]/apartar/limpio/Vista.tsx:18-20)
- [x] PRE-60 · Nota para el negocio (200) e interruptor «Avisos por SMS» · siempre · ApartarPieza.tsx:66-70 · «Avisos por SMS» (pre/[num]/apartar/limpio/Vista.tsx:18-20)
- [~] PRE-61 · RESUMEN: PIEZA, PRECIO, DÓNDE, CUÁNDO, TE LA GUARDAN, CÓMO SE PAGA (en caja) · siempre · ApartarPieza.tsx:46-47,74 · «RESUMEN» — sin bloque «Resumen»: la hoja muestra lo que se escoge y el precio (pre/[num]/apartar/limpio/Vista.tsx)
- [~] PRE-62 · «Hoy no se cobra nada…», «TE FALTA», «Apartar la pieza»/«Apartando…» a /apartado/{n}; hoja «Ya lo pediste» (llave) · barra fija teléfono · ApartarPieza.tsx:34,42,77,83-84,96 · «Apartar pieza · barra» — botón «Apartar» / «Escoge una hora» con el precio (pre/[num]/apartar/limpio/Vista.tsx)

## 3. /solicitud/[num] (empleo; carpeta `solicitud/[num]/`)
- [~] SOL-01 · Sin sesión a /entrar; aviso «Solicitud enviada» con ?ok=1 · guardas · page.tsx:14, Solicitud.tsx:24 · texto — el aviso de éxito no lleva role="status" (solicitud/[num]/limpio/Vista.tsx:17)
- [~] SOL-02 · Cabecera teléfono (Volver) y escritorio («Volver a la vacante») · siempre · Solicitud.tsx:137-146 · data-pantalla="APP-NEG-JOB-ESTADO", «· móvil» / «· desktop» — «Solicitud N»; data-screen-label sin «· móvil/· desktop» (solicitud/[num]/limpio/Vista.tsx)
- [x] SOL-03 · Refresco 20 s mientras está abierta · sent/seen/contact/interview · Solicitud.tsx:26-27 · setInterval (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-04 · ENVIADA · sent · Solicitud.tsx:33 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-05 · VISTA · seen · Solicitud.tsx:34 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-06 · TE VAN A LLAMAR (al teléfono X) · contact · Solicitud.tsx:35 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-07 · ENTREVISTA: invitación / confirmada / ya pasó · interview (ivOk, ivPaso) · Solicitud.tsx:36-37 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-08 · NO SELECCIONADO (vacantes parecidas) · not_selected · Solicitud.tsx:38 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-09 · CERRADA (vacante no disponible) · cut · Solicitud.tsx:39 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-10 · RETIRADA · withdrawn · Solicitud.tsx:40 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [x] SOL-11 · Línea de 3 pasos (Enviada, Vista, desenlace) · siempre · Solicitud.tsx:43-45 · texto (solicitud/[num]/limpio/Vista.tsx:18-19; Solicitud.tsx:31)
- [~] SOL-12 · Propuesta de entrevista: lugar, «Confirmar» (vacConfirmar) y «Llamar» (tel) · interview · Solicitud.tsx:76-83 · «PROPUESTA DE ENTREVISTA» — sin el título «PROPUESTA DE ENTREVISTA» (solicitud/[num]/limpio/Vista.tsx:20)
- [~] SOL-13 · «Lo que enviaste»: nombre, teléfono, experiencia, días, idiomas, nota · siempre · Solicitud.tsx:47-49,105 · «LO QUE ENVIASTE» — título «Lo que mandaste» (solicitud/[num]/limpio/Vista.tsx:24)
- [x] SOL-14 · «Vacantes parecidas» a /n/{biz}/empleo/{id} · hay parecidas · Solicitud.tsx:112-115 · «VACANTES PARECIDAS» (solicitud/[num]/limpio/Vista.tsx:21)
- [~] SOL-15 · «Retirar solicitud» con confirmación en línea (No / Retirar) · abierta · Solicitud.tsx:127-131 · «¿Retirar tu solicitud?» — confirmación en línea, «No» como principal (solicitud/[num]/limpio/Vista.tsx:22-23)
- [~] SOL-16 · «Volver a la vacante»; error «No se pudo. Revisa tu conexión.» · siempre / fallo · Solicitud.tsx:50,57,132 · texto — fila «Ver la vacante» y flecha atrás (solicitud/[num]/limpio/Vista.tsx:17)

## 4. /camiones (carpeta `camiones/`)
- [x] CAM-01 · Ciudad sin abrir: pantalla «pronto» (COM-13) · pronto · page.tsx:1-23 · APP-CIUDAD-PRONTO
- [x] CAM-02 · «Camiones hoy», volver a /c/comida · siempre · Camiones.tsx:28 · data-pantalla="CAMIONES"
- [~] CAM-03 · Mapa propio con leyenda «Violeta: tú. Verde: está ahora. Negro: llega hoy.» y «CERCA DE TI» · hay camiones · Camiones.tsx:26-27 · data-pieza="mini-mapa" — mapa propio con un pin por camión y leyenda en puntos; se perdió el texto «CERCA DE TI» a la vista (queda como nombre del mapa)
- [~] CAM-04 · Filas: AHORA/LUEGO, «hasta las / todavía no llega / llega a las», millas, enlace al negocio · hay camiones · Camiones.tsx:18-23 · data-camion — tarjeta con píldora Ahora/Más tarde, «desde a hasta», «Todavía no llega»; suma Cómo llegar y Pedir
- [x] CAM-05 · Vacío «Hoy no hay camiones. Vuelve mañana…» · sin camiones · Camiones.tsx:16 · texto
- [x] CAM-06 · Escritorio: lista a la izquierda, mapa a la derecha; teléfono: mapa arriba · lg · Camiones.tsx:28-30 · lg:
- [~] CAM-07 · Fila «Camiones hoy · Ver mapa» que usa Comida · hay camiones · Camiones.tsx:34 · data-camiones-hoy — no se tocó: CamionesFila la usa Comida (otra pantalla), sin interruptor
- [x] CAM-08 · Sin refresco en vivo en la página (se calcula en el servidor al cargar) · siempre · page.tsx:1-23 · n/a

## 5. /venta (El Fogón; carpeta `venta/`)

### Pedido a mano (p/[t]/)
- [x] VEN-01 · Pedido que armó el negocio: cuenta regresiva · vivo · p/[t]/PedidoMano.tsx:20,43,54 · data-pantalla="FOGON-MANO"
- [x] VEN-02 · «SE ACABÓ EL TIEMPO · Pídele otro al negocio.» · vencido · PedidoMano.tsx:36-37 · texto — sin ver en captura
- [x] VEN-03 · ENTREGA o RECOGES, resumen, envío «Según la dirección», impuesto y cargos · vivo · PedidoMano.tsx:45,50-54 · «Tu pedido» — «Servicio e impuesto» en una sola línea (venta/[enlace]/limpio/Vista.tsx)
- [x] VEN-04 · «Ya está pagado.» · pagado · PedidoMano.tsx:48 · texto — sin ver en captura
- [x] VEN-05 · «Pagar» a /venta/{e}/pagar o /cuenta/pedidos; «Ver mis pedidos»; sin sesión /entrar · según estado · PedidoMano.tsx:25,27,55 · texto

### Venta ([enlace]/)
- [~] VEN-06 · Enlace inexistente = 404; marco común y pantalla cerrada/cancelada · guardas · [enlace]/page.tsx:1-25, Marco.tsx:10,22 · data-pantalla — 404 y cerrada/cancelada igual; el marco de la nueva es la barra «Fogón»; cancelada sin ver en captura
- [~] VEN-07 · Cerrada/cancelada: «YA CERRÓ» / «CANCELADA», Seguir/Sigues a {negocio}, «Ver su menú» (/n/{id}?tab=menu), error · cerrada/cancelada · Cerrado.tsx:17,27,34-51 · data-pantalla="FOGON-CERRADO" — «Avísame del próximo» / «Te avisamos del próximo» en vez de Seguir/Sigues (venta/[enlace]/limpio/Cerrado.tsx)
- [~] VEN-08 · Venta: datos (día, horario de/hasta, recoges o te lo llevan, pedidos hasta, zona sin dirección exacta) · abierta · Venta.tsx:86-91,108 · data-pantalla="FOGON-VENTA" — datos en viñetas (venta/[enlace]/limpio/Vista.tsx)
- [x] VEN-09 · Programada: «Abre el …» y «Avísame cuando abra»/«Te avisamos cuando abra» · aún no abre · Venta.tsx:93-94,104 · data-abre
- [~] VEN-10 · «No está tomando pedidos ahora» · pausada/sin tomar · Venta.tsx:139-141 · data-venta-cerrada — pausada abre la pantalla «En pausa»; los productos no se ven (venta/[enlace]/limpio/Cerrado.tsx)
- [~] VEN-11 · Secciones con chips, productos con foto, +/-, «AGOTADO», «N DISPONIBLES», «QUEDA(N) N» · según existencias · Venta.tsx:120-129,133,145 · data-producto, data-sec, data-grupo — «Agotado», «Solo quedan N», botón «Agregar» (venta/[enlace]/limpio/Vista.tsx)
- [x] VEN-12 · Lista de espera «Avísame»/«Te avisamos» · agotado · Venta.tsx:128 · texto
- [x] VEN-13 · «Pagar» directo cuando hay oferta para ti · ofrecido · Venta.tsx:127 · texto — sin ver en captura (no hay oferta sembrada)
- [x] VEN-14 · Carrito: barra «Ver tu pedido · N» + «TE LO GUARDAMOS mm:ss»; hoja en teléfono (dialog «Tu pedido», Cerrar), riel en escritorio; líneas +/-; subtotal; «Elegir hora y pagar» a /venta/{e}/pagar · hay líneas · Venta.tsx:67,150-181 · data-carrito, data-subtotal
- [x] VEN-15 · Cuenta regresiva de la reserva con reloj del servidor; al llegar a 0 y al volver a la pestaña se vuelve a pedir · carrito · reloj.ts:20, piezas.tsx:35 · role=timer «Te lo guardamos»
- [~] VEN-16 · Aviso «Se acabó el tiempo. No se cobró nada.» (4.5 s, limpia la URL) · vencido · Venta.tsx:33-35 · role=status — franja «Se acabó el tiempo»; con «Ver» si había carrito (venta/[enlace]/limpio/Vista.tsx)
- [x] VEN-17 · Hoja de producto: opciones OBLIGATORIO/LISTO, ELIGE 1 / HASTA n, sabores «Elige N piezas» con +/-, nota de cocina (200), cantidad, «Agregar · $» o «Avísame»; sin sesión /entrar · al tocar producto · Venta.tsx:43,213,223-248 · data-sabores, data-sabor, «Nota para la cocina»

### Pagar y vencido ([enlace]/pagar/)
- [x] VEN-18 · Sin sesión a /entrar; sin reserva viva a pantalla vencida o a la venta · guardas · pagar/page.tsx:19,24 · redirect (venta/[enlace]/pagar/page.tsx:19,24, sin cambio) — guardas sin cambio; hay además pantalla «Tu pedido está vacío» (venta/[enlace]/limpio/Vacio.tsx)
- [~] VEN-19 · Vencido: «SE ACABÓ EL TIEMPO · Soltamos lo que tenías», lista con TODAVÍA HAY / QUEDA(N) / AGOTADO + «Anotarme en la lista de espera», totales · vencida · pagar/Vencido.tsx:48-77 · data-pantalla="FOGON-VENCIDO", data-tenia — lo que tenías y «Avísame»; se fueron la lista «Lo que queda» y los cargos y total (salen otra vez al pagar) (pago/limpio/Fecha.tsx:83-93)
- [x] VEN-20 · «Volver a apartar lo que queda» / «Ir a la venta»; sin sesión /entrar · vencida · pagar/Vencido.tsx:20,34,78 · texto (pago/limpio/Fecha.tsx:90)
- [~] VEN-21 · Pagar en 2 pasos (?paso=2): Hora y Pago; cabecera de pasos en teléfono, cabecera en escritorio; volver · siempre · pagar/PagarFogon.tsx:192-210 · data-pantalla="FOGON-PAGAR", «Paso n de 2» — una sola página, sin «Paso n de 2» (pago/limpio/Fecha.tsx)
- [~] VEN-22 · Cuenta regresiva en el pago; vencida vuelve con ?v=1 · reserva · PagarFogon.tsx:42,45 · reloj — con menos de 2 minutos pasa a ámbar con barra (pago/limpio/Fecha.tsx)
- [~] VEN-23 · Modo Recoger / Entrega (pestañas) · hay los dos · PagarFogon.tsx:110-112 · role=tab — botones con aria-pressed (role group, ya no tab); en español dice «Delivery» en vez de «Entrega» (pago/limpio/Fecha.tsx:53)
- [~] VEN-24 · «¿Para cuándo?»: día y franja; franjas «Lleno» · siempre · PagarFogon.tsx:115 · «¿PARA CUÁNDO?» — tocar una hora la aparta; «¿Cuándo recoges? / ¿Cuándo te lo llevan?», «Lleno» como nota (pago/limpio/Fecha.tsx)
- [~] VEN-25 · Entrega: dirección Cambiar/Agregar (/cuenta/direcciones?volver=), «Agrega tu dirección»; recoger: zona y «la dirección exacta al confirmarse» · según modo · PagarFogon.tsx:97-98,124-136 · «DIRECCIÓN» (pago/limpio/Fecha.tsx:59-61; PagarFogon.tsx:126-127) — la fila de dirección se toca, sin rótulo «Cambiar/Agregar»; «A tu dirección» antes de la hora (pago/limpio/Fecha.tsx)
- [~] VEN-26 · Propina 15/18/20/Otro con monto · entrega · PagarFogon.tsx:141-152 · «PROPINA AL REPARTIDOR» — la propina sale después de escoger la hora; «Otra» abre hoja (pago/limpio/Fecha.tsx)
- [~] VEN-27 · Resumen: envío (o «Gratis»/en el siguiente paso), impuesto, cargo de servicio, pedido pequeño, propina · según paso · PagarFogon.tsx:101-105 · texto — antes de la hora dice «Delivery, servicio e impuesto: al escoger la hora» y no hay total (pago/limpio/Fecha.tsx)
- [~] VEN-28 · Tarjeta: agregar/cambiar (MetodoPago), «TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA» · paso 2 · PagarFogon.tsx:155-160 · «Checkout · tarjeta» — fila «Visa 4242»; rechazo en frase (pago/limpio/Fecha.tsx:65-66)
- [~] VEN-29 · «Se cobra ahora», «Cancelas gratis hasta el…» o «Ya no se puede cancelar sin costo» · paso 2 · PagarFogon.tsx:172-175 · texto — el plazo de cancelación sale solo después de escoger la hora (venta/[enlace]/pagar/PagarFogon.tsx)
- [x] VEN-30 · Casilla «Avísame de los próximos Fogones» y aceptar Términos y Privacidad · paso 2 · PagarFogon.tsx:178-183 · data-acepta-pedido (pago/limpio/Fecha.tsx:68,73)
- [~] VEN-31 · «Continuar al pago», «Pagar $X»/«Enviando…» a /pedido/{n}; sin sesión /entrar · según paso · PagarFogon.tsx:60-68,85,189-190 · texto — sin «Continuar al pago»; «Pagar $X», y «Escoge la hora» si falta (venta/[enlace]/pagar/PagarFogon.tsx)
- [~] VEN-32 · 3-D Secure «Tu banco pide confirmar» (COM-10); «Para tu pedido de… Se cobra ahora.» en la hoja de tarjeta · banco lo pide · PagarFogon.tsx:218 · PAGO-3DS — la nota de qué se cobra sale en la lista de tarjetas (pago/limpio/Tarjetas.tsx, data-nota)

## 6. /pastel (carpeta `pastel/`)
- [x] PAS-01 · «Este pastel no se puede pedir» · Ver negocios (/negocios) · no se ofrece · [id]/NoSeOfrece.tsx:9-11 · data-pantalla PASTEL-NO
- [x] PAS-02 · Sin sesión/pedido vivo: redirige a /pastel/p/{v} si ya hay uno · guardas · [id]/page.tsx:16,18 · redirect — guardas sin cambio
- [~] PAS-03 · Pedir: porciones con menos/más y «De min a max», «Desde $» · siempre · [id]/Pedir.tsx:106-107,129 · data-pantalla PASTEL-PEDIR — porciones de 5 en 5, empieza en 20; «De X a Y» y «Desde $» en las fichas de pasteles (pastel/[id]/limpio/Vista.tsx:56-57)
- [x] PAS-04 · Chips de sabor y relleno · siempre · Pedir.tsx:108-109 · «Sabor», «Relleno»
- [~] PAS-05 · «Cuenta tu idea» (300) · siempre · Pedir.tsx:112 · texto — «Tu idea», con «N de 300» (pastel/[id]/limpio/Vista.tsx:60-61)
- [x] PAS-06 · Fotos de ejemplo hasta 3, agregar/quitar, «Subiendo…», error · siempre · Pedir.tsx:66,113-116 · «Quitar la foto» — subir y quitar sin probar
- [x] PAS-07 · Alergias (4 a la vista + Otra, nota); si el negocio no las atiende usa AlergiaPedido (COM-12) · opcional · Pedir.tsx:89,118-121 · data-pastel-alergia / data-alergia
- [~] PAS-08 · Recoger / A domicilio · si lo ofrece · Pedir.tsx:95 · role=tab — «Recoger» / «Delivery» en vez de «A domicilio» (pastel/[id]/limpio/Vista.tsx:73)
- [x] PAS-09 · «¿Para cuándo?»: días (LLENO) y horas; «No hay días para pedir ahora.» · siempre · Pedir.tsx:96-101 · texto
- [x] PAS-10 · Resumen en columna (escritorio): porciones, sabor, relleno, alergias, para · lg · Pedir.tsx:130-131 · lg:
- [~] PAS-11 · Modo solo fecha: «ESE DÍA SE LLENÓ · TU PRECIO SIGUE IGUAL» / «Guardar la fecha» · ?de= con lleno · Pedir.tsx:84,139-140 · texto — «Ese día se llenó. Tu precio sigue igual.» y «Guardar la fecha»; ya no muestra cuánto es el precio (pastel/[id]/limpio/Vista.tsx:55)
- [x] PAS-12 · «Pedir precio» a /pastel/p/{id}; «Pedir es gratis. Si no responde en N horas, se cierra solo.» · siempre · Pedir.tsx:80,140-141 · texto
- [x] PAS-13 · Validación «Elige el sabor / el relleno / Cuenta tu idea / Elige el día y la hora» · al enviar · Pedir.tsx:68,71 · role=alert
- [x] PAS-14 · Sin sesión: guarda borrador (sessionStorage tl-pastel:id) y manda a /entrar · sin cuenta · Pedir.tsx:47,59-60 · redirect — sin probar en navegador; misma función
- [x] PAS-15 · Estado del precio: volver a /cuenta/pedidos; pagado redirige a /pedido · guardas · p/[id]/page.tsx:14,17; PedidoPrecio.tsx:48 · «Mis pedidos»
- [~] PAS-16 · «ESPERANDO EL PRECIO», 3 pasos, refresco 30 s · pidiendo · PedidoPrecio.tsx:29,53-55 · data-pantalla PASTEL-ESPERA — «… ya tiene tu idea», pasos Pediste/Te ponen precio/Pagas sin la hora de cada uno (pastel/p/[id]/limpio/Vista.tsx)
- [~] PAS-17 · «Escribir al negocio»; «Ya no lo quiero» con «Sí, quitarlo / Dejarlo» · pidiendo · PedidoPrecio.tsx:42,44,57 · texto — filas «Escribir al negocio» y «Ya no lo quiero»; se quita de un toque, ya no pregunta «Sí, quitarlo / Dejarlo» (pastel/p/[id]/limpio/Vista.tsx; PedidoPrecio.tsx:55)
- [~] PAS-18 · «TE PUSIERON PRECIO» / «ESE DÍA SE LLENÓ», «Vale hasta», qué incluye, alergia y lo pedido · precio · PedidoPrecio.tsx:62 · PASTEL-PRECIO, data-pastel-alergia — en la pantalla del precio, impuesto y cargos van sumados en «Servicio e impuesto»; al pagar salen separados (pastel/p/[id]/limpio/Vista.tsx:48; pago/limpio/cuenta-fecha.ts:4-5)
- [x] PAS-19 · «Aprobar y pagar» (/pagar) o «Escoger otra fecha»; «Pedir un cambio»; «No, gracias» · precio · PedidoPrecio.tsx:60,66 · texto
- [~] PAS-20 · «PRECIO VENCIDO» / «SE CERRÓ SOLO», no se cobró, idea guardada; «Pedir precio otra vez», «Cambiar algo primero/y pedir otra vez», «Ver otras reposterías» · vencida/sin_respuesta · PedidoPrecio.tsx:69-81 · PASTEL-VENCIDO — «Este precio ya no vale» / «No respondió a tiempo»; «Pedir precio otra vez» abre el formulario; se fue «Cambiar algo primero»; «idea guardada» solo si no respondió (pastel/p/[id]/limpio/Vista.tsx)
- [x] PAS-21 · «NO SE PUDO» con motivo · no_puede · PedidoPrecio.tsx:83 · PASTEL-NO
- [~] PAS-22 · «CERRADO/RETIRADO» con motivo, «Ver el negocio» · cerrada/retirada · PedidoPrecio.tsx:87-89 · PASTEL-CERRADO — cerrada: «Ver el negocio» solo si no hay otras reposterías; retirada: «Pedir precio otra vez», sin «Ver el negocio» (pastel/p/[id]/limpio/Vista.tsx)
- [x] PAS-23 · Pagar: redirige si no hay precio, ya pagado o día lleno · guardas · p/[id]/pagar/page.tsx:17-21 · redirect (pastel/p/[id]/pagar/page.tsx:18-22, sin cambio)
- [~] PAS-24 · Resumen del pedido (porciones, sabor con relleno, alergia), recoger o entrega con zona · PASTEL-PAGAR · PagarPastel.tsx:62-70,114 · data-pantalla PASTEL-PAGAR — título «Pagar»; fecha y lugar en filas; el pedido como renglón con foto (pago/limpio/Fecha.tsx; pastel/p/[id]/pagar/PagarPastel.tsx)
- [x] PAS-25 · Dirección Cambiar/Agregar · entrega · PagarPastel.tsx:73-74 · «DIRECCIÓN» (pago/limpio/Fecha.tsx:61; pastel/p/[id]/pagar/PagarPastel.tsx:77)
- [~] PAS-26 · Propina (Otro) · entrega · PagarPastel.tsx:79-86 · texto — «Otra» abre hoja con el monto (pago/limpio/Fecha.tsx:38-42,67)
- [~] PAS-27 · Tarjeta, rechazo del banco, «Cancelas gratis hasta el…», aceptar Términos · siempre · PagarPastel.tsx:88-108 · «Checkout · tarjeta», data-acepta-pedido — «Se cobra ahora» con la tarjeta; cancelación y Términos en un mismo párrafo, «Al pagar aceptas…» (pago/limpio/Fecha.tsx)
- [~] PAS-28 · «Pagar $X»/«Enviando…» a /pedido/{n}; aviso si cambió el precio/fecha; 3-D Secure; errores role=alert · al pagar · PagarPastel.tsx:31,39-60,115,119 · texto — «Pagar $X.00»; errores role=alert y aviso igual (pago/limpio/Fecha.tsx:47,71,79; pastel/p/[id]/pagar/PagarPastel.tsx:82)
- [x] PAS-29 · Otras reposterías: lista con «Desde $», a /n/{id} · hay · otras/Otras.tsx:15-17 · data-pantalla PASTEL-OTRAS
- [x] PAS-30 · Vacío «No hay otra en tu ciudad · Ver negocios» · ninguna · otras/Otras.tsx:18-19 · texto

## 7. /semana (comida por semana; carpeta `semana/`)
- [x] SEM-01 · No se ofrece: «Ver el negocio»; si ya está apuntado va a /semana/p/{id} · guardas · [id]/page.tsx:19; Oferta.tsx:25,57 · SEMANA-NO
- [x] SEM-02 · Llena o sin menú: «Hay lugar desde el…» / «Las próximas semanas están llenas», «Avísame cuando abra»/«Te avisaremos» · sin menú abierto · Oferta.tsx:60-64 · SEMANA-LLENA
- [~] SEM-03 · Platos a la semana (radiogroup), «N DE M», platos «Incluido», «Ya tienes N», «Si no escoges va el menú de la cocina» · SEMANA-ESCOGER · Oferta.tsx:124-131 · «Platos por semana» — fichas de platos a la semana, filas con − n +, «N de M», «Lleva …» y «Que escoja la cocina»; ya no dice «Incluido» (semana/limpio/Oferta.tsx:27-35)
- [x] SEM-04 · Alergias (+Otra, nota) y aviso de alergia · opcional · piezas.tsx:86-91 · data-pastel-alergia / AlergiaPedido — Vista nueva añade «si quieres» y «No escribas nombres ni edades» (ya en el dibujo).
- [~] SEM-05 · «Seguir · $» y corte «cambias hasta el…»; «Escoge N platos.» · escogiendo · Oferta.tsx:74,137-138 · texto — El botón parte «Seguir» y el precio (nombre accesible «Seguir · $»). No se puso «Que escoja la cocina» del dibujo (la e2e busca «Seguir · »). — «Seguir» o «Que escoja la cocina» con el precio; «Cambias hasta el…»; «Escoge N platos, llevas X» (semana/limpio/Oferta.tsx:27)
- [x] SEM-06 · Apuntarse: «HOY NO PAGAS NADA», primer cobro, luego cada semana, RECOGES con zona · SEMANA-APUNTARSE · Oferta.tsx:95-97,116 · texto
- [x] SEM-07 · Tarjeta guardada siempre (MetodoPago/HojaTarjeta); «El pago con tarjeta no está disponible ahora.» · apuntarse · Oferta.tsx:98-99 · «PAGO» — Misma hoja de tarjetas con Vista={TarjetasLimpias}.
- [x] SEM-08 · Reglas (saltar, pausar, terminar), resumen con impuesto, cargo, pedido pequeño · apuntarse · Oferta.tsx:91,100 · texto
- [x] SEM-09 · Casilla de aceptar el cobro semanal («Marca que aceptas…») + Términos · apuntarse · Oferta.tsx:84,110-112 · data-acepta-pedido
- [x] SEM-10 · «Apuntarme»/«Enviando…» a /semana/p/{id}; borrador tl-semana y /entrar sin cuenta · apuntarse · Oferta.tsx:86,92; piezas.tsx:101-102 · texto — No se probó enviar desde la vista nueva.
- [~] SEM-11 · Mi plan: volver a /cuenta/pedidos; precio por semana y tarjeta; «Lo que llevas» · siempre · p/[id]/MiPlan.tsx:44-45,58,167 · SEMANA-MIA — Vista nueva: precio y total en la columna/al final; la tarjeta es una fila en «Tu plan».
- [~] SEM-12 · Pausar: semanas 1..máximo (menos/más), «Sin comida ni cobros», «Pausar N semanas» · SEMANA-PAUSAR · MiPlan.tsx:67-71 · texto — hoja sobre el plan; ya no dice de qué fecha a qué fecha queda la pausa antes de confirmarla (semana/limpio/Plan.tsx:38-41)
- [x] SEM-13 · Terminado: «Ya no se te cobra más», «Volver a apuntarme», «Ver el pedido» · SEMANA-TERMINADO · MiPlan.tsx:78-80 · texto
- [x] SEM-14 · Dos rechazos: plan pausado, «Seguir con otra tarjeta» · SEMANA-DOS · MiPlan.tsx:88-90 · texto
- [~] SEM-15 · En pausa / terminó la pausa («Sí, seguir»/«Seguir ahora»), «Ya pagada: {día}» · SEMANA-PAUSA · MiPlan.tsx:87-94 · texto — Vista nueva: el botón va bajo la cabecera, no en barra fija.
- [x] SEM-16 · «CAMBIO DE PRECIO» con «Aceptar $» · precio nuevo · MiPlan.tsx:102-104 · texto — No mirado en captura (la siembra no pone precio nuevo).
- [x] SEM-17 · «EL TOTAL SUBIÓ» con «Aceptar $», no se cobra si no · total > aceptado · MiPlan.tsx:106-108 · texto
- [x] SEM-18 · Semana cancelada/devuelta: «Te devolvimos $ · llega en 5 a 10 días» · devuelta · MiPlan.tsx:109-110 · texto
- [x] SEM-19 · «NO SE COBRA · La cocina no puede con tu alergia» · alergia rechazada · MiPlan.tsx:121 · texto
- [x] SEM-20 · «NO SE PUDO COBRAR»: reintento, «Pagar $», «Saltar esta semana» · cobro fallido · MiPlan.tsx:123-124 · texto
- [~] SEM-21 · «COBRANDO», «PAGADA» («Ver el pedido» /pedido/), «FALTAN TUS PLATOS», «HOY/MAÑANA SE COBRA», «ESTA SEMANA», «TU PLAN» sin semana · por estado de la semana · MiPlan.tsx:119,125-138 · texto — cabeceras en frase sin rótulo; cobrando, pagada, faltan tus platos, hoy/mañana se cobra y esta semana según el estado (semana/p/[id]/MiPlan.tsx)
- [x] SEM-22 · «Saltar esta semana», «Escoger/Cambiar mis platos» a /menu/{caja} · antes del corte · MiPlan.tsx:35-36,112-113 · texto
- [~] SEM-23 · «Las que siguen»: cocina descansa, devuelta, pagada/ver pedido, saltada («Volver a ponerla», motivos), cobrando, ya cerró, sin menú (Saltar), alergia, Cambiar/Escoger · lista · MiPlan.tsx:143-158 · «Las que siguen» — una fila por semana con «Cambiar/Escoger platos» y «Saltar»; las abiertas ya no dicen hasta cuándo se pueden cambiar (semana/p/[id]/MiPlan.tsx, filaL)
- [~] SEM-24 · Estado de la alergia (no puede / espera respuesta / puede prepararlo) · con alergia · MiPlan.tsx:173-174 · texto — línea «Alergia: …» bajo «Tus platos»; si no hay platos, o en pausa, la línea no sale (la cabecera avisa si no puede o si espera) (semana/p/[id]/MiPlan.tsx)
- [x] SEM-25 · «Escribir al negocio» · siempre · MiPlan.tsx:40 · texto
- [~] SEM-26 · «Pausar» y «Terminar»; diálogo «¿Terminar tu plan?» (Sí, terminar / Dejarlo) · plan vivo · MiPlan.tsx:51-54,84,177 · alertdialog — Vista nueva: el diálogo sale en una hoja; botones de siempre.
- [x] SEM-27 · Platos: «YA NO SE PUEDE CAMBIAR», lo que llevabas, «Ver mi plan» · cerrado · p/[id]/menu/[caja]/Platos.tsx:24-27 · SEMANA-TARDE
- [~] SEM-28 · Platos: contador, aviso de alergia/sin platos puestos, «Guardar mis platos»/«Guardar mi alergia»/«Escoge N platos»/«Guardando…», «Saltar esta semana», vuelve al plan · abierto · Platos.tsx:30-50 · SEMANA-PLATOS — contador, avisos y botón «Guardar…» / «Faltan N platos»; «Saltar esta semana» ya no está aquí, está en Mi plan (semana/limpio/Platos.tsx; semana/p/[id]/MiPlan.tsx)
- [x] SEM-29 · Errores de acciones en aviso (role=status, ~5 s); sin refresco en vivo · fallo · piezas.tsx:101, p/[id]/page.tsx:19 · Aviso — Aviso arriba (role=status). No se forzó un error.

## 8. /viaje/[num] (carpeta `viaje/[num]/`)
- [x] VIA-01 · Sin sesión a /entrar; aviso tras reservar (st sent) · guardas · page.tsx:19,24 · redirect (viaje/[num]/limpio/Vista.tsx:25-28)
- [~] VIA-02 · Cabecera «VIAJE #», «Tu viaje», volver al negocio · siempre · ViajeEstado.tsx:142-146 · «APP-NEG-TRANS-ESTADO» — «Tu viaje/envío/mudanza N», arriba «servicio, negocio» (viaje/[num]/limpio/Vista.tsx:25)
- [x] VIA-03 · Franja «este negocio no está recibiendo nada» / «pago en revisión» · según servidor · page.tsx:25 (FranjaSeFue, COM-14) · data-negocio-se-fue / data-pago-en-revision (viaje/[num]/limpio/Vista.tsx:27)
- [x] VIA-04 · Banner «El precio bajó mientras reservabas» · ?bajo=1 · ViajeEstado.tsx:151 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-05 · PENDIENTE (esperando, «Se retuvieron $», si no confirman no se cobra) · pending · ViajeEstado.tsx:85,153 · «Viaje · estado» (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-06 · EN CAMINO · confirmed en camino · ViajeEstado.tsx:86 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-07 · CONFIRMADO (fecha y hora; salida va tarde; «Cobrado $») · confirmed · ViajeEstado.tsx:87-88 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-08 · OTRA SALIDA PROPUESTA · change_proposed · ViajeEstado.tsx:89,160-161 · «Viaje · otra salida» (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-09 · NO PUEDEN / SIN RESPUESTA · declined / expired · ViajeEstado.tsx:90-91 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-10 · CANCELADO (no llegaron, negocio sin servicio, To’Latino, el negocio, tú; cobro de la mitad y devolución) · cancelled · ViajeEstado.tsx:92-93 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-11 · LLEGASTE (gratis) · done · ViajeEstado.tsx:94 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-12 · Mudanza: PRECIO CERRADO, PENDIENTE de precio, NO LO HACEN, PRECIO VENCIÓ, CANCELADO sin aceptar · tipo cotiza · ViajeEstado.tsx:99-103 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-13 · Envío de caja: CAJA RECOGIDA, EN CAMINO (rastreo), CONFIRMADO, ENTREGADA · tipo caja · ViajeEstado.tsx:106-109 · texto (viaje/[num]/limpio/Vista.tsx:25-28)
- [x] VIA-14 · Línea de pasos según tipo (5 para caja, precio cerrado, etc.) · siempre · ViajeEstado.tsx:115-119 · OrderTracker (viaje/[num]/limpio/Vista.tsx:29)
- [x] VIA-15 · «Aceptar esta salida» / «No me sirve» (libera lo retenido) · change_proposed · ViajeEstado.tsx:162-163 · texto (viaje/[num]/limpio/Vista.tsx:16-18,30)
- [x] VIA-16 · Cambio pedido por el negocio (baja precio o cambia salida): «Aceptar» / «Dejarlo igual»; «si no aceptas queda como estaba» · cambio pendiente · ViajeEstado.tsx:166-171 · «Viaje · cambio» (viaje/[num]/limpio/Vista.tsx:16-18,30)
- [x] VIA-17 · «¿Llegaste bien? / ¿Todavía no llegan?»: «Llegué bien», «No llegó / No llegaron: cancelar» (desde una hora), «Llamar» · salida pasada sin cierre · ViajeEstado.tsx:174-180 · «Viaje · no ha llegado» (viaje/[num]/limpio/Vista.tsx:16-18,30)
- [~] VIA-18 · Precio cerrado de mudanza: elegir/agregar tarjeta, «Aceptar $», «No, gracias» · precio enviado · ViajeEstado.tsx:183-189,227 · «Mudanza · precio cerrado» — sin insignia de marca de la tarjeta; hoja nueva (viaje/[num]/limpio/Vista.tsx:35)
- [x] VIA-19 · Ficha del viaje: SERVICIO, RECOGIDA, CUÁNDO, CAJAS, DESTINATARIO, ENTREGA EN, RASTREO, VA A, PASAJEROS (adultos, niños, asiento), MALETAS, SALE DE · según tipo · ViajeEstado.tsx:121-126,192-193 · «Viaje · tu viaje» (viaje/[num]/limpio/Vista.tsx:35)
- [x] VIA-20 · Fotos de la mudanza · mudanza con fotos · ViajeEstado.tsx:196 · «Mudanza · fotos» (viaje/[num]/limpio/Vista.tsx:36)
- [~] VIA-21 · «Tu dinero»: Gratis, LA MITAD, POR ACEPTAR, SIN COBRO, EN EL NEGOCIO, tarjeta marca ·· 4, «Precio cerrado · Incluye… Nada se agrega» · siempre · ViajeEstado.tsx:127-128,197-201 · «Viaje · tu dinero» — «Precio cerrado» en línea con estado y tarjeta (viaje/[num]/limpio/Vista.tsx:37)
- [x] VIA-22 · Retenciones y devoluciones: «Liberamos los $», «Te devolvimos $», devolución en camino / no salió, «pagas directo con el negocio» · según pago (held, captured, released, failed) · ViajeEstado.tsx:69-83 · texto (viaje/[num]/limpio/Vista.tsx:37)
- [x] VIA-23 · «Cómo llegar a la salida», «Llamar» · confirmado · ViajeEstado.tsx:205-206 · texto (viaje/[num]/limpio/Vista.tsx:33)
- [x] VIA-24 · «Cancelar el viaje» abre hoja «¿Cancelar el viaje?» con la regla según razón (no confirmado, no llegó, sin servicio, recién confirmado, >24 h = gratis; <24 h = mitad) · cancelable · ViajeEstado.tsx:130-136,207,214-220 · «Viaje · cancelar» — confirmación en línea (data-pieza="cancelar-viaje", role group) en vez de diálogo «Viaje · cancelar»; misma regla (viaje/[num]/limpio/Vista.tsx:32) — hoja de confirmación con la misma regla (viaje/[num]/limpio/Vista.tsx:34, SeguroHoja)
- [x] VIA-25 · «Calificar» a /n/{id}/resena?pedido= ; «Ayuda con el viaje» a /viaje/{n}/ayuda; «Reservar otra salida» · según estado · ViajeEstado.tsx:208-210 · texto (viaje/[num]/limpio/Vista.tsx:31)
- [~] VIA-26 · Avisos tras cada acción («Listo: …», 3.2 s) y error; sin refresco periódico · tras acción · ViajeEstado.tsx:47,58,65 · role=status — el aviso no lleva role="status" (viaje/[num]/limpio/Vista.tsx:27)
- [x] VIA-27 · 3-D Secure y hoja «Ya lo pediste» · banco / llave · ViajeEstado.tsx:39-40,223-224 · COM-09/10 (viaje/[num]/limpio/Vista.tsx:38)
- [x] VIA-28 · Ayuda: con El Compa encendido sale su hoja sobre el viaje (?de=compa la salta); si no, la pantalla de ayuda (COM-15) · ruta /ayuda · ayuda/page.tsx:18-25 · APP-NEG-CITA-AYUDA (viaje/[num]/ayuda/page.tsx pasa limpio)

## 9. /plan/[num] (Hogar; carpeta `plan/[num]/`)
- [x] PLN-01 · Sin sesión a /entrar · guarda · page.tsx:17 · redirect (plan/[num]/limpio/Vista.tsx:22-25)
- [~] PLN-02 · Cabecera «PLAN #», volver al negocio · siempre · PlanEstado.tsx:76-80 · «APP-NEG-HOGAR-PLAN-ESTADO» — «Plan N», arriba «servicio, negocio» (plan/[num]/limpio/Vista.tsx:22)
- [x] PLN-03 · Franja negocio se fue (salvo motivo negocio) / pago en revisión · servidor · page.tsx:23 (FranjaSeFue) · data-negocio-se-fue (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-04 · Aviso «El precio bajó mientras lo elegías» · ?bajo=1 · PlanEstado.tsx:31 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-05 · «CONFIRMA CON TU BANCO» + «Confirmar con mi banco» (/pago/verificar?pi=) · active con banco pendiente · PlanEstado.tsx:51-52,92 · «Plan · estado» (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-06 · «PLAN ACTIVO · Próxima visita» y precio al mes · active · PlanEstado.tsx:53-55 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-07 · «EN ESPERA»: el negocio no puede cobrar (no conectó su cuenta) · espera · PlanEstado.tsx:57-58 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-08 · «EN PAUSA»: con visita ya pagada, sin tarjeta, banco sin confirmar, rechazo, «vuelve el…» · paused · PlanEstado.tsx:59-61 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-09 · «CANCELADO», no se cobra el mes siguiente, cobrado en total · cancelled · PlanEstado.tsx:62 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-10 · «Cambiar la tarjeta» / «Elegir otra tarjeta» (MetodoPago; «se cobra con esta desde ahora») · plan vivo · PlanEstado.tsx:93,161-162 · texto (plan/[num]/limpio/Vista.tsx:22-25)
- [x] PLN-11 · Pasos Empezaste / Primera visita / Cada mes · siempre · PlanEstado.tsx:65-66 · OrderTracker (plan/[num]/limpio/Vista.tsx:22-25)
- [~] PLN-12 · PRÓXIMAS VISITAS: «PRÓXIMA», «REPONE OTRA · SIN COSTO», a /cita/{id} · hay visitas · PlanEstado.tsx:97-102 · «PRÓXIMAS VISITAS» — fila «Próxima, $X al mes» (plan/[num]/limpio/Vista.tsx:25)
- [~] PLN-13 · «TU PLAN»: precio, qué incluye, «si algo necesita más, te piden OK» · siempre · PlanEstado.tsx:108-110 · «TU PLAN» — el precio pasa a «Cómo se cobra»; sección «Incluye» (plan/[num]/limpio/Vista.tsx:29-30)
- [x] PLN-14 · «CÓMO SE COBRA» (cada mes en tu tarjeta; reposición; extras aparte) · siempre · PlanEstado.tsx:112-117 · data-pieza="plan-cobro" (plan/[num]/limpio/Vista.tsx:30,32)
- [x] PLN-15 · Cobros «COBRO n … DEVUELTO $» · hay cobros · PlanEstado.tsx:118 · texto (plan/[num]/limpio/Vista.tsx:28-33)
- [x] PLN-16 · CASA, DÍA, QUÉ REVISAR, CÓMO ENTRAR · siempre · PlanEstado.tsx:122-124 · «TU PLAN» (plan/[num]/limpio/Vista.tsx:33)
- [x] PLN-17 · «En este plan no se salta la visita…» · plan de día fijo · PlanEstado.tsx:128 · data-pieza="plan-fijo-dia" (plan/[num]/limpio/Vista.tsx:26)
- [x] PLN-18 · «Saltar la próxima», «Cambiar el día» (/cita/), «Pausar un mes», «Cancelar el plan» · active · PlanEstado.tsx:69-72 · texto (plan/[num]/limpio/Vista.tsx:28-33)
- [x] PLN-19 · «Reanudar», «Cancelar el plan» · paused · PlanEstado.tsx:73 · texto (plan/[num]/limpio/Vista.tsx:28-33)
- [x] PLN-20 · «Empezar otra vez» (/n/{id}?tab=svc) · cancelled · PlanEstado.tsx:74 · texto (plan/[num]/limpio/Vista.tsx:28-33)
- [x] PLN-21 · «Mensaje» (/cuenta/mensajes/{id}) · siempre · PlanEstado.tsx:130 · texto (plan/[num]/limpio/Vista.tsx:28)
- [x] PLN-22 · Diálogo «¿Cancelar el plan?» (Sí, cancelar / No, mantenerlo) · al cancelar · PlanEstado.tsx:135-141 · texto — hoja de confirmación (plan/[num]/limpio/Vista.tsx:29)
- [~] PLN-23 · Diálogo «Ya pagaste este mes»: «Cambiar de día», «Usarla el mes que viene» / «Pausar y usarla cuando vuelva», «No, mantenerla» · saltar/pausar con mes pagado · PlanEstado.tsx:149-155 · data-pieza="plan-dos-caminos" — dos caminos en hoja (data-pieza="plan-dos-caminos") (plan/[num]/limpio/Vista.tsx:37)
- [~] PLN-24 · Aviso de resultado (role=status); sin refresco periódico · tras acción · PlanEstado.tsx:70,72 · role=status — el aviso no lleva role="status" (plan/[num]/limpio/Vista.tsx:20)

## 10. /n/[id]/presupuestos (carpeta `n/[id]/presupuestos/`)
- [x] PQ-01 · Si no se puede pedir, vuelve a /n/{id}?tab=svc; auto usa PresupuestosAuto, Hogar usa Presupuestos · guarda · page.tsx:25 · redirect (n/[id]/presupuestos/limpio/Vistas.tsx:25)

### Hogar (Presupuestos.tsx)
- [~] PQ-02 · Cabecera «Pedir presupuesto» / «Presupuesto a hasta N», volver; «GRATIS · NO TE COMPROMETE» · siempre · Presupuestos.tsx:74-75,142-145 · APP-NEG-HOGAR-PRESUPUESTOS — título «Presupuesto»; «Es gratis» en la columna (n/[id]/presupuestos/limpio/Vistas.tsx)
- [~] PQ-03 · «Tu casa» obligatoria, Agregar/Cambiar (HojaCasa) · siempre · Presupuestos.tsx:78-87 · «TU CASA · OBLIGATORIO» (n/[id]/presupuestos/limpio/Vistas.tsx:25) — «Tu casa» con Agregar/Cambiar, sin el rótulo «OBLIGATORIO» (n/[id]/presupuestos/limpio/Vistas.tsx)
- [x] PQ-04 · CONSERVAR casa sin ubicar: «No pudimos ubicar tu casa. Revisa la dirección…»; y por candidato «No pudimos ubicar tu casa» · zona sin_punto · Presupuestos.tsx:67,123 · texto (n/[id]/presupuestos/limpio/Vistas.tsx:32)
- [~] PQ-05 · «¿Qué quieres hacer?» y chips «¿Dónde?» (Cocina, Baño, Sótano, Techo, Afuera, Toda la casa) · siempre · Presupuestos.tsx:28,91-93 · «¿DÓNDE?» — «¿Qué quieres hacer?» y «¿Dónde es?»; se fue «Lo mismo para todos…» (n/[id]/presupuestos/limpio/Vistas.tsx)
- [~] PQ-06 · Descripción (500) y medidas (60) opcional · siempre · Presupuestos.tsx:96-102 · «CUÉNTALES», «Medidas» — contador solo pasado 400 (n/[id]/presupuestos/limpio/Vistas.tsx:27-28)
- [x] PQ-07 · Preguntas del servicio (COM-02) · según servicio · Presupuestos.tsx:103-106 · PreguntasServicio (n/[id]/presupuestos/limpio/Vistas.tsx:29)
- [~] PQ-08 · Fotos hasta 6 (obligatoria / opcional / no se piden), subir/quitar · según perfil · Presupuestos.tsx:52,107-111 · «Quitar foto» — sin contador; otro texto de ayuda (n/[id]/presupuestos/limpio/Vistas.tsx:30)
- [~] PQ-09 · «¿A quién se lo mandas? · hasta N»: casillas con «Visita $», días; deshabilitados: solo dueños, no llega, sin punto, «Ya elegiste N» · varios candidatos · Presupuestos.tsx:115-124 · «¿A quién se lo mandas?» (n/[id]/presupuestos/limpio/Vistas.tsx:31-32) — «¿A quién se la mandas?», hasta tres; ya no salen los días que tarda cada uno (n/[id]/presupuestos/limpio/Vistas.tsx)
- [x] PQ-10 · Variantes de un solo negocio: «ahora no se puede a varios», «ningún negocio llega», «solo uno de tu zona» · pocos candidatos · Presupuestos.tsx:66-68 · texto (n/[id]/presupuestos/limpio/Vistas.tsx:31-32)
- [x] PQ-11 · «Cómo funciona» (responden con rango, comparas, no se cobra) · siempre · Presupuestos.tsx:63-65,128-130 · «CÓMO FUNCIONA» (n/[id]/presupuestos/limpio/Vistas.tsx:31-32)
- [~] PQ-12 · «TE FALTA» (casa, negocio, foto, texto) y «Pedir N presupuesto(s)»/«Enviando…» a /pre/{n}; sin sesión /entrar; hoja «Ya lo pediste» · barra teléfono · Presupuestos.tsx:45-47,60,137-138,149 · «Presupuestos · barra» (limpio/Pedir.tsx (FaltaL, error-envio)) — el botón dice lo primero que falta o «Mandar» / «Mandar a los dos / tres» (limpio/Pedir.tsx, n/[id]/presupuestos/limpio/Vistas.tsx)
- [x] PQ-13 · CONSERVAR límites abiertas/día: mensaje del servidor (role=alert) («Ya tienes N solicitudes de Hogar abiertas…», lib/solicitudes.ts:795-797) · tope · Presupuestos.tsx:55-62 · role=alert (limpio/Pedir.tsx (FaltaL, error-envio))

### Auto (PresupuestosAuto.tsx)
- [~] PQ-14 · Cabecera «Cotización / Traslado / Flota a hasta 3», volver; «LO MISMO A CADA …», «GRATIS» · siempre · PresupuestosAuto.tsx:104-105,205-208 · APP-NEG-AUTO-COTIZAR (n/[id]/presupuestos/limpio/Vistas.tsx:41) — «Pedir un precio» con fichas de clase; sin «a hasta 3» ni «Lo mismo a cada…» (n/[id]/presupuestos/limpio/Vistas.tsx)
- [x] PQ-15 · «Por ahora no se puede pedir cotización a varios» · apagado · PresupuestosAuto.tsx:107 · texto (n/[id]/presupuestos/limpio/Vistas.tsx:41)
- [~] PQ-16 · «Tu vehículo» (obligatorio/opcional) Agregar/Cambiar, hoja HojaVehiculo · según servicio · PresupuestosAuto.tsx:109-118 · «TU VEHÍCULO» — fichas de tus vehículos guardados y «Agregar / Otro» (n/[id]/presupuestos/limpio/Vistas.tsx:57)
- [x] PQ-17 · CONSERVAR tamaño del vehículo: chips «TAMAÑO DE TU CARRO» y falta «Elige el tamaño de tu vehículo» · sin vehículo guardado · PresupuestosAuto.tsx:73,121-123 · «TAMAÑO DE TU CARRO» (n/[id]/presupuestos/limpio/Vistas.tsx:43)
- [x] PQ-18 · CONSERVAR domicilio/traslado: «Dónde se recoge / Dónde se entrega» con zona comprobada · traslado o a domicilio · PresupuestosAuto.tsx:125-130 · data-pieza="lugar-carro" (n/[id]/presupuestos/limpio/Vistas.tsx:43)
- [~] PQ-19 · Fecha deseada, «¿ENCIENDE?», «¿RUEDA?» (Sí/No) · traslado · PresupuestosAuto.tsx:132-138 · «FECHA DESEADA» — suma tira de 14 días + fecha; Sí/No (n/[id]/presupuestos/limpio/Vistas.tsx:45-47)
- [~] PQ-20 · Flota: cuántos vehículos (1-200), tipos, cada cuánto · flota · PresupuestosAuto.tsx:142-148 · «CUÁNTOS VEHÍCULOS» — «1 a 200» con menos/más; el número empieza en 6 (n/[id]/presupuestos/limpio/Vistas.tsx, PresupuestosAuto.tsx)
- [~] PQ-21 · «¿Qué necesitas?» nota 10-500 y aviso «No escribas direcciones ni teléfonos» · siempre · PresupuestosAuto.tsx:72,75,152-159 · «CUÉNTALES» — se fue el aviso fijo de no escribir direcciones ni teléfonos; avisa solo si detecta uno (n/[id]/presupuestos/limpio/Vistas.tsx:24)
- [x] PQ-22 · Preguntas del servicio y seguro · según servicio · PresupuestosAuto.tsx:163 · PreguntasServicio (n/[id]/presupuestos/limpio/Vistas.tsx:51)
- [~] PQ-23 · Fotos hasta 6, «Que no se vea la placa», subir/quitar · siempre · PresupuestosAuto.tsx:81,167-172 · «Quitar foto» — sin contador (n/[id]/presupuestos/limpio/Vistas.tsx:52)
- [~] PQ-24 · «¿A qué talleres? · hasta N»: casillas, «el de la ficha», millas / «Misma ciudad», días; «Ya elegiste N» · siempre · PresupuestosAuto.tsx:176-187 · «¿A qué» — sin «el de la ficha» con días ni «Misma ciudad»; queda «Ya escogiste tres» (n/[id]/presupuestos/limpio/Vistas.tsx)
- [x] PQ-25 · Vacíos según formulario (elige recogida/tipos, no hay, ningún transportista cubre, ninguno atiende todos) · sin candidatos · PresupuestosAuto.tsx:178-180 · texto (n/[id]/presupuestos/limpio/Vistas.tsx:53; limpio/Pedir.tsx)
- [x] PQ-26 · «Cómo funciona» · siempre · PresupuestosAuto.tsx:96-98,191-193 · «CÓMO FUNCIONA» (n/[id]/presupuestos/limpio/Vistas.tsx:53; limpio/Pedir.tsx)
- [~] PQ-27 · «TE FALTA» y «Pedir 1 / N cotizaciones» a /pre/{n}; sin sesión /entrar; CONSERVAR topes (lib/solicitudes.ts:969-975, 1215) como error · barra teléfono · PresupuestosAuto.tsx:71-76,93,200-212 · «Cotizar · barra» (n/[id]/presupuestos/limpio/Vistas.tsx:53; limpio/Pedir.tsx) — el botón dice lo que falta o «Mandar»; topes como error (limpio/Pedir.tsx, n/[id]/presupuestos/limpio/Vistas.tsx)

## 11. /n/[id]/viaje (carpeta `n/[id]/viaje/`)
- [x] RV-01 · Sin ?s o servicio no reservable vuelve a /n/{id}?tab=svc · guardas · page.tsx:17,20 · redirect (viaje/page.tsx:17,20, sin cambio)
- [~] RV-02 · Teléfono en 3 pasos (título «Tu envío/mudanza/viaje», «Día y hora», «Revisa y envía»); escritorio todo junto con columna fija · ancho · ViajeBooking.tsx:107,250-281 · «APP-NEG-TRANS-RESERVA · móvil» / «· desktop» (n/[id]/viaje/ViajeL.tsx:16,46-48) — todo en una página, sin 3 pasos (n/[id]/viaje/ViajeL.tsx)
- [~] RV-03 · Cabecera del servicio: GRATIS / POR CAJA / DESDE / PRECIO CERRADO CON FOTOS / POR PERSONA, niño, hasta N; «Cambiar» (vuelve a la ficha) · siempre · ViajeBooking.tsx:87,129-130 · texto (n/[id]/viaje/ViajeL.tsx:18) — cabecera del servicio sin «Cambiar»; se vuelve con la flecha (n/[id]/viaje/ViajeL.tsx)
- [~] RV-04 · Adultos y niños (+/-), interruptor «Asiento de niño · Sin costo» · asiento/privado · ViajeBooking.tsx:121,132-138 · «Uno menos»/«Uno más» — el nombre accesible suma «: Adultos/Niños/…» (n/[id]/viaje/ViajeL.tsx:19)
- [x] RV-05 · Maletas incluidas y extra con precio (o «No incluye maletas») · asiento · ViajeBooking.tsx:141-143 · «MALETAS» (n/[id]/viaje/ViajeL.tsx:22)
- [x] RV-06 · Personas (tope) / Cajas 1-4 · privado / caja · ViajeBooking.tsx:146-147 · texto (n/[id]/viaje/ViajeL.tsx:23-24)
- [~] RV-07 · Fotos 1-6, subir/quitar, error · mudanza con precio cerrado · ViajeBooking.tsx:112,150-155 · «Subir foto» — fotos sin contador «n / 6» (n/[id]/viaje/ViajeL.tsx)
- [x] RV-08 · Dónde te recogen: direcciones guardadas, «FUERA DE SU ZONA» deshabilitada, «Agregar otra dirección» / «Entra para elegir tu dirección» (borrador sessionStorage viaje-borrador) · recogida en casa · ViajeBooking.tsx:65,159-167 · «Dónde te recogen» (n/[id]/viaje/ViajeL.tsx:27-29)
- [~] RV-09 · Destinatario: nombre, teléfono, provincia, dirección, referencia; interruptor «No lleva nada prohibido» · caja · ViajeBooking.tsx:170-178 · «Envío · destinatario» (n/[id]/viaje/ViajeL.tsx:31-34) — mismos campos; «No lleva nada prohibido» es una casilla (n/[id]/viaje/ViajeL.tsx:36)
- [x] RV-10 · «¿A dónde va?» · privado/mudanza · ViajeBooking.tsx:183-184 · «A dónde va» (n/[id]/viaje/ViajeL.tsx:35)
- [x] RV-11 · Nota opcional (200) · siempre · ViajeBooking.tsx:187-188 · «Nota» (n/[id]/viaje/ViajeL.tsx:36)
- [~] RV-12 · Día y salida/hora de recogida; «Quedan N asientos»; «No hay salidas/horas ese día» · paso 2 · ViajeBooking.tsx:193-203 · DateStrip/TimeSlots — cada salida dice «Queda 1» o «Lleno»; se fue la línea «Quedan N asientos» (n/[id]/viaje/ViajeL.tsx)
- [~] RV-13 · Resumen: SERVICIO, CUÁNDO, CAJAS, DESTINATARIO, FOTOS, VA A, PASAJEROS, SALE DE, RECOGIDA, NEGOCIO; precios por concepto · paso 3 · ViajeBooking.tsx:207-220 · «TU VIAJE» — bloque «Resumen» en frase (n/[id]/viaje/ViajeL.tsx:44-48)
- [~] RV-14 · Cómo se cobra: hoy se retiene / al confirmar se cobra; precio cerrado $0 hoy; pagas al negocio · según servicio · ViajeBooking.tsx:220-225,246 · «Reserva · pago» (n/[id]/viaje/ViajeL.tsx:44; n/[id]/limpio/Flujo.tsx:54-57) — en un párrafo, sin línea de tiempo; en asientos y privado ya no dice «Nada se agrega al llegar» (n/[id]/viaje/ViajeL.tsx:46)
- [~] RV-15 · Tarjeta: agregar/elegir/cambiar; «Tu banco la rechazó»; sin sesión «Entra para elegir»; solo tarjeta exigida · con cobro · ViajeBooking.tsx:84,226-228,292 · «Reserva · método de pago» — fila de tarjeta sin insignia de marca; el rechazo va en rojo (n/[id]/limpio/Flujo.tsx)
- [~] RV-16 · «Tu depósito»: se libera si no confirman; otra salida/hora que no te sirve; cancelas 24 h antes = te devuelven; menos = mitad; si no recogen o no sale = devolución · con cobro · ViajeBooking.tsx:230-236 · «Reserva · tu dinero» (n/[id]/viaje/ViajeL.tsx:42; n/[id]/limpio/Flujo.tsx:62) — los casos del depósito van en un párrafo dentro del Resumen, sin lista «Tu depósito» (n/[id]/viaje/ViajeL.tsx)
- [x] RV-17 · «Te avisamos» en Avisos · siempre · ViajeBooking.tsx:240-241 · data-avisos-viaje (n/[id]/viaje/ViajeL.tsx:43)
- [x] RV-18 · Faltas («¿Cuántos viajan?», foto, recogida, destinatario, prohibido, destino, máximo, salida, asientos, tarjeta) · incompleto · ViajeBooking.tsx:79-81 · texto (n/[id]/viaje/ViajeL.tsx:49-50; n/[id]/limpio/Flujo.tsx:26)
- [~] RV-19 · «Continuar» / «Reservar» / «Enviar» / «Pedir precio cerrado» / «Enviando…» a /viaje/{n}(?bajo=1); barra «HOY / SE RETIENE / NO SE COBRA NADA»; sin sesión /entrar · según paso · ViajeBooking.tsx:86,97,247-261,281 · «Reserva · barra» (n/[id]/viaje/ViajeL.tsx:45,49-50) — «Reservar» / «Mandar una caja» / «Pedir precio» con «Hoy $X»; no hay «Continuar» (n/[id]/viaje/ViajeL.tsx)
- [x] RV-20 · 3-D Secure, hoja «Ya lo pediste»; precio que cambió refresca con aviso · al enviar · ViajeBooking.tsx:88-105 · COM-09/10 (n/[id]/viaje/ViajeL.tsx:51)

## 12. /n/[id]/plan (carpeta `n/[id]/plan/`)
- [x] RP-01 · Sin permiso vuelve a /n/{id}?tab=svc · guarda · page.tsx:22 · redirect (plan/page.tsx:22, sin cambio)
- [~] RP-02 · Cabecera con precio «AL MES», volver · siempre · Plan.tsx:75-79 · «APP-NEG-HOGAR-PLAN» — título «Empezar un plan» y tarjeta del servicio con «$X al mes» (n/[id]/plan/PlanL.tsx)
- [~] RP-03 · «Tu casa» obligatoria (HojaCasa) y compatibilidad (fuera de zona, dueños) · siempre · Plan.tsx:83-90 · «TU CASA · OBLIGATORIO» — sin «TU CASA · OBLIGATORIO»; «Hace falta para empezar» (n/[id]/plan/PlanL.tsx:16) — «Tu casa» y compatibilidad; sin «Hace falta para empezar» (n/[id]/plan/PlanL.tsx)
- [x] RP-04 · CONSERVAR casa sin ubicar: CASA_SIN_PUNTO · zona sin_punto_destino · Plan.tsx:45 (lib/planes.ts:150) · texto (n/[id]/plan/PlanL.tsx:16)
- [~] RP-05 · «¿Qué día?»: DÍA FIJO o meses de visita · hay días · Plan.tsx:59,94-96 · «DÍA FIJO» — sin rótulo «DÍA FIJO» a la vista (queda como nombre del grupo) (n/[id]/plan/PlanL.tsx:17)
- [x] RP-06 · Sin días: «Ahora mismo no hay días para la primera visita» + «Llamar» · sin días · Plan.tsx:100-102 · data-pieza="plan-sin-dias" (n/[id]/plan/PlanL.tsx:18)
- [x] RP-07 · Primera visita: 3 opciones con «La más cercana» (radiogroup) · hay días · Plan.tsx:106-111 · «Primera visita» (n/[id]/plan/PlanL.tsx:19)
- [x] RP-08 · «Qué quieres que revisen» (300) y «Cómo entrar» (100) opcionales · siempre · Plan.tsx:117-122 · texto (n/[id]/plan/PlanL.tsx:20-21)
- [~] RP-09 · Tarjeta del plan: elegir/cambiar, rechazo, «SE COBRA $ CADA MES · HOY NADA» / «EL DÍA DE CADA VISITA» · plan con cobro · Plan.tsx:126-131 · «Plan · tarjeta» — frase en minúsculas; data-screen-label «Plan · tarjeta» queda en la sección, no en el botón (n/[id]/plan/PlanL.tsx:23)
- [x] RP-10 · «Este negocio todavía no cobra planes en la app.» · sin cobro conectado · Plan.tsx:133 · texto (n/[id]/plan/PlanL.tsx:24)
- [~] RP-11 · Cómo funciona (primer cobro, próximo cobro, reposición, cambiar/pausar/cancelar) · siempre · Plan.tsx:61-65,135 · «CÓMO FUNCIONA» (n/[id]/plan/PlanL.tsx:25) — sin título «Cómo funciona»; un párrafo bajo el total (n/[id]/plan/PlanL.tsx:28)
- [~] RP-12 · «Próximo cobro» · siempre · Plan.tsx:70 · data-pieza="plan-cobro" — «Próximo cobro» en el bloque del total (n/[id]/plan/PlanL.tsx:27)
- [~] RP-13 · «TE FALTA», «Empezar el plan · $/mes»/«Empezando…» a /plan/{n}(?bajo=1); «HOY NO SE COBRA NADA · CANCELAS CUANDO QUIERAS»; sin sesión /entrar; llave «Ya lo pediste»; precio cambiado · barra teléfono · Plan.tsx:46-47,56,68-71,141-145 · «Plan · barra» — «Empezar el plan» con «Hoy $0»; el botón dice solo lo primero que falta (n/[id]/plan/PlanL.tsx)

## Piezas de fuera que pintan (las heredan las pantallas)
- [x] COM-01 · HojaCasa (dialog «Tu casa»): lista radiogroup, «Agregar otra casa», dirección, tipo, dueño (aviso inquilino), cuartos, baños, pies², año (plomo), mascotas, calefacción, calentador y edades, cómo entrar, «Falta:», «Guardar casa»/«Listo», error · EM, PQ, RP · n/[id]/Oficios.tsx:577-618 · data-screen-label="Mi casa", data-te-falta (n/[id]/limpio/ServOficios.tsx:179)
- [x] COM-02 · PreguntasServicio: «¿Va por seguro?», hasta 3 preguntas (200), aviso fijo · EM, PQ · n/[id]/Oficios.tsx:470-487 · data-pieza="aviso-servicio" (n/[id]/limpio/PreguntasL.tsx)
- [x] COM-03 · HojaVehiculo (dialog «Tu vehículo»): lista, marca, modelo, año (hasta 1950), millaje, TIPO/tamaño (CONSERVAR), medida de gomas con sugerencia, placa y VIN, errores, «Guardar vehículo» · PQ auto · n/[id]/Oficios.tsx:507-575 · data-screen-label="Mi vehículo" (n/[id]/limpio/ServOficios.tsx:127-178)
- [x] COM-04 · LugarCarro (CONSERVAR domicilio): direcciones guardadas, sin punto («Falta ubicarla» + Mis direcciones), fuera de zona, «Otra dirección», «Comprobando/Dentro de la zona», Reintentar, referencia 80 · EM auto, PQ auto · ../_dir/LugarCarro.tsx:109-160 · data-pieza="lugar-carro", data-lugar, data-fuera-zona, data-ninguna-zona, data-zona, data-zona-reintentar (n/[id]/limpio/LugarL.tsx)
- [x] COM-05 · DireccionCampo: sugerencias (combobox), «Usar mi ubicación» (buscando, sin permiso, nada), código postal, pin en mapa · dentro de LugarCarro · ../_dir/DireccionCampo.tsx:79-133; MapaPin.tsx:52-63 · data-pieza="direccion", "sugerencias", "mapa-pin", data-accion="mi-ubicacion" (n/[id]/limpio/LugarL.tsx (DireccionL))
- [~] COM-06 · MiniMapa (toca = «Cómo llegar» o enlace) · camiones · ../_dir/MiniMapa.tsx:19-25 · data-pieza="mini-mapa" — camiones usa su propio mapa: el pin selecciona; «Cómo llegar» es botón de cada tarjeta (camiones/limpio/Vista.tsx:38,46-62)
- [~] COM-07 · MetodoPago (hoja teléfono / ventana 560): tarjetas (predeterminada, rechazada, solo este pago), agregar (número, vence, CVC, ZIP, nombre, guardar), «Falta:», errores, Stripe cargando/falló/Reintentar, notas sandbox, reembolso 3-5 días, Escape/X · venta, pastel, semana, viaje, plan · pago/MetodoPago.tsx:172-261 · data-screen-label="Método de pago", data-nota, data-bloque-tarjeta, data-pago-fallo, data-stripe — hoja de tarjetas sin la etiqueta «predeterminada»; botón «Listo»; el reembolso «vuelve a la misma tarjeta» (pago/limpio/Tarjetas.tsx)
- [~] COM-08 · ResumenPago y SalidasDeposito: líneas, total, línea de tiempo del cobro, retención, fila de tarjeta, error; casos del depósito · n/viaje · pago/ResumenPago.tsx:26-125 · screenLabel que le pasa quien lo usa — en viajes es un párrafo en frase, sin línea de tiempo ni insignia de marca (n/[id]/viaje/ViajeL.tsx; n/[id]/limpio/Flujo.tsx)
- [x] COM-09 · «Ya lo pediste»: «Ver lo que pediste» / «Hacer otro», error · llave · llave/useLlave.tsx:36-49 · «Ya lo pediste» (llave/useLlave.tsx:36-49, la misma hoja de siempre)
- [x] COM-10 · 3-D Secure: texto según qué se cobra o retiene, «Confirmar con mi banco», «No fui yo» (sandbox), «La verificación terminó», «Si cierras no se cobra: lo retenido se suelta solo» · banco lo pide · pago/Verificacion.tsx:64-121 · data-pantalla="PAGO-3DS", data-pieza="verificacion-terminada" (pago/limpio/Verificacion.tsx:10-24)
- [~] COM-11 · Modos (pestañas recoger/entrega) · venta, pastel · n/[id]/MenuCliente.tsx:474-485 · role=tablist/tab — grupo con aria-pressed (ya no tablist/tab); «Delivery» en español (pago/limpio/Fecha.tsx:53)
- [x] COM-12 · AlergiaPedido: 9 alérgenos, nota, «no escribas nombres», aviso de cocina, «no atiende alergias» · pastel, semana · n/[id]/pagar/AlergiaPedido.tsx:24-54 · data-alergia, data-alergia-nota, data-alergia-aviso (n/[id]/pagar/limpio/Vista.tsx:101-102,179-183; semana/limpio/Comun.tsx:54-61)
- [~] COM-13 · Ciudad por abrir: meta de negocios, lista de espera «Avísame cuando llegue»/quitar, Publica, Recomienda, ciudad abierta cercana, toast · camiones · PantallaPronto.tsx → CiudadPronto.tsx · data-screen-label="APP-CIUDAD-PRONTO" — rótulos en frase, «·» por coma (limpio/CiudadPronto.tsx:14-40)
- [x] COM-14 · Franja «negocio no recibe nada nuevo» (puede cancelar / pedir ayuda) y «Estamos revisando tu pago» · viaje, plan · FranjaSeFue.tsx:9-13; NegocioSeFue.tsx · data-negocio-se-fue="franja", data-pago-en-revision (NegocioSeFue.tsx:27,41)
- [~] COM-15 · Ayuda con el viaje (AyudaCita, rama trans): formulario (tu viaje, fotos 0-4 obligatorias en cobro y equipaje, motivo: cobro, tarde, no pasó, manejo inseguro, equipaje, otro; nota 15-500; quieres devolución/reponer/avisar; cómo funciona; «Te falta»; «Enviar solicitud») y estado (pendiente, aceptó, propone cambio, no pudo, en revisión, terminada; «Entendido», «Aceptar $», «Pedir revisión a To’Latino», «Me lo devolvieron / No», «Ampliar»; respuesta, pasos, lo que mandaste); fuera de plazo (7 días) · /viaje/{n}/ayuda · cita/[num]/ayuda/AyudaCita.tsx:136-260 (estado), 290-435 (formulario); Garantia.tsx · data-pantalla="APP-NEG-CITA-AYUDA" y "-ESTADO", data-screen-label «Ayuda con la cita · …» — sin contadores de nota ni de fotos; «Cuéntanos»; suma la línea del 911; «Te falta» solo dice la primera falta (cita/[num]/ayuda/limpio/Ayuda.tsx)
- [~] COM-16 · Hoja de El Compa sobre la operación · ayuda con Compa encendido · soporte/compa/hoja-ayuda.tsx:28-48 (CompaVecino, no inventariado: es la hoja de El Compa) · n/a (soporte/compa/hoja-ayuda.tsx, la misma hoja de siempre) — con la app nueva la hoja pinta la vista nueva de El Compa (soporte/compa/hoja-ayuda.tsx:38)

## Los puntos a CONSERVAR (dónde salen)

## Interruptor `comida.camion_irse`

## Notas de líneas
