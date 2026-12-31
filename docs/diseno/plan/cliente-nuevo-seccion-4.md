# Cliente nuevo · Sección 4: Comunidad y Eventos

Detrás de `cliente.limpio`, apagado. La lógica sigue en los archivos de hoy; las vistas nuevas están en `comunidad/limpio/` y `eventos/limpio/` y solo pintan. [x] = está en la nueva; [~] = está, con otra forma o texto; nada quedó en [ ]. Revisado por código línea por línea; lo principal, además, en navegador.

## 31 dic · Igualada al modelo «Lo que ve el cliente» (MJ, ML)
Orden, textos y navegación son los del modelo, palabra por palabra. Manda esta lista sobre las líneas de abajo cuando no coincidan.

**Se aparta porque el servidor no lo da:** el saldo en el muro y en Rango, las distancias, los filtros de Hoy por clase, votar en Hoy la encuesta de un negocio, «Yo también lo recomiendo, N», «¿Para qué?», el texto y las respuestas para quien no tiene cuenta (y 3 actividades en vez de más), «Se repite», el parqueo y la entrada de niños, y Wallet. «Ganó X» sale solo al abrir el mes.

**Boletos:** Mis boletos trae «Transferir» y «Cambiar nombre» con los plazos de la orden; «Ver boleto» sigue en la orden. Cancelar entra sin nada marcado.

**Se conserva, aunque el modelo no lo dibuja:** los avisos de seguridad (911 y 988) y la regla 6 del barrio, la línea legal de Monedas, «Quien hizo trampa no sale», la hora de fin y las especiales en las tarjetas, «Tú recibes $X», el plazo de 24 horas en Pagar, «Vas gratis» y el botón «Enviar a revisión», que no se apaga: al tocarlo dice qué falta.

## Con quién se comparó (BU)
Comunidad: Nextdoor y Reddit (votos en una cápsula, conversación con respuestas dentro, caja fija abajo). Eventos: Eventbrite y DICE (afiche primero, barra fija de compra, boleto con su código al frente).

## Lo que trae el dibujo y no da el servidor (no se inventó)
- Comunidad: «Deshacer» al borrar un comentario, «Yo también lo recomiendo, N», campo libre «¿Para qué?», recomendar un negocio que no está en la lista (lleva a `/recomendar`), título y detalle separados, votar la encuesta de un negocio desde Hoy, elegir ganador del mes.
- Eventos: seguir o reportar a un organizador, preguntas «Antes de ir» y «¿Hay parqueo?», nombre por cada entrada de una mesa, «Se repite» al publicar, «Te avisamos un día antes», nombre de la persona al transferir.

## Lo que el dibujo no traía y se conservó con el estilo nuevo
Mapa y «Cómo llegar» en la ficha, varias fechas, patrocinados, código de descuento, extras, lista de espera con turno, cambio de fecha con sus dos opciones, política con plazos, «Quien publica» en computadora, «Le sirvió a…», ediciones de un comentario, sanción y apelación, línea 988, invitado de otra ciudad y paginación.

## Por mirar (forma distinta de la de hoy, por el dibujo)
- Hoy en el barrio y Mensajes van sin columna derecha en computadora; lo mismo está en el menú de la izquierda.
- La lista de «lo mío» (monedas, bloqueados, invitar) sale debajo de tus publicaciones en Mi perfil.
- La escalera de rangos enseña 4 y «Ver los 10»; las insignias dicen qué son al tocarlas.
- El orden de la cartelera y «¿Cuántos van?» usan un selector y −/+ en vez de filas de botones.
- `orden/{número}/ayuda` (escribir a soporte) sigue con el diseño de hoy hasta la sección 7.

## Comunidad
### Muro con cuenta (APP-COM-FEED)
#### Entrada y filtros
- [x] Sin sesión muestra Invitado; con sesión sin nombre → `/entrar?volver=`; sin bienvenida… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Parámetros URL `t=sig`, `k=pregunta|recomendacion|encuesta|publicacion`, `d=5|10|30`,… — sin cambio: lógica/servidor (archivo de hoy)
- [x] force-dynamic; título «Comunidad · To'Latino»; noindex/nofollow/nocache en todo… — sin cambio: lógica/servidor (archivo de hoy)
- [x] PieWeb al final (también en Invitado) · page.tsx:20,26 — page.tsx sigue poniendo PieWeb
- [~] Sello «CIUDAD · INVITADO · DE X» si vive en otra ciudad · Muro.tsx:201, sesion.ts:25-26 — no sale la ciudad; solo si eres invitado, en una frase (Muro.tsx:22)
- [~] Caja «¿Qué pasa en tu cuadra, {nombre}?» con avatar y «+» → /comunidad/nuevo (role=link… — «barrio» en vez de «cuadra»; icono de foto en vez de «+» (Muro.tsx:28)
- [x] Botón «Filtros» (resaltado si hay distancia u orden nuevo) · Muro.tsx:211-213 — Muro.tsx:29
- [x] Chips Todo · Siguiendo · Preguntas · Recomendaciones · Encuestas · Publicaciones (fila… — Muro.tsx:30
- [x] Hoja «Qué ves primero»: Toda {ciudad}/5/10/30 millas; «Más votados primero»/«Lo más… — Muro.tsx hojaFiltros + Marco.tsx:59-72
- [~] Línea resumen del filtro activo («A N MI DE TI · RECIENTES») · Muro.tsx:216-220 — frase completa en vez de «A N MI DE TI · RECIENTES» (Muro.tsx:31)
#### Lista y orden
- [x] 20 por página, cursor; «Ver más» / «Cargando…»; error «No se pudo cargar. Revisa tu… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Orden «top» por hot; «new» por fecha · lib/comunidad.ts muro() — sin cambio: lógica/servidor (archivo de hoy)
- [x] Fijada de la ciudad arriba solo en «Todo» sin tipo (pregunta = «PREGUNTA DE LA SEMANA ·… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Lo mío de los últimos 15 min va primero (orden top, «Todo») · lib/comunidad.ts muro()… — sin cambio: lógica/servidor (archivo de hoy)
- [x] «Siguiendo» trae de cualquier ciudad · lib/comunidad.ts muro() — sin cambio: lógica/servidor (archivo de hoy)
- [x] Ocultos: bloqueo ida y vuelta, silenciados, lo que marqué «ya no lo ves»… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Vacíos distintos: Siguiendo («Todavía no sigues a nadie»), con filtro («Nada con ese… — Muro.tsx:37 (añade «Ver todo»)
- [x] «Hoy en el barrio» en carrusel tras la 2.ª publicación (o al final si hay ≤2), solo en… — con «Se borra a las 24 horas»
#### En vivo
- [x] SSE `/api/comunidad/vivo?ciudad=`; reconexión 1→30 s; al reconectar trae lo perdido ·… — sin cambio: lógica/servidor (archivo de hoy)
- [~] Publicación nueva: avisos juntados 1,5 s → píldora flotante «N publicaciones nuevas ·… — píldora sin la palabra «Ver»; con flecha (Muro.tsx:32)
- [x] «Ver» inserta arriba y sube suave (sin animación con reducir movimiento; respeta… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Si vuelve sola arriba tras bajar >300 px, entran solas y la píldora se va ·… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Votos y cantidad de comentarios cambian en su sitio sin reordenar; mi voto se conserva… — sin cambio: lógica/servidor (archivo de hoy)
#### Tarjeta (Tarjeta.tsx; la usan muro, hilo y perfil)
- [~] Autor: avatar/iniciales; «· tú»; toque → perfil (no en oficial) · :45-47, Muro.tsx:229 — «, tú» (Publicacion.tsx:36)
- [~] Rango visible desde 4 (Sargento), escudo gris 4–8 y dorado 9–10; «Cuenta oficial»;… — marca en píldora; sin escudo gris/dorado (Publicacion.tsx:33,36)
- [~] Barrio o «Invitado · de …» (color especial), «· N mi» con filtro de distancia; «hace»… — sin color especial de invitado (Publicacion.tsx:34-36)
- [~] «Resuelta» (pregunta) o «Editada» · :48 — «, editada» sale también junto a «Resuelta» (Publicacion.tsx:36,43)
- [x] Menú «Opciones» · :49 — Publicacion.tsx:41
- [x] Texto y «Ver traducción» (si idioma distinto y no es mío): Traduciendo… / Ver original… — Publicacion.tsx:45 (label de Traducir completo)
- [x] Tocar texto/«Comentar» o el contador abre el hilo · :49,52 — Publicacion.tsx:44,60
- [x] Votos ± con puntaje (lo mío no: aviso «Lo tuyo lo votan los demás.»); de otra ciudad se… — Publicacion.tsx:59-61
- [x] Guardar (relleno si guardada) con aviso «Guardada en Mi cuenta.» / «La quitaste de… — Publicacion.tsx:62
- [x] Compartir: copia enlace /comunidad/p/{id}; si falla, muestra la URL en el aviso ·… — Publicacion.tsx:62 + Muro
- [x] Oculta por moderación (solo autor): aviso + motivo + «Apelar» →… — Publicacion.tsx:42
- [x] «N foto(s) espera(n) revisión» (solo autor) · :60-65 — Publicacion.tsx:46
- [~] Carrusel de fotos con snap, contador i/N, 4:5 (4:3 en detalle), máx 520 px de alto ·… — siempre 4:3, también en el muro; contador «i de N» (Publicacion.tsx:47-49, comunidad.css:233)
- [x] Caja de negocio recomendado («RECOMIENDA · PARA X», verificado, sub·★(n), «Ver») →… — «Lo recomienda para X», y debajo categoría y calificación
- [~] Fuente de nota de voz de la casa: medio + dominio, «Leer en el medio», pestaña nueva,… — botón dice «Leer» (aria «Leer en el medio») (Publicacion.tsx:51)
- [x] Encuesta: % y votos solo tras votar o cerrar; voto no se cambia; «CIERRA EN N… — Publicacion.tsx:52-56
- [x] Aviso 911 en temas de salud · :120-125 — Publicacion.tsx:57
#### Menú de publicación y deshacer
- [x] Mía: «Editar» (con hora límite «Puedes editarla hasta las…», apagada con porqué si… — mismo acc.menu; hoja Marco.tsx:59-73
- [x] Mía y recomendación: «Destacar en Negocios» (Sargento Mayor, 1 al mes, 7 días) ·… — mismo acc.menu; hoja Marco.tsx:59-73
- [x] Mía: «Borrar» → confirmar → «Publicación borrada.» + «Deshacer» 10 s (servidor acepta… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Ajena: Guardar/Quitar, Compartir · Muro.tsx:79-81 — mismo acc.menu; hoja Marco.tsx:59-73
- [x] Ajena (no oficial): Ver perfil, Silenciar (aviso «Deshacer» 8 s), Bloquear (confirmar;… — mismo acc.menu; hoja Marco.tsx:59-73
- [x] Ajena (no oficial): «Reportar» (desaparece para mí) · Muro.tsx:83-84 ·… — mismo acc.menu; hoja Marco.tsx:59-73
- [x] Todas las acciones: una a la vez (busy); sin sesión → /entrar?volver=; error de red «No… — sin cambio: lógica/servidor (archivo de hoy)
#### Columna escritorio
- [x] Ver «Marco común». — ver Marco común
### Hoja Reportar (compartida)
- [x] Paso 1: radiogrupo de motivos (REP, lib/moderacion-comun; chat usa los suyos), «Nadie… — Reportar.tsx:15-17
- [x] Paso 2: nota opcional hasta MAX_NOTA (300) con contador, aviso 911, error, «Enviando…»,… — Reportar.tsx:19-23
- [x] Paso 3: «Recibido. Gracias por cuidar el barrio.» + «Ya no lo ves. Lo revisamos en 48… — Reportar.tsx:26-27
### Invitado (sin cuenta) · Invitado.tsx
- [x] «Entrar» / «Entrar con mi teléfono» → /entrar?volver=/comunidad · :23 — Invitado.tsx:21-24 (tarjetas y botón principal entran)
- [~] Portada: kicker «COMUNIDAD · CIUDAD», título «La conversación del barrio», texto… — sin antetítulo «COMUNIDAD · CIUDAD»; título «La conversación de tu barrio» (Invitado.tsx:20)
- [~] Cifras: vecinos verificados, preguntas de la semana, negocios recomendados (celular… — «Vecinos en X», sin «verificados»; las 3 cifras también en celular (Invitado.tsx:23)
- [~] Vista bloqueada «ASÍ VA LA CONVERSACIÓN HOY · SOLO VECINOS»: 3 actividades «Un vecino ·… — título «Lo que se habla hoy», sin «solo vecinos» escrito ni barras; candado (Invitado.tsx:24)
- [x] 3 beneficios (preguntar, recomendar, subir de rango) y línea fija · :27-31,87-96 — Invitado.tsx:25-28
- [~] «hace N» con useAhora; data-screen-label «Comunidad · muro de registro», «· solo… — falta data-screen-label «· portada desktop» (Invitado.tsx:19)
### Publicación / hilo (APP-COM-POST)
#### Publicación (p/[id]/Publicacion.tsx)
- [x] URL: `o=new` (orden), `nueva=1`, `editada=1`, `ayuda=988`; hash `#c{id}` y `r={raíz}` ·… — sin cambio: lógica/servidor (archivo de hoy)
- [x] «no está»: borrada/oculta/bloqueo/«ya no lo ves» («Esta publicación ya no está») o… — Hilo.tsx:35-38
- [x] Autor ve la suya oculta con motivo; el hilo solo si estado visible ·… — Publicacion.tsx:42 + Hilo.tsx:48 (si no visible, añade «comentarios cerrados»)
- [x] Línea 988 si `ayuda=988` · Publicacion.tsx:60, Linea988.tsx («Aquí estamos», role=note) — Hilo.tsx:43
- [x] «Publicado. Lo ven tus vecinos de {ciudad}. Los puntos llegan…» (role=status) ·… — Hilo.tsx:44
- [x] Aviso «Cambios guardados.» si `editada=1` · Publicacion.tsx:33 — sin cambio: lógica/servidor (archivo de hoy)
- [x] Tarjeta completa con su menú; tras borrar se puede deshacer;… — Hilo.tsx:46-47
- [x] Escritorio: «QUIEN PUBLICA» (rango o marca · barrio → perfil) y reglas ·… — Hilo.tsx:40-42 + reglas Marco.tsx:51
- [x] Encabezado con volver y sub «CIUDAD · HACE» · Publicacion.tsx:48 — la ciudad y el «hace» van con el autor
#### Hilo (p/[id]/Hilo.tsx)
- [~] Destacada: la que «LE SIRVIÓ A {X}» o «MÁS VOTADA» (orden top, ≥5 votos, >1 raíz) con… — sin «N votos» en el rótulo; «Te sirvió» si es tuya (Hilo.tsx:74)
- [x] «También recomiendan / Recomendados en este hilo»: barra %, votos, voto (mismo toque… — Hilo.tsx:96,112-119
- [~] Encabezado «N comentarios» + orden «Más relevantes»/«Más recientes» (ChipOrden, menú,… — botón que alterna «Más votados/Más nuevos» (antes menú «Más relevantes/Más recientes»); solo con >1 comentario (Hilo.tsx:98-99)
- [x] 20 raíces por página, «Ver más comentarios» · :122-127,392 · comHilo — Hilo.tsx:102
- [x] Respuestas: «Ver N respuestas»/«Ocultar respuestas»/«Ver más respuestas» (50);… — Hilo.tsx:83-92
- [~] Fila: foto, nombre, «tú», marca de rango (≥4) o Anfitrión, «LE SIRVIÓ A QUIEN… — mejor = «Le sirvió a X»; rango sin tono oscuro 9-10 (Hilo.tsx:56-78)
- [~] «Me gusta» (toggle; sin voto en contra; no en lo mío; no en otra ciudad) · :71-77,293-296 — en lo tuyo el botón ahora se toca y avisa «lo votan los demás» (Hilo.tsx:80)
- [x] «Me sirvió» (solo quien preguntó, raíces, sin mejor aún) → «Marcaste que te sirvió. Le… — Hilo.tsx:78
- [x] Comentario borrado «Comentario eliminado» / oculto «Comentario oculto por las reglas… — Hilo.tsx:58-59
- [x] Menú «…»: Editar (plazo com_editar_min; apagado con porqué; no si cerrados) · :260-267 — x.menu, Hilo.tsx:79
- [~] Menú: «Ver ediciones» (hoja con VERSIÓN ACTUAL / ANTERIOR / ORIGINAL, `data-version`) ·… — rótulos «Como está ahora/Anterior/Original»; data-version está (Hilo.tsx:24-25)
- [x] Menú: «Borrar comentario» con confirmación (sin deshacer; con respuestas queda el… — x.menu (Hilo.tsx:79); la raya separadora no se pinta
- [x] Menú: «Esta me sirvió más» (cambiar la mejor) · :270 — x.menu (Hilo.tsx:79); la raya separadora no se pinta
- [x] Menú ajeno: perfil, silenciar, bloquear, «Reportar comentario» · :271-274 ·… — x.menu (Hilo.tsx:79); la raya separadora no se pinta
- [~] Responder: franja «Respondiendo a X ✕», texto «@Nombre », foco · :182-188 — «Respondes a X» + «Quitar» (Hilo.tsx:129)
- [x] Editar: franja «Editando ✕»; Esc cancela; Ctrl/Cmd+Enter envía · :189-190,217-221 — sin cambio: lógica/servidor (archivo de hoy)
- [x] Caja: fija abajo (celular) / en línea arriba de la lista (escritorio, con pista); máx… — con la pista de Ctrl + Enter y Esc
- [x] Publicar comentario/respuesta: avisos «Comentario publicado.»/«Respuesta… — sin cambio: lógica/servidor (archivo de hoy)
- [x] «Recomendar un negocio»: hoja con buscador (≥2 letras, 250 ms, sin resultados «No lo… — Hilo.tsx:131-132, BuscaNegocio.tsx:15-35 (220 ms; fila «No está en la lista»)
- [~] Negocio ya recomendado: «YA LO RECOMENDARON AQUÍ», «Sumar mi voto»/«Ya sumaste tu… — título «Ya recomendaron a X»; «Recomendarlo igual» (Hilo.tsx:26-28)
- [x] Sanción (no puede comentar): alerta con texto + «Ver y apelar» (en celular fija abajo);… — la alerta sale también en otra ciudad
- [x] Otra ciudad: nota «Solo comentas y votas en la Comunidad de tu ciudad…»; sin caja, sin… — Hilo.tsx:105
- [x] Comentarios cerrados: nota · :385 — Hilo.tsx:104
- [~] Vacío: «Nadie ha respondido todavía» (pregunta) / «Sin comentarios todavía» · :386-391 — sin título «Sin comentarios todavía»: solo la frase (Hilo.tsx:101)
- [x] Desde aviso/push `#c{id}` (+`?r=`): abre respuestas, baja y resalta 2,5 s… — Hilo.tsx:66 (id c{id}); data-marcado lo pone la lógica
- [x] En vivo `?post=`: nuevos en «Recientes» entran solos, en «Relevantes» píldora «N… — sin cambio: lógica/servidor (archivo de hoy)
### Publicar y editar (APP-COM-NUEVO) · nuevo/Nuevo.tsx
- [x] URL `k=`, `q=` (máx 300, «Pregúntale al barrio» desde Buscar), `editar=id`; sin sesión… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Editar no disponible: «Esta publicación ya no está» / «Ya no se puede editar» +… — Nuevo.tsx:24-29
- [x] 4 tipos (radio, teclado); al editar los otros apagados; candado en Encuesta si rango <3… — al editar se ve el tipo
- [x] Encuesta bloqueada: «Las encuestas se abren en Cabo» (rango actual) y sin barra ·… — Nuevo.tsx:51
- [x] Sanción: alerta + «Ver y apelar»; ciudad no abierta: nota; en ambos no se publica ·… — Nuevo.tsx:48-49
- [x] Negocio: buscar (≥2 letras, 220 ms, máx 60, «No encontramos ese negocio»), tarjeta… — Nuevo.tsx:39,52-54 + BuscaNegocio
- [x] Casilla «No es mi negocio y no trabajo ahí.» (role=checkbox) · :173-179 — Nuevo.tsx:60
- [x] «¿Para qué lo recomiendas?» chips de subcategorías (una) · :180-184 — Nuevo.tsx:59
- [~] Texto 10–1000 con contador, error en rojo (role=alert, verAviso), aviso de emergencia… — contador solo al empezar a escribir (Nuevo.tsx:55-58)
- [x] Tema opcional (preguntas); en Salud avisa que saldrá el aviso médico · :192-197 — Nuevo.tsx:61-62
- [x] Encuesta: 2–4 opciones (60), agregar/quitar; duración 1/3/7 + máx de config (3 por… — Nuevo.tsx:63-65
- [x] Fotos hasta 4 (no en encuesta), quitar, subida secuencial «…», error/revisión, nota de… — Nuevo.tsx:66-68 («Subiendo…»)
- [x] «Lo ven tus vecinos de {ciudad}» + «SALE COMO INVITADO · DE X» / nombre y barrio;… — Nuevo.tsx:69
- [~] Vista previa en vivo (aside escritorio) y reglas · :102-112,114 — la vista previa usa la tarjeta real; reglas al lado (Nuevo.tsx:43-44)
- [x] Botón «Publicar»/«Guardar cambios»/«Publicando…» con nota (error local o «LOS PUNTOS… — dicho junto a las reglas
- [x] Al publicar: router.replace a /comunidad/p/{id}?nueva=1 (o ?editada=1) [&ayuda=988];… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Rechazos de servidor visibles: negocio propio/inactivo,… — sin cambio: lógica/servidor (archivo de hoy)
### Vecino (APP-COM-VECINO) · v/[id]/Vecino.tsx  (`id=yo` = mi perfil)
- [x] No existe/bloqueo: «No encontramos a este vecino»; si yo bloqueé: «Bloqueaste a X» +… — Vecino.tsx:18-27
- [~] Foto (borde si fundador), nombre, «Le dicen «…»», rango o marca de casa con texto fijo… — rango sin número; zona y «en X desde» en una línea (Vecino.tsx:40-49)
- [x] Etiqueta fundador («FUNDADORES · #N» / «FUNDADOR DE X») · :104 — Vecino.tsx:46
- [x] Publicaciones/Seguidores/Siguiendo (ocultables); en el mío, seguidores y siguiendo… — Vecino.tsx:50
- [x] Seguir/Siguiendo con aviso · :62-69 · vecSeguir — Vecino.tsx:53
- [x] «Mensaje» (apagado si no me sigue/no me escribió, con explicación; no existe para voz… — Vecino.tsx:54-56
- [x] Menú: silenciar / quitar silencio, bloquear, reportar persona · :70-78,120 ·… — Vecino.tsx:39 + menu
- [x] Banda «Silenciaste a X … Quitar» · :126-132 — Vecino.tsx:58
- [~] Mi perfil, lista: rango y puntos → /rango; N monedas → /monedas; Editar mi perfil;… — «Editar mi perfil» es botón arriba; la lista (rango, monedas, etc.) quedó DEBAJO de las publicaciones (Vecino.tsx:51,69-76)
- [x] Editar (hoja): presentación 160 con contador, apodo 20, año (4 dígitos, numérico),… — Vecino.tsx:81-91
- [~] Insignias (2 columnas) · :135-145 — pastillas; la descripción solo al tocar (Vecino.tsx:47)
- [x] «LO QUE PUBLICASTE/PUBLICÓ»: Tarjetas con voto/encuesta/guardar/compartir/menú, «Ver… — Vecino.tsx:59-67
- [x] Vacíos: silenciado / mío (con «Publicar») / ajeno · :150-158 — Vecino.tsx:63-65
- [x] En este perfil las tarjetas no tienen onAuthor · :149 — sin cambio: lógica/servidor (archivo de hoy)
### Rango (APP-GAM-RANGO) · rango/Rango.tsx
- [~] Volver a /comunidad; sub «RANGO · N PTS»; miRango · rango/page.tsx, :45 — sin «RANGO · N PTS» arriba; los puntos van en la tarjeta (Rango.tsx:25)
- [x] Tarjeta oscura: número, «RANGO N DE 10», nombre, puntos totales y «N de tope HOY» ·… — Rango.tsx:25
- [~] «Para {siguiente}»: requisito, barra de puntos, condición x/n (color si cumplida), nota… — la condición cumplida no cambia de color (Rango.tsx:26-31)
- [x] Atajo según rango: 1 Publicar, 2 Ir a la conversación, 3 Recomendar · :29-30,67 — Rango.tsx:34
- [x] Texto para General (10) y línea fija de puntos · :70-71 — Rango.tsx:33,35
- [x] «Lo que ya puedes hacer» (con «Cuando abra El Patio») · :74-83 — Rango.tsx:37-39
- [~] Escalera de 10: estados hecho/actual(«TÚ»)/bloqueado; 9 «POR INVITACIÓN», 10 «3… — muestra solo 4 escalones; «Ver los 10» (Rango.tsx:44-49)
- [x] «Cómo se ganan los puntos» y reglas con tope (aside en escritorio) · :31-43,102 — Rango.tsx:40-43 (reglas al lado: «Así no se gana»)
- [x] «Tus puntos»: movimientos (+ / −) con hace · :104-113 — Rango.tsx:50
- [x] Insignias · :115-126 — Rango.tsx:53
- [x] Botones «Tabla del Barrio» y «Mis monedas» · :128-131 — Rango.tsx:56-59
### Tabla (APP-GAM-TABLA) · tabla/Tabla.tsx
- [x] URL `m=anterior`, `t=rec|resp` · tabla/page.tsx, :33 — sin cambio: lógica/servidor (archivo de hoy)
- [x] Ciudad sin tabla: «Esta ciudad todavía no tiene tabla.» · :26 — Tabla.tsx:18
- [~] Sub con estado: «SE REINICIA EL», «CERRADA · GANÓ X», «CONGELADA · SE CIERRA EL» · :29-32 — estado en la pestaña del mes; sin la ciudad (Tabla.tsx:29-30)
- [x] Selector de mes (tablist, flechas de teclado) y chips… — Tabla.tsx:28-34
- [x] «Vas #N con X puntos» / excluido / aún no estás → abre Rango · :39-41,61-65 — Tabla.tsx:35
- [x] Filas (`data-fila`): posición (top 3 dorado), foto, nombre «· tú», rango · barrio,… — nombre, rango y barrio también en los tres primeros
- [x] Vacío «Todavía nadie suma puntos» · :77 — Tabla.tsx:40
- [x] «Ver más» con cursor por mes|pestaña; error de red · :34-38,79 · tablaMas — Tabla.tsx:42
- [x] Notas (premio de monedas si >0, cierre, por ciudad) · :42-47,80-82 — Tabla.tsx:43
- [x] Excluidos, oficial y bloqueados no salen (su lugar cuenta) · lib/tabla.ts (cabecera de… — sin cambio: lógica/servidor (archivo de hoy)
### Monedas (APP-GAM-MONEDAS) · monedas/Monedas.tsx
- [~] Volver a /comunidad/rango; sub «N MONEDAS · SE GANAN, NUNCA SE COMPRAN» · :149 — sin «N monedas» en el encabezado; «se ganan, nunca se compran» está en la línea fija (Monedas.tsx:53-57)
- [x] Saldo (`data-saldo`), «SIN VALOR EN DINERO», línea fija · :152-162 · misMonedas — Monedas.tsx:55-57
- [x] «Cómo se ganan» y reglas (aside en escritorio) · :135-146,164 — Monedas.tsx:81-84
- [x] Cupones de la ciudad en rejilla: foto, costo, «USADO/CANJEADO», botón Canjear/Te faltan… — el costo sale siempre; «canjeado» cuando ya es tuyo
- [x] Sin cupones: «Todavía no hay cupones en X… no vencen» · :189-195 — Monedas.tsx:78
- [x] Hoja de canje: cuesta, tienes, condiciones, nota (agotado/faltan/plazo), «Canjear por… — Monedas.tsx:37-51
- [x] Canje: actualiza saldo, listas y movimientos, abre código; errores del servidor (5 s) ·… — lógica; abre codigo Monedas.tsx:22
- [x] Hoja de código: QR (`data-qr-cupon`), código (`data-codigo`), tachado si usado, «VENCE… — Monedas.tsx:22-35
- [x] «Tus cupones» (vigente/usado/«VENCIÓ · MONEDAS DEVUELTAS»), Enter abre · :114-134 — Monedas.tsx:59-64
- [x] «Movimientos» ± · :200-210 — Monedas.tsx:85-88
- [x] «Ver más» de cupones, mis cupones y movimientos (conRed reintenta) · :101-112 ·… — Monedas.tsx:53,63,79,87
### Mensajes (APP-COM-MENSAJES) · mensajes/Mensajes.tsx
- [x] En vivo: `<RefrescoVivo k="dm">` recarga la 1.ª página conservando lo de «Ver más» ·… — mensajes/Mensajes.tsx monta RefrescoVivo también con Vista
- [~] Sub «N SIN LEER» o «VECINOS QUE TE SIGUEN»; volver a /comunidad · :34,38 — sin «Vecinos que te siguen»; «N sin leer» dentro (Mensajes.tsx:15)
- [x] Regla visible (solo a quien te sigue; texto y fotos) · :40-43 — Mensajes.tsx:16
- [~] Fila: foto, nombre, hace, «Tú: …» / «Foto» / «Mensaje oculto por To'Latino», punto sin… — punto de sin leer → píldora «Nuevo» (Mensajes.tsx:17-22)
- [x] Vacío · :58 — Mensajes.tsx:23
- [x] «Ver más» con cursor y error · :28-33,60 · dmLista — Mensajes.tsx:24
- [x] «Mensajes con negocios» → /cuenta/mensajes · :61-65 — Mensajes.tsx:25
### Conversación (APP-COM-CHAT) · mensajes/[id]/Chat.tsx  (id = la otra persona)
- [x] Abrir marca leída y recuenta el contador · mensajes/[id]/page.tsx · conversacion,… — sin cambio: lógica/servidor (archivo de hoy)
- [x] «No encontramos esta conversación» + «Volver a Mensajes» · :70-80 — Chat.tsx:19-22
- [x] Cabecera: píldora (rango · zona · «te sigue») → perfil; «Opciones» · :81-82,113-119 — con su foto
- [x] Menú: Ver perfil; «Silenciar conversación»; «Reportar conversación» (motivos… — menu en Chat.tsx:28
- [x] «Ver anteriores» (50) · :97-102,120 · dmAnteriores — Chat.tsx:31
- [~] Burbujas propias/ajenas, saltos de línea, hora; auto-scroll al final · :56,121-139 — hora como «Hace 3 h»; revisar en captura que la caja fija no tape el último mensaje (Chat.tsx:32-50)
- [x] Oculto: «Mensaje oculto por To'Latino»; foto quitada; foto 180×140 (abre aparte), «Foto… — Chat.tsx:39-44
- [x] «Ver traducción» solo en lo de la otra persona (dm_message) · :123,135 — Chat.tsx:46
- [x] En vivo (useMensajesVivo; vuelve a pedir desde la foto en revisión; si falla, refresca)… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Vacío «Escríbele a X…»; si no puede: motivo («Solo le escribes a quien te sigue.» /… — Chat.tsx:48-49
- [x] Caja (fija en celular): foto (solo image/*, subida privada, miniatura, «Quitar foto»,… — Chat.tsx:52-60
- [x] Tras enviar: crisis → 988 14 s; foto en revisión → aviso · :91-94 — sin cambio: lógica/servidor (archivo de hoy)
- [x] `data-msg-foto`, `data-chat-adjunto` — sin cambio: lógica/servidor (archivo de hoy)
### Hoy en el barrio (APP-COM-HOY) · hoy/
- [x] Público (también sin sesión). Con sesión y bienvenida → marco del módulo (HoyVecino);… — Hoy.tsx:46,55 (PuertaMas)
- [x] `?c=` categoría; chips HOY_CATS · hoy/Hoy.tsx:42-44, page.tsx (catHoy) — Hoy.tsx:27
- [~] Historias: 2 por fila en celular (cálculo de ancho), 230×300 escritorio con flechas ·… — rejilla sin flechas en escritorio (Hoy.tsx:28)
- [~] StoryCard: una por negocio, hasta 3 avisos, toque izq/der, al final abre la página;… — sin logo del negocio; aria-label solo el nombre (TiraHoy.tsx:15-19)
- [x] Carrusel (en muro): flechas Anterior/Siguiente que se apagan, «Ver todo», sin historias… — con «Se borra a las 24 horas»
- [x] Vacío (texto distinto con categoría) + «Nuevos en el barrio» (Pro en vitrina, free en… — Hoy.tsx:29-34
- [x] «Ver más» (cursor, 24; error silencioso) · Hoy.tsx:31,68 · hoy/acciones.ts hoyMas — Hoy.tsx:36
- [x] «¿Tienes negocio?» → /publica; en apps sin ofrecer Pro (compraDigitalAqui) ·… — Hoy.tsx:39-43
- [~] Público: encabezado «Comunidad» + pestañas; invitación «LA CONVERSACIÓN · SOLO VECINOS»… — sin «Comunidad» ni pestañas; barra «Volver»; invitación abajo (no a la derecha), otro título (Hoy.tsx:55-68)
- [~] Vecino: título/sub propios, 110 px de aire en celular · Hoy.tsx:79-88 — sin subtítulo propio; sin columna derecha (Hoy.tsx:49)
### Marco común · Marco.tsx y sesion.ts
- [~] Celular módulo: h1, sub, icono Mensajes (punto y aria con sin leer), pastilla «N ·… — sin sub (ciudad); pastilla de rango sin el número (Muro.tsx:19-22)
- [x] Pestañas Conversación · Hoy en el barrio · Tabla (solo en esas tres; scroll lateral) ·… — computadora: menú de la izquierda. Teléfono: tres accesos en el muro y volver
- [~] Celular detalle: encabezado pegajoso con «Volver», título y sub · :82-86 — barra «Volver» + título, sin subtítulo (Marco.tsx:49)
- [~] Cortes: <1024 celular; 960–1199 2 columnas; ≥1200 3 columnas (240/720/320) · :74-78… — 3 columnas desde 1024; entre 960 y 1023 queda como celular (comunidad.css:187-193)
- [~] Navegación escritorio (≥1024): mi tarjeta → /v/yo, Conversación, Hoy, Tabla, Rango,… — mi tarjeta sin número de rango (Marco.tsx:45-48)
- [x] «Volver» y título en escritorio · :130-136 — Marco.tsx:49
- [x] Riel por defecto: Tu rango (puntos, siguiente, barra, «Ver mi rango»), Tabla del mes… — puntos, «llevas X de Y» y rango de cada fila. Hoy y Mensajes van sin columna derecha, como el dibujo: lo mismo está en el menú de la izquierda
- [x] Reglas del barrio: línea fija + 6 reglas con la ciudad · :164-178,… — Marco.tsx:51,74-75
- [x] Hoja: abajo en celular (88%), modal centrado en escritorio; fondo y ✕ cierran; filas… — Marco.tsx:59-73 (la raya «sep» solo en opciones de elegir)
- [x] Aviso (role=status) 3,2 s o `ms`, con acción («Deshacer»); abajo en celular, arriba en… — Marco.tsx:54
- [x] Nombres de rango editables por el Super Admin (fijarRangos) · sesion.ts:22, Marco.tsx:53 — sin cambio: lógica/servidor (archivo de hoy)
- [x] «Participa» = ciudad de perfil + la que ve; zona horaria de la persona para horas… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Barra inferior de la app se oculta en subrutas /comunidad/* en celular… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Todo ES/EN (dosIdiomas); error.tsx/not-found.tsx son los de (app); no hay loading.tsx… — dosIdiomas en las vistas
### Servidor: reglas que la UI nueva no puede saltarse
- [x] Toda acción: mismo origen + sesión + bienvenida + 18+ («La Comunidad es para personas… — sin cambio: lógica/servidor (archivo de hoy)
- [x] Recorte de entradas y validación de filtros · acciones.ts:32-41,99-106 — sin cambio: lógica/servidor (archivo de hoy)
- [x] Comentarios: solo voto +1 · acciones.ts:68-73 — sin cambio: lógica/servidor (archivo de hoy)
- [x] SSE: 404 sin acceso o ciudad ajena; 429 >60 conexiones/10 min; ping 20 s; cierre 10… — sin cambio: lógica/servidor (archivo de hoy)
### Entradas desde fuera (enlaces que no se pueden romper)
## Eventos y boletos

### 0. Piezas compartidas
- [x] Corazón guardar con sesión y volver · N/TarjetaEvento.tsx:19-23 (usa E/comun useGuardar)
- [x] Toasts guardar/quitar/fallo · N/Cartelera.tsx:33,131
- [x] Aviso abajo role=status (2.8 s, antes 2.6) · N/Cartelera.tsx:131
- [x] Cartel 3:4 (sin uso) · E/comun.tsx sin cambios
- [x] eventosMas (sin llamador) · E/acciones.ts sin cambios

### 1. Cartelera
- [x] PantallaPronto · E/page.tsx (lógica igual)
- [x] Parámetros de URL validados · lógica igual
- [x] Consulta ligera · lógica igual
- [x] Serie una sola vez · lógica igual
- [x] Carrusel de días · N/Cartelera.tsx:60-66
- [~] 11 iconos multiselección: ahora chips de solo texto, sin los dibujos; atenuados sí · N/Cartelera.tsx:67-70
- [x] Filtros Cuándo/Precio/Edad/En el lugar con conteo · N/Cartelera.tsx:38-43
- [x] Distancia · N/Cartelera.tsx:44-46
- [x] Columna pegajosa con Borrar todo · N/Cartelera.tsx:74-77
- [x] Hoja Filtros · N/Cartelera.tsx:68,128-130
- [x] 4 atajos · N/Cartelera.tsx:71
- [x] Chips con × y Borrar · N/Cartelera.tsx:103-107
- [x] Contador data-resultados · N/Cartelera.tsx:100
- [~] Ordenar: select nativo (necesita JS; antes enlaces) · N/Cartelera.tsx:101
- [x] Destacados primero · lógica igual
- [x] Paginación: Anterior, Siguiente, «Página X de Y», rango y, en computadora, los números
- [x] Vacío + Borrar filtros · N/Cartelera.tsx:108-110
- [x] Flyers: foto, día, edad, precio, hora, lugar, van, data-lista · N/TarjetaEvento.tsx:29-37; N/Cartelera.tsx:111
- [x] Corazón, serie y etiqueta en cada tarjeta; tras filtrar o paginar el corazón sale como lo tiene el servidor
- [x] Patrocinados con día y hora, en lista
- [x] Vistas de patrocinado · lógica igual
- [x] Toque cuenta "entraron" · N/Cartelera.tsx:91
- [x] TarjetaPatEvt del panel · sin cambios
- [x] Aviso "Mis boletos y RSVP" en teléfono · N/Cartelera.tsx:56
- [x] Título, cifras, Mis boletos, Publica · N/Cartelera.tsx:51-55
- [~] "¿Organizas un evento?": texto cambiado ("Publícalo gratis" a "Viene con Pro") · N/Cartelera.tsx:120-124
- [x] Una copia por aparato y labels · N/Cartelera.tsx:49-50,58,120
- [x] SEO y pie · E/page.tsx sin cambios

### 2. Esta noche
- [x] Pronto, ?i=, 24 eventos · lógica igual
- [x] Vacío y botón · N/EstaNoche.tsx:21-26
- [x] Cerrar (X) · N/EstaNoche.tsx:32
- [x] Historias de esta noche: se pasa deslizando, tocando a los lados o con el teclado
- [~] Corazón y enviar: enviar es solo icono (sin palabra ENVIAR) · N/EstaNoche.tsx:42-43
- [x] Compartir/copiar · N/EstaNoche.tsx:43
- [x] Botón principal (RSVP, Vas, Entrada libre, Boletos) · N/EstaNoche.tsx:41
- [x] Ver más · N/EstaNoche.tsx:45
- [x] Anterior/Siguiente · N/EstaNoche.tsx:34

### 3. Ficha del evento
- [x] SEO · E/[slug]/page.tsx sin cambios
- [x] JSON-LD · igual
- [x] ver_evento · igual
- [x] 404 / cancelado · E/[slug]/page.tsx
- [x] Cancelado: tachado, motivo, dinero, otros eventos · N/Ficha.tsx:151-168
- [x] Próxima fecha viva · lógica igual
- [x] Tema oscuro/claro (data-tema) · N/Ficha.tsx:38
- [~] Volver: solo flecha; en computadora se perdió el texto "EVENTOS EN CIUDAD" · N/Ficha.tsx:42
- [x] Corazón y compartir; el corazón de los otros eventos usa el mismo guardar
- [x] Etiqueta Vas · N/Ficha.tsx:46
- [x] Fecha, título, lugar, dirección, millas, cómo llegar · N/Ficha.tsx:52,58-59
- [x] Zona sin dirección ni mapa · N/Ficha.tsx:58,116
- [x] Etiquetas · N/Ficha.tsx:34-35
- [x] Descripción · N/Ficha.tsx:113
- [x] Línea del precio / no se cobra · N/Ficha.tsx:62
- [x] Filas calendario, cómo llegar, edad/cupo, vestimenta · N/Ficha.tsx:56-61
- [x] Fechas de serie · N/Ficha.tsx:64-68
- [x] Días y horario · N/Ficha.tsx:70-76
- [x] Tipos de boletos, quedan, agotado, aviso · N/Ficha.tsx:81-88
- [x] Mesas · N/Ficha.tsx:93-98
- [x] Especiales con cuenta atrás y "Se acabó" · N/Ficha.tsx:100-106
- [x] Programa · N/Ficha.tsx:108-111
- [x] N vecinos van · N/Ficha.tsx:115
- [x] Galería (carril) · N/Ficha.tsx:114
- [x] Organizador y ver negocio (botón dice "Ver") · N/Ficha.tsx:118-123
- [x] Antes de ir · N/Ficha.tsx:125
- [x] Política · N/Ficha.tsx:126
- [x] Te puede gustar (su corazón nuevo no muestra toast) · N/Ficha.tsx:133-136
- [x] Barra fija / columna · N/Ficha.tsx:128-131,137
- [x] "Un momento…" · N/Ficha.tsx:32
- [x] Ya pasó · N/Ficha.tsx:55
- [x] Pausado · N/Ficha.tsx:55
- [x] Cambió de fecha · N/Ficha.tsx:55
- [x] Barra: ver eventos · N/Ficha.tsx:30-32
- [x] Es tu turno · N/Ficha.tsx:30-32
- [x] En lista / salir · N/Ficha.tsx:30-32
- [x] Agotado con lista (aviso) · N/Ficha.tsx:89
- [x] Con boletos: Desde, TIENES N, CTA y estados · N/Ficha.tsx:30-32
- [x] Mis boletos (secundario) · N/Ficha.tsx:31
- [x] Invita · N/Ficha.tsx:31
- [x] Vas / Ya no voy · N/Ficha.tsx:31-32
- [x] RSVP pausado/cerrado/lleno · N/Ficha.tsx:32
- [x] Voy con lugares · N/Ficha.tsx:30-32
- [x] «¿Cuántos van?» con − y +; se apagan mientras procesa
- [x] Sin sesión volver · lógica igual
- [x] Rechazos en toast · N/Ficha.tsx:138
- [x] Aviso rsvp_ok · lógica igual
- [x] Sin contador de cupo en vivo · igual

### 4. Escoger boletos
- [x] Redirecciones y 404 · página igual
- [x] Lo elegido vuelve por URL · lógica igual
- [x] Ver sin cuenta · lógica igual
- [x] «Paso 1 de 2»
- [x] Contadores, máx, quedan, agotado, vale, data-tipo · N/Escoger.tsx:22-25
- [x] Tope y aviso "Hasta N entradas más" · N/Escoger.tsx:15,25
- [~] Una mesa: casilla en vez de radio; lógica igual · N/Escoger.tsx:28
- [x] Extras, solo con mesa · N/Escoger.tsx:31-33
- [x] Código de descuento (+ Quitar) · N/Escoger.tsx:34-37
- [x] Total cargos incluidos y nota de minutos · N/Escoger.tsx:38,40-41
- [x] Continuar/Guardando/errores · N/Escoger.tsx:14,20
- [x] Errores del servidor · N/Escoger.tsx:20
- [x] 2 columnas con resumen · N/Escoger.tsx:40
- [~] data-screen-label: tipos/mesas/extras/código/barra sí; ya no "· móvil/desktop" · N/Escoger.tsx:17
- [x] vivo sin usar · igual

### 5. Pagar
- [x] Redirecciones · página igual
- [x] Contador mm:ss · N/PagarBoletos.tsx:21
- [x] Turno de lista de espera · N/PagarBoletos.tsx:21
- [x] Tiempo agotado · N/PagarBoletos.tsx:21
- [x] Vencido y Volver a elegir · N/PagarBoletos.tsx:20
- [x] Cambiar/Volver suelta · N/PagarBoletos.tsx:17,22
- [x] Nombres por boleto · N/PagarBoletos.tsx:23-24
- [~] Resumen: sin rótulo "Extra" en extras ni fila "Hoy, al pagar" (lo dice el texto) · N/PagarBoletos.tsx:34-37
- [~] Tarjeta: icono genérico, sin insignia de la marca · N/PagarBoletos.tsx:25-27
- [x] Antes de pagar e ID · N/PagarBoletos.tsx:28-32
- [x] Pagar/Pagando, vibración · N/PagarBoletos.tsx:14
- [x] 3-D Secure · Pagar.tsx:148
- [x] Tarjeta rechazada · N/PagarBoletos.tsx:26
- [x] Agotado/turno vencido sin cobro · N/PagarBoletos.tsx:19-20
- [x] Idempotente · igual
- [x] 2 columnas y botón fijo · N/PagarBoletos.tsx:18,38
- [x] «Paso 2 de 2»

### 6. Orden
- [x] Solo comprador, noindex · página igual
- [x] Franja se fue · N/OrdenBoletos.tsx:37
- [x] Momento avisos · página igual
- [x] Títulos según estado (más "Ya pasó", etc.) · N/OrdenBoletos.tsx:18-20
- [x] Banner devolución · N/OrdenBoletos.tsx:29-30
- [x] Cancelado por organizador · N/OrdenBoletos.tsx:31
- [~] Cambió de fecha: botones dicen "Voy en la nueva fecha" / "Devolverme todo" · N/OrdenBoletos.tsx:32-34
- [x] Avisos del organizador · N/OrdenBoletos.tsx:36
- [x] Cobro no completado · N/OrdenBoletos.tsx:35
- [x] Boletos con QR y su estado, «Válido» incluido; tocar el QR lo agranda y «Ver boleto» abre la página
- [x] Contador «2 de 3 valen»
- [x] Brillo al máximo · Orden.tsx (parent)
- [x] Enviados con Deshacer y data-enviado · N/OrdenBoletos.tsx:44
- [~] Pasos: 4 sin sus subtítulos (número, fecha, "Muestra tu QR", "¿Cómo estuvo?") y ocultos con cambio de fecha pendiente o sin boletos · N/OrdenBoletos.tsx:27
- [~] Acciones: todas; "Recibo" ya no es botón (siempre visible); nuevo "Ver el evento" · N/OrdenBoletos.tsx:45-50
- [~] Política con plazos sí; sin título "Política de este evento" · N/OrdenBoletos.tsx:57-58
- [x] «El precio que pagaste ya incluye los cargos: nada más en la puerta»
- [x] Recibo de un cobro no completado: «No se cobró, $0»
- [x] Mis boletos · N/OrdenBoletos.tsx:24

### 7. Hojas y ayuda
- [x] Hoja: Escape, fondo, X, data-escape · packages/ui/src/limpio/Cliente.tsx:43-64
- [~] Ayuda: título "Ayuda con esta orden" (antes "¿Qué pasó?"); Cancelar sin color de peligro; 4 opciones y subtextos sí · N/HojasBoletos.tsx:57-58
- [x] Problema de pago a /ayuda (pantalla sin cambios) · E/orden/[num]/ayuda/page.tsx

### 8. Transferir / nombre / cancelar
- [x] Transferir · N/HojasBoletos.tsx:17-25
- [x] Límites · lógica igual
- [x] Deshacer · N/OrdenBoletos.tsx:44
- [x] Cambiar nombre · N/HojasBoletos.tsx:27-34
- [x] Cancelar: cada boleto dice lo pagado, el cargo y lo que vuelve; el botón dice «Devolver $X»
- [x] Montos solo del servidor · lógica igual

### 9. Recibir
- [x] 404, noindex, no-referrer · página igual
- [~] Quién, evento, tipo, entradas sí; sin boleto "sin QR" ni rótulos ESPERANDO / SIN VALIDEZ (queda el título del estado) · N/MisBoletosN.tsx:58-66
- [x] Los 8 estados y botones · N/MisBoletosN.tsx:66,70
- [x] Recibiendo, error, checklist, Ver el evento · N/MisBoletosN.tsx:67-71

### 10. Mis boletos
- [x] Sesión · página igual
- [x] Chips Próximos/Pasados · N/MisBoletosN.tsx:21
- [x] Fila por orden con datos (sin caja de fecha) · N/MisBoletosN.tsx:23-27
- [x] Etiquetas de estado ("CON QR" no se rotula: se ve el QR) · N/MisBoletosN.tsx:25
- [x] Tocar abre orden o boleto · N/MisBoletosN.tsx:25
- [x] Vacío y nota · N/MisBoletosN.tsx:22,28
- [x] Guardar QR sin conexión · cuenta/boletos/MisBoletos.tsx:22-38

### 11. Boleto grande
- [x] Solo dueño · página igual
- [x] Volver · N/MisBoletosN.tsx:37
- [x] Datos, código y estado
- [x] QR firmado fijo · igual
- [x] Tocar = QR grande · N/PiezasBoletos.tsx:36,42-45
- [x] Brillo · Boleto.tsx:41
- [x] Enviado con Deshacer · N/MisBoletosN.tsx:42
- [x] Usado / transferido · N/MisBoletosN.tsx:43-44
- [x] Transferir, nombre, plazo pasado · N/MisBoletosN.tsx:40,45
- [x] Wallet y ?wallet=no · N/MisBoletosN.tsx:46,51
- [x] Consejos y Mis boletos · N/MisBoletosN.tsx:47-52
- [x] Copia sin conexión · Boleto.tsx:42-46

### 12. Sin conexión (no tiene versión nueva; queda como hoy)
- [x] Página estática · sin cambios
- [x] Idioma, pastilla, cifrados · sin cambios
- [x] Lista, QR, brillo · sin cambios
- [x] Vacío · sin cambios

### 13. Lista de espera
- [x] Anotarse · N/Ficha.tsx:89-90
- [x] Salir · N/Ficha.tsx:31
- [x] Posición y turno · N/Ficha.tsx:30
- [x] Apartado y barrido · lógica igual

### 14. Publicar
- [x] Sin cuenta / negocios · N/PublicarEvento.tsx:54-55
- [~] Barra y 2 columnas sí; sin rótulo "EVENTOS · CIUDAD"; intro "Va incluido en Pro" (antes "Gratis") · N/PublicarEvento.tsx:32,51
- [x] Borrador · Publicar.tsx (parent)
- [~] Negocio: sin la foto del negocio · N/PublicarEvento.tsx:54
- [x] Nombre, tipo, cartel, descripción · N/PublicarEvento.tsx:59-73
- [x] Días, horas, puertas, lugar · N/PublicarEvento.tsx:75-97
- [x] Entrada, precio, cupo, edad, si cambia · N/PublicarEvento.tsx:99-113
- [x] Especiales · N/PublicarEvento.tsx:115-128
- [x] Vista previa, Te falta, error, Enviar · N/PublicarEvento.tsx:129-136
- [~] Éxito: pasos sin marcar "en revisión" como paso actual; resto sí · N/PublicarEvento.tsx:34-46
- [x] Servidor · igual
- [~] Labels: APP-EVT-EDITAR sin "· desktop|móvil" · N/PublicarEvento.tsx:31

### Aparte (pruebas, no usuario)
- Se perdieron labels "· móvil/desktop" en ficha, escoger, pagar, orden, esta noche; textos cambiados que usan pruebas: "Cancelar y devolver", "+ Agregar especial", "Me quedo con la nueva fecha".