# Revisión de Belleza (24 dic)

**Commit revisado:** `595a70022` (rama `claude/carril-servicios`), en una copia local limpia; nunca el sandbox. El mensaje de Revisión nombraba
`f0e929c0c`; mandó el de la coordinación. Belleza se encendió solo en esa copia, para verla como abrirá. No se tocó código.

**Cómo:** cinco recorridos (negocio, clienta dos veces, Super Admin y panel, y depósito con silla rentada), teléfono y computadora, español e
inglés. Luego, otro modelo intentó refutar cada hallazgo leyendo el código. Ninguno cayó entero; los matices están anotados. «Visto» dice cuántas veces se
vio en pantalla. Rutas desde `apps/web`.

**No están aquí:** los hallazgos de dinero y de licencias fueron en privado a la coordinación. Tampoco lo ya repartido (montos con coma: COM-19,
ADM-10) ni lo ya escrito (CIT, CAT, POR).

## Frena abrir

### BEL-1 · El recordatorio dice «mañana» para una cita de hoy · frena abrir
- **Pasos:** pedir y confirmar una cita para hoy, a más de 2 h.
- **Se ve:** «Tu cita en Barbería El Primo es mañana a las 3:00 PM», y es hoy a las 3:00 PM.
- **Debería:** «es hoy a las 3:00 PM».
- **Código:** `lib/citas-flujo.ts:285-302` (la ventana va de 2 h a 24 h y el texto es fijo). Alcanza a todas las categorías con citas, también Salud (`sal_cita_rec`); por lectura, también a la visita de un plan (`plan_visita`).
- **Comprobación:** visto 2 veces, en los avisos guardados. El revisor lo pondría «se nota, alta».

### BEL-2 · La clienta elige a una persona y la cita sale con otra, sin decírselo · frena abrir
- **Pasos:** elegir a Carolina y llegar a Revisa; el negocio quita a Carolina; enviar.
- **Se ve:** Revisa dice «CON Carolina Peña»; la cita queda «CON Yokasta Reyes», sin aviso.
- **Debería:** «Esa persona ya no recibe citas. Elige otra».
- **Código:** `lib/citas.ts:285-287`: si la elegida ya no está, los candidatos pasan a ser todos. Por lectura, igual si deja de recibir citas o de hacer ese servicio. Con sillas rentadas no pasa.
- **Comprobación:** visto 2 veces, con dos personas distintas.

### BEL-3 · Cambiar la hora descarta la persona y la nota nuevas · frena abrir
- **Pasos:** «Cambiar hora» › elegir otra persona, otra hora y otra nota › «Pedir el cambio».
- **Se ve:** Revisa enseña la persona nueva, pero se guarda la de antes, y la nota se pierde. A veces sale «Esa hora ya no está libre» sin serlo.
- **Debería:** guardar lo que se revisó, o no ofrecerlo al cambiar.
- **Código:** `lib/citas.ts:365,379-393`; `app/(app)/n/[id]/cita/Booking.tsx:254-257`. Va con BEL-2: misma causa.
- **Comprobación:** visto 2 veces. El revisor lo pondría «se nota, alta».

### BEL-4 · Negocio que solo va a domicilio: la cita no pide la dirección · frena abrir
- **Pasos:** alta de Belleza con «Voy a domicilio» › reservar.
- **Se ve:** «DÓNDE: Uñas Lucero a Domicilio» y «Martes 29 dic, en el local». Nadie pide ni guarda a dónde ir. Con «Ambos», por lectura, tampoco se pregunta.
- **Debería:** pedir la dirección. Salida mínima hasta S-7: no ofrecer reserva en línea a estos negocios.
- **Código:** `Booking.tsx:165,168`; `lib/citas.ts:427-434`. `belleza-completa.md` (B-10) lo tiene como trabajo futuro, no como fallo.
- **Comprobación:** visto en 3 negocios: dos de la semilla y uno guardado como lo deja el alta, al que se le puso un servicio por SQL.

### BEL-5 · Quitar a alguien del equipo deja vivas sus citas · frena abrir
- **Pasos:** Equipo › quitar a una persona con una cita confirmada.
- **Se ve:** la confirmación solo dice que sale de la página. La cita sigue confirmada a su nombre y nadie avisa a la clienta. Una pendiente todavía se puede confirmar con esa persona.
- **Debería:** decir cuántas citas tiene y ofrecer pasarlas o cancelarlas.
- **Código:** `app/panel/acciones-equipo.ts:129-146`; `lib/citas-flujo.ts:335-347`. Al cambiar la hora, con sillas la clienta cae en la ficha sin explicación; con empleados, por lectura, la cita se mueve y sigue a nombre de quien ya no está.
- **Comprobación:** visto 3 veces, silla y empleado. Para sillas está en B-2; para empleados no estaba. El revisor lo pondría «se nota, alta».

### BEL-6 · Cerrar un día con citas confirmadas no avisa a nadie · frena abrir
- **Pasos:** Horario › Vacaciones › un día con una cita confirmada. Igual «Cerrar por hoy».
- **Se ve:** «Guardado». La cita sigue «Confirmada», la clienta no recibe nada, y llega a un local cerrado.
- **Debería:** «Tienes 1 cita ese día», con mover o cancelar.
- **Código:** `app/panel/acciones.ts:39-49,200-248`. Toda categoría con citas. Amplía CIT-3, que habla solo de pendientes.
- **Comprobación:** vacaciones, visto 2 veces en dos negocios; «Cerrar por hoy», 1 vez. El revisor lo pondría «se nota».

### BEL-7 · Quien se da de alta con su categoría apagada pierde sus servicios · frena abrir si se publica antes de encender
- **Pasos:** publicar un negocio con servicios mientras la categoría está apagada.
- **Se ve:** el alta dice que quedan en su página; ni la ficha ni el panel los enseñan, y encender la categoría no los trae.
- **Código:** `app/(app)/publica/acciones.ts:216-217`; `app/admin/acciones-catalogo.ts:555`. Alcanza a las demás categorías apagadas. Con Belleza ya encendida, el alta publicó bien.
- **Comprobación:** visto 2 veces; encender no los pasa, por lectura.

## Se nota

### BEL-8 · Free: solo se ven 4 servicios y los demás no se pueden ver ni reservar desde la ficha · se nota (alta)
- **Se ve:** 4 de 6, sin «Ver todos». El alta promete 5.
- **Código:** `app/(app)/n/[id]/Servicios.tsx:151`; `Ficha.tsx:604-605`. Por lectura, el mismo corte está en `Oficios.tsx:175`, `Salud.tsx:73` y `Mercado.tsx:91`. `LAUNCH-CHECKLIST.md:65` dice lo contrario y está viejo.
- **Comprobación:** visto en teléfono y computadora.

### BEL-9 · «No llegó» sin depósito: la clienta no puede pedir ayuda · se nota (alta)
- **Se ve:** «La ayuda se pide cuando la cita ya pasó», y ya pasó. `docs/ayuda/tu-cita.md:36` promete esa ayuda.
- **Código:** `lib/ayuda-cita.ts:185,237-240`. «Algo no salió bien» de una cita cancelada lleva al mismo muro (`lib/compa/hoja.ts:101-111`).
- **Comprobación:** visto 2 veces.

### BEL-10 · «No llegó» se marca con un toque, sin confirmar ni deshacer · se nota
- **Código:** `app/panel/Citas.tsx:346-348`. «No había nadie» (`:266`) también, por lectura.
- **Comprobación:** visto 2 veces.

### BEL-11 · Colas: el caso de una cita no dice que quedó en «No llegó», ni su hora, ni que la clienta avisó que iba tarde · se nota
- Las respuestas preparadas hablan de un servicio ya hecho. En Transacciones esa cita sale «TERMINADO». EVT-18 es lo mismo en boletos.
- **Código:** `app/admin/Colas.tsx:380-410`; `lib/admin-tx.ts:27-29`.
- **Comprobación:** visto 1 vez, más el código.

### BEL-12 · «Terminada» se apaga sin decir por qué · se nota
- Con un precio final menor de lo permitido, el botón queda gris; el texto que lo explica solo vive en el servidor.
- **Código:** `app/panel/Citas.tsx:352-363`; `lib/cita-cierre.ts:52-57`.
- **Comprobación:** visto 2 veces.

### BEL-13 · Con la cita ya en atención, la clienta sigue viendo «Cita confirmada», «Voy tarde» y «Cambiar hora» · se nota
- **Código:** `app/(app)/cita/[num]/Estado.tsx:119-131,257-262`.
- **Comprobación:** visto 2 veces, ES y EN.

### BEL-14 · Entrar a mitad de la reserva borra lo elegido · se nota
- Se pierden hora, para quién, nota y respuestas; quedan servicio, extras y persona. Pasa al enviar y, por lectura, al subir foto, elegir tarjeta y «Avísame».
- **Código:** `Booking.tsx:154,184,209,268`.
- **Comprobación:** visto 2 veces.

### BEL-15 · «Atrás» del teléfono en el paso 2 o 3 sale de la reserva y borra todo · se nota
- **Código:** `Booking.tsx:59,376`. Clase de CAT-10; por lectura, 9 pantallas más con pasos.
- **Comprobación:** visto 2 veces.

### BEL-16 · Falta la foto obligatoria y el teléfono no lo dice · se nota
- «Continuar» queda gris; en computadora sí se explica. Igual, por lectura, con el nombre, la edad del niño y la casilla de mayor de edad.
- **Código:** `Booking.tsx:204,320,392`.
- **Comprobación:** visto 1 vez, más el código.

### BEL-17 · «Abre mañana» no mira feriados ni vacaciones · se nota
- Con Navidad cerrada: «abre mañana 10 AM» y «Mañana abres normal». Todas las categorías.
- **Código:** `lib/tarjeta.ts:24-48`; `lib/ficha.ts:237-253`; `app/panel/Panel.tsx:596,634`.
- **Comprobación:** visto en 3 pantallas.

### BEL-18 · Dos aparatos guardan las reglas de citas y el viejo pisa al nuevo sin avisar · se nota
- **Código:** `app/panel/Servicios.tsx:471`; `app/panel/acciones-servicios.ts:241-252`.
- **Comprobación:** visto 2 veces.

### BEL-19 · Citas en línea apagadas: la ficha no lo explica o se contradice · se nota
- Free en teléfono: no hay texto y tocar un servicio no hace nada. Computadora: «PRÓXIMA HORA» junto a «Por ahora no toma citas en línea». La ficha Pro sí lo dice, pero sus filas siguen pareciendo botones (por lectura).
- **Código:** `Ficha.tsx:604,700`; `app/(app)/n/[id]/Servicios.tsx:138,155-180,371`; `FichaNueva.tsx:341`.
- **Comprobación:** teléfono 2 veces, computadora 1.

### BEL-20 · Negocio a domicilio: la ficha esconde el horario y la zona · se nota
- **Código:** `FichaNueva.tsx:216,230,691`; `lib/ficha.ts:174`.
- **Comprobación:** visto 2 veces.

### BEL-21 · «Cambiar» no explica por qué no se puede · se nota
- Con el servicio oculto o quitado, manda a la ficha sin decir nada. Con Citas en pausa, igual (visto 1 vez).
- **Código:** `lib/visible-publico.ts:87`; `app/(app)/n/[id]/cita/page.tsx:30-31`.
- **Comprobación:** visto 2 veces.

### BEL-22 · Servicios repetidos al elegir dos especialidades · se nota
- «Tinte completo» se marca en las dos listas y sale dos veces, con precios que pueden diferir.
- **Código:** `lib/onb/alta-catalogo.ts:78-82`.
- **Comprobación:** visto en alta, panel, ficha y hoja de reservar.

### BEL-23 · Al reservar un tatuaje salen los extras de perforación · se nota
- Se ofrecen todos los extras del negocio, sin mirar la especialidad.
- **Código:** `lib/citas.ts:148`; `app/(app)/n/[id]/Servicios.tsx:243`.
- **Comprobación:** visto 1 vez, más el código.

### BEL-24 · «Avísame si se libera» casi no se alcanza, y sale en días cerrados · se nota
- El día lleno no se puede tocar. Si el día se cierra mientras se reserva, ofrece avisar de una hora que no va a existir.
- **Código:** `lib/citas.ts:302-304`; `Booking.tsx:260-272`.
- **Comprobación:** visto 2 veces cada parte.

### BEL-25 · El mapa pierde filtros y dice «TUS FILTROS» · se nota
- **Código:** `app/(app)/c/[slug]/CategoriaVista.tsx:254`; `mapa/page.tsx:28-35`. Se pierden los grupos con parámetro propio («Para quién», «Servicio»), y al volver tampoco están.
- **Comprobación:** visto 2 veces.

### BEL-26 · Al negocio no le avisan cuando el equipo le oculta un servicio, le pausa Citas o le quita a una persona · se nota
- El motivo está en su panel, si entra.
- **Código:** `app/admin/acciones-negocios.ts:279-292,340-357,534-549`.
- **Comprobación:** servicio, en la base; los otros dos, por lectura.

### BEL-27 · Equipo promete a quien renta silla una agenda que no existe · se nota
- «Su agenda es suya y la maneja en su página». La carencia es C1; el texto falso no estaba escrito.
- **Código:** `app/panel/Equipo.tsx:158`.
- **Comprobación:** visto 2 veces.

### BEL-28 · Dos filtros de niños con cifras distintas · se nota
- «Para quién · Niños 7» y «Atiende niños 4» leen datos distintos.
- **Código:** `lib/categoria-vista.ts:95-97`.
- **Comprobación:** visto 1 vez, más el código.

## Menor

- **BEL-29** · Al pedir un cambio con la cita cerca, dice «tiene 2 h para contestar» y el plazo real es menor. `Booking.tsx:201`; `lib/citas.ts:388-390,429-431`. Visto 1 vez.
- **BEL-30** · La misma clienta puede pedir tres citas a la misma hora en tres negocios, sin aviso. Bastaría avisar. `lib/citas.ts:385`. Visto 1 vez.
- **BEL-31** · Servicio gratis: «PON EL PRECIO» en el panel (`lib/onb/alta-catalogo.ts:254`) y «$0» en la hoja de reservar Pro (`FichaNueva.tsx:763,824,871`). Visto 2 veces.
- **BEL-32** · «LO HACEN 0 DE 3» cuando lo hacen todos. `app/panel/Servicios.tsx:119`. Visto 2 veces.
- **BEL-33** · Una cita se llama «Pedido #C-…» en la ficha. `app/(app)/n/[id]/Resenas.tsx:345`. Visto en ES y EN.
- **BEL-34** · El alta dice «En To'Latino desde d 2026». `publica/vista.ts:34,43`. Todas las categorías. Visto 2 veces.
- **BEL-35** · En inglés quedan en español las subcategorías (`lib/resenas.ts:344`, `lib/mi-cuenta.ts:192`) y una fecha del alta (`publica/acciones.ts:152,212`). Los textos «Desde $18» y «SOLO CITA» de las tarjetas vienen de la semilla.
- **BEL-36** · Plurales: «1 ABIERTOS», «1 PRÓXIMAS».
- **BEL-37** · Super Admin llama «plato» a un servicio, y el historial enseña `menu.plato.ocultar`. `app/admin/acciones-negocios.ts:344-354`; `N360.tsx:202`.
- **BEL-38** · Servicio oculto por el equipo: el interruptor sigue diciendo «Se ve en tu página», bajo el aviso que dice lo contrario. `app/panel/Servicios.tsx:395`. Visto 1 vez.
- **BEL-39** · «PRECIO EN LA BARBERÍA» en un salón. `app/panel/Servicios.tsx:369`.
- **BEL-40** · «gray hair» no lleva a tinte; «canas» sí.
- **BEL-41** · Cancelada sin depósito: tarjeta «DINERO» vacía. `Estado.tsx:206-240,397`. Visto 1 vez.
- **BEL-42** · «No llegó» antes de hora contesta «desde las 1 PM». `lib/ya-es-hora.ts:50`.
- **BEL-43** · Vacaciones pide la fecha escrita a mano, «AAAA-MM-DD». `app/panel/Panel.tsx:831`. Visto 1 vez, en computadora.

## Lo que pasó bien
Pedir, confirmar, proponer otra hora y aceptarla · dos personas a la misma hora: solo entra una · doble toque al cancelar y al agregar · sin señal
al enviar o guardar, y reintento sin duplicar · pestaña vieja con la hora tomada o el día cerrado · tatuaje 18+ · «No me atendieron» · cita que nadie marca:
se cierra sola y avisa a los dos · invitar y aceptar equipo · horario por persona · alta y retomarla a medias · reseñas · panel en inglés sin
textos sueltos ni desbordes.

## Las cuatro listas
1. **Frena abrir:** BEL-1 a BEL-7.
2. **Se nota:** BEL-8 a BEL-28.
3. **Menor:** BEL-29 a BEL-43.
4. **No se probó:** la cola de licencias de Belleza · confirmar el interruptor desde Super Admin (se encendió por la base) · fila sin cita (no
   existe) · alta de una silla rentada desde cero · días libres de una persona suelta (no existe, B-3) · tope de 10 citas de Free en pantalla · archivo del calendario · aparatos reales (todo fue en navegador, con tamaño de teléfono) · cambiar de idioma a mitad de una reserva.

## Cierre de la parte de Niños y Deporte (24 dic)
- **Hecho:** BEL-7 (ya venía en la base), BEL-8 (decisión KL), BEL-22, BEL-34 (ya venía), BEL-35, P6 («Vendido hoy»), P7 (la comisión baja con lo devuelto) y S-106. Migraciones 1207 y 1208.
- **A LAUNCH, sin empezar:** BEL-11, 17, 18, 19, 20, 25, 26, 28, 31, 32, 33, 36, 37, 38, 39, 40 y 43.
- **De Servicios:** BEL-1 a 6, 9 y 10; sus demás menores van a LAUNCH por Revisión.
- **Falta:** repetir esta revisión cuando el cierre de Belleza esté unido. Niños y Deporte siguen guardadas (JV); su relevo está en `ninos-completa.md`.
