# Lo que ve el cliente · plan de construcción

Dibujo aprobado y cerrado: LR (estilo «Limpio»), LV (mismas funciones) y LW, LX, LY, LZ, MA, MB, MC, MD y ME. **Cada sección empieza con su
«LISTO PARA CÓDIGO» (LP).** Dibujo: página «Lo que ve el cliente»; su fuente, sin fotos ni ilustraciones, en `docs/diseno/entrega/cliente-limpio/`.
Medido sobre `main` 231726f81.

## Qué se conserva y qué cambia
- **Se conserva:** las acciones del servidor, los precios, los cobros, los permisos, los plazos, las direcciones de cada página, los avisos y la ayuda.
- **Cambia:** el marco (`apps/web/app/(app)/AppShell.tsx`) y lo que se ve en cada página. Ningún monto, plazo ni regla sale del dibujo.
- **Antes de tocar una pantalla se saca la lista de lo que hace hoy** (LV) y se marca línea por línea en la entrega. Lo que no esté en el dibujo se
  conserva con el estilo nuevo, y se dice.
- **Interruptor `cliente.limpio`, apagado.** Con él apagado la app es la de hoy. Se enciende para todas las secciones servidas a la vez, para que nadie
  vea mitad y mitad; antes de encenderlo el fundador las mira en el sandbox.
- El estilo ya existe en `packages/ui` desde el paquete 1 del panel (LU): se amplía, no se hace otro. Las fotos de ejemplo del dibujo no entran en la app.

## Secciones
| # | Sección | Páginas de hoy (líneas) | Dibujo | Sensible | Modelo | Horas |
|---|---|---|---|---|---|---|
| 1 | Marco, barra, estilo, efectos; Inicio, Negocios, lista, Buscar, mapa y ciudad | `page`, `negocios`, `c`, `buscar`, `mapa`, `ciudad` (~2,900) | LX | No | Sonnet | 7 a 9 |
| 2 | Página del negocio con su barra de opciones, las 17 categorías, mayoreo, video y novedades | `n/[id]` (~18,000 con sus hojas) | LW, ME | Reservar y pedir pasan por las acciones de hoy | Sonnet; Opus en reservar | 12 a 15 |
| 3 | Pagar, Pedidos en vivo, Reservas, recibos y Mi cuenta | `pago`, `pedido`, `cita`, `reserva`, `cuenta`, `avisos` (~8,000) | LY, ME | Sí: dinero y datos personales | Opus | 10 a 12 |
| 4 | Comunidad y Eventos con sus boletos | `comunidad`, `eventos` (~5,000) | LZ | Boletos y transferir | Sonnet; Opus en boletos | 8 a 10 |
| 5 | Tiendas, supermercado, mercado con puestos, autos, casas, renta, plan de pagos | `n/…`, `mercado`, `puesto`, `apartado`, `renta`, `vis` (~2,500 y parte de 2) | MA, ME | Sí: retener y cobrar | Sonnet; Opus en cobros | 8 a 10 |
| 6 | Presupuestos, urgencias, Fogón, pastel, comida por semana y camiones | `pre`, `emergencia`, `solicitud`, `venta`, `pastel`, `semana`, `camiones`, `viaje`, `plan` (~3,200) | MB, MC | Sí | Opus | 8 a 10 |
| 7 | El Compa, Soporte y Ayuda; publicar, recuperar y pasar tu negocio | `compa`, `soporte`, `ayuda`, `publica`, `recuperar` (~2,900) | MD, ME | Sí: cuenta y dueño del negocio | Sonnet; Opus en el traspaso | 7 a 9 |

**Total estimado: 60 a 75 horas de trabajo y entre 1.3 y 1.7 semanas de tokens.** Es un estimado por tamaño. La única medida que hay es el paquete 1 del
panel: unas 8 horas de sesión (28 dic, de 3:50 a 11:30 UTC), sin contar el CI. Se corrige con lo que mida la sección 1.

## Orden
- **La 1 va sola:** pone el marco que usan todas.
- **Después, dos carriles a la vez:** 2 y luego 5 (tocan la página del negocio); 3, 4, 6 y 7 en el otro, en serie. Cada carril, en su rama; las dos suben por
  Integración, de una en una.
- Los paquetes 2, 3 y 4 del panel siguen esperando a que cierre su paquete 1 (LU). No comparten páginas con el cliente, solo `packages/ui`: quien necesite
  una pieza nueva allí la avisa antes.

## Cómo se cierra cada sección
- Lista de funciones de hoy, marcada entera. Sin una función perdida; si algo se quita, lo decide el fundador.
- Teléfono, tableta y computadora, ES/EN, con las capturas reales; accesibilidad y velocidad con los topes que ya existen (ninguno sube).
- Las pruebas de sus páginas corren con el interruptor apagado y encendido. Ninguna se quita ni se afloja. Nada sensible cambia sin su guardián y «al revés».
- Super Admin: el interruptor en Sistema y lo que cada pantalla refleja hoy. Ayuda (`docs/ayuda/`) puesta al día en la misma sección.
- El fundador la mira en el sandbox, con hasta cinco cosas para mirar, y da el OK antes de encender.

## No está en el dibujo y se conserva
Tamaño del vehículo, servicio a domicilio del taller, límites de solicitudes abiertas y por día, casa que no se ubica en el mapa, nota «Ya me pagó en
persona», varias tarjetas retenidas (MB); las páginas legales; el inglés en toda cadena.

## Comparado (BU)
Inicio, lista y página: DoorDash y Yelp. Pagar y pedido: DoorDash y Uber Eats. Cuenta: Fresha y Airbnb. Comunidad: Nextdoor y Facebook. Eventos: Eventbrite y
Posh. Tiendas y mercado: Instacart y Shopify. Autos y casas: CarGurus y Zillow. Presupuestos: Thumbtack y Angi. Ventas con fecha: Hotplate. Ayuda: DoorDash y Airbnb.
