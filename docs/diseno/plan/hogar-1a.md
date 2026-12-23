# H-1a de Hogar · Cuentas y permisos (plan de una página, 23 dic)

Aprobado en `hogar-completa.md` (DR) y DS. Rama nueva `hogar-1a` desde `salidas`. Migración 0587. Costo: cerca del 8 % de los tokens de la semana.
Comparado con: **Thumbtack** (se dice cuánto mide el trabajo antes de ver el precio, y el precio sale como estimado), **Housecall Pro** (línea por cantidad y precio por unidad, con cargo mínimo) y
**Angi** (precio a la vista solo si el tamaño está dicho). Se toma: pedir la cantidad, enseñar el mínimo y decir que lo final se aprueba en la casa.

Revisado antes de construir por otro modelo (23 dic): 19 puntos; lo que cambió el plan está abajo.

## P1 · La medida y las horas (D3) — motor (dinero)
Hoy «$9 por pie², mínimo $600» enseña un total de $9 y de ahí sale el depósito.
| Regla | Cómo |
|---|---|
| 1 | `unidadDe` reconoce por medida (`area`: `pie2`, `cuarto`, `salida`) y por hora (`hora`). Topes: 20 000 pie², 20 cuartos, 60 salidas, **10 horas** (lo que cabe en la agenda). Goma, sensor y eje no cambian |
| 2 | Por medida: total = el mayor entre cantidad × (precio + opciones) y el mínimo del servicio; los extras se suman después, una vez. Un total sobre `FINAL_MAX` ($20 000) no calcula: «Pide un presupuesto» |
| 3 | Por hora: cantidad entre su mínimo (`mh`, o 1) y 10; total = horas × precio; la duración es horas × 60 |
| 4 | «No sé la medida» vale: el total es el mínimo (o una unidad si no hay mínimo) y se dice «Desde». El depósito sale de ese total. **Esa cita no pasa a «Listo» sin un estimado contestado**: el cliente nunca aprobó una medida |
| 5 | Una cantidad que no es entera, es 0 o pasa del tope no calcula ni se envía. El servidor lo decide |
| 6 | La cita guarda `details.n`, `details.u` y `details.min` si se aplicó el mínimo. La línea del pedido va 1 × total por medida (`qty` tiene tope 99), con sus opciones ya dentro; por hora, horas × precio |
| 7 | Sin cantidad (una pantalla abierta desde antes) = «no sé»; nunca el precio de una sola unidad si hay mínimo |
| 8 | **La pantalla manda el total y el depósito que enseñó.** Si no son los del servidor, no se reserva: «El precio cambió», con el nuevo a la vista (hoy `precioCambio` solo mira si era gratis) |
| 9 | Garantía: no se pide cantidad, la visita va a $0. Con pre-estimado o presupuesto, la cantidad es «no sé» |
| 10 | `cantidadDe` se amplía a las unidades nuevas: panel, Tu cita y Super Admin leen la misma cantidad |

## P2 · Pantallas — lo primero que se ve
Hoja del servicio y reservar visita: «¿Cuánto mide?» (número y su unidad, con «No sé la medida») o «¿Cuántas horas?» (más y menos, desde su mínimo), y la cuenta a la vista: «10 h × $85», «Mínimo del
negocio: $600». Pie: «Es un estimado: lo final se aprueba en tu casa». Tu cita, el panel y el Super Admin dicen la cantidad.
- **S6:** el paso de Hogar pide la foto cuando el servicio la exige (`P.ask.fotos`; hoy la pantalla solo lo mira en Auto y el servidor rechaza sin salida). Prueba con las siete subcategorías a precio cerrado.
- **S8:** `Licencias.tsx` con `d.lic` nulo enseña «Tu categoría no pide licencias», no se rompe.

## P3 · Lo que sobre del depósito vuelve (DS) — motor (dinero, 0587)
| Regla | Cómo |
|---|---|
| 1 | Auto y Hogar: al cerrar, **una sola cifra**: `vuelve = max(0, depósito al cierre + cobrado del estimado y extras − total final)`. La rebaja acordada se lleva su parte (`agreed_due = min(acordado, vuelve)`) y la sobra es el resto. **No se suman.** Queda congelada al cierre |
| 2 | El piso sale de los tres sitios a la vez, solo en estos dos rubros: `cita_total_final` (con el rubro dentro), `dineroDe` y `planLiquidar`, con el texto de la línea de tiempo |
| 3 | $89 con $50: nada vuelve, debe $39. Sin cargo y $50: vuelven $50. Aprobado $30: vuelven $20. $89, $50 y rebaja de $60: vuelven $21, una vez |
| 4 | Un solo camino, `devolverOperacion`, con la llave `dsb-<op>`. El barrido busca **por estado** (terminada, Auto u Hogar, sobra congelada, sin su llave), no por una marca: así cubre lo que cierre la versión anterior de la app durante el despliegue |
| 5 | Lo devuelto antes de cerrar se descuenta; lo devuelto después, no (es otra cosa). Con una devolución en camino, espera. Con el depósito en disputa, espera; si la disputa se pierde, el banco ya lo devolvió y la sobra se cancela |
| 6 | Cerrar dos veces, o a la vez que se acuerda algo en la Ayuda, devuelve una vez |
| 7 | «No había nadie», «No llegó», «No me atendieron», cancelar tarde y el cierre de 48 h sin marcar quedan **igual que hoy**. Belleza y las demás no cambian |
| 8 | Una cita en «Listo» que nadie cierra en 48 h se cierra sola, como si el cliente tocara «Recibí»; si no, la sobra se quedaría con el negocio. En «Trabajando» no se cierra sola: se avisa al negocio |
| 9 | Citas en curso cuando entre: rige la regla nueva. Las ya cerradas no se tocan ni se recalculan |
| 10 | Recibo, Tu cita, aviso y 360 dicen cuánto volvió |
| 11 | Panel: aviso «Si no se aprueba nada, el depósito vuelve completo. Para cobrar la ida, pon un cargo de visita» en **toda** forma sin cargo base con depósito (se cotiza, visita o diagnóstico gratis, presupuesto) |
Guardián `loQueSobraVuelve` con su «al revés». Los dos que hoy exigen el piso (`cita-cierra-con-total`, `ayuda-media-cita`) cambian por la decisión DS, solo para Auto y Hogar; en lo demás quedan igual.
La comisión vuelve en proporción y el costo de la tarjeta lo lleva quien lo lleva hoy en cualquier devolución; no se cambia aquí.

## Pruebas de dinero (cada una es una comprobación)
$89/$50/rebaja $60 → $21 · se cotiza $50 sin nada aprobado → $50 y todo dice $0 · aprobado $30 → $20 · cerrar dos veces y a la vez que se acuerda → una fila por llave · $10 devueltos antes del cierre, y después ·
«No sé la medida» no llega a «Listo» sin estimado · «Listo» 48 h → cierra y devuelve · cerrada por la versión anterior → el barrido, una vez · precio o mínimo cambiado al enviar → no reserva · 500 pie² → 1 × total ·
10 h = 600 min de agenda · garantía por hora → $0 · retenido que nunca se cobró → 0 · Belleza bajo el depósito → sigue sin dejar · disputa perdida → 0.

## Orden y comprobación
P1 → P2 (se ven en pantalla) → P3 → revisión de dos miradas (permisos y datos; dinero y carreras) → una sola subida. Cada pieza corre tipos, guardianes y sus pruebas una vez.
Ayuda ES/EN: reservar por medida y por hora; qué pasa con el depósito. Capturas: hoja y reserva por medida, por hora, «No sé la medida», cita terminada con lo que volvió, aviso en el panel (teléfono y computadora).
