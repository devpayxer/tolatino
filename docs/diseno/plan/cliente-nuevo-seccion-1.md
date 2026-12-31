# Cliente nuevo, sección 1 · lista de funciones de hoy, marcada

Regla LV: diseño nuevo con las mismas funciones. `[x]` = está en la pantalla nueva y hace lo mismo. `[~]` = está, pero en otro sitio o con otra
forma; se dice cuál. `[ ]` = quitada o pendiente; lo decide el fundador. Todo va detrás de `cliente.limpio`, apagado (migración 1471).
Comparado (BU): DoorDash (barra con la ciudad dentro del buscador, tarjetas grandes con foto, hoja de filtros), Yelp (columna de filtros en la
computadora, lista con mapa al lado) y Google Maps (pines con la nota, tarjeta del elegido abajo, botón que cambia entre lista y mapa).

## Piezas comunes (la base de las otras secciones)
Los nombres no cambian; lo que se agregue, suma. Todo cuelga de un contenedor con `data-lc=""` y las clases `lc-` de `packages/ui/src/limpio/cliente.css`.
- **Interruptor:** `clienteLimpio()` en `apps/web/lib/cliente-limpio.ts` (servidor, `cliente.limpio`, migración 1471). La página elige: `limpio ? <Nueva/> : <DeHoy/>`.
- **Carga aparte:** la pantalla nueva se importa con `dynamic(() => import())` desde una puerta de cliente, como `apps/web/app/(app)/limpio/Puerta.tsx`; su hoja CSS se importa dentro del componente. Así, apagado no se baja.
- **Marco:** `AppShell.tsx` pone solo la cabecera, la barra y el pie nuevos (`limpio/Marco.tsx`, `limpio/Pie.tsx`): `Cabecera`, `Barra`, `EsqueletoNuevo`. Una pantalla nueva no los pinta. Si trae su propio esqueleto, se añade su ruta a `esNueva` en `app/Pendiente.tsx`.
- **`@tolatino/ui/limpio-cliente`** (`packages/ui/src/limpio/Cliente.tsx`): `Ic` (trazos), `Estrella`, `Verificado`, `Nota` (4.8 y cuántas), `Seccion` (título con «Ver todo»), `Riel` (fila que corre, con flechas en la computadora), `Hoja` (sube en el teléfono, ventana en la computadora; Escape y foco), `useAvisoCorto`, `salta` (el corazón), `Tesela`, `SinFoto` y `Etiqueta`.
- **`SinFoto`:** toda tarjeta sin foto. `<SinFoto dibujo={…} />` con la ilustración que pinta el servidor (`IconoCliente`), o `<SinFoto n="cal" />` con un trazo. Llena su caja (position:relative).
- **`Etiqueta`:** la oferta sobre la foto, corta y sin «…»: nombre y precio («Mofongo a $12»), o solo la oferta («$12 hoy»). El texto entero lo oye el lector de pantalla y se lee en la novedad.
- **Nombres del dibujo:** `lib/categorias-nuevo.ts` (nombre corto, línea y orden de las 17) y `lib/textos-nuevo.ts`. Solo cambian el texto de fábrica: si el equipo lo editó en el Super Admin, sale el suyo.
- **`@tolatino/ui/limpio-iconos`** (solo servidor): `IconoCliente k n` e `ICONO_DE_CATEGORIA`. Al cliente llega el dibujo hecho, no el catálogo.
- **`@tolatino/ui/limpio-frase`** (servidor y cliente): `enFrase`, `bajito`, `mayu`, `recoger`, `seguido`, `aMillas` y `dosDatos` (uno o dos datos que quepan).
- **Tarjeta de negocio:** `TarjetaLimpia` (`apps/web/app/(app)/limpio/Tarjeta.tsx`) con `tarjetasLimpias()` (`apps/web/lib/tarjetas-limpias.ts`).
- **Clases:** `lc-pag` (página), `lc-sec`, `lc-st`, `lc-b1` y `lc-b2` (botones), `lc-gde` (botón de ancho completo), `lc-lnk`, `lc-red` (redondo), `lc-chip`, `lc-chips`, `lc-gris`, `lc-abi`, `lc-cer`, `lc-nada` (vacío, en `lista.css`).
- **Cortes:** teléfono hasta 699, tableta 700 a 1023, computadora desde 1024.
- **Foco de una caja de escribir:** el `input` lleva `data-foco="caja"` y el borde lo pinta su caja con `:focus-within`.

## Marco (`AppShell`, `limpio/Marco.tsx`, `limpio/Pie.tsx`)
- [x] Logo al Inicio; Negocios, Comunidad y Eventos; pestaña donde estás marcada.
- [x] Buscador con la ciudad y el radio; en una categoría dice «Buscar en …» y busca ahí.
- [x] Ciudad y radio abren el selector; ES/EN al momento.
- [x] Campana con su número; sin cuenta lleva a entrar y vuelve.
- [x] Avatar o Entrar. Con negocio, el menú de la cuenta (sus negocios, Mi cuenta, Cerrar sesión).
- [x] «Publicar mi negocio», que pasa a «Mi negocio» o «Volver al panel» según quién mira.
- [x] Barra de abajo en teléfono y tableta: Inicio, Negocios, Comunidad, Eventos y Yo.
- [x] Páginas a pantalla completa, barra «Volver al panel» en tu propia página, letra más grande y la landing de acceso anticipado.
- [x] Pie de la web: los mismos grupos, enlaces, páginas legales, ciudades con «Activa» o «Pronto», negocios verificados, idioma y ciudad.
- [~] En el teléfono, la categoría y el mapa llevan su propia barra (volver, título, buscar) en vez de la cabecera y la barra de abajo.

## Inicio (`page.tsx`, `limpio/Inicio.tsx`)
- [x] Saludo según la hora y el nombre; ciudad.
- [x] Categorías con su ilustración y «Ver todas».
- [x] «Hoy en el barrio», con su visor; esta noche y el resto de la semana, con su fecha, precio y foto.
- [x] Abiertos ahora y cada bloque que el Super Admin encienda o apague, en su orden si la ciudad lo guardó.
- [x] Tarjeta: es un enlace a su página (se abre en otra pestaña); abrir, guardar (sin cuenta: entrar y volver), su botón, fotos, llamar, verificado, nota, estado y oferta.
- [x] «El barrio está hablando»: abrir la conversación, sus respuestas, «Me sirvió», el negocio que nombran, y entrar si hace falta.
- [x] Cerca de ti con su mapa y los negocios más cercanos; tocar abre el mapa o el negocio.
- [x] Publica tu negocio, textos y fotos que edita el Super Admin, y ciudad sin abrir.
- [~] El orden de los bloques: manda el del Super Admin; si la ciudad no lo ha tocado, el del dibujo. El Super Admin enseña ese mismo orden.
- [~] La última línea de la tarjeta lleva uno o dos datos que caben (antes, todas las píldoras); en las listas ya no salen los años del negocio. El resto está en su página.
- [x] Sin foto, o si la foto no carga: fondo claro de la marca con la ilustración o el icono.
- [x] Con una sola novedad en «Hoy en el barrio», llena el ancho.
- [~] En la computadora, las 17 categorías ya no van en una columna fija: son la fila de arriba con «Ver todas».
- [~] «Hoy en el barrio»: una tarjeta por novedad (primero una de cada negocio, hasta 10) en vez de una por negocio; tocarla abre esa novedad.
- [~] «Esta semana»: cada noche lleva título y lugar en una línea, y el día y la hora sobre la foto. El especial de cada una se lee al abrirla.
- [x] La leyenda del mapa chico y el título «El resto de la semana»: el dibujo no los lleva; se conservan con el estilo nuevo (LV).

## Negocios (`negocios/page.tsx`, `limpio/Negocios.tsx`)
- [~] Las categorías con cuántos negocios tiene cada una y tres cosas que hay en ella. Nombre corto y orden del dibujo, con Comida primero.
- [x] Las seis intenciones: Abierto ahora, Delivery, Verificados, Con cita, A domicilio y Pago en línea.
- [x] Destacados, Recomendados por vecinos y Nuevos en el barrio, cuando hay.
- [x] Publicar mi negocio; ciudad sin abrir; pie.

## Lista de categoría (`c/[slug]`, `limpio/Lista.tsx`)
- [x] Título, cuántos hay y cuántos abiertos; volver; buscar dentro de la categoría.
- [~] En «Relevancia», los abiertos van primero; entre ellos, los destacados y lo demás como hoy.
- [x] Pestañas y fila de iconos, con el elegido marcado y tocarlo otra vez para quitarlo.
- [x] Todos los filtros con cuántos deja cada uno; el que daría cero no se puede tocar; «Ver los N».
- [x] Distancia, precio y atajos. Columna en la computadora, hoja en teléfono y tableta («Ver N resultados»).
- [x] Marcados con su × y «Borrar todo». Ordenar. Páginas con su rango. «Los destacados van primero» al ordenar por cercanía.
- [x] Patrocinados, con su título y contando vistas y entradas. Camiones de hoy en Comida.
- [x] Emergencia 24/7 en Hogar y la franja propia de otras categorías; «Tu fecha» en Fiestas; «¿A dónde vas?» en Transporte; Buscar carro y Buscar casa.
- [x] Sin resultados: lo dice, borra los filtros y deja recomendar un negocio.
- [x] Negocios sin reclamar: llamar (se cuenta) y reclamar. Recomendar un negocio.
- [x] Mapa con los mismos filtros. Todo funciona por enlace: se comparte y el botón de atrás respeta cada paso.
- [~] La tarjeta es grande con foto en vez de fila; lleva los mismos datos.
- [~] Llamar y reclamar un negocio sin reclamar van en una hoja al tocarlo, en vez de dos botones en la fila.

## Mapa (`mapa`, `limpio/Mapa.tsx`)
- [x] Arrastrar, acercar, alejar y volver a tu punto; mapa propio; muchos negocios: trae los del cuadro que miras.
- [x] Pines destacados, desde casa (zona aproximada) y fuera del radio; donde se juntan, el toque va al más cercano.
- [x] Tarjeta del elegido: Ver negocio, Cómo llegar, cerrar, y el aviso de quien trabaja desde casa.
- [x] Todos, Abierto ahora, Verificados, Destacados y categorías; quitar filtros; cambiar ciudad y radio.
- [x] Lista con el más cerca primero, de 20 en 20; los que no tienen local, con su nota; sin resultados.
- [x] Llegar desde una categoría con sus filtros y volver a ella.
- [~] En el teléfono el mapa ocupa la pantalla y «Lista» lo cambia por la lista (antes iban uno debajo del otro).
- [~] El pin lleva la nota; sin nota, o donde no cabe, es un punto. Con 25 negocios o menos, el que no tiene nota dice «Nuevo». La leyenda va solo en la computadora.

## Buscar (`buscar/page.tsx`, `limpio/Buscar.tsx`, `limpio/BuscarResultados.tsx`)
- [x] Barra con volver y caja (teléfono y computadora), Enter busca, Escape restaura, borrar
- [x] Puente de teclado al tocar «Buscar» (usarTeclado)
- [x] Alcance de categoría con su ×
- [~] Explorar: el título lo oye el lector de pantalla, a la vista va directo como el dibujo; recientes (tl-buscar-recientes), borrar todo, quitar uno
- [x] «Escribe como hablas» con lo entendido; lo más buscado (3 o más) con número y categoría; todas las categorías
- [x] Sugerencias a 150 ms: peligro, entendimos, «Buscar …» con conteos, secciones y filas (con toque; la página no tiene flechas, ni antes)
- [x] Resultados: peligro (911 y emergencia), título (computadora), entendido (palabras) y quitar intención
- [x] Pestañas Todo, Negocios, Platos, Eventos, Vecinos (solo las que tienen algo); en teléfono también
- [x] Orden (hoja: relevancia, cerca, mejor, nota Pro) y filtros rápidos; en español «Recoger»
- [x] Resultados parciales
- [x] Negocios: TarjetaLimpia en fila (foto chica, datos, botón, Fotos y Llamar), Pro antes que Free (data-lista), conteo, paginación, «Ver los N»
- [x] Cartel de la categoría, «aún no hay» (arriba o abajo) con avísame y recomendar
- [x] Platos: chips por categoría, precio más bajo, dieta y su nota, vacío
- [x] Eventos: sección (4) y pestaña con Todos, Hoy, Fin de semana, Gratis, vacío
- [x] Vacantes: lista, avísame (sin cuenta: entrar), confirmación
- [x] Vecinos (solo con cuenta): sección, pestaña, ver más, línea fija, marca de anfitrión/oficial, preguntar
- [x] Sin resultados: avísame, recomendar, preguntar, «¿quisiste decir?», otras secciones, categorías
- [x] Subcategorías relacionadas (antes columna de computadora; ahora píldoras al final, solo computadora)
- [x] Voz: aviso la primera vez, escuchando, sin soporte, cancelar; sin micrófono si se apagó
- [x] Avisos de error (useAvisoFallo); pie de página
- [x] Patrocinados: la página de hoy no tiene; nada que conservar

## Desplegable de la computadora (quitado el 31 dic: en el modelo el buscador de arriba abre la página de Buscar)
- [x] Fondo, Escape, clic fuera, foco vuelve, tabulador dentro; chip de alcance con ×
- [x] Caja con borrar, voz (aviso, escuchando, cancelar) y chip de ciudad que abre el selector
- [x] Explorar: recientes (borrar, quitar), ejemplos, lo más buscado, categorías
- [x] Sugerencias: peligro, entendimos, «Buscar …», secciones; flechas, Enter, cursor
- [x] Vista previa: negocio, plato, subcategoría, evento, conteos
- [x] Pie «↑ ↓ Enter / Esc»

## Ciudad y ciudad que todavía no abre (`limpio/Ciudad.tsx`, `limpio/CiudadPronto.tsx`)
La lógica es la misma: useSelectorCiudad (CiudadSelector.tsx) y usePronto (CiudadPronto.tsx). [x] = está en la nueva. "(visto)" = comprobado en navegador; lo demás, solo por código.
### Selector
- [x] Abre desde la cabecera (data-abre-ciudad), Desplegable de buscar, ?ciudad y ?ciudad=pedir (sin cambios en AppShell) (cabecera visto)
- [x] Teléfono/tableta hoja; computadora ventana centrada del dibujo (visto 390, 820, 1440)
- [x] data-screen-label "APP-CIUDAD · móvil/desktop", role=dialog con nombre, data-escape
- [x] Fondo mientras carga; si falla la carga, aviso y se cierra
- [x] Cerrar con X, tocar fuera, Escape; foco vuelve al botón (Escape y foco vistos)
- [~] Subtítulo: lo oye el lector de pantalla; a la vista, como el dibujo, no va
- [x] Buscar lugar o ZIP, borrar, filas ciudad/barrio/pueblo/"Pedir X" (pueblo visto)
- [x] GPS: hoja de permiso en la app, buscando, ok, sin permiso, lejos -> pedir ciudad, ciudad cerrada
- [~] Centro y barrios como botones, con la calle del que eliges (visto). Antes cada barrio enseñaba la suya en una fila
- [x] Casa / Trabajo / otra dirección (con cuenta); "Entra para medir..." (sin cuenta, visto)
- [x] Radios de la ciudad (visto), conteo de negocios y eventos, pueblos, nota "entre X y Y", nota de domicilio
- [x] Mapa del radio con puntos (visto; sin teselas aquí)
- [x] Ciudad próxima elegida: sin desde/radios, explicación, "Ver X"
- [x] Ya estamos / Próximamente con negocios, millas y lista de espera (visto)
- [x] Fila "Avísame cuando llegue a mi zona" + "Muy pronto en todo EE. UU." (visto)
- [x] Formulario: ciudad, sugeridas, pueblo cercano y "Ampliar a N mi", teléfono (sin cuenta) o "Te avisamos por SMS al..." (con cuenta), errores, por qué (formulario visto)
- [x] Confirmación "Anotamos X" y número de vecino; "Listo" vuelve
- [x] "Ya pediste" y "Quitar"; Volver
- [x] Botón de abajo: Listo/Ver N negocios, Ver ciudad, desactivado mientras mide, error al aplicar
- [x] "Volver a <ciudad> centro, N mi"
- [x] "Mi ciudad": explicación completa + "Mi ciudad"/"Qué es Mi ciudad"
- [x] "Esc para cerrar" (computadora)
- [x] aplicada/refrescar/volver a inicio (AppShell, sin cambios) (aplicar Allentown visto)
### Ciudad por abrir
- [x] data-screen-label APP-CIUDAD-PRONTO; etiqueta, título, zona, texto (visto 390/820/1440)
- [x] Mapa, "N de M negocios" con barra, lista de espera, distancia (visto)
- [x] Avísame / quitar (con cuenta; sin cuenta va a /entrar), aviso corto
- [x] Publica, Recomienda, Mientras tanto "Ver ciudad", nota de Mi ciudad (visto)
- "Lo que más buscan": la lista llega vacía hoy y no se pinta

## Lo que trae el dibujo y no va en esta sección
- **Sección 6** (aprobado en MC, no quitado): «Fogones, para otro día» y los accesos a camiones, pasteles y comida por semana. Su sitio en la lista de Comida es debajo de los tipos y encima de «Todos en …».
- «Pedir presupuesto» y «¿Qué carro tienes?»: secciones 2 y 6.
- «Sin cita» en Negocios: hoy no existe ese filtro para toda la ciudad.
- «Cómo llegar» en un negocio sin reclamar: solo tenemos su dirección escrita.
- Tu pedido en marcha en el Inicio: sección 3.
- El pin gris del dibujo es «cerrado». Aquí gris es «fuera de tu radio», como hoy: el mapa no recibe si está abierto.

## Distinto del dibujo por falta de dato, o porque hoy existe (LV)
- «Qué necesitas» en Comida sale con sus conteos cuando el catálogo de Comida está encendido en Super Admin. «Patrocinados» sale solo con un patrocinio vivo.
- «Quedan 1 h 20 min», «Está ahora», «Hasta que se acabe» y el tiempo de delivery salen solo si el negocio los dio.
- «Nuevo» en vez de la nota con menos de 5 reseñas.

### Lo único que se aparta del modelo aprobado (31 dic, MJ y MK)
Funciones de hoy que el modelo no dibuja; van con sus mismas piezas y no mueven lo dibujado:
- Buscar: sugerencias mientras escribes, la fila de la categoría, otras pestañas, y «Avísame» y «Recomienda» como enlaces debajo de «¿No es lo que buscas?».
- Mapa: se abre dentro de la lista de la categoría, como en el modelo; lleva además acercar, alejar y volver a tu punto. «Destacados» como filtro y el radio quedan en el mapa de toda la ciudad (/mapa). Ciudad: el mapa del radio y pedir otra ciudad.
- Lista: el aviso «los destacados van primero», «tu fecha», y reclamar un negocio sin dueño.

Se navega distinto porque el dato o la página es otra:
- «Ver todo» de Abierto ahora abre Buscar con «abierto ahora» (no hay lista de todas las categorías juntas).
- «Buscar en Comida» abre Buscar dentro de esa categoría. «Recomendar» abre su página. «Pedir» una ciudad abre la página de esa ciudad, donde se deja el teléfono.

Las tarjetas ya no llevan botón, Fotos ni Llamar debajo: esas tres cosas están en la página del negocio, a un toque. «Hoy en el barrio» sigue en Inicio, y publicar un negocio, en Negocios y en el menú de tu cuenta.

## Relevo (31 dic)
La sección 1 está terminada y aprobada por la sesión que organiza, con `cliente.limpio` apagado. Va en el paquete 21.

**Decidido el 31 dic**
- Cada resultado de Buscar es la fila del modelo: sin video, caja «HOY», más fotos, guardar ni llamar. Todo sigue en la página del negocio (lo comprueban `vid001` y `tarAK`).
- Las sugerencias de Buscar se recorren con las flechas, Enter y Escape, y la caja dice a los lectores de pantalla cuál está elegida. No hay vista previa.
- «Hoy en el barrio» va solo en Inicio. Esto corrige la línea de arriba que lo ponía también en Negocios.

**Pruebas en rojo con el interruptor encendido, para quien encienda** (apagado, todas pasan)
- `nav9t`, la debe la sección 2 (página del negocio): el servidor tiene que mandar la página entera de una vez, y llega en dos partes.
- `viajes-pantalla`, la debe la sección 2 (página del negocio): busca «LICENCIA» y la nueva escribe «Licencia». Lo que viene después en esa prueba no se ha visto encendido.
- `com5e`, la debe Comunidad: los tipos OFERTA, AVISO y NOVEDAD en `/comunidad/hoy`. Sus partes 3 a 5 no se han visto encendidas.
- `bus9t`, la debe Mi cuenta: «Apartados» en Pedidos y «Letra más grande». Su parte de Buscar ya pasa.

**Al unir y al servir**
- El reparto de pruebas (`repartoAsignado`) se regenera con las de los tres carriles.
- Mirar en el sandbox que el mapa muestre las calles: en la máquina de trabajo no hay, y sale liso.
- Medir la velocidad y los 9 dispositivos antes de encender: encendido, Inicio baja unos 26 KB más de código que hoy.
- El selector de ciudad de hoy se baja al tocar la ciudad, no en cada pantalla.
