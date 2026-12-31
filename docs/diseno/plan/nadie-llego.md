# «No ha llegado nadie» tras «Llegué» (Hogar y Auto a domicilio)

31 dic. Un mandato, una subida. Costo: un día; entre 4 y 6 % de los tokens de la semana. Dinero: lo lee otra sesión antes de construir y otra vez al final.

## Qué falta
«No llegó» se puede decir hasta que el negocio marca «Llegué». Si lo marca y en la puerta no hay nadie, la persona solo tiene la Ayuda de una visita en marcha, que rebaja pero no cancela.
Las urgencias ya lo resuelven con «Buscar a otro» y no cambian.

## Con quién se comparó
- **DoorDash**, pedido marcado «entregado» que no llegó: se dice desde el mismo pedido, en Ayuda, y se investiga cada caso. **Se toma:** el botón está en Tu cita y la marca del otro no cierra la puerta. No se toma: el crédito en vez del dinero.
- **TaskRabbit**, no presentarse: la misma regla obliga a las dos partes y cuenta desde la hora de inicio. **Se toma:** el espejo; quien espera a la persona 10 minutos antes de «No había nadie» y quien espera al negocio, los mismos 10.
- **Uber**, cobro sin viaje: se elige el motivo en el viaje y hay quien recibe crédito. **Se toma:** un motivo ya escrito, sin buscarlo. **Se mejora:** se dice antes de tocar cuánto vuelve, a dónde y cuándo.
(DoorDash y TaskRabbit, de sus centros de ayuda; lo de Uber, de guías y foros, no de su página.)

## Cómo queda
Es el mismo reclamo que «No me atendieron» (motivo `noatendio`, ya con freno, plazo, barrido y Colas), dicho para una visita: **«No ha llegado nadie»**. No nace otro motor.
1. Tu cita, con «Llegó» marcado hace 10 minutos o más: botón «No ha llegado nadie». Antes de esos minutos, la hora desde la que se puede.
2. Al tocar: qué pasa ahora, el plazo del negocio y cuánto vuelve. Con dos letreros previos: llama o escribe al negocio, por si está en otra puerta.
3. El negocio recibe el aviso y contesta en la Ayuda: **«Tiene razón: cancelar»** o **«Sí estuve»**, con lo que pasó.
4. Acepta, o calla todo su plazo (el de siempre, con su horario) → la visita se cancela con la razón `nadie_vino`, vuelve todo lo pagado y, si era de un plan, se repone.
5. Dice «Sí estuve» → la visita sigue como estaba. La persona puede pedir que To'Latino lo revise.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Solo Hogar, y Auto si se pidió a domicilio (Belleza a domicilio marca «En atención», no «Llegó»), confirmada, en «Llegó», y hasta 7 días después. No se ofrece si la persona ya dijo que sí se hizo, si el negocio dijo que no se hizo, ni si la visita ya la revisa el equipo. |
| 2 | Desde `nadie_llego_min` minutos (Configuración, 10; de 0 a 60) contados desde «Llegué» o desde el inicio de la franja, lo que pase después: el espejo de «No había nadie». El servidor lo mira; la pantalla solo lo dice. |
| 3 | Con un estimado mandado, trabajo empezado o algo aprobado no se ofrece ni se acepta: queda la Ayuda de una visita en marcha. |
| 4 | En una urgencia no se ofrece: allí está «Buscar a otro». |
| 5 | Lo dice solo quien reservó. Contesta quien lleva las citas; aceptar cuando hay dinero cobrado pide el permiso de Cobros. |
| 6 | Con el reclamo abierto o en revisión, el negocio no manda estimado, no empieza, no cambia la hora y no marca «No había nadie». |
| 7 | «Sí estuve» libera los pasos, pero no «No había nadie»: nadie se queda el depósito por esa vía. Si la visita no se mueve en el doble de `cita_sinmarcar_h`, pasa sola al equipo, como toda visita empezada. |
| 8 | Aceptar o callar cancela y devuelve **todo**, una sola vez. La llave es la de la cita (`cx-<cita>`): si dos pasos coinciden, el candado de la cita deja pasar a uno y la llave impide otra devolución. |
| 9 | Si el negocio contesta en el mismo momento en que vence, gana quien tomó la cita primero; el otro no escribe nada. |
| 10 | Con una disputa del banco abierta no sale dinero de aquí y callar no cancela: espera al banco. Si el negocio acepta, la visita se cancela y el dinero lo decide el banco, como hoy en «No me atendieron». |
| 11 | La visita de un plan no lleva depósito: se repone una sola vez, en la misma transacción que la cancela. La de una garantía se puede volver a reservar. |
| 12 | Tras «Sí estuve» la persona puede pedir revisión. Si la visita sigue en «Llegó», se frena otra vez y decide el equipo: cancelar (y devolver todo) o cerrar el caso y que siga. Si ya avanzó, no se frena: se ve por la rebaja, como toda visita en marcha. |
| 13 | Una sola solicitud por cita. Si ya había otra Ayuda de esa visita, pasa a ser este reclamo y lo de antes queda guardado; si la tenía el equipo, sigue con el equipo y su caso ofrece cancelar. |
| 14 | **«Ya llegaron»:** la persona lo retira mientras no se haya cancelado. La visita sigue y el negocio recibe el aviso. Contra el barrido o el negocio, gana quien tomó la cita primero. |
| 15 | Se le cuenta al negocio como falta suya, igual que «No llegó», también en la ficha del negocio del Super Admin. |
| 16 | Con este reclamo abierto o en revisión, la visita sin marcar no abre otro caso en el equipo. |

## Las tres puntas
- **Persona:** Tu cita, Ayuda, El Compa y el aviso de cómo terminó.
- **Negocio:** aviso, tarjeta en Citas y las dos respuestas.
- **Super Admin:** Colas › Ayuda con su nombre propio y su decisión; los minutos, en Configuración.

## Archivos
`ayuda-etapa` (cuándo se puede y en qué etapa está), `citas-no-atendida` (cancelar, devolver, barrer, avisar), `cita-razones` (`nadie_vino` deja de ser prevista), `ayuda-cita`, `ayuda`, `citas-salidas`, `cita-silencio`, `compa/hoja`,
Tu cita y su Ayuda, `panel/Citas`, `admin/Colas`, `admin/acciones-colas`. Una migración (1472): la Configuración, cinco avisos y las razones que reponen una visita de plan en `plan_meses_calcular`. Ayuda ES/EN.
**Guardián** `nadieLlego` con su «al revés»: reglas 1 a 4, 6 a 8, 10, 12 a 14 y 16. **Pruebas:** `nadie-llego` (servidor, con dos pasos a la vez) y `nadie-llego-ui` (teléfono y computadora).
