# Panel del negocio nuevo · plan de construcción

Dibujo aprobado: LS (estructura) y LT (pantallas), estilo LR («Limpio»). **No se construye hasta el «LISTO PARA CÓDIGO» del fundador (LP).**
Dibujo en el lienzo «To'Latino · Pedidos (referencia)», página «Panel del negocio». Leído sobre `main` 0714df217.

## Qué se conserva y qué cambia
- **Se conserva:** las acciones del servidor, los permisos por parte (`d.partes`), los cobros, los plazos, las direcciones `/panel/...` y los avisos.
- **Cambia:** el marco y el menú (`apps/web/app/panel/Panel.tsx`), el pintor común (`packages/ui/src/panel/Bloques.tsx`) y el orden de cada pantalla.
- El pintor común dibuja casi todo el panel. Al cambiarlo, las secciones que el dibujo no trae (Fogón por dentro, Renta, Eventos, Colas,
  Inscripciones, Viajes, Autos, Licencias, Patrocinio…) toman el estilo nuevo con el orden que ya tienen. Reordenarlas pide su propio dibujo.
- El dibujo trae cuatro negocios: restaurante, barbería, taller y tienda. Las demás categorías usan el mismo menú con sus funciones.
- Interruptor `panel.limpio`, apagado: el panel de hoy sigue igual hasta que el fundador vea el nuevo servido. Se apaga y vuelve el de antes.

## Paquetes, en serie (tocan los mismos archivos)
| # | Qué trae | Sensible | Modelo | Horas | Tokens de una semana |
|---|---|---|---|---|---|
| 1 | Estilo en `packages/ui` (letra, botones, listas, hoja, barra de pasos, efectos), marco, menú por funciones, «Agregar función», ida y vuelta a To'Latino y a su página, Inicio y Pedidos con lo que ya hace el servidor | Sí: el menú decide qué ve cada empleado | Sonnet; menú y permisos, Opus | 12 a 14 | 28 % |
| 2 | Menú, Servicios y Productos con su ficha; Citas como agenda por empleado; Reservaciones y Delivery | No | Sonnet | 10 a 12 | 24 % |
| 3 | Clientes y Reseñas, Mensajes, Cobros y plan, Mi página con horario, Equipo, Ayuda | Sí: cobros y permisos se muestran | Sonnet; revisión de Opus | 8 a 10 | 20 % |
| 4 | Las cuatro funciones nuevas (abajo) | Sí | Opus | 10 a 12 | 25 % |

**Total: 40 a 48 horas de trabajo y cerca del 97 % de los tokens de una semana.** Es estimado por tamaño frente a los planes de Transporte y Hogar, no
una medida; no cuenta la espera del CI ni de turnos. Cada paquete se sirve y se cierra con el fundador antes de empezar el siguiente.

## Lo que hoy no existe en el servidor (paquete 4)
1. **«Mandar con DoorDash» a mano.** Hoy DoorDash sale solo, según «Si mi equipo no puede» o «Siempre». Reglas: mismo tope que cubre el negocio y mismas
   exclusiones; dice el costo antes de confirmar; un solo viaje vivo por pedido; no con un repartidor ya asignado; solo pagados con tarjeta. Guardián y «al revés».
2. **«Nueva cita» anotada por el negocio.** Mismo cupo y horario que la reserva del cliente, con candado; sin cobro; el aviso por SMS sigue las reglas de
   consentimiento; queda quién la anotó. Guardián y «al revés».
3. **Nota del equipo en la ficha del cliente.** Dato personal: solo la ve quien lleva Clientes, no la ve el cliente en su página, y entra en el mapa de
   datos (exportar y borrar). Guardián y «al revés».
4. **«Abierto» arriba para todo negocio,** con 15 o 30 minutos o cerrar por hoy. La pausa de pedidos y «Cerrar por hoy» ya existen; falta juntarlas y que valga
   para quien solo recibe citas, sin tocar lo ya reservado.

El repartidor de To'Latino se ve y dice «Todavía no está en tu ciudad»: apagado hasta la segunda etapa.

## Donde el dibujo cede ante la regla
- Cambiar la hora de una cita **propone** la hora y el cliente la acepta, como hoy; no se mueve sola.
- Apagar una función con trabajo sin terminar no se puede (LS). Los montos y comisiones salen del servidor, nunca del dibujo (LT).

## Triángulo, pruebas y cierre
- Super Admin: `panel.limpio` y los interruptores nuevos en Sistema; DoorDash a mano y las citas anotadas salen en la ficha del pedido y de la cita y en la auditoría.
- Pruebas: cada paquete ajusta las de su sección (hoy, 591 archivos de `pruebas/e2e` nombran el panel; casi todos lo usan de paso). No se quita ni se afloja ninguna.
- Capturas en teléfono, tableta y computadora, ES/EN, de los cuatro negocios. Ayuda (`docs/ayuda/panel-*.md`) en el mismo paquete.
- Numeración de migraciones: desde 1460, la reparte quien coordina.
- Comparado (BU): Pedidos con DoorDash y Square; agenda con Fresha; menú y «Agregar función» con Shopify y Square.
