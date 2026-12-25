# Lo que el alta sugiere, según los catálogos aprobados (23 dic, letra VI)

**El fallo.** El paso 3 del alta («Lo que vendes») sugería de una lista vieja: trámites de inmigración a quien no es abogado, seguros, consulta por video, masaje, microblading, servicios funerarios… Los catálogos aprobados el 22 de diciembre tienen eso esperando al abogado o a un permiso comprobado.

**La regla.** El alta no sugiere nada que el catálogo de su categoría tenga en «abogado», en permiso, en espera, apagado o con la marca «licencia». En el alta ninguna licencia está comprobada, así que vale para todos: tampoco se le sugiere al abogado. Se agrega después, desde el panel.

| # | Regla | Dónde vive | Cómo se comprueba |
|---|---|---|---|
| 1 | Cada sugerencia está ligada a sus artículos aprobados, o dicha LIBRE una por una | `scripts/catalogo/sugerencias-alta.mjs` → `lib/onb/sugerencias-control.json` | guardián (1) |
| 2 | El control se lee en vivo de la base, como el panel, aunque el catálogo de la categoría siga apagado; lo que aún no está cargado usa su archivo aprobado. Las subcategorías enteras se leen como en el panel (`subcategorias_controladas`); con el catálogo apagado manda su archivo | `lib/onb/sugerencias.ts` | guardián (4); prueba «en vivo» |
| 3 | Mandan las subcategorías que eligió: si una de ellas tiene el artículo retenido, no sale. Si ninguna lo tiene, basta con que esté retenido en otra | `retenida()` en `lib/onb/sugerencias-comun.ts` | guardián (2): cada sugerencia con cada subcategoría |
| 3b | Dos excepciones, donde manda solo la subcategoría elegida: Comida (el permiso es de quien cocina en casa, no del plato: un restaurante sí vende sancocho) y «Mano de obra» de Hogar (pide licencia en plomería, electricidad y generadores) | `PROPIAS` del script | guardián (2); prueba RESTAURANTE y PLOMERO |
| 3c | Una subcategoría retenida entera retiene sus artículos aunque la base los tenga uno por uno en «normal» | `arma()` | guardián (2), base encendida |
| 4 | Con todas sus subcategorías retenidas enteras (notario, ayuda con documentos de inmigración, remesas…) no se sugiere nada | igual | guardián (2); prueba NOTARIO y DOCS |
| 5 | `publicar()` pone él el control: lo que la pantalla mande marcado y esté retenido no cuenta | `publica/acciones.ts` | guardián (3); prueba «publicar()» |
| 6 | Si algo quedó fuera, la pantalla lo dice y no obliga a marcar otra cosa | `PasosDE.tsx`, `logica.ts` | prueba, todos los casos |
| 7 | Un precio ya contestado en el paso 2 (la cuota al mes de un gimnasio) cuyo artículo está retenido se guarda oculto | `guardadas()`, `alta-lista.ts` | guardián (5); `alta-respuestas` DEPORTE |

**Lo ya publicado.** Las altas anteriores guardaron lo marcado en `category_attrs.items`, que ninguna página ni el panel enseñan (solo se cuenta), así que nada retenido salió a la venta por ahí. No se borra ni se pasa solo a artículos.

**Fuera de esta pieza.** Lo que el dueño escribe a mano («Agregar otro» y el panel) se cruza con el catálogo en su propia pieza: `escrito-a-mano.md`. Una categoría con su catálogo encendido sigue con su alta propia (CA-7a): enseña lo que pide permiso, sin marcar y con su aviso, y no sale hasta comprobarlo.

**Comparación (BU).** DoorDash no deja vender alcohol hasta aprobar la licencia del local; Google Local Services pide licencias por categoría antes de anunciar. Se toma eso: lo regulado no se ofrece antes de comprobarlo. Diferencia: aquí el resto del negocio se publica sin esperar.
Fuentes: https://help.doordash.com/en-us/merchants/article/can-i-add-alcohol-products-to-my-doordash-menu · https://support.google.com/localservices/answer/12174778
