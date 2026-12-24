# TR-2 · Alta y catálogo de Transporte (23 dic, decisión GN)

Sale de `transporte-completa.md`, secciones 2, 3, 6 y 7. Las diez decisiones no cambian. Se apoya en el catálogo abierto (`docs/mapas/catalogo-por-subcategoria.md`), en la tabla de permisos de TR-0 y en
las formas de cobro que ya existen. **Transporte sigue apagada:** la lista se carga y no se enciende (`categories.catalog_on = false`).

## Con quién se comparó (BU)
Por buscador; las páginas de FlixBus y Uber no se abrieron enteras.
- **FlixBus:** se busca con origen, destino, día y personas, y se acota por hora ([guía de NerdWallet](https://www.nerdwallet.com/travel/learn/flixbus-guide)). Se toma: a dónde vas y qué día, y ver las salidas con su hora y cupos.
- **Uber (conductores):** una pantalla «Documentos» dice qué falta, y un papel vencido corta la cuenta ([documentos](https://www.uber.com/ie/en/drive/requirements/documents)). Se toma: la lista «Te falta esto» con cada permiso y su fecha.
- **Thumbtack:** un negocio marca varios servicios y dice cuáles hace; la insignia de licencia sale solo si se comprobó el número ([seguridad](https://www.thumbtack.com/safetyguidelines/)). Se toma: varios caminos por negocio, y el permiso solo si está verificado.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Las 30 subcategorías tienen familia, botón y formas de cobro; 230 servicios sugeridos cargados, sin precio (los 17 de renta entran con su mandato, TR-9). Lo que pide permiso o abogado entra apagado con su motivo |
| 2 | Una forma que todavía no tiene su mandato (grúa, semana, mes, visita, por unidad, precio fijo) se enseña y se pide llamando; si además pide permiso, sin él no se vende |
| 3 | «{ciudad} → Nueva York» sale con la ciudad del negocio, y no se sugiere una ruta a la propia ciudad |
| 4 | Un negocio con varios caminos ve los ajustes de todos: salidas, cajas, privados. El tipo forzado por el equipo sigue mandando |
| 5 | Quien publica ve qué le falta para que le reserven: permiso, precio, horas de salida, asientos y foto; cada línea lleva a su sitio y se borra sola al cumplirse |
| 6 | «Asiento de niño» del alta queda encendido de verdad; el filtro de rampa no lo recibe quien no la tiene |
| 7 | Reservar en la app es gratis hasta el tope del mes (`free_ops_cap`, el de las demás); Pro, sin tope. El tope lo cuenta el servidor en la misma transacción, y nunca corta un viaje ya vendido |
| 8 | Buscar por destino y día: salen los negocios con una salida de ese día con cupo, o con un privado a ese lugar. Un día pasado no se busca |
| 9 | Ningún texto da por hecho Pensilvania ni Hazleton: la ciudad y el estado salen del negocio. «Cruza estados» sale del destino guardado, no de nombres escritos en el código |
| 10 | Cada promesa se cumple o se quita: «Recordatorio», «24/7», «Asiento de niño» |
| 11 | La ficha dice el permiso verificado con su estado y su fecha |

## Piezas, en serie
1. **Base:** formas de cobro y su validación, tabla de permisos por forma, y la carga de la lista (0876 y 0877). Reglas 1 a 3.
2. **Gratis y Pro:** el tope del mes en viajes y cajas. Regla 7. Es de dinero y permisos: guardián, «al revés» y revisión.
3. **Alta y panel:** «Te falta esto», varios caminos, asiento de niño y foto. Reglas 4 a 6.
4. **Cliente:** buscar por destino y día, permiso en la ficha, textos y promesas. Reglas 8 a 11.
5. **Super Admin, ayuda ES/EN y capturas.**

Los artículos de renta (25, 26 y 27) se cargan como módulo de renta cuando toque su mandato (TR-9): aquí entran su perfil y sus complementos. La lista aprobada solo trae la primera opción de cada grupo
(«Solo ida»…): las demás las completó este carril y el fundador las ve con la lista. Costo del plan: 10 a 12 horas y 25 % de los tokens de una semana.
