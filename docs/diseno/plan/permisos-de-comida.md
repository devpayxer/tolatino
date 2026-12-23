# Permisos de comida, y Comida encendida en el sandbox (decisión EC, 23 dic 2026)

**Pedido.** El fundador dio el OK a encender la lista nueva de Comida en el sandbox (23 dic). Al medirlo: 10 de sus 60 especialidades piden un permiso y no hay
ninguna regla cargada para las cuatro clases (`alimentos`, `licencia_alimentos_casa`, `licencia_alimentos_movil`, `licencia_venta_ambulante`). Lo publicado antes sigue,
pero lo nuevo de un negocio que solo tiene esas especialidades no sale y el dueño no puede arreglarlo (4 de 550 en la base de pruebas). Primero los permisos; en la misma
subida, Comida encendida.

**Ya existe (CA-7a) y se reusa sin tocarlo:** `license_rules` por estado con su regla federal de respaldo, `permiso_vigente`, `articulo_permitido`, «Tus licencias» en el panel
(número → en revisión → verificada, vence, avisos a 30, 7 y 1 día), la cola «Licencias» y Catálogo › Permisos por estado.

**Comparado con (regla 4).** DoorDash y Uber Eats piden al restaurante su permiso de comida al darse de alta y lo revisa una persona; Thumbtack y Angi, la licencia por oficio
y por estado, declarada y comprobada. Se toma: el dueño pone número y quién lo dio, una persona lo comprueba, y se dice qué falta. (De conocimiento general; sin página abierta hoy.)

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Cuatro licencias nuevas, una por clase, que da «la autoridad de tu estado, condado o ciudad», con regla `US`: valen en todo estado que no tenga la suya. Ningún dueño queda sin salida, en ningún estado |
| 2 | Al mandarlas se pide el número y **quién la dio** (columna nueva `licenses.issued_by`, texto corto; `issuer` sigue saliendo de la licencia): sin eso no se manda. La cola lo enseña a quien verifica |
| 3 | Un estado con regla propia manda sobre la `US` (como hoy). Con la propia apagada, la `US` no la sustituye (como hoy) |
| 4 | Nada se vende por mandarla: solo con ella verificada y sin vencer. En revisión, no encontrada, vencida o de otro negocio: no sale |
| 5 | Guía por estado y ciudad (`license_guides`): quién la da, enlace oficial y si está **confirmada**. Lo no confirmado lo ve solo el equipo, con su «por confirmar»; al dueño, nunca |
| 6 | Lo publicado antes de encender sigue saliendo y cobrando igual; a las diez especialidades no se les quita el control |
| 7 | Antes de encender una categoría, el Super Admin nombra las clases sin regla y cuántas especialidades y sugeridos dejan sin salida (hoy solo cuenta especialidades) |
| 8 | Comida se enciende en `infra/pruebas/contenido.sql` una sola vez, con su renglón de auditoría y el candado del sandbox; **no se enciende si alguna clase de sus especialidades sigue sin regla** |

## Fuentes
La red de esta sesión no abre las páginas oficiales: lo de Pennsylvania y sus cinco ciudades queda **por confirmar** (regla 5) hasta poder abrirlas. No se afirma en ninguna pantalla
que un permiso concreto sea obligatorio por ley. Abierto para el abogado (LAUNCH): si el chef que cocina en casa del cliente necesita licencia, y qué comida cubre el registro de cocina de casa.

## Clase: otras categorías con permiso y sin regla
Ninguna está encendida en la base de fábrica salvo Auto, que no pide. Hogar (encendida en el sandbox) tiene cuatro clases sin regla, en 7 sugeridos ya apagados: nadie queda peor. Belleza, Fiestas,
Mercados, Tiendas y Profesionales van a LAUNCH como **BLOQUEA ENCENDER**.

## Piezas y costo (un día; ~4 % de los tokens de la semana)
1. **Opus** · Migración 0690: las cuatro licencias y sus reglas `US`, `license_guides`, `issued_by` pedido en `licenciaAgregar`; guardián y «al revés».
2. **Sonnet** · Panel (quién la dio), cola (quién la dio y la guía) y el aviso antes de encender, ES/EN; ayuda.
3. **Quien orquesta** · Bloque de encendido y su prueba: pedido con cobro e impuesto en un restaurante de siempre y en uno de los cuatro con su permiso verificado.
4. Revisión de otro modelo, de dos miradas (permisos y datos; dinero y carreras), en una ronda.
