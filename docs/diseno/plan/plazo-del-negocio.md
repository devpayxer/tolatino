# Plazo del negocio según su horario · plan (Hogar H-1b, 23 dic)

**Pedido.** Al revisar H-1a y Autos se vio un fallo real: el plazo que tiene un negocio para contestar se cuenta por reloj. Una cita pedida
a las 9 PM a un taller que abre a las 8 AM vence a las 11 PM sin que nadie la vea. Autos se cierra con el fundador cuando esto esté servido.

**Comparación (BU).** Square Appointments: la solicitud queda pendiente hasta que el negocio la acepta o la rechaza; no se halló que venza. Se toma:
que no muera de noche. RingCentral (atención al cliente): el tiempo de respuesta se cuenta con el horario del negocio. Se toma: la cuenta y la
medida. Nuestro añadido: hay un límite, para que el cliente no espere sin fin, y se le dice con su día y su hora.

## Las reglas
| # | Regla | Prueba |
|---|---|---|
| 1 | El plazo del negocio cuenta solo minutos con el local abierto. Cerrado = arranca al abrir. Una sola función en la base, `plazo_negocio`; ninguna pantalla lo calcula | miércoles 21:00, abre 8–17, 2 h → jueves 10:00; domingo cerrado → lunes 10:00 |
| 2 | Horario real: varios tramos, cruce de medianoche, días especiales, feriado que el negocio marcó, temporada, cierre temporal, «Cerrar por hoy», zona de su ciudad, cambio de hora; `23:59` se lee como medianoche | un caso por cada uno, con hora fija, incluidos marzo y noviembre |
| 3 | Sin horario puesto: por reloj. Con horario y nada abierto en 14 días: hasta el tope, y se dice antes de enviar. Nunca nulo, infinito ni cero | sin horario, 24 horas, cierre pasada la medianoche, vacaciones largas |
| 3b | En citas (`p_despierto`) tampoco cuentan las horas en que los avisos al negocio callan (22:00 a 7:00): un local de 24 horas no se entera a las 3 AM. Comida, mesas y noche no lo usan | 24 horas, pedida a las 11 PM → 9 AM |
| 4 | Tope de una cita: lo que llegue antes entre su hora menos 60 minutos (si la piden con menos de 90 minutos, media hora desde el envío, sin pasar de su hora) y 144 h desde que se ENVIÓ, haya depósito o no. Mover la solicitud no estira las 144 h; si al mover ya no cabe, se niega el cambio en vez de vencer al instante | mover tres veces: el tope no cambia; Doctores, sin depósito, igual |
| 4b | «Otra hora» (`abrirPropuesta`) usa el mismo tope de 144 h si el depósito sigue retenido: nunca se acepta con la retención muerta | contestar «otra» en la hora 143 |
| 4c | Si el negocio confirma cuando ya empezó el plazo de cancelar con costo, y la solicitud se envió antes, cancelar no cuesta | cita de mañana confirmada a última hora |
| 5 | Plazos de 2 h, 4 h y minutos: solo local abierto (A). Plazos de 24 y 48 h: lo que llegue más tarde entre esas horas de reloj y 4 h abiertas (B, `plazo_min_abierto_h` en Configuración) | salón cerrado domingo y lunes: vence el martes |
| 6 | Con menos de 30 minutos abiertos antes de la cita, la hora se ofrece y se avisa ANTES de enviar que quizá no alcancen a confirmar | cita de las 8 AM pedida a las 9 PM |
| 7 | El cliente lee cuándo abre y hasta cuándo le contestan, con el día. Nada de «en 2 horas» | cuatro momentos, ES y EN |
| 8 | Al empezar a contar (`answer_from`, nunca antes de las 7:00), un solo aviso al negocio con lo que tiene por contestar de lo pedido mientras no contaba. Llave: negocio + ese instante. Neutro en Doctores | dos solicitudes, un aviso; no se repite al volver de comer |
| 9 | Si el negocio cambia su horario o cierra con solicitudes vivas, el plazo solo puede alargarse, con el mismo tope. Lo hace la base al confirmar la transacción (así cubre a todos los que escriben el horario), solo en lo que sigue `pending` y sin vencer: nunca revive una vencida. Se cuenta con las horas con que se envió (`operations.answer_h`), aunque el negocio haya cambiado su plazo | cerrar por hoy alarga; abrir más horas no acorta; una vencida no vuelve |
| 10 | «No me atendieron» y la Ayuda guardan su plazo al crearse (`help_requests.respond_by`) y usan B: no se devuelve contra un negocio que estaba cerrado todo ese tiempo. Tope duro: 7 días, para que siempre se resuelva. Un cambio de horario posterior NO lo alarga: nadie aplaza su propia devolución. Quien lo lee usa las 24 h de antes si la columna está vacía | sábado cerrado hasta el martes; vacaciones de un mes: 7 días |
| 11 | Varias solicitudes a la vez (hasta 3 negocios): el plazo más largo de los elegidos | tres horarios distintos |
| 12 | El tiempo de respuesta se mide desde que abre (`operations.answer_from`) | pedida a las 9 PM y contestada a las 8:20 = 20 minutos; contestada de madrugada = 0, nunca negativo |
| 13 | Cuántas citas puede tener una persona (`tope_persona`, 0720; valores en Configuración › Negocios): esperando respuesta, 4 en un negocio y 6 en total; por delante, 8 y 12 (las de depósito no cuentan); enviadas en 24 horas, en cualquier estado, 8 y 15; del cupo del mes de un negocio Free, la mitad. No cuentan las visitas de plan, las urgencias ni la garantía; cambiar una cita propia no se frena. Con candado por persona | cuatro citas de una familia pasan y la quinta se niega; dos envíos a la vez, al mismo negocio y a dos distintos, no pasan el tope |

**No cambian:** urgencias (van a quien marca 24 h; no pueden esperar a mañana), repartidor, visitas de inmuebles (ya lo hacen; pasan a la función común),
apartado para recoger, baja de membresía, rentas, y todo plazo que contesta el cliente. Las sillas con horario propio empiezan con el del local.

## «Tu dinero» en una cita cerrada
Decía «COBRADO $0» aunque el depósito lo pagó todo. La cuenta se hace en el servidor (`dineroDe`):
**Pagaste en total** = depósito + estimado + extras − lo devuelto o por devolver + lo pagado en persona. **Por pagar** = lo que el negocio dijo que falta;
si no falta nada: «No queda nada por pagar». El aviso de Auto al entregar no dice «lo pagas en el negocio» si no debe nada.
Un cobro que falló del todo no dice «se está cobrando»: «No se pudo cobrar $X».
Prueba: la suma siempre da el total final, en los casos sin depósito, depósito menor, igual y mayor, en persona, sin pagar, con rebaja y con cobro en camino.

## Piezas y subidas (en serie; estimado del ayudante que hizo el mapa: 11–14 h)
**Primera subida (cierra Autos y va con H-1b si llega a tiempo):** 1 la función · 2 citas y su cambio en todas las categorías · 3 lo que se lee, el aviso al abrir ·
4 Ayuda y «No me atendieron» · 5 «Tu dinero» · 6 tiempo de respuesta y guardián (ningún plazo del negocio con `now() + interval` fuera de la lista corta, con su «al revés»).
**Segunda subida:** mesas y noche · fiestas, inscripciones, apartados, encargos y viajes · pre-estimados, presupuestos y evento privado. Comida programada y Mercado
con el local cerrado vencen a los 10 minutos: es el mismo fallo; los lleva Productos con esta misma función.

**Migraciones:** 0596 función, `answer_from`, `answer_h` y topes de una cita · 0597 alargar · 0598 Ayuda · 0599 avisos. Lo ya enviado conserva su plazo, salvo Ayuda, que se rellena.

Para lo que siga (segunda subida): 0720–0749. Las cifras públicas del tiempo de respuesta (`panel-actividad.ts`, `svc_resp_ciudad_rehacer`) miden presupuestos: van con la segunda.
