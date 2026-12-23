# Permisos de comida, y Comida encendida en el sandbox (decisión ED, 23 dic 2026)

**Pedido.** El fundador dio el OK a encender la lista nueva de Comida en el sandbox (23 dic). Al medirlo: 10 de sus 60 especialidades piden un permiso y no hay
ninguna regla cargada para las cuatro clases (`alimentos`, `licencia_alimentos_casa`, `licencia_alimentos_movil`, `licencia_venta_ambulante`). Lo publicado antes sigue,
pero lo nuevo de un negocio que solo tiene esas especialidades no sale y el dueño no puede arreglarlo (4 de 550 en la base de pruebas). Primero los permisos; en la misma
subida, Comida encendida.

**Ya existe (CA-7a) y se reusa:** `license_rules` por estado con su regla federal de respaldo, `permiso_vigente` (cambia una línea, regla 9), `articulo_permitido`, «Tus licencias» en el panel
(número → en revisión → verificada, vence, avisos a 30, 7 y 1 día), la cola «Licencias» y Catálogo › Permisos por estado.

**Comparado con (regla 4).** DoorDash y Uber Eats piden al restaurante su permiso de comida al darse de alta y lo revisa una persona; Thumbtack y Angi, la licencia por oficio
y por estado, declarada y comprobada. Se toma: el dueño pone número y quién lo dio, una persona lo comprueba, y se dice qué falta. (De conocimiento general; sin página abierta hoy.)

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Cuatro licencias nuevas, una por clase, que da «la autoridad de tu estado, condado o ciudad», con regla `US`: valen en todo estado que no tenga la suya. Ningún dueño queda sin salida, en ningún estado. No quedan en ninguna categoría: solo se ofrecen a quien tenga algo que las pida. La licencia `alimentos` de Fiestas (autoridad y enlace de Pennsylvania) no se reusa ni se toca |
| 2 | Al mandarlas se pide el número y **quién la dio** (columna nueva `licenses.issued_by`, texto corto; `issuer` sigue saliendo de la licencia): sin eso no se manda. La cola lo enseña a quien verifica. **Cambiar quién la dio la vuelve a revisión y borra su fecha, como cambiar el número.** Lo que escribe el negocio lo ven su panel y el equipo, nunca la página pública |
| 3 | Un estado con regla propia manda sobre la `US` (como hoy). Con la propia apagada, la `US` no la sustituye (como hoy) |
| 4 | Nada se vende por mandarla: solo con ella verificada y sin vencer. En revisión, no encontrada, vencida, retirada o de otro negocio: no sale |
| 5 | Guía por estado y ciudad (`license_guides`): quién la da, enlace oficial y si está **confirmada**. Lo no confirmado lo ve solo el equipo, con su «por confirmar»; al dueño, nunca. Si la de su ciudad está por confirmar, tampoco se le enseña la del estado en su lugar. Donde no se sabe quién la da, no hay fila, salvo que la del estado ya esté confirmada: ahí va una sin confirmar (Hazleton) para que no salga la del estado por ella. Confirmar es una migración: no hay pantalla todavía |
| 6 | Lo publicado antes de encender sigue saliendo y cobrando igual; a las diez especialidades no se les quita el control |
| 7 | Antes de encender una categoría, el Super Admin nombra las clases sin regla y cuántas especialidades y sugeridos dejan sin salida (hoy solo cuenta especialidades), y cuántos sugeridos siguen apagados por eso. Lo guarda la auditoría |
| 8 | Comida se enciende en `infra/pruebas/contenido.sql` una sola vez, con su renglón de auditoría y el candado del sandbox; **no se enciende si alguna clase de sus especialidades sigue sin regla** |
| 9 | **Corregido al construir (23 dic):** la regla `US` nació para licencias federales, que valen en todo el país; un permiso local, no. `license_kinds.local_issuer` marca las que da una autoridad local y `permiso_vigente` las cuenta **solo en el estado que las dio**: un chef de PA no cocina en casa de un cliente de otro estado con su permiso de PA, y si el negocio se muda de estado tiene que mandar el nuevo (DG: nunca se aplica la de otro estado). Dentro de un mismo estado la app no distingue ciudades: lo mira quien verifica |
| 10 | Los textos no prometen «el registro oficial» ni dicen «lo pide tu estado» en estas cuatro: ni en el panel, ni en el aviso, ni en la cola, ni en la página pública de licencias |
| 11 | **Sin fecha no se da por buena.** Una licencia de autoridad local se verifica con su vencimiento (o ya tenía uno que no ha pasado): se copia del documento y, si no trae ninguno, se pone un año desde hoy, que es cuando se vuelve a revisar. Sin eso quedaría verificada para siempre |
| 12 | Se verifica en Colas › Licencias, donde están la guía, la dirección y la fecha. La ficha 360 no la da por buena: lleva a su caso. «Vencida», «Retirar» y «No se pudo» siguen ahí |
| 13 | Toda decisión (verificada, vencida, no aparece, retirar) es sobre lo que se miró: si el negocio cambió el número, quién la dio, su nombre o su dirección con el caso abierto, se vuelve a mirar |
| 14 | El permiso se mira al pedir; un encargo ya aceptado se entrega aunque venza antes |

## Fuentes
Abiertas y leídas el 23 dic 2026. **Confirmadas** (se abrió el documento oficial y dice quién lo da): comida preparada en el estado, Allentown, Wilkes-Barre y Reading; comida de casa en el estado; móvil en el
estado, Allentown, Wilkes-Barre y Reading; venta ambulante en Allentown. **Por confirmar:** Hazleton (las dos listas del estado se contradicen), Scranton, y venta ambulante en Reading (el permiso de salud sí; el de la calle, no). La cita
de cada una va junto a su fila en la 0690. La lista de la FDA por estado abre (al 1 ago 2024) y es el enlace de las cuatro licencias.
- **La vigencia no se calcula:** no siempre es un año (7 Pa. Code 46.1141(c): por riesgo, hasta 24 meses). Quien verifica copia la fecha del documento, y la pantalla se lo dice. Si no trae ninguna, un año desde hoy (regla 11).
- **El número no prueba de quién es:** el registro público de Pennsylvania enseña los suyos. La cola pone la dirección del negocio al lado y pide comparar nombre y dirección.
- **El chef que cocina en casa del cliente conserva su control** (pide el permiso de alimentos y el equipo lo revisa): su caso en la cola dice «Por confirmar si aplica». Al dueño no se le dice.
- No se afirma en ninguna pantalla que un permiso concreto sea obligatorio por ley. Para el abogado (LAUNCH): el chef que cocina en casa del cliente, y la comida de casa: el registro del estado solo
  cubre la que no necesita frío ni mantenerse caliente, así que un almuerzo cocinado no entra.

## Clase: otras categorías con permiso y sin regla
Ninguna está encendida en la base de fábrica salvo Auto, que no pide. Hogar (encendida en el sandbox) tiene cuatro clases sin regla, en 7 sugeridos ya apagados: nadie queda peor. Belleza, Fiestas,
Mercados, Tiendas y Profesionales van a LAUNCH como **BLOQUEA ENCENDER**.

## Piezas y costo (un día; ~4 % de los tokens de la semana)
1. **Opus** · Migración 0690: las cuatro licencias (`comida_preparada`, `comida_casera`, `comida_movil`, `comida_ambulante`) y sus reglas `US`, `license_guides`, `issued_by` pedido en `licenciaAgregar`; guardián y «al revés».
2. **Sonnet** · Panel (quién la dio), cola (quién la dio y la guía) y el aviso antes de encender, ES/EN; ayuda.
3. **Quien orquesta** · Bloque de encendido y su prueba: pedido con cobro e impuesto en un restaurante de siempre y en uno de los cuatro con su permiso verificado.
4. Revisión de otro modelo, de dos miradas (permisos y datos; dinero y carreras), en una ronda.
