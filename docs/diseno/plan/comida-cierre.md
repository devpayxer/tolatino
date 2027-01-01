# Comida: el cierre, en un solo orden (1 ene 2027; NI, NL, MU)

Junta lo que falta de `comida-completa.md` con los dos inventarios (`docs/diseno/referencia/inventario-comida-cliente.md`, C-nº; `inventario-comida-negocio.md`, N-nº).
Borrador de la sesión que organiza: el orden y lo marcado «propuesta» los aprueba el fundador. «Está» sale de leer el código, no de recorrerlo: cada encargo lo comprueba antes de construir.
**Cerrada** (NL) = cada fila de los inventarios hecha o con decisión escrita, en cliente, panel y Super Admin; recorrida en teléfono y computadora; con su ayuda; y el OK del fundador.

## 1. Dibujos (carril `carril-comida-pantallas`, en serie)
| | Qué | Filas | Estado |
|---|---|---|---|
| 1 | Pedir mejor; el negocio (cocina, cierre, informes, tope, tramos, clientes) | C-29, 33, 41, 46, 79; N-35 a 37, 44, 67, 78, 79 | aprobados (MV, MY) |
| 1b | En camino, recoger, entregado, calificar | C-56, 71, 77, 99, 117; N-42 | aprobado (NM) |
| 1c | Ayuda, devolución al instante, recoger antes de cancelar | C-73, 74, 68; N-58, 59 | aprobado (NN) |
| Mesa | QR con tarjeta guardada (ND) | C-37; N-71 | aprobada (NO); falta dibujar el plazo de 24 h y quién puede cobrar |
| Eventos | Catering, chef y barra | C-38; N-72 | cliente aprobado (NP); negocio y Super Admin dibujados (tandas 5 y 6), esperando OK |
| 1d | **Lo que salió de los inventarios**, en un solo dibujo | sección 3 | dibujándose |

## 2. Construir, en serie donde toquen lo mismo (CF)
| | Mandato | Filas | Toca | Quién |
|---|---|---|---|---|
| 1 | Conectar 1 y 1b | las de arriba | permisos (Clientes, estrellas del repartidor), ubicación de quien recoge, propina mientras viene | Sonnet; lo sensible, Opus con revisión de otro modelo |
| 2 | C-3: devolución al instante con foto (NA), reclamo del negocio y recoger antes de cancelar (NG) | C-68, 74; N-57 a 59 | dinero | Opus + revisión |
| 3 | «Se me acabó»: preferencia del cliente y cambio propuesto por el negocio, con devolución de la diferencia | C-21, 66; N-52 | dinero | Opus + revisión |
| 4 | C-5b: disputa del banco a cargo del negocio, con aviso y pruebas | N-60 | dinero, en todas las categorías | Opus + revisión |
| 5 | Plazo de un pedido hecho con el local cerrado (LAUNCH 2582 y 2599) | — | dinero | comprobar primero si sigue abierto |
| 6 | C-5: impuesto | N-17 | dinero | espera al contador |
| 7 | Mesa QR (ND) | C-37; N-71 | dinero | Opus + revisión |
| 8 | Catering, chef y barra, conectar | C-38; N-72 | dinero | apagado hasta el contador |
| 9 | Lo de la sección 3 | | según la fila | |

Cada motor de dinero o permisos lleva antes su página de plan, su guardián y su «al revés», y nace apagado.

## 3. Lo nuevo de los inventarios: propuesta
**Antes de abrir, por valor:**
- Cliente: código del portón y aviso de apartamento (C-9); cambiar indicaciones o dirección ya enviado (C-64); segundos para arrepentirse (C-55); pedidos anteriores en Comida (C-11); mis cupones a la vista (C-48); compartir el seguimiento (C-63); ofrecer otros si no contestan (C-97); traducir el chat del repartidor (C-95); cambiar la tarjeta con el pedido en curso (C-96); recuperar la cuenta con el correo (C-5; permisos, en todas las categorías); «se piden juntos» (C-112); sordera o cómo contactarme (C-115, dato personal).
- Negocio: ticket e impresión (N-36; el dibujo está en la parte 4); pausa sola y llamada si no contestan (N-23, 32); descuentos propios con tope (N-63); estado de cuenta mensual y dónde está el 1099-K (N-75, 76); «te falta para vender» y pedido de prueba (N-7); enlace «Pedir» para su web e Instagram (N-70); combos y libras cobrando (N-11, C-22).

**Después de abrir (propuesta; decide el fundador, todo junto):** mapa de recoger cerca (C-15), foto de la puerta (C-32), El Compa que recomienda (C-92), repetir por semana (C-103), calificar cada plato (C-111), enseñar qué ve de mí el repartidor (C-114), escanear tarjeta (C-104), gustos (C-105), 2 pasos del cliente (C-108), familia y trabajo (C-53, 54), modo oscuro (C-88), fidelidad propia (N-68), calidad de la tienda (N-80), anuncios por clic e informe de promos (N-64, 65), campañas a clientes (N-69), varias sucursales juntas (N-83), reseñas con código (N-62).
**Hacer no, o poco valor (propuesta):** prioritario (C-30), adorno de regalo (C-34), listas propias (C-81), voz del teléfono (C-89), calorías (C-106), recorrido de videos (C-107), programas de socios (C-118), verificar identidad fuera del alcohol (C-116), varias cuentas (C-109), pedir por texto (C-110), zonas dibujadas (N-45).
**Ya se decidió que no o después, y NI pide mirarlo otra vez:** pedido en grupo (C-35), dos tiendas en un viaje (C-36), cambiar platos antes de cocinar (C-65), membresía (C-50), carritos entre aparatos (C-25), crédito o tarjetas de regalo (C-49), entrar con Apple o Google (C-3), PayPal y Venmo (C-42), anuncios en el pedido (C-93). Recomendado: no cambiar ninguna antes de abrir.

## 4. Lo que espera a otros (se deja listo y apagado)
- Telnyx (llamadas de «Nadie abre», C-72, N-49: el motor existe; BLOQUEA abrir). Stripe de verdad (N-4). Contador (C-5 y eventos). Abogado (alcohol, garantía de mesa, llamada automática). DoorDash Drive (9dd).
- El día de abrir: `panel.en_vivo` en producción (N-21).

## 5. Después de las pantallas
Pedido en la pantalla bloqueada (NH, C-58): su página de plan con costo.

## 6. Cierre
Recorrido completo de las seis familias en el sandbox, teléfono y computadora, ES y EN, cliente, panel, repartidor y Super Admin; cada «TENEMOS» de los inventarios se toca de verdad; ayuda escrita; comparación final; OK del fundador.

## Costo
De `comida-completa.md` (% de los tokens de una semana): C-3 22, C-5 12, C-5b 14; el recorrido y cierre (C-12), 20. Conectar las pantallas, «se me acabó», la mesa con ND y la sección 3 no estaban en ese plan: cada encargo da su costo en su página antes de empezar.
