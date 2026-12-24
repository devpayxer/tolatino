# Carril «Confianza y El Compa» (23 dic)

Encargo de la sesión coordinadora. Migraciones 1220-1239; letras JJ a JL. Lo de seguridad (S-53, S-54, S-55) no se cuenta aquí: va en privado.
Cada pieza trae su comparación (BU), su ayuda ES/EN y sus pruebas. No se toca el diseño de la ficha del negocio.

## 1 · Reportar un negocio y una propiedad (1223)
**Con quién se compara.** Yelp («Report this business» al pie de la ficha, con motivos y nota) y Zillow («Report listing» dentro de la propiedad: ya no está
disponible, es una estafa, información falsa, discrimina). Se toma: enlace discreto al pie, motivos cortos que ya dicen la gravedad, una nota y
«lo revisamos». No se toma el formulario largo de Yelp.
- Pantalla: el mismo `ReportarContenido` de novedades y vacantes, al pie de la ficha (las dos, Pro y Free) y al pie de la hoja de la propiedad.
- Motivos. Negocio: no existe o cerró · datos falsos · se hace pasar por otro · estafa · ofensivo · otro. Propiedad: ya no está disponible · estafa · datos o precio
  falsos · discrimina · otro. «Estafa» y «discrimina» entran con prioridad alta.
- Servidor: `reportarContenido` crece con `business` y `property` (solo lo que se ve en público, lo suyo no, 10 al día, una vez por persona y cosa; si su
  caso se cerró, un reporte nuevo lo reabre) y abre UN caso por cosa en una cola propia, «Negocios reportados» (`repNeg`), con su plazo como dato.
- Super Admin: el caso enseña quién es, cuántos y qué motivos y notas (nunca quién reportó al negocio), y decide: mantener · ocultar con motivo. Ocultar llama
  a lo que ya existe (estado del negocio, propiedad oculta). No hay auto-ocultar: un negocio no se cae por una manada de reportes.
- Avisos: a quien reportó, el resultado; al dueño, el motivo si se oculta (lo de S-46 es de Planes: se usa su camino cuando esté).
| Regla | Prueba |
|---|---|
| sin cuenta, pide entrar | sí |
| lo suyo (o de su otra cuenta, o de su equipo) no se reporta | sí |
| apagado, oculto o de otra ciudad que no se ve → «ya no está» | sí |
| 5 personas = 1 caso con 5 reportes; la misma dos veces = 1 | sí |
| más de 10 al día → se frena | sí |
| quien decide no puede ser de ese negocio | sí |
| mantener y ocultar cierran todos los reportes y avisan una vez a cada uno | sí |
| la nota pasa por tapar() | sí |

## 2 · Derechos de autor (1226-1231)
**Con quién se compara.** YouTube (formulario público, contranotificación, tres avisos y se cierra el canal) y Etsy (portal para cualquiera con o sin cuenta; se
oculta lo señalado y el vendedor recibe el aviso con cómo contestar). Se toma: los seis datos de la ley en un formulario corto, número de caso, ocultar solo lo
señalado, contestar desde el aviso, y contar los avisos aceptados. No se toma el sistema automático de YouTube.
- **Formulario en `/dmca`**, debajo del texto, sin cuenta: enlace de To'Latino a lo señalado, qué obra es, nombre, dirección, teléfono, correo, las dos frases que se
  marcan (buena fe; verdad bajo pena de perjurio) y la firma escrita. Al mandarlo: número `DA-…` y correo de acuse con un enlace para confirmar el correo.
- **Freno:** mismo origen, 5 por hora y 20 al día por IP, 3 al día por correo, un campo trampa, y topes globales; el aviso entra a la cola solo con el correo confirmado.
- **Datos del que avisa:** nombre, dirección, teléfono, correo y firma, cifrados; fuera de registros, listas y exportaciones; se vacían a los
  `retener_derechos_meses` de cerrado (dato). A quien publicó se le pasa el aviso con el nombre y la obra; su dirección, teléfono y correo, no (por confirmar con el
  abogado).
- **Cola «Derechos de autor» (`dmca`)**, solo Admin y quien tenga la cola: completo → ocultar lo señalado con las funciones de siempre y avisar · falta algo → se le escribe
  qué · no procede → con motivo. El enlace se resuelve en el servidor a una cosa concreta (publicación, comentario, reseña, foto, evento, negocio, plato/propiedad, novedad).
- **Contranotificación:** quien lo publicó la manda desde su aviso (cuenta) con los cuatro datos de la ley. El equipo la revisa, se la pasa a quien avisó (con nombre y
  dirección, que la ley pide y el formulario lo dice antes de mandar) y corre el plazo. Si nadie dice que demandó, el equipo la vuelve a mostrar.
- **Plazos como dato, por confirmar con el abogado:** `dmca_revisar_horas` 48 · `dmca_volver_min_dias` 10 · `dmca_volver_max_dias` 14 (días hábiles) ·
  `dmca_reincidencia_n` 3 · `dmca_reincidencia_meses` 12.
- **Reincidencia:** cuenta avisos ACEPTADOS y no revertidos de la misma persona (y sus cuentas juntadas) o negocio. Al llegar, el caso lo dice y ofrece «Cerrar la cuenta»
  (solo Admin, con `aplicarSancion('ban')`; un negocio, con su estado). Nunca solo: lo decide una persona.
| Regla | Prueba |
|---|---|
| sin las dos frases, la firma o un enlace nuestro → no entra | sí |
| correo sin confirmar → no abre caso | sí |
| el enlace a otro sitio, a /admin o a algo que no existe → lo dice | sí |
| topes por IP y por correo; el campo trampa no dice que falló | sí |
| los datos no salen en claro en la base, ni en la lista, ni a quien publicó | sí |
| aceptar oculta SOLO lo señalado y avisa | sí |
| contranotificación de quien no es el dueño → no | sí |
| volver a mostrar antes del plazo → no; con demanda avisada → no | sí |
| revertido no cuenta para reincidencia; tres sí | sí |
| quien decide no es parte | sí |

## 3 · La única foto de un negocio (sin migración)
**Con quién se compara.** Google (quita una foto que rompe las reglas aunque sea la única; la ficha queda con su mapa) y Yelp (queda el recuadro gris). Se toma: se puede quitar.
El dueño no puede quedarse sin fotos por su cuenta; el equipo sí puede quitar una que no debe estar. Tres sitios: la ficha 360, la cola «Medios marcados» y el botón. Al quitar
la última se le avisa al dueño con el motivo y «sube otra». La página y la tarjeta se ven con el rayado que ya tiene el sistema (captura en los dos tamaños).

## 4 · El Compa: 988 y «soy una IA» (sin migración, salvo plantillas)
**Con quién se compara.** Google e Instagram (ante señales de suicidio enseñan primero el 988, llamar o escribir) y los asistentes de DoorDash y Uber por mensaje (se presentan
como asistente automático al empezar). Se toma: el 988 primero y el 911 si hay peligro ahora; presentarse en cada conversación y una marca corta en cada mensaje.
- Las frases de hacerse daño (las de `mod_terms`, una sola lista) contestan la línea del 988 de la Comunidad, antes que el modelo, los topes y el «apagado», en los cinco usos y en
  WhatsApp/SMS, también en el borrador del negocio y en el del equipo (como nota para quien contesta).
- WhatsApp y SMS: cada mensaje de El Compa empieza por «El Compa, IA:» y el primero de una conversación se presenta entero. Los avisos fijos (STOP, límite) también.
- La penúltima respuesta automática del hilo pasa primero por la emergencia.

## 5 · Votos y encuestas (1232)
**Con quién se compara.** Reddit (una cuenta, un voto; lo raro no cuenta sin decirlo) y Nextdoor (encuestas de una por vecino). 
- El servidor y la base no aceptan voto en contra en un comentario o respuesta. Los que haya en pruebas se quitan de la cuenta.
- «Mismo teléfono» en encuestas: construido el 24 dic con la opción (a) de abajo, decisión reversible de la coordinadora: a la segunda cuenta del aparato no se le deja votar y se le dice claro. Vale en la
  Comunidad y en las Novedades (`lib/voto-aparato.ts`; guardián `unVotoPorAparato`). Los votos ya guardados no se tocan.

### Propuesta: encuestas sin guardar más datos
Hoy una encuesta cuenta por cuenta y no mira el aparato. (a) **Recomendada:** la misma regla de los puntos (`pts_mismo_dispositivo`): si dos cuentas entraron desde el mismo aparato según
las sesiones que ya se guardan (y se purgan), cuenta un voto. No guarda nada nuevo ni dice nada a la persona. Límite: si borran la cookie, no se ve. (b) Sumar el aviso push y la
llave de acceso repetidos entre cuentas, que ya se guardan. (c) Identificador del aparato de la app: es un dato nuevo y pide cambiar la Privacidad: no se recomienda. En las tres, una
familia con un solo teléfono pesa un voto; por eso no se le bloquea votar, solo no suma.

## Ajustes de la revisión del plan (otro modelo, 23 dic): mandan sobre lo de arriba
**1 · Reportes.** La cola nueva entra completa en una migración: `queue_items` (cola y `subject_kind`), `queue_roles`, plazo, `target_kind` y motivos de `content_reports` (con
«estafa» y «discrimina»), las dos ramas de `caso_partes` (sin ellas nadie puede decidir el caso), estadísticas, fusión y exportación. Reportar otra vez reabre solo un reporte ya cerrado
(`do update … where status <> 'open'`). El tope de 10 usa el contador compartido y reportar y decidir toman el mismo candado por cosa. «Ocultar» pide además `neg:retirar` y la ciudad;
si el negocio ya está cerrado o la propiedad ya no está, el caso lo dice. Al dueño nunca le llega la nota de quien reportó.

**2 · Derechos de autor.**
- Lo ocultado por un aviso lleva su marca de retención: ni «Apelar», ni la decisión de una apelación, ni los «Restaurar» de la 360 la vuelven a mostrar; solo el cierre del aviso o la
  contranotificación. La marca evita también que la purga borre lo retenido mientras el caso viva.
- El aviso pide, en casillas aparte: buena fe; que lo dicho es exacto; y, bajo pena de perjurio, que quien firma es el dueño o está autorizado por él. La contranotificación pide lo quitado
  y dónde estaba; error o identificación equivocada bajo pena de perjurio; nombre, dirección y teléfono; aceptar la corte federal de su distrito (fuera de EE. UU., la de To'Latino); y aceptar que
  quien avisó, o su agente, le notifique una demanda. El texto de `/dmca` lo lleva Apertura.
- Plazos con límites en la base (mínimo 10, máximo 14 días hábiles) y fecha límite en el caso. El barrido avisa al equipo cuando se puede volver a mostrar y otra vez antes del último día; si llega el
  último día sin demanda avisada, lo vuelve a mostrar solo.
- Un aviso completo se ve en la cola aunque no confirme el correo, marcado «correo sin confirmar» (confirmar es un botón, no abrir el enlace). El equipo puede dar de alta uno que llegó por carta o correo.
- Hasta 10 enlaces por aviso. El formulario solo reconoce lo que se ve en público y contesta lo mismo para lo oculto, lo privado y lo que no existe.
- Tabla de qué se oculta: publicación, comentario, reseña, foto, novedad, vacante, evento, propiedad, producto o plato. Un enlace a la ficha entera pide decir qué foto o texto: la ficha nunca se
  oculta entera por esto. Contranotifica la persona que lo publicó; en algo de un negocio, su dueño o quien edita la página; en lo de To'Latino, nadie (se decide por correo).
- Tablas nuevas en el mapa de datos, con su purga; el formulario sin cuenta entra en la Privacidad (Apertura).

**3 · Única foto.** La cuenta va con el negocio bloqueado; el aviso sale solo si quedan cero.

**4 · El Compa.** La lista de la Comunidad trae palabras que en una barbería o en una tienda no son una crisis («cortarme», «matarme de risa»): El Compa usa frases propias, con sus pruebas de lo que NO es, y
un mínimo fijo en el código si la base no contesta. Va en una función propia antes de la de emergencia. Se salta los topes de la persona, del hilo y el apagado de El Compa en la app; **no** se salta STOP ni un
canal apagado. Cada vez que lo escribe (corregido el 24 dic: antes era una vez por hilo cada 12 horas y la segunda seguía al modelo); por WhatsApp y SMS, tras 10 en un día, una por hora. La marca «El Compa, IA:» va solo en lo que escribe El Compa: nunca en lo que escribe una persona del equipo ni en STOP/START; se suma antes
de recortar el SMS y no se repite con la presentación.

## 6 · La fecha de la licencia es obligatoria (1235)
Decisión reversible que llevó la coordinadora (23 dic). **Con quién se compara.** DoorDash (los documentos del repartidor llevan su fecha y, al pasar, dejan de contar hasta mandar el nuevo) y
Thumbtack (la licencia se comprueba en el registro del estado y el sello sale con ella vigente). Se toma: la fecha es parte de verificar, aviso antes y plazo para completarla.
- **Dato nuevo en el catálogo:** `license_kinds.no_vence` (falso de fábrica: tipo que no se sepa = vence). Se cambia en Super Admin › Contenido › Permisos, con motivo y auditoría. Ningún tipo sale marcado.
- **Verificar pide fecha:** en Colas y en la 360, «Verificada» sin fecha solo existe para un tipo que no vence o para una que ya la tiene puesta y sin pasar. La base lo exige al rol de la app (disparador en
  `licenses`): pasar a `valid`, o volver a comprobar, sin fecha y sin «no vence» se rechaza. El licor sigue con su motor.
- **Las verificadas hoy sin fecha:** la migración les pone `licenses.sin_fecha_hasta` = hoy + 30 días en su ciudad y abre su caso en Licencias (uno por licencia). Hasta ese día valen; después `licencia_vale` dice que no.
  La firma no cambia. `permiso_vigente` pregunta a `licencia_vale` en vez de comparar por su cuenta.
- **El negocio:** aviso al empezar, a 7 días y al pasar (una vez cada uno). En Tus licencias, la que no tiene fecha dice hasta cuándo cuenta y deja escribir la fecha que dice su documento
  (`licenses.fecha_dicha`): es lo que dice el negocio, el equipo la ve en el caso y la confirma; sola no vale nada.
- **Salud, Niños y Transporte:** `licencia_con_fecha(licencia, momento)` = vale y además tiene fecha o su tipo no vence. Lo que se ENCIENDE nuevo en esas categorías pregunta a esa; lo que ya estaba encendido sigue los 30 días.
- Quitar «no vence» a un tipo da a sus licencias sin fecha los mismos 30 días.
- **24 dic (1236): ningún tipo queda «no vence».** Ya no se puede marcar. El documento que no trae vencimiento se verifica con `licenses.recomprobar`: su fecha es la de volver a comprobarlo, a 12 meses en su
  ciudad como mucho; desde ahí deja de valer como una vencida, y los textos y avisos dicen «se vuelve a comprobar». `licencia_vale` no cambia. En USDOT, nota de que además hay que mantener el registro (MCS-150).
| Regla | Prueba |
|---|---|
| verificar sin fecha un tipo que vence: no, ni por la pantalla ni con un update de la app | sí |
| «no vence» con motivo: vale sin fecha; quitarlo da 30 días | sí |
| una de antes vale 30 días en su ciudad y al 31 no, también para una cita de después | sí |
| el aviso sale una vez por umbral y por dueña; el caso, uno por licencia | sí |
| la fecha que escribe el negocio no cambia si vale | sí |
| cambiar el número borra la fecha, la dicha y el plazo | sí |
| salud, niños y transporte: sin fecha no se enciende nada nuevo; lo encendido sigue | sí |
| la semilla trae fechas | sí |

**Ajustes de la revisión (mandan sobre lo de arriba)**
- **Qué es «encender» (Salud, Niños, Transporte):** lo que ABRE el negocio (una salida o ruta nueva, cupos o una banda nueva, una persona del equipo que empieza a recibir citas) pregunta a `licencia_con_fecha`. La
  reserva de un cliente pregunta a `licencia_vale`: durante los 30 días sigue entrando, y lo ya reservado se cumple. Los puntos de Salud y Niños los pone cada carril con esta función; aquí van los de Transporte que sean míos.
- **«Trabaja con licenciados» no se decide con las que valen:** si se vencen todas, no atiende nadie; nunca pasa a atender todo el equipo.
- **El plazo se pone una sola vez por licencia y no se reinicia.** `sin_fecha_hasta` solo lo pone la base: el disparador no deja que la app lo cree, lo mueva ni lo alargue. Cambiar el número manda a revisión y lo borra.
  Quitar «no vence» da el plazo solo a la que nunca lo tuvo; a la que ya lo gastó, no.
- **Mientras cambia la versión:** la app anterior que verifique sin fecha recibe un error y no guarda nada (se cierra, no se abre). Se dice así; no «sigue igual».
- **Vuelta atrás** escrita en la migración: quitar el disparador y volver a las dos funciones de antes; las columnas se quedan.
- **Licor:** exento del disparador (la fecha va en su ficha y `licencia_con_fecha` la lee de ahí). Una verificada antigua sin ficha entra a los 30 días y su caso manda al motor de licor.
- **Estado nuevo «Falta la fecha»** al pasar el plazo, en el panel, la 360 y Colas: hoy diría «Verificada». «Ya la renové» lo entiende.
- **Quiénes entran:** las verificadas sin fecha, del negocio y de una persona del equipo (el campo de la fecha también en su hoja). Fuera: retiradas, en revisión y las de negocios cerrados o unidos.
- **Carreras:** decidir, cambiar el número y escribir la fecha, con la fila bloqueada; la marca de «lo que viste» incluye la fecha dicha y el plazo. La migración se puede repetir (solo donde está vacío).
- **Ciudad y estado:** la fecha se compara en la ciudad de la licencia. `permiso_vigente` conserva sus condiciones de estado y regla; solo cambia la de la fecha, y su guardián se endurece a la vez.
- **Semillas:** las que ponen fecha ponen también `checked_at` (la base lo exige).

## 9 · El aviso fijo del 911 y el 988 por WhatsApp y SMS (1230)
Decisión que llevó la coordinadora (24 dic), reversible. **Con quién se compara.** WhatsApp Business (mensaje de bienvenida: al primer escrito, y otra vez tras 14 días sin escribir) y Zocdoc (el
aviso «si es una emergencia, llama al 911» va siempre, igual para todos). Se toma: una vez por racha y el mismo texto para todos. No se toma: el nombre del negocio, que puede decir la especialidad.

| Regla | Prueba |
|---|---|
| Doctores, abogados e inmigración y Profesionales: el primer escrito a cada negocio lo recibe, por los dos canales; los demás, no | sí |
| no se lee lo que dice: ni para mandarlo ni para el idioma (el de la cuenta; sin cuenta, los dos) | sí |
| otra vez tras `compa_aviso_fijo_dias` (30) sin escribir; si escribe seguido, no | sí |
| nunca tras STOP, al negocio o a To'Latino, por ninguno de los dos canales | sí |
| dos a la vez: uno; lo que no salió lo recibe el siguiente escrito | sí |
| el texto se edita en Notificaciones › Plantillas, con motivo y auditoría, y nunca sin los dos números | sí |

**Números reales de negocios (24 dic).** En ninguna categoría se conecta uno hasta que el dueño lea y conteste en su panel lo que le escriben ahí: lo impide el servidor, con su motivo. La
pieza que lo abre: esos mensajes entran en «Mensajes», marcados WhatsApp o SMS, y se contestan desde ahí (Podium, Booksy); el motivo de salud solo lo lee quien tiene ese permiso.

## Costo
Unos dos días y ~8 % de los tokens de la semana, con 3 a 5 ayudantes.
