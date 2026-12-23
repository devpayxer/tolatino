# Cobros con tarjeta para toda categoría que cobra (POR-7 y POR-6) · plan de una página

**Letra:** IV (carril ALTA, 23 dic). **Toca dinero.** Costo estimado: 1 día, ~3 % de los tokens de la semana.

## Qué pasa hoy
- «Cobros con tarjeta» solo abre para Comida y para quien tiene Eventos encendido. Las demás van a «Tu plan»: no tienen por dónde conectar su cuenta.
- Sin cuenta, el servidor cobra $0 de depósito (bien), pero el panel dice que el cliente lo ve, y las páginas de Fiestas, Noche, Cursos, Niños, Deporte,
  Oficios y Rentas anuncian un depósito que no se va a cobrar.

## Con quién se compara (BU)
| Líder | Qué hace | Qué se toma |
|---|---|---|
| Square Appointments | La cuenta se activa en el alta o después; sin ella no se cobra con tarjeta | El paso va en «Lo que sigue», se puede dejar para luego y la página funciona sin él |
| Fresha | El depósito se configura dentro de la política de reservas y pide activar los pagos | El aviso y el botón van donde se pone el depósito, no en otra pantalla |
| DoorDash | Deja armar todo y retiene lo que depende del paso que falta | Se guarda lo que el dueño puso y se enciende solo al activar la cuenta |

## Reglas (cada una es una prueba)
1. **Una sola lista** (`lib/cobros-modulos.ts`): módulo → categorías que cobran con él y qué cobra. De ahí sale si un negocio puede cobrar en la app.
2. La pestaña «Cobros con tarjeta» sale si algún módulo **encendido** cobra, o si el negocio ya tiene cuenta (su historia no se esconde). Si no, «Tu plan».
3. «Cuenta activa» = la misma condición con la que se cobra: `negocio_cuenta_cobro(...).cobra` y `pasarela.cuentaUsable`. Ninguna pantalla inventa otra.
4. Lo que el dueño pone se guarda igual. El estado «esperando tu cuenta de cobro» **se calcula** (monto > 0 y sin cuenta activa), no se guarda aparte: no
   puede quedar viejo. Al activarse la cuenta, el depósito rige solo; al perderla, vuelve a esperar. Sin migración.
5. Sin cuenta activa, **ningún** lector del cliente (ficha, buscador, reserva, preguntas) recibe el monto: el servidor manda 0. Una silla rentada mira la
   cuenta de esa persona, no la del local.
6. El panel, donde se pone un depósito: «Esperando tu cuenta de cobro: tus clientes no lo ven ni se les cobra», con botón a Cobros para quien los maneja;
   para quien no, «Pídeselo al dueño».
7. «Conecta tu cuenta de cobro» sale al publicar («Lo que sigue») y en Hoy («Lo que falta»), solo a quien maneja Cobros y solo si 2 y no 3.
8. Lo ya pagado o retenido no cambia: su monto vive en la operación y en `payments`, no en el ajuste.
9. La cuenta la conecta solo quien tiene «Cobros» (`accesoPanel(id, "pay")`): no se toca. La vista de solo lectura del equipo no la conecta.

## Piezas
1. Lista, `cuentaActiva()` y puerta de la página y de los menús (`page.tsx`, `Panel.tsx`; los enlaces que querían «Tu plan» lo dicen).
2. Lectores del cliente a 0 (Fiestas y su filtro «deposit», Noche, Inscripciones, Oficios, Rentas).
3. Avisos en el panel, «Lo que falta» en Hoy, «Lo que sigue» en el alta. Cobros nombra citas, inscripciones y rentas, no solo pedidos.
4. Semilla: un negocio **sin** cuenta por familia, con depósito puesto.
5. Guardián `cobrosParaTodos`: todo motor que retiene o cobra para un negocio está en la lista; todo lector público de un depósito pasa por la cuenta; todo
   editor de depósito pinta el aviso. Con su «al revés».
6. Recorrido: barbería y guardería recién publicadas → depósito en espera (el cliente no lo ve) → cuenta → depósito visible → reserva pagada →
   `payments` con destino a su cuenta y su línea en Cobros.

## Qué NO entra
Comisiones, calendario de pagos, cuentas de las sillas (3d ya existe), el alta de Stripe real.
