# Servicios del Hogar, completa — plan del 22 dic (decisión DQ)

**No se construye hasta el OK del fundador.** Sale de recorrer la app de verdad (base local con Hogar encendida, teléfono de 390) y de leer el código, no de los documentos.
**[V]** = visto funcionando o fallando en pantalla. **[L]** = solo leído en el código. Rutas desde `apps/web/`.

## En corto

- Hogar tiene 58 subcategorías en 10 familias y 586 servicios sugeridos, ya cargados. El camino principal funciona de punta a punta [V]: reservar una visita, confirmar, ir, mandar el precio,
  aprobar, «algo más» y terminar; también la urgencia y empezar o cancelar un plan mensual.
- No está al nivel de Auto. Hay cuentas mal hechas, callejones sin salida y promesas que nadie cumple, y casi nada de lo que ya sabe el catálogo (preguntas, medidas, avisos) llega a la pantalla.
- Lo que también le pasa a Auto (D1, D2, D4, D5, S3, S4, S5, S9) no espera: va antes, en su propia subida (`citas-dinero-salidas.md`).
- Se termina en ocho mandatos. El primero arregla el dinero y las promesas; el último es el cierre, como el mandato E de Auto.

## 1. Lo que está mal hoy (va primero)

### Dinero
| # | Qué pasa | Dónde |
|---|---|---|
| D1 | Un negocio nuevo cotiza su mano de obra a **$0 la hora**, aunque su panel muestra $95. El cliente aprobó $127.20 en vez de $269.70 [V] | el alta de Auto crea `trade_settings` (`lib/onb/alta-auto.ts:68`), la del catálogo no; `lib/citas-panel.ts:129` cae a 0 |
| D2 | El panel dice «La visita se descuenta · no se apaga», y es un interruptor apagado de fábrica. Al cliente se le cobró aparte [V] | `app/panel/Oficios.tsx:283`, `lib/estimados.ts:53` |
| D3 | Lo que se cobra por medida enseña un total falso: canaletas, «mínimo $600» y «total $9»; un hueco en la pared, «mínimo $150» y «total $3.50» [V] | `lib/visitas.ts` `calcularVisita` no pide cantidad ni aplica el mínimo |
| D4 | El total final no se guarda: la visita cerrada en $248 sigue en $89 en Transacciones, en el 360 y en «Vendido hoy» [V] | `operations.total_cents` |
| D5 | «Todo bien · pagar $269.70» no cobra: solo cierra. No se dice cómo se pagó ni hay recibo; el panel dice «Por cobrar» y el cliente «Pagado» [V] | `app/(app)/cita/[num]/EstimadoCliente.tsx` |
| D6 | Un plan mensual de un negocio suspendido **se sigue cobrando** [L]. **Lo arregla Productos** en «lo vivo» (decisión DE), que va antes | `app/admin/acciones-negocios.ts:128`, `lib/planes.ts` `TOCA_PLAN` |

### Callejones sin salida
| # | Qué pasa | Dónde |
|---|---|---|
| S1 | «Cambiar hora» y «Cambiar» abren una página que no existe [V]. También en Auto: **se está arreglando ya**, fuera de este plan | `cita/[num]/Estado.tsx:225,227` |
| S2 | La ficha ofrece reservar con un negocio que no tiene quien vaya, y el paso del día sale en blanco [V]. **Se arregla con S1** | `lib/visitas.ts` `horasVisita` |
| S3 | El técnico no llega: no hay botón, ninguna tarea cierra la cita y la Ayuda está cerrada «hasta que la cita pase» [V] | `lib/citas-flujo.ts` |
| S4 | En camino o en la casa no se puede cancelar ni pedir ayuda [V] | `lib/citas-flujo.ts:423` |
| S5 | El negocio no puede mover, cancelar ni pasar a otra persona una cita ya confirmada: un técnico enfermo no tiene salida [L] | `lib/citas-flujo.ts` |
| S6 | Siete subcategorías exigen foto y la pantalla no la pide: el servidor rechaza sin salida [L] | `visita/Visita.tsx:64,95`; `lib/visitas.ts:178` |
| S7 | «Te quedaste afuera» no encuentra a nadie, con una cerrajería abierta 24 h a 0.9 millas, porque es plan gratis [V] | `lib/solicitudes.ts` |
| S8 | La página de licencias del panel se rompe al abrirla [V] | `lib/panel.ts:281`, `app/panel/Licencias.tsx:96` |
| S9 | «Otra hora» sale al primer toque, sin elegir cuál, y la franja queda «2:00 PM – 2:00 PM» [V] | `lib/citas-flujo.ts:384,454`; `lib/citas.ts:371` |
| S10 | Un negocio suspendido o con la licencia vencida: a los clientes con visita no se les dice nada [L] | |

### Promesas que nadie cumple
«Limpieza cada semana» y «cada dos semanas» (el motor hace una visita al mes) · «Por temporada» (se vende y no se puede contratar) · «Se manda a TODOS los que atienden 24/7» (solo a los
Pro, con tope) · «Va el mismo equipo» (pone siempre al dueño) · «Suele tardar menos de 5 minutos» (texto fijo) · «Por la garantía de la mano de obra» y el filtro «Garantía del trabajo» (ningún
negocio de Hogar puede declararla) · «Devolución a mi tarjeta» a quien pagó en efectivo · «Llama a uno directo», sin decir a quién · «Precio aprobado» cumplido sin que hubiera precio ·
«En las próximas 3 horas», que no cambia nada · «Emergencias 24 h: sale en Emergencia en casa», sin decir que además exige Pro.
Y textos de taller en una casa («Pastillas delanteras», «Si al recogerlo…», marca y edad del equipo para pintar un cuarto), y «Impuesto de PA» fijo (la app es para todo el país).

## 2. Pantalla por pantalla

### Cliente
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Buscar | «plomero», «electricista» [V] | «cerrajero» pone primero al de autos [V] | «se me tapó el fregadero», «techo gotea», «cortar la grama»: el catálogo tiene esas palabras y no llegan [V] |
| Categoría | familias, filtros, emergencia [V] | filtro de garantía, vacío [L] | entrar por el problema, no solo por el oficio |
| Ficha | servicios, zona, precio [V] | todos los botones dicen lo mismo, también emergencia y plan [V] | licencia, seguro y garantía a la vista [L] |
| Reservar visita | día, franja, cómo entrar, resumen [V] | total por medida [V] | las preguntas del oficio (484 de los 586 servicios las tienen), medidas, cantidad, año de la casa, mascotas |
| Pre-estimado con fotos | foto, área, para cuándo [V] | preguntas de otro oficio [V] | las suyas |
| Hasta 3 presupuestos | envío [V]; comparador [L] | un techo salió a 1 negocio, no a 3 [V]; compara trabajos distintos [L] | licencia, garantía, fecha y qué incluye, lado a lado; tope de solicitudes abiertas |
| Urgencia | 911, tipos, rango, aceptación [V] | tres horas distintas en la misma cita [V] | 7 oficios que venden urgencia y no entran [L] |
| Seguimiento | pasos y avisos [V] | la pantalla no se refresca sola [L] | «no llegó», ayuda durante la visita |
| Precio y cambio de precio | línea por línea, foto, «solo la visita», «algo más» [V] | | varias opciones, vigencia, pagar por etapas |
| Pago y recibo | en persona [V]; con tarjeta [L] | cierre sin cobro [V] | cómo se pagó, recibo |
| Garantía | visita sin cargo si el negocio acepta [L] | | cuánto dura y qué cubre, y pedirla desde el trabajo |
| Ayuda y disputa | 7 motivos, fotos, plazos [V] | solo al terminar [V] | |
| Reseña | preguntas propias [V] | un cobro que nadie comprobó sale como dato fijo [V] | |
| Mi cuenta | próximas, Mis cotizaciones, direcciones [V] | | «Mi casa»: historial, garantías vivas y recordatorios (Auto ya lo tiene) |

### Negocio
| Pantalla | Existe | A medias | Falta |
|---|---|---|---|
| Alta | hasta 3 especialidades con sus sugeridos [V] | pueblos de una sola ciudad escritos en el código; zona de 5 millas que el panel no ofrece [V] | número de licencia, seguro, garantía, visita que se descuenta, por especialidad |
| Hoy | citas y solicitudes [V] | «Nada pendiente» con 6 servicios sin precio [V] | qué falta para vender; conectar la cuenta de cobro |
| Servicios | editor completo ES/EN [V] | solo pie², cuarto y salida [V] | pie lineal, cuadro de techo, yarda; opciones con precio, preguntas y avisos |
| Licencias | motor listo [L] | se rompe [V] | las clases de Hogar: no hay ninguna |
| Agenda y equipo | franjas, asigna sola [V] | | reasignar, mover, cancelar; trabajos de varios días |
| Responder solicitudes | rango, qué incluye, cuánto tarda [V] | ejemplos de frenos [V] | pasarlo a presupuesto formal |
| Cotizar por escrito | líneas, materiales, horas, impuesto, foto [V] | solo estando en la casa [L] | antes o después de la visita, opciones, vigencia, depósito, monto fijo, descuento |
| Trabajo | en camino, llegué, terminé [V] | | lista de tareas, fotos del avance |
| Planes | una visita al mes [L] | | semanal, cada dos semanas, trimestral, temporada; pausar y cancelar desde el panel |
| Clientes | lista [V] | | la casa, su historial y notas |

### Super Admin
Existe [V]: 360, catálogo, controles, impuestos por ciudad, cotizaciones. A medias: la cola de urgencias solo mira Auto (`lib/admin-urgencias.ts:37`) y los filtros de cotizaciones son
de Auto. Falta: ver y cambiar el tope del depósito por estado (existe y se aplica, sin pantalla), la garantía y la tarifa de cada negocio, las licencias de Hogar por revisar y los planes que
se quedaron sin negocio.

**No recorrido, y se prueba en su mandato:** pago con tarjeta, depósito y cobro que falla; disputa enviada; visita de garantía; reseña publicada; inglés; escritorio.

## 3. Contra las grandes

| De quién | Qué se toma | Dónde va |
|---|---|---|
| **Angi** | Dos caminos claros: precio a la vista y reservar, o pedir y comparar; la protección exige reservar y pagar en la app ([cómo funciona](https://www.angi.com/how-it-works), [reseña de Bob Vila](https://www.bobvila.com/articles/Angi-review/)) | H-2, H-3 |
| **Thumbtack** | Si el profesional no llega: a la hora se puede reclamar y se devuelve todo; cancelar gratis hasta 24 h antes ([reservas inmediatas](https://help.thumbtack.com/article/manage-on-demand-bookings), [devoluciones](https://help.thumbtack.com/article/refund-policy-customers)) | H-1 |
| **Thumbtack** | Una garantía con montos y plazos escritos: qué cubre, qué no y hasta cuándo avisar ([garantía](https://thumbtack.com/guarantee)) | H-3, sin poner dinero nuestro (decisión 4) |
| **Housecall Pro** | Varias opciones en un presupuesto y el cliente elige; depósito fijo o en porcentaje antes de aprobar; lo aprobado pasa solo al trabajo ([opciones](https://help.housecallpro.com/en/articles/2883373-create-multi-option-estimates), [depósitos](https://help.housecallpro.com/en/articles/12151673-collect-deposits-on-estimates)) | H-4 |
| **Housecall Pro** | Planes de servicio que se renuevan y avisos de programado, en camino y terminado ([planes](https://help.housecallpro.com/en/articles/2921514-how-to-sell-a-service-plan), [avisos](https://help.housecallpro.com/en/articles/7919484-settings-page-overview)) | H-5, H-6 |

Son páginas leídas por el buscador; algunas tienen años. Lo que seguirá faltando frente a ellas al terminar: garantía con dinero de la plataforma, financiamiento, y revisión de antecedentes
hecha por nosotros. Lo que tendremos y ellas no juntan: español primero, precio por escrito aprobado línea por línea, y buscar, pedir, pagar y reclamar en el mismo sitio.

## 4. Los casos que salen mal, y qué pasará

| Caso | Regla |
|---|---|
| Cancela el cliente | como hoy: gratis hasta el plazo del negocio; se dice antes de confirmar |
| El técnico no llega | al terminar la franja sale «No llegó»; a los 60 minutos se puede reclamar: se cancela sin costo y vuelve lo pagado. Una cita que nadie marcó se cierra sola a las 24 h y abre la Ayuda |
| El cliente no abre | como hoy («No había nadie») |
| Técnico enfermo | el negocio pasa la visita a otra persona, propone otra hora o cancela; si cancela él, el cliente recupera todo |
| Daño | se reporta durante o después, con fotos; el negocio responde y To'Latino decide si no se ponen de acuerdo |
| Cambia el precio | nada se hace sin aprobar; si no aprueba, paga solo lo ya aprobado |
| Trabajo de varios días | varias visitas del mismo trabajo, con sus etapas y su avance |
| Negocio suspendido o cerrado | decisión DE: los planes se pausan y no se cobra; el cliente puede cancelar y recupera lo no recibido; lo ya aceptado se cumple. Se añade avisarle y que cancele gratis |
| Licencia vencida | no recibe trabajos nuevos de ese oficio; al cliente con visita se le avisa y puede cancelar gratis |
| Nadie responde | como hoy: vence y se vuelve a mandar; además se ofrecen otros |

## 5. Lo que cambia por estado (siempre dato, nunca texto)
Qué oficios piden licencia y cuál (sin regla cargada, el oficio sensible queda apagado) · tope del depósito · impuesto por ciudad y categoría · si se exige contrato o registro de contratista ·
aviso de pintura con plomo (casas de antes de 1978) y de asbesto. Las reglas reales de cada estado se cargan con su fuente y las confirma el abogado (LAUNCH, 9s).

## 6. Los mandatos, en orden

| | Mandato | Qué deja hecho | Horas de trabajo | % tokens de la semana |
|---|---|---|---|---|
| **H-1** | El dinero y las salidas | D3, S6, S7, S8, S10, cerrar las citas que nadie marcó, todas las promesas de la sección 1 y los textos de carro o de un estado (lo demás de la sección 1 ya subió antes) | 6 a 8 | 14 |
| **H-2** | Pedir por oficio | preguntas, medidas, cantidad con su mínimo, unidades (pie lineal, cuadro de techo, yarda), opciones con precio, avisos; el pre-estimado y los 3 presupuestos con las preguntas de su oficio y entre negocios que hacen ese mismo trabajo; el buscador entiende el problema; llevarlo al taller en tapicería, herrería y electrodomésticos | 9 a 12 | 25 |
| **H-3** | Confianza | licencias de Hogar por estado, seguro, garantía declarada (cuánto y qué cubre), en el alta, el panel, la ficha, el comparador y el filtro; «declarado» nunca pasa por «verificado»; pedir la garantía desde el trabajo | 6 a 8 | 15 |
| **H-4** | Presupuesto formal y obra | antes o después de la visita; hasta 3 opciones, vigencia, depósito, descuento, monto fijo; varios días y visitas; etapas con su cobro; lista de tareas y fotos del avance; pre-estimado que se vuelve presupuesto | 10 a 12 | 25 |
| **H-5** | Planes que se cumplen | semanal, cada dos semanas, mensual, trimestral y temporada; saltar, pausar y cancelar de los dos lados; la persona de siempre, si está | 6 a 8 | 15 |
| **H-6** | Agenda y urgencias | la agenda del equipo completa; la pantalla se refresca sola; una sola hora en toda la cita; los 7 oficios de urgencia que faltan; qué hacer si no hay nadie; ficha del cliente con su casa | 6 a 8 | 16 |
| **H-7** | Mi casa | la casa, sus equipos, historial de trabajos y recibos, garantías vivas y recordatorios (filtro, caldera, canaletas); el molde es «Mis vehículos» | 5 a 7 | 12 |
| **H-8** | Cierre | alta por especialidad de punta a punta, «qué falta para vender», Super Admin a juego, una prueba por familia (10), ayuda ES/EN, comparación final, capturas en teléfono y computadora | 8 a 10 | 25 |

**Total: 56 a 73 horas de trabajo y alrededor de semana y media de tokens (147 %), más la subida previa de Auto y Hogar (7 a 9 horas, 15 a 18 %).** Las horas salen de lo que tardaron de verdad los últimos mandatos (Catálogo abierto y la porción P, entre 5 y 8
horas cada uno). El porcentaje es una estimación, no una medida. Lo que manda el calendario son los tokens y los turnos de subida con Comida: **de una y media a dos semanas de reloj**.

**Entre mandatos:** en serie, porque tocan las mismas piezas (`visitas.ts`, `citas-flujo.ts`, `estimados.ts`, `solicitudes.ts`); H-3 y H-5 pueden ir a la vez que otro. Dinero, permisos y
licencias los escribe un modelo y los revisa otro (dos miradas). Una subida por mandato, con sus capturas. Hogar queda encendida en el sandbox todo el tiempo.
Auto usa los mismos motores: cada mandato repite sus pruebas y, si la mejora le sirve, la recibe.

## 7. Pendiente de antes, y dónde entra
De LAUNCH, «Hogar por subcategoría»: opciones con precio, avisos, secciones y marcas → H-2 · los 7 sugeridos en permiso → H-3 · enlaces viejos y los 36 negocios que cuentan 0 servicios → H-8 ·
lectura del inglés → H-8. Error de hidratación en `/c/hogar` (visto una vez) → H-8. Impuesto de materiales y mano de obra, con el contador → 9s. Verificaciones pendientes de los planes → H-5.

## 8. Decisiones del fundador
| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿Qué frecuencias tienen los planes y cuándo se cobran? | Semanal, cada dos semanas, mensual, trimestral y por temporada. Se cobra **cada visita hecha**, no el mes por adelantado: nadie paga lo que no recibió |
| 2 | Si el técnico no llega, ¿cuándo puede reclamar el cliente? | A los 60 minutos de terminada la franja: cancela sin costo y vuelve lo pagado (igual que Thumbtack) |
| 3 | ¿Se cobran por etapas los trabajos grandes? | Sí: depósito con el tope de su estado y hasta 4 etapas, cada una cobrada cuando el cliente la aprueba |
| 4 | ¿To'Latino pone dinero en una garantía propia, como Angi y Thumbtack? | **No al abrir.** La garantía es la del negocio, escrita y reclamable desde la app. La nuestra necesita seguro y abogado; se decide con datos |
| 5 | ¿Quién sale en una urgencia? | Primero los Pro. Si no hay ninguno cerca, los gratis que atienden 24 h, para llamarlos. Una emergencia nunca debe acabar en «nadie» |
| 6 | ¿Se exige licencia para aparecer? | Solo donde la regla del estado lo diga. En lo demás se enseña «declarada» o «verificada», y nunca una por la otra |
| 7 | ¿Se puede llevar el mueble o el aparato al taller? | Sí, en tapicería, herrería y electrodomésticos, con lo que ya usa Auto |
| 8 | ¿Ver al técnico moverse en el mapa? | No por ahora: aviso de «en camino» con hora estimada. El mapa pide compartir ubicación todo el camino; se decide después de abrir |

## 9. Cuándo está terminada
Los siete puntos del cierre por categoría (`categorias-por-subcategoria.md`), las 10 familias probadas de punta a punta, ninguna promesa sin quien la cumpla, y tu OK.
