# Cierre de Belleza: nada vivo queda suelto, y la cita sale como se revisó

Encargo de la coordinación, 24 dic. Hallazgos: `revision-belleza.md` (BEL-1 a 6, 9 y 10), `revision-autos.md` (AUT-61 y AUT-85) y CIT-3 (`cierre-con-citas.md`, ya construido).
Vale para toda categoría con citas, no solo Belleza. Lo de dinero va aparte, como «Seguridad · S-104 y S-105». Lo que no está aquí queda en LAUNCH con su número.

## Con quién se comparó (BU)
Lo de CIT-3 (Fresha y Booksy). Queda por comprobar en el encargo de cada pieza cómo pasan una cita a otra persona y cómo piden la dirección a domicilio; sin eso la pieza no se da por hecha.

## Pieza A · «¿Hay algo vivo?», en un solo sitio
Cambia una regla de CIT-3: **ya no existe «Guardar y resolver después»**. No se guarda sin decidir qué pasa con cada reserva.

| Cambio | Qué cuenta como vivo | Decisiones |
|---|---|---|
| Horario, feriado, vacaciones, «Cerrar por hoy», cierres de Reservaciones, horario propio de alguien | lo que deja de caber (CIT-3) | proponer otra hora · cancelar y avisar · la atiendo igual |
| Quitar a alguien del equipo (el negocio o el equipo de To'Latino) | sus citas futuras y la que está en curso | pasarla a otra persona · proponer otra hora · cancelar y avisar |
| Apagar Citas, Reservaciones o Pedidos | todo lo vivo de ese módulo | se atienden igual · cancelar y avisar |
| To'Latino pausa el módulo, oculta, cierra por un tiempo o cambia la categoría | todo lo vivo de lo que toca | el equipo ve cuántas hay y confirma; el negocio recibe el aviso y decide él, en Hoy |

Reglas (cada una es una prueba):
1. La pregunta va dentro de la transacción que guarda, con los candados de CIT-3. Falta una decisión, o llegó otra reserva mientras decidía: no guarda y devuelve la lista nueva.
2. Primero se guarda el cambio y después se cumple cada decisión, una por una, por la función de su motor. Lo que falle queda en Hoy con su motivo. Nada se cancela solo.
3. «Proponer otra hora» se elige después de guardar, con las horas del horario nuevo. Mientras no se mande o la persona no conteste, sigue en Hoy.
4. **Pasar a otra persona:** alguien activo, que recibe citas, hace ese servicio y está libre a esa hora; mismo precio y mismo depósito. La clienta recibe el aviso con el nombre y puede cancelar gratis.
   Con silla rentada no se pasa: el dinero es de quien renta; se propone otra hora o se cancela.
5. Una cita a nombre de quien ya no está cuenta como suelta y sale en Hoy, también las de antes de este cambio. No se confirma ni se mueve a su nombre.
6. **Mientras quede algo vivo, Hoy, Clientes, el detalle y la campana siguen a mano**, aunque el módulo esté apagado, en pausa o la categoría haya cambiado. Reservar de nuevo sí queda cerrado.
7. El recordatorio de una cita que quedó en un día cerrado no sale, salvo que el negocio dijo «La atiendo igual».
8. Quien no tiene «Hoy y pedidos» no puede decidir: ve cuántas hay y quién puede hacerlo. No guarda.
9. Sin el permiso de Cobros no se decide «cancelar» sobre una confirmada con depósito.
10. Pedidos, apartados, rentas, fiestas, noche, viajes, inscripciones y visitas: se cuentan y se terminan igual, cada uno en su pantalla; esta pieza no los cancela.
11. Guardián: todo sitio que escribe uno de esos cambios pasa por la pregunta (la lista cerrada de `horarioMiraDentro`, ampliada), con su «al revés».

## Pieza B · La cita sale como se revisó (BEL-2 y BEL-3)
1. Si la persona elegida ya no está, no recibe citas o no hace ese servicio: se para, «Esa persona ya no recibe citas. Elige otra», y vuelve al paso de elegir. Nunca se cambia por otra. Con «Cualquiera» sigue igual.
2. Al cambiar la hora se guarda exactamente lo que enseña Revisa: hora, persona y nota. Otra persona solo si tiene el mismo precio y depósito y no hay silla rentada de por medio; si no, no se ofrece y se dice por qué.
3. Si el cambio necesita el sí del negocio, la propuesta lleva la persona y la nota, y el negocio las ve antes de aceptar. Al aceptar se vuelve a mirar que esa persona siga y esté libre.

## Pieza C · Belleza a domicilio pide la dirección (BEL-4)
1. «Voy a domicilio»: Detalles pide la dirección. «Ambos»: primero se elige en el local o a domicilio.
2. Lo de Hogar, sin otra copia: misma pieza de pantalla, zona y radio, y privacidad (el negocio ve la zona hasta confirmar y la dirección completa después; se borra a los mismos días).
3. El servidor decide si está en la zona, y guarda en la cita dónde es. Revisa, la cita, el panel, los avisos y el calendario dicen «a domicilio» y nunca la dirección en un aviso.
4. Un salón a domicilio sin radio no recibe reservas en línea: la ficha dice «Escríbele», y su panel le pide el radio.

## Pieza D · Avisos y ayuda
1. BEL-1: el recordatorio dice «hoy» o «mañana» según el día de la ciudad de la cita, también la visita de un plan.
2. BEL-9: «No llegó» deja pedir ayuda con o sin depósito, con los plazos de siempre.
3. BEL-10: «No llegó» y «No había nadie» piden confirmar y se deshacen durante 15 minutos.
4. El precio final se corrige durante 24 h después de «Terminada», con aviso a la clienta y rastro; nunca sube lo ya cobrado por la app.
5. «Buscar otra» cierra la solicitud vieja y suelta lo retenido antes de ir a buscar.
6. Al pedir ayuda se lee cuánto puede volver a la tarjeta.
7. El aviso neutro usa `negocio_delicado` en aviso, SMS y correo.

## Orden y quién
A (servidor, Opus; pantallas, Sonnet) y B (Opus) a la vez: no comparten archivos. C después de B (mismos archivos). D.1 ya; el resto de D y lo de dinero, encima del commit final de Auto.
Migraciones 0619–0629. **Costo estimado:** 2 días y cerca del 8 % de los tokens de la semana.
