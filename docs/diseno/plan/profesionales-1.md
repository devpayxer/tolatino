# PR-1 de Profesionales · Cuentas y salidas (plan de una página, 23 dic)

Aprobado en `profesionales-completa.md` (GK). Migraciones desde la 1180. Alcance: D1 a D4, D6, S2 a S8, S10 y S13; la oficina escribe primero a quien tiene algo vivo con ella; la Ayuda abierta desde la consulta. La categoría sigue apagada.
Nada de aquí cobra ni devuelve: el total es un acuerdo escrito y se paga en la oficina.

Comparado con: **Clio** ([recordar y volver a mandar](https://help.clio.com/hc/en-au/articles/55317324866587-Resend-Documents-and-Send-Reminders-in-Clio-Grow)): lo que espera firma se recuerda antes de su fecha y, vencido, se manda otra vez sin empezar de cero.
**Upwork** ([proponer un cambio](https://support.upwork.com/hc/en-us/articles/360023544173-Propose-Changes-to-a-Milestone-)): un cambio a lo contratado se acepta o se rechaza, y mientras tanto manda lo anterior. Se toma: las dos cosas, y que rechazar no rompe el trato.

## P1 · Cuentas y textos (D1, D2, D3, D6)
| Regla | Cómo |
|---|---|
| 1 | Una sola cuenta del total (honorario − consulta que se descuenta + gobierno), pura, en `lib/pro-comun.ts`. La usan el servidor y la vista previa del panel |
| 2 | «Solo si ganas» sale solo con unidad «caso» en un servicio de abogado. Cualquier otro porcentaje dice de qué es, y sin unidad no promete nada |
| 3 | «Cancelar es gratis», sin horas |
| 4 | La tarjeta de dinero enseña lo mismo que se aceptó: a la oficina, al gobierno (aparte) y total. Antes del total, el precio del servicio. Por video o teléfono no dice «en la oficina» |

## P2 · Cambio de precio (D4)
| Regla | Cómo |
|---|---|
| 1 | Con el caso contratado, la oficina manda una versión nueva con **motivo obligatorio** (lista). Queda `sent`; la aceptada no se toca y sigue valiendo |
| 2 | El cliente acepta (manda la nueva) o dice que no (sigue la anterior). Ni el «no» ni el vencimiento cambian el caso |
| 3 | Los extras que ya aceptó se conservan y se suman; la oficina no puede quitarlos ni cambiarles el precio en silencio: van escritos en la versión nueva |
| 4 | Un cambio abierto a la vez. La oficina puede retirarlo. Con uno abierto, «Terminó» se rechaza y dice por qué |
| 5 | Tope de 20 versiones, como hoy; si se llega, lo dice |

## P3 · Salidas
| Regla | Cómo |
|---|---|
| 1 | El cliente cierra en `consulted` y `quote` → `done/nohire`; contratado → `done/sinterminar`, con motivo de lista y la opción «quiero copia de mi expediente». Nunca dice cuánto debe |
| 2 | La oficina: «No puedo seguir», contratado → `done/sinterminar`, con motivo de lista. Dice si hay una fecha en los próximos 7 días (queda solo en lo privado); si la hay, la escribe y confirma que ya habló con el cliente. El cliente ve arriba esa fecha y el teléfono; el motivo no se le enseña si es «no puedo tomarlo» |
| 3 | «Pasó la consulta» se rechaza antes de su hora. «Terminó» sale solo desde `hired` |
| 4 | Sin total: a los 7 días se recuerda a la oficina, a los 30 se cierra `done/sintotal` con aviso a los dos. La oficina puede cerrarlo antes («Cerrar sin total»). Los días cuentan desde «Pasó la consulta» |
| 5 | El total avisa 3 días antes y al vencer. Vencido: `done/nohire` con el total `expired`; durante 30 días la oficina manda otro y la misma consulta se reabre. Si el cliente dijo que no o cerró él, no |
| 6 | Sin marcar a las 48 h: 7 días para «Sí pasó», que reabre en `consulted` con aviso. No si el cliente canceló, dijo que ya no, tiene «No me atendieron» abierta o reservó otra |
| 7 | «No llegó», 30 min después de la hora: `done/noshow`, no cuesta, no gasta el tope del mes y no da reseña. El cliente dice «sí estuve» en 7 días: vuelve a `consulted`, y queda escrito que no coincidieron |
| 8 | Pasada la hora se quitan «Cancelar» y «Proponer otra hora», y a los 15 min «Voy tarde» (quien viene tarde todavía avisa); la pantalla dice qué sigue |
| 9 | Contratado, en los números, es **tener un total aceptado**, no el estado final |

## P4 · Mensajes y Ayuda
- La oficina escribe primero solo a quien tiene una cita viva con ella (`pending`, `change_proposed`, `confirmed`) o cerrada hace 7 días o menos. El servidor saca la persona de la cita: el panel nunca manda un identificador de usuario. Mismo filtro, límites y bloqueos que cualquier mensaje.
- La Ayuda abre desde la hora de la consulta y en `consulted`, `quote` y `hired`. No cambia el estado del caso. Los 12 meses del camino caso entran con PR-2a.

## Carreras
Todo cambio bloquea primero la operación y luego el total, y vuelve a mirar el estado con el candado puesto. Lo que reabre toma además el candado del negocio (`cita:`). El barrido trabaja cita por cita, en su transacción, y mira otra vez las
condiciones: solo `quote` se cierra al vencer; un caso `hired` no se cierra nunca solo. Cada aviso lleva su llave de una vez. Los plazos (7, 30, 3, 30, 7 días y 30 min) son datos de Configuración. `written_totals` la usan también envíos, viajes y fiestas: nada de esto los toca (solo rubro `pro`).

## Lo que cambió la revisión del plan (otro modelo, 15 hallazgos, todos aceptados)
1. **Cuál vale:** el último aceptado; si no hay, el último mandado que no se reemplazó. **Cambio** es el mandado después de aceptar uno. Una sola función (`totalDe`) y una sola expresión SQL.
2. Mandar un cambio no toca el estado del caso; el «no» solo marca esa versión; lo que se paga a la oficina cambia al aceptar.
3. Toda salida retira el total mandado en la misma transacción y deja escrito quién cerró (cliente, oficina, venció, sistema). Solo lo que venció se renueva, y solo 30 días.
4. «Sí estuve» deja escrito que no coinciden; si la oficina nunca mandó un total, no hay reseña verificada, cierre quien cierre.
5. Al contratar se corrigen los datos de una reseña ya escrita. «Contratado», en los números y en las reseñas, es tener un total aceptado.
6. Ayuda: antes de empezar, solo «No me atendieron»; sin contrato, cobro, ley, no contestan, trato y otro; contratado, todos. Una resuelta se amplía una vez si el caso sigue contratado.
7. «No llegó» espera lo mayor entre la tolerancia (más lo que avisó de tarde) y 30 min.
8. Con «No me atendieron» sin contestar se rechazan «Pasó la consulta», «Sí pasó», «Cerrar sin total», mandar el total y «No llegó».
9. Reabrir exige que la oficina y el cliente sigan activos, y borra las huellas del cierre.
10. Los extras aceptados viajan escritos en la versión nueva, primero y contados (`kept`); el motivo del cambio va en `change_reason`.
11. El aviso «está por vencer» sale una vez por total. Los 7 y 30 días sin total cuentan desde la última vez que la consulta quedó hecha.
12. La oficina escribe primero también si quedó sin marcar y todavía se puede corregir; pide el permiso de Mensajes.
13. **Privacidad:** el motivo del cierre y la fecha cercana van en `op_private` (la fecha, cifrada) y se borran con la nota, en su plazo, aunque la consulta todavía se pueda reabrir. «No puedo tomarlo» no sale ni al cliente ni a la auditoría.
14. El barrido de los totales de envíos, mudanzas, viajes y fiestas queda igual, aparte.
15. Una consulta que espera su total sale en «Hoy» del panel con su etiqueta, aunque sea de otro día.

## Comprobaciones (cada una es una prueba)
1. $500 con consulta de $75 y $465 de gobierno: panel, cliente y base dicen $890. 2. Fianza 10 %: no dice «solo si ganas»; abogado por caso, sí. 3. Cambio con el caso contratado: vale el anterior hasta aceptar; «no» y vencer lo dejan igual; aceptar cambia
el total; el aceptado viejo no se toca en la base. 4. Aceptar la versión 2 cuando ya hay 3: no. 5. Aceptar y retirar a la vez: gana uno. 6. Vencer y aceptar a la vez: gana uno. 7. Un caso contratado con un cambio vencido sigue contratado. 8. «Terminó» con cambio
abierto o desde `consulted`: no. 9. «Pasó la consulta» antes de la hora: no. 10. Cliente cierra en los tres pasos. 11. «No puedo seguir» con fecha cerca y sin confirmar: no. 12. Recordatorio a los 7 días una vez, cierre a los 30, no cuenta como contratado y no
avisa «terminado». 13. Vencido: otro total el día 29 sí, el 31 no, y no gasta otra vez el tope. 14. «Sí pasó»: día 6 sí, día 8 no; ni con cancelación ni con otra reserva. 15. «No llegó» a los 29 min no, a los 31 sí; no da reseña; «sí estuve» lo reabre. 16. Otra
oficina, otro cliente y un miembro sin permiso: nada de esto, ni leer. 17. La oficina escribe primero con cita viva; sin ella, no. 18. Envío, viaje y fiesta con su total: igual que hoy. 19. ES y EN, teléfono y computadora.

Guardián propio (`guardianes/fragmentos/pro-salidas.mjs`): un solo cálculo del total; ningún `update` masivo de operaciones en `total-escrito.ts`; cada salida bloquea la operación; contratado no se deduce de `done`. Con su «al revés».
Orden: motor y migración, pantallas del cliente, panel, Super Admin, ayuda. Una revisión de dos miradas (permisos y datos; dinero y carreras). Costo: 9 a 11 % de los tokens de la semana.
