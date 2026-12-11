# Super Admin › Abrir el código de entrega de un tramo · Open a leg's delivery code

_Pantallas: Transacciones › Envíos y Mandao › el detalle de un envío (cada tramo). Permisos: ver con «Transacciones: ver»; abrir el código con «Transacciones:
aprobar» (el mismo de «Quitar y reasignar»). Versión: 7 dic 2026. Audiencia: equipo. Tema: equipo._

## Qué hace
- **El código de entrega** es el de 4 números que dice quien recibe y que el repartidor escribe en la puerta. Si el repartidor se equivoca cinco veces, el
  código se **bloquea** y ya no puede escribirlo; su app deja de pedirlo, dice que se bloqueó y le deja «Problema». Quien recibe (en su link), quien lo
  pidió (en su app) y el negocio (en su panel) ven también que se bloqueó, sin el código.
- **Encontrarlos:** en la lista de Envíos y Mandao, el filtro **Código bloqueado** (con cuántos hay ahora, de las ciudades de tu rol) junta los envíos con un
  tramo en la entrega y el código bloqueado; cada fila lo dice con **CÓDIGO BLOQUEADO**.
- **Abrir el código** (en el detalle del envío, en el tramo bloqueado): reinicia los intentos a cero para que el repartidor lo escriba otra vez. El código no
  cambia. Pide **motivo** (de 3 a 200 letras), queda en la **auditoría** y en el historial del tramo (cuántos intentos llevaba y cuándo se bloqueó; nada se
  borra), y al repartidor le llega el aviso «Ya puedes escribir el código».
- **Solo se abre una vez por tramo.** Si se vuelve a bloquear, ya no se abre: si no puede entregar, el repartidor marca «Nadie recibe» y lo lleva de vuelta.
  Así nadie adivina el código a base de aperturas.
- **Nunca se ve el código.** Ni al abrirlo ni en el detalle: la pantalla solo dice si está bloqueado, quién lo abrió, cuándo y por qué.
- **Lo decide el servidor.** Aunque alguien mande la petición a mano, la base vuelve a comprobar el permiso, la ciudad, que no sea lo suyo, el motivo y que de
  verdad esté bloqueado, y no deja abrir dos veces a la vez.

## Cómo se usa
1. Abre Transacciones › Envíos y Mandao, toca **Código bloqueado** y entra al envío.
2. En el tramo, si dice «El código de entrega está bloqueado…», toca **Abrir el código**.
3. Elige o escribe el motivo (por ejemplo, «El repartidor y quien recibe confirman que se equivocó al escribirlo») y confirma.
4. Pídele a quien recibe que le diga el código otra vez al repartidor.

## Qué pasa en cada caso
- **Sin «Transacciones: aprobar» o de otra ciudad:** no sale el botón y, si se intenta, se niega.
- **Un envío tuyo o de un negocio tuyo (lo pediste, lo llevas o es de tu negocio):** no lo abres; lo decide otra persona del equipo.
- **El código no está bloqueado:** no hay nada que abrir y se dice.
- **El tramo ya no está en la entrega (entregado, de vuelta o cancelado):** no hay código que abrir y se dice.
- **Ya se abrió una vez:** no se abre otra vez; el detalle lo dice.
- **Sin motivo:** no se abre.
- **Dos personas del equipo a la vez:** solo una lo abre; la otra recibe «ya se abrió una vez».

## Preguntas frecuentes
- **¿El repartidor se entera?** Sí: le llega el aviso «Ya puedes escribir el código» con el número del envío.
- **¿Se pierde lo que ya intentó?** No: el historial queda (cuántos intentos llevaba y cuándo se bloqueó). Solo se reinician los intentos que cuentan.
- **¿Puedo ver o cambiar el código?** No. Solo quien recibe lo ve.

## English

_Screens: Transactions › Deliveries and errands › a delivery's detail (each leg). Permissions: view with «Transactions: view»; open the code with «Transactions:
approve» (the same as «Remove and reassign»). Version: Dec 7, 2026._

### What it does
- **The delivery code** is the 4-digit code the recipient says and the driver types at the door. If the driver gets it wrong five times, the code **locks** and
  they can no longer type it; their app stops asking for it, says it locked and leaves them "Problem". The recipient (on their link), the requester (in their
  app) and the business (in its dashboard) also see that it locked, without the code.
- **Finding them:** on the Deliveries and errands list, the **Code locked** filter (with how many there are now, in your role's cities) gathers the deliveries
  with a leg at the drop-off and a locked code; each row says **CODE LOCKED**.
- **Open the code** (on the delivery's detail, on the locked leg): resets the attempts to zero so the driver can enter it again. The code does not change. It asks
  for a **reason** (3 to 200 characters), goes in the **audit log** and in the leg's history (how many attempts it had and when it locked; nothing is deleted),
  and the driver gets the notice "You can enter the code again".
- **It only opens once per leg.** If it locks again it does not open: if they cannot deliver, the driver marks "No one is there" and takes it back. That way
  nobody can guess the code by repeated openings.
- **The code is never shown.** Not when opening it nor on the detail: the screen only says whether it is locked, who opened it, when and why.
- **The server decides.** Even if someone sends the request by hand, the database checks again the permission, the city, that it is not their own, the reason
  and that it is really locked, and it does not let two openings happen at once.

### How to use it
1. Open Transactions › Deliveries and errands, tap **Code locked** and go into the delivery.
2. On the leg, if it says "The delivery code is locked…", tap **Open the code**.
3. Pick or write the reason (for example, "The driver and the recipient confirm it was a typing mistake") and confirm.
4. Ask the recipient to tell the driver the code again.

### What happens in each case
- **Without «Transactions: approve» or in another city:** no button, and if tried it is refused.
- **Your own delivery or one from your business (you requested it, deliver it or it is your business):** you cannot open it; another team member decides.
- **The code is not locked:** nothing to open, and it says so.
- **The leg is no longer at the drop-off (delivered, going back or cancelled):** there is no code to open, and it says so.
- **Already opened once:** it does not open again; the detail says so.
- **No reason:** it does not open.
- **Two team members at once:** only one opens it; the other gets "already opened once".

### Frequently asked questions
- **Does the driver find out?** Yes: they get the notice "You can enter the code again" with the delivery number.
- **Is what they already tried lost?** No: the history stays (how many attempts and when it locked). Only the counting attempts reset.
- **Can I see or change the code?** No. Only the recipient sees it.
