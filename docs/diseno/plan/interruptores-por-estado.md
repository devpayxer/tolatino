# Interruptores por estado y ciudad (decisión DI) · plan (carril PAÍS, paquete E, 23 dic)

**Pedido.** Cinco formas de vender que necesitan abogado llevan su interruptor, por estado y ciudad, en el Super Admin. Apagar detiene solo lo **nuevo**; lo que está en curso termina. Bloquea abrir (LAUNCH, DI).
Migraciones 0787–0789. En las cinco ciudades de hoy siguen encendidas: nada cambia.

## Comparación (BU)
- **Klarna y Affirm:** el financiamiento se ofrece o no según el estado de la persona, y el resto de la tienda sigue igual. Se toma: se apaga la forma de pago, no el negocio ni el producto.
  [Affirm: licencias por estado](https://www.affirm.com/licenses) · [Klarna en Puma](https://us.puma.com/us/en/help/klarna)
- **Turo:** las reglas son por el estado donde está el vehículo. Se toma: manda el lugar del negocio. No se halló cómo trata lo ya reservado cuando un estado lo prohíbe; lo nuestro lo decide DI.
  [Turo: reglas por estado](https://help.turo.com/en_us/car-sharing-regulations-SJTQH4lV5.md)

## La regla
Tabla `formas_por_lugar` (forma, estado, ciudad o nula, abierta, motivo, quién, cuándo) y **una** función, `forma_abierta(forma, negocio)`: manda la fila de la ciudad; si no hay, la del estado; si no hay ninguna, **cerrada**
(DG: un estado sin su regla queda apagado). La 0787 abre las cinco en PA. El estado es el de la **dirección** del negocio y, sin dirección, el de su ciudad. No se usa `feature_flags`: va por ciudad y con tope de 20, sin estados.
La pausa de un módulo tampoco sirve: apagaría todas las citas o toda la tienda.

## Qué corta cada uno
| Forma | Se corta (nace algo nuevo) | Deja de ofrecerse | No se toca |
|---|---|---|---|
| Renta con depósito | `apartarRenta` (`rentas.ts:105`); poner a la vista un artículo con depósito (`acciones-rentas.ts`) | ficha, `tiendaPublica`, buscador | recoger, devolver, daño, renovar la retención, «un día más» |
| Financiamiento de autos | la solicitud «precalificar» de un **dealer** (`visitas-inm.ts:182`; la hipoteca usa el mismo camino y no se corta) y encender el financiamiento en el panel | pago al mes de ejemplo, chips y preguntas de la ficha del dealer | solicitudes ya mandadas |
| Mesas y VIP con depósito | `reservarNoche` con depósito mayor que 0 (`noche-reservas.ts:126`); `pedirEvp` (`evento-privado.ts:139`) | mesas con depósito y la página de evento privado; la lista sin depósito sigue | confirmar, otra hora, llegada, cancelar; **aceptar** la propuesta de un evento ya pedido |
| Citas por video | `enviarCitaSalud` con video (`citas-salud.ts:70`) y `enviarCitaPro` con video (`citas-pro.ts:31`) | la opción «por video» y su filtro; por teléfono y en persona siguen | mover o cerrar una cita ya hecha |
| Apartado con abonos | `reglaPlan` (`layaway.ts:28`), que ya deciden la ficha, las opciones y `apartar`; encenderlo en el panel | chip y texto «layaway» | confirmar, cuotas, cancelar, devolver |

Un artículo que solo se vende con plan queda sin forma de apartarse: con el interruptor apagado no sale en la ficha y el panel del negocio dice por qué.

## Pantallas (regla 8)
- **Super Admin › Sistema › Flags**, sección nueva «Por estado y ciudad»: las cinco, con su estado por lugar; cambiar pide motivo, queda en la auditoría y dice cuántas operaciones en curso van a terminar. Mismo permiso que los flags.
- **Panel del negocio:** la opción sale apagada con una línea: «No disponible en tu estado por ahora».
- **Cliente:** no ve la opción. Si la tenía abierta al apagarla, el servidor la rechaza con un mensaje claro, sin cobrar.

## Pruebas (cada fila, una)
1. PA: las cinco, igual que hoy. 2. Un estado sin fila: cerradas. 3. Ciudad cerrada en un estado abierto, y al revés. 4. Apagar con una de cada una en curso (renta apartada con retención, solicitud mandada, mesa pendiente y
confirmada, evento con propuesta, cita por video, plan con cuotas): cada una llega a su final, con su dinero. 5. Apagar mientras alguien confirma: la puerta lee la regla dentro de su transacción. 6. Quien no tiene permiso no cambia nada.
Guardián `formasPorLugar` con su «al revés» (dinero: nace con la función): cada puerta de la tabla consulta `forma_abierta`, y ninguna función de «No se toca» lo hace.

## Orden y costo
(1) 0787, función, pantalla del Super Admin y prueba de la regla: libre. (2) Conectar renta, noche, evento privado y autos: libre, con la lista de archivos vivos a la vista. (3) `citas-*` y `layaway`: cuando sus sesiones los suelten.
Unas 2 horas. Revisión de dos miradas (dinero y carreras; permisos y datos).

## Elegido mientras tanto (se puede cambiar)
- La mesa de restaurante no lleva depósito: no tiene interruptor. El depósito de un restaurante es el del evento privado, y entra en «mesas y VIP».
- «Un día más» de una renta en curso es parte de esa renta: no se corta.
- Quien ya pidió un evento privado puede aceptar su propuesta y pagar el depósito.
