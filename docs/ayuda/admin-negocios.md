# Super Admin: Negocios y Colas · Super Admin: Businesses and Queues

_Pantallas: ADM-COLAS (`/admin/colas`) y ADM-NEG (`/admin/negocios`, `/admin/negocios/{id}`), teléfono y escritorio. Para el equipo de To'Latino (y El
Compa como copiloto del equipo). Versión: 24 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **Colas:** todo lo que espera la decisión de una persona del equipo, la más vieja contra su plazo primero:
  **Sello de verificación** (48 h), **Negocios nuevos** (24 h, revisión ligera), **Medios marcados** (4 h, fotos que
  reportó un vecino), **Recomendaciones de vecinos** (7 días), **Licencias** (72 h) y **Cambios sensibles** (48 h,
  los reclamos de «Recuperar tu negocio» y los pedidos de borrar una cuenta; ver `admin-usuarios.md`). Cada persona ve solo las colas de su rol y de sus
  ciudades. «Tomar siguiente» te asigna el caso sin dueño más urgente; «Tomar» avisa a los demás «Lo está viendo X».
- **Negocios:** lista con buscador (nombre, id, teléfono, dirección, subcategoría), categoría, plan, estado, «Más
  filtros» y orden. El **360°** muestra el negocio como lo ve el cliente, lo que hizo el dueño y lo que hizo el equipo:
  Resumen (datos, fuerza del perfil, notas internas, acciones), Ficha (fotos y campos que se editan en su nombre,
  horario), Dinero (cobros, pagos al banco y su pausa, plan; ver `admin-negocio-dinero.md`), Equipo (quién entra al
  panel, staff) y Confianza (casos abiertos, sello, sanciones). Con permiso de Soporte, **Soporte** (los casos que abrió desde su panel); con
  permiso de El Compa, **El Compa** (cifras de 30 días del asistente en su panel y si está en pausa ahí; sin texto ni personas).

## Decisiones y lo que ve el negocio
| Acción | Dónde | Permiso | Qué ve el dueño / la página |
|---|---|---|---|
| Aprobar sello (marcando las 3 comprobaciones) | Cola sello | colas · aprobar | Check Verificado en la ficha; «Tienes el sello» en su panel |
| Pedir un dato / No aprobar (con motivo) | Cola sello | colas · aprobar | «To’Latino necesita un dato más» / «No se aprobó esta vez» con el motivo, y el botón para volver a pedirlo |
| Todo bien / Ocultar | Negocios nuevos | colas · aprobar | Ocultar: sale de búsquedas y categoría; aviso con el motivo en su panel |
| Está bien / Quitar foto | Medios marcados | colas · aprobar | La foto sale de la ficha; «To'Latino quitó 1 foto…» con el motivo en Fotos. Si era la única visible, la página queda sin fotos y el dueño recibe el aviso «Tu página quedó sin fotos» con el motivo, para que suba otra. Lo mismo al quitarla desde la ficha 360 |
| Ya existe (cuál) / Crear semilla / Descartar | Recomendaciones | colas · aprobar | Crear semilla: sale al final de su categoría como «Sin reclamar · ¿Es tuyo?» hasta que el dueño lo publique |
| Aplicar cambio / Rechazar (con motivo) | Cambios sensibles | colas · aprobar | Aplicar: quien reclamó queda como dueño y abre el panel; el dueño anterior sale del equipo. Si ya tenía dueño, solo un Admin y pasados 7 días del aviso en su panel (R2). Rechazar: ve el motivo |
| Revisar el sello | 360 › Resumen | neg · editar, y ver la cola del sello | Abre su caso en Colas › Sello (o lleva al que ya está abierto). Solo negocios Pro activos sin sello. El sello se da ahí, con las 3 comprobaciones; desde el 360 no se da |
| Quitar sello | 360 › Resumen | neg · editar | Ficha y panel; aviso en su panel |
| Cierre temporal (1, 3, 7, 14 días) / Reabrir | 360 › Resumen | neg · editar | Ficha y listas: «Cerrado temporalmente»; panel: «To’Latino cerró tu página por unos días…»; vuelve solo |
| Invitar a reclamar | 360 › Resumen (negocio sin dueño, con teléfono) | neg · editar | Un SMS al teléfono de la página con el enlace para reclamarla gratis; una vez cada 30 días; respeta STOP y las horas de silencio. Es un SMS de promoción: con «SMS de promoción» apagado (Configuración › Avisos y canales, de fábrica) la acción lo dice y no anota nada |
| Destacar | 360 › Resumen | mkt · editar | Sale primero en Negocios › Destacados de su ciudad los días de Configuración y vuelve solo a la rotación (se retira en Crecimiento › Destacados) |
| Mensaje al dueño (app o SMS, sin enlaces, hasta 280 letras) | 360 › Resumen | neg · editar | Le llega al dueño en la campana y el push (abre su panel); con SMS, también por texto (no de noche ni a quien dijo STOP). Hasta 3 al día por negocio; motivo interno en la auditoría |
| Ocultar · Suspender · Cerrar (solo Admin) · Restaurar | 360 › Resumen | neg · retirar | Sale de búsquedas y categoría; aviso con el motivo en su panel |
| Editar nombre, Quiénes somos, teléfono, dirección | 360 › Ficha | neg · editar | Marca «EDITADO POR TO’LATINO»; panel: «To’Latino corrigió tu nombre…» / «To’Latino editó tu «Quiénes somos»». Si el dueño lo cambia, gana lo suyo |
| Quitar / Restaurar foto | 360 › Ficha | neg · retirar | Igual que en Medios marcados |
| Quitar de la página / Volver a mostrar (staff) | 360 › Equipo | neg · retirar | La persona sigue en su equipo; en su panel «QUITADO POR TO’LATINO» |
| Nota interna | 360 › Resumen | neg · editar | Nunca la ve el negocio |
| Pausar / Reanudar Menú o Pedidos en línea (Comida) | 360 › Lo que vende | neg · retirar | Menú: la pestaña sale de su página. Pedidos: el menú se ve, sin poder pedir. Aviso con el motivo en su panel. El módulo dice cuántos pedidos en línea lleva este mes (y, con Free, cuántos de su techo) |
| Ocultar / Volver a mostrar un plato | 360 › Lo que vende | neg · retirar | El plato sale de su menú; «OCULTO POR TO’LATINO» con el motivo en su panel |
| Pausar / Ocultar una propiedad o un carro | 360 › Lo que vende | neg · retirar | Pausar: sale de su página mientras se revisa y sus visitas esperan (sin dirección ni recordatorio; las que faltan 2 horas o menos se cancelan). Ocultar: además cancela sus visitas y avisa a las dos partes, sin acusar a nadie. Volver a mostrar: las visitas en espera siguen · *Pause: off their page while we review; visits wait. Hide: also cancels its visits and tells both sides. Show again: waiting visits go on* |
| Esconder / Devolver un aviso de velorio | 360 › Lo que vende › Avisos de velorio | colas · aprobar, con la cola Avisos de velorio | Deja de verse o vuelve a verse al momento. El motivo se elige de la lista. Si queda algo por revisar, su caso está en Colas. La fila dice «no se ve» si la licencia, el sello o el negocio no están al día, o si los avisos están apagados en su ciudad |
| Mantener / Ocultar / Ocultar y sancionar (advertencia, silencio 7 días, bloquear publicación 30 días, suspender 14 días) | Reportes de contenido (reseñas, 24 h) | colas · aprobar | Mantener: la reseña se queda; si el negocio pidió revisarla, el cliente ve «Revisada». Ocultar: sale de la página y de las ★; el autor ve OCULTA y el motivo en «Tu reseña» |
| Ocultar / Restaurar una reseña | 360 › Contenido | neg · retirar | Igual que Ocultar en Reportes de contenido; Restaurar la devuelve a la página y a las ★ |
| Ocultar / Mostrar una novedad · Pausar / Reanudar Novedades | 360 › Contenido | neg · retirar | La novedad sale de su página; panel: «OCULTA POR TO’LATINO» con el motivo. En pausa: sin pestaña y sin precios de oferta; el dueño ve el motivo |
| Ver / Ocultar / Restaurar el video de presentación | 360 › Contenido | ver: neg · ver; lo demás: neg · retirar | **Ver el video** lo abre ahí mismo, también en revisión u oculto (queda en la auditoría). **Ocultar** pide motivo: sale de su tarjeta, de su página y su enlace deja de abrir; el dueño ve el motivo en su panel y en un aviso, y puede subir otro. **Restaurar** lo devuelve (si el negocio está activo y es Pro) y le avisa; si ya hay otro aprobado, primero se oculta ese. Nadie decide sobre su propio video ni el de su negocio |
| Ocultar / Mostrar una vacante · Pausar / Reanudar Jobs | 360 › Contenido | neg · retirar | La vacante sale de su página y nadie nuevo aplica (las solicitudes se quedan; por seguridad, las abiertas se cierran, cada persona recibe su aviso y el negocio deja de ver sus datos); panel: «OCULTA POR TO’LATINO» con el motivo. En pausa: sin pestaña Jobs; el dueño ve el motivo |

**Al ocultar** un negocio, un artículo (plato, producto, servicio, propiedad o carro), a alguien del equipo, una vacante o un evento se elige además por qué: **Seguridad o
posible estafa** u **Otra cosa** (fotos, datos, repetido). No viene nada marcado y sin elegirlo no se oculta. Queda en la auditoría. Con **Otra cosa**, el negocio lee
el motivo que escribes. Con **Seguridad** lee un aviso fijo («Estamos revisando tu página por seguridad», y que puede escribir a Soporte) y tu motivo queda interno. «Pausar» no lo pide: todavía no se ha decidido nada.
**Suspender y cerrar** un negocio también lo piden.

**Con «Seguridad o posible estafa»** en un negocio (ocultar, suspender o cerrar), antes de confirmar lees a cuántas personas se les cancela, cuánto se devuelve, cuánto se suelta y
cuántas ya empezaron. Al confirmar:
- Sus pagos al banco quedan congelados en ese mismo momento, también los de sus eventos y los de las personas de su equipo con cuenta propia.
- Lo pedido o pagado que nadie ha recibido (pedidos, apartados, citas, reservaciones, fiestas, viajes, visitas, rentas sin recoger, clases, boletos y planes) se cancela. Lo cobrado en
  la app vuelve completo, cargos incluidos, sin que nadie lo pida; lo retenido se suelta; los códigos canjeados con monedas vuelven a monedas.
- De un plan con meses fijos vuelven todos los cobros cuya visita no se dio, no solo el último. Si no se sabe si se dio, o el cobro está en disputa, sale una alerta en Planes › Ingresos › Alertas y la persona lee que lo revisa el equipo.
- Lo que ya empezó o ya se entregó no se devuelve solo: queda en Colas › «Pagos congelados», para decidir una por una. Lo que está en disputa lo decide el banco.
- Lo pagado que ya había empezado y no ha terminado (un pedido en camino, un estimado pagado) sale en ese caso como **«Pagos por decidir · 24 horas»**. La persona lee, en su aviso y en
  la página de lo suyo, que estamos revisando su pago y para cuándo le contestamos. Lo devuelves en Transacciones, o tocas «Dejar … como está» con un motivo, y la persona recibe la
  respuesta. Si pasan las 24 horas sin decidir, sale una alerta en Planes › Ingresos › Alertas. El caso no se cierra con pagos por decidir; soltar los pagos contesta los que quedaban.
- Cada cliente recibe un aviso: se canceló, no es culpa suya y qué pasa con su dinero. No dice por qué. El negocio recibe el aviso fijo, sin tu motivo.
- Si una devolución no sale, se intenta hasta tres veces y queda a la vista en el caso y en Planes › Ingresos › Alertas.

**Volver a mostrarlo no suelta los pagos ni revive lo cancelado.** Los suelta quien aprueba transacciones, con motivo, desde su caso en Colas o en su 360° › Dinero › «Soltar los
pagos», cuando ya volvió todo lo de sus clientes. Los del negocio (con sus eventos) y los de una persona de su equipo se sueltan por separado. Mientras estén congelados, el negocio no se fusiona ni cambia de dueño. Uno que ya estaba oculto, suspendido o cerrado por otra cosa pasa a seguridad con «Es por seguridad».
**Quitar a una persona del equipo por seguridad** hace lo mismo solo con lo suyo: se cancelan sus citas sin atender, se congela su cuenta de cobro si tiene, y el negocio sigue. Las
visitas de un plan no se cancelan: el negocio las da con otra persona. **«Otra cosa» no cancela, no devuelve y no congela nada.**
**Un anuncio suelto oculto por seguridad** (una propiedad, un carro, un producto, un servicio, una renta), con el negocio en marcha: a quien había pedido verlo le llega «Este anuncio
ya no está disponible. No envíes dinero por fuera de To'Latino». Lo pagado en la app que es solo de ese anuncio, y no se ha recibido, se cancela y vuelve completo. Un pedido que
lleva otro artículo sigue igual. Los pagos del negocio no se congelan.

Toda acción pide motivo (salvo las aprobaciones, que guardan uno fijo) y queda en la auditoría: quién, qué, antes →
después, motivo y cuándo. Nada se borra.

## Preguntas frecuentes
**¿Por qué «Restaurar foto» dice que no se puede?** Cuatro casos, con su motivo en pantalla: (1) «La foto ya no está en el almacén: pídele al negocio que
la vuelva a subir.»: su archivo ya no existe (si queda su copia de la revisión automática, la foto vuelve de ella sola y no ves este mensaje); (2) «Esa
foto está oculta o rechazada por la revisión automática…»: la misma foto está oculta o rechazada por reportes en otro lugar (otra copia, como la de una novedad);
se decide en Medios marcados o en su apelación, no aquí; (3) «Ese contenido fue rechazado u ocultado: pídele al negocio otra foto.»: esa foto no tiene un
caso que decidir, pero su imagen sí se decidió en otro lugar: la foto rechazada ya no existe (se borró con la cuenta de quien la subió), una persona del
equipo rechazó la misma imagen en otra foto, o la revisión automática la rechazó sin que ninguna persona la mirara; (4) «Esa foto está en revisión:
inténtalo cuando se decida.»: otra foto con la misma imagen está oculta ahora por reportes (capa 3); cuando esa se decide (la segunda opinión o una
persona en Medios marcados o en su apelación), puedes volver a intentarlo. Lo mismo dice su apelación. Si una persona del equipo aprobó
esa imagen, que la revisión automática rechace después la misma imagen subida por otra cuenta no impide restaurarla: una persona manda sobre los
modelos. Una foto oculta o rechazada nunca vuelve a verse por otra de sus copias.

**¿Por qué no veo una cola?** Tu rol no la trabaja (p. ej. Medios es de moderación) o tu ciudad no tiene casos.

**¿«Tomar» bloquea al resto?** Es un bloqueo suave: avisa «Lo está viendo X»; otra persona puede tomarlo.

**¿Le llega un SMS al dueño?** No por lo que decide el equipo: el dueño lo ve en su panel y en la campana. Los avisos de su operación
(pedidos, citas, reservas…) sí pueden salir por SMS si los tiene encendidos.

**¿Dónde veo la foto del documento de un reclamo?** En el caso de Cambios sensibles. Es privada: no tiene enlace
público y cada vez que se abre queda en la auditoría. Más en `recuperar-negocio.md` y `licencia.md`.

### Lo que vende · Reservaciones
En el 360° › **Lo que vende** de un restaurante sale **Reservaciones** con cuántas van este mes y cuántas esperan respuesta. Si tiene
la **fila de hoy** encendida, también cuántos grupos hay ahora y cuántos se anotaron en el día (nunca quiénes). **Pausar** Reservaciones pausa las dos.
**Pausar** (con motivo, permiso de retirar) quita la pestaña de su página; las reservaciones hechas siguen y el dueño ve el
motivo en su panel. **Reanudar** la devuelve. Los pedidos del mes ya no cuentan las reservaciones.

## El Compa y Soporte del negocio
**Negocios 360° › El Compa**: las cifras de 30 días del asistente en el panel de ese negocio, sus respuestas automáticas (Pro) con **Apagar El
Compa aquí** (con motivo y aviso al dueño) y si El Compa está en pausa ahí; sin texto ni personas (el hilo, en El Compa › Conversaciones, con
la lectura anotada). **Negocios 360° › Soporte**: los casos que abrió el negocio desde su panel. **El Compa › Negocios** lista todos los negocios
con respuestas automáticas.

## Lista por cursor, filtros nuevos y Exportar CSV
- **La lista pagina por cursor** (de a 14, sin tope de páginas): las flechas ← y → siguen donde ibas aunque cambien los datos. Filtros nuevos en «Más filtros»: **Con pedidos 30 d**, **Sin actividad 30 d**, **Con cobros (Stripe)**, **Pro sin cobros** y **Con licencia verificada**.
- **Exportar CSV** (solo un Admin): baja lo que ves con tus filtros (hasta 20,000 filas). Pide motivo, queda en la auditoría con las filas y los filtros, y se puede hasta 5 veces por hora.

| Caso | Qué pasa |
|---|---|
| Exportas más de 5 veces en una hora | Se rechaza y se dice; las anteriores siguen en la auditoría. |
| Tu rol no es Admin | No ves «Exportar CSV». |
| Eliges una ciudad en el encabezado | La lista, los filtros y el CSV son solo de esa ciudad. |

**¿El CSV trae datos personales?** Solo lo del negocio (nombre, ciudad, categoría, plan, calificación, estado, pedidos de 30 días, si cobra con Stripe y si tiene licencia verificada). Nada de clientes.

## Posibles duplicados, Reclamos y los cambios sensibles de un negocio
Arriba de Negocios hay tres vistas: **Lista**, **Posibles duplicados** y **Reclamos** (el número es lo que falta por revisar o decidir).

- **Posibles duplicados**: dos negocios de la misma ciudad con el nombre casi igual salen solos (la base los encuentra al crear o renombrar un negocio). Cada par dice por qué sale (nombre casi igual, y si también es la misma dirección) y su estado: **POR REVISAR**, **VINCULADOS · SUCURSAL** (los dos negocios confirmaron que son sucursales), **NO ES DUPLICADO**, **FUSIÓN EN LA COLA** o **FUSIONADOS**.
  - **Fusionar**: eliges cuál queda. Entra a Colas › Cambios sensibles y lo aplica **otra persona** del equipo. Al aplicarlo, las reseñas, los seguidores y los guardados del otro pasan al que queda; el otro sale de todo y **su página lleva al que queda**. Sus pedidos y cobros se quedan con él (su liquidación es de su cuenta de cobro).
  - **No es duplicado**: con motivo; el par ya no vuelve a «por revisar» (no se puede cambiar después).
- **Reclamos**: los reclamos por decidir (abren su caso en Colas) y la lista **Sin reclamar** (negocios activos sin dueño) con **Invitar a reclamar** (un SMS al teléfono de su página, una vez cada 30 días; después dice «invitación enviada»).
- En el 360° (Resumen): **Cambiar categoría** (eliges la nueva) y **Transferir dueño** (el teléfono de una cuenta de To’Latino activa y verificada; si el negocio ya cobra por la app, por ahora no se puede). Los dos entran a Cambios sensibles y el 360° dice que esperan. En Confianza salen los posibles duplicados de ese negocio con las mismas acciones.

| Caso | Qué pasa |
|---|---|
| Quien lo pidió abre el caso | Ve «Lo pediste tú» y no puede aplicarlo. Si se equivocó, **Retirar mi pedido** (con motivo; también sale en el 360°) lo cierra y el botón vuelve a su 360°. |
| El duplicado tiene pedidos, citas o reservas abiertas | No se aplica: hay que esperar a que terminen. |
| El duplicado paga Pro | No se aplica: primero se cancela en su pestaña Dinero. |
| Los dos tienen dueño distinto | No se pide ni se aplica: que uno reclame o transfiera antes. |
| El que queda no tiene dueño y el duplicado sí | El dueño pasa con él al que queda. |
| La misma persona dejó reseña en los dos | Queda la del que queda; la otra se queda en el duplicado (no se ve). |
| Transferir un negocio que ya tiene dueño | Solo un Admin aplica el cambio. El dueño anterior sale del panel y recibe su aviso; el nuevo entra con todo el acceso. |
| Cambiar la categoría | Cambian sus módulos en la página, sus filtros y «lo que importa» en reseñas; las subcategorías se vacían y el dueño recibe un aviso para elegir las nuevas. |
| Alguien abre la página de un negocio fusionado | Lo lleva a la página del que quedó. |

**¿La cuenta de cobro cambia al transferir?** No: es del negocio. Si el nuevo dueño cobra a otro nombre, la vuelve a conectar en su panel › Cobros.

## Quitar acceso al panel a alguien del equipo
En el 360° › **Equipo**, cada persona del equipo con acceso al panel tiene **Quitar acceso** (con motivo). Desde ese momento no entra al panel ni lo ve en su lista; lo que el dueño le había dado no cambia, así que **Devolver acceso** lo deja como estaba. El dueño recibe un aviso en su campana. Al dueño no se le quita acceso desde aquí: eso es un cambio de dueño (Transferir dueño).

## Ver como cliente un negocio que no está activo
En el 360°, **Ver como cliente** también sale cuando el negocio está oculto, suspendido, en borrador o cerrado: abre su ficha tal como la vería un
cliente, con el aviso **VISTA DEL EQUIPO** y su estado arriba. Solo la ve quien es del equipo y puede ver Negocios; para cualquier otra persona esa
página no existe. Cada apertura queda en la auditoría y no cuenta como vista del negocio. No se hacen pedidos ni reservas desde ahí.

## Panel del dueño (solo lectura)
En el 360°, junto a **Ver como cliente**, está **Panel del dueño**: abre en otra pestaña el panel del negocio tal como lo ve su dueño (Tu página, Hoy,
Clientes, Mensajes, Lo que vendes, Cobros y plan, Más), con el aviso fijo **VISTA DEL EQUIPO · SOLO LECTURA** arriba. Sirve para entender lo que el dueño
cuenta por Soporte sin pedirle capturas.
- **Quién lo abre:** quien es del equipo, entró con su segundo factor y puede ver Negocios, y solo negocios de las ciudades de su rol. Un vecino, un dueño
  de otro negocio o alguien del equipo sin permiso de Negocios ven «Sin acceso». El dueño (o su equipo) que abre el mismo enlace ve su panel de siempre.
- **Nada se guarda desde ahí:** «Guardar» queda apagado; cualquier otro botón que cambie algo (cerrar por hoy, contestar, subir una foto…) lo rechaza el
  servidor y la pantalla dice «Solo lectura: no se guardó nada». Para cambiar algo en nombre del negocio se usa el 360° (Ficha, Lo que vende, Equipo),
  que queda en el historial y el dueño lo ve.
- **Mirar no deja huella:** abrir una conversación no la marca leída para el dueño, abrir una solicitud de empleo o un pre-estimado no los marca vistos, y
  no se cobra ni se libera nada al mirar (eso lo hace el sistema solo, cada minuto). Las tarjetas guardadas y los términos que se muestran son los del
  dueño, no los de quien mira (las tarjetas no salen).
- **Mensajes, sin el texto:** salen con quién es cada conversación, cuántos mensajes tiene y la fecha; tampoco sale el texto de lo que contestó El Compa. El equipo
  lee una conversación solo con un caso abierto de esa conversación (Colas › Mensajes reportados), y cada lectura queda en la auditoría.
- **Lo que escriben las personas, tampoco:** en pedidos, citas, reservas, solicitudes y ayudas ves qué es, en qué va y cuánto, sin sus notas, motivos, respuestas ni
  fotos. Una ayuda se lee en Colas, con su caso.
- **«Hay una nota para el negocio»:** si el cliente dejó una nota en el pedido, la cita, la reserva o la solicitud que abriste, arriba sale ese aviso, sin el texto.
  **Leer con motivo** pide por qué la necesitas (10 letras o más); la lee quien trabaja las ayudas de esa ciudad y queda en la auditoría con tu nombre. Se tapa otra
  vez al salir. La de salud, trámites, niños o fe no se abre desde aquí: solo la lee el negocio.
- **Lo privado no sale:** lo que el dueño ve cifrado (la nota y el motivo de una cita de salud o de un trámite, los datos de un niño inscrito, la nota de
  consejería de una iglesia, la dirección de la casa en una prueba de manejo, el destinatario de un envío) no se muestra aquí, igual que en el resto del
  Super Admin. De los teléfonos de los clientes, solo los últimos 2 números.
- **Negocio reservado:** se abre su página y lo que vende. Hoy, Clientes, Mensajes, Eventos y Cobros dicen «Esta parte es reservada»: lo que haga falta se abre desde el caso, con motivo.
- **Auditoría:** cada sección que abres queda en la auditoría con la sección y la hora (la misma sección, una vez cada 10 minutos), y el historial del
  360° dice «abrió en solo lectura el panel de…».

## Dónde cocina (negocios de Comida)
En el **Negocio 360°**, **Dónde cocina** dice «En su casa» o «En un local». En su casa: se le pide el permiso de comida casera para todo lo que vende
y su dirección no se ve en su página. **Corregir** lo cambia, con motivo, y queda en la auditoría. Compruébalo antes: al pasarlo a «En un local» su
dirección se hace pública. El negocio no puede pasarse de casa a local por su cuenta: lo pide a Soporte. Nadie lo cambia en su propio negocio.

## Operación (360°)
La pestaña **Operación** del Negocio 360° dice cómo trabaja el negocio con lo que le piden: en 90 días, cuántas operaciones tuvo, cuánto
acepta de lo que le piden, en cuántos minutos responde (promedio) y cuántas se cancelaron o no se dieron; en 30 días, sus vistas, los
contactos (toques en su ficha: Llamar, WhatsApp, Cómo llegar…), pedidos o citas y la conversión (de cada 100 personas que vieron su
ficha, cuántas pidieron después; con menos de 20 personas dice «Sin datos suficientes»); las vistas de los últimos 7 días; lo que
tocan en su ficha y, si es Free, cuántos pedidos o citas en línea le quedan este mes. Abajo, sus operaciones de 90 días por tipo (Pedidos,
Citas, Mesas, Boletos, Apartados), de 8 en 8; tocar una abre Transacciones con su número. Una cita terminada
dice su total final y, si el negocio lo marcó, cómo le pagaron en persona («según el negocio»): es un dato suyo, no un cobro de To'Latino. Solo la ve quien ve Transacciones (como Dinero).
Si un cliente marcó que **el negocio no llegó** a una cita, sale arriba cuántas veces en 90 días, y en la línea de esa cita. En los negocios con
citas, la tasa de cancelaciones cuenta también las citas aceptadas que canceló el negocio.

- **Lo reservado en Operación:** sale con su tipo, su estado y su fecha, sin la persona, el número ni el monto. Se mira en Transacciones, abriéndolo con motivo.

## Cancelaciones del negocio (12 dic, BX)
Cuando un negocio cancela un pedido que **ya había aceptado** (desde su panel, con un motivo de la lista), el cliente recibe todo su dinero de
vuelta y la cancelación cuenta en la **tasa de cancelaciones** del negocio: de sus pedidos aceptados en 30 días, cuántos canceló él. La tasa la
calcula la base (no se guarda ni se edita). Dónde se ve:
- **Negocios › Cancelaciones:** los negocios de tus ciudades que cancelaron pedidos aceptados en 30 días, la tasa más alta primero, con cuántos de
  cuántos y el último motivo. En rojo desde 3 % (referencia del sector: 1.5–3 %; el umbral lo decide el fundador). Tocar uno abre su 360° › Operación.
- **360° › Operación › Cancelaciones del negocio · 30 d:** la tasa, cuántos canceló de cuántos aceptados y las últimas 10 con su motivo (o el texto
  de «otro»), en qué estado estaba, si tenía DoorDash o repartidor propio, quién lo hizo y cuándo; cada una abre Transacciones. Solo la ve quien ve
  Transacciones.
Cada cancelación queda también en la auditoría (`pedido.cancelar_aceptado`) y en el historial del pedido.

## Precios que cambiaron diez veces o más (24 dic)
**Negocios › Precios** enseña los servicios, platos y artículos de tus ciudades cuyo precio cambió **diez veces o más de una sola vez**, arriba o abajo, el más
reciente primero, con el antes y el después. Suele ser un punto corrido ($12.75 por $127.50). **SIGUE ASÍ**: hoy tiene ese precio y se vende. **YA CAMBIÓ**: después
lo cambiaron otra vez. **NO SE VENDE**: ese precio sigue, pero el artículo o el negocio no está visible. El número de la pestaña son los de los últimos 7 días.
Tocar uno abre el **historial de su precio** (los últimos 50 cambios, también los chicos), con **Ver el servicio** y **Abrir el negocio**. Aquí solo se mira: el
precio lo cambia el negocio. Se anota desde el 24 de diciembre de 2026; lo anterior no está. Un descuento en porcentaje no cuenta, ni pasar de $0 a un precio.

**Muy por encima de lo suyo** (24 dic) es la otra lista de esa pestaña: lo que hoy se vende a **diez veces o más** del precio de en medio (la mediana) de lo demás de su
menú, su tienda o sus servicios. Sirve para lo que se guardó mal antes de que se anotaran los cambios. Puede estar bien (una reparación grande): solo avisa y no cambia
nada. No entran casas ni vehículos, extras, porcentajes ni lo que está a $0; lo que se cobra por pie² se compara aparte; y un negocio con menos de 5 precios no sale.
Va negocio por negocio, así que una página puede venir corta y tener siguiente. Tocar uno dice por qué sale y enseña su historial.

Al negocio, cuando escribe un cambio así, la app le pregunta antes de guardar: «Este precio cambia diez veces o más. ¿Es correcto?», con **Sí, guardar** o **Corregir**.

## Tu propio negocio (30 nov)
Si eres su dueño, estás en su equipo con algo del panel en tus manos (pedidos, menú, mensajes, página, pagos, eventos o reparto), o lo es una cuenta que To'Latino juntó con la tuya, su 360° sale con el candado arriba, en cada pestaña: «Este negocio es tuyo (…): desde aquí no cambias nada de él. Lo hace otra
persona del equipo; lo tuyo, en tu panel.» No sale ninguna acción y el servidor rechaza cada una con ese mensaje: ni su estado (ocultar, suspender,
cerrar, cierre temporal), ni su ficha, sus fotos, lo que vende o publica, su sello o sus licencias, ni su plan, sus pagos, sus eventos o El Compa, ni
pedir que se fusione (tampoco con otro negocio tuyo como pareja de «Posibles duplicados»), que cambie de categoría o de dueño, ni el mensaje al dueño.
Quien solo sale en la página del negocio (sin panel) no cuenta; si To'Latino te quitó el acceso al panel, sigue contando (lo vuelve a dar el mismo
Super Admin). Una invitación a su equipo que todavía no aceptaste no cuenta (aún no está ligada a tu cuenta): en cuanto la aceptas, cuenta. Tampoco ocultas ni restauras desde aquí una reseña o un comentario que escribiste tú en otro negocio.

## Negocio suspendido o que se fue: qué deja de hacer y qué termina
Cuenta para un negocio **suspendido**, cerrado del todo, fusionado o que se quedó sin dueño porque su único dueño pidió borrar la cuenta. Una página oculta, en
borrador o cerrada por unos días no cuenta: no recibe nada nuevo, pero lo que ya estaba en curso sigue cobrando.

| Deja de hacer | Termina como siempre |
|---|---|
| Cobrar cuotas de un plan de pagos (las fechas se corren, sin atraso; si el cliente cancela, sin cargo) | Las operaciones ya aceptadas: se entregan, cambian de hora, se cancelan y se devuelven |
| Cobrar el mes de un plan del hogar (queda en pausa y sigue solo si el negocio vuelve) | La visita del plan que ya estaba pagada |
| Renovar el Pro (pasa a Free) y los patrocinios; comprar un patrocinio | La renta que la persona ya recogió, con su depósito |
| Que se aprueben arreglos o más dinero sobre algo en curso | La puerta de un evento con entradas ya dadas |
| Entregar una renta que nadie recogió (al tocar «La recogió» se cancela sin cobro) | Un cobro que ya iba en camino |

Al negocio nunca se le dice por qué su cliente ya no está, ni al cliente por qué el negocio no recibe. Al negocio le sale: «Tu página no está recibiendo nada
nuevo. Termina lo que ya aceptaste; si tienes dudas, escríbele a Soporte.» Desde el 23 dic, al suspender (o cerrar) lo que el negocio todavía no había aceptado se cancela solo, también si tenía un cambio de hora propuesto: lo retenido se suelta, lo ya cobrado vuelve entero y el cliente recibe un aviso que no dice por qué. Lo aceptado sigue; si el cliente lo cancela, recupera todo, sin importar el plazo. Al suspender, además, sus pagos al banco y los de sus sillas quedan en pausa; al restaurar vuelven solos, salvo que el equipo los haya pausado aparte. Lo que se canceló no vuelve al restaurar. En Doctores, la suspensión por licencia o seguridad cancela además las citas ya aceptadas: abajo.

**Lo que recibe el cliente.** En la siguiente pasada del barrido, cada persona con algo vivo recibe **un** aviso por negocio (no uno por pedido), sin el motivo, y ve una franja
en la página de cada cosa. Lo que esperaba respuesta (solicitud, pre-estimado) dice «Ya no está disponible» y ofrece buscar otro. La renta que nadie recogió se cierra sola, sin
cobro. Si reactivas el negocio antes de esa pasada, el aviso no sale; después, la franja se quita sola. Nada de esto cancela, cobra ni devuelve. Quien tiene
algo vivo con él abre su página y ve lo suyo; para los demás no existe. Si se va porque su dueño pidió borrar la cuenta, los demás la siguen viendo
hasta que se borra. En Doctores y en las inscripciones reservadas el aviso es neutro: no dice el nombre. Una mesa o un viaje que ya pasó y nadie marcó no cuenta.

**Licencias desde el 360° › Lo que vende.** **Verificar** pide hasta cuándo vale. Marcarla **Vencida** o **retirarla** le avisa al negocio, igual que desde Colas › Licencias. Tu nota interna no va en el aviso.

Si un cliente cancela un plan del hogar y su visita pagada ya pasó sin que nadie la marcara como hecha, el equipo recibe una alerta de devolución atascada y decide.

### Doctores: suspender por licencia o por seguridad
En el 360° de un consultorio, el menú tiene además **Suspender por licencia o seguridad**. Es la única suspensión que cancela lo ya aceptado:
- **Sus citas por venir se cancelan en el momento.** La persona no queda con una cancelación ni con un «No llegó». La que ya se está atendiendo la cierra el consultorio.
- **El aviso sale primero a quien va antes** y dice solo que su cita cambió: ni el motivo, ni el consultorio, ni el servicio. En su cita lee que el consultorio no puede
  atenderle ese día y que no es por algo que hizo, con hasta tres consultorios cerca que aceptan su seguro, buscar más y la Ayuda.
- **Quien va hoy y no lo abre en 10 minutos** sale en Colas › Ayuda con pedidos y citas › **Avisar por teléfono**, con su hora. Llámale, no digas por qué, y marca **Ya hablé con…**.
  El caso se cierra solo cuando todas las personas lo saben.
- **Si lo restauras, esas citas no vuelven.** La persona ve **Pedirla otra vez**. Una suspensión normal, después, no cancela nada.
- El dueño ve tu motivo en su panel. Todo queda en la auditoría. Sirve también con un consultorio que ya estaba oculto o suspendido.

### El interruptor «operaciones.partes_vivas» (Sistema › Interruptores)
- **Qué gobierna:** solo que no nazcan ni se acepten operaciones nuevas (pedidos, citas, reservas, compras) de un negocio que no recibe o de una cuenta en borrado.
  Viene **apagado** y se enciende cuando todas las pantallas sepan decirlo.
- **Lo que rige siempre, también apagado:** dejar de cobrar a favor de quien se fue (cuotas, planes, Pro, patrocinios y lo demás de la tabla) y no empezar lo que
  no es una operación (decir «Voy», comprar un patrocinio).
- **Vuelta atrás:** antes de volver a una versión anterior, primero se apaga. Apagarlo no deshace lo ya hecho (un Pro que pasó a Free, un plan en pausa).

### Cuenta borrada con algo en curso
A los 90 días de pedido el borrado (se cambia en Configuración › Retención, de 30 a 180) los datos salen aunque quede algo sin terminar, y los Admins reciben
«Cuenta borrada con algo en curso» con cuántas operaciones quedaban.

## El video de presentación
Un video es público solo mientras se ve en la página del negocio. Los motivos «desnudez», «violencia» y «contenido que no se permite» le llegan al dueño como «no cumple las
reglas de To'Latino»; el motivo exacto queda para el equipo. En Sistema › Salud, «Videos» dice cuántos archivos no tienen explicación (nunca se borran solos) y cuántos esperan salir o
ponerse (se reintentan solos). ¿Lo aprobé y todavía no sale? Puede tardar un minuto; mientras, sigue lo que había.

## English

### What it does
- **Queues:** everything waiting for a decision from someone on the team, the oldest against its deadline first:
  **Verification badge** (48 h), **New businesses** (24 h, light review), **Flagged media** (4 h, photos a neighbor
  reported), **Neighbor recommendations** (7 days), **Licenses** (72 h) and **Sensitive changes** (48 h,
  the «Recover your business» claims and requests to delete an account; see `admin-usuarios.md`). Each person sees only the queues of their role
  and their cities. «Take next» assigns you the most urgent case without an owner; «Take» tells the others «X is on it».
- **Businesses:** a list with search (name, id, phone, address, subcategory), category, plan, status, «More filters» and sorting. The **360°**
  shows the business as the customer sees it, what the owner did and what the team did: Overview (data, profile strength, internal notes,
  actions), Page (photos and fields that are edited on their behalf, hours), Money (charges, payouts to the bank and their pause, plan; see
  `admin-negocio-dinero.md`), Team (who enters the dashboard, staff) and Trust (open cases, badge, sanctions). With Support permission,
  **Support** (the cases it opened from its dashboard); with El Compa permission, **El Compa** (the assistant's 30-day numbers in its dashboard
  and whether it is paused there; no text and no people).

### Decisions and what the business sees
| Action | Where | Permission | What the owner / the page sees |
|---|---|---|---|
| Approve badge (checking the 3 checks) | Badge queue | queues · approve | Verified check on the page; «You have the badge» in their dashboard |
| Ask for a detail / Do not approve (with a reason) | Badge queue | queues · approve | «To’Latino needs one more detail» / «Not approved this time» with the reason, and the button to ask again |
| All good / Hide | New businesses | queues · approve | Hide: it leaves search and its category; a notice with the reason in their dashboard |
| It's fine / Remove photo | Flagged media | queues · approve | The photo leaves the page; «To'Latino removed 1 photo…» with the reason in Photos. If it was the only visible one, the page has no photos and the owner gets the notice "Your page has no photos" with the reason, to upload another. Same when removing it from the business 360 view |
| Already listed (which) / Create seed / Dismiss | Recommendations | queues · approve | Create seed: it shows at the end of its category as «Unclaimed · Is this yours?» until the owner publishes it |
| Apply change / Reject (with a reason) | Sensitive changes | queues · approve | Apply: whoever claimed becomes the owner and opens the dashboard; the previous owner leaves the team. If it already had an owner, only an Admin and after 7 days from the notice in their dashboard (R2). Reject: they see the reason |
| Review the badge | 360 › Overview | biz · edit, and seeing the badge queue | Opens its case in Queues › Badge (or takes you to the one already open). Only active Pro businesses without the badge. The badge is given there, with the 3 checks; it is not given from the 360 |
| Remove badge | 360 › Overview | biz · edit | Page and dashboard; a notice in their dashboard |
| Temporary closure (1, 3, 7, 14 days) / Reopen | 360 › Overview | biz · edit | Page and lists: «Temporarily closed»; dashboard: «To’Latino closed your page for a few days…»; it comes back on its own |
| Invite to claim | 360 › Overview (business without an owner, with a phone) | biz · edit | An SMS to the page's phone with the link to claim it for free; once every 30 days; it respects STOP and quiet hours. It is a promotional text: with «Promotional texts» off (Configuration › Notifications and channels, the default) the action says so and records nothing |
| Feature | 360 › Overview | mkt · edit | It shows first in Businesses › Featured in its city for the days set in Settings and returns to the rotation on its own (it is removed in Growth › Featured) |
| Message the owner (app or SMS, no links, up to 280 characters) | 360 › Overview | biz · edit | It reaches the owner in the bell and the push (opens their dashboard); with SMS, also by text (not at night and not to anyone who said STOP). Up to 3 a day per business; internal reason in the audit log |
| Hide · Suspend · Close (Admin only) · Restore | 360 › Overview | biz · remove | It leaves search and its category; a notice with the reason in their dashboard |
| Edit name, About us, phone, address | 360 › Page | biz · edit | Shows «EDITED BY TO’LATINO»; dashboard: «To’Latino corrected your name…» / «To’Latino edited your «About us»». If the owner changes it, theirs wins |
| Remove / Restore photo | 360 › Page | biz · remove | Same as in Flagged media |
| Remove from the page / Show again (staff) | 360 › Team | biz · remove | The person stays on their team; in their dashboard «REMOVED BY TO’LATINO» |
| Internal note | 360 › Overview | biz · edit | The business never sees it |
| Pause / Resume Menu or Online orders (Food) | 360 › What it sells | biz · remove | Menu: the tab leaves its page. Orders: the menu shows, without being able to order. A notice with the reason in their dashboard. The module says how many online orders it has this month (and, with Free, how many of its cap) |
| Hide / Show a dish again | 360 › What it sells | biz · remove | The dish leaves its menu; «HIDDEN BY TO’LATINO» with the reason in their dashboard |
| Hide / Show again a funeral notice | 360 › What it sells › Funeral notices | queues · approve, with the Funeral notices queue | It stops showing or shows again right away. The reason is picked from the list. If something is left to review, its case is in Queues. The row says «not showing» if the license, badge or business is not current, or if notices are off in their city |
| Keep / Hide / Hide and sanction (warning, 7-day mute, 30-day posting block, 14-day suspension) | Content reports (reviews, 24 h) | queues · approve | Keep: the review stays; if the business asked for a review of it, the customer sees «Reviewed». Hide: it leaves the page and the ★; the author sees HIDDEN and the reason in «Your review» |
| Hide / Restore a review | 360 › Content | biz · remove | Same as Hide in Content reports; Restore puts it back on the page and in the ★ |
| Hide / Show an update · Pause / Resume Updates | 360 › Content | biz · remove | The update leaves its page; dashboard: «HIDDEN BY TO’LATINO» with the reason. When paused: no tab and no deal prices; the owner sees the reason |
| Watch / Hide / Restore the intro video | 360 › Content | watch: biz · view; the rest: biz · remove | **Watch the video** opens it right there, also in review or hidden (it goes to the audit log). **Hide** asks for a reason: it leaves their card, their page, and its link stops opening; the owner sees the reason in their dashboard and in a notice, and can upload another one. **Restore** brings it back (if the business is active and Pro) and tells them; if another one is already approved, hide that one first. Nobody decides on their own video or on their own business’s |
| Hide / Show an opening · Pause / Resume Jobs | 360 › Content | biz · remove | The opening leaves its page and no new person applies (applications stay; if it is for safety, open ones are closed, each person is notified and the business no longer sees their details); dashboard: «HIDDEN BY TO’LATINO» with the reason. When paused: no Jobs tab; the owner sees the reason |

**When you hide** a business, an item (dish, product, service, property or car), someone on its team, a job or an event, you also pick why: **Safety or possible scam** or
**Something else** (photos, details, duplicate). Nothing is preselected, and without it nothing is hidden. It stays in the audit log. With **Something else**, the business reads
the reason you write. With **Safety** it reads a fixed notice (“We are reviewing your page for safety”, and that it can contact Support) and your reason stays internal. “Pause” does not ask for it: nothing has been decided yet.
**Suspending and closing** a business ask for it too.

**With “Safety or possible scam”** on a business (hide, suspend or close), before confirming you read how many people are affected, how much is refunded, how much is released and how
many have already started. When you confirm:
- Its bank payouts are frozen right then, including those of its events and of team members with their own account.
- Anything ordered or paid that no one has received (orders, holds, appointments, reservations, parties, trips, visits, rentals not picked up, classes, tickets and plans) is cancelled.
  What was charged in the app goes back in full, fees included, without anyone asking; what was held is released; codes redeemed with coins go back to coins.
- For a plan with fixed months, every charge whose visit was not done goes back, not only the last one. If it is not known whether it was done, or the charge is in dispute, an alert shows in Plans › Revenue › Alerts and the customer reads that the team is reviewing it.
- What already started or was delivered is not refunded automatically: it stays in Queues › “Frozen payouts”, to decide one by one. What is in dispute is decided by the bank.
- Anything paid that had started and is not finished (an order on its way, a paid estimate) shows in that case as **“Payments to decide · 24 hours”**. The customer reads, in the notice
  and on the page of what is theirs, that we are reviewing the payment and by when we will answer. Refund it in Transactions, or tap “Leave … as is” with a reason, and the customer
  gets the answer. If 24 hours go by undecided, an alert shows in Plans › Revenue › Alerts. The case can’t be closed with payments to decide; releasing the payouts answers the rest.
- Each customer gets a notice: it was cancelled, it is not their fault and what happens with their money. It does not say why. The business gets the fixed notice, without your reason.
- If a refund fails, it is tried up to three times and stays visible in the case and in Plans › Revenue › Alerts.

**Showing it again does not release the payouts or bring back what was cancelled.** Whoever approves transactions releases them, with a reason, from the case in Queues or in its 360° ›
Money › “Release the payouts”, once everything owed to its customers has gone back. The business’s (with its events’) and a team member’s are released separately. While they are frozen, the business can’t be merged or change owners. One already hidden, suspended or closed for another reason moves to safety with
“It’s for safety”. **Removing a team member for safety** does the same only with what is theirs: their upcoming appointments are cancelled, their payout account is frozen if they have one, and
the business goes on. Plan visits are not cancelled: the business gives them with someone else. **“Something else” cancels, refunds and freezes nothing.**
**A single listing hidden for safety** (a property, a car, a product, a service, a rental), with the business still running: whoever asked to see it gets “This listing is no longer
available. Do not send money outside To'Latino”. What was paid in the app only for that listing, and not received, is cancelled and goes back in full. An order with another item in it
stays the same. The business’s payouts are not frozen.

Every action asks for a reason (except approvals, which store a fixed one) and goes to the audit log: who, what, before → after, reason and when.
Nothing is deleted.

### FAQ
**Why does «Restore photo» say it can't?** Four cases, with the reason on screen: (1) "The photo is no longer in storage: ask the business to upload it
again.": its file no longer exists (if its automatic-review copy is still there, the photo comes back from it on its own and you don't see this
message); (2) "That photo is hidden or rejected by automatic review…": the same photo is hidden or rejected by reports somewhere else (another copy, like the one
in an update); it is decided in Flagged media or in its appeal, not here; (3) "That content was rejected or hidden: ask the business for another photo.": that
photo has no case to decide, but its image was decided somewhere else: the rejected photo no longer exists (it was deleted with the account of whoever
uploaded it), a team member rejected the same image in another photo, or automatic review rejected it without any person looking at it; (4) "That
photo is under review: try again once it is decided.": another photo with the same image is hidden right now because of reports (layer 3); once that
one is decided (by the second opinion, or by a person in Flagged media or in its appeal), you can try again. Its appeal says the same. If a team
member approved that image, automatic review rejecting the same image uploaded later by another account does not stop you from restoring it: a person
overrides the models. A hidden or rejected photo never shows again through another of its copies.

**Why don't I see a queue?** Your role does not work it (for example Media belongs to moderation) or your city has no cases.

**Does «Take» block everyone else?** It is a soft lock: it says «X is on it»; another person can take it.

**Does the owner get an SMS?** Not for what the team decides: the owner sees it in their dashboard and in the bell. Notices about their
operation (orders, bookings, reservations…) can go out by SMS if they have them on.

**Where do I see the photo of a claim's document?** In the Sensitive changes case. It is private: it has no public link and every time it is
opened it goes to the audit log. More in `recuperar-negocio.md` and `licencia.md`.

#### What it sells · Reservations
In the 360° › **What it sells** of a restaurant, **Reservations** shows how many there are this month and how many are waiting for a reply. If it
has **today's list** on, it also shows how many groups are on it now and how many joined today (never who). **Pausing** Reservations pauses both.
**Pause** (with a reason, remove permission) takes the tab off its page; reservations already made continue and the owner sees the reason in
their dashboard. **Resume** brings it back. The month's orders no longer count reservations.

### El Compa and the business's Support
**Businesses 360° › El Compa**: the assistant's 30-day numbers in that business's dashboard, its auto-replies (Pro) with **Turn off El Compa
here** (with a reason and a notice to the owner) and whether El Compa is paused there; no text and no people (the thread is in El Compa ›
Conversations, with the read logged). **Businesses 360° › Support**: the cases the business opened from its dashboard. **El Compa ›
Businesses** lists all the businesses with auto-replies.

### Cursor list, new filters and Export CSV
- **The list pages by cursor** (14 at a time, no page cap): the ← and → arrows continue where you were even if the data changes. New filters under «More filters»: **With orders 30 d**, **No activity 30 d**, **With payouts (Stripe)**, **Pro without payouts** and **With verified license**.
- **Export CSV** (Admin only): downloads what you see with your filters (up to 20,000 rows). It asks for a reason, is audited with the rows and the filters, and works up to 5 times an hour.

| Case | What happens |
|---|---|
| You export more than 5 times in an hour | It is refused and you are told; the earlier ones stay in the audit. |
| Your role is not Admin | You do not see «Export CSV». |
| You pick a city in the header | The list, the filters and the CSV are only for that city. |

**Does the CSV carry personal data?** Only the business's own (name, city, category, plan, rating, status, 30-day orders, whether it takes Stripe payouts and whether it has a verified license). No customers.

### Possible duplicates, Claims and a business's sensitive changes
At the top of Businesses there are three views: **List**, **Possible duplicates** and **Claims** (the number is what is left to review or decide).

- **Possible duplicates**: two businesses in the same city with almost the same name show up on their own (the database finds them when a business is created or renamed). Each pair says why (almost the same name, and whether it is also the same address) and its state: **TO REVIEW**, **LINKED · LOCATION** (both businesses confirmed they are locations), **NOT A DUPLICATE**, **MERGE IN QUEUE** or **MERGED**.
  - **Merge**: you pick which one stays. It goes to Queues › Sensitive changes and **another team member** applies it. Then the other one's reviews, followers and saves move to the one that stays; the other leaves every list and **its page leads to the one that stays**. Its orders and payments stay with it (its payout belongs to its payment account).
  - **Not a duplicate**: with a reason; the pair never goes back to «to review» (it cannot be changed later).
- **Claims**: claims to decide (they open their case in Queues) and the **Unclaimed** list (active businesses without an owner) with **Invite to claim** (an SMS to the page's phone, once every 30 days; afterwards it says «invite sent»).
- In the 360° (Overview): **Change category** (pick the new one) and **Transfer owner** (the phone of an active, verified To’Latino account). Both go to Sensitive changes and the 360° says they are waiting. In Trust, that business's possible duplicates show with the same actions.

| Case | What happens |
|---|---|
| The person who asked opens the case | They see «You requested it» and cannot apply it. If they got it wrong, **Withdraw my request** (with a reason; it's also on the 360°) closes it and the button returns to its 360°. |
| The duplicate has open orders, bookings or reservations | It is not applied: wait until they finish. |
| The duplicate pays for Pro | It is not applied: cancel it first in its Money tab. |
| Both have different owners | It cannot be requested or applied: one claims or transfers first. |
| The one that stays has no owner and the duplicate does | The owner moves with it to the one that stays. |
| The same person left a review on both | The review on the one that stays is kept; the other stays on the duplicate (not shown). |
| Transferring a business that already has an owner | Only an Admin applies the change. The previous owner leaves the dashboard and gets their notice; the new one gets full access. |
| Changing the category | Its modules on the page, its filters and «what matters» in reviews change; subcategories are cleared and the owner gets a notice to pick the new ones. |
| Someone opens the page of a merged business | It leads to the page of the one that stayed. |

**Does the payment account change on a transfer?** No: it belongs to the business. If the new owner gets paid under another name, they reconnect it in their dashboard › Payments.

### Remove access to the dashboard from someone on the team
In the 360° › **Team**, each team member with dashboard access has **Remove access** (with a reason). From that moment they cannot open the dashboard or see it in their list; what the owner had given them does not change, so **Restore access** leaves it as it was. The owner gets a notice in their bell. The owner's own access is not removed here: that is an ownership change (Transfer owner).

### View a business that is not active as a customer
In the 360°, **View as customer** also shows when the business is hidden, suspended, a draft or closed: it opens its page the way a customer would see
it, with the **TEAM VIEW** notice and its status on top. Only team members who can view Businesses see it; for anyone else that page does not exist.
Each opening is logged in the audit trail and does not count as a view of the business. Do not place orders or bookings from there.

### Owner's dashboard (read only)
In the 360°, next to **View as customer**, there is **Owner's dashboard**: it opens the business's dashboard in another tab exactly as its owner sees it
(Your page, Today, Clients, Messages, What you sell, Payouts and plan, More), with the fixed **TEAM VIEW · READ ONLY** notice on top. Use it to understand
what the owner reports through Support without asking for screenshots.
- **Who can open it:** team members who signed in with their second factor and can view Businesses, and only for businesses in their role's cities. A
  neighbor, the owner of another business or a team member without Businesses permission sees "No access". The owner (or their staff) opening the same
  link sees their usual dashboard.
- **Nothing is saved from there:** "Save" is turned off; any other button that changes something (close for today, reply, upload a photo…) is rejected
  by the server and the screen says "Read only: nothing was saved". To change something on behalf of the business, use the 360° (Page, What it sells,
  Team), which stays in the history and the owner sees it.
- **Looking leaves no trace:** opening a conversation does not mark it read for the owner, opening a job application or a pre-estimate does not mark
  them seen, and nothing is charged or released by looking (the system does that on its own, every minute). Saved cards and terms shown belong to the
  owner, not to whoever is looking (cards are not shown).
- **Messages, without the text:** you see who each conversation is with, how many messages it has and the date; the text of what El Compa replied does not show either.
  The team only reads a conversation with an open case on it (Queues › Reported messages), and every read is logged.
- **Nor what people write:** in orders, appointments, bookings, applications and help requests you see what it is, its status and the amount, without their notes,
  reasons, answers or photos. A help request is read in Queues, with its case.
- **“There’s a note for the business”:** if the customer left a note on the order, appointment, booking or request you opened, that notice shows at the top, without the
  text. **Read with a reason** asks why you need it (10 letters or more); it can be read by whoever works help requests in that city, and it stays in the audit log with
  your name. It is hidden again when you leave. Notes about health, legal matters, children or faith do not open from here: only the business reads them.
- **Private details stay private:** what the owner sees encrypted (the note and reason of a health or legal appointment, an enrolled child's details, a
  church counseling note, the home address for a test drive, a package recipient) is not shown here, just like in the rest of the Super Admin. For client
  phones, only the last 2 digits show.
- **Private business:** its page and what it sells open. Today, Customers, Messages, Events and Charges say “This part is private”: open what you need from the case, with a reason.
- **Audit trail:** every section you open is logged with the section and time (the same section, once every 10 minutes), and the 360° history says
  "opened read-only the dashboard of…".

### Where they cook (Food businesses)
In the **Business 360°**, **Where they cook** says "At home" or "In a commercial space". At home: the homemade food permit is required for
everything it sells and its address is not shown on its page. **Correct** changes it, with a reason, and it is recorded in the audit log. Check it
first: switching to "In a commercial space" makes the address public. The business cannot switch from home to commercial on its own: it asks Support.
Nobody changes it on their own business.

### Operations (360°)
The **Operations** tab of the Business 360° shows how the business handles what people ask for: in 90 days, how many operations it had, how much
of what is requested it accepts, in how many minutes it replies (average) and how many were cancelled or did not happen; in 30 days, its views,
contacts (taps on its page: Call, WhatsApp, Directions…), orders or bookings and the conversion (of every 100 people who viewed
its page, how many ordered afterward; with fewer than 20 people it says “Not enough data”); views for the last 7 days; what people tap on its
page and, if it is Free, how many online orders or bookings it has left this month. Below, its operations from the last 90 days by type (Orders,
Bookings, Tables, Tickets, Holds), 8 at a time; tapping one opens Transactions with its number. A finished booking
  shows its final total and, if the business marked it, how it was paid in person (“according to the business”): that is their note, not a To'Latino charge. Only people who can see Transactions see it
(like Money).
If a customer marked that **the business did not come** to a booking, the count for 90 days shows at the top and on that booking's line. For
businesses with bookings, the cancellation rate also counts accepted bookings the business cancelled.

- **Private items in Operations:** they show their type, status and date, without the person, the number or the amount. See them in Transactions, opening them with a reason.

### Business cancellations (Dec 12, BX)
When a business cancels an order it **had already accepted** (from its dashboard, with a reason from the list), the client gets all their money
back and the cancellation counts in the business's **cancellation rate**: of its accepted orders in 30 days, how many it cancelled. The database
calculates the rate (it is never stored or edited). Where you see it:
- **Businesses › Cancellations:** businesses in your cities that cancelled accepted orders in 30 days, highest rate first, with how many of how
  many and the latest reason. Red from 3 % (industry reference: 1.5–3 %; the founder decides the threshold). Tapping one opens its 360° › Operations.
- **360° › Operations › Business cancellations · 30 d:** the rate, how many it cancelled out of how many accepted, and the latest 10 with their
  reason (or the «other» text), what state it was in, whether it had DoorDash or its own driver, who did it and when; each opens Transactions. Only
  those who see Transactions see it.
Each cancellation also goes into the audit trail (`pedido.cancelar_aceptado`) and the order's history.

### Prices that changed ten times or more (Dec 24)
**Businesses › Prices** shows the services, dishes and items in your cities whose price changed **ten times or more at once**, up or down, latest first, with the
before and after. It is usually a misplaced decimal ($12.75 for $127.50). **STILL SO**: it has that price today and it is on sale. **CHANGED SINCE**: the price was
changed again later. **NOT ON SALE**: the price is still that one, but the item or the business is not visible. The number on the tab counts the last 7 days. Tapping
one opens its **price history** (the last 50 changes, small ones too), with **See the service** and **Open the business**. View only: the business changes the price.
It is recorded since December 24, 2026; nothing earlier is there. A percentage discount does not count, nor going from $0 to a price.

**Far above their own** (Dec 24) is the other list on that tab: what sells today for **ten times or more** the middle price (the median) of the rest of its menu, store or
services. It catches what was saved wrong before changes were recorded. It may be right (a big repair): it only warns and changes nothing. Homes and vehicles, extras,
percentages and $0 items are left out; what is charged per square foot is compared separately; and a business with fewer than 5 prices does not show. It goes business by
business, so a page can be short and still have a next one. Tapping one says why it is there and shows its history.

When a business types such a change, the app asks before saving: «This price changes ten times or more. Is it right?», with **Yes, save** or **Fix it**.

### Your own business (Nov 30)
If you're its owner, you're on its team with part of the dashboard in your hands (orders, menu, messages, page, payouts, events or delivery), or an account To'Latino merged with yours is, its 360° shows the lock at the top, on every tab: «This business is yours (…): you can't change anything on it from here.
Another team member does it; your own, in your dashboard.» No action shows and the server rejects each one with that message: not its status, page,
photos, what it sells or posts, badge or licenses, plan, payouts, events or El Compa, nor asking to merge it (also with another business of yours as a
«Possible duplicates» pair), change its category or owner, nor the message to the owner. Someone who only shows on the business page (no dashboard)
doesn't count; if To'Latino removed your dashboard access, it still counts. An invitation to its team you haven't accepted yet doesn't count (it isn't
tied to your account yet): once you accept it, it counts. You also can't hide or restore here a review or comment you wrote.

### A suspended or departed business: what it stops doing and what it finishes
Applies to a business that is **suspended**, closed for good, merged, or left without an owner because its only owner asked to delete the account. A page that is
hidden, in draft or closed for a few days does not count: it takes nothing new, but what was already in progress keeps being charged.

| Stops | Finishes as usual |
|---|---|
| Charging layaway installments (dates move, no late mark; if the customer cancels, no fee) | Operations already accepted: delivered, rescheduled, cancelled and refunded |
| Charging the month of a home plan (paused; continues by itself if the business comes back) | The plan visit already paid |
| Renewing Pro (moves to Free) and sponsorships; buying a sponsorship | A rental already picked up, with its deposit |
| Approval of extra work or more money on something in progress | The door of an event with tickets already issued |
| Handing over a rental nobody picked up (tapping "Picked up" cancels it, no charge) | A charge already on its way |

The business is never told why its customer is gone, nor the customer why the business takes nothing. The business sees: "Your page is not taking anything new.
Finish what you already accepted; if you have questions, contact Support." Since Dec 23, when you suspend (or close) a business, what it had not accepted yet is cancelled automatically, also if a new time had been proposed: what was held is released, what was charged goes back in full, and the customer gets a notice that does not say why. What was accepted continues; if the customer cancels it, they get everything back regardless of the deadline. Suspending also pauses its bank payouts and those of its chairs; restoring resumes them, unless the team paused them separately. What was cancelled does not come back when you restore.

**What the customer gets.** On the next sweep, each person with something live gets **one** notice per business (not one per order), without the reason, and sees a strip on the page
of each thing. What was waiting for a reply (request, pre-estimate) says "No longer available" and offers to find another. A rental nobody picked up closes by itself, with no charge.
If you reactivate the business before that sweep, the notice does not go out; after it, the strip goes away by itself. None of this cancels, charges or refunds. Someone with
something live with it opens its page and sees what is theirs; for everyone else it does not exist. If it leaves because its owner asked to delete the account, others keep seeing the page
until it is deleted. For Doctors and private enrollments the notice is neutral: it does not say the name. A table or a trip that already passed and nobody marked does not count.

**Licenses from the 360° › What it sells.** **Verify** asks for its expiration date. Marking one **Expired** or **withdrawing** it notifies the business, same as from Queues › Licenses. Your internal note is not in the notice.

If a customer cancels a home plan and its paid visit already passed with nobody marking it done, the team gets a stuck-refund alert and decides.

#### Doctors: suspend over the license or safety
On an office's 360°, the menu also has **Suspend over license or safety**. It is the only suspension that cancels what was already accepted:
- **Its upcoming appointments are cancelled right away.** The person does not get a cancellation or a "No-show" on their record. A visit already under way is closed by the office.
- **The notice goes first to whoever is booked earliest** and only says that the appointment changed: not the reason, the office or the service. On their appointment they read that the
  office cannot see them that day and that it is not because of anything they did, with up to three nearby offices that take their insurance, a wider search and Help.
- **Anyone booked today who does not open it in 10 minutes** shows up in Queues › Order and booking help › **Call to let them know**, with their time. Call, do not say why, and tap
  **I talked to…**. The case closes on its own when everyone knows.
- **If you restore it, those appointments do not come back.** The person sees **Request it again**. A regular suspension later on cancels nothing.
- The owner sees your reason in their dashboard. Everything stays in the audit log. It also works on an office that was already hidden or suspended.

#### The "operaciones.partes_vivas" switch (System › Switches)
- **What it governs:** only that no new operations (orders, appointments, reservations, purchases) are created or accepted for a business that takes nothing or an
  account being deleted. It ships **off** and is turned on when every screen can say so.
- **What applies always, even when off:** no more charging in favor of whoever left (installments, plans, Pro, sponsorships and the rest of the table) and not
  starting what is not an operation (tapping "Going", buying a sponsorship).
- **Rolling back:** turn it off first, before going back to an earlier version. Turning it off does not undo what was done (a Pro moved to Free, a paused plan).

#### Deleted account with something in progress
90 days after the deletion request (editable in Settings › Retention, 30 to 180) the data goes even if something is unfinished, and the Admins get "Deleted
account with something in progress" with how many operations were left.

### The intro video
A video is public only while it shows on the business page. In Business 360° › Content you can **Watch**, **Hide** (with a reason the owner sees) and **Restore** it; if another
one is already approved, hide that one first. The reasons «nudity», «violence» and «content that isn't allowed» reach the owner as «breaks To'Latino's rules»; the exact reason stays with
the team. In System › Health, «Videos» shows how many files have no explanation (never deleted on their own) and how many are waiting (retried on their own).
