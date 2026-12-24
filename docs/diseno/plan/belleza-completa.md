# Belleza, completa: qué falta, qué está mal y en qué orden se arregla

> Plan del 23 dic 2026 (carril Servicios). Misma forma que `hogar-completa.md`. Cómo leerlo: **[V]** lo vi en la pantalla (teléfono, español, base local con Belleza encendida solo ahí) · **[L]** lo leí en el código.
> Belleza sigue **apagada** hasta el cierre (B-10) y el OK del fundador. Lo revisó otro modelo contra el código (13 hallazgos, todos dentro). Rutas desde `apps/web/`.

## En corto
Lo de reservar **funciona**: elegí un fade con Kelvin, sábado 10:30, dejé $5 de depósito y la cita quedó confirmada al instante, con su tarjeta, su dirección y su regla de cancelación [V]. El catálogo está: 9 familias,
396 sugeridos, edad mínima y controles (S-1, S-1b).
Lo que falta es **el salón por dentro**: quien renta una silla no tiene dónde ver sus citas, el dueño no tiene agenda del día ni puede apuntar la cita que le piden por teléfono, no hay fila para quien llega sin cita, no hay ficha
de la clienta con su fórmula de tinte y no se pueden pedir dos servicios juntos. Son 11 mandatos, **64 a 81 horas y cerca del 168 % de los tokens de una semana**. El primero (B-0) no toca citas ni dinero y arranca ya.

**Lo que Belleza hereda y no rehace** (Auto y Hogar, `citas-dinero-salidas.md`): depósito que se retiene y se cobra al confirmar, proponer otra hora y contestarla en 24 h, mover, cancelar y pasar la cita,
«no me atendieron», «Pedirlo otra vez» y el plazo según el horario del negocio. Cada mandato repite sus pruebas en Belleza; si una regla no le queda bien, se cambia allá, no se copia.
**Lo que todavía no hereda:** «lo que sobra del depósito vuelve» (DS) vale solo en Auto y Hogar; en Belleza el precio final no puede bajar del depósito. Entra en B-1 (pregunta 9).

## 1. Lo que está mal hoy (va primero)

### Dinero
| | Qué pasa | Dónde | Entra |
|---|---|---|---|
| D1 | En Belleza no se puede invitar a alguien que **renta su silla**: la invitación siempre crea un empleado. Con «Rentan silla», el depósito de esa persona va a la cuenta del dueño y pedirle la suya contesta «Esa silla no es rentada». La única vía es que la persona lo diga en su propia alta [L] | `app/panel/acciones-equipo.ts:20,56` · `lib/citas.ts:116` · `lib/sillas.ts:26` | B-1 |
| D2 | Si el negocio sube el precio o el depósito mientras la clienta reserva, se le retiene el monto nuevo sin decirle: el servidor solo compara si algo dejó de ser gratis [L] | `lib/citas.ts:363,399` | B-1 |
| D3 | El dueño puede pedir depósito de $0, 5, 10, 20 o 50; una silla, de $0, 5, 10 o 15. Es fijo: un tinte de $180 y un fleco de $10 piden lo mismo [V, L] | `app/panel/acciones-servicios.ts:223,243` | B-1 |
| D4 | Al cerrar un servicio «desde», el negocio escribe el precio final sin que la clienta lo acepte; uno de precio fijo no se puede corregir ni para bajarlo [L] | `lib/cita-cierre.ts` | B-6 |
| D5 | El resto de la cuenta se paga siempre en el local, y el panel solo lo anota. No hay propina [L] | `lib/cita-cierre.ts` | B-6 |

### Callejones sin salida
| | Qué pasa | Entra |
|---|---|---|
| C1 | **Quien renta una silla no puede ver ni contestar sus citas.** Entré como Kelvin, que recibe citas y cobra depósitos: su cuenta no lo lleva a ellas [V], y el aviso de cita nueva le llega al dueño [L]. Las partes del panel existen, pero el dueño no tiene dónde repartirlas (lo dice la propia ayuda) | B-2 |
| C2 | En el alta escogí «Rentan su silla» y 4 sillas: el negocio nació como **«Empleados», con una sola persona** y sin avisar [V]. La respuesta queda en el borrador del alta y no se aplica | «A comisión», B-0; sillas, B-1 |
| C3 | El dueño puede cerrar el local un día o cambiarle las horas, pero no bloquear una hora ni un día **a una persona**, ni apuntar una cita pedida por teléfono: la app sigue vendiendo esa hora [L] | B-3 |
| C4 | Solo se reserva con **14 días** de anticipación (`lib/citas.ts:43`): una novia o una quinceañera no cabe | B-4 |
| C5 | Una silla rentada queda atada al horario del local, aunque diga «cada quien con su agenda» (`acciones-equipo.ts:166`) [L] | B-2 |
| C6 | «Para un niño» sale solo si el nombre del servicio lo dice (o es «primer corte»), y hasta los 12 años: un adolescente no se puede declarar [L] | B-4 |

### Promesas que nadie cumple
«Tus 4 sillas, cada una con su agenda» al publicar (C2) [V] · «A cada uno le toca su porcentaje» y «Tú cobras la renta»: se guardan los números y nada los calcula ni los cobra (`app/panel/Servicios.tsx:38`) [L] · «Toda reservación queda
confirmada solo cuando el negocio responde», justo encima de una cita confirmada al instante [V] · «Avísame si se libera una hora»: no avisa cuando la hora se libera porque alguien **movió** su cita [L] · «Desde $20» en la tarjeta de salones
cuya página no tiene ningún servicio [V] · «Sin cita» no dice cuánta espera hay [V] · «Tú ves sus citas pero no las cambias» (con sillas, el dueño sí las decide; el texto se corrige en B-0) [L] · la ayuda de la silla dice que el dueño pone sus precios y el panel dice que los pone cada barbero.
Y lo que suena mal: «Barberos» y «precio según el barbero» en cualquier negocio de Belleza (`Servicios.tsx:77`) · el alta enciende Tienda y no hay editor para ella · la silla sin número sale «SILLA —» [V] · buscar **«me quiero tapar las canas»
devuelve un techador** [V].

## 2. Pantalla por pantalla

### Cliente
| | Existe | A medias | Falta |
|---|---|---|---|
| Categoría y buscador | familias, filtros, mapa [V] | «Sin cita» viene del alta y no cambia | palabras de la calle: canas, uñas acrílicas, trenzas de niña |
| Página del negocio | servicios por precio y por persona, equipo, próxima hora [V] | reseñas por persona solo en silla rentada | trabajos por persona, antes y después |
| Reservar | persona o «cualquiera», opciones, extras, hasta 3 fotos, preguntas, edad, otra persona [V, L] | un solo servicio con extras; 14 días | varios servicios, dos personas a la vez, repetir cada tantas semanas |
| Pago | depósito, regla dicha antes de pagar [V] | mismo depósito para todo | resto y propina con tarjeta |
| Su cita | calendario, cómo llegar, voy tarde, cambiar, cancelar, ayuda [V] | «Avísame» es un aviso, no una lista de espera | — |
| Sin cita | la etiqueta [V] | | fila: cuántos hay, cuánto se espera, apuntarse desde casa |
| Mi cuenta | próximas y pasadas, «Volver a reservar» [V, L] | el repetir está dentro de la cita | su persona favorita, sus paquetes, su recibo |
| Avisos | 24 h y 2 h antes [V] | solo en Avisos (correo y SMS esperan a sus proveedores) | «ya te toca» según lo que se hizo |

### Negocio
| | Existe | A medias | Falta |
|---|---|---|---|
| Alta | sugeridos por subcategoría, sin precio [V] | equipo y sillas (C2) | invitar a su gente ahí mismo |
| Servicios | precio, desde, duración, opciones, extras, quién lo hace [V, L] | una foto; limpieza de hasta 15 min | tiempo de proceso (el tinte actúa solo 40 min), depósito por servicio, sus preguntas |
| Agenda | lista de citas y su detalle, pasar, mover, proponer; días especiales y vacaciones del local [V, L] | sin día ni semana por persona | cita a mano, bloquear, días libres, fila |
| Equipo | invitar, quitar, horario por persona [L] | silla rentada (D1, C5) | partes del panel, su propia vista, comisión calculada |
| Clientas | lista de citas [V] | | ficha: notas, fórmula, alergias, historial, faltas, bloquear |
| Cobro | precio final y cómo pagó [L] | solo se anota | tarjeta por el resto, propina, cierre del día por persona |
| Vender más | cupones y novedades (de todos) | | paquetes, horas flojas, avisar a quien no vuelve, Tienda |
| Licencias | subir y verificar [L] | reglas por estado sin cargar | la de cada persona a la vista |

### Super Admin
**Existe** [V]: Pausar Servicios, Citas o Equipo; ocultar un servicio con motivo; quitar a una persona; citas en Transacciones con depósito y comisión; casos de ayuda; faltas en Analítica; cola de licencias.
**A medias:** la lista de servicios muestra el precio del local, no el de cada silla [V].
**Falta:** cómo trabaja el negocio (empleados, comisión, sillas), su regla de citas y el depósito de cada silla; montos y topes de depósito configurables (hoy están en el código); edad mínima y preguntas por subcategoría; fila, paquetes
y clientas bloqueadas cuando existan; cuentas de cobro de las sillas que faltan por terminar.

**No recorrido:** computadora, inglés, plan Gratis, cambiar y cancelar en Belleza después de lo de Auto, página de una silla, servicio con edad mínima, y los avisos por correo y SMS. Se recorren en el mandato que toca cada uno y en B-10.

## 3. Contra las grandes
| De quién | Qué se toma | Dónde va |
|---|---|---|
| Fresha | [tiempo de proceso, bloqueado o extra por servicio](https://www.fresha.com/help-center/knowledge-base/calendar/576-create-and-manage-blocked-time-in-your-calendar) | B-3, B-4 |
| Fresha | [citas en grupo, hasta 6 personas en línea](https://www.fresha.com/help-center/knowledge-base/calendar/262-create-and-manage-group-appointments); nosotros empezamos con 2 a 4 | B-4 |
| Fresha | [depósito fijo o en porcentaje, y cargo por falta a la tarjeta guardada](https://www.fresha.com/help-center/knowledge-base/payments/615-set-up-payment-policies) | B-1, B-6 |
| Fresha | [formularios y prueba de alergia por servicio, en la ficha](https://www.fresha.com/for-business/features) | B-5 |
| Fresha | [paquetes que se pagan antes y se van usando](https://www.fresha.com/help-center/knowledge-base/memberships-packages-and-gift-cards/100670-packages-overview) | B-8 |
| Booksy | [varios servicios en una sola cita](https://support.booksy.com/hc/en-us/articles/16538245194002-What-are-Combo-Services-and-why-should-I-use-them) | B-4 |
| Booksy | [lista de espera por día o rango; avisa y la clienta confirma, sin apartar](https://support.booksy.com/hc/en-gb/articles/16463469277714-How-does-the-waitlist-work) | B-4 |
| Booksy | [cita que se repite, una o toda la serie](https://biz.booksy.com/blog/creating-a-recurring-booking-is-easy-with-booksy). Allá solo la pone el negocio; aquí también la clienta | B-4 |
| Booksy | [clientas de confianza sin depósito, y perdonar el cargo](https://biz.booksy.com/features/no-show-protection) | B-5, B-6 |

Páginas leídas por el buscador; no se abrieron todas enteras, y para la fila sin cita no encontré todavía una fuente: B-3 la busca antes de diseñar (BU). Al terminar seguirá faltando frente a ellas: caja con lector de tarjetas, nómina,
inventario por sucursal, membresía mensual y tarjetas de regalo. Lo que tendremos y ellas no juntan: español primero, precio y regla dichos antes de pagar, y el salón junto a la comida, el barrio y los eventos de su ciudad.

## 4. Los casos que salen mal, y qué pasará
| Caso | Qué pasará |
|---|---|
| Sube el precio mientras reserva | se para, enseña el nuevo y pide confirmar; nunca se retiene más de lo visto |
| El tinte sale más caro en la silla | el negocio propone el total antes de empezar y la clienta lo acepta en la app (B-6), también si el precio era «desde»; si dice que no, se cancela y vuelve su depósito. Bajar el precio no pide permiso |
| Se enferma el barbero | como en Auto y Hogar: la cita pasa a otra persona y se le avisa quién la atiende; si no quiere, cancela sin costo. Una silla rentada con depósito no se pasa: se cancela y vuelve todo |
| Quien renta la silla se va del local | no sale del equipo hasta resolver sus citas futuras (B-2): cada una se devuelve completa desde su cuenta, y la clienta puede reservar con otra persona. Lo de citas ya hechas es suyo. Lo mismo si pasa de rentar a empleado |
| Renta la silla y no conectó su cuenta | no pide depósito; nunca va a la cuenta del local |
| Cambia de «empleados» a «sillas» con citas vivas | las ya hechas conservan su precio, su depósito y su cuenta; el cambio vale para las nuevas |
| No llega | se marca **pasada la tolerancia que se le dijo**, no antes; puede contestar; se queda solo el depósito dicho |
| Llega 20 min tarde | el negocio atiende o mueve; si acorta el servicio, baja el precio (B-6) |
| Nadie la atiende | la salida de Auto y Hogar: cancela y vuelve todo |
| Dos piden la última hora | entra una; la otra ve otras horas sin perder lo escrito |
| Cita por teléfono y otra en línea a la misma hora | el mismo candado: entra una |
| Apuntada en la fila y no aparece | se le avisa al acercarse su turno; pasa al final una vez y luego sale; sin cargo |
| Dos personas y una cancela | cada una es su cita, con su depósito; la otra sigue |
| Serie cada 3 semanas y el negocio cierra ese día | esa fecha se avisa y se mueve o se salta; las demás siguen; nada se cobra por adelantado |
| Alergia declarada o prueba de alergia pendiente | el negocio la ve antes de aceptar; sin la prueba vigente no se confirma el servicio que la pide |
| «Me quemó», «me dio reacción» | caso directo al equipo con 911 si es grave; no se cierra con dinero solo |
| No le gustó cómo quedó | retoque gratis en el plazo que el negocio escribió; si no, el caso de ayuda de siempre |
| Menor sin adulto | servicio con edad mínima: no se reserva; los demás, los reserva un adulto con el nombre y la edad; de 13 a 17 llega en B-4 |
| La clienta acosa o incomoda | quien la atiende la bloquea para **sus** citas; el dueño, para todo el local. No se le dice quién fue |
| Permiso vencido | deja de recibir (DH); a quien ya tiene cita se le avisa |
| El salón cierra con paquetes sin usar | vuelve lo no usado; hasta que eso esté probado, no se venden (B-8) |

## 5. Las reglas que se fijan antes de construir
**Por estado, siempre dato.** Rige DH: solo lo marcado «permiso» exige el permiso verificado; lo demás se ve «declarada» o «sin declarar». Un estado sin regla deja apagado lo regulado. Siguen apagadas las cinco subcategorías de abogado (22, 31, 33, 36 y 40),
la 35 hasta tener su permiso, y barbero a domicilio.

**Dinero.** El monto que se retiene es el que la clienta vio. El depósito de quien renta la silla va a su cuenta o no se pide. La comisión es la de citas, sobre lo que pasa por la app; la propina va entera, sin comisión nuestra (como se
aprobó para Hogar). El resto, la propina y el cargo por falta de una silla rentada van a **su** cuenta o no se cobran por la app; la propina a un empleado entra a la del local y queda anotado de quién es. Quien cobró paga
su devolución y su disputa. El cargo por falta lleva la comisión de citas y descuenta el depósito ya cobrado. Los paquetes los vende el local; una silla, solo con su cuenta. To'Latino **no cobra la renta de la silla ni paga comisiones**: B-6 las calcula y las enseña, y el dueño las paga por fuera. Todo monto y tope sale de Configuración. Cada pieza de dinero nace con guardián y su «al revés».

**Quién ve qué.** El dueño ve la agenda de todo el local y decide la de sus empleados. En una silla rentada **decide solo quien la renta**: contestar, mover, cancelar, cerrar, «no llegó», precio, depósito y horario;
los avisos le llegan a esa persona. De esas citas el dueño ve hora, servicio y nombre, no montos, teléfono, notas, fotos ni salud, y tampoco en Transacciones, exportar, avisos o El Compa. Un empleado ve lo suyo, y lo de los demás solo si el dueño se lo da.
El equipo de To'Latino ve lo que su permiso le da, y queda en la auditoría. La regla vive en el
servidor y en cada consulta, y **se construye antes que la pantalla que reparte los accesos**.

**La ficha de la clienta** es de quien la atiende: la de una silla se va con esa persona; la de un empleado se queda en el local. De quien se apunta por teléfono o en la fila sin tener cuenta se guarda nombre y teléfono, solo para esa cita, con plazo de
borrado en Configuración.

**Datos de salud.** Alergias, embarazo y medicinas tienen el mismo trato que la nota de Doctores: solo quien atiende, nunca en avisos ni en listas, el dueño incluido si no la atiende, con plazo de borrado en Configuración y dentro del borrado de cuenta. Por un menor contesta su adulto. La nota interna del salón no se
muestra a la clienta, pero sale si pide sus datos. Antes de encender se revisa cómo se declara en la privacidad y en las tiendas de apps.

**Fotos.** Una foto de una clienta en el portafolio lleva su permiso, y se quita cuando lo pide. De menores no se publica ninguna; la de referencia al reservar («quiero este corte») se pide sin la cara del niño, es privada y se borra con el plazo de las demás.

**Gratis y Pro.** Sin cambios: Gratis tiene su página y 10 citas en línea al mes; Pro, el equipo, la agenda completa, la ficha de clientas y los paquetes. Las citas a mano no gastan el cupo.

## 6. Los mandatos, en orden (en serie, CF)
| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **B-0** | Lo que se arregla ya (sin citas ni dinero) | el alta aplica «A comisión» y no promete sillas que no hay; textos para cualquier oficio, y comisión y renta dicen que se pagan por fuera; «Mis citas» dice la verdad; el buscador entiende las palabras de la calle; negocios de ejemplo con servicios; el Super Admin ve equipo, regla de citas y edad mínima | 5 a 6 | 12 |
| **B-1** | Cuentas claras | D1, D2, D3 y «lo que sobra vuelve»: invitar a quien renta, su cuenta, el monto visto es el cobrado, depósito por servicio en dólares o porcentaje con tope; avisar también cuando una hora se libera al moverse | 3 a 4 | 8 |
| **B-2** | El equipo entra | quién ve qué (primero la regla, después la pantalla); partes del panel; «Mi silla» en su teléfono: citas, precio, horario, días libres, cuenta; licencia por persona | 7 a 9 | 18 |
| **B-3** | La agenda del local | día y semana por persona; cita a mano; bloquear y días libres; fila para quien llega sin cita, con su espera a la vista | 8 a 10 | 20 |
| **B-4** | Reservar completo | varios servicios en una cita, tiempo de proceso, hasta 6 meses, 2 a 4 personas, adolescentes, repetir cada tantas semanas, lista de espera | 9 a 11 | 23 |
| **B-5** | La clienta | ficha con historial, notas y fórmula; datos de salud con su trato; prueba de alergia; clienta de confianza; bloquear | 6 a 7 | 15 |
| **B-6** | Cobrar al terminar | D4 y D5: total aceptado, acortar un servicio, resto y propina con tarjeta, recibo, cargo por falta si el negocio lo activa, cierre del día y cuenta por persona | 6 a 8 | 17 |
| **B-7** | La vitrina | trabajos por persona con permiso, antes y después, reseña por persona, persona favorita, «ya te toca» | 5 a 6 | 12 |
| **B-8** | Paquetes de sesiones (S-9, DL) | pagar antes y usar; saldo por libro, devolución de lo no usado, regla por estado; horas flojas con descuento | 6 a 8 | 17 |
| **B-9** | Tienda del salón (S-5) | los productos de Belleza con el editor y el apartado que ya existen | 3 a 4 | 9 |
| **B-10** | Cierre | las 9 familias de punta a punta, a domicilio con zona (S-7), Gratis, computadora, inglés leído por alguien nativo, ayuda ES/EN, comparación final y capturas | 6 a 8 | 17 |

**Total: 64 a 81 horas y cerca del 168 % de los tokens de una semana.** Es una estimación hecha por parecido con Hogar, no una medida. Lo mínimo para encender con honestidad es **B-0 a B-3, B-5 y B-10** (35 a 44 horas, cerca del 90 %); B-4, B-6, B-7, B-8 y B-9 podrían entrar
después, con sus límites a la vista: 14 días de anticipación, un servicio por cita, sin adolescentes y el resto en el local (y D4 tendría que entrar en B-1). La recomendación sigue siendo hacerlos todos, como se decidió.

**Qué espera a quién.** B-0 arranca ya. B-1, B-4 y B-6 tocan `lib/citas*.ts` o `lib/cobro/`: esperan a que Auto cierre lo suyo. B-3 espera el refresco del panel que construye Productos. B-9 usa su motor de Tiendas. Datos y permisos (B-2, B-5) y todo el
dinero los escribe un modelo y los revisa otro, en una ronda de dos miradas.

**Ayuda de El Compa.** Se reescriben `silla-propia.md` (hoy contradice al panel), `servicios-citas.md`, `pedir-cita.md` y `panel-equipo-acceso-por-parte.md`; nacen «Tu agenda del día», «La fila», «La ficha de tu clienta» y «Paquetes». Cada una con
el mandato que cambia lo que dice, en ES/EN.

## 7. Pendiente de antes, y dónde entra
De LAUNCH, «Belleza por subcategoría»: motor de permisos para los 13 sugeridos y lista del abogado (63) → no se construye aquí, llega como dato · datos de salud → B-5 · edad mínima en el Super Admin → B-0 (ver) y B-10 (cambiar) · si basta con que la clienta
declare su edad → pregunta 6 · lectura del inglés → B-10. «Sin cita» sin control del negocio (C-018) → B-3. De `carril-servicios.md`: S-5 → B-9, S-7 → B-10, S-9 → B-8, S-11 (documentos) → B-5; S-6 (pedir a hasta 3) espera al registro común de Hogar H-2;
«No llegó» con la tolerancia → se comprueba en B-1 sobre lo que ya sirvió Auto.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Quien renta una silla maneja lo suyo desde su teléfono, y el dueño no ve cuánto cobra? | **Sí.** Es su negocio dentro del local: decide sus citas; el dueño ve la agenda, no el dinero ni los datos de la clienta |
| 2 | ¿To'Latino cobra la renta de la silla y reparte las comisiones? | **No al abrir.** La app hace la cuenta y el dueño paga por fuera; repartir sueldos y rentas pide contador y abogado |
| 3 | ¿Puede el salón cobrar a quien no llega, más allá del depósito? | Sí, si él lo activa: con tope, dicho antes de reservar y con tarjeta guardada (igual que en Hogar) |
| 4 | ¿Fila en vivo para quien llega sin cita? | Sí, gratis y sin depósito, en teléfono y en el local |
| 5 | ¿Con cuánta anticipación se reserva? | Hasta 6 meses; cada negocio puede poner menos |
| 6 | Para lo de mayores de edad, ¿basta con que la clienta lo declare? | Para reservar, sí; el negocio revisa la identificación en persona y lo marca |
| 7 | ¿Tarjetas de regalo y membresía mensual? | Después de abrir. Los paquetes de sesiones sí entran (ya aprobados) |
| 8 | ¿Se enciende Belleza al terminar todo o con lo mínimo? | **Todo**, como el resto; lo mínimo queda como salida si aprietan los tokens |
| 9 | ¿Lo que sobre del depósito vuelve también en Belleza, y todo aumento lo acepta la clienta antes? | **Sí a las dos**, igual que en Auto y Hogar |

## 9. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 9 familias probadas de punta a punta por quien reserva, por el dueño y **por quien renta una silla**, ninguna promesa sin quien la cumpla, y tu OK.
