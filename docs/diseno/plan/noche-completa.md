# Vida Nocturna, completa — plan del 23 dic (decisión DQ)

**Aprobado por el fundador el 23 dic (decisión GS).** Sale de **leer** el código (commit `204bd03`) y de un recorrido en pantalla el 23 dic, en local y con datos de ejemplo.
**[C]** = línea leída dos veces (por un ayudante y por quien escribe este plan). **[L]** = leída solo por el ayudante. **[visto]** = además, pasó en pantalla tal como se dice. Rutas desde `apps/web/`; `NR` = `lib/noche-reservas.ts`.
Las letras sueltas (BQ, CA, DE, DG, DH, DI, EB) son decisiones de `docs/DECISIONES.md`.

## En corto

- Noche tiene 25 subcategorías en 6 familias y 207 servicios sugeridos, aprobados y **sin cargar**. El camino central está entero en el código: «Esta noche», lista, mesa con depósito, respuesta, puerta, cierre a las 6 AM, reseña y ayuda.
- Lo que falla es lo de alrededor: la mesa por hora pierde su precio, quien no llegó se entera de que perdió el depósito solo si abre la app, no se puede pedir para dentro de tres semanas, y un karaoke ocupa la sala toda la noche aunque la rente una hora.
- Faltan dos cosas para poder abrir: el **interruptor por estado y ciudad** de mesas y VIP con depósito (DI; lo construye el carril País) y que se cumpla la **edad** de cada servicio.
- La app **no vende tragos, botellas, hookah ni cover** al abrir. BQ permite vender botellas a quien tenga licencia, y CA lo dejó para después de abrir: este plan no lo cambia.
- Se termina en ocho mandatos, en serie. La sala por hora usa la pieza de canchas de Deporte (De-3).

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | **Mesa por hora:** antes de enviar dice «$X/hora»; al enviar no se guarda el precio, y cliente y local leen «Sin mínimo». Nadie puede probar qué se ofreció [C] **[visto]** | `NR:186,256-259`; `app/(app)/n/[id]/noche/Reservar.tsx:50` |
| D2 | **Mesa que nadie marca:** a las 6 AM se cierra sola, el local se queda el depósito y el cliente lee «BUENA NOCHE · Tu depósito se descontó de tu cuenta», aunque no fuera [C] **[visto]** | `NR:516-523`; `app/(app)/noche/[num]/NocheEstado.tsx:67` |
| D3 | «No llegaron» y «Sin identificación» **no avisan al cliente** de que perdió el depósito [C] | `NR:444-451` |
| D4 | Al confirmar se dice «Depósito cobrado» sin mirar si el cobro salió [C] | `NR:317,384` |
| D5 | Si pides mesa para esta noche después de las 6 PM, al confirmarse ya pasó el plazo: no tienes ni un minuto para cancelar gratis [C] | `NR:40,343` |
| D6 | La hoja dice «Hoy se retiene el depósito» aunque el local no tenga cuenta de cobro y no se vaya a retener nada [L] | `app/(app)/n/[id]/Noche.tsx:44,162`; `NR:167` |
| D7 | Una mesa con mínimo no dice si el cover va aparte, ni que faltan impuesto y propina [L] **[visto]** | `NR:258-259`; `Reservar.tsx:50` |
| D8 | El botón dice «HOY PAGAS $X» y es una retención, no un pago [L] **[visto]** | `Reservar.tsx:146-147` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | **Solo hoy y seis noches más:** un cumpleaños en tres semanas no se puede pedir [C] **[visto]** | `NR:69,80-82` |
| S2 | **Tope de 10 personas** en pantalla, aunque la mesa diga «hasta 15» y el servidor la acepte (`NR:147`) [C] **[visto]** | `Reservar.tsx:36` |
| S3 | Una mesa ya confirmada para otra noche **no sale en Hoy**; se llega solo por el aviso, y ahí faltan la nota y el código [C] **[visto]** | `NR:594-598` |
| S4 | El local no puede cancelar ni avisar a la lista: el botón es solo de mesas [C] | `app/panel/NocheReservas.tsx:100`; `NR:404-408` |
| S5 | Se propone otra hora, nunca otra noche; confirmada, nadie cambia hora ni personas [L] | `NR:287,366-385` |
| S6 | **La ayuda abre cuando la noche ya terminó.** A las 11 PM, con tu mesa dada a otro, no hay a quién pedirle [C] **[visto]** | `NocheEstado.tsx:139` |
| S7 | Venció la otra hora sin respuesta y la pantalla dice «Cancelaste la reserva» [L] | `NR:507`; `NocheEstado.tsx:62` |
| S8 | DJ, promotor y salón: «Pedir fecha» solo abre un chat, sin fecha, horas, lugar ni precio que quede [C] **[visto]** | `Noche.tsx:66-67` |
| S9 | Un día cerrado especial se respeta al reservar, pero «Esta noche» sigue diciendo que abre, con su cover [L] | `lib/noche.ts:50-60`; `lib/noche-publico.ts:61-66` |
| S10 | El tope de la lista no suma al grupo que entra: se pasa hasta por 19 personas [L] | `NR:96,152` |
| S11 | Karaoke y billar «por hora» ocupan la sala la noche entera [L] | `NR:95,186` |
| S12 | La edad del servicio se guarda y nadie la exige en Noche. **Bloquea encender** [L] | `docs/LAUNCH-CHECKLIST.md:2441` |

### Promesas que nadie cumple
- «Si sube el cover de esa noche, te avisamos»: solo si la noche es **hoy** y sube el cover base; no si sube el «después de las 11» [C] (`NR:532-534`; `docs/ayuda/lista-y-mesa-de-noche.md:29`).
- «Te mandan el precio por escrito»: es un chat y nada lo guarda [L] (`Noche.tsx:259`).
- «El depósito se descuenta de tu cuenta»: el local no confirma en ningún lado que lo descontó [L].

**Textos de un solo estado:** la licencia que se reconoce es solo la de Pensilvania, «Verificada (PLCB)», la junta de licores de allá [C] (`lib/noche-publico.ts:59`; `Noche.tsx:219`): un local de otro estado no puede tener sello. La hora de Nueva York está fija en cinco sitios. «Después de» solo deja 11 PM con $5 o 12 AM con $10
(`app/panel/Noche.tsx:48-50`). El alta sugiere cubeta, botella y hookah, que la app no vende (`lib/onb/datos.ts:45,197`) [L].

**Lo que está bien y no se toca:** fila «ahora» que caduca a los 60 minutos; candado por mesa y noche; copia de lo ofrecido al enviar; si cancela el local vuelve todo; no se pide fecha de nacimiento ni foto de identificación; la puerta no ve teléfonos.

### Lo que añadió el recorrido (23 dic)
Las páginas públicas, en teléfono y computadora, español e inglés; los pasos para pedir, el alta y el panel, casi todo en teléfono y en español. En inglés, los textos de la app salen traducidos: en español queda solo lo que escribió el negocio. Ninguna decisión aprobada cambia.
- **El bar pone $10 de entrada en el alta y su página dice «Cover: Sin publicar · pregúntalo en la puerta».** Tampoco se guardan las mesas ni la lista. Va en **No-3**.
- D1: antes de enviar, «$10/hora»; después, «Sin mínimo» para el cliente y para el local.
- D2: una mesa que nadie marcó pasó a «BUENA NOCHE · Gracias por usar To’Latino». Se probó con una mesa **sin** depósito; con depósito, solo leído.
- S2: una mesa puesta para 15 deja elegir hasta 10.
- S3: la mesa confirmada para el sábado no sale en Hoy, y en su detalle no está el código.
- S6: con la mesa confirmada para esta noche no hay ningún enlace a la Ayuda; aparece cuando la noche ya terminó.
- Una mesa sin depósito dice «Cancelar antes de las 6 PM devuelve el depósito», y un salón de fiestas dice «El cover que ves es el que pagas en la puerta». Van en **No-1**.

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Esta noche | cover, fila, música, quién toca, edad | dice abierto un día cerrado (S9) | la semana entera |
| Ficha | precio, vestimenta, licencia | vestimenta no sale al reservar | programa de la semana, foto por zona o mesa |
| Lista | al instante, con código | tope de 10 | ocasión (cumpleaños) |
| Mesa y VIP | personas, llegada, depósito | sin zona ni qué incluye | mínimo + cover + impuesto + propina: el total esperado, en una sola cuenta |
| Sala o mesa de juego por hora | | | elegir hora, cuánto tiempo y tamaño |
| Pedir fecha (DJ, salón) | chat | | formulario y precio por escrito que se acepta |
| Mi noche | código, cancelar, otra hora | ayuda solo al final | ayuda esa noche, cambiar personas, cómo volver a casa |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | cover, lista | sugiere lo que no se vende | lo de su familia, licencia de su estado |
| Esta noche | cover, fila, música | «después de» con dos opciones | horas libres; repetir la semana |
| Hoy | por responder, mesas de hoy, lista | sin las otras noches (S3) | calendario de reservas; sonido y refresco |
| Mesas | tipo, personas, depósito | por tipo, sin nombre | zonas, y qué mesa se le dio a quién |
| Puerta | por nombre o código, con evento | sin evento, solo en el panel | (queda para después, decisión 6) |
| Cierre de la noche | | se cierra solo | «estas 3 mesas quedaron sin marcar» |

### Super Admin
Existe: colas «Mesas no respetadas» y «Sin identificación», pausa, transacciones, analítica y plazos. Falta: interruptor por estado y ciudad (DI), licencia por estado, regla de hora de cierre y de humo por estado, y lista de locales sin licencia declarada.

**No recorrido, y se prueba en su mandato:** D3 a D6 (con tarjeta y depósito cobrado), S4, S5, S7, S9 a S12, dos personas por la última mesa, el paso de medianoche y las colas del Super Admin. Tampoco los pasos para pedir ni el panel en inglés.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Discotech** | Dice que el mínimo no incluye impuesto, servicio ni propina, y que la mesa exacta se da al llegar ([mesas](https://app.discotech.me/los-angeles/no-vacancy/bottle-service)) | No-1, No-6 |
| **TablelistPro** | Tarjeta en garantía o depósito, y confirmar 48 horas antes ([sistema](https://www.tablelistpro.com/nightclub-reservation-software)) | No-2 |
| **DICE** | Si el evento se cancela, el dinero vuelve solo; lista de espera cuando se agota ([devolución](https://dicefm.zendesk.com/hc/articles/4409603669777-How-do-I-get-a-refund-)) | No-2; los boletos ya lo hacen |
| **OpenTable, para la hora** | Recurso con huecos y duración, como las mesas de restaurante que ya tenemos | No-5 |

Son páginas leídas por el buscador, no abiertas enteras; de OpenTable no se leyó página, se compara con lo ya construido en Mesas. Lo que seguirá faltando frente a ellas: plano del local en vivo, promotores con su enlace y comisión, mapa de «esta noche», y compra de botellas por adelantado (CA: después de abrir). Lo que
tendremos y ellas no juntan: el bar del barrio, el karaoke y la discoteca, en español, con el cover de verdad de esta noche.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Llegas y tu mesa se la dieron a otro | botón «No me dieron mi mesa», desde tu hora y hasta el cierre. El local tiene 10 minutos: «ya está sentado» o «no ha llegado» lo manda a Ayuda, **sin** devolución automática; si calla, vuelve todo y cuenta para la cola. Una vez por persona al mes; después, siempre a Ayuda. Si el local ya marcó «llegaron», va a Ayuda |
| No llegaste | se te avisa con el monto; el local se queda el depósito, como se dijo |
| Nadie marcó esa noche | al cerrar se pregunta a los dos, y hay 48 h: **los dos dicen que sí fue** o uno lo dice y el otro calla, el depósito es del local; **los dos dicen que no fue**, del local, como todo «no llegó»; **dicen cosas distintas**, Ayuda; **callan los dos**, vuelve al cliente (decisión 1) |
| Sin identificación | se avisa con el monto; tres en 30 noches, revisión del local |
| La mesa se pidió esta misma noche | 15 minutos para arrepentirse desde que confirman, y nunca después de la hora de llegada |
| Cambian el cover o la edad después de reservar | lo que ya mandaste **no sube**; se avisa sea la noche que sea. Si sube la edad y alguien de tu grupo ya no entra, cancelas gratis |
| El local cancela o la policía lo cierra | vuelve todo; aviso a mesas **y** lista |
| Cobraron distinto de lo dicho | la copia de lo ofrecido manda; foto de la cuenta y Ayuda |
| La sala se alarga | si está libre, se añade otra hora a la vista del cliente; si no, termina a su hora |
| El DJ no llega | la pieza de Fiestas: vuelve lo pagado en la app y se ofrecen otros |
| Alguien se siente inseguro | directo a To'Latino, como hoy, con el 911 primero; abierto **toda** la noche |
| Negocio suspendido | decisión DE: termina o devuelve |

## 5. Las reglas que se fijan antes de construir

### Alcohol, tabaco y edad
- To'Latino no cobra bebida, botella, hookah ni cover, ni los cuenta dentro del depósito. El depósito es por **guardar la mesa**. Todo mínimo dice «se paga en el local».
- **Pregunta al abogado que decide un detalle:** si descontar el depósito de una cuenta con bebida es cobrar alcohol por adelantado. Mientras no conteste, el depósito se descuenta solo de comida, cover y servicio, o el local lo devuelve; la mesa que solo consume bebida va sin depósito.
- Siguen con el abogado y apagados (DH): mesa VIP con botella y mesa con hookah, servicio VIP, salón de hookah, after-hours, noches temáticas y de damas, y el local completo por fecha. Ningún precio, lista ni entrada cambia por género.
- Edad del servicio: el servidor la exige con una casilla («tengo 21 o más») y la puerta mira el documento. Nunca se pide fecha de nacimiento ni foto.
- **Por estado, siempre dato (DG):** licencia y su registro, hora en que se deja de vender y de cerrar, humo en interiores, si un menor puede entrar y cuándo. Un estado sin regla: mesas gratis y lista sí; **nada cobrado por adelantado**, tampoco una sala por hora.
- Lo marcado «solo con licencia de licor vigente» se esconde solo cuando la licencia no está o vence.

### El interruptor (DI)
Por estado y ciudad, para todo cobro por adelantado de Noche: mesa, VIP y sala por hora. Apagarlo no corta nada: lo confirmado vive hasta el final; solo no se aceptan nuevas. Lo construye el carril **País** (los cinco interruptores, paquete E); aquí solo se conecta.

### Dinero
| | Cuándo se cobra | Comisión | Si cancela el cliente |
|---|---|---|---|
| Lista | nunca | 0 | gratis |
| Mesa hasta 6 días | se retiene al pedir y se cobra al confirmar, como hoy | la de hoy, 5 % + $1 | gratis hasta las 6 PM de esa noche, o 2 horas antes de llegar (valor de Configuración, como hoy) |
| Mesa a más de 6 días | igual: se retiene al pedir y se cobra al confirmar, porque el local contesta en una hora (decisión 2) | igual | gratis hasta 48 h antes, y vuelve todo |
| Sala o mesa de juego por hora | al confirmarse, el depósito o todo, según el local | igual | gratis hasta 24 h antes. No llegó: el local se queda como mucho una hora de precio; nadie marcó: la misma tabla de la mesa |
| DJ y salón | hoy, nada en la app. Con el sí a la decisión 5, el depósito de Fiestas | la de Fiestas | la suya |
| Promotor | nada: formulario y mensajes | 0 | — |

**Total esperado:** mínimo, cover por persona si va aparte, impuesto y propina del local, como «aproximado», con lo que ya pagaste restado. La regla federal del precio total cubre boletos desde el 12 de mayo de 2025
([Comisión Federal de Comercio](https://ftc.gov/business-guidance/resources/rule-unfair-or-deceptive-fees-frequently-asked-questions)); si cubre el cover y la mesa no lo resolvimos: al abogado, y la app se porta como si sí.

### Personas y datos
Se piden cuántos son, nunca nombres ni teléfonos de acompañantes. La nota y la ocasión se borran a los 30 días de la noche y el código de puerta al cancelar o cerrar. Dónde estuviste una noche es delicado: el aviso en pantalla bloqueada no dice el tipo de local. Entra en exportar y borrar la cuenta.

### Gratis y Pro
Como hoy: «Esta noche», lista y mesa sin depósito, gratis con el tope del mes; depósito, sala por hora y calendario, Pro. El tope nunca corta una noche ya confirmada.

## 6. Los mandatos, en orden (en serie, CF)

| | Mandato | Qué deja hecho | Horas | % tokens |
|---|---|---|---|---|
| **No-1** | Cuentas y avisos | **primero, Seguridad · S-39**; D1 a D8; las faltas de la sección 4; la noche sin marcar; total esperado; aviso de cover | 5 a 6 | 12 |
| **No-2** | Salidas | S1 a S7, S9, S10: más de siete noches, grupos grandes, mover, calendario de reservas, «descontado» marcado por el local, cancelar la lista, ayuda esa noche; sonido y refresco | 8 a 10 | 20 |
| **No-3** | Alta y catálogo | cargar los 207 menos lo apagado; familias y botón; S12, la edad; licencia y textos por estado, y lo que se esconde sin ella; reglas de cierre y humo; conectar el interruptor de País; lista de locales sin licencia; zonas horarias; quitar del alta lo que no se vende | 6 a 7 | 14 |
| **No-5** | Sala y mesa de juego por hora | S11 con la pieza de De-3: karaoke, billar, dardos, dominó; duración, tamaño, alargar | 4 a 5 | 10 |
| **No-6** | Mesas con nombre | zonas con foto, qué incluye, asignar mesa, ocasión; barra reservada | 5 a 6 | 12 |
| **No-7** | DJ, promotor y salón | S8 con el mismo motor y reglas de Fiestas (GO): fecha, horas, lugar, invitados, precio por escrito, depósito | 4 a 5 | 10 |
| **No-8** | La semana y volver a casa | programa por noche con artista, enlace a sus boletos, repetir la semana; «volver a casa» hacia Transporte | 3 a 4 | 8 |
| **No-9** | Cierre | alta por especialidad, triángulo, ayuda ES/EN, comparación final, las 6 familias, capturas en teléfono y computadora | 5 a 6 | 12 |

**Total: 40 a 49 horas y cerca del 98 % de los tokens de una semana.** El porcentaje es una estimación. No hay No-4: era el interruptor y lo hace País. No-5 va después de De-3; si Deporte no se ha construido, la pieza se hace aquí y suma unas 5 horas (12 %) que se quitan de allá.

**Comprobaciones que son una prueba cada una:** (1) dos por la última mesa, entra una; (2) el interruptor apagado no corta una mesa confirmada ni deja pedir otra; (3) una noche que cruza la medianoche cuenta para el día en que empezó, en cada zona horaria; (4) marcar «llegaron» y el cierre de las 6 AM a la vez terminan en
una sola cosa; (5) devolver dos veces no devuelve dos veces; (6) la mesa lejana se cobra una vez; (7) sin la casilla de edad, ningún camino del servidor acepta la reserva ni la lista; (8) nada de «abogado» se puede encender; (9) dos salas a la misma hora no se pisan.

**Guardianes que cambian, dicho antes:** `depositoNoche` fija hoy la regla de cancelar, y `coverNuncaEnLaApp` la de qué depósito se cobra. No-1, No-2 y No-5 los sustituyen por otros más estrictos con su «al revés» (cada plazo sale de la copia guardada; el cover sigue sin cobrarse). `alcoholNoSeVende` no cambia: la sala por hora
usa el tipo «mesa» con hora, sin tipo nuevo.

## 7. Pendiente de antes, y dónde entra
Licencia de licor y sus reglas (LAUNCH 177; pregunta A-40 al abogado) → el dato en No-3; la ley, el abogado · DI (LAUNCH 2423) → País; se conecta en No-3, **bloquea abrir** · edad (LAUNCH 2441) → No-3 · subcategorías de abogado sin forma de apagarlas enteras (LAUNCH 2449) → antes de cargar, en No-3 · depósitos si el negocio se fue (LAUNCH 2453) → «lo vivo»,
probado en No-1 · puerta sin evento (DA-19 en DESPUES-DE-ABRIR) → sigue para después de abrir · un evento de varios días no vende mesas: se queda así.

**Dudas del catálogo; rige lo más conservador hasta que alguien pida otra cosa:** el mínimo es opcional y se dice · los servicios para locales (DJ residente, promoción) los ven solo los negocios · DJ y local para fiestas se listan aquí y en Fiestas con **una** sola ficha · lo demás espera al abogado.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | Una mesa con depósito que nadie marcó: ¿de quién es el dinero? | **Se pregunta a los dos. Si uno dice que fue y el otro calla, es del local; si callan los dos 48 horas, vuelve al cliente** (como EB). Hoy se lo queda el local siempre |
| 2 | ¿Reservar con cuánta antelación? | **Hasta 90 días.** La que es a más de 6 días vuelve entera hasta 48 horas antes |
| 3 | ¿Tiempo para arrepentirse si pides la misma noche? | **15 minutos** desde que te confirman |
| 4 | Si al llegar no te dan la mesa, ¿devolución al momento? | **Sí,** si el local no contesta en 10 minutos; si lo niega, decide el equipo |
| 5 | DJ y salón: el catálogo aprobado los dejó sin dinero en la app. ¿Que cobren depósito con el motor de Fiestas? | **Sí, con el mismo motor y las mismas reglas** (GO). El promotor, no |
| 6 | ¿Puerta sin evento en la app Puerta, antes de abrir? | **No,** sigue para después; mientras, desde el panel |

## 9. Ayuda de El Compa (ES/EN)
Se reescriben `lista-y-mesa-de-noche`, `noche-en-la-ficha`, `esta-noche-negocio`, `resena-y-ayuda-con-la-noche` y `licencia-de-licor`. Nuevas: no me dieron mi mesa · qué incluye el mínimo · rentar una sala de karaoke por hora · pedir un DJ con precio por escrito · qué pasa con mi depósito si no llego. El Compa no recomienda beber,
no dice dónde venden a menores y ante un peligro pone el 911 primero.

## 10. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 6 familias probadas de punta a punta (menos lo que espera al abogado), ninguna promesa sin quien la cumpla, y tu OK.

## Para anotar en los documentos vivos (lo hace quien los lleva)
- **PROGRESS:** plan de Noche listo; No-5 espera a De-3; el interruptor DI puede hacerse antes en otro carril.
- **DECISIONES:** las seis de arriba, cuando se contesten.
- **LAUNCH:** D1 y D2 (precio y depósito mal dichos) como **bloqueo para encender** Noche · precio total en covers y mesas, con el abogado.
