# PR-2a de Profesionales · Alta, ficha y caminos (plan de una página, 23 dic)

Aprobado en `profesionales-completa.md` (GK). Migraciones desde la 1182. Alcance: S1, S11, S12, S14, «nada de fábrica se publica», el camino de cada subcategoría como dato y las citas de una vez. La categoría sigue apagada (`catalog_on` no se toca).
No entra: catálogo, tarifa del gobierno, opciones, preguntas y textos por estado (PR-2b); prueba, reparación, proyecto (PR-3, PR-4, PR-8).

**Recorrido hecho antes de este plan** (teléfono y computadora, ES/EN: ficha de imprenta, dos abogados y notaría, y la portada de Super Admin › Catálogo). Se vio, además de lo del plan grande: «PRECIO FIJO · PRECIO FIJO» y «SOLO SI GANAS» dos veces en la misma línea; la notaría explica los pasos de un
abogado; la imprenta sin nadie que tome citas enseña su botón igual. Sin recorrer todavía: el alta y el panel, que se recorren al construir P2 y P4.
Ya resuelto por Belleza B-0: al poner el precio, el servicio sale (mitad de S12). Hoy, en la base de trabajo, ninguna oficina activa tiene servicios guardados al modo viejo y las 29 filas de `pro_settings` son de muestra.

Comparado, a partir de resultados del buscador (la red de este entorno no abre sus páginas), con **Fresha** ([disponibilidad de un servicio](https://www.fresha.com/help-center/knowledge-base/catalog/102404-manage-service-availability)): un servicio solo se ofrece si tiene a alguien asignado y disponible, y se arregla desde el propio servicio.
**Thumbtack** ([tipos de trabajo](https://help.thumbtack.com/article/job-preferences), [licencias](https://help.thumbtack.com/article/manage-my-license)): cada servicio lleva sus propias preferencias, y la licencia dice «verificada» solo después de comprobarla en el registro público. Se toman las tres cosas.

## P1 · El camino, como dato
| Regla | Cómo |
|---|---|
| 1 | `subcategory_profiles.path`: `caso`, `encargo`, `reparacion`, `proyecto`, `una_vez`. La base lo exige en Profesionales y lo prohíbe en las demás. Valores: la tabla de la sección 2 del plan grande |
| 2 | Una sola función decide el camino de un servicio: el de su subcategoría; si no tiene, el de la principal del negocio; si no hay perfil (las del abogado), `caso` |
| 3 | «Se cotiza» y el porcentaje nunca son «de una vez»: necesitan su total por escrito, aunque la subcategoría lo sea |
| 4 | Encargo, reparación y proyecto siguen el recorrido del caso hasta su mandato. La cita guarda **el recorrido que de verdad siguió** (`details.camino`) y no cambia aunque el dato cambie después. Una cita sin él es `caso` |
| 5 | Super Admin › Catálogo enseña y cambia el camino, con permiso, motivo y auditoría |

## P2 · Citas de una vez
Reservar → confirmada → «Ya se hizo» → terminada. Se paga en la oficina, sin comisión ni total por escrito.
| Regla | Cómo |
|---|---|
| 1 | Al reservar se guarda el precio completo (honorario y gobierno, separados). El cliente, la oficina y el Super Admin leen el mismo |
| 2 | «Ya se hizo» se rechaza antes de su hora y con «No me atendieron» abierto. Cierra en `done/done`; no pasa por `consulted` |
| 3 | Mandar un total, «Cerrar sin total» y los avisos de «falta su total» la rechazan. «No llegó», «Sí estuve», cancelar y sin marcar a las 48 h funcionan igual; al reabrir vuelve a confirmada, no a «espera total» |
| 4 | Cuenta como cita hecha, nunca como «contratado». Da reseña verificada solo si quedó hecha |

## P3 · Nada de fábrica se publica
| Regla | Cómo |
|---|---|
| 1 | `pro_settings.said text[]`: qué escribió el negocio. Días, garantía, presupuesto, compañías, «compara», plan de pagos y urgente salen en la ficha y en los filtros **solo** si están ahí. Lo de muestra se marca entero; en lo demás, nada |
| 2 | Guardar un campo en Tu herramienta lo marca aunque el valor sea el de fábrica. El panel dice «Sin decir: no sale en tu página» |
| 3 | Se quitan «Te mandan la prueba» y «Lo revisan y te dicen el precio antes de arreglar» hasta PR-3 y PR-4 |
| 4 | El alta no marca de fábrica «Primera consulta gratis» ni «Por video o teléfono». Una respuesta sin tocar no se guarda como sí |

## P4 · Se puede pedir solo lo que se puede dar
| Regla | Cómo |
|---|---|
| 1 | La ficha ofrece pedir solo si alguien puede tomar **ese** servicio, con la misma regla del motor (`gente` + licencia + quién lo hace): una función compartida, no una copia. Si nadie, «Llama a la oficina». El servidor ya lo rechaza y sigue mandando |
| 2 | El panel lo dice donde se arregla: «Nadie toma citas todavía», con enlace al equipo. «Agrega 3 o más servicios» lleva a los que están sin precio, si los hay |
| 3 | S1: con el catálogo apagado, el alta crea servicios de verdad, ocultos y sin precio, como con el catálogo encendido. Una migración pasa lo guardado al modo viejo, una sola vez, sin publicar nada |

## P5 · Textos que se contradicen (S14)
1. La licencia dice lo mismo en la ficha y al pedir, con una sola función: verificada, en revisión o sin declarar. «Preparador con PTIN» en revisión no se lee como «no declaró».
2. «No puedo» dice que no pudo tomarla, sin afirmar que no tiene otra hora. 3. Mi cuenta cuenta las citas de Profesionales, también las que esperan total o están contratadas; se busca primero por qué hoy no salen. 4. Sin rótulos repetidos.
5. «Cómo funciona» y el paso «Tu trámite» hablan según el camino: la situación («recibí una carta», «tengo un caso») se pregunta solo en `caso`. 6. El aviso de notario del alta deja de nombrar Pensilvania; el texto por estado es de PR-2b.

## Carreras y datos
«Ya se hizo» toma la cita con candado y vuelve a mirar su estado; a la vez con «No llegó» o cancelar, gana uno. El camino se lee dentro de la transacción que reserva. Ningún aviso dice el servicio. No se guarda ningún dato nuevo del cliente.

## Comprobaciones (cada una es una prueba)
1. Las 50 con perfil tienen camino y una de otra categoría no lo admite. 2. Apostilla de precio fijo: de una vez; «se cotiza» de la misma oficina: con total. 3. Cambiar el camino no toca una cita viva. 4. De una vez: el mismo monto en cliente, oficina y base; ningún cobro ni comisión. 5. «Ya se hizo» antes
de la hora: no; dos veces: una; a la vez con «No llegó»: gana uno. 6. Total, cerrar sin total y avisos de total sobre una de una vez: no. 7. Sin marcar y «Sí pasó»: termina, no espera total. 8. No cuenta como contratado; reseña solo si se hizo. 9. Oficina nueva sin decir nada: ni garantía, ni días, ni compañías, ni
filtros. 10. Guardar el valor de fábrica lo publica. 11. Servicio sin quien lo tome: sin botón, y el servidor lo rechaza. 12. Con licencia de una sola persona, solo ella. 13. Alta con el catálogo apagado: servicios ocultos; con precio se pueden pedir. 14. La migración corre dos veces y crea una vez. 15. Licencia: el
mismo texto en la ficha y al pedir. 16. Otra oficina o un miembro sin permiso no cambian nada; solo el equipo con permiso cambia el camino. 17. Lo de PR-1 sigue igual (`pro-salidas` entera). 18. ES y EN, teléfono y computadora.

## Lo que cambió la revisión del plan (otro modelo, 13 hallazgos, todos aceptados; manda sobre lo de arriba)
1. De una vez, «Sí pasó» y «Sí estuve» **terminan** la cita (`done/done`); no la reabren, porque el cierre de las 48 h la volvería a cerrar. Con «Sí estuve» queda escrito que no coinciden y no hay reseña verificada.
2. `path` lo rellena la base con `caso` si llega vacío en Profesionales, y solo se rechaza en otra categoría: la app anterior guarda perfiles sin mandarlo.
3. «De una vez» es una lista blanca: solo forma `fijo` **y** subcategoría `una_vez`. Sin perfil (las del abogado) es `caso`, y un servicio sin subcategoría también. Nada legal hereda el camino de la principal.
4. La apostilla admite `fijo` desde esta pieza (sus sugeridos, en PR-2b). Contabilidad y nómina (22, 23) son `proyecto`; mensajería (53), `caso` hasta TR-8.
5. Al reservar, el cliente manda el honorario y el gobierno que vio; si cambiaron, se rechaza y se le enseña el nuevo. `total_cents` es el honorario; lo del gobierno va aparte.
6. Cada paso mira `details.camino`: «Pasó la consulta» rechaza una de una vez. Avisos propios, sin «total» ni «trámite».
7. Dicen la verdad de una de una vez: Tu cita, la reserva, la reseña, Super Admin › Transacciones (con el precio reservado) y la Analítica (fuera del embudo de contratos).
8. Mi cuenta: «Tu semana» no lee **ninguna** cita, de ningún rubro. Se arregla para todos; lo que espera total o está contratado va a «Pendiente de ti» y no a «pasadas».
9. `said` se llena con lo que dice la auditoría de la herramienta; lo de muestra lo marca la semilla. `plan` y `urgente` se quitan de los filtros de quien no lo dijo.
10. Entra la Ayuda de un caso abierta 12 meses (hoy, 7 días), que PR-1 dejó para aquí.
11. Alta: servicios con su subcategoría y con el precio que escribió, sin vender, y solo si no tiene ninguno.
12. Asignado a alguien que no recibe citas: «Llama a la oficina», no se le da a otro. Solo Profesionales; Salud queda igual.
13. Sin migración de lo guardado al modo viejo: no hay ninguna oficina así y producción no está encendida.

## Piezas (cada una se cierra sola)
**A** textos (P5 1, 2, 4 y 5; CAT-8, 20, 21 y 22) · **B** pedir solo lo que se puede dar (P4 1 y 2) · **C** nada de fábrica (P3) · **D** caminos y citas de una vez (P1, P2) · **E** Mi cuenta · **F** alta y Ayuda de 12 meses. A, B y E no llevan migración.
**E se achica:** «Tu semana» con las citas de todos los rubros ya está hecho en Hogar 2 (`claude/carril-hogar2`, H-7), sin integrar. No se repite: cuando esté en `main`, aquí solo se añade que una consulta en `consulted`, `quote` o `hired` cuente como próxima (`UP_MESA`) y salga en «Pendiente de ti» mientras espera el total o tu OK.
De B queda para F: «Agrega 3 o más servicios» lleva a los que están sin precio.
CAT-10 (Atrás pierde lo escrito) pasa en los formularios de todas las categorías: no se arregla solo aquí. La hora de «Pasó la consulta» ya la mira el servidor (PR-1); al entrar `yaEsHora` (S-70) se cambia por ella, y `licencia_vale` (S-58) sustituye la comparación propia cuando esté en `main`.

Guardián propio (`guardianes/fragmentos/pro-caminos.mjs`): el camino se decide en un solo sitio; lo que no está en `said` no se pinta; la ficha y el motor usan la misma regla de quién atiende. Con su «al revés».
Orden: dato y motor, panel, ficha y reserva, alta, Super Admin, ayuda («Una cita de una vez»). Revisión del plan por otro modelo antes de construir y una de dos miradas al final. Costo: 14 % de los tokens de la semana (cifra del plan grande).
