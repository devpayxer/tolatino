# Lo que un negocio escribe a mano, contra el catálogo aprobado (letra IX · migración 1146)

**Problema.** El alta ya no sugiere lo que el catálogo retiene (abogado, permiso, licencia), pero «Agregar otro» y los editores del panel publicaban el mismo nombre escrito a mano.

**Regla (decidida por el coordinador, reversible).** Lo escrito a mano se publica como siempre, salvo que diga algo que el catálogo tiene en abogado, permiso o licencia, por su nombre o sus palabras de
la calle, en español o inglés: se guarda oculto, va a la cola y el dueño lo lee en el momento con cómo seguir. Ante la duda se publica y se marca.

| Lo que escribió | Qué pasa |
|---|---|
| Igual a algo retenido de sus especialidades, o de su categoría si ahí no existe en normal | Oculto + caso ALTA + aviso |
| Lleva la marca «licencia» en una categoría donde la app todavía no recibe ninguna (Hogar, Belleza) | Sale + caso normal: no se le pide algo que no puede hacer |
| Igual a algo retenido, pero con otra lectura normal; una sola palabra de la calle, aunque sea de su especialidad; igual a algo de abogado o permiso de otra categoría; o solo lo contiene | Sale + caso normal |
| Igual a algo que en su categoría existe en normal | Nada |
| Tiene vigente el permiso que pide, o una licencia verificada del negocio si solo lleva la marca (ni un seguro ni la de licor) | Nada; lo que esperaba sale solo al verificarla |
| El equipo ya aprobó ese nombre (ES y EN) en ese negocio | Nada: no se vuelve a preguntar |
| El equipo ya dijo que no a ese nombre en ese negocio | Oculto, aunque sea duda |
| El dueño le puso una marca de DoorDash (receta, tabaco…) | Se compara igual: esa marca no exime |
| Pide algo que solo mira el equipo, o la licencia de licor | Oculto; el texto dice que espere, o lo manda a Entrega › Alcohol |
| Lo ocultó el equipo por otra cosa | No se toca |
| Cambia el nombre a otra cosa | Vuelve a salir y el caso se cierra |

**Medida.** Los 4,024 artículos en «normal» del catálogo cargado, escritos a mano en un negocio de su categoría: ninguno se frena ni se marca. Solo compara con las categorías que ya tienen plantillas cargadas.

**Con quién se comparó.** DoorDash: etiqueta y revisa artículos restringidos del menú que sube el comercio
([artículos restringidos](https://help.doordash.com/en-us/merchants/article/merchant-platform-restricted-items),
[alcohol](https://help.doordash.com/en-us/merchants/article/can-i-add-alcohol-products-to-my-doordash-menu)); se toma: el artículo espera, no el negocio entero. Thumbtack: compara la licencia con el registro
público y la muestra ([seguridad](https://www.thumbtack.com/safetyguidelines/)); se toma: la licencia verificada es lo que lo suelta.

**Piezas.** `escrito_a_mano()` en la base decide; `lib/escrito-a-mano.ts` la aplica en el alta y en los cuatro editores (servicios, oficios, menú y productos, renta) y al duplicar; cola «Escrito a mano» en
Super Admin › Colas; avisos `biz_mano_*`. Guardián `escritoAMano`, su «al revés» y `pruebas/e2e/escrito-a-mano.cjs`.

**No cubre.** Grupos de opciones, nombres de sección, novedades, vacantes y eventos; ni vuelve a ocultar lo ya publicado cuando una licencia vence (se mira al siguiente guardado).
