# Hogar · Cierre, visto por la revisión

_Carril de revisión, 25 dic 2026. Copia local limpia de `claude/carril-hogar2` 4a9ea0b19, con la base recién sembrada y cobros simulados. **No es lo servido:** cuando se sirva hay que decir «mismo commit, en copia» y falta el vistazo del fundador. La lista completa de los puntos es la de Hogar 2, `hogar-cierre.md`; aquí va lo que la revisión comprobó._

**Resultado: nada de lo recorrido frena ya.** Apareció uno que frenaba, HGR-59, y está arreglado y visto. Los puntos de dinero y de seguridad van solo con su número.

«Frena» = cobra mal, es seguridad o impide terminar una cita o una solicitud.

## 1. Lo recorrido a mano

| Punto | Qué se vio | ¿Bien? | Captura |
|---|---|---|---|
| Emergencia | Se manda a dos negocios 24/7 con su salida ($179 y $189). El primero que acepta la toma, al otro se le dice «ya la tomó otro» y el cliente ve quién va, a qué hora y cuánto. Llegó, empezó, terminó y cobró $189 en efectivo | Sí, teléfono ES y segundo negocio en EN | |
| Presupuesto a hasta 3 | Computadora EN: tres negocios, foto, dos respuestas, comparar y reservar la visita del más bajo. A los otros se les cierra y se les avisa | Sí, con el detalle 1 de la sección 4 | `hogar-05-comparar-presupuestos` |
| Pre-estimado con depósito | Reservar con $50, estimado de $286.20 y cobro de los $236.20 que faltaban | Sí | |
| HGR-3 | La visita sin cargo de un plan se pone sola en $0 y el plan no cambia | Sí | |
| HGR-16 | Si la hora está ocupada, la visita del plan pasa a otra hora | Sí | |
| HGR-25 | El mismo rango en el cliente (ES y EN), el panel y el Super Admin | Sí | |
| HGR-32 | A la tercera tarjeta rechazada se avisa a los dos; con otra tarjeta el plan sigue | Sí, con el detalle 2 | `hogar-07-plan-en-pausa-panel` |
| HGR-33 | Si nadie más hace el trabajo, la pantalla no promete otros | Sí, con el detalle 3 | |
| HGR-46 y HGR-51 | La disputa y la reseña hablan de una visita, no de un pedido | Sí | |
| HGR-56 | En una visita pagada El Compa dice lo que se puede hacer | Sí | |
| Visita de plan movida | Sale una sola vez, con su fecha nueva | Sí | |
| Visita de plan cancelada | Lleva a la que la repone o al plan, nunca a pagar otra aparte | Sí, en las capturas de su prueba | `hogar-06-visita-que-la-repone` |

## 2. Los dos nuevos

| Punto | Qué era | ¿Arreglado? | Cómo se vio | Captura |
|---|---|---|---|---|
| **HGR-59** · frenaba | Un plan de meses fijos no se podía contratar casi medio año: no salía ningún día | Sí | A mano: el Plan de confort (abril y octubre) se contrata hoy con la primera visita el 6 de abril. Se movió al 13 y al 14; el 12, puesto como cerrado, sale apagado. El negocio recibe los avisos | `hogar-02-plan-confort-es`, `hogar-03-plan-confort-en`, `hogar-04-mover-visita-lejana` |
| **HGR-60** · lo encontró Hogar 2 | Con dos casas, la cita de una cotización iba a la principal y no a la cotizada | Sí | Código leído y las capturas de su prueba; no se repitió a mano | `hogar-01-casa-cotizada` |

## 3. Las pruebas

Sobre **4a9ea0b19**, en verde: `hogar-cierre-ui`, `cotizado-vale` 90, `plan-fijos-cancelar` 48, `plan-meses-ui` 90, `plan-meses-botones` 202, `plan-meses-cambio` 64, `plan-meses-dinero` 58, `plan-visita-repuesta` 88, `domicilio-sin-punto` 18 y `res4g`. `plan-meses-ui` falló dos veces antes de pasar: la preparación de esta revisión le había quitado la cuenta de cobro a ese negocio. Repuesta, 90 de 90.

Sobre las puntas anteriores de la misma rama, en verde y **sin repetir** en la última: `plan-ayuda-devuelve`, `no-pude-entrar`, `no-pude-entrar-ui`, `urgencia-ui`, `urgencia-precio-ui`, `urgencia-llego`, `urgencia-otra`, `solicitud-cerrada-ui`, `visita-garantia-ui` y `plan-garantia` (a5f404c7e); `plan-visita-carreras`, `a1-callejon`, `visita-garantia`, `tope-persona`, `solicitud-cerrada`, `urgencia-carreras`, `pre4e`, `devolver-con-disputa`, `devolver-con-disputa-ui`, `perm-panel-miembro` y `plazo-citas-ui` (0a47b6f7a).

## 4. Detalles para después de abrir (no frenan)

1. En «presupuesto a hasta 3», el negocio escribe «lo que incluye» y «lo que puede cambiarlo» bajo el título «la ve en su solicitud», pero al comparar el cliente no lo ve. En el pre-estimado de un solo negocio sí sale. `pre/[num]/Solicitud.tsx`.
2. Con un plan en pausa por la tarjeta, la lista «Tus planes» del panel sigue diciendo «Próxima visita: lun 28 dic».
3. El aviso de «No lo hacemos» y la nota del panel prometen otros negocios aunque no haya ninguno.
4. Si la visita del mes se hace antes de su día, el plan dice «Hoy no hay próximo cobro» sin explicar por qué.
5. Al mover una visita que está a meses, la lista de días empieza 60 días antes y hay que deslizar mucho para llegar.
6. HGR-55 y HGR-58, ya anotados por Hogar 2.

## 5. Qué respalda esto y qué no

- El simulador no es Stripe, y nada de esto se ha visto en un teléfono de verdad.
- Lo que ya estaba servido lo vio otra sesión sobre 576ed3d8e; aquí solo se repitió con las pruebas de arriba.
- Los dueños de los negocios de ejemplo se pusieron a mano en la base para poder abrir sus paneles.
- HGR-52 (la lista de Servicios en teléfono) es de otro carril y no se miró aquí.

## 6. El recorrido único sobre lo servido (26 y 27 dic)

Mismo commit, en copia: app construida desde 360332e57 y base recién sembrada con el contenido del sandbox. Es el mismo código que `main` y `pruebas` a85006102, árbol idéntico, con el CI en verde. Cobros simulados. Falta el vistazo del fundador en su teléfono.

**Resultado: nada frena. Hogar pasa por parte de la revisión.** Cuatro detalles menores nuevos.

| Camino | Qué se vio | ¿Bien? |
|---|---|---|
| Emergencia (cliente en teléfono; dos negocios, uno en computadora EN) | $179 y $189 antes de pedir; la toma el primero, el otro lee que ya la tomaron, y se cobra en efectivo | Sí |
| Presupuesto a tres (computadora EN) | Dos respuestas, comparar con lo que incluye y lo que puede cambiarlo, y reservar la visita del más bajo. A los otros se les cierra | Sí. El detalle 1 de la sección 4 quedó arreglado |
| Trabajador (teléfono ES) | Invitado desde el panel, acepta, ve solo sus citas y sin precios, y marca que va, que llegó y que terminó. Le avisan de su cita. Dos días antes, «Voy en camino» le dice desde cuándo | Sí, con HGR-64 |
| Precio completo y «Encontré algo más» | Dos líneas, $434, y otra de $111.10; todo aprobado por el cliente y cobrado al confirmar, $545.10 | Sí |
| Disputa | El negocio dice que no, el cliente pide revisión y el Super Admin devuelve $148.20. Cuadra en el cliente y en el panel | Sí, con HGR-63 |
| Plan de cada mes | Empezar, cobro el día de la visita, «No había nadie» con espera y doble toque, visita repuesta sin costo, reseña y cancelar | Sí, con HGR-61 y HGR-62 |
| Plan de meses fijos (computadora EN) | Se contrata hoy, con la primera visita el 5 de abril | Sí |
| Mes sin marcar (Super Admin) | Dice antes qué hace cada botón con el dinero; «No se dio» devolvió los $149 | Sí |

### Los cuatro menores

- **HGR-61 · Una visita de plan con «No había nadie» dice «No se cobró nada».** Cliente › la cita › Dinero, después de que el negocio marca «No había nadie». El mes sí se cobró: $149. El cobro está bien y la visita se repone; falla el texto. Es la familia de HGR-6, que se arregló al cancelar y no aquí. `cita/[num]/Estado.tsx:335`.
- **HGR-62 · Una visita de plan terminada dice «Revisa el trabajo antes de pagar», «Aprobado $0» y «Le pagas al negocio $0».** La paga el plan y no hay nada que pagar. Pasa en la cita y en el aviso. Familia de HGR-54.
- **HGR-63 · Transacciones del Super Admin no baja la comisión tras devolver una parte.** En la fila sigue la de antes, $42.00; el panel dice $30.58, y el total de arriba sí la baja. Solo es lo que se lee. `lib/admin-tx.ts:29`.
- **HGR-64 · El trabajador no ve qué trabajos aprobó el cliente.** En su cita no salen las líneas aprobadas, ni sin precio. Tiene que preguntarle al dueño qué hacer.

Sigue el detalle 4 de la sección 4, y ahora se sabe que es más común: el mismo día del cobro, el plan y el recibo dicen «Hoy no hay próximo cobro», con la visita siguiente en la lista. En una visita movida a mano en la base; no se esperó un mes de verdad.

### Las pruebas

En verde sobre 360332e57: `hogar-cierre-ui`, `plan-meses-colas`, `plan-pausa-sin-atrasos`, `plan-cobro-tarde`, `plan-visita-repuesta`, `plan-meses-dinero`, `plan-meses-ui`, `plan-fijos-cancelar`, `cotizado-vale`, `visita-garantia-ui`, `hogar-tope-ui`, `devolver-con-disputa-ui`, `ruta-dos-sesiones`, `urgencia-ui`, `no-pude-entrar-ui` y `solicitud-cerrada-ui`. Las tres últimas fallaron la primera vez por la copia: faltaba una foto, el tope de tiempo era corto, y la tercera espera a que el panel quede quieto, cosa que no pasa con el panel en vivo encendido como en el sandbox. Con él apagado, como en el CI, pasa. Conviene que esa prueba no espere así.

### Lo que no se vio

Stripe de verdad, un teléfono de verdad, los planes en inglés más allá de contratar uno, el Super Admin en inglés y el alta de un negocio de Hogar (la cubre el CI). Las visitas se adelantaron en la base para no esperar al día.
