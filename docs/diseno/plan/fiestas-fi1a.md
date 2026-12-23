# FI-1a de Fiestas · Dinero y salidas (plan de una página, 23 dic)

Aprobado en `fiestas-completa.md` (decisión GO). Migraciones 0900 a 0904. Costo: 14 % de los tokens de la semana, 6 a 7 horas. Fiestas sigue apagada.
Rutas desde `apps/web/`. `FR` = `lib/fiestas-reservas.ts` · `FE` = `app/(app)/fiesta/[num]/FiestaEstado.tsx`.

Comparado con (leído con el buscador, no con la página abierta): **GigSalad** ([política](https://help.gigsalad.com/article/123-cancellation-policies-and-refunds), [si cancela el proveedor](https://help.gigsalad.com/article/65-gig-cancellations)): el proveedor elige entre
opciones cerradas, no escribe la suya, y si cancela él vuelve todo sin mirar su política. **Peerspace** ([políticas](https://support.peerspace.com/en/articles/10119473-what-are-the-cancellation-policies-i-can-choose-for-my-space), [si cancela el anfitrión](https://support.peerspace.com/en/articles/10119173-what-do-i-do-if-a-host-cancels-my-booking)):
política con nombre y días, vista antes de pagar. Se toma: tres nombres cerrados, los días a la vista antes de la tarjeta, y devolución entera si falla el proveedor.

## P1 · Política y verdad del depósito (D1, D2, D5, D6)
| Regla | Cómo |
|---|---|
| 1 | `fiesta_settings.cancel_policy`: flexible, normal o firme. Los días (7, 30, 60) son de Configuración. Lo que hay hoy queda en normal |
| 2 | Al pedir se copian en `details.terms` la política, los días que de verdad rigen (ya pasados por la regla del estado) y el rato para arrepentirse. Ni cambiar la política ni cargar después la regla de un estado toca lo ya pedido. Lo pedido antes conserva sus días y no tiene rato para arrepentirse. Si la regla empeoró mientras el cliente miraba, no se envía: ve la nueva |
| 3 | Perder el depósito más de 7 días antes pide la regla del estado (tabla `fiesta_cancel_rules`, por estado, sin filas hoy). Sin regla o apagada, rige flexible, y el panel lo dice. Mandan el estado del negocio y el del lugar: el más estricto con el negocio |
| 4 | Arrepentirse: gratis 24 horas desde que se confirma, si al cancelar faltan más de 7 días (los dos, de Configuración) |
| 5 | Una sola función decide «gratis, se pierde o ya no se puede», con el reloj del servidor, y la usan la pantalla y la cancelación. Pasada la hora de la fiesta el servidor no acepta «cancelar»: ahí solo vale «no ha llegado». Si al tocar era gratis en la pantalla y ya no lo es, no cancela: lo dice. Nunca se pierde más que lo que queda del depósito |
| 6 | Antes de la tarjeta se lee la política con su fecha límite. Si ya está dentro del plazo: «Este depósito no se devuelve si cancelas» |
| 7 | El alta escribe `fiesta_settings` en la misma transacción que crea el negocio (dólares a centavos, múltiplo de $50). Los ya publicados que contestaron y no tienen fila la reciben por migración; el que ya la tiene no se toca |
| 8 | La ficha dice «se retiene el depósito» solo si el negocio puede cobrar en la app, con la misma cuenta que usa la reserva |
| 9 | «Pagaste en total» desaparece: se dice el depósito que la app vio y «el resto se paga con el negocio». En «se cotiza», ningún total |

## P2 · El día (S3, S4)
| Regla | Cómo |
|---|---|
| 1 | «Ya llegué» (negocio, desde 3 horas antes): guarda la hora y el resultado: a menos de 300 m, lejos, o no se pudo medir (sin permiso, o el lugar no tiene punto). La coordenada no se guarda |
| 2 | «No ha llegado» (cliente): desde 15 minutos después de la hora. Avisa al negocio y enseña su teléfono. En un salón: «Está cerrado u ocupado» |
| 3 | A los 60 minutos de la hora, o si el negocio contesta «No voy», el cliente puede cancelar y vuelve todo lo pagado |
| 4 | Con un «Ya llegué» a menos de 300 m, o que no se pudo medir, no se devuelve solo: abre un caso y decide el equipo. Marcado lejos, no frena la devolución |
| 5 | «El cliente no estaba» (negocio): 30 minutos después de lo último entre la hora de la fiesta y su «Ya llegué» a menos de 300 m, y tras tocar «Llamar» dos veces con 5 minutos entre una y otra. No cierra en el acto: el cliente recibe el aviso y tiene 24 horas para decir «sí estaba», que lo pasa al equipo; sin respuesta, cuenta como cancelada por él, con su política. Con un «no ha llegado» abierto, no se puede. **Diferencia con el plan mayor:** la llamada oculta, que sabe si sonó, hoy solo existe para el reparto; por eso el cliente tiene la última palabra antes de cerrar |
| 6 | «Terminó» solo al acabar la duración, y nunca con un «no ha llegado», un «no estaba» o un caso abierto. A la hora de acabar se le pregunta al cliente; a las 24 horas se cierra sola, nunca con un «no ha llegado» o un caso abierto |
| 7 | El que no llegó: se enseña quién está libre ese día en lo mismo (el buscador por fecha de hoy) |
| 8 | Un «no ha llegado» que nadie termina: el barrido lo pasa al equipo a las 3 horas. Nunca devuelve ni cobra solo |

## P3 · El equipo
Cancelar (con devolución entera o con la política) y cerrar una fiesta, con motivo, permiso `tx:aprobar`, su ciudad, auditoría en la misma transacción, y nunca la propia ni la de su negocio (`devolverAlCancelar` acepta quién audita). Lista de proveedores que cancelan confirmadas: con 2 o más
en 90 días (Configuración) bajan en la lista y el equipo los ve. Cancelada a menos de 14 días de la fiesta: aviso al equipo. Un «no llegó» confirmado cuenta como cancelada por el negocio; lo cancelado por el equipo sin culpa, no.

## P4 · Datos personales
La calle (`donde.t` y su dirección), la nota del cliente, el motivo libre del negocio (en `details` y en la línea de tiempo) y la dirección de internet del cliente (en `terms` y en el acuerdo por escrito) se borran, y el teléfono deja de verse, 30 días después de la fecha de la fiesta, termine como termine (también las que nunca se cerraron), salvo caso, reclamo o disputa abierta. Exportar y borrar la cuenta cubren lo nuevo.

## P5 · Devolución cuando al negocio no le alcanza (al final, con su propio plan corto)
Lo decidido (decisión 3): solo si falló o canceló el negocio, solo el depósito; To'Latino adelanta hasta $500 por reserva y $1,500 pendientes por negocio, avisa al equipo al pasar $2,000 en el mes, y lo que pase de $500 vuelve cuando se recupere, y se le dice al cliente.
No se construye con lo de aquí. La revisión probó que no cabe hoy: la base reserva `keep_transfer` para los envíos de DoorDash (0432), revertir la transferencia de otra reserva dejaría sin devolución a ese otro cliente, y el simulador no sabe decir «sin saldo». Antes de escribirlo hacen falta el acuerdo
con el carril de Productos, el simulador con ese caso y la respuesta real de Stripe en su modo de prueba. Hasta entonces queda lo de hoy: alerta al equipo de dinero y la pantalla dice que no ha salido. FI-1a no cierra sin P5.

## Carreras y dinero (vale para todas)
Todo paso toma primero el candado `fiesta:<negocio>:<día>`, después la fila, y mira el estado otra vez: gana uno. El dinero sale después de confirmar, por `devolverTodo` (si al soltar la retención resulta que ya estaba cobrada, se devuelve con la misma llave). Hoy Fiestas usa `devolverAlCancelar` a secas y no tiene barrido que termine lo que quedó a medias: se arreglan los dos aquí. El barrido reconoce las llaves viejas (`fcx-`, `fbx-`) y no repite una fallida, que ya alertó al equipo.
Se prueba con dos a la vez: cancelar y «Terminó»; «no ha llegado» y «ya llegué»; «el cliente no estaba» y cancelar; equipo y negocio.

## Cada regla es una prueba
Una prueba de punta a punta por pieza (`fi1a-politica`, `fi1a-dia`, `fi1a-equipo`, `fi1a-datos`, `fi1a-adelanto`), con teléfono y computadora, ES/EN. Guardianes con «al revés»: una sola función decide el dinero al cancelar; ninguna pantalla afirma un pago que la app no vio; «no ha llegado» nunca
devuelve con llegada probada; el cierre a 30 días cubre las que nunca terminaron; el adelanto no pasa sus topes. Las pruebas de hoy (`fie4v` entre ellas) no se aflojan: si una regla nueva cambia un paso, se cambia el paso y se dice.

## Fuera de aquí
Plazo por horario, topes por persona, invitados y direcciones → FI-1b · lluvia, cambio de fecha → FI-3 · «No me siento seguro» → FI-2.
