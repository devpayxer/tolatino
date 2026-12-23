# A-2 · El panel se entera — plan de una página (23 dic, decisión EA)

**Qué deja hecho:** con el panel abierto, lo nuevo aparece solo y suena hasta que alguien lo atiende. Y tres textos de dinero dejan de decir lo que no es (D1, D3 y el impuesto), y el buscador deja de prometer «Ordenar» (S8).
**Costo:** 4 a 5 horas y 9 % de los tokens de la semana. **Sale después de A-1** (se construye encima).

## Contra las grandes (BU)
- **Uber Eats Orders:** con la app abierta, un pedido nuevo suena y la pantalla destella ([guía](https://merchants.ubereats.com/au/en/academy/orders)). Tomamos: franja arriba, en cualquier sección, no solo en Pedidos.
- **Deliveroo Partner Hub:** suena cada pocos segundos hasta aceptar, y avisa que el sonido depende del navegador ([ayuda](https://help.deliveroo.com/en/articles/3823002-faqs-live-orders-partner-hub)). Tomamos: repetir hasta que se atienda, y decir claro si el sonido está apagado.
- **DoorDash (tableta):** el volumen se elige en el propio tablero ([ayuda](https://help.doordash.com/en-us/merchants/article/tablet-order-manager-overview)). Tomamos: el interruptor vive en el panel.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Con el panel a la vista, un pedido, encargo, pedido del mercado, apartado, cita o mesa que entra o cambia se ve en 5 segundos o menos, sin tocar nada |
| 2 | El aviso no lleva datos: solo «algo cambió en este negocio y en qué parte». La pantalla vuelve a leer lo suyo con sus permisos de siempre |
| 3 | Solo escucha quien es del negocio; si pierde el acceso con el panel abierto, se corta. Quien no tiene permiso de una parte no recibe aviso ni sonido de esa parte. La vista del equipo de To'Latino se refresca y no suena |
| 4 | Si se cae la conexión, el panel pregunta cada 15 segundos y al volver se pone al día. Al despertar la pantalla, también |
| 5 | Refrescar nunca borra lo que la persona está escribiendo ni cierra una hoja abierta |
| 6 | Suena lo que espera una respuesta (sin aceptar), cada pocos segundos, hasta aceptar, rechazar o vencer. Lo aceptado solo, una vez. Un cambio de estado no suena |
| 7 | El sonido se activa con un toque, por aparato. Apagado o bloqueado por el navegador, se dice. Con dos pestañas abiertas suena una |
| 8 | La pantalla se mantiene encendida solo con el sonido activado y donde el aparato lo permite |
| 9 | Un interruptor en Configuración lo apaga entero; apagado, el panel queda como hoy |
| 10 | D1: Mi cuenta dice cómo se paga de verdad (tarjeta retenida, cobrada, efectivo o en el local) y, si se canceló, «No se cobró» solo si no se cobró; si se devolvió, «Devuelto» |
| 11 | D3: el carrito no afirma efectivo si al pagar viene la tarjeta, y nombra los cargos que se suman al pagar |
| 12 | El impuesto: «El precio que ves es el que pagas en la caja» se quita donde el impuesto se suma. Confirmado por Auto: lo pagado en la caja no lleva impuesto en la app (lo suma la tienda); lo pagado en línea o con envío sí. Texto propuesto: «Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.» También en `n/[id]/Tienda.tsx:75`. ES y EN |
| 13 | S8: «Ordenar» sale solo si ese negocio recibe pedidos ahora o en otra hora; si no, «Ver menú» |
| 14 | Mercados respeta su panel al pedir: con «Pausar pedidos» o «Cerrar por hoy» no entra ningún pedido (tampoco para mañana) y el cliente lo lee antes de enviar; «Mucho trabajo» corre la primera hora que se ofrece |
| 15 | **No entra aquí, va justo detrás:** el pedido programado con el local cerrado (Comida y Mercados) deja de vencer a los 10 minutos de reloj. Usa `plazo_negocio` (migración 0596 de Auto), con tope siempre; al cliente se le dice cuándo le contestan. Antes de cerrar Comida (LAUNCH) |

## Cómo
- Disparadores en `operations` (y donde vivan citas, mesas y apartados) con `pg_notify('panel', negocio|parte)`; una conexión por proceso y SSE, el patrón de `lib/puerta-vivo.ts` y `app/api/puerta/vivo`. Migración 0568.
- `app/panel/EnVivo.tsx`: escucha, junta cambios (250 ms), refresca y suena. El sonido se genera como en `(puerta)/puerta/Escanear.tsx`; sin archivos ni servicios nuevos.
- D1: `lib/mi-cuenta.ts` trae forma y estado del pago; `cuenta/pedidos/Pedidos.tsx`. D3: `n/[id]/MenuCliente.tsx`. Impuesto: `apartar/Apartar.tsx`, `apartado/[num]/ApartadoEstado.tsx`, `lib/onb/cadenas.ts`. S8: `lib/tarjeta.ts`.

## Piezas, en serie
1. Base y aviso en vivo, con permisos (Opus) · 2. Panel: refresco, sonido y franja (Sonnet) · 3. D1, D3, impuesto y S8 (Sonnet) · 4. Interruptor, ayuda ES/EN, guardián de los permisos del aviso y capturas (Sonnet). Revisión de otro modelo: permisos y datos de la pieza 1; textos de dinero de la 3.

## Casos límite
Dos personas aceptan a la vez (el que llega segundo ve «ya lo aceptó…» y deja de sonar) · 30 pedidos juntos = un refresco · negocio con varias sucursales abiertas en dos pestañas · pedido que vence mientras suena · celular en silencio (el aviso del teléfono sigue como hoy) · la cita del día siguiente entra pero no suena de noche si el negocio está cerrado.
