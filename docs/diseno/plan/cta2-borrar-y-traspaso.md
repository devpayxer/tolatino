# CTA-2 + L2454 · Borrar la cuenta con un negocio, y pasar el negocio a otra persona

Decisión DE (regla 4) y R2. Costo: 2 días de carril, ~4 % de los tokens de la semana. Migraciones 1124 (y 1122 si hace falta).

**Con quién se compara (BU).** Google Business Profile: el dueño principal no puede irse sin que se le diga qué pasa con el perfil, y pasa la
propiedad a una persona de su equipo. Shopify: el traspaso lo pide el dueño confirmando que es él, la otra persona acepta desde su enlace y cada
una ve el estado. Uber y DoorDash: antes de borrar enseñan lo que está en curso. **Se toma:** el aviso con nombre del negocio, elegir del equipo o
por teléfono, aceptar con enlace, estado visible y lo en curso antes del código. **Es más estricto que ellos:** lo aplica un Admin (R2).

## A · Borrar la cuenta (paso 2, calculado en el servidor)
Solo de la sesión, nunca por un id de la dirección. Filas que salen únicamente si hay algo:
1. **Tu negocio** (una por negocio donde es el único dueño activo): deja de recibir desde ese día (DE, `negocio_se_fue`); a los 30 días queda sin dueño y Pro termina; botón
   «Pasarlo a otra persona». Si hay un traspaso vivo: su estado y qué pasa si nadie acepta. **No frena el borrado.** También sale con el borrado ya programado.
2. **Lo que tienes en curso:** la lista del servidor de Productos (lo aceptado se cumple; lo que nadie aceptó se cancela).
3. **Publicaciones y comentarios, mensajes, monedas:** con su número. 4. Las filas de siempre.

## B · El traspaso
`negocio_traspasos` (1124): negocio, quien lo da, quien lo recibe (cuando se sabe), teléfono invitado cifrado + huella + 4 últimos, huella del código,
estado, vence, cambio sensible. Estados: `offered → accepted → applied`; salidas `declined · canceled · expired · rejected`. Nada se borra.

1. **Pide** `/cuenta/ajustes/negocio/[id]/pasar`: elige del equipo (activo, con cuenta) o escribe un teléfono; confirma con código SMS de propósito propio (`biz_transfer`).
2. **Avisa:** el SMS del código dice para qué es («para pasar {negocio}. No lo compartas»); a quien recibe, SMS con el enlace; a quien lo da, todos sus canales («Pediste pasar… Si no fuiste tú, cancélalo»).
3. **Acepta o rechaza** `/traspaso/[code]`: 7 días, un solo uso, solo ese teléfono verificado. Lee qué recibe, que conecta su cuenta de cobro y su tarjeta de Pro.
4. **Entra en Cambios sensibles** (`transferOwner`, `payload {to, traspaso, de}`) con las dos confirmaciones a la vista y a nombre de quién está la cuenta de cobro.
5. **Un Admin lo aplica**, pasadas 72 h desde el aviso al dueño, con `decidirCambio` → `aplicarTransferencia` (la que existe). El dueño puede cancelar hasta ese momento.

Un reclamo aprobado pasa a usar también `ponerDueno`: un solo sitio cambia el dueño. El plan lo revisó otro modelo el 23 dic: 12 hallazgos, todos dentro.
**Elegido por el carril (reversible, lo confirma la coordinadora):** los 7 días de T18, las 72 h y la pausa de T15.

## Reglas (cada una es una prueba)
| # | Regla | Dónde se exige |
|---|---|---|
| T1 | Solo el dueño activo y único lo pide, lo ve y lo cancela; con el id de otro negocio, la misma respuesta que si no existe | acción, bajo candado del negocio |
| T2 | Negocio `active`, `temp_closed` u `hidden`; ni suspendido, cerrado, fusionado ni borrador | al pedir y al aceptar; en `decidirCambio` antes de aplicar |
| T3 | Sin otro `transferOwner` ni `mergeBiz` pendiente; un solo traspaso vivo por negocio; con uno vivo el equipo tampoco encola otro, y un choque al aceptar se dice, no revienta | índice único parcial + candado + `pedirTransferencia`, `pedirFusion` |
| T4 | Código SMS propio: ni el de entrar ni el de borrar sirven, y este no sirve para nada más; se gasta en la misma transacción | `consumirCodigo` |
| T5 | La respuesta al pedir es la misma tenga o no cuenta ese teléfono; el SMS sale igual | acción (mismos pasos en los dos casos) |
| T6 | Ni a su propio teléfono ni a otra cuenta de su misma persona | huella al pedir; `cuenta_que_queda` al aceptar |
| T7 | Tope: 3 pedidos por negocio y 5 por persona al día; 8 códigos malos por hora | `audit_entries`, como el equipo |
| T8 | El enlace solo sirve a la cuenta con ESE teléfono verificado; con otra nunca dice de qué negocio es; en la base solo está la huella del código | `verTraspaso`, `aceptarTraspaso` |
| T9 | Quien acepta: `active`, verificada y `delete_at` vacío | al aceptar y dentro de `aplicarTransferencia` |
| T10 | Aceptar, cancelar y aplicar a la vez: gana uno solo | candado siempre en el orden de la casa: caso → cambio → negocio → traspaso → cuenta de quien recibe |
| T11 | Aceptar NO cambia el dueño. Lo aplica un Admin que no es ninguna de las dos personas | `decidirCambio` (R2, `esSuPersona` con `payload.de`; también en `caso_partes`) |
| T12 | Al aplicar se vuelve a mirar: el traspaso sigue `accepted`, el dueño sigue siendo quien lo pidió, y `to` es quien aceptó | `aplicarTransferencia` recibe `de` |
| T13 | Cancelar cierra también su cambio y su caso en la cola, con auditoría | misma transacción |
| T14 | Al cambiar el dueño por CUALQUIER camino (traspaso, equipo, reclamo, fusión), la tarjeta del anterior deja de pagar: Pro sin su tarjeta y promociones sin renovación; quien cobra vuelve a mirar, bajo su candado, que quien paga sigue siendo el dueño | `ponerDueno`, único sitio; barrido de Pro |
| T15 | La cuenta de cobro no se mueve sola: el Admin ve el titular; al aplicar, los envíos al banco quedan en pausa hasta que el nuevo dueño confirme esa cuenta o conecte la suya | cola, `payouts_paused`, Cobros |
| T16 | Cada paso deja auditoría sin el teléfono completo; el teléfono va cifrado, está en el mapa de datos y la fila se limpia con la cuenta | 1124, mapa, purga |
| T17 | Pedir borrar la cuenta no cancela el traspaso; si nadie acepta, el negocio queda sin dueño como dice DE | borrado |
| T18 | No se pide en los 7 días siguientes a cambiar el teléfono de la cuenta; no se aplica antes de 72 h desde el aviso al dueño | acción; `decidirCambio` |
| T19 | Aplicar o rechazar el cambio deja el traspaso `applied` o `rejected` en la misma transacción y avisa a las dos personas; un cambio de dueño por otro camino (reclamo, fusión) cierra el traspaso, su cambio y su caso | `decidirCambio`, `ponerDueno` |
| T20 | Al purgarse la cuenta de quien lo dio con el traspaso sin aplicar, se cierra con aviso a quien aceptó; quedan estado y fechas, el teléfono se vacía. Antes, la cola lo pone primero: «el dueño se borra el día X» | purga, cola |
| T21 | Al aplicar: vencen las invitaciones al equipo sin aceptar, una fila invitada del mismo teléfono se absorbe, `panel_off_at` se limpia, y el nuevo ve quién tiene panel y puerta | `ponerDueno`, pantalla de aceptar y aviso |
| T22 | En la cola se lee «Lo pidió el dueño» con motivo fijo, no como alguien del equipo | `admin-colas.ts`, `Colas.tsx` |
| T23 | Todo mensaje en ES y EN | textos |

**Guardián** `traspasoConDosFirmas` (archivo propio en `guardianes/fragmentos/`) con su «al revés»: T4, T5, T8, T9, T11, T12, T14, T18 y T19. **Prueba** `pruebas/e2e/traspaso-negocio.cjs` y `borrar-con-negocio.cjs`.
**Triángulo:** la persona lo pide y ve su estado; el panel del negocio enseña «Traspaso en curso»; Super Admin, la cola y la historia en el 360°. **Ayuda** ES/EN: `pasar-mi-negocio.md`.
**Fuera:** cotitulares (no existen) y mover la cuenta de Stripe.
