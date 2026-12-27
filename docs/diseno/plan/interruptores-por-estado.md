# Interruptores por estado y ciudad (decisión DI) · plan (carril PAÍS, paquete E, 23 dic)

**Pedido.** Cinco formas de vender que necesitan abogado llevan su interruptor, por estado y ciudad, en el Super Admin. Apagar detiene solo lo **nuevo**; lo que está en curso termina. Bloquea abrir (LAUNCH, DI).
Migraciones 0787–0789. En las cinco ciudades de hoy siguen encendidas: nada cambia.

## Comparación (BU)
- **Klarna y Affirm:** el financiamiento se ofrece o no según el estado de la persona, y el resto de la tienda sigue igual. Se toma: se apaga la forma de pago, no el negocio ni el producto.
  [Affirm: licencias por estado](https://www.affirm.com/licenses) · [Klarna en Puma](https://us.puma.com/us/en/help/klarna)
- **Turo:** las reglas son por el estado donde está el vehículo. Se toma: manda el lugar del negocio. No se halló cómo trata lo ya reservado cuando un estado lo prohíbe; lo nuestro lo decide DI.
  [Turo: reglas por estado](https://help.turo.com/en_us/car-sharing-regulations-SJTQH4lV5.md)

## La regla (corregida tras la revisión de otro modelo, 23 dic)
**El estado del negocio es un dato, no un texto.** `businesses.address` no trae el estado de forma fiable (en la semilla, 445 de 446 van sin código postal). La 0782 (paquete D) agrega `businesses.state`; lo llena el servidor al guardar la
dirección (la búsqueda de direcciones ya da el estado y hoy se tira) y vale `coalesce(b.state, estado de la ciudad)`. Relleno inicial: el del código postal si lo hay; si no, el de la ciudad (hoy, PA en todos). Cambiar de estado queda en la
auditoría. Impuesto, licencias e interruptores usan ese mismo dato: una sola definición.
**Tabla `formas_por_lugar`** (forma, estado, ciudad o nula, abierta, motivo, quién, cuándo). Manda la fila de la ciudad, solo si el negocio está en el estado de esa ciudad; si no, la de su estado; sin ninguna, **cerrada** (DG). La 0787 abre
las cinco en PA. No se usa `feature_flags` (va por ciudad, tope de 20, sin estados) ni la pausa de módulo (apagaría todas las citas o toda la tienda).
**Dos funciones, una regla:** `forma_abierta(forma, negocio)` para enseñar; `forma_exigir(forma, negocio)` para la puerta: dentro de su transacción, tras su candado y antes de retener dinero, lee la fila con `for share`. El cambio del Super
Admin toma la fila con `for update` y cuenta lo que está en curso con ella bloqueada: nada nace después de apagar.

## Qué corta cada uno
| Forma | Se corta (nace algo nuevo) | Deja de ofrecerse | No se toca |
|---|---|---|---|
| Renta con depósito (mayor que 0; sin depósito, sigue) | `apartarRenta`; en el panel, crear o poner a la vista un artículo con depósito, o subírselo a uno visible | ficha, «Rentar otra vez» | recoger (retiene ahí: es intencional), devolver, daño, renovar la retención, «un día más» |
| Financiamiento de autos | «precalificar» de un **dealer** (la hipoteca usa el mismo camino y no se corta); en el panel, los ajustes de financiamiento y el pago al mes o «compre aquí, pague aquí» de un carro | pago al mes, tasa, chips, preguntas, las dos subcategorías de portada y sus filtros; una prueba de manejo se pide igual, sin copiar el pago | solicitudes ya mandadas |
| Mesas y VIP con depósito | `reservarNoche` con depósito; `pedirEvp`; en el panel, encender evento privado | mesas con depósito, la página de evento privado, «otra vez» y «otros negocios»; la lista sin depósito sigue | confirmar, otra hora, llegada, cancelar; aceptar la propuesta de un evento ya pedido (retiene ahí: es intencional) |
| Citas por video | en Salud, el servicio a distancia entero (no distingue video de teléfono); en Profesionales, solo `modo = video` | la opción, sus filtros y los textos que nombran el video | mover o cerrar una cita ya hecha |
| Apartado con abonos | `apartar` con plan; en el panel, encenderlo | chip, filtro y texto «layaway» | confirmar, cuotas, cancelar, devolver |

Los filtros `layaway`, `tele`, `itin` y `plan` están guardados en `businesses.filter_values` y no cambian al apagar. No se recalculan: el buscador y la portada preguntan además la regla cuando ese filtro está puesto, y las tarjetas
quitan el chip con la lista de formas cerradas del lugar (guardada en memoria y avisada como los flags). Un artículo que solo se vende con plan, o un dealer que solo financia, no enseña esa acción; el panel del negocio dice por qué.

## Pantallas (regla 8)
- **Super Admin › Sistema › Flags**, sección nueva «Por estado y ciudad»: las cinco, con su estado por lugar; cambiar pide motivo, queda en la auditoría y dice cuántas operaciones en curso van a terminar. Mismo permiso que los flags.
- **Panel del negocio:** la opción sale apagada con una línea: «No disponible en tu estado por ahora».
- **Cliente:** no ve la opción. Si la tenía abierta al apagarla, el servidor la rechaza con un mensaje claro, sin cobrar.

## Pruebas (cada fila, una)
1. PA: las cinco, igual que hoy, también un negocio sin código postal. 2. Un estado sin fila: cerradas. 3. Ciudad cerrada en un estado abierto, y al revés; negocio en otro estado que su ciudad: manda su estado.
4. Apagar con cada una en curso: renta apartada y recogida después; renta ya fuera con su retención y su renovación; solicitud mandada; mesa pendiente y confirmada; evento pedido y aceptado después; cita por video; plan con cuotas. Todas
terminan, con su dinero. 5. Apagar mientras alguien confirma: o nació antes y sale en la cuenta, o se rechaza sin retener. 6. Buscador, portada y tarjeta dejan de mostrarla sin que el negocio guarde nada. 7. Sin permiso no se cambia; dos
personas a la vez no se pisan. 8. Auditoría con forma, lugar, antes, después y cuántas en curso.
Guardián `formasPorLugar` con su «al revés» (dinero: nace con la función): cada puerta llama a `forma_exigir` dentro de su transacción, y ninguna función de «No se toca» lo hace. Tabla nueva: privilegios mínimos, RLS y mapa de datos.

## Orden y costo
(0) `businesses.state` (0782, paquete D). (1) 0787, función, pantalla del Super Admin y prueba de la regla: libre. (2) Conectar renta, noche, evento privado y autos: libre, con la lista de archivos vivos a la vista. (3) `citas-*` y `layaway`: cuando sus sesiones los suelten.
Unas 3 horas. Revisión de dos miradas (dinero y carreras; permisos y datos).

## Elegido mientras tanto (se puede cambiar)
- La mesa de restaurante no lleva depósito: no tiene interruptor. El depósito de un restaurante es el del evento privado, y entra en «mesas y VIP».
- «Un día más» de una renta en curso es parte de esa renta: no se corta.
- Quien ya pidió un evento privado puede aceptar su propuesta y pagar el depósito.
- **Fiestas (0789)** lleva su propio interruptor, abierto en Pensilvania. Cerrado, la fecha se pide igual y sin depósito, como en un negocio sin cuenta de cobro.

## Cómo quedó (23 dic, dos miradas de otro modelo)
- Cerrar un estado cierra también sus ciudades con decisión propia. Quien solo tiene unas ciudades ve esas, y no abre una por encima de su estado cerrado.
- «Remoto» no se quita de Buscar: incluye la consulta por teléfono, que sigue abierta. Lo que se corta es el video.
- Repetir una renta o un plan ya guardado contesta lo mismo aunque la forma se haya cerrado después.
- Si alguien está pagando, el cambio espera 5 segundos como mucho y pide repetirlo.
- La puerta de la cita de salud a distancia (`lib/citas-salud.ts`) y su nota en el panel las pone el carril de Doctores, con su fila en el guardián `formasPorLugar`.
