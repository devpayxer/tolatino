# Cliente nuevo, sección 7 · El Compa, Soporte y ayuda; publicar, recuperar, pasar y recibir un negocio

Lista de lo que la app hace hoy, marcada línea por línea contra la pantalla nueva (`cliente.limpio`). `[x]` está igual; `[~]` está, pero cambia de sitio o de forma (se dice cuál). Nada se quitó sin decirlo.

## 31 dic · Igualada al modelo «Lo que ve el cliente» (MJ, ML)
Orden, textos, iconos y navegación son los del modelo, palabra por palabra. Manda esta lista sobre las líneas de abajo cuando no coincidan.

**Se aparta porque el servidor no lo da (no se inventa):**
- Ayuda: el tema «Tu panel»; «Puedes reabrirlo por 7 días»; «Duran 30 minutos».
- Publicar: la foto de ejemplo y la barbería de muestra; «Cierro al mediodía» (dos turnos). Las categorías, tipos y preguntas son los de la base.
- Recomendar: «Le mandamos un solo mensaje» y «Le escribimos al negocio» no se prometen: solo a un teléfono, una vez en la vida y nunca de noche.
- Ayuda: «Lo que más nos preguntan» es la lista del modelo, cada pregunta con el artículo que ya la contesta; lo que no es pedido ni cita va en «¿Sobre algo de estos días?» sin estado.

**Se conserva, aunque el modelo no lo dibuja (función o aviso de hoy):**
- El Compa: el mensaje con un dato que no se comparte sale tapado entero y solo contesta el aviso (una emergencia o el paso a una persona se siguen diciendo); sin cuenta siguen «Con una persona» y la privacidad.
- Reportar: la línea que dice qué se envía. Publicar: el texto legal, la caja de Pro solo si está a la venta y «Para empezar a recibir clientes».
- Recuperar: «Solo necesitamos ver el nombre y la dirección» y «Mandar otro código». Recomendar: «¿Por qué lo recomiendas?».

**Con quién se comparó (BU, de lo que ya se sabe de ellas, sin volver a abrirlas):** la ayuda, con Uber y DoorDash (primero lo tuyo reciente, luego los temas, y una persona siempre a mano); pasar el negocio, con Google Business Profile (`cta2-borrar-y-traspaso.md`: nada cambia hasta que la otra persona acepta).

### El Compa en cliente.limpio: lista marcada
V = soporte/compa/limpio/Vista.tsx · CV = soporte/compa/CompaVecino.tsx
[x] Apagado redirige, noindex, evento, datos: page.tsx sin cambios de lógica
[x] Invitado (nota + Entrar + «Con una persona»): V:82 (rol invitado)
[x] Saludo y 5 opciones: V:82, V:112 · CV:171
[x] Elegir tipo, ¿cuál?, pago, cuenta: CV:179-187, V:106
[x] Tarjeta de operación y razones (data-razones): CV:167-170, V:109-123
[x] Así queda + confirmar/dejar, resultado y errores: V:124, V:34 (pie), V:74
[x] Tarjeta Abrir: V:116 · Caso a Soporte: V:128
[x] Escribir (800, Enter, botón), escribiendo, auto-scroll (bodyRef): V:34, V:103
[x] Fuente a[data-fuente] / tu cuenta / política: V:82
[x] Chips: V:133 · Con una persona arriba y «Hablar con una persona» en la hoja: V:34
[x] Emergencia, crisis, no sé, límites, larga, sin red, apagado a media charla: textos del servidor en burbuja V:82
[x] Dato tapado (aviso): V:74
[x] Aviso de IA y a[data-privacidad]: V:34, siempre al pie
[x] Hoja: dialog, data-hoja-compa, fondo cierra, Cerrar, panel 440 en escritorio: V:34; hoja-ayuda.tsx elige la vista
[x] Enlace: estados usado/venció/otra/no con dos botones: V:82 (rol fin), V:134
[x] Enlace válido: cabecera, saludo, operación, Así queda + Sí/No, Abrir/Ya se usó, resultado: V:34, V:74, V:82
[~] Frases en MAYÚSCULAS se muestran como frase (V:15); las pruebas con texto exacto en mayúsculas fallarían con el interruptor encendido


### Sección 7 · Soporte / Reportar / Discriminación / Centro y artículo
Rutas bajo apps/web/app/(app)/. SL=soporte/limpio/Soporte.tsx RL=soporte/limpio/Reportar.tsx DL=soporte/limpio/Discriminacion.tsx CL=ayuda/limpio/Centro.tsx AL=ayuda/limpio/Articulo.tsx
## 1. Soporte
[x] sesión/idioma, parámetros caso/nuevo/tema/op/otro/negocio (page.tsx sin cambios de lógica)
[x] Sin acceso (SL SinAccesoVista) · [x] modo negocio (título «Ayuda y Soporte», nombre, temas, sin Compa/ops/revisión/Centro, volver a panel)
[~] modo vecino: título «Ayuda» (dibujo) en vez de «Soporte»; sin antetítulo «TO'LATINO · EN ESPAÑOL»
[x] dos columnas >=960 · [x] tarjeta Compa / Escríbenos con horario · [x] Reportar (data-reportar, fila en «Lo demás»)
[~] revisando → «Pediste ayuda con esto» (solo escaladas, como hoy; texto sin mayúsculas)
[x] Tus casos (título = tema, línea con el 1er mensaje, último, TK y hace; estados en frase) · [x] vacíos · [x] caso que no existe (+ «Ver mis casos»)
[x] nuevo: «¿Sobre algo de estos días?» (hasta 4 de ops) · [x] Centro: buscador, «Ver todo», temas como filas
### Caso nuevo
[x] cabecera/enlazado, temas (radio, data-tema), ¿Cuál? (data-op), texto 800, foto, avisos, validación, sin sesión/borrador, errores del servidor
[x] «Me siento en riesgo o alguien entró a mi cuenta» (en las dos apps, con la línea del 911; sin visita ni guardia, con su propio tope). Va, porque lo trae el modelo (MJ)
### Caso
[x] refresco 15 s, estados y ayuda, Ya se resolvió, Ir al caso, operación ligada y enlazado (texto), hilo (sistema, equipo, negocio, foto, oculto, borrado, hora), resuelto Sí/No y notas, Abrir otro caso, escribir (Enter, data-accion=enviar), avisos
[~] el h1 es el tema (dibujo); el título del primer mensaje solo se ve en el hilo · [~] botón enviar deshabilitado si está vacío
## 4. Reportar
[x] todo (captura, ver grande, quitar, agregar, contador, aviso, qué se envía, registro, enviar/cancelar, errores, éxito) · interruptor app.reportar sin cambios
## 5. Discriminación
[x] todo (HUD tel/web, campo+contador, sobre, nota, borrador, sin lugar → Escríbenos, éxito)
## 6. Centro y artículo
[x] audiencia (servidor), buscador/Borrar, resultados, sin resultado, temas (?t=), etiquetas, nota de equipo, columna TEMAS en >=1024, Escríbenos
[~] «AYUDA / Respuestas cortas…» → «¿Qué quieres saber?»; chips «Todo» → rejilla de temas y chip «Tema ×»
[x] artículo: volver, tema, fecha, etiqueta, idioma (data-idioma), pausado (motivo para el equipo), secciones, Markdown, Más de, pie

### Para capturar (cliente.limpio encendido, cuenta 5705550299)
/soporte · /soporte?nuevo=1&tema=pedido · /soporte?nuevo=1 sin sesión · /soporte?caso=TK-<de la lista> · /soporte?caso=TK-000000 · /soporte?negocio=<id>
/soporte/reportar (vacío; «Ver lo que se envía»; escribir 10+ letras y Enviar = recibido, crea un caso) · /soporte/discriminacion y ?negocio=<id>
/ayuda · /ayuda?q=cancelar · /ayuda?q=zzzzz · /ayuda?t=pedidos · /ayuda/mis-boletos-y-el-qr (slug según la base) · ?l=en
### Textos que cambian (las pruebas corren con el interruptor apagado)
«Soporte»→«Ayuda» (fich8i busca «Soporte») · mayúsculas a frase: «TUS CASOS», «RECIBIDO», «TE RESPONDIERON», «LOS CASOS DE TU NEGOCIO», «ACTUALIZADO EL», «PARA TU NEGOCIO», «PAUSADO POR EL EQUIPO», «RESULTADO», «LO QUE SE ENVÍA · ÚLTIMAS PANTALLAS» (sop7b, ayu7a, beta8f)
«Recibimos tu reporte · TK-n» → título «Recibimos tu reporte» + «Es el TK-n» (beta8f) · se conservan «Sí»/«No», data-tema, data-op, data-caso, data-ayuda, data-idioma, data-accion, data-estado, data-screen-label

### Marcada · recuperar, pasar, recibir, recomendar
Vistas: R=recuperar/limpio/Vista.tsx · P=pasar/limpio/Vista.tsx · T=traspaso/[code]/limpio/Vista.tsx · N=recomendar/limpio/Vista.tsx

### K. Recuperar (/recuperar/[id])
- [x] noindex; si no existe el negocio, hasta 4 candidatos por ?q o id (parecido > 0.3) · recuperar/[id]/page.tsx:17 · lib/reclamos → page (sin cambio)
- [x] Lista «¿Cuál es tu negocio?» o vacío «No encontramos ese negocio en X.» · recuperar/Recuperar.tsx:79 · - → R:21
- [x] Recuerda rol, método, documento y nota al ir a entrar (sessionStorage) · recuperar/Recuperar.tsx:33 · - → Recuperar.tsx (sin cambio)
- [x] Aviso «ya tiene una cuenta a cargo» (método por defecto: documento) · recuperar/Recuperar.tsx:92 · - → R:58
- [x] Eres: Dueño / Socio / Encargado («el dueño recibe un aviso») · recuperar/Recuperar.tsx:96 · - → R:59
- [x] Método: código al teléfono del negocio (enmascarado; solo sin dueño) o documento (48 h) · recuperar/Recuperar.tsx:88 · - → R:53
- [x] Documento: 4 tipos, «Subir foto del documento»/«Cambiar foto», «Tapa los números de cuenta…» · recuperar/Recuperar.tsx:114 · POST /api/reclamo/documento → R:67
- [x] Nota (máx 300) y «Nunca te pedimos documentos de identidad…» · recuperar/Recuperar.tsx:123 · - → R:68
- [x] Botón: «Entrar y continuar» / «Verificar» / «Mandarme el código» / «Enviar» · recuperar/Recuperar.tsx:165 · entrar, pedirCodigo, enviarReclamo → R:29 (texto del botón: contenedor)
- [x] Código de 6 cifras, sandbox «MODO PRUEBAS», «Mandarlo otra vez», «Ya no tengo ese teléfono» · recuperar/Recuperar.tsx:135 · pedirCodigo, enviarReclamo → R:30
- [~] Estado: APROBADO / NO APROBADO / EN REVISIÓN, «RECLAMO #», 4 pasos, 24 h o 48 h, motivo solo si rechazado · recuperar/Recuperar.tsx:154 · - → R:35 (la etiqueta de estado pasa al título y al paso; las 24/48 h, al texto)
- [x] «Ver tu página» / «Abrir tu panel» / «Probar con un documento»; «LO QUE MANDASTE» · recuperar/Recuperar.tsx:159 · - → R:47
- [~] Escritorio: columna «AL RECUPERARLO»; volver a /publica?paso=B1, /n/id o / · recuperar/Recuperar.tsx:192 · - → R:71 (la columna de escritorio pasa a lista al final, como el dibujo)
- [x] Reglas: nombre en la cuenta, negocio activo, no tuyo ya, sin reclamo pendiente · recuperar/acciones.ts:34 · entrar → servidor
- [x] SMS: errores espera, demasiados, sin proveedor, de baja (STOP/START), incorrecto, vencido · recuperar/acciones.ts:19 · pedirCodigo → R:28
- [x] Máximo 5 reclamos en 30 días; cola «cambio»; auditoría; aviso al dueño actual · recuperar/acciones.ts:88 · enviarReclamo → servidor
### L. Pasar (/cuenta/ajustes/negocio/[id]/pasar)
- [x] Sin sesión → /entrar; equipo (máx 50) · cuenta/ajustes/negocio/[id]/pasar/page.tsx:17 · consulta directa → page
- [x] No se puede: «No se puede abrir» + «Ir a Ajustes» · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:25 · - → P:21
- [x] Terminado (30 días): «Ya no es tuyo», NUEVO DUEÑO, SE APROBÓ · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:30 · - → P:23
- [x] En curso: «Esperando que lo acepten» / «Ya lo aceptaron»; PARA, LO PEDISTE, LO ACEPTÓ, SE APRUEBA, VENCE · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:43 · - → P:30
- [x] «Cancelar el traspaso» con hoja de confirmación y toast · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:52 · traspasoCancelar → P:38
- [~] Último traspaso (no aceptaron, cancelado, vencido, no aprobado) · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:58 · - → P:46 (primero el estado; el formulario, tras «Empezar otra vez»)
- [x] Freno «Ahora no se puede pasar» con la razón · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:59 · - (freno) → P:49
- [x] «Cómo funciona», «Qué verá el nuevo dueño» · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:76 · - → P:70
- [x] «¿A quién se lo pasas?»: gente del equipo u «Otra persona» · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:80 · - → P:65
- [x] Teléfono de la otra persona; el enlace vence en 7 días · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:82 · - → P:68
- [x] «Mandarme el código» · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:83 · traspasoCodigo → P:69
- [x] Código SMS (nota sandbox), «Cambiar», «Pasar el negocio», «Mandar otro código», «Pedido enviado.» · cuenta/ajustes/negocio/[id]/pasar/Pasar.tsx:90 · traspasoPedir, traspasoCodigo → P:55
- [x] Frenos: negocio inactivo, cobra por la app, teléfono cambiado hace <7 días, traspaso/fusión pendiente, topes diarios · lib/traspaso.ts:73 · lib/traspaso freno() → servidor
- [x] No a tu propio teléfono; miembro sin cuenta; códigos malos o vencidos · lib/traspaso.ts:108 · lib/traspaso → servidor
- [x] 72 h desde el aviso al dueño; vencimiento por barrido · lib/traspaso.ts:146 · barrerTraspasos → servidor
- [x] SMS y avisos: pedido, aceptado, cancelado, no aceptó · lib/traspaso.ts:122 · lib/traspaso → servidor
### M. Recibir (/traspaso/[code])
- [x] noindex, no-referrer; sin sesión → /entrar y vuelve · traspaso/[code]/page.tsx:17 · - → page (sin cambio)
- [x] «Este enlace no sirve», «ENTRASTE CON», «Entrar con otro teléfono», «Ir a mi cuenta» · traspaso/[code]/Recibir.tsx:42 · - → T:20
- [x] Oferta: «{de} quiere pasarte X», «Responde antes del…» · traspaso/[code]/Recibir.tsx:56 · - → T:30
- [x] «LO QUE RECIBES»: panel, puerta, cobros, ventas de antes, plan · traspaso/[code]/Recibir.tsx:57 · - → T:31
- [x] «Aceptar el negocio» / «Aceptando…» · traspaso/[code]/Recibir.tsx:65 · traspasoAceptar → T:40
- [x] «No lo quiero» (sin confirmación) → «No lo aceptaste» · traspaso/[code]/Recibir.tsx:65 · traspasoRechazar → T:43 (ahora confirma)
- [x] Aceptado: «Aceptaste recibir X», quién entra al panel y quién escanea · traspaso/[code]/Recibir.tsx:48 · - → T:25
- [x] Aceptar: cuenta activa y verificada, no la misma persona, negocio transferible; enlaces malos con tope por hora · lib/traspaso.ts:26 · lib/traspaso → servidor
### N. Recomendar (/recomendar; parte del recorrido)
- [x] Borrador `tl-rec-borrador`; llega con ?ciudad&cat&q · recomendar/Recomendar.tsx:26 · - → Recomendar.tsx (sin cambio)
- [x] Nombre (80), categoría, dónde (120), sin local, contacto (60) · recomendar/Recomendar.tsx:158 · - → N:30
- [x] «¿Cómo lo conoces?»; «Es mío» → «Publica tu negocio» · recomendar/Recomendar.tsx:102 · - → N:39
- [x] Por qué (280 con contador) y «Decirle que fuiste tú» · recomendar/Recomendar.tsx:192 · - → N:40
- [x] «TE FALTA»; «Entra para enviar» / «Enviar recomendación» · recomendar/Recomendar.tsx:103 · enviarRecomendacion → N:44
- [x] Enviada: seguimiento de 3 pasos, resumen, «Recomendar otro» / «Listo» · recomendar/Recomendar.tsx:231 · - → N:21
- [x] Vista del SMS en escritorio solo si sms_promociones · recomendar/Recomendar.tsx:97 · - → N:14
- [x] 20 al día, sin repetir, cola «rec», un SMS por teléfono · recomendar/acciones.ts:61 · enviarRecomendacion → servidor

### Publicar, primera mitad (limpio/ = apps/web/app/(app)/publica/limpio/)
### A. Entrada y contenedor
[x] título, KF vende (page.tsx sin cambio) · [x] lectura del borrador (page.tsx, objeto `datos`) · [x] ?paso, semilla, borrador local, guardado, categoría apagada, sugeridos, repetido, reglas de entrada (Publica.tsx sin cambio)
[x] atrás/siguiente; «Seguir después» → / (limpio/Marco.tsx) · [~] errores: en A1 (limpio/Entrada.tsx); en pasos, por el aviso de siempre
### B. A1
[x] teléfono, código, Cambiar, Reenviar, modo pruebas (Entrada, hoja) · [x] regreso 1.5 s · [x] verificado, nombre/apellido · [x] recupera borrador (Publica)
[x] 3 viñetas, borrador guardado, Términos · [x] seguir / empezar de nuevo (confirmación en hoja) · [x] publicado, panel, publicar otro (el error del tope de 5 ahora SÍ se ve)
### C. Marco
[x] Paso n de 5, Guardado · [~] nombre del paso ya no va en la cabecera (rail y título) · [x] rail, página en vivo con Pro, falta + botón, aviso
### D. B1
[x] buscador y vacío · [~] sin «Todas»: la rejilla enseña todas las ofrecidas · [x] hasta 3 · [~] «Otra» → «Buscar otra» en hoja · [x] nombre · [~] repetido: «Es mío, recuperarlo»
### E. C1
[x] tarjetas, chips, una, número, dinero, sí/no, avisos, zonas, rango, excluyentes (Paso2 + PasosBC) · [x] rento silla / Deshacer · [x] Auto (Paso2Auto)
### F-I (D1, E1, F1, H1)
[x] D1, E1, F1 y H1: abajo, en la segunda mitad

### Textos que cambian (solo con cliente.limpio encendido) y quién los busca
- Teléfono detrás de «Empezar»: publica.cjs, entrar-sin-senal y a11y9c necesitarían ese toque.
- Sin «Todas» (alta-hasta-d1, alta-catalogo, cat9n). «Otra» → «Buscar otra» y lista con casillas en hoja (alta-hasta-d1: placeholder «Busca lo que haces» igual).
- Rótulos y faltas en frase (publica.cjs «RESPONDE LO QUE FALTA», /¿QUÉ HACES/; cat9n). «PUBLICADA» → «Publicada». «Es mío, recuperarlo».
### Para capturar
/publica sin sesión (Empezar → teléfono → código → nombre con un 570-555 nuevo); con cuenta: ?paso=B1 (buscar «barb», Belleza, «Buscar otra», nombre «Barbería El Primo» para el repetido), ?paso=C1 (Belleza, Comida, Auto, Hogar).

### Publicar: pasos 3, 4, 5 y publicada (vista nueva)

Marcas: [x] hecho, [~] distinto o con el paso de hoy, [ ] no.

### F. D1 · lo que vendes
- [x] Contador «N EN LA LISTA. limpio/Paso3.tsx
- [x] Filas marcables con precio (pasos y campo), «Gratis», marca REVISA, rango típico. limpio/Paso3.tsx
- [x] Aviso de artículos retenidos (data-retenidas, dos textos). limpio/Paso3.tsx
- [x] Propio: «Agregar otro» → nombre (máx 60), precio, «Agregar»; «AGREGADO POR TI», «Quitar». limpio/Paso3.tsx
- [x] Propiedades y autos en venta: se agregan en el panel (paso informativo). limpio/Paso3.tsx
- [x] Variantes de subtítulo y mínimo «MARCA AL MENOS UNO»; botón «Seguir. limpio/Paso3.tsx
- [x] Nota «MARCA AL MENOS UNO» y botón con cuenta de marcados. limpio/Paso3.tsx
- [x] Catálogo (Auto o categorías encendidas): «Cargando…», por subcategoría, «N marcados, hasta 24», «Pide permiso», «Precio después», propio y «Agregar otro» en hoja (como Paso3). limpio/Paso3Auto.tsx
### G. E1 · dónde y cuándo
- [x] «¿DÓNDE ATIENDES?» tarjetas según categoría; resumen con «Cambiar» → C1. limpio/Paso4.tsx
- [x] Renta silla: buscar anfitrión (180 ms), «TE AVISA CUANDO TE ACEPTE», «No está en To’Latino: usar «X»». limpio/Paso4.tsx
- [x] Camión: «¿DÓNDE TE PONES?» y nota de entregas (data-nota=truck-entrega). limpio/Paso4.tsx
- [x] Dirección con sugerencias; etiquetas según caso (punto base / no sale / de ese negocio). limpio/Paso4.tsx
- [x] Referencia (máx 50) para local o las dos cosas. limpio/Paso4.tsx
- [x] «Sin punto»: comprueba 600 ms después si la dirección se ubica; obliga en Hogar (data-nota=sin-punto). limpio/Paso4.tsx
- [x] Punto base bloqueado (data-punto-base) y «En tu página no sale tu calle». limpio/Paso4.tsx
- [x] Cocina en casa: casilla «Cumplo las leyes de comida de mi estado» (data-leyes-comida). limpio/Paso4.tsx
- [x] «¿HASTA DÓNDE VAS?» 5/10/20/30 mi (Auto 10/15/20/30) y pueblos. limpio/Paso4.tsx
- [x] «¿CUÁNDO ABRES?» estado vivo «Hoy …», plantillas (lun-vie, lun-sáb, todos, fines, por cita). limpio/Paso4.tsx
- [x] Cada día: interruptor, ABRE/CIERRA de media en media hora, «Igual los días abiertos». limpio/Paso4.tsx: píldoras de días (role=switch), Abre/Cierra comunes y «Un horario distinto por día» con «Igual los días abiertos»
- [x] Notas de falta del paso (leyes, negocio, punto base, dirección, un día, dirección que se encuentre). limpio/Paso4.tsx
### H. F1 · foto, Pro y publicar
- [x] Cámara y carrete (varias), máximo 13 fotos; «No se pudo subir la foto…». limpio/Paso5.tsx
- [x] «TU PORTADA»/«SUBIENDO…», «Usar de portada», «Quitar foto». limpio/Paso5.tsx
- [x] Móvil: «ASÍ TE VEN LOS VECINOS», «Ver tu página completa»/«Ver menos». limpio/Paso5.tsx
- [~] «CON PRO, TU PÁGINA TIENE» (máx 6 filas; solo si `vende`). limpio/Paso5.tsx: «Pro, N días gratis», 3 filas y «Ver todo lo que incluye», solo con vende
- [x] Caja «Hoy no se cobra nada. El X te avisamos…». limpio/Paso5.tsx: dentro del bloque Pro, solo con vende
- [~] Código de promotor (máx 12), «Aplicar», «Ese código no existe o ya venció.», «Con X tienes N días…», «Quitar». limpio/Paso5.tsx: el campo sale siempre; ya no hay enlace «¿Tienes un código…?»
- [x] Aceptación de Términos y Privacidad al publicar (data-acepta-publica). limpio/Paso5.tsx
- [~] «Publicar. limpio/Marco.tsx: el separador se pinta como coma
- [x] Código escrito sin aplicar: el primer toque solo lo comprueba. limpio/Paso5.tsx
- [x] Publica, borra el borrador y va a H1; error lleva al paso o al campo del código. limpio/Paso5.tsx
### I. H1 · publicada
- [x] «Te tomó N minutos…» (si ≤30), «PRO GRATIS HASTA EL X. limpio/Publicada.tsx, limpio/Marco.tsx
- [x] «Ver como cliente» (/n/id) y «Compartir» («Link copiado. limpio/Publicada.tsx, limpio/Marco.tsx
- [x] «LO QUE SIGUE EN TU PANEL» con % y hasta 6 tareas → /panel/{id}/pagina/{parte}. limpio/Publicada.tsx: 4 filas y «Ver las N» (máx 6)
- [x] Bloque «Para empezar a recibir clientes», «Faltan N», filas Listo/Pendiente. limpio/Publicada.tsx (lo arma SigueAuto)

### Hallazgo
- PasosFH.tsx, caja «Hoy no se cobra nada… tu página pasa a Free»: hoy sale aunque vende sea falso. No se arregló en la de hoy; la nueva la pinta solo con vende.
