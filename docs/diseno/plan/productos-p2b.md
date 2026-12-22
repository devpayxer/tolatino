# Productos P-2b: la entrega de los encargos con fecha

Mandato que sigue a P-2 (el motor `lib/encargos.ts` ya guarda `modo`). 22 dic; revisado por otro modelo antes de construir: **«Los cambios de la revisión» mandan** sobre lo de abajo.

## Qué se construye
Quien encarga elige **Recoger** o **Entrega** en la hoja de fecha. Con entrega ve su dirección, el cargo de envío y la propina, y el día y la franja en que
llega. El negocio lo ve en su agenda como «Entrega», lo prepara antes y lo lleva con **su propio repartidor**.

## Con quién se comparó (BU)
- **1-800-Flowers:** promete el día y un horario amplio (9 AM a 8 PM, hora de quien recibe) y deja las flores en la puerta si nadie abre, **menos la comida**
  ([preguntas](https://1800flowers.com/customer-service-faq)). Se toma: franja, no minuto exacto; la comida se entrega en la mano.
- **Goldbelly:** la fecha se elige al pagar; un daño se reclama con fotos ([política](https://help.goldbelly.com/hc/en-us/articles/224269707-What-is-your-Return-Policy-)).
  Se toma: fotos para reclamar. No se toma: «venta final» para un producto dañado.
- **DoorDash Drive:** entregas programadas por hora o por franja; no publica cuántos días antes ni reglas para pasteles
  ([guía](https://developer.doordash.com/docs/drive/how_to/schedule_deliveries)). Por eso el respaldo queda fuera de P-2b.

## Los cambios de la revisión (mandan)
**Recortes:** (a) Tiendas sale a su propio mandato (el reparto propio no conoce los apartados: 10 archivos, SQL y un guardián); aquí, solo Comida, y Tiendas dice «solo para recoger».
(b) No se cambia la dirección: mientras cancelar sea gratis, se cancela y se encarga otra vez. (c) No hay «proponer recoger» ni devolución parcial: si el negocio no puede entregar, cancela y todo
se devuelve (ya existe). Así ni el modo ni los montos cambian después de guardar. (d) La ayuda conserva su plazo de 7 días.
1. **El repartidor pasa por las mismas puertas que el panel** (`pasoRepartidor`): recoger y salir exigen el día, «Listo» y el cobro hecho; entregar intenta cobrar y, si sigue pendiente, no entrega.
   La base también lo exige: un encargo con entrega y el cobro retenido no pasa a en camino ni a entregado.
2. **«Listo» vale también para entrega** en un encargo (`DESDE`, hoy solo recoger), y «En camino» exige «Listo».
3. **Quién lo puede tomar:** una sola regla en `reparto-comun.ts` (no es encargo, o está listo **y** ya es su día en la hora del negocio), dentro de `listoParaRepartoSql` (ofertas), y además en
   `asignarSolos`, `asignarRepartidor`, `misEntregas`, la cuenta de activos, `empezar` (ruta) y el «En camino» del panel. DoorDash queda fuera al no congelar su regla: se prueba, no se toca.
4. **Si nadie abre:** el repartidor lo anota (ya existe) y el negocio decide: otro intento ese día, entregarlo en el mostrador sin cambiar el modo, o cancelarlo mientras se pueda. Envío y propina
   no se devuelven por un viaje que se hizo. La pantalla lo dice antes de encargar.
5. **Avisos y promesa:** «Va en camino» para encargos (plantilla nueva, hoy no sale); lo prometido, la franja de una hora de su fecha (hoy se guardan 10 minutos), también en reseñas.
6. **Horario:** no hay uno de entrega; la franja va de abrir + viaje a cerrar − el margen del último delivery, y cabe entera. El viaje mueve la hora de «listo», no los días de anticipación.
7. **Total completo:** subtotal − cupón + impuesto + envío + propina + cargo de servicio + pedido pequeño. Con entrega, sin tarjeta no hay encargo aunque el negocio tome efectivo al recoger.
8. **En la mano:** no se ofrece «déjalo en la puerta»; el código o la foto son obligatorios en un encargo aunque el negocio no pida prueba en los demás.
9. **Quién ofrece entrega:** negocio que entrega con su equipo y tiene al menos un repartidor activo; ni «app externa» ni «DoorDash siempre».
10. **Dirección:** hasta aceptar, el panel enseña código postal y millas; después, completa. Al repartidor, el día, ofrecido o asignado, como en los demás pedidos. Una cuenta borrada con el
    encargo vivo conserva la dirección hasta terminar, y se comprueba.
11. **Ayuda:** «No llegó» se abre al pasar la franja, aunque nadie marcó entregado; foto privada opcional para «llegó dañado»; en un encargo se devuelve o se acuerda, sin reposición automática para hoy.
12. También tocan: `encargos-ciclo.ts`, `encargos-panel.ts`, `avisos.ts`, `resenas.ts`, `ayuda.ts`, `app/panel/Pedidos.tsx` y los textos que hoy dicen «solo para recoger».

**Comprobaciones que cambian:** fuera la 4 y la 7. Se añaden: el repartidor y el panel no salen ni entregan sin día, «Listo» y cobro (por las dos puertas y en la base); marcar «Listo» días antes no lo ofrece;
se apaga la entrega o se quita al repartidor después de aceptar; la franja pasa sin salir (se avisa y hay salida); la dirección no se ve completa antes de aceptar.

## Reglas
1. **Se ofrece** solo si el negocio hace entregas con su equipo, el producto se puede llevar, y la dirección cae en su zona. La zona se comprueba al elegir la dirección, no al pagar.
2. **Solo tarjeta.** Producto + impuesto + envío + propina se retienen juntos al encargar y se cobran juntos al aceptar. Lo que se enseña es lo que se retiene.
3. **Cargo de envío:** el del negocio (`fee`, gratis desde `free_over`, mínimo), congelado al encargar. Nunca la regla de DoorDash.
4. **Franja de una hora** dentro de su horario de entrega. La preparación empieza contando la anticipación **y** el viaje (`travel_min`).
5. **Cambiar la dirección** hasta que empieza la preparación (`cancel_until`), dentro de la zona; el total no cambia. Después, solo hablando con el negocio.
6. **El repartidor** se asigna u ofrece solo el día de la entrega y con el encargo «Listo». Ni la asignación automática, ni las ofertas, ni el respaldo de DoorDash lo toman antes, ni
   lo toma nunca DoorDash. La cuenta de «activos» del repartidor no incluye encargos de otros días.
7. **La entrega es en la mano**, con el código o la foto que ya existen. Si nadie abre: el repartidor llama, espera lo de siempre y vuelve al negocio; el encargo queda para recoger ese día.
8. **Si el negocio no puede entregar:** lo cancela (devolución completa, envío y propina incluidos) o le propone recogerlo; si la persona acepta, se devuelven envío y propina. Nunca lo cambia solo.
9. **Dañado, equivocado o no llegó:** desde la ayuda del pedido, el mismo día, con foto. El negocio repone o devuelve; si no contesta en 24 horas, decide el equipo.
10. **Datos:** la dirección se ve en el panel desde que se acepta; el repartidor, solo el día y con la entrega asignada; nunca ve el texto ni la foto personalizados.
11. **Sin cobro no sale:** con el cobro pendiente no se puede poner «En camino» ni entregar.

## Dónde toca
`lib/encargos.ts` (`reservarEncargo`, hoy rechaza `delivery`; `plazos`; `cambiarDireccion` nueva) · `lib/pedir.ts` (rama `delivery` de `crearPedido`: con encargo no mira si entrega *ahora*,
usa la franja, y sin `reglaDriveDe`) · `lib/pedidos.ts` (`cambiarPaso`: `encamino`) · `lib/repartidor-auto.ts`, `repartidor-ofertas.ts`, `repartidor.ts`, `drive-despacho.ts` (el filtro del día en
`lib/reparto-comun.ts`, un solo lugar) · hoja de fecha, revisar, seguimiento y agenda · Super Admin: modo en Transacciones y en la agenda. Migraciones: 0552 a 0554.

**Tiendas** usa `operations.kind = 'hold'`, que el reparto propio no conoce (`KIND_REPARTO` = pedido y mercado). Ampliarlo toca ruta, ganancias, llamadas y pruebas de entrega: va como última
pieza, y si la revisión lo ve caro sale a su propio mandato. Hasta entonces, Tiendas sigue solo para recoger y lo dice.

## Comprobaciones (cada una, una prueba)
1. Dirección fuera de zona, sin punto en el mapa o de otra persona: no se encarga. 2. Total visto = retenido = cobrado, con envío, propina, impuesto y cupón. 3. Precio o envío cambiado entre la
pantalla y el pago: se avisa y no se retiene. 4. Cambiar la dirección dos veces a la vez, o contra «empieza la preparación»: gana una y nunca fuera de zona. 5. Antes del día no aparece en ofertas,
en la asignación automática ni en el barrido de DoorDash. 6. Cancelar o no poder entregar devuelve envío y propina, una sola vez. 7. Pasar a recoger devuelve exactamente envío y propina, una vez.
8. Con el cobro pendiente no sale. 9. El repartidor no lee lo personalizado. 10. Cambio de hora y franja al cierre. 11. Un pedido normal de hoy no cambia en nada.

## Piezas
1 motor y dinero (Opus) → 2 reparto: el filtro del día y «En camino» (Opus) → 3 pantallas de quien encarga, panel y equipo (Sonnet) → 4 ayuda ES/EN → 5 Tiendas, si la revisión la deja.

## No entra
DoorDash u otro respaldo · efectivo · entregar a otra persona como regalo, con tarjeta escrita (va con florerías, carril Servicios) · envío por paquetería.

## Costo
1.5 a 2 días y unos 12 % de los tokens de la semana (estimado, no medido).
