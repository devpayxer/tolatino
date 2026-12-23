# H-1b de Hogar · Salidas y promesas (plan de una página, 23 dic)

Aprobado en `hogar-completa.md` (DR). Va detrás de H-1a, en la misma rama. Migraciones 0590 (avisos y textos de configuración). Costo: cerca del 9 % de los tokens de la semana, 4 a 5 días de trabajo.
Leído sobre el código de hoy (23 dic), no sobre la lista vieja: ya estaban hechos el aviso al negocio por licencia que vence (30, 7 y 1 día, y al vencer), «Devolución a mi tarjeta» con efectivo e «Impuesto de PA» del estimado.

Comparado con: **Airbnb** ([cuenta suspendida](https://www.airbnb.com/help/article/1303), [cuenta que se quita](https://www.airbnb.com/help/article/3215)): al huésped se le avisa de su reserva, no se le dice el motivo y se le
ofrece ayuda. **Angi** ([plomeros de emergencia](https://www.angi.com/nearme/emergency-plumbers/)): enseña una lista de negocios con quienes hablar; sus reseñas se quejan de que tras una urgencia llaman decenas de veces. Se toma: avisar
sin decir el motivo y con una salida; enseñar a quién llamar, **y que llame el cliente**: su dirección no se le manda a nadie que él no haya elegido.

## P1 · Urgencias (S7, DR 5)
| Regla | Cómo |
|---|---|
| 1 | Una lista nueva «LLAMA DIRECTO»: negocios activos con 24/7 encendido, que hacen ese trabajo (su subcategoría), con teléfono y dentro de su zona, sin Pro. Hasta 5, del más cerca al más lejos |
| 2 | La lista exige el punto de la casa y el del negocio. Al negocio no le llega nada: solo ve el teléfono quien pidió |
| 3 | Sale cuando no hay ningún Pro que llegue (hoy: botón apagado y sin salida), cuando nadie aceptó y en el tope diario |
| 4 | El despacho a los Pro no cambia, ni sus guardianes. Vale igual para la grúa y el auxilio de Auto, con el punto del carro |
| 5 | Textos que dicen lo que pasa: «Se manda a los negocios Pro 24/7 que llegan a tu casa»; la opción «En las próximas 3 horas» se quita (nadie la usaba); «Suele tardar N min» pasa a «{Negocio} dice que contesta en N min» |
| 6 | En el panel, «Emergencias 24 h» dice qué recibe cada plan. En la ficha, el botón de urgencia solo sale si el despacho puede elegir a ese negocio; si no, «Llamar». La banda de la categoría cuenta «N negocios atienden 24/7», sin prometer hoy |

## P2 · El negocio que deja de dar servicio (S10, todas las categorías)
| Regla | Cómo |
|---|---|
| 1 | Una sola función en el barrido: si el negocio se fue (`negocio_se_fue`), cada cliente con algo vivo recibe **un** aviso por negocio, no uno por pedido. Nunca dice por qué |
| 2 | Texto: «{Negocio} no está recibiendo nada nuevo por ahora. Lo que ya te aceptó sigue igual. Si prefieres no esperar, abre lo tuyo y míralo ahí: te dice qué puedes hacer.» Sin SMS. En Doctores y en lo reservado, una versión neutra: sin el nombre y privada en la pantalla bloqueada |
| 3 | Una franja con lo mismo en la página de lo pedido: cita, pedido, reserva, renta, inscripción, noche, fiesta, apartado, plan y boleto. Una pieza, reutilizada |
| 4 | Lo aceptado se cumple (DE): el aviso no cancela, no cobra y no devuelve nada |
| 5 | Lo que esperaba respuesta de ese negocio (solicitud, pre-estimado) dice «Ya no está disponible» y ofrece mandarla a otro |
| 6 | La renta que nadie recogió se cierra y se avisa desde el barrido (la función ya existe; hoy espera a que el negocio toque algo) |
| 7 | Si el negocio vuelve antes de que el aviso salga, no sale. Si vuelve después, la franja se quita sola |
| 8 | Una licencia marcada vencida o retirada desde el 360 avisa al negocio, igual que la cola |
| 9 | La página del negocio, para quien tiene algo vivo con él, dice lo mismo en vez de «no existe» |

## P3 · Promesas: se cumple o se esconde
- **Planes que no son de una vez al mes** (cada semana, cada dos, trimestral, por temporada, nieve, varias veces por semana): no se ofrecen ni se contratan hasta H-5. Un solo predicado en el servidor; quien ya tiene uno lo conserva.
- «Va el mismo equipo»: se quita. «Garantía del trabajo» y los demás filtros sin fuente en Hogar: se esconden hasta H-3. «Por la garantía de la mano de obra» en Hogar: «El negocio decide si vuelve sin cobrarte».
- «Precio aprobado» no sale como cumplido si no hubo precio.
- Pre-estimado vencido a los 7 días: lo dice, sin botón de reservar, y se puede volver a pedir.
- «Lo hacen en tu ciudad»: solo negocios que hacen ese trabajo y llegan a esa casa.

## P4 · Textos
De taller en una casa (marca y edad del equipo, dónde es, ejemplos, «al recogerlo») y de un solo estado («inspección de PA», «tope de PA», «comunidad latina en Pennsylvania») en Auto, Hogar, Super Admin, El Compa y la ayuda. Las reglas
de cada estado guardadas como dato no cambian.

## Lo que se encontró y va en otro mandato
«No se puede hacer», con el técnico ya en la casa → H-2 · terminar un plan desde el panel → H-5 · corregir el rango ya mandado → H-4a · un estimado que el cliente no contesta (recordarlo y cerrarlo) → H-4a · planes con el permiso vencido →
decisión del fundador, ya en LAUNCH.

## Comprobaciones (cada una es una prueba)
1. Sin Pro: sale el gratis 24 h con su teléfono; no sale el que no hace ese trabajo, el que está fuera de zona, el pausado ni el que no tiene punto. 2. Con Pro: el despacho elige a los mismos que hoy. 3. Un gratis no recibe la solicitud ni la
dirección. 4. Negocio suspendido con una cita, un pedido y una reserva de la misma persona: un aviso. 5. Dos pasadas a la vez: uno. 6. Vuelve antes: ninguno. 7. Nada cambia de estado ni de dinero. 8. El motivo no aparece en ningún texto.
9. Plan semanal: ni en la ficha ni por la función del servidor; el ya contratado sigue. 10. Pre-estimado vencido: no se reserva. 11. ES y EN, teléfono y computadora.

Orden: P1 y P2 (motor), luego pantallas, P3, P4, ayuda. Una sola revisión de dos miradas (datos de la casa; dinero que no se mueve). Una subida.
