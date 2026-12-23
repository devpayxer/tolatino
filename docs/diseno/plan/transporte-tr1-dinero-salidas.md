# TR-1 · Dinero y salidas de Transporte (23 dic, decisión GN)

Sale de `transporte-completa.md`, secciones 5 a 7. Las diez decisiones no cambian. Tablas y dinero: el motor de hoy (`lib/viajes.ts`, `lib/cobros.ts`); moldes: `lib/citas-salidas.ts` y `lib/citas-no-atendida.ts`.

## Con quién se comparó (BU)
Por buscador, no con sus páginas enteras: desde este entorno no abren. Cambia por país.
- **FlixBus:** si cancela, el cliente elige otra salida sin costo o todo su dinero ([ayuda](https://support.flixbus.com/global/en/delays-and-cancellations)). Se toma: las dos salidas en la misma pantalla.
- **Greyhound:** con 120 minutos de demora ya hay devolución ([ayuda](https://www.greyhound.com/help-and-info/travel-dilemmas/ticket-refunds-exchanges)). Se toma: un plazo fijo y dicho; el nuestro es de 60.
- **Uber Reserve:** si el chofer va muy tarde, avisa y se cancela sin costo; hay un rato gratis después de aceptar ([términos](https://www.uber.com/global/en/legal/uber-reserve-terms-of-use/)). Se toma: el aviso con botón y la hora de gracia.

## Lo que se vio en pantalla antes
Ficha y reserva de los cuatro tipos (asiento, privado, caja, mudanza), Hoy y Lo que vendes, en teléfono y computadora, ES/EN: son como dice el plan. «Tu viaje», el detalle del panel y el Super Admin no tenían viajes en la base: se miran al empezar la pieza 1, con viajes creados por sus pruebas.

## Reglas (cada una es una prueba)
| # | Regla | Dato |
|---|---|---|
| 1 | El negocio cancela un privado, una caja sin recoger o una mudanza, con motivo: vuelve todo. Una salida sin salir se cancela siempre, también pasadas 2 horas | |
| 2 | «No ha llegado»: a los 15 min, aviso y teléfono. Cancela y vuelve todo a los 30 (privado), 15 (aeropuerto) o 60 (salida). «Va tarde» cuenta desde la hora nueva | `viaje_aviso_min`, `viaje_nollego_priv_min`, `viaje_nollego_aero_min`, `viaje_nollego_salida_min` |
| 3 | Si el negocio marcó «Salió» o «Abordó», «no ha llegado» no devuelve solo: va al equipo; también si nadie marcó y ya pasaron 2 horas del final | `viaje_marca_h` |
| 4 | Si falló el negocio, no se cobra la mitad, cancele quien cancele | |
| 5 | Primera hora después de confirmar algo pedido con menos de 24 h: cancelar es gratis, si no ha salido | `viaje_gracia_min` |
| 6 | Nadie marca «Llegó»: recordatorio al negocio; a las 24 h, «¿Llegaste bien?». «No» va al equipo. A las 48 se cierra, con la ayuda abierta 7 días. Si el negocio ya no da servicio, vuelve entero | `viaje_pregunta_h`, `viaje_cierre_h` |
| 7 | La caja no se cierra sola | |
| 8 | Un precio de mudanza no se manda ni se acepta pasada su fecha, y se acepta la versión que se nombró | |
| 9 | Cambiar la hora o el precio de algo confirmado pide el OK del cliente; sin OK queda lo acordado. Un precio menor devuelve la diferencia. Uno mayor se cobra aparte y va con el resto de la mudanza (TR-6): hasta entonces la app no lo deja pedir | |
| 10 | Con el viaje o la caja en camino, el cliente conserva Llamar y Ayuda | |
| 11 | El negocio ve todo lo confirmado, no solo 2 días | |
| 12 | El equipo cancela o cierra con motivo y auditoría, y ve los viajes con la fecha pasada | |
| 13 | A la vez, gana uno: «no llegó» contra «Salió»; «llegó», cancelar, cierre y reclamo. Una sola devolución | |

## Piezas, en serie
1. Migración (datos, avisos ES/EN) y motor de cierre: `lib/viajes-salidas.ts`, reglas 1 a 7 y 13.
2. Reglas 8 y 9: `lib/envios.ts` y `lib/viajes.ts`.
3. Cliente: «Tu viaje» (reglas 2, 6, 9 y 10).
4. Negocio: cancelar con motivo, calendario de confirmados, cambios con OK (1, 9 y 11).
5. Super Admin (12), ayuda ES/EN y capturas.

Guardián con su «al revés» para dinero (reglas 1 a 9 y 13); revisión de otro modelo en dos miradas. Costo del plan: 10 a 12 horas y 25 % de los tokens de una semana.
