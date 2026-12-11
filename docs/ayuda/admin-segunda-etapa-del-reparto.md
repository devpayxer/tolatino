# Super Admin › La segunda etapa del reparto · Super Admin › The second stage of delivery

_Pantallas: Sistema › Flags (los siete interruptores «Segunda etapa» (incluye repartidor.dinero, el dinero del independiente)), Transacciones › Envíos y Mandao, Repartidores y Colas (papeles y antecedentes). Permisos: ver con «Sistema: ver»; los interruptores solo los cambia «Sistema: editar», y los de la segunda etapa no se cambian desde aquí mientras dure la etapa 1. Versión: 11 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **El reparto tiene una etapa** (1 o 2). Hoy es la **etapa 1**: pedidos con el repartidor del negocio. La **etapa 2** suma lo que hoy está apagado: el repartidor independiente de To'Latino, Envíos, Mandao, la llamada con número oculto, el chat del cliente y «Cobrar ahora».
- **Sistema › Flags** enseña esos siete interruptores con la etiqueta **«Segunda etapa»**, atenuados y sin palanca ni editor, con la razón al lado. Se ven para no perderlos de vista; no se encienden.
- **Lo cierra el servidor, no solo la pantalla.** Con la etapa 1: la base los cuenta apagados aunque su fila diga que están encendidos; no deja encender ninguno (ni a mano ni desde la app); y las acciones de esas funciones (pedir un Mandao, abrir un link, las del panel de Envíos, subir papeles del alta, «Cobrar ahora», la llamada oculta y el chat) responden «Esto llega en la segunda etapa» aunque alguien las llame directo. Apagar uno siempre se puede.
- **Nada se borra.** Los datos, las pantallas y las pruebas de la segunda etapa siguen en el producto, solo cerrados.

## Cómo se usa
1. Para ver el estado, entra a **Sistema › Flags**: los siete salen con «SEGUNDA ETAPA».
2. **No hay nada que encender.** Si alguien te pide activar uno, la respuesta es que se decide con la etapa, no con el interruptor.
3. Para abrir la segunda etapa hace falta la **decisión del fundador** y una migración que cambie la etapa a 2. Después de eso los interruptores se encienden por ciudad desde Flags, como cualquier otro.

## Qué pasa en cada caso
- **Intentas encender «Mandao» desde Flags.** No tiene palanca. Si tenías la pantalla abierta de antes, el servidor contesta «Esto llega en la segunda etapa» y no cambia nada ni deja renglón de auditoría.
- **Hay un Envío o un Mandao viejo (de pruebas).** Sus links no abren. Lo ya cobrado o por devolver se sigue pudiendo cancelar y devolver desde Transacciones; esas acciones de corrección no se cierran.
- **En el entorno de pruebas** la etapa vale 2 para poder probar todo; en producción vale 1.

## Preguntas frecuentes
**¿Por qué no puedo encender «Cobrar ahora»?** Es del independiente, que es de la segunda etapa.

**¿Se pierde algo al apagarlo?** No: no se borra nada, solo se cierra.

**¿Quién cambia la etapa?** Solo una migración con la decisión del fundador. No hay botón.

## English

### What it does
- **Delivery has a stage** (1 or 2). Today it is **stage 1**: orders with the business's own driver. **Stage 2** adds what is off today: the To'Latino independent driver, Shipments, Mandao, the hidden-number call, the customer chat and «Cash out now».
- **System › Flags** shows those seven switches with the **«Second stage»** label, dimmed, with no toggle or editor, and the reason next to them. They are visible so they are not forgotten; they cannot be turned on.
- **The server closes it, not just the screen.** In stage 1: the database counts them as off even if their row says on; it does not let anyone turn one on (by hand or from the app); and the actions of those features (ordering a Mandao, opening a link, the Shipments dashboard ones, uploading sign-up papers, «Cash out now», the hidden call and the chat) answer «This arrives in the second stage» even if someone calls them directly. Turning one off is always possible.
- **Nothing is deleted.** The data, the screens and the second-stage tests stay in the product, just closed.

### How to use it
1. To see the state, open **System › Flags**: the seven show «SECOND STAGE».
2. **There is nothing to turn on.** If someone asks you to turn one on, the answer is that it is decided with the stage, not with the switch.
3. Opening the second stage takes the **founder's decision** and a migration that sets the stage to 2. After that the switches are turned on by city from Flags, like any other.

### What happens in each case
- **You try to turn «Mandao» on from Flags.** It has no toggle. If you had the screen open from before, the server answers «This arrives in the second stage» and changes nothing, leaving no audit line.
- **There is an old Shipment or Mandao (from tests).** Its links do not open. What was already charged or is owed back can still be cancelled and refunded from Transactions; those correction actions are not closed.
- **In the test environment** the stage is 2 so everything can be tested; in production it is 1.

### FAQ
**Why can I not turn on «Cash out now»?** It belongs to the independent driver, which is second stage.

**Is anything lost by turning it off?** No: nothing is deleted, it is only closed.

**Who changes the stage?** Only a migration with the founder's decision. There is no button.
