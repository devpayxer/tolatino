# Cliente nuevo, secciones 2 y 5 · lista completa de lo que hace hoy, marcada

Regla LV: diseño nuevo con las mismas funciones. `[x]` = está en la vista nueva y hace lo mismo. `[~]` = está, con otra forma o en otro sitio (se dice cuál).
`[-]` = no es de estas páginas, o lo decide el servidor igual para las dos vistas. El resumen y lo que cambia: `cliente-nuevo-seccion-2.md`.
Las líneas citadas son de la vista de hoy, en `apps/web/app/(app)/n/[id]/`. Donde una línea dice «Paso N», es dónde está en la vista de hoy: en la nueva todo va en una sola página.

## La página: cabecera, barra, Resumen, columna y hojas comunes

Leyenda: **F** = `Ficha.tsx` (negocios Free y Pro sin la ficha nueva; también la página de silla). **FN** = `FichaNueva.tsx` (solo si Pro + categoría en `CFG_FICHA` + `valor("ficha_nueva_pro") === 1`; el valor por defecto es 0 según `packages/db/migrations/0170_ficha_nueva.sql`). **Pro** = `f.pro`.

### 0. Entrada y decisión (page.tsx)

- [x] **Metadatos SEO** · siempre · título «{nombre} · To'Latino», descripción = subsLinea, canónica y Open Graph con la primera foto; sin ficha, título «To'Latino» · page.tsx:69-77 → ../page.tsx:72
- [x] **JSON-LD LocalBusiness** · solo fuera de la vista de equipo · `<script>` con nombre, URL, descripción, teléfono, foto, dirección solo si hay local, coordenadas solo si hay · page.tsx:293-299 → ../page.tsx:306
- [x] **Vista de equipo «Ver como cliente»** · `?equipo=1`, usuario con `neg:ver`, negocio no activo (oculto, suspendido, borrador, cerrado, cerrado por un tiempo) · carga la ficha, audita `negocio.ver_como_cliente`; no cuenta como vista, no registra evento · page.tsx:86-96, 111-114 → ../page.tsx:82
- [x] **Aviso de vista de equipo** · solo en esa vista · InfoCard «VISTA DEL EQUIPO · ESTADO» y «No hagas pedidos ni reservas desde aquí» · AvisoEquipo.tsx:16-27 (la pone page.tsx:300) → ../page.tsx:307
- [x] **Redirección por fusión** · ficha no encontrada y negocio fusionado · `permanentRedirect("/n/{nuevo}")` · page.tsx:97-101 → ../page.tsx:103
- [x] **Página «Este negocio ya no da servicio» (PaginaSeFue)** · no es vista de equipo, el negocio no recibe nada nuevo y quien mira tiene algo vivo con él (`negocioIdo`) · nombre, aviso «Lo que ya te aceptó sigue igual», lista «Lo tuyo con este negocio» (enlaces `c.href`) y «Buscar otro negocio» → `/c/{categoria}` · page.tsx:104-107; NegocioSeFue.tsx:44-63 → ../page.tsx:109
- [x] **No existe (404)** · negocio que no existe o no visible para quien mira · `notFound()` → texto único para todos · page.tsx:108; not-found.tsx:5 → ../page.tsx:111
- [x] **Registro de vista y evento** · ficha visible y no vista de equipo · `after()`: `registrarVista` y `evento("ver_ficha")` · page.tsx:111-114 → ../page.tsx:115
- [x] **Eventos del organizador** · Pro · réplica de sus fechas vivas · page.tsx:117 → ../page.tsx:120
- [x] **Guardado del negocio** · con sesión · marca el corazón al abrir · page.tsx:118 → ../page.tsx:101
- [x] **Menú y pedido en la app (comida)** · categoría FOOD · `menuPublico` + `conUnidades` · page.tsx:119 → ../page.tsx:122
- [x] **Reservaciones (comida)** · FOOD · `rsvPublica` · page.tsx:120 → ../page.tsx:123
- [x] **Reseñas (todas las categorías)** · resumen con cifras, destacadas y prompt · `resumenResenas` · page.tsx:121 → ../page.tsx:124
- [x] **Novedades** · Pro · `novedadesFicha` (solo si tiene publicaciones, si no no hay pestaña) · page.tsx:122, 329 → ../page.tsx:125
- [x] **Vacantes (Jobs)** · Pro · `vacantesFicha` · page.tsx:123 → ../page.tsx:126
- [x] **Citas (Belleza y Tiendas con citas)** · BELL o TIENDA · `citasPublica` · page.tsx:124 → ../page.tsx:127
- [x] **Servicios de Auto y Hogar** · AUTO o HOGAR · `oficiosPublico` · page.tsx:125 → ../page.tsx:128
- [x] **Tienda y renta** · AUTO, HOGAR, TIENDA o TRANS · vitrina, artículos en venta, mis apartados, horas de apartado; en TIENDA además plan de pago, local, pagos en línea, encargos y populares · page.tsx:126-127 → ../page.tsx:118
- [x] **Doctores** · SALUD · `saludPublico` · page.tsx:129 → ../page.tsx:132
- [x] **Profesionales** · PRO · `proPublico` · page.tsx:131 → ../page.tsx:134
- [x] **Mercado** · MERC · productos por libra, tarjeta en línea si pide, y «Al por mayor» (lo de caja sale de la lista normal) · page.tsx:132-138 → ../page.tsx:136
- [x] **Puestos del mercado de agricultores** · MERC · `mercadoPuestos` · page.tsx:152 → ../page.tsx:155
- [x] **Fiestas** · FIESTA · `fiestaPublico` · page.tsx:140 → ../page.tsx:143
- [x] **Transporte** · TRANS · `transPublico` · page.tsx:142 → ../page.tsx:145
- [x] **Noche** · NOCHE · `nochePublica` · page.tsx:144 → ../page.tsx:147
- [x] **Educación, Niños y Deporte** · EDU, NINOS o DEPORTE · `inscPublica` · page.tsx:146 → ../page.tsx:149
- [x] **Iglesias** · FE · `fePublica` · page.tsx:148 → ../page.tsx:151
- [x] **Bienes raíces** · INMUEBLE · `inmPublica` · page.tsx:149 → ../page.tsx:152
- [x] **Venta de autos** · DEALER · `autosPublica` · page.tsx:150 → ../page.tsx:153
- [x] **Fila de hoy (comida Pro)** · FOOD y Pro · `filaPublica` · page.tsx:153 → ../page.tsx:156
- [x] **Pago en Hoy** · comida con tarjeta al pedir, mercado con pago en línea o tienda con pago en línea · cambia el texto «Hoy» a «con tarjeta» · page.tsx:156-160 → ../page.tsx:158
- [x] **«Se pide en la app»** · Pro o Free con cupo (`freeLeft > 0`) y pedidos/encargos; mercado con pedido; tienda con catálogo · si no se puede, Hoy dice «pide llamando / en el local» · page.tsx:162-164 → ../page.tsx:166
- [x] **Puestos** · con puestos, Hoy dice «Pagas en el puesto.» · page.tsx:166 → ../page.tsx:169
- [x] **Negocio sin local** · Iglesia, cuarto en renta (Inmueble), venta de autos a domicilio · quita dirección, coordenadas y «Cómo llegar», pone zona y aviso «la dirección te llega al aceptar la visita» · page.tsx:183-190 → ../page.tsx:189
- [x] **Rótulos de reseñas por tipo** · Iglesia, Inmueble, Autos · verificación con texto propio · page.tsx:180-182 → ../page.tsx:182
- [x] **Hoy por tipo** · Iglesia, Inmueble, Autos · cambia subtítulo y columnas de Hoy · page.tsx:169-173 → ../page.tsx:162
- [x] **FAQ automática Iglesia, Inmueble, Autos** · Pro, solo si el negocio no escribió la misma pregunta · page.tsx:174-178 → ../page.tsx:180
- [x] **FAQ automática Educación, Niños, Deporte** · Pro · el plazo de borrado de datos de Niños sale de `valor("ninos_purga_dias")` · page.tsx:194-216 → ../page.tsx:199
- [x] **FAQ automática Fiestas** · Pro · fecha libre y depósito según el calendario · page.tsx:219-230 → ../page.tsx:143
- [x] **FAQ automática Transporte** · Pro · precio cerrado, cancelación, maletas, envío, asiento de niño · page.tsx:232-243 → ../page.tsx:130
- [x] **FAQ automática Noche** · Pro y no «por fecha» · cover, identificación, lista, fila, cobro de más, mínimo de mesa · page.tsx:246-258 → ../page.tsx:147
- [x] **FAQ automática Tiendas** · Pro y herramienta de tienda con reglas · cambios y envío · page.tsx:260-268 → ../page.tsx:127
- [~] **Interruptor de la ficha nueva** · Pro + categoría en `CFG_FICHA` (17 categorías) + flag en 1 → FN; si no → F · page.tsx:272, 302-306; lib/ficha-nueva.ts:10 → page.tsx monta FichaLimpia cuando cliente.limpio está encendido, antes de elegir entre F y FN (limpio/Puerta.tsx).
- [x] **Parámetros de dirección** · `tab`, `p`, `d`, `h`, `editar`, `plato`, `producto`, `equipo` · ver sección 14 · page.tsx:79-80, 269-273, 288-291 → ../page.tsx:82
- [x] **Fogón con fecha abierta** · comida · `fogonDeFicha`; se muestra arriba del menú (y en Resumen con camión o sin menú) · page.tsx:276, 287 → ../page.tsx:283
- [x] **Pasteles a la medida** · comida · `pastelesDe`; sección propia · page.tsx:276, 287; PastelesPieza.tsx → ../page.tsx:283
- [x] **Semana por comida** · comida · `semanaEnFicha`; sección SemanaPieza · page.tsx:277, 287; SemanaPieza.tsx → ../page.tsx:284
- [x] **Camión con paradas** · comida · `camionEnFicha`; si solo es camión, el estado dice «Aquí ahora / Va tarde / Llega el…» y Hoy dice «Pide y paga con tarjeta. Recoges en su parada.» · page.tsx:278-285; Paradas.tsx → ../page.tsx:285
- [x] **Pie legal** · siempre · `PieWeb` · page.tsx:346 → ../page.tsx:357

### 1. Cabecera

- [x] **Nombre y sello verificado** · F: si `verificado`, sello SVG «Verificado» (desk 418, móvil 464) · FN: sello «Sello To'Latino» junto al nombre, desk y móvil · Ficha.tsx:204-209, 418, 464; FichaNueva.tsx:309, 518, 657 → FichaLimpia.tsx:252
- [x] **Línea de datos (metaD / metaL)** · F: subsLinea y metaD (desk) · FN: ★ promedio si ≥5 reseñas, nº de reseñas o «NUEVO EN TO'LATINO», primer segmento de subsLinea, distancia, ciudad · Ficha.tsx:420-421, 466; FichaNueva.tsx:298-302, 519, 659 → FichaLimpia.tsx:159
- [x] **Estado abierto o cerrado** · F: punto de color + estadoCorto + estadoResto (desk y móvil) · FN: una sola vez, «Abierto · cierra a las N» (regla C-005); `data-estado` en móvil · Ficha.tsx:422-426, 476-478; FichaNueva.tsx:296-297, 521-523, 660 → FichaLimpia.tsx:286
- [~] **Portada de fotos** · F Pro: desk 1 grande + 4 en mosaico (440 px); móvil 272 px. F Free: desk 300 px, móvil 210 px · FN: móvil 330 px; desk 1 + 4 en mosaico · tocar → `/n/{id}/fotos` · Ficha.tsx:400-411, 446; FichaNueva.tsx:501-505, 648-652 → Portada y mosaico con el diseño nuevo (otras medidas); tocar abre /fotos (limpio/Fotos.tsx).
- [x] **Video de portada** · Pro con `f.video`: video sin sonido en bucle; «SIN SONIDO · TOCA» activa el sonido; se pausa fuera de pantalla o con la pestaña oculta; en desk, clic → fotos · no reproduce con ahorro de datos o movimiento reducido · Ficha.tsx:402, 447; FichaNueva.tsx:502, 649; VideoNegocio.tsx:122-157 → Fotos.tsx:2
- [x] **Botón «N fotos»** · con fotos · F: móvil abajo a la derecha; desk «Ver todas» (Pro) · FN: móvil «N FOTOS» abajo a la derecha; desk «Fotos» sobre la portada · Ficha.tsx:453-455; FichaNueva.tsx:511-515, 653 → FichaLimpia.tsx:138
- [~] **Anillo «Hoy en el barrio» en el logo** · F solo, Pro con `historia` con avisos · el logo tiene anillo morado y abre el visor de avisos de hoy (`VisorHoy`) · Ficha.tsx:210-220, 394; VideoNegocio.tsx:160-217 → El anillo del logo se cambió por las tarjetas de avisos de hoy con su visor (limpio/Historias.tsx).
- [~] **Logo o iniciales** · F: logo, o iniciales si no hay foto · en FN no hay logo en la cabecera (sí se usa en Novedades) · Ficha.tsx:213-220, 414, 460 → El logo, si el negocio lo tiene, va junto al nombre; sin logo ya no salen las iniciales.
- [x] **Volver** · F: desk «Volver» (router.back) y móvil círculo sobre la portada · FN: desk «Volver» (texto), móvil flecha sobre la portada y, con la barra pegada, flecha «volver a la cabecera» (suelta lo fijado) · Ficha.tsx:397-398, 449-451; FichaNueva.tsx:496, 506, 646 → FichaLimpia.tsx:291
- [x] **Compartir** · copia o comparte nativo · F: desk y móvil; «Copiado» 2,2 s · FN: móvil (sobre la portada) y desk; aviso «Enlace copiado» · Ficha.tsx:185-191, 432, 489, 491; FichaNueva.tsx:283, 508, 665 → FichaLimpia.tsx:128
- [x] **Guardar negocio (corazón)** · `guardarNegocio`; sin sesión → `/entrar?volver={ruta}` y se guarda al volver · F: desk botón «Guardar/Guardado», móvil corazón · FN: móvil corazón sobre la portada, desk botón; aviso «Guardado en tus negocios» / «Quitado de guardados» · Ficha.tsx:192-201, 431, 488; FichaNueva.tsx:284-292, 509, 664 → FichaLimpia.tsx:132
- [x] **Escribir (mensaje)** · solo si `f.mensajes` · F: desk botón «Mensaje», móvil icono chat · FN: móvil dentro de «Contactar»; desk en la columna derecha «Escribir» · `contarToque` y `/cuenta/mensajes/{id}?srv=` · Ficha.tsx:178, 433, 487; FichaNueva.tsx:281, 305, 721 → FichaLimpia.tsx:127
- [x] **Llamar** · solo si hay teléfono · F: desk botón «Llamar», móvil botón ancho · FN: desk botón «Llamar»; móvil dentro de «Contactar» · `tel:` + `contarToque` · Ficha.tsx:179, 434, 486; FichaNueva.tsx:280, 305, 666 → FichaLimpia.tsx:127
- [x] **Cómo llegar** · con dirección y coordenadas (`llegar`) · F: el tercer bloque de las 3 celdas móviles (distancia) y botón «Abrir mapa» · FN: dentro de «Contactar» y botón «Cómo llegar» de la columna derecha · `abrirComoLlegar` + `contarToque` · Ficha.tsx:180-184, 287, 480-483; FichaNueva.tsx:282, 307, 722 → FichaLimpia.tsx:127
- [~] **Tres celdas de datos (móvil)** · F: «★ promedio / nº» (o «Nuevo»), estado y nota (estadoNota), distancia → cómo llegar · FN: no tiene las tres celdas (la info va en la línea de datos) · Ficha.tsx:469-484 → No hay tres celdas: nota, estado y distancia van en la línea de datos; cómo llegar, en «Contactar».
- [x] **Contactar (hoja)** · FN móvil · botón «Contactar ▾» (si hay algún contacto) abre hoja «Contactar a {nombre}» con Llamar, Escribir y Cómo llegar, solo los que aplican · FichaNueva.tsx:525, 528-540 → FichaLimpia.tsx:2
- [x] **Nombre pegado al bajar (móvil)** · FN · barra fija con flecha, nombre y sello cuando las pestañas se pegan arriba · tocar una pestaña la fija (oculta cabecera y portada); la flecha la suelta · FichaNueva.tsx:265-276, 493-500, 541 → FichaLimpia.tsx:301
- [x] **Nombre pegado al bajar (desk)** · FN · franja de 52 px con flecha, nombre, sello y estado; con `pegada` · FichaNueva.tsx:638-645 (NOMBRE_DESK en 739) → FichaLimpia.tsx:301
- [x] **Oferta** · con `f.oferta` · F: bloque «Hoy» sin acción · FN: botón que lleva a Novedades, o a Servicios/Menú, o a Resumen · Ficha.tsx:228-235; FichaNueva.tsx:355-359 → FichaLimpia.tsx:247
- [x] **Tarjeta «Renta su silla en»** · solo en la página de silla (que usa F) · tarjeta con el local → `/n/{id}?tab=svc` · Ficha.tsx:171-177, 429, 492; silla/[n]/page.tsx:43 → FichaLimpia.tsx:75

### 2. Barra de pestañas

- [~] **Pestañas de F** · Pro (o Free con pedidos del mes, `gratisMerc`) y más de una · orden: Resumen, Menú (Pro y `mn`), Servicios o su equivalente (Pro, o `gratisMerc`, con contenido), Tienda/Productos/Rentar (Pro, con artículos), Reservaciones (si `rv`), Novedades (si hay), Jobs (si hay), Eventos (Pro, si hay), Reseñas (Pro y resumen), Relacionados (si hay) · móvil `Tabs`; desk `DesktopTabs` · Ficha.tsx:166-167, 437-441, 494-495 → Una sola barra de pestañas para Free y Pro, con el orden del diseño nuevo.
- [~] **Pestañas de FN** · Resumen (siempre); Novedades (si hay); Servicios o Menú o el catálogo (según categoría); Productos (solo Tienda con citas); Equipo (si hay gente visible); Reseñas (siempre en la lista); Tienda o Renta (no Tienda con citas, si hay artículos); Reservar (si `rv`); Eventos (si hay); Jobs (si hay); Horario (si hay local); Antes de ir (si hay FAQ o depósito); Relacionados (si hay) · móvil `PestanasFicha` pegada; desk pestañas pegadas con flechas «Anteriores» / «Más» · FichaNueva.tsx:232-246, 541, 669-672 → FichaLimpia.tsx:186 — en computadora las opciones bajan a su parte de la página; no cambian el contenido.
- [x] **Pestaña inicial desde la dirección** · F: solo si esa pestaña existe (`menu`, `svc`, `rsv`, `rev` Pro, `nov`, `jobs`, `evt` Pro, `shop` Pro) · FN: `svc` y `menu` → catálogo, `reviews` → Reseñas, `shop` → catálogo (salvo Tienda con citas) · Ficha.tsx:83; FichaNueva.tsx:247 → FichaLimpia.tsx:83
- [x] **Escritorio FN: secciones con ancla** · una página con todas las secciones; la pestaña lleva a la sección y se marca según el scroll · FichaNueva.tsx:460, 465-480, 674-716 → FichaLimpia.tsx:305
- [~] **Escritorio F: pestañas que cambian el contenido** · `DesktopTabs` cambia la pestaña, no baja a una sección · Ficha.tsx:437-441, 590 → En computadora las pestañas bajan a la sección (una sola página), no cambian el contenido.

### 3. Resumen de F (pestaña por defecto, `tab === "res"`)

- [x] **Quién está detrás (dueño/equipo)** · con `f.quien` · tarjeta `OwnerCard` (móvil arriba; desk arriba) · Ficha.tsx:317-321, 592-593 → FichaLimpia.tsx:251
- [x] **Hoy** · siempre (`TodayCard`) · estado en una tarjeta con columnas · Ficha.tsx:223-227, 594, 597 → FichaLimpia.tsx:244
- [x] **Puede hacerlo por ley** · con `f.ley` · tarjeta con enlace si hay licencia → `/n/{id}/licencia`; texto y «No puede…» si hay límites · Ficha.tsx:304-316, 595 → FichaLimpia.tsx:254
- [x] **Confianza** · con `f.conf` y (garantía o algún dato) · `TarjetaConfianza` · Ficha.tsx:303, 596 → FichaLimpia.tsx:255
- [x] **Fila de hoy (tarjeta)** · si `fila`; móvil en Resumen, desk en la columna derecha · `FilaTarjeta` → `/n/{id}/fila` · Ficha.tsx:598, 723 → FichaLimpia.tsx:240
- [x] **Reservar rápido** · si `rv`; móvil en Resumen (abre pestaña Reservaciones con la hora ya elegida), desk en la columna derecha · Ficha.tsx:599, 724 → Está en el Resumen y en su pestaña.
- [x] **Oferta** · con `f.oferta` · Ficha.tsx:600 → FichaLimpia.tsx:247
- [x] **Fogón o camión** · comida · camión si es Pro, si no el fogón · Ficha.tsx:601 → FichaLimpia.tsx:246
- [x] **Menú en Resumen** · Pro o Free con cupo, con platos · `MenuResumen` (desk y móvil); «Ver todo» → pestaña Menú si Pro · Ficha.tsx:602-607 → PestMenu.tsx:51
- [~] **Menú Free en Resumen (lista)** · Free sin cupo (no pide en la app) con menú no vacío · lista de platos con nombre, descripción y precio, sin acción · Ficha.tsx:608-623 → Sin lista propia en Resumen: la carta sin botones de pedir se ve en la pestaña Menú y en «Lo más pedido».
- [x] **Servicios en Resumen** · `sv` · `SvcResumen` (desk y móvil); «Ver todos» → pestaña Servicios (Pro) o `irSvc` · Ficha.tsx:624-629 → FichaLimpia.tsx:238
- [~] **Oficios (Auto y Hogar) en Resumen** · `ov` · `OfResumen` · Ficha.tsx:630-635 → Resumen solo lleva «Lo más pedido» y la tarjeta Hoy; lo demás propio de la categoría está en su pestaña (ServOficios.tsx).
- [x] **Puestos de mercado** · `puestos` · `PuestosFicha` · Ficha.tsx:636 → PestPuestos.tsx:25
- [x] **Mercado en Resumen** · `me` sin vacío · `MeResumen` · Ficha.tsx:637-642 → PestMercado.tsx:117
- [x] **Profesionales en Resumen** · `pr` · `PrResumen` · Ficha.tsx:643-648 → Está en la vista nueva.
- [~] **Transporte en Resumen** · `vi` · `ViResumen` · Ficha.tsx:649-654 → Resumen solo lleva «Lo más pedido» y la tarjeta Hoy; lo demás propio de la categoría está en su pestaña (licencia en ViTabL, precio en las notas); «¿Cuánto es en total?» y el dato PAGO ya no salen como bloque, el pago se dice en la hoja (ServViaje.tsx).
- [~] **Iglesias en Resumen** · `fv` · `FeResumen` · Ficha.tsx:655-660 → Resumen solo lleva «Lo más pedido» y la tarjeta Hoy; lo demás propio de la categoría está en su pestaña (horarios y tarjetas de arriba en FeTabL).
- [x] **Inmuebles en Resumen** · `iv` · `InmResumen` · Ficha.tsx:661-666 → PestCasas.tsx:40
- [x] **Venta de autos en Resumen** · `dv` · `DlResumen` · Ficha.tsx:667-672 → PestAutos.tsx:43
- [~] **Educación, Niños, Deporte en Resumen** · `ins` · `InResumen` · Ficha.tsx:673-678 → Resumen solo lleva «Lo más pedido» y la tarjeta Hoy; lo demás propio de la categoría está en su pestaña (tarjetas de arriba en InTabL).
- [~] **Noche en Resumen** · `no` · `NoResumen` · Ficha.tsx:679-684 → Resumen solo lleva «Lo más pedido» y la tarjeta Hoy; lo demás propio de la categoría está en su pestaña (cover, semana y licencia en NoTabL).
- [x] **Fiestas en Resumen** · `fi` · `FiResumen` · Ficha.tsx:685-690 → Está en la vista nueva.
- [x] **Doctores en Resumen** · `sa` · `SaResumen` · Ficha.tsx:691-696 → Está en la vista nueva.
- [x] **Reseñas en Resumen** · `rs` · `ResResumen` (pocas: cifras sin promedio; ≥5: promedio, verificadas, lo que importa; 2 destacadas en móvil y 3 en Free; «Escribir reseña» o «Ver tu reseña» → `/resena` o `/resena/tuya`; «Ver todas» → pestaña Reseñas si Pro) · Ficha.tsx:697-702; Resenas.tsx:376-427 → Está en la vista nueva.
- [x] **Fotos (franja)** · con más de una foto · título «Fotos», «Ver todas» → `/fotos`, tocar una → `/fotos?at=i`; máximo 12 · Ficha.tsx:236-248, 703 → Fotos.tsx:30
- [x] **Horario (móvil)** · si hay local · Pro: `HoursPro`; Free: semana con el día de hoy resaltado · Ficha.tsx:251-270, 704 → Partes.tsx:30
- [x] **Cómo llegar (bloque en Resumen)** · si hay local; mapa mini (tocar → cómo llegar si tiene dirección), dirección o zona, «Abrir mapa» si hay dirección y coordenadas, y lista de amenidades · Ficha.tsx:272-301, 705 → Partes.tsx:32
- [x] **¿Es tu negocio?** · sin dueño en To'Latino (`!f.mensajes`) → `/recuperar/{id}` · Ficha.tsx:707-718, 709 → FichaLimpia.tsx:263
- [x] **Preguntas frecuentes (acordeón)** · Pro con FAQ · abre y cierra cada pregunta · Ficha.tsx:322-337, 719 → FichaLimpia.tsx:281
- [x] **Reportar este negocio** · siempre · `ReportarContenido kind="business"` · Ficha.tsx:720 → FichaLimpia.tsx:264

### 4. Resumen de FN (pestaña por defecto, `tab === "res"`)

- [x] **Mi cita** · si el visitante tiene cita con el negocio · tarjeta que lleva a su cita (`sv.mia`) · FichaNueva.tsx:361-367, 546, 676 → FichaLimpia.tsx:243
- [x] **Hoy** · tarjeta con título según cómo confirma (Confirman al instante, Contestan al abrir, Responden en ~N min/h, Sin cita: llegas y esperas turno, Va a domicilio, Pide tu hora por teléfono); columnas DEPÓSITO (o «Hasta $x»), EQUIPO (cuántos) y PAGO · se oculta si no hay nada que decir (`hoyVacia`) · FichaNueva.tsx:313-327, 329, 547, 676 → FichaLimpia.tsx:220
- [x] **Oferta** · FichaNueva.tsx:355-359, 548 → FichaLimpia.tsx:247
- [x] **Camión** · comida · FichaNueva.tsx:550 → FichaLimpia.tsx:246
- [x] **Dueño o equipo** · con `f.quien`; «Ver equipo» → pestaña Equipo si hay gente · FichaNueva.tsx:360, 551 → FichaLimpia.tsx:251
- [x] **Puede hacerlo por ley** · con `f.ley` · botón → `/n/{id}/licencia` (deshabilitado si no hay enlace) · FichaNueva.tsx:371-378, 552 → FichaLimpia.tsx:254
- [x] **Confianza** · FichaNueva.tsx:370, 552 → FichaLimpia.tsx:255
- [x] **Puestos de mercado** · FichaNueva.tsx:553 → FichaLimpia.tsx:257
- [x] **Menú (resumen)** · sin servicios y con `mn` · `MenuResumen` · «Ver todo» → pestaña catálogo · FichaNueva.tsx:554 → FichaLimpia.tsx:169
- [x] **Fila de hoy** · FichaNueva.tsx:555, 723 (desk tiene la tarjeta en el resumen) → FichaLimpia.tsx:240
- [x] **Reservar rápido** · con `rv` · `RsvRapida`; «Ver más» → pestaña Reservar · FichaNueva.tsx:556, 676 → Está en el Resumen y en su pestaña.
- [x] **Lo más pedido** · sin servicios: hasta 3 platos o productos; «Ver N» si hay más · FichaNueva.tsx:557-562, 346 → FichaLimpia.tsx:238
- [x] **Vende (catálogo de otras categorías)** · resumen propio de cada categoría (Oficios, Salud, Profesionales, Fiestas, Transporte, Noche, Inscripción, Iglesias, Inmuebles, Autos, Mercado, Tienda, Menú) · FichaNueva.tsx:179-225, 557, 676 → Está en la vista nueva.
- [x] **Equipo (franja horizontal)** · si hay gente visible (no en pausa) · tarjetas de la persona; tocar → reserva con esa persona (si se puede elegir) o pestaña Equipo; «Ver todos» → pestaña Equipo · FichaNueva.tsx:563-575 → FichaLimpia.tsx:113
- [x] **Reseñas (resumen)** · FichaNueva.tsx:576, 389-402 (menos de 5: `ResResumen`; 5 o más: promedio, 3 aspectos y 2 destacadas; «Ver las N» → Reseñas) → FichaLimpia.tsx:262
- [x] **¿Es tu negocio?** · sin dueño · `/recuperar/{id}` · FichaNueva.tsx:379-386, 577 → FichaLimpia.tsx:263
- [x] **Reportar este negocio** · FichaNueva.tsx:388, 578 → FichaLimpia.tsx:264

### 5. Pestañas de contenido de F (`tab === …`)

- [x] **Menú** · Pro, `mn` · móvil `MenuMovil`; desk `MenuDesk` + `PedidoTarjeta` a la derecha · cabecera con fogón arriba · Ficha.tsx:502-506 → PestMenu.tsx:101
- [x] **Servicios (y su variante)** · Pro · `SvcTab` (Belleza), `OfTab` (Auto y Hogar), `MeTab` (mercado), `PrTab`, `ViTab`, `FeTab`, `InmTab`, `DlTab`, `InTab`, `NoTab`, `FiTab`, `SaTab`; cada una con su riel a la derecha y su barra · Ficha.tsx:507-566 (las piezas viven en Servicios.tsx, Oficios.tsx, Mercado.tsx y demás; no las leí) → FichaLimpia.tsx:154
- [x] **Reservaciones** · `rv` · `RsvTab` + `RsvRiel` · Ficha.tsx:567-571 → PestMesa.tsx:22
- [x] **Novedades** · `novedades` · `NovTab`; al tocar un ítem: mercado → pestaña Servicios y hoja del producto; tienda → pestaña Tienda; comida → pestaña Menú y hoja del plato · Ficha.tsx:572-578 → FichaLimpia.tsx:270
- [x] **Tienda, Productos o Rentar** · `tienda` con artículos · `TiendaTab` · Ficha.tsx:579-580 → PestTienda.tsx:39
- [x] **Eventos** · Pro y eventos · `EventosTab` · Ficha.tsx:581-582 → PestEventos.tsx:12
- [x] **Jobs** · si hay vacantes · `JobsTab` · Ficha.tsx:583-584 → PestJobs.tsx:16
- [x] **Reseñas** · Pro y `rs` · `ResTab` (móvil y desk) · «Ver menú» de «Lo más recomendado» → pestaña Menú · Ficha.tsx:585-586 → PestResenas.tsx:81
- [x] **Relacionados** · si hay · lista con tarjeta por negocio · Ficha.tsx:587-588, 338-390 → Partes.tsx:2
- [~] **Relacionados (tarjetas)** · cada tarjeta: foto, etiqueta, nombre, verificado, meta, abierto o cerrado, nota, chips; «Llamar» (si es móvil) o «Cómo llegar»; botón principal → `/n/{id}` · Ficha.tsx:350-381 → Partes.tsx:55 — «Llamar» y «Cómo llegar» de un relacionado: en su página.

### 6. Pestañas de contenido de FN

- [x] **Resumen** · ver sección 4 · FichaNueva.tsx:543-580 → FichaLimpia.tsx:237
- [x] **Catálogo (Servicios, Menú, Productos…)** · sin cita: `vende.tab` (móvil y desk); con cita: categorías en chips («Todos» y una por sección), lista de servicios con duración y precio, opciones obligatorias «ELIGE 1» · tocar un servicio abre la hoja de reserva (móvil) o lo elige en la columna (desk) · FichaNueva.tsx:581-593, 683-686, 354 → FichaLimpia.tsx:271
- [x] **Equipo** · con gente visible · tarjetas con foto, nombre, rol y especialidad (próxima hora, confirmación); «Ver su página» (si es silla rentada) y «Reservar con {nombre}» (si se puede elegir persona) · FichaNueva.tsx:594-611, 691-706 → FichaLimpia.tsx:275
- [x] **Reseñas** · siempre en la lista · `ResTab` (móvil y desk; desk además «Escribir reseña» / «Ver tu reseña») · FichaNueva.tsx:612, 707 → PestResenas.tsx:81
- [x] **Novedades** · con publicaciones · `NovTab`; «Ver horario» → pestaña Horario; al tocar un producto o plato → catálogo y hoja · FichaNueva.tsx:613, 677 → FichaLimpia.tsx:270
- [x] **Productos (Tienda con citas)** · `vende.tab` · FichaNueva.tsx:614, 690 → FichaLimpia.tsx:272
- [x] **Tienda o Renta** · tienda sin citas con artículos · `TiendaTab` · FichaNueva.tsx:708 → PestTienda.tsx:39
- [x] **Reservar** · `rv` · `RsvTab` (desk con título «Reservar mesa») · FichaNueva.tsx:615, 709 → PestMesa.tsx:22
- [x] **Eventos** · con eventos · `EventosTab` · FichaNueva.tsx:616, 710 → FichaLimpia.tsx:278
- [x] **Jobs** · con vacantes · `JobsTab` · FichaNueva.tsx:617, 711 → FichaLimpia.tsx:279
- [x] **Horario y cómo llegar** · con local · `HoursPro` (con semana abierta), mapa mini (tocar → cómo llegar), dirección o zona, «Cómo llegar», amenidades · FichaNueva.tsx:403-422, 618, 712 → FichaLimpia.tsx:280
- [x] **Antes de ir** · con FAQ o depósito · filas de depósito («Llegas a tu cita: se descuenta», «El negocio rechaza o no responde: se libera», «Cancelas con N h o más: se libera», «Cancelas con menos de N h o no llegas: se cobra $X»; «Tu depósito de $X») y acordeón de preguntas (la primera abierta por defecto) · FichaNueva.tsx:423-447, 619, 713 → FichaLimpia.tsx:192
- [x] **Relacionados** · con relacionados · lista de `BusinessRow` con «Ver» → `/n/{id}` · FichaNueva.tsx:448-450, 620, 714 → FichaLimpia.tsx:282
- [x] **Barra inferior de catálogo** · FN (no servicios): `vende.barra`; comida: «Desde $x» + Ordenar / Ver menú / Llamar; con sesión «Ordenar» abre la pestaña; sin pedidos «Llamar» · FichaNueva.tsx:210-217, 622 → FichaLimpia.tsx:232

### 7. Booking (reservar cita) en FN

- [~] **Hoja de reserva (móvil, 2 pasos)** · abre desde la barra «Reservar» o al elegir un servicio · paso 1 «Servicio y con quién» (quién, servicio, opciones obligatorias); paso 2 «Día y hora» (días y horas que da el servidor); total y botón «Continuar» → `/n/{id}/cita?…&i=&h=` (la página Booking vuelve a validar y cobra el depósito) · FichaNueva.tsx:815-850 (botón en 833), 761-811 → Cita.tsx:23 — la hoja de «Hacer cita» escoge servicio y hora y su botón dice «Seguir» o lo que falta (limpio/Cita.tsx).
- [x] **Textos de falta** · «Elige un servicio», «Elige con quién», «Elige las opciones», «Elige otra opción», «Elige una hora» · FichaNueva.tsx:823, 835 → Cita.tsx:38
- [~] **Servicio con extras** · si el servicio tiene extras, abre la hoja de siempre (`SvcHoja`) en vez de los 2 pasos · FichaNueva.tsx:828-829, 881 → Los extras se escogen dentro de la misma hoja nueva (Cita.tsx), ya no en SvcHoja.
- [x] **Horas del día** · `horasDeCita` (servidor) al elegir día; «Buscando horas…»; «Esa persona ya no recibe citas. Elige otra.»; «No quedan horas este día. Elige otro.» · FichaNueva.tsx:746-759, 794-811 (acción en acciones-cita.ts:22-28) → Cita.tsx:60
- [x] **Texto del depósito** · paso 2 y columna · «Todavía no es una cita: el negocio tiene que aceptarla…» o «…tiene que confirmarla» · FichaNueva.tsx:852-857, 843, 893 → Cita.tsx:61
- [~] **Columna de reserva (desk)** · tarjeta a la derecha con quién, servicio, día y hora, total, «Continuar» (deshabilitado con motivo) y «Ver N» (si hay más de 3 servicios) · al elegir a alguien del equipo, la tarjeta se ilumina un momento · FichaNueva.tsx:717-718, 860-902, 169-177 → La columna es una tarjeta con «Hacer cita» que abre la misma hoja (FichaLimpia.tsx, const columna); no lleva el formulario dentro.
- [~] **Sin reservas** · el negocio no recibe citas · texto del servidor; con `off === "nadie"` y teléfono, botón «Llamar»; con mensajes, «Escríbele» · FichaNueva.tsx:868-876, 603-605 (en Booking) → El texto sale en la columna y en la lista de servicios (sv.nota); el botón es Escríbele o Llamar (uno solo; llamar sigue en «Contactar»).

### 8. Hojas, barras y capas de F (`Ficha.tsx`, abajo y encima)

- [~] **Barra de pedido (móvil)** · comida, cuando no hay pedido activo y (Pro, o Free con cupo, o no se puede pedir) · texto «Desde $x» + aviso o cómo se paga · botón «Pedir» (Pro → pestaña Menú; Free → baja a la lista de platos) o «Llamar» · Ficha.tsx:789-801 → Barra nueva (FichaLimpia.tsx, const barra): «Desde $x» + Ordenar/Ver el menú/Llamar; el aviso de sin pedidos lo dice la tarjeta Hoy.
- [x] **Barras y hojas de cada categoría** · `SvcBarra`/`SvcHoja`, `OfBarra`/`OfHoja`/`HojaVehiculo`/`HojaCasa`, `SaBarra`/`SaHoja`/`SaSeguro`, `PrBarra`/`PrHoja`, `ViBarra`/`ViHoja`, `NoBarra`/`NoHoja`, `InBarra`/`InHoja`, `FeBarra`/`FeHoja`/`FeContacto`, `InmBarra`/`InmHoja`, `DlBarra`/`DlHoja`, `FiBarra`/`FiHoja`/`FiFecha`, `MeBarra`/`MeHoja` · cada una oculta cuando su pestaña está abierta · Ficha.tsx:759-788 → FichaLimpia.tsx:154
- [x] **Pedido de comida (capas)** · `MenuCapas` · hojas del plato, carrito y pago · Ficha.tsx:802 → PestMenu.tsx:216
- [x] **Entra para pedir** · al pulsar «Ir a pagar» sin sesión · `HojaEntrar` → `/n/{id}/pagar` · Ficha.tsx:87, 803 → FichaLimpia.tsx:169
- [x] **Capas de reseñas** · `ResCapas` (ver sección 9.3) · Ficha.tsx:804 → PestResenas.tsx:135
- [x] **Aviso de fallo** · toast de guardar y de otras acciones · `useAvisoFallo` · Ficha.tsx:164, 805 → FichaLimpia.tsx:97

### 9. Piezas compartidas

#### 9.1 Novedades (`Novedades.tsx`, `NovTab`)

- [x] **Vista** · al abrir la pestaña cuenta una vista por persona o dispositivo y día · Novedades.tsx:46 (acción `novVista`) → PestNovedades.tsx:33
- [x] **Seguir al negocio** · botón Seguir / Siguiendo; sin sesión → `/entrar?volver=…?tab=nov` · Novedades.tsx:47, 222-227 (acción `seguir`) → PestNovedades.tsx:2
- [x] **Filtros por tipo** · chips «Todo» y uno por tipo presente (solo si hay más de un tipo) · Novedades.tsx:229-233 → PestNovedades.tsx:100
- [x] **Error de la pestaña** · alerta con el mensaje del servidor o «No se pudo. Revisa tu conexión.» · Novedades.tsx:234, 52-56 → PestNovedades.tsx:94
- [x] **Fijado, tipo y «En hoy en el barrio · quedan N h»** · etiquetas de cada publicación · Novedades.tsx:240 → PestNovedades.tsx:104
- [~] **Votar a favor y en contra** · botones de voto y puntaje; sin sesión → entrar · Novedades.tsx:242 (acción `novVoto`) → PestNovedades.tsx:72 — el «No me gusta» está en la hoja de comentarios (limpio/PestNovedades.tsx).
- [x] **Comentarios (contador)** · cuenta comentarios o dice «Comentar»; abre la zona de comentarios · Novedades.tsx:244, 167-215 → PestNovedades.tsx:2
- [x] **Escribir comentario** · campo de hasta 300 caracteres y botón «Enviar»; cuenta silenciada → «Tu cuenta no puede publicar por ahora.» · Novedades.tsx:204-210 (acción `novComentar`, acciones-novedades.ts:21-26) → PestNovedades.tsx:123
- [x] **Me gusta en comentario** · no disponible en los propios · Novedades.tsx:186 (acción `novLikeComentario`) → PestNovedades.tsx:128
- [x] **Respuesta del negocio** · bloque debajo del comentario con el logo y «NEGOCIO» · Novedades.tsx:190-199 → PestNovedades.tsx:2
- [x] **«Más votado»** · etiqueta en el primer comentario si hay 5 o más votos · Novedades.tsx:181 → PestNovedades.tsx:126
- [x] **Traducir** · «Ver traducción» en comentarios y respuestas (si está en otro idioma) · Novedades.tsx:16, 173-184 → PestNovedades.tsx:34
- [~] **Guardar oferta** · solo en ofertas · Novedades.tsx:245 (acción `novGuardar`) → PestNovedades.tsx:114 — en la hoja de comentarios (limpio/PestNovedades.tsx).
- [x] **Compartir** · comparte el título con `?tab=nov` · Novedades.tsx:246 → PestNovedades.tsx:115
- [x] **Oferta con producto** · precio actual y precio anterior tachado (por libra si aplica) · botón «Pedir · $x» (comida) o «Apartar · $x» (tienda) → `onItem(id)` · Novedades.tsx:70-89 → PestNovedades.tsx:33
- [x] **«Hoy hay» con producto** · botón «Agregar al pedido» o «Apartar» → `onItem(id)` · Novedades.tsx:90-92 → PestNovedades.tsx:33
- [x] **Aviso de horario** · «Cerrado todo el día», «Abrimos más tarde», «Cerramos más temprano», «Horario extendido» · botón «Ver horario» → `onHoras` · Novedades.tsx:93-106 → PestNovedades.tsx:33
- [x] **Cupón para seguidores** · código visible solo a quien sigue; si no sigue, «Seguir para verlo»; si ya lo usó, «YA LO USASTE»; si se acabó, «SE TERMINÓ»; botón «Pedir» → `onItem("")` · Novedades.tsx:108-124 → PestNovedades.tsx:29
- [x] **Encuesta** · opciones con porcentaje tras votar; «YA VOTASTE»; «Ya se votó desde este teléfono» (un voto por aparato) · Novedades.tsx:125-145 (acción `novEncuesta`) → PestNovedades.tsx:28
- [x] **Enlace de publicación** · según `link`: producto → `onItem`; menú → `onItem("")`; llamar → `tel:`; escribir → `/cuenta/mensajes/{id}` (con `contarToque`); evento → `ev.href`; vacante → `vc.href`; web → nueva pestaña sin referencia · Novedades.tsx:147-164 → PestNovedades.tsx:59
- [x] **Fotos de la publicación** · 1 o 2 columnas, 120 a 200 px · Novedades.tsx:247-251 → PestNovedades.tsx:107
- [~] **Reportar publicación** · `ReportarContenido kind="post"` · Novedades.tsx:254-255 → PestNovedades.tsx:116 — en la hoja de comentarios (limpio/PestNovedades.tsx).
- [x] **Vacío** · «No hay publicaciones de este tipo.» · Novedades.tsx:259 → PestNovedades.tsx:120

#### 9.2 Reseñas en la ficha (`Resenas.tsx`)

- [x] **Fecha relativa** · «AHORA», «AYER», «HACE N DÍAS/SEMANAS/MESES» · Resenas.tsx:24-32 → PestResenas.tsx:20
- [x] **Origen de la reseña (etiqueta)** · VERIFICADA · DELIVERY / PARA RECOGER / RESERVÓ / CON CITA / VISITANTE; con cita, «VERIFICADA · CON {nombre}» · Resenas.tsx:33-36, 144 → PestResenas.tsx:22
- [x] **Datos de la reseña (hasta 6)** · por tipo de negocio: noche, fiestas y transporte, mercados y tiendas, doctores y profesionales, hogar y auto, comida (caliente, a tiempo, precio) · Resenas.tsx:39-133 → PestResenas.tsx:40
- [x] **Tarjeta de reseña** · rango y conteo, puntos, estrellas, cuándo (y «EDITADA»), origen, datos, texto, fotos (tocar → visor), «Recomienda:», respuesta del negocio (o «QUIERE ARREGLARLO» si ofrece solución) · Resenas.tsx:136-161 → PestResenas.tsx:31
- [x] **«TU RESEÑA»** · etiqueta en tu propia reseña (borde oscuro) · Resenas.tsx:147 → PestResenas.tsx:36
- [x] **Útil** · botón con contador; sin sesión → entrar a `?tab=rev`; si no entra, aviso 3,2 s · Resenas.tsx:156, 177-185 (acción `utilResena`, acciones-resena.ts:20-25) → PestResenas.tsx:33
- [x] **Ver y editar (tu reseña)** · → `/n/{id}/resena/tuya` · Resenas.tsx:158, 197 → PestResenas.tsx:46
- [x] **Reportar reseña** · hoja con motivos (no fue cliente o es falsa, ofensiva, datos personales, spam o publicidad, escrita por el dueño o la competencia, otra cosa) y detalle de hasta 300 caracteres · «Reportada · en revisión» si ya la reportaste · Resenas.tsx:159, 186-193, 607-668 (acción `reportarRes`, acciones-resena.ts:27-33) → PestResenas.tsx:2
- [x] **Recibimos tu reporte** · pantalla de confirmación «To'Latino la revisa en 48 h» · Resenas.tsx:659-664 → PestResenas.tsx:147
- [x] **Visor de fotos de reseña** · anterior/siguiente, cierre · Resenas.tsx:669-688 → PestResenas.tsx:2
- [x] **Cifras (promedio, estrellas, conteo)** · solo con 5 o más reseñas · Resenas.tsx:205-216 → PestResenas.tsx:76
- [x] **Verificadas (línea)** · «N VERIFICADAS POR PEDIDO O RESERVA» o «RESEÑAS DE VISITANTES · AÚN SIN PEDIDOS VERIFICADOS»; rótulos propios de Iglesia, Inmueble, Autos y Doctores · Resenas.tsx:217-231 → PestResenas.tsx:114
- [x] **Lo que importa (aspectos)** · porcentajes por tipo (comida: caliente, a tiempo, vale lo que cuesta, sabor; 15 rótulos propios por tipo) · nota de cuántas reseñas y de qué periodo · Resenas.tsx:232-318 → PestResenas.tsx:97
- [x] **Pocas reseñas** · con 1 a 4: conteo y «Con menos de 5 reseñas no mostramos promedio.»; con 0: «Aún sin reseñas / ¿Ya fuiste? Cuéntanos cómo te fue.» · Resenas.tsx:320-339 → PestResenas.tsx:112
- [x] **Tu pedido de hoy (prompt)** · si hay un pedido, mesa, visita, cita, apartado, fiesta, viaje, noche o inscripción sin reseñar · cinco estrellas (1 a 5) → `/n/{id}/resena?pedido=…&e=n` · Resenas.tsx:340-372, 200 → PestResenas.tsx:55
- [x] **Resumen de reseñas** · Free: 2 destacadas (3 en el contrato de Free); botón «Escribir reseña» o «Ver tu reseña» · Resenas.tsx:376-427 → Está en la vista nueva.
- [~] **Pestaña Reseñas (Pro)** · cifras y barras (tocar una barra filtra por estrellas), verificadas, lo que importa, temas («LO QUE MÁS MENCIONAN»), tu pedido de hoy, «LOS MÁS RECOMENDADOS» (→ menú), filtros, orden, «Cómo funcionan las reseñas» · Resenas.tsx:431-604 → PestResenas.tsx:81 — las barras ya no filtran; quedan los filtros de 5 estrellas y críticas (limpio/PestResenas.tsx).
- [x] **Filtros** · Todas; Verificadas (oculto si el negocio no tiene verificadas); Con fotos; Con respuesta (solo Pro); Críticas 1 a 3 ★ · Resenas.tsx:451, 537 → PestResenas.tsx:98
- [x] **Orden** · Más recientes, Más útiles, Más altas, Más bajas · Resenas.tsx:452, 541-544 → PestResenas.tsx:100
- [x] **Quitar filtros y conteo** · «N reseñas con estos filtros» y «Quitar filtros» · Resenas.tsx:545-550 → PestResenas.tsx:124
- [x] **Ver más reseñas (paginación por cursor)** · botón; mientras carga queda deshabilitado · Resenas.tsx:558 (acción `masResenas`, acciones-resena.ts:14-18) → PestResenas.tsx:127
- [x] **Carga inicial de la lista** · al abrir la pestaña, si hay reseñas · Resenas.tsx:446 → PestResenas.tsx:3
- [x] **Vacío con filtros** · «Ninguna reseña con estos filtros. Prueba con otros o quítalos.» · Resenas.tsx:552-557 → PestResenas.tsx:126
- [x] **Error al cargar** · «No se pudo cargar. Revisa tu conexión.» · Resenas.tsx:441 → PestResenas.tsx:91
- [x] **Aviso de Útil y de reportar** · cápsula oscura 3,2 s, arriba en computadora y abajo en teléfono · Resenas.tsx:615-619 → PestResenas.tsx:146
- [x] **Escribir reseña (botón)** · → `/n/{id}/resena/tuya` si ya tienes una, si no `/n/{id}/resena` · Resenas.tsx:194 → PestResenas.tsx:74

#### 9.3 Otras piezas de la ficha

- [x] **Confianza** · tarjeta «CONFIANZA» con icono verificado o escudo; garantía del trabajo (con meses y detalle); cada dato con «verificada» o «declarado por el negocio»; sin datos, no sale · Confianza.tsx:8-22 → Confianza.tsx:7
- [x] **Corazón de plato o producto** · botón con `aria-pressed` y color rojo al guardar; sin sesión → `/entrar?volver=` con el plato y se guarda al volver; con sesión, `platoGuardar` (o `platoPoner` al volver) · Corazon.tsx:17-45 (acciones-platos.ts:16-18); usado en la hoja del plato, del producto de mercado y del artículo de tienda (no en F ni FN directamente) → PestMenu.tsx:136
- [x] **Dato para el carro (Para tu estado y tu carro a cambio)** · solo en la ficha de Venta de autos (Dealer.tsx) · selector de estado, valor del carro a cambio (opcional), botón «Calcular» → `carroParaTi` · muestra precio, impuesto, placas, cargo, carro a cambio, total estimado; errores por estado, valor o carro ya vendido · ParaTi.tsx:17-58 (acción acciones-para-ti.ts:6-8) → PestAutos.tsx:49
- [x] **Lo que dice el negocio sobre alergias** · solo en platos y productos (no en F ni FN) · bloques «ES · lo marcó el negocio», «PUEDE CONTENER», «NO LLEVA», «Con lo que elegiste, también lleva», «Una opción no dice si cumple», «El negocio no ha dicho…»; siempre «Si tienes una alergia, pregúntale al negocio antes de pedir.» · Lleva.tsx:10-41 → PestMenu.tsx:143
- [x] **Fotos de un plato (deslizar)** · hasta 5 fotos con puntos y flechas del teclado; solo la primera se carga al abrir · solo lo usa MenuCliente.tsx · FotosPlato.tsx:8-28 → PestMenu.tsx:140
- [x] **Precio anterior** · «Antes» (solo lector) y precio tachado; solo en la ficha de Mercado, Tienda y Mayoreo · PrecioAntes.tsx:7-10 → Venta.tsx:10
- [x] **Qué traer** · listas «QUÉ TRAER» (o «TEN A MANO» si es teleconsulta) y «CÓMO PREPARARTE» · se usa en la fila de Doctores, Salud, Consulta y el estado de cita · QueTraer.tsx:10-21 → ServSalud.tsx:79
- [x] **En cuántas visitas** · lista de fases con precio o «Pregunta el precio»; con seguro: «SIN SEGURO»; sin cifras, solo lo que se hace · se oculta si hay menos de 2 fases · Visitas.tsx:8-26 → ServSalud.tsx:78
- [x] **Fila de hoy (tarjeta)** · nota: «NADIE…», «1 LUGAR…», «GRUPO delante · ~N min»; «Estás en la fila»; «MESA LISTA»; «Abre cuando abra el restaurante»; «En pausa por ahora»; pulsar → `/n/{id}/fila` · sin fila, no sale · FilaTarjeta.tsx:12-32 (esperaTxt en 12-16) → FichaLimpia.tsx:240
- [x] **Reportar negocio o propiedad, publicación o vacante** · sin sesión → `/entrar?volver=…`; motivos (publicación y vacante: spam, falso, ofensivo, otra cosa; negocio y propiedad: motivos propios) · nota de hasta 300 · «Gracias. To'Latino lo revisa…» o «Ya lo habías reportado» · ReportarContenido.tsx:13-47 (acción `contenidoReportar`, acciones-reportar.ts:7-13) → Reportar.tsx:11
- [~] **Vacantes (lista)** · cada una: título, tipo y hace cuánto, pago por hora, «+ PROPINAS», días y horario, idiomas, hasta 3 beneficios, estado de tu solicitud (ENVIADA, VISTA, TE VAN A LLAMAR, ENTREVISTA, NO SELECCIONADO, RETIRADA, CERRADA) · tocar → `/n/{id}/empleo/{job}` · Jobs.tsx:43-69, 18-21 → PestJobs.tsx:40 — en la lista quedan pago, días y horas; idiomas y beneficios, en la página de la vacante.
- [x] **Guardar vacante** · corazón por fila; sin sesión → `/entrar?volver=…?tab=jobs` · Jobs.tsx:28-36, 54 (acción `vacGuardar`, acciones-jobs.ts:18) → PestJobs.tsx:2
- [x] **Encabezado de vacantes** · «Están contratando» y «N vacantes · aplicas sin CV» · Jobs.tsx:38-42 → PestJobs.tsx:2
- [x] **Eventos (lista)** · «Próximos eventos»; cada evento con su tarjeta: fecha, GRATIS / DESDE $x / CON BOLETOS; tocar → `x.href` · Eventos.tsx:14-25 → PestEventos.tsx:12
- [x] **Anillo de avisos de hoy (visor)** · barras de progreso por aviso, tocar izquierda/derecha para cambiar, «Ver la página» (cierra y va a `finHoy`), Esc cierra, flechas; en computadora, ventana de 400 × 680 · VideoNegocio.tsx:160-217 → Historias.tsx:12
- [-] **Video de tarjeta** · no se usa en esta página (solo en listas de negocios) · VideoNegocio.tsx:75-118 → No es de esta página.
- [-] **Pedido de negocio sin servicio (franja)** · texto «no está recibiendo nada nuevo» y botón de cancelar o pedir ayuda · lo usa FranjaSeFue.tsx (fuera de esta página) · NegocioSeFue.tsx:16-30 → No es de esta página (FranjaSeFue).
- [-] **Aviso de pago en revisión** · «Estamos revisando tu pago. Te contestamos antes de {hora}.» · no lo usa esta página (lo usan pagos) · NegocioSeFue.tsx:33-42 → No es de esta página (pagos).
- [x] **Aviso de vista de equipo** · ver sección 0 · AvisoEquipo.tsx:16-27 → ../page.tsx:307

### 10. Páginas hijas

#### 10.1 Fotos (`fotos/page.tsx` y `fotos/Galeria.tsx`)

- [-] **Galería (página)** · siempre que el negocio exista · título «Fotos · {nombre}»; `?at=N` abre la foto N · fotos/page.tsx:9-37 (`galeria` de lib/ficha) → Lo decide la página del servidor (fotos/page.tsx), la misma para los dos diseños.
- [x] **Cuadrícula (teléfono)** · 3 columnas; tocar → visor · Galeria.tsx:79-81 → fotos/GaleriaL.tsx:14
- [x] **Cuadrícula (escritorio)** · mosaico 200 px; tocar → visor · Galeria.tsx:99-101 → fotos/GaleriaL.tsx:14
- [x] **Visor** · pantalla completa en teléfono, ventana en escritorio; deslizar o flechas del teclado; Esc cierra; contador «N / M» en escritorio · Galeria.tsx:107-146, 36-44 → fotos/GaleriaL.tsx:14
- [x] **Anterior y siguiente** · flechas en pantalla (escritorio) y botones abajo (teléfono) · Galeria.tsx:126-131, 133-141 → fotos/GaleriaL.tsx:14
- [x] **Reportar foto** · sin sesión → `/entrar?volver=/n/{id}/fotos?at=N`; motivos y nota de hasta 200 · envío `reportarFoto` · «Reportada» tras reportar · Galeria.tsx:48-62, 137-139, 149-191 → fotos/GaleriaL.tsx:14
- [x] **Confirmación de reporte** · «Gracias…» con Listo · Galeria.tsx:179-187 → fotos/GaleriaL.tsx:14
- [x] **Volver** · flecha o «Volver a…» → `/n/{id}` · Galeria.tsx:33, 69, 87 → fotos/GaleriaL.tsx:14
- [x] **Error al reportar** · «No se pudo. Prueba de nuevo.» · Galeria.tsx:61 → fotos/GaleriaL.tsx:14

#### 10.2 Reseña (`resena/page.tsx` y `resena/Escribir.tsx`)

- [-] **Sin sesión** · → `/entrar?volver=/n/{id}/resena` (con `pedido` y `e` si vienen) · resena/page.tsx:17 → Lo decide la página del servidor (resena/page.tsx), la misma para los dos diseños.
- [-] **Dueño o equipo activo** · no reseña su propio negocio → `/n/{id}` · resena/page.tsx:19 → Lo decide la página del servidor (resena/page.tsx), la misma para los dos diseños.
- [-] **Ya tienes una reseña** · → `/n/{id}/resena/tuya` · resena/page.tsx:23 → Lo decide la página del servidor (resena/page.tsx), la misma para los dos diseños.
- [-] **Sin datos para reseñar** · 404 · resena/page.tsx:22 → Lo decide la página del servidor (resena/page.tsx), la misma para los dos diseños.
- [x] **Sobre qué visita** · elegir entre la verificada (si hay pedido, mesa o cita terminada) y la de visitante; el texto de ayuda depende del tipo · Escribir.tsx:55-63, 282-295 (la verificada no se puede cambiar si editas) → resena/EscribirL.tsx:14
- [x] **Estrellas** · 1 a 5, con texto (Malo, Regular…); llega preseleccionada con `?e=` · Escribir.tsx:34, 65, 299-309 → resena/EscribirL.tsx:14
- [x] **Lo que importa (grupos)** · preguntas por tipo de negocio (comida: sabor, temperatura o cómo llegó, cuánto esperaste, precio; también las de Iglesia, Inmueble, Autos, Salud, Profesionales, Mercado, Tienda, Fiesta, Transporte, Noche, Inscripción y Hogar) · Escribir.tsx:66-183, 311-334 → resena/EscribirL.tsx:14
- [x] **Dato de la visita o pedido (solo lectura)** · tres o cuatro datos según el tipo, con «Este dato sale de To'Latino, no se edita» · Escribir.tsx:186-241, 336-341 → resena/EscribirL.tsx:14
- [x] **Qué recomiendas** · chips con los platos del menú del pedido; solo comida · Escribir.tsx:335-343 → resena/EscribirL.tsx:14
- [x] **Texto de la reseña** · de 20 a 1000 caracteres, contador; placeholder por tipo · Escribir.tsx:344-359 → resena/EscribirL.tsx:14
- [x] **Aviso de datos personales** · si hay teléfonos o correos, «Quita teléfonos y correos…» · no se publica con ellos · Escribir.tsx:48, 352-357 → resena/EscribirL.tsx:14
- [x] **Datos de salud o de tu caso** · si el texto los tiene, el envío queda bloqueado con «QUITAR DATOS DE SALUD O DE TU CASO» · Escribir.tsx:48-49 → resena/EscribirL.tsx:14
- [x] **Fotos (hasta 6)** · subir con el selector de imágenes; quitar cada una; «Subiendo…»; error de subida · no hay fotos en Iglesias ni en Niños · Escribir.tsx:243-253, 360-377, 411 → resena/EscribirL.tsx:14
- [x] **Calificación baja (1 y 2 estrellas)** · texto de a dónde acudir según el tipo (Ayuda con la visita, la cita, el pedido, la fiesta, el viaje, la noche, la inscripción, el dealer o la iglesia); en comida, «La reseña no devuelve dinero…» · botón «Ir a Ayuda con …» (rutas de ayuda: `/mercado/{n}/ayuda`, `/apartado/{n}/ayuda`, `/vis/{n}/ayuda`, `/insc/{n}/ayuda`, `/noche/{n}/ayuda`, `/fiesta/{n}/ayuda`, `/viaje/{n}/ayuda`, `/cita/{n}/ayuda`) · Escribir.tsx:378-395 → resena/EscribirL.tsx:14
- [x] **Aviso de niños** · «No escribas el nombre de tu niño…» · Escribir.tsx:408 → resena/EscribirL.tsx:14
- [x] **Aviso de iglesia** · «Las reseñas de iglesias no llevan fotos…» · Escribir.tsx:410 → resena/EscribirL.tsx:14
- [x] **Reglas** · «Se publica al instante… Puedes editarla durante 48 h.» (y si el negocio puede responder) · Escribir.tsx:273-274, 398-403 → resena/EscribirL.tsx:14
- [x] **Publicar o guardar cambios** · botón deshabilitado mientras falta algo; falta con su motivo («FALTA: TU CALIFICACIÓN», «ESCRIBIR AL MENOS 20 LETRAS», etc.); «SE PUBLICA AL INSTANTE» · Escribir.tsx:49, 405-406, 254-262 (acción `publicarResena`, acciones-resena.ts:35-43) → resena/EscribirL.tsx:14
- [x] **Éxito** · → `/n/{id}/resena/tuya?ok=1` (publicada) o `?ok=2` (actualizada) · Escribir.tsx:259 → resena/EscribirL.tsx:14
- [x] **Entra para publicar** · si no hay sesión al publicar → `/entrar?volver=…/resena` · Escribir.tsx:260 → resena/EscribirL.tsx:14
- [x] **Cuenta silenciada** · «Tu cuenta no puede publicar por ahora.» · acciones-resena.ts:39 → resena/EscribirL.tsx:14
- [x] **Así la van a ver (escritorio)** · la tarjeta real con lo que llevas escrito · Escribir.tsx:264-271, 432-434 → resena/EscribirL.tsx:14
- [x] **Volver** · a la ficha (con pestaña Reseñas si es Pro) o a «Tu reseña» si editas · Escribir.tsx:53, 417, 426 → resena/EscribirL.tsx:14
- [x] **Error al publicar** · alerta con el mensaje del servidor o «No se pudo publicar. Revisa tu conexión.» · Escribir.tsx:257-261 → resena/EscribirL.tsx:14

#### 10.3 Tu reseña (`resena/tuya/page.tsx` y `resena/tuya/Tuya.tsx`)

- [-] **Sin sesión** → `/entrar?volver=…/resena/tuya` · tuya/page.tsx:14 → Lo decide la página del servidor (tuya/page.tsx), la misma para los dos diseños.
- [-] **Sin reseña tuya** → `/n/{id}/resena` · tuya/page.tsx:17 → Lo decide la página del servidor (tuya/page.tsx), la misma para los dos diseños.
- [x] **Aviso de éxito** · «Listo: tu reseña está publicada.» (ok=1) o «Listo: actualizamos tu reseña.» (ok=2) · Tuya.tsx:66-71, 18 → resena/tuya/TuyaL.tsx:14
- [x] **Estado de la reseña** · publicada («RESEÑA PUBLICADA»), el negocio respondió («EL NEGOCIO RESPONDIÓ», o «quiere arreglarlo» si ofrece solución), en revisión («EN REVISIÓN», hasta 48 h), revisada («REVISADA»), oculta («OCULTA», con el motivo) · Tuya.tsx:39-50, 72-83 → resena/tuya/TuyaL.tsx:14
- [x] **Pasos del estado** · publicada, el negocio recibió el aviso, respuesta del negocio o «Este negocio no responde reseñas en To'Latino» (no Pro), «To'Latino la revisa · hasta 48 h» · Tuya.tsx:51-56 → resena/tuya/TuyaL.tsx:14
- [x] **Así la ven los vecinos** · la tarjeta real · Tuya.tsx:84-89 → resena/tuya/TuyaL.tsx:14
- [x] **Hasta cuándo se edita** · «PUEDES EDITARLA HASTA EL …» (fecha y hora de la zona del negocio) · Tuya.tsx:29-35, 107-110 → resena/tuya/TuyaL.tsx:14
- [x] **Editar** · → `/n/{id}/resena` (deshabilitado si ya no se puede) · Tuya.tsx:112 → resena/tuya/TuyaL.tsx:14
- [x] **Borrar** · pide confirmar «¿Borrar tu reseña? Se quita de la página… y no se puede recuperar.» con «Sí, borrar» (`quitarMiResena`, luego → `/n/{id}`) o «No» · Tuya.tsx:113, 115-123, 58-64 (acción acciones-resena.ts:45-52) → resena/tuya/TuyaL.tsx:14
- [x] **Sin Editar ni Borrar cuando está oculta** · el bloque entero no sale · Tuya.tsx:107 → resena/tuya/TuyaL.tsx:14
- [x] **Ver en la página de {negocio}** · → `/n/{id}` (con `?tab=rev` si es Pro) · Tuya.tsx:36, 127 → resena/tuya/TuyaL.tsx:14
- [x] **Error al borrar** · «No se pudo borrar. Revisa tu conexión.» · Tuya.tsx:61 → resena/tuya/TuyaL.tsx:14

#### 10.4 Empleo (`empleo/[job]/page.tsx`, `Vacante.tsx`)

- [-] **Vacante** · la vacante no existe → 404 · empleo/[job]/page.tsx:17 → Lo decide la página del servidor (empleo/[job]/page.tsx), la misma para los dos diseños.
- [x] **Vacante (cuerpo)** · negocio, puesto, pago por hora (antes de impuestos), horario, días, idiomas, puestos, el trabajo, lo que piden («NECESITAS»), lo que ofrecen («TE OFRECEN»), aviso «Para aplicar no se pide CV, estatus migratorio, SSN ni ningún pago…» · Vacante.tsx:67-105 → empleo/[job]/VacanteL.tsx:14
- [x] **Tu solicitud** · si ya aplicaste: estado con etiqueta y «Enviada el … · ver estado» → `/solicitud/{número}` · Vacante.tsx:46-54, 62 → empleo/[job]/VacanteL.tsx:14
- [x] **Aplicar (botón)** · si ya tienes una solicitud viva: «Ver mi solicitud»; si no: «Aplicar» → `/n/{id}/empleo/{job}/aplicar` (con sesión) o `/entrar?volver=…/aplicar` · Vacante.tsx:41, 105 → empleo/[job]/VacanteL.tsx:14
- [x] **Guardar vacante (corazón)** · sin sesión → `/entrar?volver=…/empleo/{id}` · Vacante.tsx:33-42, 107 (acción `vacGuardar`) → empleo/[job]/VacanteL.tsx:14
- [x] **Compartir** · comparte la página · Vacante.tsx:42, 117, 136 → empleo/[job]/VacanteL.tsx:14
- [x] **Vacantes parecidas** · lista de la misma ciudad; tocar → su vacante · Vacante.tsx:91-104 → empleo/[job]/VacanteL.tsx:14
- [x] **Reportar vacante** · `ReportarContenido kind="job"` (móvil y escritorio) · Vacante.tsx:121, 138 → empleo/[job]/VacanteL.tsx:14
- [x] **Volver** · → `/n/{id}?tab=jobs` · Vacante.tsx:31 → empleo/[job]/VacanteL.tsx:14
- [x] **«SIN CV · TOMA 1 MINUTO»** · solo en escritorio, cuando no tienes solicitud · Vacante.tsx:135 → empleo/[job]/VacanteL.tsx:14
- [x] **Barra inferior (móvil)** · corazón y botón Aplicar (o Ver mi solicitud) · Vacante.tsx:122-125 → empleo/[job]/VacanteL.tsx:14
- [x] **Error al guardar** · aviso de fallo · Vacante.tsx:39 → empleo/[job]/VacanteL.tsx:14

#### 10.5 Aplicar (`empleo/[job]/aplicar/page.tsx`, `Aplicar.tsx`)

- [-] **Sin sesión** → `/entrar?volver=…/aplicar` · aplicar/page.tsx:15 → Lo decide la página del servidor (aplicar/page.tsx), la misma para los dos diseños.
- [-] **Ya tienes una solicitud viva** → `/solicitud/{número}` · aplicar/page.tsx:19 → Lo decide la página del servidor (aplicar/page.tsx), la misma para los dos diseños.
- [x] **Campos** · nombre y apellido (80), teléfono (20, con formato), experiencia (Sin experiencia, 1 año, 3 años, 4 o más… chips), nota opcional (200), días que puedes (7 botones; «PUEDES TODOS LOS DÍAS» si cubres el puesto), idiomas (Español, Inglés) · Aplicar.tsx:51-66 (tomado del perfil si existe) → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Requisitos** · una casilla por requisito del puesto; todos marcados para enviar · Aplicar.tsx:85-95, 30 → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Faltantes** · «FALTA: TU NOMBRE / TU TELÉFONO / TU EXPERIENCIA / LOS DÍAS QUE PUEDES / CONFIRMAR LOS REQUISITOS» (bloquea el botón) · Aplicar.tsx:31-32, 105 → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Enviar solicitud** · `vacAplicar` · éxito → `/solicitud/{número}?ok=1`; sin sesión → entrar; error del servidor o «No se pudo enviar. Revisa tu conexión.» · Aplicar.tsx:34-42, 104 (acción acciones-jobs.ts:19-26, que avisa al negocio) → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Resumen (escritorio)** · puesto, pago, días, horario y tus días · Aplicar.tsx:106, 130 → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Aviso de privacidad** · «Tu teléfono solo lo ve {negocio}. No se pide CV, estatus migratorio ni SSN.» · Aplicar.tsx:98-102 → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Pie** · «LO VES EN TU SOLICITUD CUANDO RESPONDAN» · Aplicar.tsx:105 → empleo/[job]/aplicar/AplicarL.tsx:10
- [x] **Volver** · → `/n/{id}/empleo/{job}` · Aplicar.tsx:33 → empleo/[job]/aplicar/AplicarL.tsx:10

#### 10.6 Licencia (`licencia/page.tsx`, `licencia/Licencia.tsx`)

- [-] **Página de la licencia** · sin licencia registrada → 404 · licencia/page.tsx:20 → Lo decide la página del servidor (licencia/page.tsx), la misma para los dos diseños.
- [x] **Título y explicación** · «¿Puede hacerlo por ley?» y «Lo que su licencia le permite, quién la emitió y cómo la verificas tú mismo.» · Licencia.tsx:41-42 → licencia/LicenciaL.tsx:10
- [x] **Aviso fijo** · «Nadie te garantiza un resultado.» y la advertencia contra promesas de aprobación o de devolución de impuestos · Licencia.tsx:44-46 → licencia/LicenciaL.tsx:10
- [x] **Tarjeta de cada licencia** · estado: VERIFICADA POR TO'LATINO (con fecha), en revisión (72 h), vencida, o no se pudo verificar; «Vigente», «Activa · sin sanciones», «En revisión», «Vencida», «No aparece en el registro», «No se pudo comprobar» · Licencia.tsx:48-53, 56-69 → licencia/LicenciaL.tsx:10
- [x] **Datos de la licencia** · emitida por, número, estado, próxima revisión (solo si está vigente) · Licencia.tsx:54, 63 → licencia/LicenciaL.tsx:10
- [x] **Lo que puede hacer / lo que no puede** · texto de la licencia y límites · Licencia.tsx:61-62 → licencia/LicenciaL.tsx:10
- [x] **Enlace al registro oficial** · abre en otra pestaña con `noopener`; «Busca la autoridad de tu estado» o «Verifícala tú en el registro oficial» · Licencia.tsx:64-66 → licencia/LicenciaL.tsx:10
- [x] **Cómo la verificamos** · tres pasos (según sea local o en el registro) · Licencia.tsx:71-76 → licencia/LicenciaL.tsx:10
- [x] **Volver** · móvil flecha; escritorio «Volver a la ficha» → `/n/{id}` · Licencia.tsx:30, 38 → licencia/LicenciaL.tsx:10

#### 10.7 Fila de hoy (`fila/page.tsx`, `fila/Fila.tsx`, `fila/FilaSalud.tsx`, `fila/acciones.ts`)

- [-] **Decide qué fila es** · si es clínica sin cita → `FilaSalud`; si no, la fila del restaurante (`Fila`) · fila/page.tsx:18-29 → Lo decide la página del servidor (fila/page.tsx), la misma para los dos diseños.
- [-] **Fila no encendida y sin lugar propio (clínica)** · redirige a `/n/{id}?tab=svc` · fila/page.tsx:27 → Lo decide la página del servidor (fila/page.tsx), la misma para los dos diseños.
- [x] **Fila de restaurante, sin cuenta** · ver es libre; anotarse pide cuenta · Fila.tsx:18-30 → fila/FilaL.tsx:8
- [~] **Cuántos son (1 a N)** · chips hasta el máximo; «Para más de N, llama al restaurante.» · Fila.tsx:20, 60-61 → fila/FilaL.tsx:8 — ahora es un contador «− n +».
- [x] **Anotarme** · `filaAnotar` con el número de personas · si no recibe → no sale · Fila.tsx:65 (acción acciones-fila.ts:7-12) → fila/FilaL.tsx:8
- [x] **Estado de la fila** · «Eres el siguiente grupo», «N grupos delante · unos N min», «Tu mesa está lista: di si vas», «Te esperan en la entrada» («Di tu nombre en la entrada.»), «La fila está en pausa», «El restaurante está cerrado» · Fila.tsx:36-41 → fila/FilaL.tsx:8
- [x] **Voy** · cuando te llaman · `filaContestar(id, "voy")` · Fila.tsx:66 (acciones-fila.ts:13-20) → fila/FilaL.tsx:8
- [x] **Salir de la fila** · pide confirmar «¿Salir de la fila? Pierdes tu lugar.» con «Sí, salir» y «Quedarme» · Fila.tsx:67-71 → fila/FilaL.tsx:8
- [x] **Mensaje de fin** · «Saliste de la fila.», «N te quitó de la fila…», «N cerró por hoy y la fila terminó.» · Fila.tsx:35, 50 → fila/FilaL.tsx:8
- [x] **Se refresca sola** · cada 15 s con lugar, 30 s sin él; sube al tope al cambiar de estado · Fila.tsx:21-22 → fila/FilaL.tsx:8
- [x] **Error** · alerta con el mensaje del servidor o «No se pudo. Revisa tu conexión.» · Fila.tsx:27-30, 64 → fila/FilaL.tsx:8
- [x] **Volver** · → `/n/{id}` · Fila.tsx:46 → fila/FilaL.tsx:8
- [~] **Clínica: apartar lugar** · chips de «¿PARA QUÉ VIENES?» (servicios de walk-in) y «¿A CUÁNTOS VAN A ATENDER?»; botón «Apartar mi lugar» (con sesión) o «Entra y aparta tu lugar»; avisa que no es cita · FilaSalud.tsx:61-67 (acción `apartarLugar`, fila/acciones.ts:7-12) → fila/FilaSaludL.tsx:10 — ahora es un contador «− n +».
- [x] **Clínica: tu número** · número grande, «Es tu turno: pasa» o «Nadie va antes que tú» / «N lugares antes que tú», servicio y personas, instrucciones según estado · FilaSalud.tsx:42-60 → fila/FilaSaludL.tsx:10
- [x] **Clínica: «Ya llegué»** · cuando vas en camino · `lugarMover(id, "llegue")` · FilaSalud.tsx:55 → fila/FilaSaludL.tsx:10
- [x] **Clínica: «Cómo llegar»** · cuando vas en camino · abre la dirección · FilaSalud.tsx:57, 37 → fila/FilaSaludL.tsx:10
- [x] **Clínica: «Soltar mi lugar»** · `lugarMover(id, "nove")` · FilaSalud.tsx:58 (acción fila/acciones.ts:18-23) → fila/FilaSaludL.tsx:10
- [x] **Clínica: se actualiza sola** · cada 15 s con la pantalla a la vista · FilaSalud.tsx:26-27 (acción `lugarComoVa`, fila/acciones.ts:14-17) → fila/FilaSaludL.tsx:10
- [x] **Clínica: aviso de lugar soltado** · «Tu lugar se soltó: no estabas cuando te llamaron o pasaron 3 horas…» · FilaSalud.tsx:75 → fila/FilaSaludL.tsx:10
- [x] **Clínica: «Si es grave, llama al 911»** · siempre · FilaSalud.tsx:38, 82 → fila/FilaSaludL.tsx:10
- [x] **Clínica: qué traer** · `QueTraer` del servicio elegido · FilaSalud.tsx:76 → fila/FilaSaludL.tsx:10
- [x] **Clínica: llamar** · si hay teléfono · FilaSalud.tsx:78 → fila/FilaSaludL.tsx:10
- [x] **Clínica: no se puede apartar** · «Ahora no se puede apartar un lugar aquí. Llama o ve directo.» · FilaSalud.tsx:77 → fila/FilaSaludL.tsx:10
- [x] **Clínica: error** · alerta con el mensaje del servidor o «No se pudo.» · FilaSalud.tsx:34, 39 → fila/FilaSaludL.tsx:10

#### 10.8 Silla rentada (`silla/[n]/page.tsx`)

- [-] **Persona en un local** · si la silla no existe o la persona no está en ese negocio → 404 · silla/[n]/page.tsx:25, 28 → silla/[n]/page.tsx es la misma para los dos diseños y monta FichaLimpia con la prop silla.
- [x] **Ficha de la persona** · se muestra con F (siempre, aunque el negocio tenga la ficha nueva) · nombre, foto, iniciales, oficio, puesto y silla, «en {negocio}», calificación o «Nuevo», sobre la persona, «en su puesto desde …» · silla/[n]/page.tsx:33-40, 42 → FichaLimpia.tsx:75
- [-] **Pestaña inicial** · `?tab=rev` o `?tab=res`; si no, Servicios · silla/[n]/page.tsx:42 → silla/[n]/page.tsx es la misma para los dos diseños y monta FichaLimpia con la prop silla.
- [-] **Título y descripción** · «{persona} · {negocio} · To'Latino» · silla/[n]/page.tsx:14-17 → silla/[n]/page.tsx es la misma para los dos diseños y monta FichaLimpia con la prop silla.
- [x] **Vuelta al local** · la tarjeta de arriba lleva a `/n/{id}?tab=svc` · silla/[n]/page.tsx:43 → FichaLimpia.tsx:114

### 11. Acciones del servidor que llaman las piezas de esta lista

- [x] **guardarNegocio** · guardar o quitar el negocio · Ficha.tsx:195 y FichaNueva.tsx:286 (`../../acciones`, no leída) → FichaLimpia.tsx:132
- [x] **horasDeCita** · horas de un día para la reserva · FichaNueva.tsx:755 (acciones-cita.ts:22-28) → Cita.tsx:23
- [x] **novVista, seguir, novVoto, novEncuesta, novGuardar, novLikeComentario, novComentar** · Novedades · acciones-novedades.ts:17-39 → PestNovedades.tsx:33
- [x] **vacGuardar, vacAplicar** · Jobs y Vacante · acciones-jobs.ts:18-26 (`vacConfirmar` y `vacRetirar` existen en ese archivo; esta lista no las llama) → PestJobs.tsx:2
- [x] **masResenas, utilResena, reportarRes, publicarResena, quitarMiResena** · Reseñas, Escribir y Tuya · acciones-resena.ts:14-52 → PestResenas.tsx:3
- [x] **contenidoReportar** · publicación, vacante, negocio y propiedad · acciones-reportar.ts:7-13 → Reportar.tsx:11
- [x] **platoGuardar, platoPoner** · corazón de plato · acciones-platos.ts:16-18 → PestMenu.tsx:136
- [x] **carroParaTi** · dato del carro · acciones-para-ti.ts:6-8 → PestAutos.tsx:51
- [x] **filaAnotar, filaContestar** · fila de restaurante · acciones-fila.ts:7-20 → fila/FilaL.tsx:8
- [x] **apartarLugar, lugarComoVa, lugarMover** · fila de clínica · fila/acciones.ts:7-23 → fila/FilaSaludL.tsx:10
- [x] **reportarFoto** · reportar foto · importado desde `../../../acciones` (no leído) → fotos/GaleriaL.tsx:14
- [x] **publicar y subir foto de reseña** · `subirFoto` y `juntas` de `lib/subir-foto` · Escribir.tsx:12, 243-253 (no leídas) → resena/EscribirL.tsx:14

### 12. Vacíos, errores y estados de carga

- [x] **Sin ficha** · texto único «No existe» (no dice por qué) · not-found.tsx:5, page.tsx:108 → ../page.tsx:111
- [x] **Negocio no activo para el público** · 404 para todos menos el equipo con permiso · page.tsx:86-108 → ../page.tsx:111
- [x] **Sin reseñas** · «Aún sin reseñas» con invitación · Resenas.tsx:330-338 → PestResenas.tsx:113
- [x] **Reseñas con filtro sin resultados** · «Ninguna reseña con estos filtros» · Resenas.tsx:552-557 → PestResenas.tsx:126
- [x] **Sin publicaciones de ese tipo** · «No hay publicaciones de este tipo.» · Novedades.tsx:259 → PestNovedades.tsx:120
- [x] **Sin nada de confianza** · no sale la tarjeta · Confianza.tsx:11 → FichaLimpia.tsx:255
- [x] **Sin fila** · la tarjeta no sale · FilaTarjeta.tsx:19 → FichaLimpia.tsx:240
- [x] **Sin datos de Hoy** · la tarjeta de Hoy se oculta (FN); en F sale con la frase general · FichaNueva.tsx:329 → FichaLimpia.tsx:220
- [x] **Sin ítems para «Lo que importa»** · el bloque no sale · Escribir.tsx:311 → resena/EscribirL.tsx:14
- [x] **Mensaje de sin horas** · «No quedan horas este día. Elige otro.» y «Esa persona ya no recibe citas. Elige otra.» · FichaNueva.tsx:806-807 → Cita.tsx:60
- [x] **Mensaje de sin reservas** · «Ahora no se puede apartar un lugar aquí…» · FilaSalud.tsx:77 → fila/FilaSaludL.tsx:10
- [x] **Cargando** · «Buscando horas…» (reserva), «Subiendo…» (fotos de reseña), «Apartando…» (fila), «Enviando» deshabilita botones (Reseñas, Novedades, Fotos, Vacante) · FichaNueva.tsx:805, Escribir.tsx:371, FilaSalud.tsx:610, Resenas.tsx:558 → Cita.tsx:17
- [x] **Errores de red** · «No se pudo. Revisa tu conexión.» (ReportarContenido, Novedades, Fila, Galeria) y «No se pudo cargar. Revisa tu conexión.» (Reseñas) · ReportarContenido.tsx:26, Novedades.tsx:52, Fila.tsx:27, Resenas.tsx:441 → Reportar.tsx:11
- [x] **Errores del servidor** · se muestran con el texto del servidor en la misma pantalla o en la cápsula de Reseñas/Ficha · Ficha.tsx:199, Resenas.tsx:183-184, Jobs.tsx:35, FilaSalud.tsx:34 → FichaLimpia.tsx:135

### 13. Diferencias teléfono y computadora

- [-] **F, teléfono** · portada alta con botones sobre la foto (volver, Fotos), cabecera con tres celdas, botones Llamar, chat, corazón y compartir, pestañas `Tabs`, barra inferior de pedido o de cada categoría, resumen en una columna · Ficha.tsx:445-499, 789-801 → Maquetación de la vista vieja; las funciones van marcadas en sus líneas.
- [-] **F, computadora** · cabecera con volver, mosaico y botones Guardar, Compartir, Mensaje y Llamar; pestañas `DesktopTabs` que cambian el contenido; dos columnas con riel a la derecha (Fila, Reservar, rieles y bloque «Pedir») · Ficha.tsx:396-442, 722-756 → Maquetación de la vista vieja; las funciones van marcadas en sus líneas.
- [-] **FN, teléfono** · nombre pegado, portada de 330 px, hoja «Contactar», pestañas pegadas, barra de reserva o de catálogo y hoja de reserva de dos pasos · FichaNueva.tsx:491-631, 815-850 → Maquetación de la vista vieja; las funciones van marcadas en sus líneas.
- [-] **FN, computadora** · una sola página con secciones, pestañas con flechas, columna derecha con la tarjeta de reserva, Escribir y Cómo llegar · FichaNueva.tsx:634-727, 860-902 → Maquetación de la vista vieja; las funciones van marcadas en sus líneas.
- [~] **Elección de árbol** · el servidor manda el árbol del aparato que estima; en el navegador se corrige con el ancho real (una sola copia de la página) · FichaNueva.tsx:458 (`useAncho`) → FichaLimpia es un solo árbol con useAncho para teléfono o computadora.
- [x] **Visor del anillo y video** · en teléfono, pantalla completa; en computadora, ventana centrada · VideoNegocio.tsx:186-217 → Historias.tsx:12
- [x] **Reseña, teléfono y computadora** · teléfono con barra fija abajo; computadora con la tarjeta «Así la van a ver» al lado · Escribir.tsx:415-437 → resena/EscribirL.tsx:14
- [x] **Estado de tu reseña** · teléfono en columna; computadora en dos columnas · Tuya.tsx:132-147 → resena/tuya/TuyaL.tsx:14
- [x] **Vacante** · teléfono con barra abajo (corazón y Aplicar); computadora con la columna derecha · Vacante.tsx:113-145 → empleo/[job]/VacanteL.tsx:14
- [x] **Fila** · teléfono con cabecera fija; computadora con la tarjeta centrada de 560 px · Fila.tsx:44-47 → fila/FilaL.tsx:8

### 14. Parámetros de la dirección

- [x] **`?tab=`** · F: `menu`, `svc`, `rsv`, `rev`, `nov`, `jobs`, `evt`, `shop`; si la pestaña no existe, Resumen · FN: `res`, `nov`, `cat`, `shop`, `staff`, `rev`, `rsv`, `evt`, `jobs`, `hor`, `faq`, `rel`; alias `svc` y `menu` → `cat`, `reviews` → `rev`; computadora: `?tab=` baja a la sección · page.tsx:79, 335, Ficha.tsx:83, FichaNueva.tsx:247, 475 → FichaLimpia.tsx:83
- [x] **`?p=`, `?d=`, `?h=`** · personas, día e índice de hora para preseleccionar la reserva (número de 1 a 4 cifras) · page.tsx:270-273 → FichaLimpia.tsx:83
- [x] **`?editar=R-…`** · edita una reserva existente (formato `R-` + 1 a 10 cifras) · page.tsx:273 → FichaLimpia.tsx:83
- [x] **`?equipo=1`** · vista del equipo de un negocio no activo · page.tsx:86-96 → ../page.tsx:82
- [~] **`?plato=<id>`** · abre la hoja del plato al cargar (si se puede pedir); si no, baja a la lista de platos en Free · page.tsx:289; Ficha.tsx:149-161; FichaNueva.tsx:251-257 → Abre la hoja del plato (FichaLimpia.tsx:103-104); sin pedidos ya no baja a la lista, queda en la pestaña Menú.
- [x] **`?producto=<id>`** · abre la hoja del producto de mercado o tienda · page.tsx:291; Ficha.tsx:131-134; FichaNueva.tsx:136-139 → FichaLimpia.tsx:83
- [x] **`?at=N`** · página de fotos abre la foto N · fotos/page.tsx:23-27 → ../fotos/page.tsx:12
- [x] **`?s=<servicio>`** · fila de clínica con servicio preseleccionado · fila/page.tsx:30 → fila/page.tsx:13
- [x] **`?pedido=<número>` y `?e=<1-5>`** · escribir reseña con el pedido o la mesa verificada y las estrellas · resena/page.tsx:16-26; Resenas.tsx:200 → resena/page.tsx:14
- [x] **`?ok=1|2`** · aviso de «publicada» o «actualizada» en tu reseña · resena/tuya/page.tsx:18 → resena/tuya/page.tsx:13

### 15. Marcas que leen las pruebas

Búsqueda en `pruebas/e2e` y `pruebas/visual` (1003 archivos). Coincidencia por texto exacto del atributo o de la etiqueta. Las pruebas listadas son las que contienen el texto; puede haber coincidencias que no sean la misma pantalla.

| Marca | Dónde sale (archivo) | Pruebas que la leen (nombre de archivo) |
|---|---|---|
| `data-anillo` | Ficha.tsx | tarAK.cjs vid001.cjs |
| `data-bloque` | Lleva.tsx,Resenas.tsx | app8e.cjs c6-dieta-ui.cjs cms9f.cjs sugerido-de-producto.cjs vec9m.cjs |
| `data-centro` | VideoNegocio.tsx | - |
| `data-cupon` | Novedades.tsx | com5g.cjs cup9n21.cjs |
| `data-es-tuyo` | Ficha.tsx,FichaNueva.tsx | vec9m.cjs |
| `data-escape` | Galeria.tsx | - |
| `data-estado` | FichaNueva.tsx | ciu9i.cjs fic005.cjs fic9cab.cjs sop7b.cjs |
| `data-evento` | Eventos.tsx | a11y9c.cjs evt022.cjs evt6b-6c.cjs evt6f.cjs evt9t.cjs pat003.cjs |
| `data-ficha` | FichaNueva.tsx | cit3b.cjs fic005.cjs fic006.cjs fic007.cjs fic9cab.cjs nav9t.cjs |
| `data-fijado` | FichaNueva.tsx | dir9m.cjs fic9cab.cjs |
| `data-fotos-plato` | FotosPlato.tsx | c6-busca-menu.cjs |
| `data-guardar-plato` | Corazon.tsx | guardar-al-volver.cjs plat9t.cjs |
| `data-negocio-se-fue` | NegocioSeFue.tsx | negocio-se-fue-ui.cjs |
| `data-pago-en-revision` | NegocioSeFue.tsx | - |
| `data-pantalla` | Aplicar.tsx,Escribir.tsx,Ficha.tsx,FichaNueva.tsx,Fila.tsx,Galeria.tsx,Tuya.tsx,Vacante.tsx | a11y9c.cjs alta-auto.cjs app8e.cjs ayu4f.cjs ayu4g.cjs ayu4if.cjs ayu4m.cjs ayu4z.cjs br1-pantalla.cjs bus9t.cjs c2-familias.cjs cat-auto-fam.cjs cat018.cjs cat019.cjs cat020.cjs cat021.cjs cit3e.cjs ciu9i.cjs cms9f.cjs com5c.cjs compa7d.cjs cre9h.cjs din9dd10.cjs din9k.cjs din9n4.cjs dir9m.cjs evt6c.cjs evt6d.cjs evt6g.cjs evt6h.cjs fic005.cjs fic006.cjs fic007.cjs leg9e.cjs menu2b.cjs merc9n.cjs noc4d.cjs pat002.cjs pat003.cjs pat9q3ds.cjs prd3-mayoreo-ui.cjs renta4f.cjs res4s.cjs rev9u2.cjs s48-tienda.cjs vec9m.cjs verificacion-cambio-dueno.cjs wal8g.cjs |
| `data-pieza` | FichaNueva.tsx,FilaSalud.tsx,QueTraer.tsx,Visitas.tsx | auto-etiqueta-y-punto-ui.cjs autos-segunda.cjs bus9t.cjs cat9n2.cjs cita-silencio-respuestas.cjs cita-silencio.cjs din9n4.cjs dir-en-el-cuerpo.cjs dir9m.cjs doc-espera.cjs doc-fila.cjs doc-que-traer.cjs doc-sesiones.cjs doc-sin-precio.cjs doc-visitas.cjs doc-volver.cjs em-auto-ui.cjs fic005.cjs fic9cab.cjs hogar-avisos.cjs hogar-cierre-ui.cjs menu2b.cjs msg2p.cjs ninos-datos.cjs noc4b.cjs noche-monto.cjs plan-meses-ui.cjs traslado-ui.cjs tu-dinero-cita.cjs urgencia-precio-ui.cjs vec9m.cjs vi-auto-dom-ui.cjs visita-cambiar-hora.cjs visita-cambiar.cjs visita-garantia-ui.cjs zona-al-elegir.cjs |
| `data-portada-video` | Ficha.tsx,FichaNueva.tsx | vid001.cjs |
| `data-precio-antes` | PrecioAntes.tsx | fic008.cjs ofe9n.cjs |
| `data-reportar` | ReportarContenido.tsx | - |
| `data-screen-label` | Aplicar.tsx,Confianza.tsx,Escribir.tsx,Eventos.tsx,Ficha.tsx,FichaNueva.tsx,FilaSalud.tsx,FilaTarjeta.tsx,Galeria.tsx,Jobs.tsx,Licencia.tsx,Novedades.tsx,Resenas.tsx,Tuya.tsx,Vacante.tsx | a1-ui-cliente.cjs a1-ui-panel.cjs a11y9c.cjs a2-ui-panel.cjs alta-auto.cjs alta-catalogo.cjs alta-delivery.cjs alta-falta.cjs alta-hogar-base.cjs alta-respuestas.cjs alta-sin-lista.cjs alta-sugerencias.cjs app8e.cjs apt4f.cjs apt4q.cjs autos-para-ti-pantalla.cjs avisos2j.cjs axe23d.cjs ayu4f.cjs ayu4g.cjs ayu4if.cjs ayu4m.cjs ayu4z.cjs ayu7a.cjs ayuda-media-cita-ui.cjs ayuda-media-cita.cjs belleza-b0.cjs belleza-catalogo.cjs belleza-mismo-precio.cjs br1-ficha.cjs bus9t.cjs c1-promesas.cjs c11-garantia-ui.cjs c2a-cliente-cot.cjs c2a-cliente-pieza.cjs c6-filtros-dieta.cjs cambio2k.cjs cat9n2.cjs cit3b.cjs cit3c.cjs cit3e.cjs cita-pago-total.cjs cita-plazo-cliente.cjs cita-salidas.cjs cita-total-final.cjs ciu9i.cjs cobros-para-todos.cjs com5a.cjs com5avisos.cjs com5b.cjs com5c.cjs com5ciudad.cjs com5d.cjs com5e.cjs com5f.cjs com5h.cjs com5vivo.cjs compa7f.cjs control-permisos.cjs correo2q.cjs correr.mjs cuenta2h.cjs cup9n21.cjs deposito-sobra.cjs din9k.cjs din9n4.cjs din9sf-cargos.cjs din9u.cjs din9w.cjs din9z.cjs dir2f.cjs dir9m.cjs dlv2f4.cjs dlv9dd4.cjs doc-cambiar.cjs doc-no-llego.cjs doc-precios.cjs doc-que-traer.cjs doc-sesiones.cjs doc-visitas.cjs doc-volver.cjs em4e.cjs en4c.cjs env4q.cjs error-a-la-vista.cjs escrito-a-mano.cjs escrito-antes.cjs est4d.cjs etapa1.cjs evt022.cjs evt6b-6c.cjs evt6d.cjs evt6f.cjs evt9t.cjs fe-respuestas.cjs fi4b.cjs fic-auto-esp.cjs fic005.cjs fic006.cjs fic008.cjs fic4id.cjs fic9cab.cjs ficha-elegir-escritorio.cjs fie4t.cjs fie4u.cjs fila-hoy-ui.cjs free-ver-todos.cjs free2b.cjs fusion-boletos.cjs hogar-buscar-problema.cjs hogar-catalogo.cjs hogar-cierre-ui.cjs hogar-confianza-enganches.cjs insc-lo-que-vio.cjs intento-nuevo.cjs jobs2g.cjs lay4r.cjs leg9e.cjs mapa.cjs menu2a-f.cjs menu2b.cjs mer0-envio-ui.cjs mer0-ui.cjs merc-pausa.cjs merc4p.cjs merc9n.cjs msg2p.cjs nav9t.cjs neg9n.cjs ninos-datos.cjs noc4b.cjs noc4d.cjs nov2g.cjs numero-ambiguo.cjs ofe9n.cjs pagos2d.cjs pan9n2.cjs panel-menu-limpio.cjs pastel-medida-ui.cjs pat002.cjs pat003.cjs ped9dd7.cjs pedidos2c.cjs perm-panel-miembro.cjs permisos-gestion.cjs plan-meses-ui.cjs plan2m.cjs plan4f.cjs plat9t.cjs plazo-citas-ui.cjs pq4e.cjs prd1-corte-ui.cjs prd1-pagar-ui.cjs prd2-comida-ui.cjs prd2-panel-ui.cjs prd2-tiendas-ui.cjs prd2b-ui.cjs prd3-mayoreo-ui.cjs pre4e.cjs precio-visto-al-reservar.cjs prod4n.cjs publica.cjs push8c.cjs qa2-chat-y-horas.cjs qa5-repartidor.cjs renta4f.cjs rep2l.cjs res4s.cjs rev1.cjs rev2g.cjs rsv2e.cjs rsv9t.cjs rsvpanel.cjs ruta-dos-sesiones.cjs s48-tienda.cjs seg10.cjs silla3d.cjs sop7b.cjs svc3a.cjs tarifa-citas.cjs tarjeta-fila.cjs tarjeta-hoja.cjs tie0-agotado-ui.cjs tie0-recoger-ui.cjs tie0-soltar-ui.cjs tie0-tienda-ui.cjs tie1-encender.cjs tie1b-cita.cjs tra4w.cjs tra4x.cjs tu-dinero-cita.cjs vec9m.cjs veh4y.cjs verificacion-cambio-dueno.cjs vi-auto-pantalla.cjs vi4b.cjs visita-cambiar-hora.cjs visita-cambiar.cjs visita-minimo.cjs visita-sin-cargo.cjs |
| `data-slot` | Novedades.tsx | - |
| `data-video-portada` | VideoNegocio.tsx | - |
| `data-video-tarjeta` | VideoNegocio.tsx | tarAK.cjs vid001.cjs |
| `data-visible` | FichaNueva.tsx | fic9cab.cjs |
| `data-visor-hoy` | VideoNegocio.tsx | tarAK.cjs vid001.cjs |
| `data-vista-equipo` | AvisoEquipo.tsx | - |

| Etiqueta (data-screen-label) | Dónde sale | Pruebas que la leen |
|---|---|---|
| APP-NEG-JOB · desktop | Vacante.tsx | - |
| APP-NEG-JOB · móvil | Vacante.tsx | - |
| APP-NEG-JOB-APLICAR · desktop | Aplicar.tsx | - |
| APP-NEG-JOB-APLICAR · móvil | Aplicar.tsx | - |
| APP-NEG-LICENCIA · ${l.id} · ${desk ? "desktop" : "móvil"} | Licencia.tsx | - |
| APP-NEG-LISTING · desktop | FichaNueva.tsx | fic006.cjs |
| APP-NEG-RESENA · desktop | Escribir.tsx | - |
| APP-NEG-RESENA · móvil | Escribir.tsx | - |
| APP-NEG-RESENA-ESTADO · desktop | Tuya.tsx | - |
| APP-NEG-RESENA-ESTADO · móvil | Tuya.tsx | - |
| Aplicar · barra | Aplicar.tsx | - |
| App · Booking | FichaNueva.tsx | belleza-mismo-precio.cjs cit3b.cjs fic005.cjs ficha-elegir-escritorio.cjs |
| App · Ficha | FichaNueva.tsx | fic005.cjs fic006.cjs fic9cab.cjs |
| Ficha · Booking · columna | FichaNueva.tsx | belleza-mismo-precio.cjs cit3b.cjs fic005.cjs ficha-elegir-escritorio.cjs |
| Ficha · antes de ir | FichaNueva.tsx | fic006.cjs |
| Ficha · barra | FichaNueva.tsx | a11y9c.cjs alta-delivery.cjs cambio2k.cjs dlv2f4.cjs fic005.cjs fic4id.cjs fic9cab.cjs menu2b.cjs pedidos2c.cjs rsv2e.cjs rsvpanel.cjs tie1-encender.cjs vec9m.cjs |
| Ficha · barra de pedido | Ficha.tsx,FichaNueva.tsx | a11y9c.cjs cambio2k.cjs menu2b.cjs rsv2e.cjs rsvpanel.cjs |
| Ficha · equipo | FichaNueva.tsx | cat9n2.cjs cit3b.cjs fic005.cjs silla3d.cjs |
| Ficha · eventos | Eventos.tsx | - |
| Ficha · fila de hoy | FilaTarjeta.tsx | fila-hoy-ui.cjs |
| Ficha · horario | FichaNueva.tsx | fic005.cjs |
| Ficha · jobs | Jobs.tsx | jobs2g.cjs |
| Ficha · novedades | Novedades.tsx | nov2g.cjs |
| Ficha · relacionados | Ficha.tsx,FichaNueva.tsx | - |
| Ficha · renta su silla en | Ficha.tsx | - |
| Ficha · reseñas | Resenas.tsx | com5h.cjs rev1.cjs rev2g.cjs |
| Ficha · reseñas · desktop | Resenas.tsx | com5h.cjs rev1.cjs |
| Ficha · resumen | Ficha.tsx,FichaNueva.tsx | fic005.cjs |
| Ficha · servicios | FichaNueva.tsx | cit3b.cjs control-permisos.cjs fic-auto-esp.cjs fic005.cjs fie4u.cjs permisos-gestion.cjs silla3d.cjs tie1b-cita.cjs |
| Ficha · servicios · desktop | FichaNueva.tsx | cit3b.cjs silla3d.cjs |
| Ficha · tu cita | FichaNueva.tsx | - |
| Fila de hoy | FilaSalud.tsx | fila-hoy-ui.cjs |
| Galería · foto | Galeria.tsx | - |
| Licencia · línea fija | Licencia.tsx | - |
| Licencia · tarjeta | Licencia.tsx | - |
| Reseña · barra | Escribir.tsx | - |
| Reseña · calificación baja | Escribir.tsx | - |
| Reseña · estrellas | Escribir.tsx | noc4d.cjs |
| Reseña · iglesia | Escribir.tsx | - |
| Reseña · lo que importa | Escribir.tsx | - |
| Reseña · niños | Escribir.tsx | - |
| Reseña · texto | Escribir.tsx | - |
| Reseñas · aviso | Resenas.tsx | - |
| Reseñas · foto | Resenas.tsx | - |
| Reseñas · reportar | Resenas.tsx | - |
| Reseñas · tu pedido | Resenas.tsx | - |
| Resumen desktop · menú | Ficha.tsx | - |
| Resumen desktop · pedir | Ficha.tsx | - |
| Resumen desktop · reseñas | Resenas.tsx | rev1.cjs |
| Resumen desktop · servicios | Ficha.tsx | - |
| Resumen · confianza | Confianza.tsx | alta-hogar-base.cjs hogar-confianza-enganches.cjs |
| Resumen · cómo llegar | Ficha.tsx | - |
| Resumen · menú | Ficha.tsx | menu2b.cjs |
| Resumen · puede hacerlo por ley | Ficha.tsx,FichaNueva.tsx | - |
| Resumen · reseñas | FichaNueva.tsx,Resenas.tsx | rev1.cjs |
| Resumen · servicios | Ficha.tsx | free-ver-todos.cjs |
| Vacante · barra | Vacante.tsx | - |

## Servicios, por categoría

Convención: «Riel» = columna de escritorio (lg:); «Barra» = barra inferior del teléfono (lg:hidden); «Hoja» = hoja del servicio (bottom sheet en teléfono, ventana centrada en escritorio).

---

### 1. Servicios.tsx (Belleza: barbería, salón, estética)

#### Ganchos exportados
- **`useSvc(cp, es, sillaFija=null, mensajes=true, tope=4)`** · L79. Devuelve (L160–166): `cp`, `es`, `E2`, `w` ({uno, varios, silla}), `silla` (bool, cp.model==="chair"), `sillaFija`, `modo` ("svc"|"pro"), `setModo(m)`, `fijo` (id de persona fijada o null), `persona` (objeto o null), `quitarFijo()`, `porPersona(id)` (fija persona, modo svc, scroll arriba), `verSilla(n)` (→ `/n/{negocio}/silla/{n}`), `escribir` (fn o null: solo si cp.off==="radio" && mensajes → `/cuenta/mensajes/{negocio}`), `secs` ([{title, items}]), `notes` ([icono, texto][]), `pros` ([{p, seat, meta, next, hoy}]), `mia` ({k, tag, tone, t, s, onClick→`/cita/{numero}`} o null), `abrir(svc, e)`, `hoja`, `setHoja`, `cerrar()`, `prx(id)`, `nxL(n)`, `nm(b)`, `g` (Map id→persona), `top` (primeros `tope` items), `total` (nº de servicios visibles), `desde` (número, precio más bajo), `riel` ([{k, v}] o []), `nota` (string).
- Item de `secs`/`top`: `{id, name, foto, meta, price}`.
- **`SvcTab({v, desk})`** · L198. **`SvcHoja({v})`** · L259. **`SvcResumen({v, desk, onAll})`** · L363. **`SvcRiel({v, onCta})`** · L379. **`SvcBarra({v, onCta})`** · L398. **`Fila`** (interna) · L171.
- Helpers exportados: `dinero` L25, `durL` L26, `horaL` L27, `diaS` L29, `aprL` L35, `aprC` L36, `precio` L42, `precioFila` L57, `totalAhora` L65, `citaUrl` L71.

#### Pestaña («Ficha · servicios», data-screen-label L201)
- [x] **Tarjeta «TU CITA»** · sale si `cp.mia` (hay cita propia con este negocio, con sesión) · al tocar → `/cita/{numero}` (`router.push`) · Servicios.tsx:202, hook L133–139. → limpio/FichaLimpia.tsx:243
- [~] **Selector «Por servicio / Por {barbero}»** · sale si `silla && !sillaFija && pros.length>0` (negocio de sillas, vista general) · cambia `modo` y limpia la persona fijada · L203–214. — sin selector: la persona se elige en la pestaña Equipo (Partes.tsx) o en «¿Con quién?» de la hoja
- [~] **Notas de la pestaña (`notes`)** · salen según estado: con persona y `sillaFija` (quién pone precio/cobra; confirmación automática o solicitud); con persona sola («Servicios de X… Tocas uno para ver su agenda»); en modo silla («Cada barbero renta su silla…»); si `!cp.can` (texto según `cp.off`: apagado / tope / radio / otro); si no silla y hay depósito («Depósito de $X: se retiene al enviar…») · con botón «Ver todos» (quita persona fijada) solo en nota de icono `users` · L215–221, hook L111–125. → Está en la vista nueva. — las notas están en «Antes de ir» (limpio/Partes.tsx).
- [x] **Lista «Por servicio» (secciones)** · sale si `modo==="svc"` · cada fila abre la hoja (si `cp.can`) · L222–230. → Está en la vista nueva.
- [x] **Lista «Por {barbero}» (`pros`)** · sale si `modo==="pro"` · tarjeta por persona: foto/inicial, nombre, silla, «DESDE $», badge de respuesta (CONFIRMA AL INSTANTE / CONTESTA AL ABRIR / RESPONDE EN ~N), próxima hora o «Sin horas en 14 días» · L231–252. → Está en la vista nueva.
  - [x] **«Ver su página»** · sale si `p.silla != null` · `/n/{id}/silla/{n}` · L247. → limpio/Partes.tsx:17
  - [~] **«Booking» (por persona)** · sale si `cp.can` · `porPersona(id)` (cambia a vista por servicio filtrada) · L248. → limpio/Partes.tsx:17 — «Hacer cita» de esa persona abre la hoja con solo sus servicios.

#### Fila de servicio (`Fila`, L171–195)
- [x] **Tocar la fila** · abre la hoja si `cp.can`; si no, no es tocable · `abrir(id)` · L184–190. → limpio/FichaLimpia.tsx:319
- [~] **Botón «Booking»** (soft) · sale si `cp.can` · abre la hoja · L191. — la fila dice «Escoger» y toda la fila es el botón
- [~] **Botón «Escríbele»** · sale si `v.escribir` (solo `cp.off==="radio"` y con mensajes) · `/cuenta/mensajes/{negocio}` · L192. — sin botón por fila; «Escríbele» está en la barra y la columna (FichaLimpia.tsx:232)
- [x] **Precio de fila** · `precioFila`: «Gratis» si `s.gratis`; «Desde» con opciones o sin persona; de a–b si silla sin persona elegida · L57–62. → limpio/FichaLimpia.tsx:319

#### Hoja del servicio («Servicio · opciones», data-screen-label L352)
- [x] **Grupos de opciones (`OptionGroup`)** · una por cada grupo de `s.opts` (ELIGE 1, obligatorio) · cambia `hoja.opts` · con precio ±$ y minutos ±min · L269–273, L305. → limpio/Cita.tsx:49
- [x] **Extras (`AddOnRow`)** · sale si hay extras que apliquen a la persona elegida · suma/quita en `hoja.adds` · L306–312. → limpio/Cita.tsx:49
- [~] **«¿Con quién?»** · silla: lista de barberos con precio exacto, depósito y «SIN DEPÓSITO» (botón por persona, `setHoja con=`); no silla: `StaffPicker` (Cualquiera + personas con próxima hora) · sale si `silla || people.length>0` · L313–340. — «¿Con quién?» con precio por persona; el depósito de cada una solo se ve al elegirla (limpio/Cita.tsx:51)
- [x] **Aviso de depósito (`DepositNote`)** · sale si hay depósito de la persona elegida o del negocio · L341. → limpio/Cita.tsx:54
- [x] **CTA principal** · texto según estado: «Elige: {grupo}» / «Elige con quién» / «Elige otra opción» (sin total) / «Elegir día y hora» · `go` → `router.push(citaUrl)` = `/n/{negocio}/cita?s=…&o=…&a=…&con=…`; no hace nada si hay grupo pendiente, falta persona o precio inválido (botón deshabilitado) · L348, L291–292. → limpio/Cita.tsx:46
- [x] **Total y duración de pie** · `totalAhora` y `durL` · L347. → limpio/Cita.tsx:46
- [x] **Cerrar** · botón X (`aria-label` Cerrar) y tocar el fondo · `cerrar()` · L299, L353. → limpio/Cita.tsx:45
- Teléfono: sube desde abajo (`top-[60px]`, esquinas superiores redondeadas, asa `lg:hidden`). Escritorio: ventana centrada 560 px (`lg:w-[560px]`).

#### Resumen (`SvcResumen`, data-screen-label L371: «Resumen desktop · servicios» / «Resumen · servicios»)
- [~] **Encabezado «Servicios» + «Ver todos»** · «Ver todos» sale si se pasa `onAll` · L368–369. — sale como «Lo más pedido» con «Ver los N» (limpio/FichaLimpia.tsx:265)
- [x] **Primeros `tope` servicios** · filas `Fila` (tarjeta en escritorio, lista en teléfono) · L372. → limpio/FichaLimpia.tsx:265

#### Columna de escritorio (`SvcRiel`, «Ficha · Booking · columna», L382)
- [x] **Precio «Desde $X»** · siempre (`v.desde`) · L384. → limpio/FichaLimpia.tsx:234
- [~] **Tres celdas del riel** · PRÓXIMA HORA / RESPONDE / DEPÓSITO (o nada si no hay personal que reciba citas) · L386 (`riel`, L151–155). → limpio/FichaLimpia.tsx:234 — los datos ya no van en la columna: en la caja «Hoy».
- [x] **Nota** (`nota`) · L388. → Está en la vista nueva.
- [x] **Botón «Booking»** · sale si `cp.can` · `onCta` · L389. → limpio/FichaLimpia.tsx:232
- [x] **Botón «Llamar»** · sale si `cp.off==="nadie"` y el negocio tiene teléfono · registra `contarToque(negocio,"call","ficha")` y abre `tel:` · L391. → limpio/FichaLimpia.tsx:232
- [x] **Botón «Escríbele»** · sale si `v.escribir` · L392. → limpio/FichaLimpia.tsx:232

#### Barra inferior (`SvcBarra`, «Ficha · barra de citas», L403)
- [x] **Barra «Desde $X» + depósito + «Booking»** · sale si `!v.hoja && v.cp.can` · solo teléfono (`lg:hidden`) · `onCta` · L398–410. → Está en la vista nueva.

#### Estados, vacíos, avisos, errores
- [x] **Sin personal que reciba citas** (`cp.gente` vacío) · riel vacío (L151) · no hay hora ni depósito que enseñar. → limpio/FichaLimpia.tsx:226
- [x] **Sin servicios visibles** · las secciones se filtran vacías; no hay mensaje propio en este archivo. → limpio/FichaLimpia.tsx:226
- [-] **Cita de muestra / noticia** · no hay validación aquí: el error de envío lo muestra `Booking` (cita/). — vive en cita/acciones y servidor
- [-] **Precio que se muestra es una vista** · el servidor recalcula al enviar (cita/acciones-cita, `pedirCita`) · L5–6. — vive en cita/acciones y servidor

#### Cuenta vs. sin cuenta
- [x] **Con sesión**: aparece «Tu cita» (`mia`) · sin sesión `mia` es null. → limpio/FichaLimpia.tsx:243
- [x] **Vista desde cuenta**: el mismo hook; `sillaFija` vía parámetro (página de una silla). → limpio/FichaLimpia.tsx:303

#### Teléfono vs. computadora
- Pestaña y resumen: tarjetas en rejilla (`grid-cols-[repeat(auto-fill,minmax(320px,1fr))]`) solo en escritorio; lista con borde en teléfono.
- Riel y «Escríbele/Llamar» de columna: solo escritorio (`SvcRiel`). Barra: solo teléfono (`SvcBarra`).
- Hoja: teléfono = panel inferior; escritorio = ventana centrada.

#### Acciones de servidor que llama
- `proximasHoras(negocio, 40)` desde `./acciones-cita` · useEffect L86 (próximas horas por persona).
- `contarToque` (`@/lib/contar-toque`) · solo llamar desde la columna (L391).

---

### 2. Oficios.tsx (Autos: taller, lavado, grúa · Hogar: servicios a la casa)

#### Ganchos y helpers exportados
- **`useOficio(op, es, sesion, tienda?, gomas=false, tope=4)`** · L137. Devuelve (L191–195): `op`, `es`, `E2`, `auto` (bool rubro auto), `nm`, `reserva` (`can && atiende`: se puede reservar en línea), `secs`, `notes`, `top` (primeros items), `total`, `desde` (número, mínimo de `desdeDe`), `riel`, `nota`, `abrir(svc,e)`, `hoja`, `setHoja`, `cerrar()`, `veh` (vehículo principal o null), `casa` (casa principal o null), `vehs`, `casas`, `setVehs`, `setCasas`, `cp` (compatibilidad vehículo/casa o null), `sheet` ("veh"|"casa"|null), `setSheet(x)` (si `x && !sesion` → `/entrar?volver=…`), `llamar()` (tel:), `pre` ({num, svc, de}), `tienda` (fn), `gomas` (bool), `accion(s)` (acción del servicio).
- Item de `secs`/`top`: `{id, name, foto, meta, price, k, walk, lbl, emer, desp, llama, pm}`.
- Efecto de arranque (L146–150): lee `?of=` (abre la hoja de ese servicio) y `?pre=P-|Q-` (carga la cotización con `visitaDelPresupuesto` de `./visita/acciones`).
- **`OfTab({v, desk})`** · L238. **`OfHoja({v})`** · L261. **`OfResumen`** · L621. **`OfRiel`** · L635. **`OfBarra`** · L648. **`Fila`** (interna) · L199. **`Bloque`** (interna, «Tu vehículo»/«Tu casa») · L218.
- Helpers exportados: `SZ` L35, `vehName` L57, `vehMeta` L58, `casaMeta` L59, `compatVeh` L62, `compatCasa` L70, `depositoVer` L82, `zipMalo` L84, `accionDe` L91, `sinDomicilio` L99, `modoDe` L101, `etiquetaBase` L122, `AvisoServicio` L467, `PreguntasServicio` L470, `formVacio` L492, `formDe` L493, `modeloDe` L494, `formListo` L499, `faltaVeh` L501, `faltaDeCasa` L503, `datosDe` L504, `FormVehiculo` L507, `campoDelError` L543, `HojaVehiculo` L545, `HojaCasa` L577, `HojaVeh` L438.

#### Pestaña («Ficha · servicios», L240)
- [~] **Bloque «Tu vehículo» / «Tu casa»** · siempre en la pestaña · etiqueta «TU VEHÍCULO» / «¿QUÉ CARRO ES?» (auto sin vehículo) / «VA A TU CASA» / «¿DÓNDE ES?» · muestra compatibilidad (`cp.t`, verde/ámbar/rojo) · al tocar abre la hoja `setSheet("veh"|"casa")` · L218–236, L241. → limpio/ServOficios.tsx:29 — el vehículo o la casa ya no sale en la pestaña: en la hoja del servicio (limpio/ServOficios.tsx).
- [~] **Notas (`notes`)** · «Nada se hace ni se cobra sin tu OK» (auto) / «Precio completo antes de empezar» (hogar); notas por especialidad (`espera_sala`, `transporte_cortesia`, `pago_plazos`, `vende_piezas`, `instala`); etiquetas del Super Admin; si no se puede reservar, aviso «Por ahora no toma citas en línea» o «Llama para pedir tu cita» (L169–175) · L242–247. → limpio/ServOficios.tsx:35 — las notas están en «Antes de ir» (limpio/Partes.tsx).
- [x] **Secciones de servicios** · si hay 2+ especialidades, primero por especialidad, luego «OTROS» · L249–255. → limpio/ServOficios.tsx:35

#### Fila (`Fila`, L199–215)
- [x] **Tocar la fila** · `abrir(id)` (siempre; la fila no depende de `can`) · L203. → limpio/ServOficios.tsx:38
- [x] **Botón de la fila**: texto según `cta` · «Llamar» (sin atención, llama, grúa sin despacho, emergencia) / «Ver» (solo caminar) / `lbl` (Cómo llegar, Pedir ahora, Preguntar precio, Empezar el plan…) / «Reservar» · L200, L212. → limpio/ServOficios.tsx:38
- [x] **Precio «Pregunta el precio»** · cuando `it.pm` (precio por medida) · `data-pm` con «El precio depende de la medida» · L208–209. → limpio/ServOficios.tsx:38
- Meta de fila: «TODAVÍA NO ATIENDE A DOMICILIO» si `sinDomicilio`, o detalle + depósito (`detalleL`, `depCero`) · L158.

#### Hoja del servicio («Servicio · opciones», L422)
- [x] **Tamaño de tu carro (`a.sz`)** · sale si el servicio es por tamaño y no hay vehículo con tamaño · ELIGE 1 · cambia el precio · L275–276. → limpio/ServOficios.tsx:60
- [x] **Grupos de opciones** · uno por grupo de `s.opts` · L277–278. → limpio/ServOficios.tsx:60
- [x] **¿Esperas o lo dejas?** · sale si `auto && a.w==="ambos"` · «Espero en el taller» solo si la duración ≤ 120 min; «Lo dejo y me avisan» · L279–281. → limpio/ServOficios.tsx:60
- [x] **Extras** · sale si `extras.length>0 && !llamar && !desp` · suma `p`/`m` a total y duración · L374–380. → limpio/ServOficios.tsx:112
- [x] **Aviso «Sobre este trabajo» (marcas)** · `data-pieza="marcas"` · sale si hay marcas · L344–345. → limpio/ServOficios.tsx:99
- [x] **Incluye / No incluye** (`a.inc`, `a.no`) · L346–350. → limpio/ServOficios.tsx:99
- [x] **Sin domicilio** · `data-pieza="sin-domicilio"` · sale si `nodom` · botón «Cómo llegar» si hay dirección y teléfono · L351–360. → limpio/ServOficios.tsx:99
- [x] **Bloque vehículo/casa dentro de la hoja** · sale si `!llamar && !desp && !pm && !a.walk && !conPre && !(auto && vehM==="no")` · L362. → limpio/ServOficios.tsx:106
- [x] **Precio por medida** · `data-screen-label="Servicio · el precio depende de la medida"` · sale si `pm` · botón «Ver las de tu medida» (cierra y abre la tienda) solo si `gomas && tienda` · L363–372. → limpio/ServOficios.tsx:108
- [x] **Preguntar por una pieza** · `data-screen-label="Servicio · preguntar por una pieza"` · sale si `auto && admitePz && op.can && !cotOff && !solOff.pz` · botón «Preguntar por una pieza» → `/n/{id}/pieza?s=` · L391–400. → limpio/ServOficios.tsx:113
- [x] **Presupuesto a hasta 3** · `data-screen-label="Servicio · presupuesto a hasta 3"` · sale si `!conPre && admitePq && op.can && !cotOff && !solOff.pq` · botón «Pedir a hasta 3» → `/n/{id}/presupuestos?s=` · L381–390. → limpio/ServOficios.tsx:113
- [x] **Pre-estimado** · `data-screen-label="Servicio · pre-estimado"` · sale si el servicio está en `PRE_K[rubro]` y `op.can && !cotOff && !cotizarSolo && !conPre && !nodom` · botón «Pedir pre-estimado» → `/n/{id}/preestimado?s=` · L401–410. → limpio/ServOficios.tsx:113
- [x] **Aviso de depósito (`DepositNote`)** · sale si `depT && !llamar` · L411. → limpio/ServOficios.tsx:121
- [x] **CTA del pie** · texto: `etiquetaBase` / «Agrega tu vehículo|casa» (sin dato) / «No se puede con este» (bad) / «Elige: {grupo}» / «Elige otra opción» / «Reservar» / «Elegir día y hora» / «Elegir franja» · botón deshabilitado si emergencia o desp no, y hay `bad`/`pend` · L310–311, L418. → limpio/ServOficios.tsx:69
  - `go` (L312–331): `desp` → `/emergencia?r=auto&b={negocio}[&ek=…]`; `emer` → `/emergencia?b={negocio}[&ek=…]`; `plan && !llamar` → `/n/{id}/plan?s=`; `pmGo` → `/n/{id}/pieza?s=`; `tiendaGo` → cierra y abre tienda; `cotizarSolo` → `/n/{id}/preestimado?s=`; `nodom` sin teléfono → «Cómo llegar»; `llamar` → `tel:`; `a.walk` → «Cómo llegar»; `sinDato` → abre hoja vehículo/casa; `bad||pend||sinTotal` → nada; si no, `/n/{id}/visita?s=&o=&a=&w=&z=&pre=` (L330).
- [x] **Pie «TOTAL»** · precio con `totalL` («No disponible», cotizado «Se cotiza», «Desde $», `precioCitaL`) · L417. → limpio/ServOficios.tsx:96
- Teléfono: panel inferior con asa (`lg:hidden`). Escritorio: ventana centrada.

#### Hoja «Tu vehículo» (`HojaVehiculo`, L545; data-screen-label vía `HojaVeh` = «Mi vehículo»)
- [x] **Lista «Tus vehículos»** (radiogroup) · sale si hay vehículos y modo list · elegir → `vehiculoElegir(id)` (`./acciones-oficio`) y actualiza `vehs` · L565–566, L559. → limpio/ServOficios.tsx:145
- [x] **«Agregar otro vehículo» / formulario** · botón «Agregar otro vehículo» abre el formulario · «Tus vehículos» (vuelve a la lista) · L567, L569. → limpio/ServOficios.tsx:145
- [x] **Formulario `FormVehiculo`** (L507–541): → limpio/ServOficios.tsx:145
  - Marca: chips de marcas top + «Otra marca ▾» (select con todas las marcas).
  - Modelo: chips según `MODELOS[marca]` o campo de texto (marca «otra» o sin lista).
  - Año: chips desde el año que viene hasta 1999 + «Más antiguo ▾» (select de 1950–1999).
  - Millaje (opcional): validado con `millasMal`; error en `role="alert"`.
  - Tipo: chips (`SZ`: carro, SUV/pickup, van/3 filas, moto, camión/diésel, casa rodante, tráiler).
  - Medida de las gomas (opcional): validada con `normalizarMedida`; chip «Usar {sugerida}» si el modelo tiene medida de fábrica.
  - Placa y VIN (solo si `vin=true`, es decir, si el servicio las pide): sanitizados; error inline debajo del campo (`campoDelError`).
- [x] **«Guardar vehículo»** · deshabilitado hasta `formListo`; `data-te-falta` dice qué falta (`faltaVeh`) · guardar → `vehiculoGuardar(datos)` (`./acciones-oficio`); si ok, cierra la hoja y actualiza `vehs`; si falla, muestra el error del servidor (inline para placa/VIN, banner para lo demás) · L552–558, L563. → limpio/ServOficios.tsx:145
- [x] **«Listo»** · sale en modo lista · cierra · L563. → limpio/ServOficios.tsx:145
- Estado de error: banner `role="alert"` con `verAviso` · L564.

#### Hoja «Tu casa» (`HojaCasa`, L577)
- [x] **Lista «Tus casas»** · sale si hay casas y modo list · elegir → `casaElegir(negocio,id)` · L596, L589. → limpio/ServOficios.tsx:179
- [x] **Dirección** (select de `op.dirs`) · sale siempre en el formulario · enlace «Agrega tu dirección / Otra dirección» → `/cuenta/direcciones/nueva?volver=…` · L600–602. → limpio/ServOficios.tsx:179
- [x] **Campos**: TIPO (casa/apto/dúplex/casa móvil), ¿ERES DUEÑO? (con ayuda si es inquilino: permiso del landlord), CUARTOS (1–5+), BAÑOS (1–3+), PIES² (opcional, validado), AÑO DE LA CASA (con ayuda si es anterior a 1978: pintura con plomo), MASCOTAS, CALEFACCIÓN, EDAD DE LA CALEFACCIÓN, CALENTADOR, EDAD DEL CALENTADOR, DÓNDE ESTACIONAR Y CÓMO ENTRAR (texto, opcional) · L603–615. → limpio/ServOficios.tsx:179
- [x] **«Guardar casa»** · deshabilitado hasta dirección+tipo+dueño (`faltaDeCasa`) · guardar → `casaGuardar(negocio, {...})` · L586–588, L593. → limpio/ServOficios.tsx:179
- [x] **«Listo» / «Agregar otra casa»** · L596–597. → limpio/ServOficios.tsx:179

#### Resumen, Riel y Barra
- [~] **«Servicios» + «Ver todos»** (`OfResumen`) · L624–628 · `data-screen-label` «Resumen desktop · servicios» / «Resumen · servicios» · filas `Fila`. — en Resumen sale como «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [~] **Riel «Desde $X» o «Servicios»** (`OfRiel`, «Ficha · Booking · columna») · tres celdas `riel` (auto: GARANTÍA / MISMO DÍA / DEPÓSITO; hogar: LLEGA HASTA / EMERGENCIAS / DEPÓSITO) · nota · botón «Booking» sale si `reserva` · L636–645. — columna con precio y celdas, sin la nota; la de «sin reserva» está en las notas de la pestaña
- [~] **Barra «Desde $X» + sub (riel[2]) + «Booking»** (`OfBarra`, «Ficha · barra de citas») · oculta si `hoja || sheet || !reserva` · solo teléfono · L649–659. — la barra muestra «Desde» y el primer dato del riel, no el tercero

#### Estados, vacíos, avisos y errores
- [x] **Sin vehículo/casa** · `sinDato` → CTA «Agrega tu vehículo|casa» (abre hoja) · L304, L322. → limpio/ServOficios.tsx:29
- [x] **Compatibilidad** · `cp.ok=false` → texto rojo; pone `bad` y bloquea CTA · L66–78, L230. → limpio/ServOficios.tsx:29
- [x] **Código postal sin estado con depósito** · `zipMalo` → aviso `REVISA_ZIP` · L84, L300. → limpio/ServOficios.tsx:106
- [x] **Sin total válido** · «No disponible» / «Elige otra opción» · L288–289, L303. → limpio/ServOficios.tsx:96
- [x] **Sin atención / sin reserva en línea** · `reserva=false` → Está en la vista nueva.
- [x] **Sin punto en el mapa** (`op.sinPunto`) con servicio a domicilio · «TODAVÍA NO ATIENDE A DOMICILIO» · L99, L158, L351. → limpio/ServOficios.tsx:102
- [x] **Hoja de vehículo/casa**: error de guardado o de elegir · texto del servidor (`r.msg`) o «No se pudo guardar» / «No se pudo. Revisa tu conexión.» · L555–558, L588–589. → limpio/ServOficios.tsx:165
- [x] **Sin sesión**: tocar vehículo/casa redirige a `/entrar?volver=…` (`setSheet` L193) · la hoja de servicio abre igual. → limpio/ServOficios.tsx:29

#### Cuenta vs. sin cuenta
- [x] `sesion=false` → guardar vehículo/casa y «Agregar» van a `/entrar?volver=…`. → limpio/ServOficios.tsx:145
- [x] Con sesión: `vehs`/`casas` vienen de `op.vehiculos`/`op.casas`. → limpio/ServOficios.tsx:145

#### Teléfono vs. computadora
- Fila: tarjeta con borde en escritorio (`tarjeta`), lista en teléfono. Secciones: rejilla de 320 px en escritorio.
- Riel y «Booking» de columna: solo escritorio. Barra: solo teléfono.
- Hoja y hojas de vehículo/casa: panel inferior (teléfono) o ventana centrada 560 px (escritorio).

#### Acciones de servidor que llama (lado cliente)
- `visitaDelPresupuesto(negocio, svc, pre)` · `./visita/acciones` · efecto L148.
- `vehiculoGuardar`, `vehiculoElegir`, `casaGuardar`, `casaElegir` · `./acciones-oficio`.

---

### 3. Salud.tsx (Doctores, dentistas, consultorios, veterinaria)

#### Ganchos y piezas exportadas
- **`useSalud(sp, es, alElegir?, tope=4)`** · L36. Devuelve (L80–83): `sp`, `es`, `E2`, `medico` (tipo consulta), `conSeg` (tipo con seguro; en veterinaria es false), `sitio` / `Sitio` (cómo se le dice al lugar), `nm`, `secs`, `notes`, `seg` (seguro elegido o null), `segs` (cuenta + «solo esta visita»), `cp` (compatibilidad del seguro), `riel`, `desde` (texto), `soloSinCita`, `insL`, `tg(k)` (tag del negocio), `hoja` (id del servicio abierto), `abrir(id,e)`, `cerrar()`, `segHoja` (false|true|"form"), `setSegHoja`, `setTmp`, `elegir(id)`, `cita` (bool: lo usa el Booking), `sel`, `top`, `total`, `llamar()` (tel:), `llegar()` (cómo llegar), `router`.
- Item de `secs`/`top`: `{id, name, foto, meta, price, walk}`.
- **`SaTab`** L123 · **`SaHoja`** L146 · **`SaSeguro`** L219 · **`SaResumen`** L287 · **`SaDatos`** (interna) L316 · **`SaRiel`** L345 · **`SaBarra`** L359 · **`TuSeguro`** (interna) L88 · **`Fila`** (interna) L106.
- Helpers exportados: `TIPOS` (interna) L29, `PARA` L30, `LANG` L31.

#### Pestaña («Ficha · servicios», L125)
- [x] **Bloque «Tu seguro» (`TuSeguro`)** · sale si `conSeg` (no veterinaria) · «¿ACEPTAN TU SEGURO?»/«Agrega tu seguro» (sin seguro) o nombre + «••• últimos 4» · compatibilidad (`cp.t`) · al tocar abre `setSegHoja(true)` (hoja «Tu seguro») · L92–103, L126. → limpio/ServSalud.tsx:19
- [x] **Notas** · 911 (emergencia, en rojo) solo con `conSeg`; idioma (médico habla español / intérprete gratis / recepción bilingüe); «Si no tienes seguro, pagas según tus ingresos» (`sp.h.escala`, y «No piden papeles ni seguro social»); calendario: sin cita, faltas (`debeLlamar`), solo pacientes/clientes («Por ahora…») o «Booking es una solicitud…» · L57–68, L127–129. → limpio/ServSalud.tsx:27
- [x] **Secciones de servicios** · L133–140. → limpio/ServSalud.tsx:27

#### Fila (`Fila`, L106–121)
- [x] **Tocar la fila** · `abrir(id)` · L110. → limpio/ServSalud.tsx:37
- [x] **Botón**: «Cómo llegar» (sin cita → `llegar()`) / «Llamar» (si `sinNadie` y hay teléfono → `llamar()` tel:) / «Booking» (abre hoja) · L107, L118. → limpio/ServSalud.tsx:37
- [x] **Precio y meta**: «GRATIS CON TU SEGURO» / «GRATIS CON ALGUNOS SEGUROS» / «CON CITA» / «PRECIO FIJO» / «PAQUETE» / «CONSULTA» / «POR VIDEO» / «SIN CITA» + duración · `precioSalud` · L52–54. → limpio/ServSalud.tsx:37

#### Hoja del servicio («Servicio · Salud», L173)
- [x] **Precio** con seguro o sin seguro (`precioSalud` con `v.seg`) y nota «Gratis con algunos seguros» · L182–184. → limpio/ServSalud.tsx:74
- [x] **IMPORTANTE** (`s.no`) · L188–191. → limpio/ServSalud.tsx:74
- [x] **`Visitas`** (componente de `./Visitas`, fases del servicio) · L192 · no está en este archivo; fuera de mi lista. → limpio/ServSalud.tsx:74
- [x] **`QueTraer`** (componente de `./QueTraer`, qué traer) · L193 · no está en este archivo; fuera de mi lista. → limpio/ServSalud.tsx:74
- [x] **TuSeguro dentro de la hoja** · sale si `!walk` · L194. → limpio/ServSalud.tsx:74
- [x] **«¿CON QUIÉN?»** (radio: «Cualquiera – el primero libre» + médicos de `s.who`; muestra licencia e idiomas) · sale si `!walk && docs.length>0` · L195–205. → limpio/ServSalud.tsx:74
- [x] **Texto de pago** (`pagoT`): «Tu seguro normalmente no tiene costo…» / copago / paquete (primera sesión) / «Aquí solo atienden con un seguro que acepten» / cotiza («te dice el total antes») / «Pagas en la cita. Nada se cobra antes» · sale siempre (en sin cita: «Sin cita: llegas…») · L165–171, L206. → limpio/ServSalud.tsx:74
- [x] **CTA del pie** · orden de decisión (L157–163): `fila` (sin cita con lugar apartado) → «Tu número: N» / «Apartar mi lugar» → `/n/{id}/fila?s=`; `walk` → «Cómo llegar»; `llamar` (`!sp.can || !sp.booking`) → «Llama para tu cita» / «Pide tu cita en el local»; `tele` → «Elegir hora del video»; si no → «Elegir hora» → `/n/{id}/consulta?s=&c=&seg=` (`c` solo si hay persona; `seg` solo si el seguro es de cuenta) · L158–164. → limpio/ServSalud.tsx:56
- [x] **Precio del pie** · etiqueta «PRECIO» / «CON TU SEGURO» / «SIN SEGURO» · L210. → limpio/ServSalud.tsx:56
- Teléfono: panel inferior; escritorio: ventana centrada.

#### Hoja «Tu seguro» (`SaSeguro`, L219; data-screen-label «Tu seguro», `z-[70]`)
- [x] **Lista «Tus seguros»** · sale si hay seguros y modo list · marca cuál está elegido · etiqueta «EN TU CUENTA» (cuenta) / «SOLO ESTA VISITA» · al tocar `usar(x)`: `elegir` + (si es de cuenta y no es cita) `seguroUsar(id)` (`../../cuenta/seguros/acciones`) y `refrescar` · L260–267, L246. → limpio/ServSalud.tsx:88
- [x] **«Agregar otro seguro»** · cambia a formulario · L268. → limpio/ServSalud.tsx:88
- [x] **Formulario** · TU SEGURO (chips: Medicaid, Medicare, CHIP, seguro del trabajo/privado (solo si hay compañías), «No tengo seguro») · COMPAÑÍA o PLAN (según tipo) · NÚMERO DE MIEMBRO (opcional; solo se guardan los últimos 4) · ¿PARA QUIÉN ES? (yo / hijo o hija / otra persona) · aviso «Sin cuenta, lo usamos solo en esta visita» · L271–276. → limpio/ServSalud.tsx:88
- [x] **Texto de privacidad** («To’Latino no ve tu historial médico…») · L279. → limpio/ServSalud.tsx:88
- [x] **«Guardar seguro»** · deshabilitado hasta `can` · `data-te-falta` dice qué falta · guardar: → limpio/ServSalud.tsx:88
  - sin sesión → `setTmp` (solo esta visita, sin guardar en ningún lado) y `elegir("tmp")` · L233–236.
  - en la cita y «No tengo seguro» → `elegir("none")` sin guardar · L237.
  - con sesión → `seguroGuardar({kind, plan, num, para, st})`; si ok: `seguroUsar` (salvo en cita), `elegir(id)`, `refrescar` · L238–244. Error del servidor en banner `role="alert"`.
- [x] **«Listo»** · en modo list · L281. → limpio/ServSalud.tsx:88

#### Resumen (`SaResumen`, L287)
- [~] **«Servicios» + «Ver todos»** · L292–293. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [x] **Banner «SIN CITA · AHORA»** · sale si `sp.espera` (espera en minutos; «Si es grave, llama al 911») · data-screen-label «Resumen · sin cita ahora» · L295–300. → Está en el Resumen y en su pestaña.
- [x] **Fila «Aparta tu lugar / Tienes el número N»** (fila de espera) · sale si `sp.fila.on` o `sp.fila.mio != null` · `data-pieza="fila"` · al tocar → Está en el Resumen y en su pestaña.
- [~] **Filas de servicios** · data-screen-label «Resumen desktop · servicios» / «Resumen · servicios» · L307–309. — «Lo más pedido»
- [x] **`SaDatos`** (datos de salud + cómo funciona) · L310, L316–344: → Está en la vista nueva.
  - «Resumen · datos de salud»: SEGUROS (solo con seguro), SIN SEGURO (solo con seguro), IDIOMAS, PAGO.
  - «Resumen · cómo funciona»: 4 pasos con seguro, 3 sin seguro (mascota); aviso de «no da consejo médico / veterinario».

#### Columna (`SaRiel`, L345 · «Ficha · Booking · columna»)
- [x] **Precio** (`desde`: «Con tu seguro» / «Sin seguro $X» / «Servicios») · L349. → limpio/FichaLimpia.tsx:150
- [~] **TuSeguro** · L350. — «Tu seguro» no está en la columna; está en la pestaña (limpio/ServSalud.tsx:41)
- [~] **Tres celdas del riel** · SEGUROS (cuántos) + nombres / SIN SEGURO (precio) / IDIOMA; si no hay seguro (mascota): CITA y IDIOMA · L351–354, L73–76. → limpio/FichaLimpia.tsx:155 — los datos ya no van en la columna: en la caja «Hoy».
- [x] **Texto** · «Ve directo: no hace falta cita» / «Por ahora no toma citas en línea: llama…» / «Booking es una solicitud…» · L355 (texto L354). → Está en la vista nueva.
- [x] **Botón**: «Cómo llegar» (sin cita) / «Llamar» (si `sinNadie` y hay teléfono) / «Booking» (→ `onCta`) · L355. → Está en la vista nueva.

#### Barra (`SaBarra`, L359 · «Ficha · barra de citas»)
- [x] **Barra «desde» + riel[0] + botón** · oculta si `hoja || segHoja` · solo teléfono · mismo botón que la columna · L361–368. → Está en la vista nueva.

#### Estados, vacíos y errores
- [x] **Sin cita (solo sin cita)** · `soloSinCita` → Está en la vista nueva.
- [x] **No toma citas en línea** (`sinNadie`) · «Llamar» (si hay teléfono) · L355. → Está en la vista nueva.
- [x] **Seguro no aceptado** · `cp.puede=false` → «Aquí solo atienden con un seguro que acepten» · L168. → limpio/ServSalud.tsx:82
- [x] **Veterinaria**: sin seguro (`conSeg=false`) · no hay bloque «Tu seguro», riel distinto · L73. → limpio/ServSalud.tsx:19
- [x] **Errores de guardado de seguro** · banner `role="alert"` con el mensaje del servidor o «No se pudo guardar.» · L240. → limpio/ServSalud.tsx:122

#### Cuenta vs. sin cuenta
- [x] **Sin cuenta**: «Tu seguro» solo guarda para esta visita (`tmp`) y muestra el aviso de que entrar guarda el seguro · L233, L277. → limpio/ServSalud.tsx:88
- [x] **Con cuenta**: lista de seguros guardados y «EN TU CUENTA» · L265. → limpio/ServSalud.tsx:88
- [x] **En la cita** (`cita=true`): elegir seguro no cambia el principal de la cuenta · L242. → limpio/ServSalud.tsx:88

#### Teléfono vs. computadora
- Fila: tarjeta en escritorio, lista en teléfono. Riel solo escritorio. Barra solo teléfono. Hojas: panel inferior vs ventana centrada.

---

### 4. Pro.tsx (Profesionales: abogados, contadores, impuestos, seguros, oficinas de trámites, impresión, reparación)

#### Ganchos
- **`usePro(pp, es, tope=4)`** · L25. Devuelve (L58): `pp`, `dicho` (datos de la ficha: plazo, garantía, presupuesto, plan de pagos, compañías, etc.), `es`, `E2`, `nm`, `secs`, `notes`, `riel`, `desde` (texto), `legal` (bool), `soloSinCita`, `hoja`, `abrir(id,e)`, `cerrar()`, `top`, `total`, `llamar()` (tel:), `llegar()`.
- NO devuelve `setHoja` (el cierre es `cerrar`). Item de `secs`/`top`: `{id, name, foto, meta, price, walk, pide}`.
- **`PrTab`** L81 · **`PrHoja`** L98 · **`PrResumen`** L169 · **`PrRiel`** L212 · **`PrBarra`** L225 · **`Fila`** L62 · **`Nota`** L77.

#### Pestaña («Ficha · servicios», L83)
- [x] **Notas** (`notes`): si `legal` → «Nadie te garantiza un resultado…», licencia verificada (con «verificada por To’Latino en el registro oficial»), «No puede: …», aviso de honorario y tarifa del gobierno aparte. Si no legal → checks («Presupuesto antes de empezar. Nada se cobra sin tu OK.», o compañías/compara en seguros), «No hace: …», y «Booking es una solicitud» o «Por ahora no toma citas en línea» · L35–47. → limpio/ServPro.tsx:13
- [x] **Secciones de servicios** · L85–92. → limpio/ServPro.tsx:13

#### Fila (`Fila`, L62–76)
- [x] **Tocar la fila** · `abrir(id)` · L65. → limpio/ServPro.tsx:13
- [x] **Botón**: «Cómo llegar» (sólo caminar) / «Llamar» (si `sinNadie` y teléfono) / «Booking» (si `pide`, es decir, toma citas) / «Ver» · L73. → limpio/ServPro.tsx:13
- [x] **Precio**: `precioPro` (honorario + gobierno «+ gobierno», «Desde $X», «Consulta gratis») y meta (SIN CITA, CONSULTA, PRECIO FIJO, POR HORA, SE COTIZA, VIDEO O TELÉFONO, duración) · L30–34, L58 (`desde`). → limpio/ServPro.tsx:13

#### Hoja del servicio («Servicio · Profesionales», L112)
- [x] **Bloque «EL TOTAL»** (`data-screen-label="Servicio · el total"`) · sale si `s.k==="fijo" && s.gov>0` · honorario + tarifa del gobierno (separada) + Total · L126–131. → limpio/ServPro.tsx:25
- [x] **Nota «Este precio no incluye la tarifa del gobierno»** · sale si `s.gx` · L132. → limpio/ServPro.tsx:25
- [x] **Nota «Cita de una vez»** · sale si `s.una` · L133. → limpio/ServPro.tsx:25
- [x] **Nota «Cobra el X % solo si ganas»** · sale si `soloSiGanas(s, kind)` (cuota de contingencia) · L134. → limpio/ServPro.tsx:25
- [x] **Nota «la consulta se descuenta del total»** · sale si `s.k==="cons" && s.cred` · L135. → limpio/ServPro.tsx:25
- [x] **Opciones** (`data-screen-label="Servicio · opciones"`) · sale si hay `grupos` (`gruposPro`) · texto «OPCIONES» (sin cita) o «LO ELIGES AL PEDIR» · L136–140. → limpio/ServPro.tsx:25
- [x] **«LO QUE NO INCLUYE»** (`s.no`) · L141–145. → limpio/ServPro.tsx:25
- [x] **«¿CON QUIÉN?»** (radio «Cualquiera» + personas de `s.toma`, con licencia e idiomas) · sale si `!walk && gente.length>0` · L146–156. → limpio/ServPro.tsx:25
- [x] **Nota «Nadie te garantiza un resultado. Si alguien te lo promete, desconfía.»** · sale si `legal` · L157. → limpio/ServPro.tsx:25
- [x] **CTA del pie**: «Cómo llegar» (caminar) / llamada («Llama para tu cita|consulta» o «Pide tu cita|consulta en la oficina») si no toma citas / «Elegir hora» → `/n/{id}/tramite?s=&c=` (`c` solo si hay persona) · L109–110. → limpio/ServPro.tsx:25
- [x] **Etiqueta del pie** · «SIN LA TARIFA DEL GOBIERNO» si `s.gx`, si no «TOTAL» · L161. → limpio/ServPro.tsx:25
- Nota: `PrHoja` usa `useRouter` (navegación a trámite).

#### Resumen («Resumen · datos del profesional» y «Resumen · cómo funciona», L195–208)
- [x] **Filas de datos** · legal: LICENCIA (`licenciaDice`), NO PUEDE (si `pp.cant`), IDIOMAS, PAGO (oficina; «plan de pagos» si aplica) · no legal: LISTO EN (si `days`), PRESUPUESTO (solo si no es seguros), IDIOMAS · L171–180, L196–202. → Está en la vista nueva.
- [x] **Pasos «Cómo funciona»** · 3 pasos si todo es «de una vez»; 5 si es legal; 3 si es seguro; 3 general · L181–185, L204–207. → Está en la vista nueva.
- [~] **«Servicios» + «Ver todos»** · L188–191. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [~] **Filas de servicios** · data-screen-label «Resumen desktop · servicios» / «Resumen · servicios» · L192–194. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)

#### Columna (`PrRiel`, L212 · «Ficha · Booking · columna»)
- [x] **Precio** (`desde`) · L216. → limpio/FichaLimpia.tsx:156
- [~] **Riel** · legal: LICENCIA / CONSULTA / PLAN DE PAGOS · seguro: COMPAÑÍAS / COMPARA / COTIZACIÓN · general: LISTO EN o ENTREGA / GARANTÍA / PRESUPUESTO · filtra los «—» (lo que no dijo no se enseña) · L50–54, L217–219. → limpio/FichaLimpia.tsx:156 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Texto** · «Nadie te garantiza un resultado…» (legal) / «Nada se cobra sin tu OK» · L220. — el aviso está en las notas de la pestaña y en la hoja, no en la columna
- [x] **Botón**: «Cómo llegar» (solo caminar) / «Booking» (si `pp.booking`, → `onCta`) / «Llamar» (si hay teléfono) / «Ver servicios» (→ `onCta`) · L221. → Está en la vista nueva.

#### Barra (`PrBarra`, L225 · «Ficha · barra de citas»)
- [x] **Barra «desde» + riel[0] + botón** (mismas reglas que la columna) · oculta si `hoja` · solo teléfono · L227–234. → Está en la vista nueva.

#### Estados, vacíos y errores
- [x] **Sin cita en línea** (`pp.sinNadie`) · nota de llamar a la oficina · L46. → limpio/ServPro.tsx:13
- [x] **Solo sin cita** (`soloSinCita`) · botón «Cómo llegar». → Está en la vista nueva.
- [x] **Sin precio publicado** · desde = «Servicios» · L55. → limpio/FichaLimpia.tsx:156
- [x] **Sin licencia** · riel LICENCIA = «En revisión» (`licRev`) o «—» (oculto) · L51. → limpio/FichaLimpia.tsx:156
- [x] **Sin lista de servicios** · las secciones se filtran vacías; sin mensaje propio en el archivo. → limpio/FichaLimpia.tsx:156

#### Cuenta vs. sin cuenta
- Sin lógica de cuenta en este archivo (lo que cambia es lo que el servidor manda en `pp`).

#### Teléfono vs. computadora
- Fila y resumen: tarjetas (escritorio) vs lista (teléfono). Riel solo escritorio. Barra solo teléfono. Hoja: panel vs ventana.

---

### 5. Fiesta.tsx (Fiestas: salones, DJ, banquetes, fotógrafos, decoración; «Tu fecha»)

#### Ganchos
- **`useFiesta(fp, es, pro, tope=4)`** · L30. Devuelve (L74): `fp`, `es`, `E2`, `nm`, `pro`, `secs`, `notes` (máx. 4), `riel`, `desde` (texto), `linea`, `fecha` (`TuFecha` o null: {e, day, g, w}), `dispo` (semáforo de la fecha), `diaF` (día legible), `hoja` (id del servicio), `fechaHoja` (bool), `setFechaHoja`, `guardar(f)` (→ string de error o null), `llamar()`, `llegar()`, `router`, `abrir(id,e)` (solo si `pro`), `cerrar()`, `top`, `total`.
- Item de `secs`/`top`: `{id, name, foto, price, visita, meta}`. El `meta` incluye «EL {día}» cuando la fecha de Tu fecha cabe en el servicio.
- Efecto (L37–42): sin sesión lee `localStorage["tl.tuFecha"]`; con sesión, si la cuenta no tiene fecha y el teléfono sí, la pasa a la cuenta con `tuFechaGuardar` y borra la local.
- **`TuFechaCard`** (interna) L80 · **`Fila`** L98 · **`FiTab`** L127 · **`FiHoja`** L145 · **`FiFecha`** L198 · **`FiResumen`** L241 · **`Cta`** (interna) L283 · **`FiRiel`** L289 · **`FiBarra`** L302 · **`Nota`** L123.

#### Pestaña («Ficha · servicios», L129)
- [x] **Tarjeta «¿ESTÁ LIBRE TU FECHA?» / «TU FECHA»** · solo `pro` · data-screen-label «Ficha · ¿Está libre tu fecha?» / «Ficha · Tu fecha» · semáforo (verde si libre, rojo si no) · al tocar → Está en el Resumen y en su pestaña.
- [x] **Notas**: línea fija («Cada negocio muestra su calendario real…» con o sin depósito), depósito («Depósito de $X para apartar… se libera completo»), «Van a tu lugar hasta N millas», «Montaje incluido» · L55–58, L131. → limpio/ServFiesta.tsx:19
- [x] **Secciones de servicios** · L132–139. → limpio/ServFiesta.tsx:19

#### Fila (`Fila`, L98–122)
- [x] **Tocar la fila** · `abrir(id)` · solo si `pro` (si no, la fila es solo lectura) · L113. → limpio/ServFiesta.tsx:19
- [x] **Botón**: «Pedir visita» (visita) / «Booking» (otros) · solo `pro` · L119. → limpio/ServFiesta.tsx:19

#### Hoja del servicio («Servicio · Fiestas», L165)
- [x] **Bloque «INCLUYE»** (`data-screen-label="Servicio · incluye"`) · sale si `s.inc.length>0` · L178–183. → limpio/ServFiesta.tsx:26
- [x] **«Tu fecha» (`TuFechaCard`, con `cap` del servicio)** · sale si `!visita` · L184. → limpio/ServFiesta.tsx:26
- [x] **Nota de pago**: visita «gratis y no aparta la fecha» / servicio gratis / «Hoy se retiene el depósito de $X…» / «No pide depósito» + línea fija · L151–155, L185. → limpio/ServFiesta.tsx:26
- [x] **CTA del pie** (L157–163): si `otra` (la fecha no cabe) → «Ver otra fecha» (cierra y abre «Tu fecha») · si `!fp.booking` o cotiza con cotOff → «Llama para tu fecha» (tel:) · si no → «Pedir la fecha» → `/n/{id}/fiesta?s=&d=` (`d` solo si hay fecha y no es visita); en visita «Pedir visita» · L159–163. → limpio/ServFiesta.tsx:26
- [x] **Precio del pie** · `P.s` o «PRECIO» · L189. → limpio/ServFiesta.tsx:26
- Teléfono: panel inferior; escritorio: ventana centrada.

#### Hoja «Tu fecha» (`FiFecha`, L198; data-screen-label «Tu fecha», `z-[70]`)
- [x] **¿QUÉ CELEBRAS?** (chips `EVT`) · L222. → limpio/ServFiesta.tsx:57
- [x] **¿QUÉ DÍA?** (chips de los próximos 8 fines de semana, `findes`) + hint «Te decimos en cada negocio si esa fecha está libre» · L224. → limpio/ServFiesta.tsx:57
- [x] **OTRA FECHA** (input tipo date; min = hoy, max = hoy + 730 días) · sale siempre · L225–228. → limpio/ServFiesta.tsx:57
- [x] **¿CUÁNTOS INVITADOS?** (chips `GUESTS`, 300 se muestra «300+») · L230. → limpio/ServFiesta.tsx:57
- [x] **¿DÓNDE?** (chips `WHERE`) · L231. → limpio/ServFiesta.tsx:57
- [x] **Aviso sin cuenta** · «Sin cuenta, tu fecha se queda en este teléfono…» · sale si `!fp.sesion` · L232. → limpio/ServFiesta.tsx:57
- [x] **Nota de línea** · «Guardar tu fecha no aparta nada» · L233. → limpio/ServFiesta.tsx:57
- [x] **«Ver quién está libre»** · deshabilitado sin día · guardar → `v.guardar(f)`: sin sesión → localStorage; con sesión → `tuFechaGuardar` + `refrescar` · si falla, banner `role="alert"` con el mensaje (`nm(r.msg)`) o «No se pudo guardar.» · L207–208, L235. «Falta: el día» en `data-te-falta`. → limpio/ServFiesta.tsx:57

#### Resumen (`FiResumen`, L241)
- [x] **TuFechaCard + caja «la línea»** · solo `pro` · data-screen-label «Resumen · la línea» · L254–255. → Está en el Resumen y en su pestaña.
- [~] **«Servicios» + «Ver todos»** · L257–258. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [~] **Filas de servicios** · L259–261. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [x] **Texto para no `pro`** · «Tienda: ve directo…» o «No toma reservas en To’Latino: llama para preguntar por tu fecha.» · L263. → limpio/ServFiesta.tsx:19
- [x] **Datos (`Resumen · datos de la fiesta`)** · solo `pro`: FECHAS LIBRES, DEPÓSITO, IDIOMAS, PAGO · L266–272. → Está en la vista nueva.
- [x] **«Cómo funciona» (4 pasos)** · solo `pro` · data-screen-label «Resumen · cómo funciona» · L273–277. → Está en la vista nueva.

#### Columna (`FiRiel`, L289 · «Ficha · Booking · columna»)
- [x] **Precio** (`desde`) · L293. → limpio/FichaLimpia.tsx:157
- [~] **Riel** (TU FECHA / PRÓXIMA LIBRE, DEPÓSITO, INVITADOS / VA HASTA / DESDE) · solo `pro` · L294–296. → limpio/FichaLimpia.tsx:157 — los datos ya no van en la columna: en la caja «Hoy».
- [x] **Texto** · línea + «Pides la fecha aquí; el negocio confirma por escrito» (pro) / «Llama para preguntar por tu fecha» · L297. → Está en la vista nueva.
- [x] **Botón `Cta`**: `soloTienda` → «Cómo llegar»; `!pro` → «Llamar» (si hay teléfono; si no, nada); `pro` → «Booking» (→ `onCta`) · L285–287, L298. → Está en la vista nueva.

#### Barra (`FiBarra`, L302 · «Ficha · barra de Fiestas»)
- [x] **Barra «desde» + sub + Cta** · oculta si `hoja || fechaHoja` · sub: riel[0] si `pro`; «VA HASTA N MI» si hay zona · solo teléfono · L303–314. → Está en la vista nueva.

#### Estados, vacíos y errores
- [x] **Sin fecha** · tarjeta dice «Agrega tu fecha»; riel dice «PRÓXIMA LIBRE» · L62, L88–89. → limpio/ServFiesta.tsx:11
- [x] **Fecha ocupada** · semáforo rojo; el CTA de la hoja pasa a «Ver otra fecha» · L82–83, L155. → limpio/ServFiesta.tsx:11
- [~] **Tienda** (`soloTienda`) · sin reservas; «Ve directo», «Cómo llegar» · L60, L285. — el texto está en la pestaña; falta el botón directo (ver 353)
- [x] **Error al guardar la fecha** · banner `role="alert"` · L235 (texto de `guardar`). → limpio/ServFiesta.tsx:72
- [x] **Sin cotización** (`cotOff` con `cotiza`) · botón pasa a «Llama para tu fecha» · L159. → limpio/ServFiesta.tsx:38

#### Cuenta vs. sin cuenta
- [x] **Sin cuenta**: Tu fecha vive en `localStorage` (clave `tl.tuFecha`) y se ve el aviso «se queda en este teléfono» · L69, L232. → limpio/ServFiesta.tsx:11
- [x] **Al entrar**: la fecha local se pasa a la cuenta (efecto L37–42) y se borra la local. → limpio/ServFiesta.tsx:11

#### Teléfono vs. computadora
- Fila, servicios: tarjetas en escritorio, lista en teléfono. Columna `FiRiel` solo escritorio; barra `FiBarra` solo teléfono.
- Hoja «Tu fecha»: panel inferior vs ventana.

---

### 6. Viaje.tsx (Transporte: taxi, van, paquetería, renta de carro, transporte de carga)

#### Ganchos
- **`useViaje(tp, es, esPro, tope=4)`** · L24. Devuelve (L48–49): `tp`, `es`, `E2`, `nm`, `pro` (= `esPro || tp.booking`: también con plan Free se reserva hasta el tope del mes), `secs`, `notes`, `riel`, `desde` (texto), `linea`, `hoja` (id del servicio), `router`, `llamar()`, `abrir(id,e)` (solo si `pro`), `cerrar()`, `top`, `total`.
- NO devuelve `setHoja`; el cierre es `cerrar`. Item: `{id, name, foto, price, meta, btn}`.
- **`ViTab`** L82 · **`ViHoja`** L99 · **`ViResumen`** L146 · **`ViRiel`** L191 · **`ViBarra`** L204 · **`Fila`** L53 · **`Cta`** L186 · **`Nota`** L78.

#### Pestaña («Ficha · servicios», L84)
- [x] **Notas**: línea fija («…El total incluye lo que dice «incluye». Nada se agrega al llegar.»); «Asiento de niño sin costo si lo pides al reservar»; «Van con rampa para silla de ruedas»; licencia (solo `pro && !licOk`): «Algunos servicios se reservan llamando…» / «Licencia en revisión: por ahora se reserva llamando» / «Todavía no muestra su licencia» · L37–40, L85. → limpio/ServViaje.tsx:11
- [x] **Secciones de servicios** · L86–93. → limpio/ServViaje.tsx:11

#### Fila (`Fila`, L53–76)
- [x] **Tocar la fila** · `abrir(id)` (solo `pro`) · L68. → limpio/ServViaje.tsx:11
- [x] **Botón** (solo `pro`) · texto: «Ver» (permiso `llama`), «Enviar» (caja), «Pedir precio» o «Ver» (cotiza, según `cotOff`), «Reservar» · L31, L74. → limpio/ServViaje.tsx:11
- [x] **Precio y meta**: `precioTrans` (cerrado, desde, etc.) y `metaTrans` · L32. → limpio/ServViaje.tsx:11

#### Hoja del servicio («Servicio · Transporte», L115)
- [x] **Ruta** (origen → destino + duración) y meta · sale si hay ruta o meta · L128. → limpio/ServViaje.tsx:25
- [x] **«EL PRECIO INCLUYE»** (`s.inc`) · L129–133. → limpio/ServViaje.tsx:25
- [x] **Nota de pago** (`pago`): «Se pide llamando» / cotiza («Mandas fotos y te dan el precio cerrado…») / gratis / «Le pagas directo al negocio» (`!tp.cobra`) / «pagas en el lugar» (`tp.enLugar`) / «Se retiene en tu tarjeta al reservar y se cobra cuando confirman. Si no sale… se libera completo» · L105–109, L134. → limpio/ServViaje.tsx:25
- [x] **CTA del pie**: «Llamar» (permiso llama) / «Llama para reservar» (no en app) / «Enviar una caja» / «Pedir precio cerrado» / «Reservar» · L112. `go` (L111): si `!enApp` → `llamar()` (tel:); si no → `/n/{id}/viaje?s=`. → limpio/ServViaje.tsx:25
- [x] **Precio del pie** «PRECIO CERRADO» · L138. → limpio/ServViaje.tsx:25
- Teléfono: panel inferior; escritorio: ventana.

#### Resumen (`ViResumen`, L146)
- [x] **Caja «¿CUÁNTO ES EN TOTAL?»** (data-screen-label «Resumen · cuánto es en total») · solo `pro` · L161–165. → Está en la vista nueva.
- [~] **«Servicios» + «Ver todos»** · L167–168. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [~] **Filas de servicios** · «Resumen desktop · servicios» / «Resumen · servicios» · L170–172. — «Lo más pedido» (limpio/FichaLimpia.tsx:265)
- [x] **Texto sin reserva** · «Este mes ya no recibe más reservas en línea: llama para tu viaje» (tope) o «No reserva en To’Latino: llama para tu viaje.» · solo `!pro` · L173. → limpio/ServViaje.tsx:20
- [x] **Datos del viaje** (`Resumen · datos del viaje`): PRECIO (cerrado), LICENCIA (por cada permiso: estado, fecha verificada, vencimiento), EQUIPAJE (si hay maletas), PAGO · solo `pro`; sin `pro` solo se muestran las licencias · L152–157, L174–181. → Está en la vista nueva.

#### Columna (`ViRiel`, L191 · «Ficha · Booking · columna»)
- [x] **Precio** (`desde`: «Abierto 24 horas» / «Llama para tu viaje» / «Desde $X» / «Servicios») · L195. → limpio/FichaLimpia.tsx:158
- [~] **Riel** (solo `pro`): caja → PRECIO «Cerrado», SALE (sábado/miércoles/cada 15 días), LLEGA EN (semanas); si no → PRECIO, DISPONIBLE (24/7, Hoy, Con reserva), RAMPA o CRUZA ESTADOS · L196–198, L44–46. → limpio/FichaLimpia.tsx:158 — los datos ya no van en la columna: en la caja «Hoy».
- [x] **Texto** · «Reservas aquí; el negocio confirma» / «Llama para tu viaje» · L199. → Está en la vista nueva.
- [x] **`Cta`**: si `!pro || !booking` → «Llamar» (tel:, si hay teléfono); si no → «Reservar» (→ `onCta`) · L186–189, L200. → Está en la vista nueva.

#### Barra (`ViBarra`, L204 · «Ficha · barra de Transporte»)
- [x] **Barra «desde» + sub (riel[1] si `pro`; «VA HASTA N MI» si hay zona) + Cta** · oculta si `hoja` · solo teléfono · L205–214. → Está en la vista nueva.

#### Estados, vacíos y errores
- [x] **Licencia en revisión o sin mostrar** · notas de «se reserva llamando» · L40. → limpio/ServViaje.tsx:11
- [x] **Tope mensual de reservas** (`tp.tope`) · texto de no reserva · L173. → limpio/ServViaje.tsx:11
- [x] **Sin reserva (`!pro`)** · la fila no es tocable y no hay botón · L68, L74. → limpio/ServViaje.tsx:11
- [x] **Cotizaciones en pausa** (`tp.cotOff`) · botón de cotiza dice «Ver» · L31. → limpio/ServViaje.tsx:11

#### Cuenta vs. sin cuenta
- Sin lógica de sesión en el archivo; `esPro` viene de la página.

#### Teléfono vs. computadora
- Fila y resumen: tarjetas (escritorio) vs lista (teléfono). Riel y barra: columna solo escritorio, barra solo teléfono.

---

### 7. Noche.tsx (Vida nocturna: bares, clubes, lounges con cover, lista, mesas, eventos)

#### Ganchos
- **`useNoche(np, es, pro, acc, tope=4)`** · L22. `acc` = `{llegar(), escribir(srv?), llamar(), reservar(svc, pax), ir(href)}`. Devuelve (L69–70): `np`, `es`, `E2`, `nm`, `pro`, `secs`, `notes` (máx. 4), `td` (riel: 3 celdas), `desde` (texto), `linea`, `cuando` («ESTA NOCHE» / «MAÑANA» / «EL SÁBADO»), `tabL` (título de la pestaña), `hoja` (id), `pax` (número 1–10), `setPax(n)`, `acc`, `cta` ({l, icon, go}), `abrir(id, k, ev)`, `cerrar()`, `top`, `total`.
- Item: `{id, k, ev, name, desc, foto, price, meta, btn}`.
- **`NoNoche`** L75 · **`Fila`** L104 · **`NoSemana`** L135 · **`NoTab`** L157 · **`NoHoja`** L176 · **`NoResumen`** L237 · **`Cta`** L274 · **`NoRiel`** L277 · **`NoBarra`** L289 · **`Nota`** L131.

#### Acción de la fila (`hacer`, L66)
- [x] **Evento** con enlace (`s.ev`) → `acc.ir(ev)`. · [x] **«Pedir fecha»** (`k==="fecha"`) → `acc.escribir(id)` (Mensajes). · [x] **Cover** (`k==="cover"`) → `acc.llegar()`. · [x] Otros con `pro` → abre la hoja. · L66. → limpio/ServNoche.tsx:31

#### Tarjetas de esta noche (`NoNoche`, L75–102; solo si no es «por fecha»)
- [~] **Tarjeta «ESTA NOCHE · COVER»** (data-screen-label «Ficha · Noche · esta noche») · con cover, edad, nota y código de vestimenta; «Lo publica el local; es lo que pagas en la puerta» · sale si hay `np.noche` · L85–91. — las tarjetas están en la pestaña (limpio/ServNoche.tsx:8), no en el Resumen
- [~] **Tarjeta «LA FILA»** (data-screen-label «Ficha · Noche · la fila») · muestra `filaCorta` / `filaCuando`; si no hay fila: «El local todavía no ha puesto la fila» · L92–100. — las tarjetas están en la pestaña (limpio/ServNoche.tsx:8), no en el Resumen
- [~] **Aviso «AÚN NO ABRE · ABRE A LAS …» / «HOY NO ABRE»** · según `np.hoy` · L78, L95. — las tarjetas están en la pestaña (limpio/ServNoche.tsx:8), no en el Resumen
- [~] **Sin publicar** (sin `np.noche`) → una sola tarjeta «Ficha · Noche · sin publicar»: «Aún no publica el cover en To’Latino: pregúntalo en la puerta.» · L79–82. — en la pestaña (limpio/ServNoche.tsx:12)

#### Pestaña («Ficha · esta noche», L157)
- [~] **NoNoche** · L160 (oculto si `porFecha`). — en la pestaña (limpio/ServNoche.tsx:8)
- [x] **«ESTA SEMANA»** (`NoSemana`, data-screen-label «Ficha · Noche · esta semana»): cada noche que abre (`data-noche`) con su cover, quién toca y el botón «Boletos» / «Ver evento» (→ `acc.ir(href)`) · sale si `np.semana.length` · L135–155, L161. → limpio/ServNoche.tsx:21
- [~] **Notas** (máx. 4): cover de la noche (línea fija «El cover que ves es el que pagas en la puerta»), edad y código, «La lista es gratis y no cobra nada…», «Mesas: el mínimo es consumo…», o «Aún no publica el cover…» · L49–55, L162. → limpio/ServNoche.tsx:31 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [x] **Secciones de servicios** (`Fila` con descripción) · L163–170. → limpio/ServNoche.tsx:31
- [x] **Estado sin servicios**: las secciones se filtran vacías (`top.length`); no hay mensaje propio. → limpio/ServNoche.tsx:31

#### Fila (`Fila`, L104–129)
- [x] **Tocar la fila** (solo `pro`) → `abrir(id, fecha|hoja)` · L120. → limpio/ServNoche.tsx:31
- [x] **Botón** (solo `pro`): «Comprar boletos» / «Ver evento» (evento), «Pedir fecha» (fecha), «Cómo llegar» (cover), «Anotarme» (lista), «Reservar» (otros) · L41, L126. → limpio/ServNoche.tsx:31
- [x] **Meta**: precio `precioNoche`, depósito («DEPÓSITO $X»), días («SOLO SÁB · DOM…») · L43–44. → limpio/ServNoche.tsx:31

#### Hoja del servicio («Servicio · Noche», L191)
- [~] **Selector «¿Cuántos van?»** (radio 1…max; max = min(10, `s.pax`)) · sale si `k !== "cover"` · cambia `pax` (estado del hook) · L205–212. → limpio/ServNoche.tsx:39 — ahora es un contador «− n +».
- [x] **Bloque «esta noche»** (`data-screen-label="Servicio · esta noche"`) · sale si hay `np.noche` · L213–218. → limpio/ServNoche.tsx:39
- [x] **«INCLUYE»** · L219–223. → limpio/ServNoche.tsx:39
- [x] **Nota de pago**: lista («Anotarte no cobra nada… si llegas antes de las …») / cover (línea) / mesa gratis («sin depósito y sin tarjeta») / depósito («Hoy se retiene el depósito de $X…») · L183–186, L224. → limpio/ServNoche.tsx:39
- [x] **Aviso «Este local no toma listas ni mesas en To’Latino por ahora: llama al local.»** · sale si `k!=="cover" && !app` · L225. → limpio/ServNoche.tsx:39
- [x] **CTA del pie**: «Cómo llegar» (cover) / «Llamar al local» (no en app) / «Anotarme en la lista» / «Pedir la mesa» · `go` (L189): cierra; cover → `acc.llegar()`; sin app → `acc.llamar()`; si no → `acc.reservar(id, pn)` (con `pn` = pax) · L188–189. → limpio/ServNoche.tsx:39
- [x] **Precio del pie** · L229. → limpio/ServNoche.tsx:39

#### Resumen (`NoResumen`, L237)
- [x] **Bloque superior** (solo `pro` y no «por fecha») · texto «Anótate en la lista o pide mesa aquí…» + línea + `NoNoche` · data-screen-label «Resumen · cover y fila» · L247–251. → Está en la vista nueva.
- [~] **Filas de servicios** bajo el título `tabL` («Esta noche», «Mañana …», «El …», «Para tu fecha», «Próximas noches») con «Ver todo» (`onAll`) · L252–259. — sale como «Lo más pedido», sin el título «Esta noche/Mañana»
- [~] **NoSemana** (solo no `pro`) · L260. — en la pestaña (limpio/ServNoche.tsx:21)
- [x] **Texto sin cover publicado** (solo no `pro`) · L261. → limpio/ServNoche.tsx:12
- [~] **Datos de la noche** (`Resumen · datos de la noche`, solo `pro`): COVER, EDAD (+ ID), CÓDIGO (si hay), LICENCIA DE LICOR (si `np.lic`, «Verificada por To’Latino (PLCB)») · L262–269. — cover, edad, código y licencia salen en notas y «Hoy»

#### Columna (`NoRiel`, L277 · «Ficha · Noche · columna»)
- [x] **Precio** (`desde`: «Por fecha» / «Cover $X» / «Sin cover» / «Cover en la puerta») · L280. → limpio/FichaLimpia.tsx:159
- [~] **Riel** (solo `pro`): COVER / EDAD / fila (`filaEtiqueta`); sin «esta noche» publicada: HASTA / EDAD / COVER; por fecha: TRABAJA / PRECIO / PAGO · L58–60, L281–283. → limpio/FichaLimpia.tsx:159 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Texto** · «Trabaja por fecha…» o la línea · L284. — la línea va como título de «Hoy» en Resumen (recortada si es larga), no en la columna
- [x] **`Cta`**: por fecha → «Pedir fecha» (→ `acc.escribir()`); lista o mesas con `pro` → «Lista y mesas» (sin acción); `pro` → «Cómo llegar» (→ `acc.llegar`); sin `pro` → «Llamar» (→ `acc.llamar`) · L67–68, L274–276, L285. → limpio/FichaLimpia.tsx:150

#### Barra (`NoBarra`, L289 · «Ficha · barra de Noche»)
- [x] **Barra «desde» + sub (td[1] si `pro`) + Cta** · oculta si `hoja` · solo teléfono · L290–299. → limpio/FichaLimpia.tsx:232

#### Estados, vacíos y errores
- [x] **Sin cover publicado** · texto «pregúntalo en la puerta» en tarjeta y resumen · L53, L79, L261. → limpio/ServNoche.tsx:12
- [x] **Por fecha** (`porFecha`) · sin tarjetas de noche; riel TRABAJA / PRECIO / PAGO; CTA «Pedir fecha» · L58, L67. → limpio/ServNoche.tsx:12
- [x] **Lista o mesas sin `pro`** · no hay botón en la fila · L104–126. → limpio/ServNoche.tsx:12
- [x] **Edad mínima** · `e.edad` (18+ o 21+); sin identificación no se entra aunque estés en la lista · L52. → limpio/ServNoche.tsx:12

#### Cuenta vs. sin cuenta
- Sin lógica de sesión en el archivo: la diferencia es `pro`, que la página pasa.

#### Teléfono vs. computadora
- Fila y semana: tarjetas (escritorio) vs lista (teléfono). Columna `NoRiel` solo escritorio; barra `NoBarra` solo teléfono.

---

### 8. Insc.tsx (Educación, niños y deporte)

#### Ganchos
- **`useInsc(ip, es, pro, acc, tope=4)`** · L24. `acc` = `{llamar(), escribir(srv?), llegar()}`. Devuelve (L121–122): `ip`, `es`, `E2`, `nm`, `pro`, `secs`, `notes` (máx. 4), `td` (riel), `desde` (texto), `linea`, `tabL`, `top` (tarjeta de «lo que importa»), `top2` (tarjeta de «lo segundo»), `hoja` (id), `acc`, `cta` ({l, icon, go}), `btn` (texto del botón de fila), `abrir(id,ev)` (solo si `pro`), `cerrar()`, `primeros`, `total`.
- Item: `{id, btn, name, desc, foto, price, meta}`. `top`/`top2`: `{k, v, s}`.
- **`Top`** L126 · **`Fila`** L144 · **`Nota`** L170 · **`InTab`** L174 · **`InHoja`** L193 · **`InResumen`** L262 · **`InRiel`** L278 · **`InBarra`** L290.

#### Tarjetas de arriba (`Top`, L126–143; data-screen-label «Ficha · inscripciones · lo que importa» / «· lo segundo»)
- [x] **Educación** · «¿PARA QUÉ GRADOS?» (tutor) / «¿CÓMO EMPIEZAS?» (coach) / «¿NECESITAS EXPERIENCIA?» (arte) / «¿QUÉ TE LLEVAS AL FINAL?» (resto, con certificado) + segunda «PRÓXIMO GRUPO» · L60–66. → limpio/ServInsc.tsx:9
- [x] **Niños con cuidado** · «¿TIENE LICENCIA?» (licencia del estado PA/DHS, verificada) + «¿HAY CUPO?» (llama / quedan N / lista de espera) · L68–72. → limpio/ServInsc.tsx:9
- [x] **Niños sin cuidado** · «¿DESDE QUÉ EDAD?» + «EVALUACIÓN» (terapia, con espera) o «PRÓXIMO GRUPO» · L74–76. → limpio/ServInsc.tsx:9
- [x] **Deportes con liga** · «¿QUÉ INCLUYE LA CUOTA?» + «INSCRIPCIÓN» (hasta fecha / quedan N / liga llena) · L80–84. → limpio/ServInsc.tsx:9
- [x] **Deportes con membresía** · «¿HAY CONTRATO?» + «CUOTA» (mensual; inscripción) · L85–89. → limpio/ServInsc.tsx:9

#### Notas (`notes`, L92–98; máx. 4)
- [~] **Línea fija del rubro** (siempre primera) · L92. → limpio/ServInsc.tsx:9 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [~] **«La matrícula aparta tu cupo…»** · educación con matrícula · L93. → limpio/ServInsc.tsx:9 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [~] **«La inscripción es una solicitud…» y «Solo recogen a los niños las personas autorizadas»** · niños (no si `recibe===false`) · L94. → limpio/ServInsc.tsx:9 — con Pro, quién recoge va en las preguntas del Resumen; sin Pro, igual en la pestaña.
- [~] **Contrato / sin contrato** · deportes membresía · L95. → limpio/ServInsc.tsx:9 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [~] **«Si la liga no abre, el depósito se devuelve completo»** · deportes liga · L96. → limpio/ServInsc.tsx:9 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [~] **«Clases en línea: el enlace llega solo a los inscritos»** · si `ip.how.linea` · L97. → limpio/ServInsc.tsx:9 — con Pro ya no salen en la pestaña: en «Antes de ir» o las preguntas; sin Pro, igual.
- [x] **«Aquí no te inscribes por la app: llama o escribe al lugar.»** · sale si `!pro` (va primero) · L98. → limpio/ServInsc.tsx:9

#### Riel (`td`, L111–117; «Ficha · inscripciones · columna» en `InRiel`)
- [~] **Educación**: CÓMO (presencial / en línea) · HORARIO (de los grupos reales; «Fin de semana», «Mañana · Tarde · De noche») · PLAN (pago completo / plan de pagos). → limpio/FichaLimpia.tsx:160 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Niños**: EDADES · LICENCIA (con cuidado) o ESPAÑOL (sin cuidado) · SUBSIDIO (CCIS) o PRIMERA CLASE. → limpio/FichaLimpia.tsx:160 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Deporte liga**: CUOTA · INSCRIPCIÓN HASTA · SUELTOS. → limpio/FichaLimpia.tsx:160 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Deporte membresía**: CUOTA · CONTRATO · PRIMERA CLASE. → limpio/FichaLimpia.tsx:160 — los datos ya no van en la columna: en la caja «Hoy».
- Solo se ven si `pro`. · L278–289.

#### Precio y botón (L32–56)
- [x] **Precio de fila** · «Gratis» / «Gratis si calificas» / precio por curso / «/mes», «/semana», «/clase», «/hora» · L32–33. → limpio/ServInsc.tsx:9
- [x] **Meta de fila** · TEMPORADA / TOTAL, semanas, horas, certificado, matrícula; «PRIMERA CLASE GRATIS»; «POR LA CANCHA»; «INSCRIPCIÓN CERRADA»; «EMPIEZA {fecha}» o «LLENO · LISTA DE ESPERA» · L36–48. → limpio/ServInsc.tsx:9
- [x] **Botón de fila** · niños: «Pedir cupo» (cuidado) / «Inscribir»; deportes: «Inscribirme» (liga) / «Ver»; educación: «Inscribirme». Sale «Ver» si el curso está cerrado o `ip.porque`. · L49–50. → limpio/ServInsc.tsx:9
- [x] **Pestaña** (`tabL`) · «Clases»/«Cursos» (edu) · «Programas»/«Clases»/«Servicios» (niños) · «Liga y canchas»/«Membresías»/«Precios» (deporte) · L54–56. → limpio/ServInsc.tsx:9

#### Fila (`Fila`, L144–169)
- [x] **Tocar la fila** · `abrir(id)` (solo `pro`) · L160. → limpio/ServInsc.tsx:9
- [x] **Botón** (solo `pro`) · `it.btn` · L166. → limpio/ServInsc.tsx:9
- [x] **Descripción** (solo en pestaña, `desc`) · L151. → limpio/ServInsc.tsx:9

#### Pestaña («Ficha · inscripciones», L176)
- [x] **`Top`**, **notas**, **secciones** · L177–185. → limpio/ServInsc.tsx:9
- [x] **Vacío**: «Todavía no publica sus precios en To’Latino: pregúntalos al lugar.» · sale si no hay secciones · L186. → limpio/ServInsc.tsx:9

#### Hoja del servicio («Servicio · inscripción», L211)
- [x] **Bloque «TE LLEVAS»** (`s.cert` o `s.horas`, solo educación) · «Certificado oficial» / «Constancia de la escuela» + horas + «LO DA» · L224–229. → limpio/ServInsc.tsx:17
- [x] **INCLUYE** · L230–234. → limpio/ServInsc.tsx:17
- [x] **VA APARTE** · L235–239. → limpio/ServInsc.tsx:17
- [x] **Grupos** (`data-screen-label="Servicio · grupos"`) · sale si `s.grupos.length && !s.cerrado && !ip.porque` · cupos (verde) o «LLENO» · L240–247. → limpio/ServInsc.tsx:17
- [x] **Aviso «no se pide por la app»** (`data-screen-label="Servicio · no se pide por la app"`) · sale si `s.cerrado && !ip.porque` · muestra el mensaje del cierre · L248. → limpio/ServInsc.tsx:17
- [x] **Nota de pago** (apartado con matrícula/inscripción; «Se paga en el lugar el primer día»; «La primera clase es gratis…»; semana; mes con o sin inscripción; «To’Latino no cobra la mensualidad») · L201–205, L249. → limpio/ServInsc.tsx:17
- [x] **Texto sin booking** · `!ip.booking && (!s.cerrado || ip.porque)`: «Para inscribirte, llama o escribe al lugar…» o `ip.porque` · L250. → limpio/ServInsc.tsx:17
- [x] **CTA del pie** · `enApp` (booking y no cerrado): «Lista de espera» si todos llenos; «Inscribirme» si el botón de fila era Ver; si no, el botón de fila → `go`: cierra y `router.push('/n/{id}/inscribirme?svc={s.id}')` · si no hay app: llama (tel:) o escribe (`acc.escribir(s.id)`) · L208–209, L255. → limpio/ServInsc.tsx:17
- [x] **Precio del pie** · L254. → limpio/ServInsc.tsx:17

#### Resumen (`InResumen`, L262)
- [~] **Top (solo `pro`)** · data-screen-label «Resumen · inscripciones» · L265. — la tarjeta está en la pestaña; en Resumen sale «Lo más pedido»
- [~] **Título `tabL` + «Ver todo» + filas** · data-screen-label «Resumen desktop · inscripciones» / «Resumen · lista» · L266–273. — la tarjeta está en la pestaña; en Resumen sale «Lo más pedido»
- [x] **Texto «Aquí no te inscribes por la app…»** · solo `!pro` · L274. → limpio/ServInsc.tsx:9

#### Barra (`InBarra`, L290 · «Ficha · barra de inscripciones»)
- [x] **Barra «desde» + sub (td[1] si `pro`) + botón** · oculta si `hoja` · solo teléfono · L291–300. → limpio/FichaLimpia.tsx:232

#### Estados, vacíos y errores
- [x] **Sin cursos publicados** · texto de vacío (L186) y tarjeta de arriba vacía. → limpio/ServInsc.tsx:9
- [x] **Inscripción cerrada por fecha** · «INSCRIPCIÓN CERRADA» en meta; botón «Ver» · L45, L50. → limpio/ServInsc.tsx:9
- [x] **Lo que no se pide por la app** (`ip.porque`: sin licencia vigente, solo contacto o fecha pasada) · no enseña cupos ni próximo grupo; botón «Ver»; mensaje en la hoja · L35, L248, L250. → limpio/ServInsc.tsx:9
- [x] **Sin grupos** · horario de filtros derivados de `tags`; texto «Pregúntalo» · L104–109. → limpio/ServInsc.tsx:9
- [x] **Matrícula no abre** · «Si el grupo no abre, se devuelve completa» · L93, L201. → limpio/ServInsc.tsx:9

#### Cuenta vs. sin cuenta
- Sin lógica de sesión en el archivo: `pro` lo decide la página.

#### Teléfono vs. computadora
- Pestaña y resumen: tarjetas (escritorio) / lista (teléfono). Columna solo escritorio; barra solo teléfono.

---

### 9. Fe.tsx (Iglesias y religión, funerarias, ayuda, tiendas religiosas, consejería)

#### Ganchos
- **`useFe(fp, es, pro, acc, tope=4)`** · L18. `acc` = `{llamar(), escribir(srv?), llegar(), irTab(), pedir(href)}`. Devuelve (L90–91): `turnos` (bool), `irTurno()` (→ `acc.pedir('/n/{id}/turno')`), `fp`, `es`, `E2`, `nm`, `pro`, `secs`, `notes` (máx. 4), `desde` (texto), `linea`, `tabL`, `top`, `top2`, `hoja` (id), `cta` ({l, icon, go}), `llamarC` ({l, icon, go}: llamar o escribir), `acc`, `sub` (texto de la barra), `td` (riel), `contacto` (bool), `setContacto`, `especiales` ([{id, t}]), `dias` (texto de la ayuda), `alDia` (texto de horarios confirmados), `transmision` (url o null), `libre` (texto sin `pro`), `conPrecio(s)`, `paises` ([{id, t}]), `abrir(id,ev)` (`pro` → hoja; si no → `acc.pedir(href)`), `cerrar()`, `primeros`, `total`, `item(s)`, `pide(s)`, `pedirHref(id)`.
- **`FeHorarios`** L96 · **`FeTab`** L113 · **`FeHoja`** L124 · **`FeContacto`** L155 · **`FeResumen`** L182 · **`FeRiel`** L187 · **`FeBarra`** L190. Usa piezas de `./Kit4i` (`Top`, `Lista`, `Caja`, `Renglon`, `Hoja`, `Nota`, `Resumen`, `Riel`, `Barra`).

#### Notas (`notes`, L65–73; máx. 4)
- [x] **Línea fija del tipo** (L65): «La ayuda de la iglesia es gratis; nunca se cobra por despensa, ropa ni oración» (ayuda/iglesia), «El precio total va por escrito…» (funeraria), «El precio de aquí es el de la caja» (tienda). → limpio/ServFe.tsx:27
- [x] **Despensa** · sale si `fp.despensa` y no es ayuda · texto con hoy y papeles · L66. → limpio/ServFe.tsx:27
- [x] **«Para el servicio no hay que inscribirse ni pagar…»** · misa / culto · L67. → limpio/ServFe.tsx:27
- [x] **«Lo que va aparte… se dice antes de firmar»** · funeraria · L68. → limpio/ServFe.tsx:27
- [x] **Estatus** (licencia o respuesta del lugar) o «papeles» de ayuda · L69–70. → limpio/ServFe.tsx:27
- [x] **Sellos de licencia verificada** (`fp.sellos`) · L71. → limpio/ServFe.tsx:27
- [x] **«Llama o escribe para preguntar» / «Pide la fecha aquí o llama a la oficina»** · sale si `!pro` (va primero) · L72–73. → limpio/ServFe.tsx:27

#### Tarjeta de arriba (`top`, L54–59) y segunda (`top2`, L60–63)
- [x] **Funeraria**: «¿ME DAN EL PRECIO ANTES?» (lista de precios publicada o «Pregunta el precio») · segunda «REPATRIACIÓN» (países y días) · L54–55, L60. → limpio/ServFe.tsx:27
- [x] **Ayuda**: «¿PIDEN PAPELES?» · segunda «LA AYUDA DE HOY» · L56, L61. → limpio/ServFe.tsx:27
- [x] **Tienda**: «¿EL PRECIO ES EL DE LA CAJA?» · L57. → limpio/ServFe.tsx:27
- [x] **Consejería**: «¿CUÁNTO CUESTA?» (costo) y «¿ES PRIVADO?» si el lugar lo contestó · L58, L62. → limpio/ServFe.tsx:27
- [x] **Iglesia/misa/culto**: «¿HAY QUE INSCRIBIRSE?» («No: llegas al servicio») y la próxima reunión o misa (`fp.proximo`) · L59, L63. → limpio/ServFe.tsx:27

#### Precio, meta y botón de fila (L27–44)
- [x] **Precio de fila** · «Gratis» o `usdI(cents)` · L36. → limpio/ServFe.tsx:27
- [x] **Meta de fila** · «DONATIVO SUGERIDO · SI NO PUEDES, NO SE COBRA»; «PRECIO TOTAL POR ESCRITO»; «PRECIO DE CAJA · SE PAGA ALLÁ»; «PIEZA SUELTA · SE PAGA ALLÁ»; duración; horarios · L27–35. → limpio/ServFe.tsx:27
- [x] **Botón de fila** (`btnDe`, L37): «Pedir información» (tot/pieza) · «Ver detalles» (pcaja) · «Inscribirme» (curso) · «Pedir fecha» (donativo o con duración) · «Pedir cita» (consejo/oración) · «Ver detalles» (otros). Solo se ve si `pro` o `pide(s)`. · L42. → limpio/ServFe.tsx:27
- [x] **`pide(s)`** (L41) · sale para cursos, donativos, servicios con duración o consejo/oración que no sean de precio de caja, pieza o total · al tocar la fila o el botón abre el formulario de la app (`acc.pedir('/n/{id}/inscribirme?svc={id}')`). → limpio/ServFe.tsx:27
- [x] **Pestaña** (`tabL`, L46–47): «Misas y sacramentos», «Cultos y grupos», «Ayuda», «Productos», «Servicios» · sin especialidad: «Servicios». → limpio/ServFe.tsx:27

#### CTA principal de la ficha (`cta`, L83–88)
- [x] **Sin `pro`** → «Llamar» (`llamarC`) o «Cómo llegar» (sin teléfono) · L83. → limpio/FichaLimpia.tsx:161
- [x] **Funeraria** → «Pedir información» → `setContacto(true)` (diálogo `FeContacto`) · L84. → limpio/FichaLimpia.tsx:161
- [x] **Ayuda** → «Ver la ayuda» → pestaña · L85. → limpio/FichaLimpia.tsx:161
- [x] **Tienda** → `llamarC` · L86. → limpio/FichaLimpia.tsx:161
- [x] **Oración** → «Llamar ahora» · L87. → limpio/FichaLimpia.tsx:161
- [x] **Con fecha** (`algoConFecha`) → «Pedir fecha» → pestaña (`irTab`) · L88. → limpio/FichaLimpia.tsx:161
- [x] **Resto** → «Ver horarios» → pestaña · L88. → limpio/FichaLimpia.tsx:161

#### Pestaña («Ficha · iglesia», `FeTab`, L113)
- [x] **`Top` (tarjeta de arriba)** · data-screen-label «Ficha · iglesia · lo que importa» (y «· lo segundo») · L116. → limpio/ServFe.tsx:27
- [x] **`FeHorarios`** · L117 (ver abajo). → limpio/ServFe.tsx:27
- [x] **Notas** · L118. → limpio/ServFe.tsx:27
- [x] **Lista de servicios** (`Lista`, con `can=true`) · vacío: «Todavía no publica sus servicios en To’Latino: pregúntalos a la oficina.» · L119. → limpio/ServFe.tsx:27

#### `FeHorarios` (L96–112; data-screen-label «Iglesia · horarios al día»)
- [x] **FECHAS ESPECIALES** (hasta 6) · L101. → limpio/ServFe.tsx:10
- [x] **REPATRIACIÓN · DÍAS QUE TARDA** (si hay más de un país) · L102. → limpio/ServFe.tsx:10
- [x] **CUÁNDO ES LA AYUDA** (despensa y ropa) · L103. → limpio/ServFe.tsx:10
- [x] **«Apartar turno» (`data-turnos`)** · sale si `fp.turnos` · lleva a `/n/{id}/turno` · texto «Gratis y con un apodo. No es obligatorio…» · L104–105. → limpio/ServFe.tsx:10
- [x] **«Ver la transmisión»** · sale si `fp.transmision` · abre la URL en pestaña nueva (`noopener`) · L106. → limpio/ServFe.tsx:10
- [x] **«Avisos de velorio»** · sale si `fp.velorios` · va a `/aviso/negocio/{id}` · L108. → limpio/ServFe.tsx:10
- [x] **Texto de horarios al día** · «Horarios actualizados el…» (o «Llama antes de ir…») · L82, L109. → limpio/ServFe.tsx:10

#### Hoja del servicio (`FeHoja`, L124 · data-screen-label «Servicio · iglesia»)
- [x] **INCLUYE / VA APARTE** (`Caja`) · L140–141. → limpio/ServFe.tsx:34
- [x] **Grupos (`data-screen-label="Servicio · grupos"`)** · cupos o «LLENO» · sale si hay grupos · L142–149. → limpio/ServFe.tsx:34
- [x] **Nota de pago** · total (funeraria), pago allá (caja/pieza), donativo («si no puedes, no se cobra») o «Es gratis y no hay que inscribirse» · L131–134, L150. → limpio/ServFe.tsx:34
- [x] **CTA del pie**: «Pedir información» (tot/pieza → `setContacto`) · «Pedir fecha» / «Inscribirme» (`pide`) → `cerrar` + `acc.pedir(pedirHref)` · «Entendido» (cierra) · L135–136. → limpio/ServFe.tsx:34
- [x] **Etiqueta del pie** · «PRECIO TOTAL» / «PRECIO DE CAJA» / «PRECIO DE LA PIEZA» / «DONATIVO SUGERIDO» / «COSTO» · L139. → limpio/ServFe.tsx:34

#### Diálogo de contacto (`FeContacto`, L155 · «Funeraria · pedir información»)
- [x] **Llamar** · sale si hay teléfono · cierra y llama (`acc.llamar`) · L174. → limpio/ServFe.tsx:61
- [x] **WhatsApp** · sale si hay teléfono y `negocio.whatsapp` · abre `wa.me/{tel}` en pestaña nueva · L175, L158. → limpio/ServFe.tsx:61
- [x] **Escribir** · siempre · cierra y `acc.escribir()` · L176. → limpio/ServFe.tsx:61
- [x] **Texto de reglas** (`REGLAS_FUN[1]`: «Sin presión; no se cobra por preguntar») · L170–171. → limpio/ServFe.tsx:61

#### Resumen (`FeResumen`, L182)
- [~] **`Resumen` con `top` (solo `pro`: `Top` + `FeHorarios`) · lista de servicios con «Ver todo» · pie sin `pro`: texto `libre`** · L183–185. — Top y horarios (con turno, transmisión y velorios) solo en la pestaña; Resumen muestra «Lo más pedido»

#### Columna (`FeRiel`, L187) y barra (`FeBarra`, L190)
- [~] **Riel** (`Riel label="iglesia"`): precio (`desde`), riel `td` (solo `pro`), `linea`, botón `cta` · L188. — columna con precio, celdas y botón; la línea va en «Hoy»
- [x] **Barra** (`Barra label="iglesia"`): `desde`, `sub`, botón `cta` · oculta si `hoja || contacto` · solo teléfono · L191–192. → limpio/FichaLimpia.tsx:232

#### Estados, vacíos y errores
- [x] **Sin servicios publicados** · texto de vacío (L119). → limpio/ServFe.tsx:27
- [x] **Sin lista de precios** (funeraria) · «Pregunta el precio» / «Ask for the price» · L55. → limpio/ServFe.tsx:27
- [x] **Horarios no confirmados** · «Llama antes de ir: no han confirmado sus horarios» · L82. → limpio/ServFe.tsx:27
- [x] **Horarios viejos** (`fp.viejo`) · «Llama antes de ir.» · L82. → limpio/ServFe.tsx:27
- [x] **Licencia no verificada** · no se muestran sellos ni estatus · L69–71. → limpio/ServFe.tsx:27
- [x] **Sin teléfono** · WhatsApp, Llamar y su botón no salen; el CTA pasa a «Escribir» o «Cómo llegar» · L79, L83, L174–176. → limpio/ServFe.tsx:27

#### Cuenta vs. sin cuenta
- Sin lógica de sesión en el archivo: la diferencia es `pro` (la página lo decide).

#### Teléfono vs. computadora
- Pestaña y resumen: tarjetas (escritorio) / lista (teléfono). Columna `FeRiel` y barra `FeBarra`: separadas por clase (`lg:hidden` en barra).

---

### 10. Kit4i.tsx (piezas compartidas, sin gancho; lo usan Fe, Insc y las fichas de Bienes Raíces y Venta de Autos)

- **Sin hook.** Exporta piezas de presentación con su `data-screen-label`:
- [x] **`Top`** L22 · tarjeta «lo que importa» (`Ficha · {label} · lo que importa`) y «lo segundo» (`Ficha · {label} · lo segundo`) · solo si `top` existe. → limpio/PestServicio.tsx:43
- [x] **`Nota`** L40 · línea con icono (sin data-screen-label). → limpio/PestServicio.tsx:43
- [~] **`Fila`** L43 · foto, nombre, descripción opcional (`desc`), meta, aviso opcional (`it.aviso`, con icono de advertencia), precio; botón solo si `can && it.btn`; toda la fila es tocable solo si `can && it.btn`. — PestServicio.tsx:30; el aviso de salvage lo pinta PestAutos.tsx:26
- [x] **`Lista`** L70 · secciones con título; vacío: texto `vacio` si no hay secciones; acepta `children`. → limpio/PestServicio.tsx:43
- [-] **`Resumen`** L84 · título, filas (`primeros`), «Ver todo» (`onAll`), `top` arriba y `pie` abajo; data-screen-label «Resumen desktop · lista» / «Resumen · lista». — piezas de maquetación vieja
- [-] **`Riel`** L100 · «Ficha · {label} · columna»: precio, celdas `td` (3 columnas), `linea`, `nota` opcional y botón `cta` (si hay). — piezas de maquetación vieja
- [-] **`Barra`** L113 · «Ficha · barra de {label}»: precio, `sub`, botón `cta`; solo teléfono (`lg:hidden`). — piezas de maquetación vieja
- [-] **`Caja`** L125 · bloque con rótulo; `data-screen-label` opcional. — piezas de maquetación vieja
- [-] **`Renglon`** L133 · línea con check opcional. — piezas de maquetación vieja
- [-] **`Datos`** L137 · rejilla de datos cortos (2 o 3 columnas); vacío si no hay. — piezas de maquetación vieja
- [~] **`Hoja`** L146 · «label» como data-screen-label; fotos (carrusel si hay más de una), precio, meta, descripción, hijos (contenido), pie con `pieK`/`pieV`/`cta` (botón opcional); teléfono: panel inferior; escritorio: ventana. — HojaSvc (PestServicio.tsx:61): miniaturas en vez de carrusel
- Exporta también `Icon`, `Button`, `fondo`, `stop`, y tipos `Item`, `Sec`, `TopT`, `Cta`, `Td`.

---

### 11. Páginas de la carpeta `reservar/` (mesa de restaurante; la ficha de Restaurante la carga la página principal, no esta lista)

#### reservar/page.tsx (26 líneas)
- [-] **Entrada a «Solicitud de mesa»** · sin sesión con nombre → `/entrar?volver=/n/{id}?tab=rsv` · con `?hold=` no válido o de otro negocio → `/n/{id}?tab=rsv` · si el intento ya se envió (`rsvDelIntento`) → `/reserva/{número}` · si la mesa sigue retenida (`rsvHold`) → `Detalles` · si la mesa pide garantía (`h.garantia`) carga tarjetas (`misTarjetas`) y `modoDeNegocio` · page.tsx:17–24. — page.tsx

#### reservar/Detalles.tsx (209 líneas; «Solicitud de mesa» / «Cambiar reservación»)
- [x] **Temporizador de la mesa retenida** · sale si la mesa no ha vencido (`!exp`) · cuenta regresiva m:ss; al llegar a cero cambia a «Se liberó la mesa» · Detalles.tsx:54–55, L90–105. → reservar/DetallesL.tsx:13
- [x] **Botón «Elegir la hora otra vez»** (mesa liberada o error) · vuelve a `/n/{negocio}?tab=rsv[&editar=…]` · L102, L109. → reservar/DetallesL.tsx:13
- [x] **Bloque «A NOMBRE DE»** · nombre y teléfono del titular · checkbox «La reservación es para otra persona» → campo «Nombre de quien llega» (máx. 60) · L129–143. → reservar/DetallesL.tsx:13
- [~] **Mesa (resumen de la mesa)** · negocio, día y hora, personas y área (Salón / Terraza / Barra) · botón «Cambiar» → volver · L118–128. → reservar/DetallesL.tsx:13 — sin botón «Cambiar»: se vuelve con la flecha.
- [x] **OCASIÓN · OPCIONAL** (chips: Cumpleaños, Aniversario, Cita, Negocios, Celebración) · un solo valor · L150. → reservar/DetallesL.tsx:13
- [x] **¿NECESITAN ALGO? · OPCIONAL** (chips: silla para bebé, silla de ruedas, alergias, mesa tranquila) · varios valores · L151. → reservar/DetallesL.tsx:13
- [x] **NOTA PARA EL RESTAURANTE · OPCIONAL** (máx. 200; placeholder cambia si marcan alergias) · L152–157. → reservar/DetallesL.tsx:13
- [x] **Checkbox «Avísame por SMS»** · activado por defecto · L158. → reservar/DetallesL.tsx:13
- [x] **TARJETA EN GARANTÍA** (`data-screen-label="Reserva · garantía"`) · sale solo si `h.garantia` · muestra tarjeta elegida («Sin tarjeta elegida» si no hay), «Hoy: $0 · Garantía: $X», botón «Cambiar»/«Elegir» → hoja `MetodoPago` (`guardarSiempre`) · L161–171, L203–206. → reservar/DetallesL.tsx:13
- [x] **Retenida (aviso «Te guardamos esta mesa» + cuenta regresiva)** · sale si no ha vencido · L90–95, L181–200. → reservar/DetallesL.tsx:13
- [x] **Aviso de edición** («Tu reservación actual sigue en pie» / «Actualizas tu solicitud») · sale si `h.editar` · L112–117. → reservar/DetallesL.tsx:13
- [~] **«ANTES DE ENVIAR» (políticas)** · sin depósito o con garantía previa · «Te guardan la mesa N minutos», «Cambiar o cancelar gratis hasta N horas antes», plazo de cierre si el negocio está cerrado, «La mesa es tuya por X», «Si no llegas ni avisas, queda en tu historial» · L64–71, L172–177. → reservar/DetallesL.tsx:13 — sin tarjeta aparte: en gris bajo el total.
- [x] **Botón principal** · texto: «Elegir tarjeta» (garantía sin tarjeta) / «Se liberó la mesa» (vencida, deshabilitado) / «Solicitar cambio» o «Actualizar solicitud» (edición) / «Enviar solicitud» · L72, L178. → reservar/DetallesL.tsx:13
- [x] **Nota bajo el botón** · «HOY NO SE COBRA NADA» o «SIN DEPÓSITO» + «SE CONFIRMA AL INSTANTE» o «{negocio} RESPONDE EN UNOS N MIN» / «CONTESTA AL ABRIR» · L73–74, L179. → reservar/DetallesL.tsx:13
- [x] **Enviar (`enviarMesa`)** · si vencida no hace nada; si falta tarjeta abre la hoja; si ok → `router.replace('/reserva/{numero}')`; si pide sesión → `/entrar`; si cambió la garantía → `refrescar`; error en banner `role="alert"` · L76–88. → reservar/DetallesL.tsx:13
- [x] **Banner de error** · `data-screen-label` sin nombre; botón «Elegir la hora otra vez» · L106–111. → reservar/DetallesL.tsx:13
- Teléfono: botón fijo en barra inferior «Reserva · barra» (solo lg:hidden). Escritorio: columna derecha con botón y garantía (`min-[1100px]`).

#### Acciones de servidor (cliente)
- `enviarMesa(hold, {occ, needs, note, other, otherName, sms, garantia})` · `../acciones-reserva`.
- `diaL` desde `../Reservar` (la página de restaurante, fuera de esta lista).

---

### 12. consulta/ (Salud: cita de consultorio, pedir consulta con seguro y «Tu seguro»)

#### consulta/Consulta.tsx (266 líneas; «APP-NEG-SALUD-BOOKING»)
- [x] **Paso 1 «Tu seguro» (o «Tu mascota» si no es con seguro)** · sale siempre en paso 0 · radio de seguros de la cuenta, fila «No tengo seguro» con su precio sin seguro («GRATIS» / «PAGAS $X» / «PREGUNTA EL PRECIO» / «AQUÍ NO ATIENDEN SIN SEGURO») · L106–121. → consulta/ConsultaL.tsx:14
  - [x] **«Agregar otro seguro» / «Agrega tu seguro»** · con sesión → abre la hoja `SaSeguro` en modo form (`v.setSegHoja("form")`); sin sesión → «Entra para usar tu seguro» → `/entrar` · L113–114. → consulta/ConsultaL.tsx:14
  - [x] **Aviso de compatibilidad** (verde/ámbar) · `cp.t` · L115. → consulta/ConsultaL.tsx:14
  - [x] **«Pagar el precio sin seguro»** (radio) y **«Buscar otro lugar»** (→ `/c/doctores`) · sale si `cp && !cp.ok` (no aceptan el seguro) · `data-screen-label="Booking · no aceptan tu seguro"` · L116–120. → consulta/ConsultaL.tsx:14
- [x] **¿PARA QUIÉN ES?** (yo / hijo o hija / otra persona) · sale si `conSeg` · al elegir `hijo` aparece aviso (escribe nombre y edad; un adulto va con el niño) y, si el servicio tiene edad mínima, error `role="alert"` · al elegir otro/yo con edad mínima aparece checkbox «Tengo N años o más» · L122–131. → consulta/ConsultaL.tsx:14
- [x] **¿PARA QUÉ ES LA CITA? · OPCIONAL** (Algo nuevo, Seguimiento, Receta o resultados, Papeles, Chequeo) · sale si `preguntaMotivo(tipo)` · «Solo lo ve el consultorio; nunca sale en reseñas.» · L132–135. → consulta/ConsultaL.tsx:14
- [x] **NOTA PARA {SITIO} · OPCIONAL** (máx. 300) · «No mandes fotos de documentos ni resultados. Se guarda cifrada y se borra N días después.» · L136–141. → consulta/ConsultaL.tsx:14
- [x] **Paso 2 «Día y hora»** · **¿CON QUIÉN?** (radio: Cualquiera + médicos de `s.who`, con idioma) · sale si `sa.gente.length>0` · L146–151. → consulta/ConsultaL.tsx:14
- [x] **DÍA** (`DateStrip`) + aviso `H.tope` · L152. → consulta/ConsultaL.tsx:14
- [x] **HORA** (`TimeSlots`) · sale si hay horas libres · L153–154. → consulta/ConsultaL.tsx:14
- [x] **«No hay horas para pedir en línea. Llama {sitio}.» / «Ese día no hay citas. Elige otro.» / nota del servidor** + «Ver el siguiente día libre» · sale si no hay libres · L155–160. → consulta/ConsultaL.tsx:14
- [x] **DÍAS LLENOS · LISTA DE ESPERA** (`data-pieza="lista-de-espera"`) · sale si hay días llenos · tocar un día → `esperarDia(…)` (apunta o quita; requiere sesión, si no → `/entrar`); mensaje de estado; aviso de que la hora no queda apartada · L161–167. → consulta/ConsultaL.tsx:14
- [x] **Chip «DURA N MIN · HABLA ESPAÑOL / INTÉRPRETE SIN COSTO / PUEDES PEDIR INTÉRPRETE»** · L168. → consulta/ConsultaL.tsx:14
- [x] **Paso 3 «Revisa y envía»**: → consulta/ConsultaL.tsx:14
  - [x] **Aviso 911** (`emer`) · sale si `conSeg` (en veterinaria no sale) · L216. → consulta/ConsultaL.tsx:14
  - [x] **Resumen «TU CITA»** (`data-…` sin label propio) · filas SEGURO / PACIENTE (o PARA: Tu mascota), CUÁNDO, CON, IDIOMA (con intérprete si se pide), DÓNDE (dirección, o «Por video · acuerdas el enlace por Mensajes» si es tele) · L172–179. → consulta/ConsultaL.tsx:14
  - [x] **`Visitas` + `QueTraer`** (componentes de la carpeta padre, no leídos aquí) · L215. → consulta/ConsultaL.tsx:14
  - [x] **PlazoAntes** (solo si la cita espera confirmación) · `alInstante = sa.auto && !(cp.ok && !cp.sinSeguro)` · L219. → consulta/ConsultaL.tsx:14
  - [x] **Bloque «PRECIO»** · precio `P.l`, `P.s`, aviso de sesión de paquete (`data-pieza="sesion"`: «Sería tu sesión N de M» + si es paquete, «El precio es del paquete completo»), aviso de precio sin seguro elegido, aviso «precio por preguntar» (`data-pieza="precio-se-pregunta"`); «CÓMO SE PAGA»: hoy/al enviar «Nada» («No se cobra nada al pedir la cita»), en la consulta (`P.l`) con nota «Lo confirma {sitio} con tu seguro» o «Se paga en el local» · L183–194. → consulta/ConsultaL.tsx:14
  - [x] **Avisos** («Avisos»: te avisamos al confirmar y el día antes; sin el nombre del lugar) y **«Necesito intérprete»** (solo si no habla español) · L204–205. → consulta/ConsultaL.tsx:14
  - [~] **BUENO SABER** (cancelar gratis, qué llevar, aviso de solicitud) · L208–214. → consulta/ConsultaL.tsx:14 — sin tarjeta aparte: en gris bajo el total.
- [~] **Botón del pie** · «Continuar» en pasos 0–1; «Confirmar cita» (`alInstante`) o «Enviar solicitud» en paso 2 · deshabilitado si `!okPaso` · mensaje `falta` (texto que dice qué falta) · L233–238. → consulta/ConsultaL.tsx:14 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [~] **Enviar (`pedirConsulta`)** · `clave` UUID por intento · si ok → `/cita/{numero}`; si pide sesión → `/entrar`; si cambió el precio → `refrescar`; si cambió el seguro → vuelve al paso 0 · si cambió la hora → paso 1 · banner de error `role="alert"` · L83–95, L217. → consulta/ConsultaL.tsx:14 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Hoja «Tu seguro» (`SaSeguro`)** · se abre desde el bloque de seguro; sin sesión guarda solo para esta visita · L263. → consulta/ConsultaL.tsx:14
- Pasos en teléfono (un paso a la vez) y escritorio (todo en una página; columna derecha con resumen, precio y botón) · L224–262.
- Botón de escritorio «Enviar solicitud» deshabilitado si `!listo`.

#### Estados, vacíos y errores (consulta)
- [x] **Sin seguro elegido** · `falta`: «Agrega tu seguro o elige «No tengo seguro»» · L80. → consulta/ConsultaL.tsx:14
- [x] **Seguro no aceptado** · `falta`: «Elige un seguro que acepten u otro lugar» · L80. → consulta/ConsultaL.tsx:14
- [x] **Días y horas vacíos** · texto del servidor o «No hay horas para pedir en línea» · L157. → consulta/ConsultaL.tsx:14
- [x] **Veterinaria** (`!conSeg`) · sin «Tu seguro», sin 911, pregunta «Tu mascota», nota de mascota · L97, L121, L216. → consulta/ConsultaL.tsx:14
- [x] **Sin cuenta** · botón de agregar seguro cambia a «Entra para usar tu seguro»; enviar manda a `/entrar` · L113–114, L85. → consulta/ConsultaL.tsx:14

#### Cuenta vs. sin cuenta (consulta)
- Sin sesión: no hay listas de seguros de cuenta, no se cargan esperas (`diasQueEspero` solo con sesión), y enviar/esperar piden entrar.

#### consulta/page.tsx (39 líneas) y consulta/acciones.ts (33 líneas)
- [-] **Entrada** · `?cambiar=C-…` → exige sesión (si no, `/entrar`); solo deja pasar citas de salud con hora (`pend`/`ok`) de este negocio sin cambios ni alternativas; si no, vuelve a `/cita/{numero}`; si sí, muestra `CambiarHora` · page.tsx:22–27. — page.tsx
- [-] **Entrada normal** · sin `saludPublico` → 404; si no hay reservas en línea (`!sa.booking`), el servicio no existe o es «sin cita» (`walk`) → `/n/{id}?tab=svc` · page.tsx:28–31. — page.tsx
- [-] **Profesional y seguro de la URL** · `c` solo si la persona está en `sa.gente`; `seg` solo si el seguro está en `sa.segs` · page.tsx:32–33. — page.tsx
- [-] **Sesiones de paquete** · si hay sesión y el servicio es paquete (`pack` con `ses`): calcula la sesión que sigue para yo/hijo/otro/mascota (`sesionQueSigue`) · page.tsx:36–37. — page.tsx
- [-] **Parámetros que recibe** · `notaDias` (`sp_notas_purga_dias`), `edadMin` (0 si es mascota), `dia0` (`?dia=YYYY-MM-DD`), `why0` (`?por=seguimiento`) · page.tsx:38. — page.tsx
- `horasDeConsulta(negocio, svc, con, i)` · solo lectura · `horasSalud` · acciones.ts:10.
- `pedirConsulta(negocio, f)` · exige mismo origen y sesión (sin sesión → `entrar:true`); `enviarCitaSalud`; si ok → `avisarCitaSalud` (no bloquea) · acciones.ts:13–20.
- `esperarDia(negocio, svc, con, ymd, on)` · exige sesión con nombre; `esperar` (entrar o salir de la lista de espera de ese día) · acciones.ts:23–28.
- `diasQueEspero(negocio, svc, con)` · solo lectura de los días en lista de espera del usuario · acciones.ts:30–33.

---

### 13. preestimado/ (pedir pre-estimado con fotos: Auto y Hogar)

#### preestimado/PreEstimado.tsx (190 líneas; data-screen-label «APP-NEG-AUTO-PREEST» / «APP-NEG-HOGAR-PREEST»)
- [x] **Tarjeta del servicio** · foto, nombre, negocio y etiqueta «GRATIS · NO TE COMPROMETE» · L88–93. → preestimado/PreEstimadoL.tsx:16
- [x] **Tu vehículo / Tu casa** (bloque) · sale si `vehM !== "no"` · toca → hoja `HojaVehiculo` o `HojaCasa` · etiqueta OBLIGATORIO / OPCIONAL / TU VEHÍCULO · compatibilidad `cp.t` · L94–106. → preestimado/PreEstimadoL.tsx:16
- [x] **Lugar del carro (`LugarCarro`)** · sale si `dom` (servicio a domicilio de Auto) · guardadas o buscar nueva; comprueba zona con `zonaCarro` · L107–108. → preestimado/PreEstimadoL.tsx:16
- [x] **TAMAÑO DE TU CARRO** · sale si `pideTam` (servicio por tamaño y sin vehículo con tamaño) · chips con precio por tamaño · L109–112. → preestimado/PreEstimadoL.tsx:16
- [x] **¿Qué le pasa? / ¿Qué necesitas? / ¿Qué pasa?** · Auto con perfil que pide síntomas: LUCES ENCENDIDAS (6 chips); Auto sin síntomas (`luzM` false): sin bloque de luces; Hogar: ¿DÓNDE ES? (chips de áreas; en servicios de exterior solo afuera/toda la casa) · L114–122. → preestimado/PreEstimadoL.tsx:16
- [x] **CUÉNTANOS** (textarea, máx. 400) · L123–128. → preestimado/PreEstimadoL.tsx:16
- [x] **CÓDIGO DEL ESCÁNER · SI LO TIENES** (Auto; máx. 20; mayúsculas) · L129–132. → preestimado/PreEstimadoL.tsx:16
- [x] **MARCA DEL EQUIPO / ¿QUÉ EDAD TIENE?** (Hogar, solo si la subcategoría tiene equipo: `CON_EQUIPO`) · L133–138. → preestimado/PreEstimadoL.tsx:16
- [x] **Fotos (1–6)** · sale si `fotosM !== "no"` · «req» dice «Fotos» / «opt» «Fotos · opcional» · sin sesión tocar «Foto» → `/entrar` · subida con `subirFoto` · quitar foto · L140–148. → preestimado/PreEstimadoL.tsx:16
- [x] **Aviso del trabajo (Hogar)** · `AvisoServicio` · L150. → preestimado/PreEstimadoL.tsx:16
- [x] **«Sobre tu servicio»** (preguntas del perfil y pregunta de seguro) · sale si `P` tiene seguro, preguntas o aviso · `PreguntasServicio` · L151–154. → preestimado/PreEstimadoL.tsx:16
- [x] **¿Para cuándo?** (radio: «Lo necesito hoy» / «Esta semana» (por defecto) / «Sin prisa») · L155–162. → preestimado/PreEstimadoL.tsx:16
- [~] **CÓMO FUNCIONA** (3 pasos) + aviso «Es un rango, no un precio final…» · L163–167. → preestimado/PreEstimadoL.tsx:16 — ahora es la lista «Es gratis» de tres puntos y su línea gris (limpio/Pide.tsx, GratisL).
- [x] **Error** · banner `role="alert"` · L168. → preestimado/PreEstimadoL.tsx:16
- [x] **Barra inferior** (teléfono): «TE FALTA · …» con la lista de `miss` y botón «Enviar para pre-estimado» · `data-screen-label="Pre-estimado · barra"` · lg:hidden · L185. En escritorio la misma barra va al final del contenido (`hidden lg:block`) · L184. → preestimado/PreEstimadoL.tsx:16
- Botón «Enviar…» deshabilitado si `miss.length>0 || ocupado` · L174.
- Lista `miss` (qué falta) · vehículo/casa, compatibilidad, dónde es (Hogar), tamaño, lugar del carro, foto (si `req`), descripción (≥10 letras, o luces en Auto) · L55–56.
- [x] **Enviar (`pedirPreEstimado`)** · sin sesión → `/entrar`; si ok → `/pre/{numero}`; si no, banner de error · L71–78. → preestimado/PreEstimadoL.tsx:16
- [x] **Volver** · botón atrás → `/n/{negocio}?tab=svc` · L180. → preestimado/PreEstimadoL.tsx:16
- Escritorio: cuerpo centrado de 620 px; barra dentro del contenido. Teléfono: barra fija abajo.

#### Acciones de cliente
- `pedirPreEstimado({...})` y `zonaCarro(negocio, x)` · `./acciones` · no leídos aún.

---

### 14. visita/ (Auto y Hogar: reservar visita, cambiar hora, visita sin cargo)

#### visita/page.tsx (89 líneas)
- [-] **Cambiar la hora (`?cambiar=C-…`)** · sin sesión → `/entrar`; si la cita es de salud o no es de este negocio, o no está en pend/ok, o tiene paso/chg/alt → `/cita/{numero}`; si no, muestra `CambiarHora` · page.tsx:31–38. — page.tsx
- [-] **Visita sin cargo (`?warr=H-…`)** · sin sesión → `/entrar`; si la garantía no vale y hay cita → `/cita/{cita}`; si no hay solicitud suya en ese negocio → 404; muestra `VisitaGarantia` · page.tsx:40–47. — page.tsx
- [-] **Redirecciones de la reserva normal** · sin `op.can`, sin `atiende`, servicio inexistente, grúa/emergencia/plan o `walk` → `/n/{id}?tab=svc`; sin punto y servicio a domicilio → `?tab=svc&of=`; precio por medida (`pm`) sin `pre` → ficha; opciones sin elegir → `?tab=svc&of=…`; traslado sin pre → … · page.tsx:52–60. — page.tsx
- [-] **Reserva con pre-estimado o presupuesto (`?pre=P-|Q-`)** · vencido → `/pre/{num}` (page.tsx:76); en pausa (`cotEnPausa`) → ficha (page.tsx:78); el carro o la casa que se cotizó se muestran primero · page.tsx:70–72. — page.tsx
- [-] **Pago** · si el modo de cobro no es `apagado`: llave pública Stripe + tarjetas guardadas · page.tsx:66. — page.tsx
- [-] **Traslado con lugares** · si el pre es de modo `tr`: origen y destino de la solicitud, millas calculadas · page.tsx:84–87. — page.tsx
- Parámetros que llegan a `Visita`: `opts`, `adds`, `w` (espera/deja), `z` (tamaño), `n` (cantidad), `pre`, `pide`, `dom`, `dirs`, `trLugares` · page.tsx:88.

#### visita/Visita.tsx (424 líneas; «APP-NEG-AUTO-BOOKING» / «APP-NEG-HOGAR-BOOKING»; nota: líneas no anotadas en la lectura previa, se citan por función)
- [x] **Paso 1 «Tu carro» / «Tu casa»** · vehículo o casa (hoja `HojaVehiculo` / `HojaCasa`) · opciones por precio (`OptionGroup`), extras (`AddOnRow`), unidades (pie², goma, hora) con `QtyStepper` · `data-mide`, `data-medida`, `data-cant`, `data-cant-total`, `data-nota-unidad`, `data-por-llanta`, `data-pm` · tope `TOTAL_MAX`. → visita/VisitaL.tsx:21
- [x] **Piezas** (`data-pieza="lugares-traslado"`, `"elige-otra"`, `"no-se-ofrece"`, `"donde-es"`) · pregunta por pieza, toggle · `data-te-falta` si falta algo. → visita/VisitaL.tsx:21
- [x] **Luces, área y acceso** (Hogar: área; Auto: luces y código) · permiso del propietario (`inq`, con confirmación de landlord) · llave (`useLlave`, S-65). → visita/VisitaL.tsx:21
- [x] **Paso 2 «Día y hora»** · `DateStrip` + `TimeSlots` (hora o franja de 2 h si es traslado) · sin horas → mensaje, «Ver el siguiente día libre» · horas por `horasDeVisita`. → visita/VisitaL.tsx:21
- [~] **Paso 3 «Revisa y envía»** · resumen, precio, `ResumenPago`, depósito y `SalidasDeposito` (3DS con `useVerificacion`), `PlazoAntes` si no confirma al instante, avisos, SMS. → visita/VisitaL.tsx:21 — las salidas del depósito van en gris bajo el total.
- [~] **Barra inferior** (`data-screen-label="Booking · barra"`) · botón «Continuar» / «Enviar» · texto de falta. → visita/VisitaL.tsx:21 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [~] **Errores** (`data-pieza="error-envio"`) · precio cambió → refrescar; hora ya tomada → paso 2; tarjeta rechazada → `declinada`. → visita/VisitaL.tsx:21 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Enviar (`pedirVisita`)** · sin sesión → `/entrar`; ok → `/cita/{numero}`. → visita/VisitaL.tsx:21
- Acciones: `horasDeVisita`, `visitaDelPresupuesto`, `pedirVisita`, `zonaCarro`, `horasDeCambio`, `pedirCambio`, `horasDeGarantia`, `pedirGarantia` (visita/acciones.ts:19–82).

#### visita/acciones.ts (83 líneas, leído)
- `horasDeVisita(negocio, q, i, tam, pre)` · solo lectura · `horasVisita` (acciones.ts:19–25).
- `visitaDelPresupuesto(negocio, svc, pre)` · solo lectura (acciones.ts:28–30).
- `pedirVisita(negocio, f)` · exige origen propio y sesión; `enviarVisita`; si ok, `avisarCitaNueva` (acciones.ts:31–39).
- `zonaCarro(negocio, lugar)` · exige sesión; límite por persona y por IP (30 / 120 en 10 min); `zonaLugar` (acciones.ts:43–52).
- `horasDeCambio(negocio, numero, i)` · solo la cita propia (acciones.ts:56–59).
- `pedirCambio(negocio, numero, i, m)` · `cambiarVisita`; si cambió, `avisarCambioPedido` (acciones.ts:60–67).
- `horasDeGarantia(num, i)` y `pedirGarantia(negocio, f)` · solo la garantía propia; `enviarGarantia` (acciones.ts:71–82).

#### visita/CambiarHora.tsx (119 líneas; «Cambiar la hora · móvil» / «· desktop»; `data-pieza="no-cambia"`)
- [x] **Aviso amarillo** · «Cambiando tu solicitud» (pendiente) o «Cambiando tu cita de …» · según `G.auto` dice que confirma al instante o que la hora actual sigue hasta que confirmen · L54–62. → visita/CambiarHoraL.tsx:8
- [x] **Día y hora** · `DateStrip` (14 días) + `TimeSlots` (franja de 2 h si es traslado o Auto a domicilio) · «Ver el siguiente día libre» · L72–84. → visita/CambiarHoraL.tsx:8
- [x] **Resumen «TU CITA / TU VISITA»** · SERVICIO, ANTES, NUEVA · texto «Lo demás sigue igual» (depósito, salud, o precio) · L86–92. → visita/CambiarHoraL.tsx:8
- [x] **«No cambia» (`data-pieza="no-cambia"`)** · sale si el servidor dice que no se puede (`H.no`) o la cita ya no admite cambio · botones Llamar (si hay teléfono) y Mensaje · L63–71. → visita/CambiarHoraL.tsx:8
- [x] **Botón principal** · «Cambiar a esta hora» (si ya está confirmada o es instantánea) / «Pedir el cambio» · deshabilitado sin hora o si es la misma · L94. → visita/CambiarHoraL.tsx:8
- [x] **Errores** · `role="alert"`; si la hora ya no está, se vuelven a pedir las horas · L49–50. → visita/CambiarHoraL.tsx:8
- [x] **Éxito** · `/cita/{numero}` con `?cambio=1` si fue cambio · L47. → visita/CambiarHoraL.tsx:8
- Teléfono: barra inferior `data-screen-label="Cambiar la hora · barra"`. Escritorio: columna derecha con botón y resumen.

#### visita/VisitaGarantia.tsx (141 líneas; «Visita sin cargo · móvil» / «· desktop» / «· barra»; `data-pieza="garantia-no"` y `"garantia-cubre"`)
- [x] **Aviso «Visita sin cargo»** · «aceptó volver por tu cita {de} … no pagas nada ni dejas tarjeta» · L66–72. → visita/VisitaGarantiaL.tsx:11
- [x] **Sin poder (`garantia-no`)** · sale si `alto` (el servidor dijo que no) · botones Llamar, Mensaje, y «Pedir revisión a To'Latino» (`ayudaCitaResponder … "revisar"`) · L74–85. → visita/VisitaGarantiaL.tsx:11
- [x] **Día y hora** · igual que CambiarHora · L86–96. → visita/VisitaGarantiaL.tsx:11
- [x] **¿VAS A ESTAR EN CASA?** · sale si la visita es en casa (no Auto) · «Sí, estaré en casa» / «No: dejo cómo entrar» (campo de acceso, máx. 120) · si la casa es rentada (`inq`): chip «Tengo el permiso de mi landlord» (obligatorio) · L97–103. → visita/VisitaGarantiaL.tsx:11
- [x] **Resumen «LO QUE CUBRE» (`garantia-cubre`)** · SERVICIO, OPCIONES, EXTRAS, VEHÍCULO, DÓNDE, CUÁNDO, TOTAL $0 · nota «¿Necesitas algo más? Resérvalo en otra cita» · L108–114. → visita/VisitaGarantiaL.tsx:11
- [x] **Botón «Reservar sin cargo»** · deshabilitado sin hora o sin permiso de landlord · L115. → visita/VisitaGarantiaL.tsx:11
- [x] **Enviar (`pedirGarantia`)** · ok → `/cita/{numero}`; sin sesión → `/entrar` · error en banner · L49–54. → visita/VisitaGarantiaL.tsx:11
- [x] **Llave** (`useLlave`, S-65) · antes de enviar, `llave.lista()`; si no está lista, muestra su error · L48. → visita/VisitaGarantiaL.tsx:11
- Volver: a `/cita/{de}/ayuda` o a la ficha.

---

### 15. presupuestos/ (pedir presupuesto a hasta 3: Hogar y Auto)

#### presupuestos/page.tsx (39 líneas)
- [-] **Entrada Auto** · sin negocio, sin cotización o sin admitir pq → ficha · con `op.rubro === "auto"` carga candidatos (`candidatosPq`), perfil (`askServicio`), tope `sol_pq_n` (máx. 3); si traslado, las direcciones guardadas y la fecha de hoy a `TR_DIAS` días (hora de Nueva York) · page.tsx:25–33. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Entrada Hogar** · igual, con `sol_hg_n` (máx. 3) y `sol_pq_h` · page.tsx:36–37. — presupuestos/ no tiene vista nueva: sigue la de hoy
- Si `solOff.pq` (interruptor apagado) → la pantalla lo dice y no deja enviar.

#### presupuestos/Presupuestos.tsx (153 líneas; «APP-NEG-HOGAR-PRESUPUESTOS»; `Presupuesto · barra` = «Presupuestos · barra»)
- [-] **Encabezado** · «Pedir presupuesto» (1) o «Presupuesto a hasta N» · «GRATIS · NO TE COMPROMETE» · L143–147. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Tu casa** · botón que abre `HojaCasa` (Agregar / Cambiar) · aviso rojo si la casa no cumple (`compatCasa`) · L78–88. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **¿Qué quieres hacer?** · textarea (máx. 500, mín. 10 letras) · L91–100. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **¿DÓNDE?** · chips de áreas: cocina, baño, sótano, techo, afuera, toda la casa · L93–94. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **MEDIDAS · SI LAS TIENES** · texto (máx. 60) · L101–103. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Sobre tu servicio** · preguntas del perfil (`PreguntasServicio`), seguro, aviso · sale si hay preguntas, seguro o aviso · L105. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **FOTOS (1–6)** · sale si el perfil no dice «no» · «req» = obligatoria; «opt» dice OPCIONAL · L106–114. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **¿A quién se lo mandas? · hasta N** (checkboxes) · lista de candidatos con su visita (precio o «Visita gratis»), millas, días; el de la ficha primero · deshabilitados: sin punto, «solo con dueños», «no llega», «ya elegiste N» · avisos según el caso (apagado, sin negocios, solo uno en la zona) · L115–126. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **CÓMO FUNCIONA** (3 pasos) · aviso «Son rangos para comparar…» · L127–131. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Barra inferior** (`Presupuestos · barra`, teléfono) · «Pedir N presupuestos» · «TE FALTA · …» con la lista de faltas (casa, negocio, foto, descripción) · L135–149. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Enviar (`pedirPresupuestos`)** · sin sesión → `/entrar`; ok → `/pre/{numero}`; error → banner y refresca la lista · L54–61. — presupuestos/ no tiene vista nueva: sigue la de hoy
- Error de foto (`subirFoto`) · banner · L48–53.

#### presupuestos/PresupuestosAuto.tsx (216 líneas; «APP-NEG-AUTO-COTIZAR»; «Cotizar · barra»)
- [-] **Tres formas según el perfil del servicio**: Cotización (talleres) · Traslado (`ask.pq === "traslado"`, transportistas) · Flota (`ask.pq === "flota"`, negocios) · el título cambia: «Cotización a hasta 3» / «Traslado a hasta 3» / «Flota a hasta 3» · L37–40, L208. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Tu vehículo** · hoja `HojaVehiculo` · sin vehículo guardado, tamaño (`TAMAÑO DE TU CARRO`) que vuelve a pedir la lista (`negociosPorTamano`) · L108–124. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Traslado: Recoger y Entregar** · dos `LugarCarro` (origen con zona comprobada `zonaCarro`; destino con código postal) · L125–130. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Traslado: Fecha y estado** · fecha (entre hoy y `TR_DIAS`) · «¿ENCIENDE?» y «¿RUEDA?» (Sí/No) · L131–140. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Flota: Tu flota** · cuántos vehículos (1–200), tipos (`FLOTA_TIPOS`), cada cuánto (`FLOTA_CADA`) · L141–150. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **¿Qué necesitas?** · textarea (máx. 500, mín. 10); nota de traslado: no escribir direcciones (`TR_CALLE` la rechaza) · L151–161. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Sobre tu servicio** · preguntas, seguro · L162–165. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Fotos** · el aviso «Que no se vea la placa» · opcional por defecto · L166–175. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **¿A qué talleres / transportistas / negocios? · hasta N** · lista con millas (traslado: «mi hasta donde recoge») · avisos según el caso (sin origen, sin tipos, sin candidatos) · L176–189. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **CÓMO FUNCIONA** · L190–194. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Barra inferior** (`Cotizar · barra`) · «Pedir 1 cotización» / «Pedir N cotizaciones» · L198–203. — presupuestos/ no tiene vista nueva: sigue la de hoy
- [-] **Enviar** · `pedirTraslado` / `pedirFlota` / `pedirPresupuestos` · sin sesión → `/entrar` · ok → `/pre/{numero}` · error → banner · L83–94. — presupuestos/ no tiene vista nueva: sigue la de hoy
- Tras cada cambio de origen, tipos o tamaño, la lista se vuelve a pedir (`transportistasPara` / `negociosFlota`) y sale de la selección quien ya no sirve · L52–63.

#### presupuestos/acciones.ts (74 líneas, leído)
- `pedirPresupuestos(f)` · sesión y origen; `pedirPq` (acciones.ts:8–13).
- `preguntarPieza(f)` · `pedirPz` (acciones.ts:16–21). Sin pantalla en esta carpeta: se llama desde la ficha de piezas.
- `negociosPorTamano(negocio, svc, z, pieza)` · solo lectura (acciones.ts:25–30).
- `pedirTraslado(f)` · dos lugares, fecha, enc/rueda · `pedirPq` (acciones.ts:40–47).
- `transportistasPara(negocio, svc, origen)` · solo lectura (acciones.ts:50–55).
- `pedirFlota(f)` · `pedirPq` con `flota` (acciones.ts:61–66).
- `negociosFlota(negocio, svc, flota)` · solo lectura (acciones.ts:68–73).

---

### 16. tramite/ (Salud de Pro: trámite con profesional; «APP-NEG-PRO-BOOKING»)

#### tramite/Tramite.tsx (199 líneas; líneas = sed 28 + n − 1; las funciones se citan por línea de la lectura)
- [x] **¿PUEDE HACERLO POR LEY?** (solo si el negocio tiene `legal`) · `licenciaDice` · «No puede: …» si hay `cant` · L62–70 (lectura 54–59 del archivo). → tramite/TramiteL.tsx:13
- [x] **Modo** (chips: En la oficina / Por video / Por teléfono; video solo si `pp.video`) · cambiar de modo borra la hora · `data-…` sin label · L61. → tramite/TramiteL.tsx:13
- [x] **¿QUÉ PASA CON TU TRÁMITE? · OPCIONAL** (Primera vez, Ya tengo un caso, Me llegó una carta, Tengo fecha límite; si es «fecha» pide escribir la fecha) · solo con `legal` y no es cita de una vez · L63–64. → tramite/TramiteL.tsx:13
- [x] **Grupos de opciones** (`OptionGroup`) · obligatorio hasta elegir uno por grupo; precio y minutos por opción · L65–67. → tramite/TramiteL.tsx:13
- [x] **Preguntas del servicio** (`PreguntasServicio`) · sale si el perfil tiene preguntas · L68. → tramite/TramiteL.tsx:13
- [x] **NOTA PARA LA OFICINA · OPCIONAL** (máx. 300) · texto según si es trámite legal o no, y los días de borrado · L70–73. → tramite/TramiteL.tsx:13
- [x] **Paso 2 · ¿CON QUIÉN?** (radio: Cualquiera + la gente con licencia) · sale si `gente.length > 0` · L79–82. → tramite/TramiteL.tsx:13
- [x] **DÍA** (`DateStrip`) + aviso de tope (`H.tope`) · L83. → tramite/TramiteL.tsx:13
- [x] **HORA** (`TimeSlots`) · sin horas: «Ese día no hay consulta» o «No hay horas para pedir en línea. Llama a la oficina.» · botón «Ver el siguiente día libre» · botón «Llamar a la oficina» si no hay días libres y hay teléfono · L84–91. → tramite/TramiteL.tsx:13
- [x] **Paso 3 · Resumen «TU CONSULTA / TU CITA»** · SERVICIO, opciones, CUÁNDO, CÓMO, CON, LICENCIA (si hay), DÓNDE · L104–109, L96–103. → tramite/TramiteL.tsx:13
- [x] **PRECIO** · precio `P.l` y `P.s` · «CÓMO SE PAGA»: hoy «Nada» / «$0», consulta en la oficina, «Solo si ganas» (`soloSiGanas`, porcentaje), honorario fijo, gobierno aparte, «Te dan el total por escrito» · L110–117. → tramite/TramiteL.tsx:13
- [~] **BUENO SABER** · cancelar gratis, qué llevar, aviso legal («To'Latino no da consejo legal. Nadie te garantiza un resultado.») · switch **Avisos** (solo UI, sin efecto en el envío que se ve aquí) · L118–130. → tramite/TramiteL.tsx:13 — sin tarjeta aparte: en gris bajo el total.
- [x] **PlazoAntes** (solo si no es confirmación instantánea) · L133. → tramite/TramiteL.tsx:13
- [~] **Barra inferior** (`Booking · barra`) · «HOY PAGAS» · «Continuar» / «Enviar solicitud» · falta · L140–146. → tramite/TramiteL.tsx:13 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · tres bloques en una página, columna derecha con resumen, precio, botón · `APP-NEG-PRO-BOOKING · desktop` · L148–169. → tramite/TramiteL.tsx:13
- [~] **Errores** · `role="alert"` · si el precio cambió → refresca; si la hora ya no está → paso 2 · L131, L41–42. → tramite/TramiteL.tsx:13 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Sin sesión** · al enviar → `/entrar` · L34. → tramite/TramiteL.tsx:13

#### tramite/acciones.ts (19 líneas, leído)
- `horasDeTramite(negocio, svc, con, i, remoto, elige)` · solo lectura · `horasSalud` con tipo `NEG-PRO` (acciones.ts:9–11).
- `pedirTramite(negocio, f)` · sesión y origen; `enviarCitaPro`; si ok, `avisarCitaPro` (acciones.ts:12–19).

#### tramite/page.tsx (24 líneas)
- [-] **Entrada** · sin `pp` → 404; servicio no existe o sin profesionales (`toma` vacío) → `/n/{id}?tab=svc` · page.tsx:36–39. — page.tsx
- [-] **Profesional de la URL** (`?c=`) · solo si está en la lista del servicio, si no «Cualquiera» · page.tsx:40. — page.tsx
- [-] **Preguntas del servicio** · `askServicio(…).preguntas` · page.tsx:42. — page.tsx

---

### 17. turno/ (Iglesia: apartar turno)

#### turno/Turno.tsx (49 líneas; «Iglesia · apartar turno»; bloques con `PanelBloques`)
- [x] **Encabezado** · «Apartar turno» + texto «Para no hacer fila. No es obligatorio…» · vuelve a la ficha · L25. → turno/TurnoL.tsx:12
- [x] **Aviso «Aquí puedes volver desde el …»** · sale si hay fecha de vuelta (`vuelve`) · L26. → turno/TurnoL.tsx:12
- [x] **Aviso «Se canceló tu turno anterior: por 24 horas eliges primero»** · sale si `primero` · L27. → turno/TurnoL.tsx:12
- [x] **Sin cuenta** · nota «Entra con tu teléfono para apartar…» y botón «Entrar» (`/entrar?volver=/n/{id}/turno`) · L29–30. → turno/TurnoL.tsx:12
- [x] **Ya tiene turno** (`tengo`) · nota «Ya tienes un turno…» y botón «Ver mis turnos» (`/cuenta/turnos`) · L31–32. → turno/TurnoL.tsx:12
- [x] **Sin días** · «No hay turnos en los próximos 7 días» · L33. → turno/TurnoL.tsx:12
- [x] **DÍA** (chips de 7 días) · cambiar de día borra la hora · L35. → turno/TurnoL.tsx:12
- [x] **HORA** (filas; «Quedan N» / «Lleno»; botón Elegir/Elegida, desactivado si lleno) · L36. → turno/TurnoL.tsx:12
- [x] **UN APODO** (máx. 20; no nombre completo) · L38. → turno/TurnoL.tsx:12
- [~] **Para cuántas personas** (`PERSONAS_MAX`) · L39. → turno/TurnoL.tsx:12 — ahora es un contador «− n +».
- [x] **Error** · nota de advertencia · L40. → turno/TurnoL.tsx:12
- [x] **Botón «Apartar turno»** · deshabilitado sin día, hora o apodo válido · L41. → turno/TurnoL.tsx:12
- [x] **Aviso de privacidad** («El lugar ve tu apodo, la hora y para cuántos, solo ese día… Se borra a los 7 días.») · L42. → turno/TurnoL.tsx:12
- Éxito → `/cuenta/turnos`; error → banner y refresco. No hay barra inferior ni escritorio aparte (una sola columna de 640 px).

#### turno/acciones.ts (14 líneas, leído)
- `turnoApartar(x)` · exige origen propio y sesión; `apartarTurno` (acciones.ts:9–13 y 14).

#### turno/page.tsx (19 líneas)
- [-] **Entrada** · sin `daTurnos(id)` → 404 · carga días (`cuposDe`), si hay sesión `misTurnos` (tiene turno vivo, vuelve, primero) · page.tsx:11–18. — page.tsx

---

### 18. fiesta/ (Fiestas: pedir la fecha; «APP-NEG-FIESTA-BOOKING»)

#### fiesta/page.tsx (42 líneas)
- [-] **Entrada** · sin `?s=` numérico → `/n/{id}?tab=svc` · sin booking (`bookingFiesta`) → 404; si `booking` es falso → ficha · page.tsx:33–36. — page.tsx
- [-] **Fecha por defecto** · `?d=` (si tiene formato) o «Tu fecha» de la cuenta (`tuFechaDe`) · page.tsx:37, 40. — page.tsx
- [-] **Pago** · si el modo no es `apagado`: llave pública y tarjetas · page.tsx:38–39. — page.tsx

#### fiesta/Booking.tsx (296 líneas; «Booking · pago», «Booking · método de pago», «Booking · tu depósito», «Booking · bueno saber», «Booking · barra»)
- [~] **Tu fiesta (paso 1) · tarjeta del servicio** · foto, nombre, precio, metadatos y «DEPÓSITO …» · botón Cambiar → `/n/{id}?tab=svc` · L91–99 (lectura: archivo línea = n+25). → fiesta/FiestaL.tsx:15 — sin botón «Cambiar»: se vuelve con la flecha.
- [x] **Visita (si el servicio es `visita`)** · texto «La visita es gratis y no aparta la fecha…» · sin evento ni invitados · L103. → fiesta/FiestaL.tsx:15
- [x] **EVENTO** (chips: `EVT`; reelegir borra) · L104. → fiesta/FiestaL.tsx:15
- [~] **¿CUÁNTOS INVITADOS?** (`GUESTS`, 2 columnas; «300+»; precio por invitado si es por unidad) · alerta «Caben hasta N invitados» si excede el máximo (`min(aj.guests, svc.cap)`) · L106–114. → fiesta/FiestaL.tsx:15 — ahora es un contador «− n +».
- [x] **¿CUÁNTAS HORAS?** (solo servicio por hora; `QtyStepper`, mín. `s.min`, máx. 12) · L115. → fiesta/FiestaL.tsx:15
- [x] **¿CUÁNTOS? + unidad** (solo servicio por unidad sin medida por invitado) · `QtyStepper` (máx. 2000) · L116. → fiesta/FiestaL.tsx:15
- [x] **Por invitados** (servicio por unidad con `per`) · texto «Para N invitados: X × unidad (1 cada …)» · L117. → fiesta/FiestaL.tsx:15
- [x] **CUÉNTALES · OPCIONAL** (máx. 300) · L119–121. → fiesta/FiestaL.tsx:15
- [x] **Línea fija de la fiesta** («La fecha no es tuya hasta que te la confirmen» vía `LINEA_FIESTA`) · L124. → fiesta/FiestaL.tsx:15
- [x] **Paso 2 · DÍA · OCUPADA NO SE ELIGE** (`DateStrip`, días ocupados o no vendidos desactivados; los días de hoy a `hasta`) · L126–129. → fiesta/FiestaL.tsx:15
- [x] **OTRA FECHA** (input date, mín. mañana, máx. `hasta`) · L130. → fiesta/FiestaL.tsx:15
- [x] **TU FECHA** (tarjeta con libre/ocupada, «Libre el …» / «Ocupada el …» / «Solo se vende …») · L131–132. → fiesta/FiestaL.tsx:15
- [x] **HORA DE INICIO / HORA DE LA VISITA** (`TimeSlots`; las horas tomadas salen de `b.tomadas`) · L131–132 (con `DURA` abajo). → fiesta/FiestaL.tsx:15
- [x] **¿DÓNDE ES LA FIESTA?** (solo si `b.va`: direcciones guardadas, fuera de zona deshabilitadas; salones; «Agregar otra dirección» → `/cuenta/direcciones` o login; zona de millas) · L135–159. → fiesta/FiestaL.tsx:15
- [x] **Paso 3 · Resumen «RESUMEN»** · SERVICIO, FECHA, EVENTO, DÓNDE · L167–173. → fiesta/FiestaL.tsx:15
- [x] **PRECIO** (`ResumenPago`: línea del servicio, total, barra depósito/resto) · **CÓMO SE PAGA** (hoy · depósito; el día del evento; cotiza = «Desde» / «Por escrito») · `data-screen-label="Booking · pago"` · L179–185. → fiesta/FiestaL.tsx:15
- [x] **Tarjeta del depósito** (`Booking · método de pago`) · si no hay sesión → login; sin tarjeta → agregar; con declinada → mensaje · abre `MetodoPago` · L186–187. → fiesta/FiestaL.tsx:15
- [~] **Tu depósito (`SalidasDeposito`, «Booking · tu depósito»)** · cuándo se libera (no puede, otra hora, no contestan 24 h), cancelar hasta fecha límite, arrepentimiento (`arrepentirse`), o se queda el negocio · pie según política · L190–195. → fiesta/FiestaL.tsx:15 — las salidas del depósito van en gris bajo el total.
- [~] **BUENO SABER** (confirmar en 24 h; cancelar gratis hasta N días; «Lo que no está escrito…») · `data-screen-label="Booking · bueno saber"` · L197–204. → fiesta/FiestaL.tsx:15 — sin tarjeta aparte: en gris bajo el total.
- [x] **Recordatorio (switch SMS)** · activado por defecto · L206–209. → fiesta/FiestaL.tsx:15
- [~] **Barra inferior** (`Booking · barra`) · «HOY PAGAS» con depósito · botón «Continuar» / «Enviar solicitud» / «Agregar tarjeta» (si solo falta tarjeta) · falta · L220–226. → fiesta/FiestaL.tsx:15 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · tres bloques, columna derecha de 400 px con resumen, pago, botón · L232–266. → fiesta/FiestaL.tsx:15
- [x] **Hoja de tarjeta** (`MetodoPago`) · guarda la tarjeta nueva en la lista · L287–292. → fiesta/FiestaL.tsx:15
- [x] **3-D Secure** (`useVerificacion`) · el banco pide confirmar → hoja, y al confirmar se reenvía con la misma clave · L268 (aprox.). → fiesta/FiestaL.tsx:15
- [x] **Llave** (`useLlave`, S-65) · antes de enviar · L69. → fiesta/FiestaL.tsx:15
- [~] **Enviar (`pedirFechaAccion`)** · sin sesión → login; ok → `router.replace('/fiesta/{numero}')` (con `?bajo=1` si aplica); declinada → marca la tarjeta; error de precio, regla o fecha → refresca; si la fecha ocupada, vuelve al paso 2 · L65–82. → fiesta/FiestaL.tsx:15 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **«Atrás» del teléfono** · vuelve un paso con `popstate`, sin perder lo escrito · L86. → fiesta/FiestaL.tsx:15
- Estados: visita gratis (`vis`), servicio gratis (`s.gratis`), cotiza (precio por escrito), paquete con día de venta (`s.dias`).

#### fiesta/acciones.ts (15 líneas, leído)
- `pedirFechaAccion(negocio, f)` · exige origen propio y sesión; `pedirFecha` con IP; si ok, `avisarFiestaNueva` (acciones.ts:8–15).

---

### 19. evento-privado/ (Evento privado: pedir evento grande; «APP-NEG-EVENTO-PRIVADO»)

#### evento-privado/page.tsx (19 líneas)
- [-] **Entrada** · sin `paginaEvp` → 404 · `?p=` (personas, 1–3 dígitos) · page.tsx:70–75. — page.tsx

#### evento-privado/PedirEvp.tsx (157 líneas)
- [x] **Paso 1 · ¿QUÉ CELEBRAN?** (chips de ocasión; obligatorio) · L65. → evento-privado/PedirEvpL.tsx:10
- [x] **¿CUÁNTOS SON?** (`IconButton` − / +; entre `minParty` y `capacity`) · L66–72. → evento-privado/PedirEvpL.tsx:10
- [x] **¿DÓNDE LOS SIENTAN?** (radio: áreas del negocio; «todo» si hay `wholeCents` · costo aparte) · L73–78. → evento-privado/PedirEvpL.tsx:10
- [x] **Paso 2 · ¿QUÉ DÍA?** (`DateStrip` de 14 días desde `desde`; «Con N días o más para que preparen la comida») · L81–83. → evento-privado/PedirEvpL.tsx:10
- [x] **OTRA FECHA** (input date, entre `desde` y `hasta`) · L84–86. → evento-privado/PedirEvpL.tsx:10
- [x] **ALMUERZO / CENA** (`TimeSlots`: 11:00–14:00 y 17:30–20:00; obligatorio) · L88–90. → evento-privado/PedirEvpL.tsx:10
- [x] **¿CUÁNTO DURA?** (2, 3 o 4 h) · L91–92. → evento-privado/PedirEvpL.tsx:10
- [x] **Paso 3 · ¿QUÉ VAN A COMER?** (radio: menús del negocio con precio por persona) · L95–100. → evento-privado/PedirEvpL.tsx:10
- [x] **PRESUPUESTO POR PERSONA** (chips de `PRESUPUESTOS`) · L101–102. → evento-privado/PedirEvpL.tsx:10
- [x] **TAMBIÉN NECESITAN** (`AddOnRow`: extras con precio, «Lo cotizan», «Sin cargo») · sale si hay extras · L103–105. → evento-privado/PedirEvpL.tsx:10
- [x] **ALGO MÁS · OPCIONAL** (máx. 300) · L106–108. → evento-privado/PedirEvpL.tsx:10
- [x] **Nota de depósito** («Nada se cobra hasta que aceptes su propuesta…») · L109. → evento-privado/PedirEvpL.tsx:10
- [x] **A nombre de** (sesión: nombre y últimos 4 del teléfono; sin sesión: «Entra para enviarla» / SMS) · L110–112. → evento-privado/PedirEvpL.tsx:10
- [x] **Solicitudes abiertas** (`llenoB`) · sale si `pendientes >= maxPend` (bloquea enviar) · L115. → evento-privado/PedirEvpL.tsx:10
- [~] **Teléfono** · 3 pasos con `StepHeader`, barra fija con resumen corto y botón «Continuar» / «Enviar solicitud» / «Entrar y enviar» · L121–134. Volver del paso 1 → `/n/{id}?tab=rsv`. → evento-privado/PedirEvpL.tsx:10 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · una página, columna de 372 px: negocio (`BusinessRow`), TU EVENTO (resumen), botón de enviar, texto de respuesta («suele responder en N h… si no responde a tiempo, se cancela sola») · L136–154. → evento-privado/PedirEvpL.tsx:10
- [~] **Enviar (`pedirEvpAccion`)** · sin sesión → `/entrar`; ok → `/privado/{numero}`; con llave, `llave.contesto`; si la fecha ya no sirve → vuelve al paso 2 · L41–54 (líneas 46–53). → evento-privado/PedirEvpL.tsx:10 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Llave** (`useLlave`, S-65) · L33, L46. → evento-privado/PedirEvpL.tsx:10
- Errores: `role="alert"` · L114.

#### evento-privado/acciones.ts (15 líneas, leído)
- `pedirEvpAccion(negocio, f)` · exige origen y sesión; `pedirEvp` (sin cobrar); si ok, `avisarEvpNueva` (acciones.ts:50–57).

---

### 20. noche/ (Noche: lista o mesa; «APP-NEG-NOCHE-RESERVA»)

#### noche/page.tsx (25 líneas)
- [-] **Entrada** · sin `?s=` numérico → ficha · `bookingNoche` vacío → 404; `booking` falso → ficha · page.tsx:108–111. — page.tsx
- [-] **Personas (`?p=`)** · 1–2 dígitos; si no, 2 · page.tsx:114. — page.tsx
- [-] **Pago** · solo si el servicio tiene depósito (`b.dep > 0`) y el modo no es `apagado` · page.tsx:113. — page.tsx

#### noche/Reservar.tsx (249 líneas; «Reserva · pago», «Reserva · método de pago», «Reserva · tu depósito», «Reserva · bueno saber», «Reserva · barra»)
- [x] **Tu noche · tarjeta del servicio** · foto, nombre, precio, depósito · Cambiar → ficha · L87–96. → noche/NocheL.tsx:12
- [~] **¿CUÁNTOS VAN?** (botones 1 a máx. — mín(servicio, 20 si lista, 50 si mesa, 10)) · en lista con precio: texto «N en la puerta si llegan antes de la hora de la lista» · L101–105 (archivo: n+0). → noche/NocheL.tsx:12 — ahora es un contador «− n +».
- [~] **OCASIÓN · OPCIONAL** (A bailar, Cumpleaños, Despedida, Celebración) · nota «si es cumpleaños…» · L108–110. → noche/NocheL.tsx:12 — la nota «si es cumpleaños…» ya no sale (quitada en el plan).
- [x] **NOTA · OPCIONAL** (máx. 200) · L112–116. → noche/NocheL.tsx:12
- [x] **Línea fija** (`linea` de la noche) · L117. → noche/NocheL.tsx:12
- [x] **Paso 2 · NOCHE · HOY Y LAS PRÓXIMAS 6** (`DateStrip`; las cerradas o sin mesa desactivadas) · L124–126. → noche/NocheL.tsx:12
- [x] **Tarjeta de la noche** · nombre de la noche («Esta noche» / «Mañana» / «El {día}»), cover o «sin cover», edad mínima; en lista: «La lista vale hasta las …»; en mesa: «Quedan N mesas así» · L127–131. → noche/NocheL.tsx:12
- [x] **¿A QUÉ HORA LLEGAN?** (`TimeSlots` cada 30 min; el cupo sale de reservas reales) · mesa: «La mesa se guarda N minutos después de tu hora» · L131–132. → noche/NocheL.tsx:12
- [x] **Sin horas** · mensaje según el caso: «Ya estás en la lista», «ya no quedan mesas así», «La lista está llena…», «Esa noche no abre» · L134–135. → noche/NocheL.tsx:12
- [x] **Paso 3 · Resumen «RESUMEN · LISTA» / «· RESERVA»** · LISTA/RESERVA, NOCHE, PERSONAS, EN LA PUERTA, EDAD · L152–157. → noche/NocheL.tsx:12
- [x] **Cuenta de la noche** (`Cuenta`, solo mesa, con hora elegida) · L159. → noche/NocheL.tsx:12
- [x] **PRECIO y CÓMO SE PAGA** (`ResumenPago`) · hoy se retiene el depósito (mesa) o «Anotarte no cobra nada» (lista) · L166–171. → noche/NocheL.tsx:12
- [~] **Salidas del depósito** (`SalidasDeposito`) · sin mesa o no contestan (libera); cancelar antes de `corte` o dentro de 15 min tras confirmar; no llegar o sin ID (se queda el local); el local cancela · L178–184. → noche/NocheL.tsx:12 — las salidas del depósito van en gris bajo el total.
- [~] **BUENO SABER** · identificación obligatoria; lista: salir cuando quieras; mesa: cancelar gratis si no hay depósito; tiempos de confirmación · L186–194. → noche/NocheL.tsx:12 — sin tarjeta aparte: en gris bajo el total.
- [x] **Avisos (switch SMS)** · activado por defecto; «si sube el cover te avisamos» · L196–203. → noche/NocheL.tsx:12
- [~] **Barra inferior** (`Reserva · barra`) · «HOY SE RETIENE» / «HOY PAGAS» · botón «Continuar» / «Anotarme» / «Enviar solicitud» / «Agregar tarjeta» · falta · L230–238. → noche/NocheL.tsx:12 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · tres bloques + columna derecha · L247–265. → noche/NocheL.tsx:12
- [x] **Hoja de tarjeta y 3DS** (`MetodoPago`, `useVerificacion`) · L268, L290. → noche/NocheL.tsx:12
- [~] **Enviar (`reservarNocheAccion`)** · sin sesión → login; ok → `/noche/{numero}`; error de precio o tarjeta → refresca o marca; si cambió la hora → paso 1 · L65–81. → noche/NocheL.tsx:12 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Llave** (`useLlave`, S-65) · L44, L69. → noche/NocheL.tsx:12

#### noche/acciones.ts (15 líneas, leído)
- `reservarNocheAccion(negocio, f)` · exige origen y sesión; `reservarNoche` con depósito retenido; si ok, `avisarNocheNueva` (acciones.ts:84–91).

---

### 21. viaje/ (Viaje: asiento, vehículo, caja y mudanza; «APP-NEG-TRANS-RESERVA»)

#### viaje/page.tsx (24 líneas)
- [-] **Entrada** · sin `?s=` numérico → ficha · `bookingViaje` vacío → 404; `booking` falso (sin licencia válida) → ficha · page.tsx:32–35. — page.tsx
- [-] **Pago** · si el modo no es `apagado` · page.tsx:36–37. — page.tsx

#### viaje/ViajeBooking.tsx (298 líneas)
- [x] **Tu viaje · tarjeta del servicio** · precio (por persona, por caja, por cotizar, niño) · Cambiar → ficha · L127–131 (sin cambio de línea: sed 1–150 directo). → viaje/ViajeL.tsx:15
- [x] **¿CUÁNTOS VIAJAN?** (asiento: Adultos y Niños con `QtyStepper`, máx. 14; vehículo privado: Personas (máx. `s.pax`); caja: Cajas 1–4) · L132–147. → viaje/ViajeL.tsx:15
- [x] **Asiento de niño** (switch; solo si la salida lo ofrece y hay niños) · «Sin costo» · L136–140. → viaje/ViajeL.tsx:15
- [x] **MALETAS** (incluidas por persona; «Maletas extra» con `QtyStepper`, máx. 6, pagadas ahora) · L141–144. → viaje/ViajeL.tsx:15
- [x] **Fotos (solo mudanza `cot`)** · 1–6, «Subir foto» · L149–156 (lectura 150–157). → viaje/ViajeL.tsx:15
- [x] **¿DÓNDE TE RECOGEN? / ¿DE DÓNDE SALE LA MUDANZA? / ¿DÓNDE RECOGEN LA CAJA?** (radio de direcciones guardadas; fuera de zona deshabilitada; «Agregar otra dirección» → `/cuenta/direcciones` con borrador en `sessionStorage`) · L158–167. → viaje/ViajeL.tsx:15
- [x] **DESTINATARIO (solo caja)** · nombre (máx. 80), teléfono (máx. 24), provincia o ciudad (máx. 60), dirección (máx. 200), referencia opcional (máx. 120) · switch «No lleva nada de lo que no se puede mandar» (obligatorio) · `data-screen-label="Envío · destinatario"` · L170–181. → viaje/ViajeL.tsx:15
- [x] **¿A DÓNDE VA? (solo mudanza)** · texto (máx. 200) · L183–185. → viaje/ViajeL.tsx:15
- [x] **NOTA · OPCIONAL** (máx. 200) · L186–189. → viaje/ViajeL.tsx:15
- [x] **Avisos** (`data-avisos-viaje`: siempre se avisa, sin interruptor) · L229–240 (lectura 90–92 con offset). → viaje/ViajeL.tsx:15
- [x] **Paso 2 · DÍA** (14 días; hoy primero) · L191. **SALIDA / HORA DE RECOGIDA** (`TimeSlots`; salidas sin asientos suficientes tomadas; «Quedan N asientos · sale de …») · L192–199. → viaje/ViajeL.tsx:15
- [x] **Paso 3 · Resumen «TU VIAJE»** · SERVICIO, CUÁNDO, PASAJEROS / CAJAS / FOTOS, SALE DE, RECOGIDA, NEGOCIO · L217–224. → viaje/ViajeL.tsx:15
- [x] **PRECIO CERRADO y CÓMO SE PAGA** (`ResumenPago`) · con tarjeta: se retiene hoy y se cobra al confirmar; mudanza: «Hoy $0» y precio cerrado al aceptar; sin tarjeta: se paga al negocio · L225–236. → viaje/ViajeL.tsx:15
- [~] **Tu dinero (`SalidasDeposito`)** · no confirma (devuelve), cancelar 24 h antes o más (devuelve), menos de 24 h (se cobra la mitad), la salida no sale · L237–243. → viaje/ViajeL.tsx:15 — las salidas del depósito van en gris bajo el total.
- [~] **Barra inferior** (`Reserva · barra`) · «HOY PAGAS» / «SE RETIENE» / «PRECIO CERRADO» · botón «Continuar» / «Reservar» / «Pedir precio cerrado» / «Enviar» · falta · L250–258. → viaje/ViajeL.tsx:15 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · tres bloques, columna derecha con resumen, pago y botón · L262–283. → viaje/ViajeL.tsx:15
- [x] **Hoja de tarjeta y 3DS** · L285–299. → viaje/ViajeL.tsx:15
- [x] **Llave** (`useLlave`, S-65) · L22, L92. → viaje/ViajeL.tsx:15
- [~] **Enviar (`reservarViajeAccion`)** · sin sesión → login; ok → `/viaje/{numero}`; si cambió la salida → paso 2; precio → refresca; tarjeta → marca · L88–105. → viaje/ViajeL.tsx:15 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.

#### viaje/acciones.ts (15 líneas, leído)
- `reservarViajeAccion(negocio, f)` · exige origen y sesión; `reservarViaje` (retiene antes de guardar); si ok, `avisarViajeNuevo` (acciones.ts:8–15).

---

### 22. inscribirme/ (Educación, niños y deporte: inscripción y lista de espera; «APP-NEG-EDU-INSCRIPCION»)

#### inscribirme/page.tsx (26 líneas)
- [-] **Entrada** · sin `?svc=` numérico → ficha · `bookingInsc` vacío → 404 · `llama`/gratis (sin ser fe) o `noRecibe` → ficha; `cerrado` → ficha · page.tsx:84–88. — page.tsx
- [-] **Grupo o banda de la lista de espera** (`?grupo=`, `?banda=`) · formato numérico, si no, ninguno · page.tsx:91. — page.tsx
- [-] **Pago** · si el modo no es `apagado` y hay matrícula (`b.mat > 0`) · page.tsx:89–90. — page.tsx

#### inscribirme/Inscribirme.tsx (316 líneas; «Inscripción · pago», «· método de pago», «· tu matrícula», «· plan de pagos», «· bueno saber», «· barra»; `data-insc-error`)
- [x] **Tarjeta del servicio** · nombre, precio, matrícula del curso, semanas · Cambiar → ficha · L107–116 (lectura: n+0). → inscribirme/InscribirmeL.tsx:20
- [x] **¿PARA QUIÉN ES?** (chips: Para mí, Para mi hijo o hija, Para otra persona; solo si hay más de uno) · L121–123. → inscribirme/InscribirmeL.tsx:20
- [x] **Datos del niño** (si «hijo»): nombre de pila (máx. 30, solo letras), **Edad** (0–17, selecciona banda por edad) o **Grado** (lista `GRADOS`; elegir uno borra el otro), **Escuela** (solo si `b.escuela`, máx. 60), checkbox **«Soy su mamá, papá o tutor legal»** (obligatorio) · texto «No pedimos fecha de nacimiento, fotos, acta ni vacunas…» · L124–139. → inscribirme/InscribirmeL.tsx:20
- [x] **TU NIVEL** (chips: Desde cero, Sé algo, Intermedio; si el servicio tiene nivel) · L140–143. → inscribirme/InscribirmeL.tsx:20
- [x] **NOMBRE DEL EQUIPO** (máx. 40, si el servicio es de equipo) · L144. → inscribirme/InscribirmeL.tsx:20
- [x] **NOTA · OPCIONAL** (máx. 200) · datos médicos: no escribir; si es «otro», texto de cifrado y días de borrado · L145–150. → inscribirme/InscribirmeL.tsx:20
- [x] **Línea fija** (`linea`: de educación, deporte o fe) · L151. → inscribirme/InscribirmeL.tsx:20
- [x] **Paso 2 · Fecha (iglesias con `b.fecha`)** · «FECHA QUE TE GUSTARÍA» (14 primeras; «Más fechas» muestra hasta 59) + «FRANJA» (`FRANJAS`) + texto «La oficina te confirma…» · L5–11 del bloque (líneas 160+n). → inscribirme/InscribirmeL.tsx:20
- [x] **Paso 2 · Edad · cupos (bandas, `usaBanda`)** · opciones con su precio; «QUEDA N» / «LLENO» / «TU CUPO» · L12–14. → inscribirme/InscribirmeL.tsx:20
- [~] **Paso 2 · Grupos (`necesitaGrupo`)** · opciones con etiqueta, «EMPIEZA … · TERMINA …» o «YA EMPEZÓ · TE UNES AHORA»; los llenos desactivados · L15–19. → inscribirme/InscribirmeL.tsx:20 — un grupo lleno se puede escoger y el botón pasa a «Lista de espera».
- [x] **Sin grupo o sin fecha** · texto «Empiezas cuando el lugar te confirme…» / «Todavía no hay grupos con fecha» · L20. → inscribirme/InscribirmeL.tsx:20
- [x] **Lista de espera (`sinCupo`)** · «No hay cupo ahora. Si se abre uno, te lo ofrecemos y te lo guardan N horas» o «Estás en la lista… hay N antes que tú» / «Te ofrecieron un cupo: tómalo antes de que venza» · botón «Anotarme en la lista de espera» (`esperaAccion`) · L21–24. → inscribirme/InscribirmeL.tsx:20
- [x] **Paso 3 · Resumen «RESUMEN»** · INSCRIPCIÓN/LUGAR TUYO, FECHA, GRUPO/EDAD, PARA, NIVEL, EQUIPO, PRECIO, TE LLEVAS (certificado), CONTRATO, CUOTA DE INSCRIPCIÓN, PRIMERA CLASE · L30–38. → inscribirme/InscribirmeL.tsx:20
- [x] **Texto de «En el lugar»** (lo que se paga en la escuela, con plan o sin plan) · L45–47. → inscribirme/InscribirmeL.tsx:20
- [x] **Pago (`ResumenPago`)** · matrícula retenida hoy (se descuenta del total); «En el lugar» · L48–57. → inscribirme/InscribirmeL.tsx:20
- [x] **Tarjeta de la matrícula** · L54–56. → inscribirme/InscribirmeL.tsx:20
- [~] **Tu matrícula (`SalidasDeposito`)** · no hay cupo o no contestan (libera); te proponen otro grupo (libera); cancelar antes de empezar (devuelve); cancelar después de empezar (se queda la escuela); el grupo no abre (devuelve) · L59–64. → inscribirme/InscribirmeL.tsx:20 — las salidas del depósito van en gris bajo el total.
- [x] **Plan de pagos** (solo curso con `plan` y grupo elegido) · switch «Pagar el resto en N pagos sin intereses» · al activar aparecen las cuotas con fechas y checkbox «Acepto este plan por escrito» (obligatorio) · L67–81. → inscribirme/InscribirmeL.tsx:20
- [~] **BUENO SABER** · lo que va aparte, cancelar gratis antes de empezar, contrato de la membresía, identificación el primer día · L82–91. → inscribirme/InscribirmeL.tsx:20 — sin tarjeta aparte: en gris bajo el total.
- [x] **Avisos (switch SMS)** · activado por defecto · L92–100. → inscribirme/InscribirmeL.tsx:20
- [x] **Error** (`data-insc-error`) · `role="alert"` · L100. → inscribirme/InscribirmeL.tsx:20
- [x] **Aviso de tope** (`b.tope`) · «ya recibió las solicitudes de este mes en la app: llama a la oficina» (bloquea enviar) · L112. → inscribirme/InscribirmeL.tsx:20
- [~] **Barra inferior** (`Inscripción · barra`) · «HOY PAGAS» con matrícula · «TOTAL …» · botón «Continuar» / «Enviar solicitud» / «Agregar tarjeta» · falta · L115–121. → inscribirme/InscribirmeL.tsx:20 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Escritorio** · tres bloques (Para quién, Grupo, Antes de enviar) + columna derecha · L123–145. → inscribirme/InscribirmeL.tsx:20
- [x] **Hoja de tarjeta y 3DS** · L146–153. → inscribirme/InscribirmeL.tsx:20
- [x] **Llave** (`useLlave`, S-65) · L51, L81. → inscribirme/InscribirmeL.tsx:20
- [~] **Enviar (`inscribirmeAccion`)** · sin sesión → login; ok → `/insc/{numero}`; error de precio → refresca y el plan se vuelve a aceptar; tarjeta → marca; si cambió el grupo → paso 2 · L72–91. → inscribirme/InscribirmeL.tsx:20 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Anotarme en la lista de espera (`esperaAccion`)** · sin sesión → login; ok → marca «anotado» · L92–100. → inscribirme/InscribirmeL.tsx:20

#### inscribirme/acciones.ts (28 líneas, leído)
- `inscribirmeAccion(negocio, f)` · origen y sesión; `inscribirme` (retiene matrícula antes de guardar); `avisarInscNueva` si ok (acciones.ts:48–55).
- `esperaAccion(negocio, svc, grupo, banda)` · sesión; `anotarmeEspera` (acciones.ts:56–61).
- `salirEsperaAccion(id)` · sesión; `salirEspera` (acciones.ts:62–67). Sin botón visible en esta pantalla (se llama desde la lista de espera).

---

### Resumen de la lista
- Líneas totales del archivo: 1165 aprox. (ver `wc -l` del archivo).
- Vistas con lógica mezclada y sin hook aparte: Booking (cita), Visita, CambiarHora, VisitaGarantia, Presupuestos, PresupuestosAuto, Tramite, Turno, Booking fiesta, PedirEvp, Reservar noche, ViajeBooking, Inscribirme, Detalles (reservar), Consulta (salud), PreEstimado.
- No confirmado: la línea exacta de cada función en `cita/Booking.tsx`, `visita/Visita.tsx`, `reservar/Detalles.tsx` y `consulta/Consulta.tsx` (se leyeron antes y se citaron por sección); `Visitas.tsx` y `QueTraer.tsx` (importados por Salud y Consulta, fuera de la lista).

## Venta: comida, tiendas, mercado, mayoreo, puestos, autos, casas y renta


### 0. Ganchos exportados (qué devuelven)

- **useMenu** (`MenuCliente.tsx:125`, args `m, es, {onPay, sesion}`). Devuelve: `abrir(id,desk)`, `m`, `es`, `E2`, `est`, `canOrd`, `listo`, `sesion`, `onSubiendo`, `cart`, `busca` (BuscaMn o null), `pop`, `cats` ({k,title,note,items}), `caidos` ({t,onCerrar}), `chips`, `sh` (hoja del plato o null), `lines`, `has`, `empty`, `count`, `countL`, `countCaps`, `sub`, `tax`, `total`, `totalC`, `modo`, `dl`, `fee`, `ENT`, `hayEnc`, `encargos`, `modes` ({k,l,icon,on,onClick}), `taxL`, `etaCaps`, `etaL`, `listoA`, `cta`, `onPay`, `cartOpen`, `openCart`, `closeCart`, `toast`, `onUndo`, `ask` (preguntas), `closeAsk`, `noAsk`, `toggleNoAsk`, `tiles` (hasta 4), `lbl` (textos fijos). Funciones internas que expone: `sh.onAdd/onInc/onDec/onNote/onSave/onClose`, `sh.groups[].onToggle`, `lines[].onEdit/onInc/onDec`, `cats[].items[]` (onOpen, onDesk, onPlus, onPlusD, onMinus, onMinusD, onExp, onEnter, onLeave), `ask.rows[].onAdd/onMinus/onPlus`, `ask.onCustom`.
- **useRsv** (`Reservar.tsx:30`, args `r, es, sesion, editar, inicial`). Devuelve: `r`, `es`, `E2`, `P(n)`, `p`, `i`, `a`, `sel`, `big`, `dia`, `grupos`, `hasSlots`, `siguientes`, `cargando`, `error`, `ocupado`, `mine`, `pol`, `setP`, `setI`, `setA`, `setSel`, `continuar`, `areaL`, `editando`, `onEditCancel`, `onEvp`, `editConf`, `qp`, `setQp`, `Q`, `barLabel`, `barSub`, `barCta`, `railNote`, `sub`.
- **useMerc** (`Mercado.tsx:51`, args `mp, es, sesion, tope`). Devuelve: `may` (useMay), `mp`, `es`, `E2`, `nm`, `h`, `ord`, `secs`, `guardado`, `guardar`, `avisoG`, `notes`, `riel`, `precio(p)` ({l,s}), `antes(p)`, `meta(p)`, `pod(p)`, `tot` ({est,lb,n}), `mio`, `hoja`, `aviso`, `abrir(id,e)`, `cerrar`, `agregar(p,x)`, `quitar(item)`, `verPedido`, `llegar`, `llamar`, `linea`, `otroMercado`, `top`, `total`, `pop`.
- **useMay** (`Mayoreo.tsx:45`, args `cat, es`). Devuelve: `cat`, `es`, `lines`, `C` ({L,son,sub,n}), `hoja`, `abrir(id)`, `cerrar()`, `cambiar(p,±1)`, `agregar(l)`, `ordenar()`.
- **useInm** (`Inmueble.tsx:39`, args `ip, es, pro, acc, tope`). Devuelve: `ip`, `es`, `E2`, `nm`, `pro`, `secs`, `notes`, `desde`, `linea`, `tabL`, `top`, `hoja`, `cta` ({l,icon,go}), `llamarC`, `acc`, `sub`, `td`, `hayProps`, `abrir(id,ev)`, `cerrar()`, `primeros`, `total`, `itemP(p)`, `itemS(s)`, `cuartos(p)`, `pideS(s)`, `pedirHref(id)`.
- **useDealer** (`Dealer.tsx:28`, args `ap, es, pro, acc, tope`). Devuelve: `ap`, `es`, `E2`, `nm`, `pro`, `secs`, `notes`, `desde`, `linea`, `tabL`, `top`, `top2`, `hoja`, `cta`, `llamarC`, `acc`, `sub`, `td`, `abrir(id,ev)`, `cerrar()`, `primeros`, `total`, `itemC(x)`, `itemS(s)`, `pide`, `pedirHref(id)`.
- Hooks sin gancho (vistas con su estado dentro): `TiendaTab`, `CamionPieza`, `PuestosFicha`, `CuotaCasa`, `Apartar`, `Rentar`, `Plan`, `Pieza`, `Visita`, `PedidoMercado`, `PedidoMayoreo`.

### 1. MenuCliente.tsx (menú, carrito, hoja del plato)

Ruta del archivo: `/home/user/tolatino/apps/web/app/(app)/n/[id]/MenuCliente.tsx`. Montado desde `Ficha.tsx:88` (ficha vieja) y `FichaNueva.tsx:118`.

#### Resumen (MenuResumen, L668)
- [x] **Resumen · menú (móvil)** · si `tiles` tiene platos (hasta 4, no agotados); sin platos no sale nada · grid de 2 columnas con MenuTile; tocar la tarjeta abre la hoja (`onOpen`) o suma (`onPlus`) · MenuCliente.tsx:668-687 → PestMenu.tsx:51
- [x] **Resumen desktop · menú** · igual, en grid de 188 px · `onOpen`/`onPlusD` de escritorio · :671, :676 → PestMenu.tsx:51
- [x] **Ver el menú** · solo en ficha Pro (`f.pro`) y si hay `onAll` · cambia a la pestaña Menú (`setTab("menu")`) · :674; Ficha.tsx:604-605 → PestMenu.tsx:51
- [x] **Tarjeta + en Resumen** · plato sin opciones y no agotado · agrega 1 directo al carrito (`quick`) · :250-260 → PestMenu.tsx:51

#### Pestaña Menú móvil (MenuMovil, L533 · «Ficha · menú», `lg:hidden`)
Sale solo con `tab === "menu" && mn` (Ficha.tsx:502).
- [x] **Aviso de cerrado** · `est.closed` · muestra `closedT`/`closedS`; si hay encargos, «Los encargos sí se pueden pedir» (`data-encargos-abiertos`) · un aviso, sin acción · :504-516 → PestMenu.tsx:101
- [x] **Pedido caído** · al cargar, si el carrito guardado trae platos que ya no encajan (`limpiar`) · role=status con los nombres; botón cerrar (`onCerrar`) borra el aviso y guarda el carrito · :519-528 → PestMenu.tsx:101
- [x] **Modo Delivery / Recoger (tablist)** · `canOrd` y sin encargo en el carrito · tocar cambia el modo (`setModoG` + `guardarModo`, localStorage `tl-modo-v1`) · :474-485 → PestMenu.tsx:79
- [x] **Por encargo: cómo se entrega** · `hayEnc` y `encargos.entrega` · texto «al pagar eliges el día y si lo recoges o te lo llevan» (`data-encargo-como`) · :489 → PestMenu.tsx:101
- [x] **Solo para recoger (por encargo)** · `hayEnc` sin entrega · `SoloRecoger` (`data-solo-recoger`) · :495-502 → PestMenu.tsx:83
- [x] **Línea de llegada (etaCaps)** · `canOrd` · texto «Listo a las / Llega entre / Abre a las / Para el [día] / Recoges en su parada / Por encargo», según estado · :392-395, :490 → PestMenu.tsx:101
- [x] **Buscar en el menú** · `busca` (solo si el menú tiene 6 o más platos) · ver BuscaMenu.tsx → PestMenu.tsx:101
- [x] **Chips de categoría (sticky)** · `data-mchips` · «Populares» (si hay `pop` y no hay búsqueda) + cada sección; tocar baja a la sección (`jump`, scroll suave, `saltando` 900 ms) · :541-543, :298-307 → PestMenu.tsx:109
- [x] **Lo más pedido (tira)** · `pop` no vacío y sin búsqueda · MenuTile en tira horizontal (`data-pieza="tira-populares"`) · :544-553 → PestMenu.tsx:114
- [x] **Secciones y platos** · cada sección con platos visibles (tras búsqueda) · MenuItemRow por plato (ver «Etiquetas» y «Estados del plato») · :554-567 → PestMenu.tsx:101
- [x] **Resaltado de categoría al bajar** · al hacer scroll se enciende la sección visible (`setCat`) y la tira se centra (350 ms) · sin acción de servidor · :161-203 → PestMenu.tsx:101

#### Pestaña Menú desktop (MenuDesk, L622 · «Ficha · menú · desktop», `hidden lg:block`)
- [~] **Índice izquierdo de categorías** · siempre que haya chips · tocar baja a `d-<k>` (`onDesk`) · :628-633 → Sin índice a la izquierda: en computadora las categorías son chips arriba (PestMenu.tsx).
- [x] **Lo más pedido (desk)** · `pop` no vacío · grid de MenuTile (`d-pop`) · :636-643 → PestMenu.tsx:101
- [x] **Secciones desk** · grid auto-fill 280 px, MenuItemRow `card` · `onDesk`/`onPlusD`/`onMinusD` · :644-659 → PestMenu.tsx:101
- [-] **Pedido en columna (desk)** · solo si `unaColumna` (no es la ficha de dos columnas) · PedidoTarjeta debajo · :660 → Maquetación de la ficha vieja (una columna).

#### Etiquetas por plato (tagsOf, L267-277)
- [x] **SOLO RECOGER / SOLO DELIVERY** · hay más de un modo y el plato no sale en los dos · neutral · :268 → PestMenu.tsx:19
- [x] **Etiquetas de encargo** · plato por encargo · «POR ENCARGO · N días», paquete, mínimo · :269 (`etiquetasEncargo`, encargo.tsx) → PestMenu.tsx:19
- [x] **AGOTADO HOY** · `ago` · danger · :270 → PestMenu.tsx:19
- [x] **NO SE PUEDE PEDIR AHORA / SOLO EN EL LOCAL** · `sinCobro` / `nosell` · :271 → PestMenu.tsx:19
- [x] **21+** · `edad > 0` y no `nosell` · ink · :272 → PestMenu.tsx:19
- [x] **QUEDAN n** · `left` ≤ `est.low` (o 3) y mayor que 0 · danger · :273 → PestMenu.tsx:19
- [x] **POPULAR** · el plato está en `m.pop` · :274 → PestMenu.tsx:19
- [x] **Horario (hrsL)** y **TARDA n MIN** (`extra`) · :275-276 → PestMenu.tsx:19

#### Estados del plato (offOf / noSePide, L221-224)
- [x] **Atenuado y motivo** · `offOf` (no pedible ahora, otro modo, agotado, fuera de horario) · el plato sigue abriendo su hoja; el botón dice: «Agotado hoy», «No se puede pedir ahora», «Solo en el local», «Fuera de su horario», «Solo para recoger», «Solo con entrega», «Sin pedidos en línea» (`closedT`) · :221-224, :251 → PestMenu.tsx:101
- [x] **Cupo máximo** · `capOf` (min de `left` y `maxQ`, tope 99) · al pasar del cupo: aviso «Máximo N por pedido» o «Solo quedan N» (toast) · :232-234, :367, :413 → PestMenu.tsx:101

#### Acciones + y − en la tarjeta (quick / minus, L250-266)
- [x] **+ (quick)** · plato sin opciones y no encargo · agrega 1 y muestra «Agregado: X» (toast) · :255 → PestMenu.tsx:101
- [x] **+ con opciones y ya en el pedido** · `noAsk` apagado · abre la pregunta «Otra igual o con cambios» · :259 → PestMenu.tsx:101
- [x] **+ con `noAsk` activo** · agrega una igual sin preguntar · toast «Otra igual · N en tu pedido» · :258 → PestMenu.tsx:101
- [x] **+ de encargo o personalizable** · abre la hoja (su mínimo y campos) · :254 → PestMenu.tsx:101
- [x] **− (minus)** · si queda 1 (o llega al mínimo de encargo) · quita la línea con «Deshacer» (toast 4 s) · :263 → PestMenu.tsx:101
- [x] **− con varias líneas del mismo plato** · abre la pregunta «¿Cuál quitas?» · :264 → PestMenu.tsx:101
- [x] **− normal** · resta 1 de la única línea · :265 → PestMenu.tsx:101

#### Hoja del plato (Plato, L690 · móvil «Menú · plato y opciones» `lg:hidden`; desk «Menú · plato · desktop»)
Sale si `sh` (el plato abierto para agregar o editar). Abre desde `open`/`quick` o desde la vuelta del pago (`tomarAbrir`).
- [x] **Galería o foto** · `fotos` (FotosPlato) o `img` · :696-697 → PestMenu.tsx:140
- [x] **Cerrar (X)** · cierra la hoja; si editaba una línea del carrito, vuelve al carrito · :699, :370 → PestMenu.tsx:130
- [x] **Nombre, precio, etiquetas** · `precioDe` (por docena o por persona si es porción) · :702-706 → PestMenu.tsx:130
- [x] **Descripción** · `desc` · :707 → PestMenu.tsx:130
- [x] **Lleva / dieta** · lo que el negocio marcó («Lleva o es», dieta, contiene sugerido) · Lleva.tsx · :708 → PestMenu.tsx:143
- [x] **Aviso de personalización** · `isCustom` · «Empezamos con lo de la anterior…» · :709-714 → PestMenu.tsx:130
- [x] **Tiempo de preparación** · plato sin encargo con `extra` · «Se hace al momento: tarda unos N minutos» · :715 → PestMenu.tsx:130
- [x] **Vuelve a personalizarlo** · `enc.otraVez` (vino de «Volver a pedir») · `data-personaliza-otra` · :716 → PestMenu.tsx:130
- [x] **Nota de encargo** · plato por encargo · «Se hace por encargo: pídelo N días antes…» (`data-nota-encargo`) · :717, :341 → PestMenu.tsx:130
- [x] **Grupos de opciones** · `groups` (OptionGroup) · «ELIGE 1» / «ELIGE HASTA n» / «OPCIONAL · HASTA n»; agotadas (deshabilitadas, «· agotada»); precio «+$» · `onToggle` · :718-722, :349-363 → PestMenu.tsx:130
- [x] **Campos de encargo (personalizar)** · plato con `encargo.campos` · CamposEncargo (texto con tope o foto de referencia); error bajo el campo (`data-campo`) · encargo.tsx:26 · :723 → PestMenu.tsx:130
- [x] **Instrucciones para la cocina** · textarea de 200 · `onNote` · :724-728 → PestMenu.tsx:130
- [x] **Guardar plato (corazón)** · sin sesión: a entrar y de vuelta a `/n/{id}?tab=menu&plato=` · guarda con `useGuardados` (acción del servidor) y muestra aviso · :735, :369 → PestMenu.tsx:136
- [x] **Cantidad (QtyStepper)** · oculto si `no` (no se puede pedir) · mínimo de encargo y tope · `onDec`/`onInc` · :736, :367-368 → PestMenu.tsx:130
- [x] **Botón principal («Agregar · $X»)** · sin grupos obligatorios pendientes · valida campos de encargo (scroll a `data-campo`), edita la línea (`edit`) o agrega (`push`); toast «Agregado…», «Otra con cambios…», «Plato actualizado» · texto según estado: «Elige: opción», «Elige N opciones», «Guardar cambios · $X», motivo de no pedir (`data-no-se-pide`) · :737, :315-335, :364-366 → PestMenu.tsx:130

#### Preguntas (Pregunta, L757)
Sale si `ask` (tocar + con platos ya en el pedido, o − con varias líneas). Dos variantes: «Menú · otra igual o con cambios» y «Menú · cuál quitas» (`· desktop` en computadora).
- [x] **Otra igual (una fila por línea)** · `kind: again` · «LA ÚLTIMA · …» / «IGUAL A LA ANTERIOR · TIENES n» · cada fila suma una igual (`onAdd`) · :773-781 → PestMenu.tsx:162
- [x] **Otra, con cambios** · `kind: again` · abre la hoja con la última configuración · `onCustom` · :782-789 → PestMenu.tsx:162
- [x] **Repetir sin preguntar** · checkbox (`toggleNoAsk`) · solo cambia el estado del menú (no se guarda) · :790-795 → PestMenu.tsx:162
- [x] **¿Cuál quitas?** · `kind: which` · filas con QtyStepper (`onMinus`/`onPlus`) · «Listo» cierra · :798-811 → PestMenu.tsx:162
- [x] **Cerrar** · `closeAsk` · :772, :810 → PestMenu.tsx:162

#### Carrito / «Tu pedido» móvil (Carrito, L831 · «Menú · tu pedido» `lg:hidden`)
Sale si `cartOpen`. En computadora el carrito es PedidoTarjeta.
- [x] **Vacío** · sin líneas · «Tu pedido está vacío» / «Agrega platos del menú» · :846 → PestMenu.tsx:228
- [x] **Modo y cuándo** · `canOrd` · Modo (card) · :845 → PestMenu.tsx:228
- [x] **Líneas (CartLine)** · cada línea: foto, nombre, resumen de opciones, nota, precio · Editar (`onEdit`: abre la hoja con esa línea), + (`onInc`, tope), − (`onDec`; bajo mínimo de encargo quita con Deshacer) · :849-851, :375-387 → PestMenu.tsx:185
- [x] **Envío gratis (barra)** · `ENT.hasFree` · texto de envío gratis o cuánto falta; barra de progreso · EnvioGratis :599-607 → PestMenu.tsx:185
- [x] **Totales** · Subtotal, Envío (si delivery), Impuestos (% si es uno solo), Total · :608-619 → PestMenu.tsx:185
- [x] **Aviso de pago** · `payNote` (tarjeta, en efectivo, por encargo, alcohol) · :855 → PestMenu.tsx:228
- [x] **Botón «Ir a pagar · $X» / «Agrega platos para pedir»** · `cta`; bloquea si `ENT.blk` (mínimo de delivery, zona, tasa de otro negocio, o encargo corto) y muestra el motivo · `onPay` → `opts.onPay` (Ficha.tsx: `pagar`) · :860, :453-454 → PestMenu.tsx:228

#### Carrito / «Tu pedido» computadora (PedidoTarjeta, L573 · «Ficha · menú · tu pedido»)
- [x] **Tarjeta de pedido (desk, columna derecha)** · Ficha.tsx:505 (aside desde 1100 px) y `unaColumna` · cabecera «Tu pedido» + conteo, Modo, líneas, EnvioGratis, Totales, botón cta (deshabilitado si vacío), payNote · :575-595 → PestMenu.tsx:203
- [x] **Vacío en la tarjeta** · sin líneas · «Agrega platos del menú.» · :581 → PestMenu.tsx:203

#### Barra de abajo (MenuCapas, L867)
- [x] **Barra del pedido (móvil)** · «Ficha · barra del pedido», fijada abajo · sale si `has` y no `cartOpen` y no hay hoja · countL, etaCaps, total; tocar abre el carrito · :871-875 → PestMenu.tsx:216
- [x] **Aviso flotante (toast)** · `toast` (role=status) · mensaje; «Deshacer» si trae `undo` (restaura el carrito) · :876-882, :456 → PestMenu.tsx:216

#### Aviso de pedido caído y estados de carga
- [x] **Carga del carrito** · al montar, lee localStorage (`tl-carrito-v1`, 24 h por negocio) y limpia lo que ya no encaja · `listo` · :155, :88-94 → ../MenuCliente.tsx:22
- [x] **Sin menú** · `m` nulo · el hook devuelve null · :207 → ../MenuCliente.tsx:22

#### Funciones y constantes exportadas (sin JSX)
- [x] **carritoGuardado / guardarCarrito** · carrito en el teléfono (localStorage `tl-carrito-v1`, 24 h) · :41-52 → ../MenuCliente.tsx:41
- [x] **modoGuardado / guardarModo / modoDe** · Delivery o Recoger por negocio (`tl-modo-v1`) · :56-63 → ../MenuCliente.tsx:41
- [x] **entrega(m, lines, modo, es)** · envío, mínimo, zona, platos de un solo modo, texto de envío gratis · :65-85 → ../MenuCliente.tsx:41
- [x] **limpiar(m, lines)** · quita líneas que ya no encajan con el menú de hoy · :88-94 → ../MenuCliente.tsx:41
- [x] **calc(m, lines)** · subtotal, impuestos por grupo (alcohol aparte), cargo extra, % de impuesto (solo para mostrar; el servidor decide) · :97-114 → ../MenuCliente.tsx:41
- [x] **resumenCampos(es, campos, c)** · «“texto” · con foto» de una línea personalizada · :117-120 → ../MenuCliente.tsx:41

#### Piezas de presentación sueltas
- [x] **Modos (tablist)** · dos o más modos · :474-485 → PestMenu.tsx:79
- [x] **SoloRecoger** · :495-502 → PestMenu.tsx:101
- [x] **Cerrado** · `est.closed` · :504-516 → PestMenu.tsx:101
- [x] **Caidos** · :519-528 → PestMenu.tsx:101
- [x] **EnvioGratis** · :599-607 → PestMenu.tsx:101
- [x] **Totales** · :608-619 → PestMenu.tsx:101

### 2. BuscaMenu.tsx (caja de búsqueda del menú)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/BuscaMenu.tsx`. Monta desde `MenuCliente.tsx:539` (móvil) y `:635` (desk). Sin gancho: recibe `b` (BuscaMn) del hook useMenu.

- [x] **Caja «Busca en el menú»** · `busca` no nulo (menú de 6 o más platos) · escribe en `q` (máx. 60 caracteres); el filtro lo hace `buscaMenu` en `useMenu` (`MenuCliente.tsx:293`) · :9-19 → PestMenu.tsx:67
- [x] **Borrar (X)** · hay texto · vacía `q` · :19 → PestMenu.tsx:67
- [x] **Filtros de dieta (chips)** · solo los filtros que cumple algún plato de ESTE menú (`ofrece`) · `data-dieta` · alterna el filtro · :21-25, MenuCliente.tsx:295-296 → PestMenu.tsx:70
- [x] **Nota de filtro** · hay filtros activos · «Solo sale lo que el negocio declaró. Si tienes una alergia, pregúntale antes de pedir.» (`data-dieta-nota`) · :26 → PestMenu.tsx:71
- [x] **Conteo para lectores** · `n` (platos que coinciden) · role=status, solo lectores · :27 → PestMenu.tsx:67
- [x] **Nada coincide** · `n === 0` · «Nada de este menú coincide» + «Ver el menú entero» (limpia `q` y filtros) · `data-busca-nada` · :28-33 → PestMenu.tsx:73
- Diferencias: la misma caja en móvil y en desk; en desk va con margen inferior (`mb-6`).

### 3. Reservar.tsx (mesa: pestaña, riel, barra)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Reservar.tsx`. Montado desde `Ficha.tsx:569-570` (pestaña `rsv`, desk y móvil), `Ficha.tsx:599/724` (RsvRapida), `Ficha.tsx:759` (barra). FichaNueva: `:556, :615, :623, :709`.

#### Gancho useRsv (L30)
Ver sección 0. Acciones de servidor (`acciones-reserva.ts`): `horasMesa` (horas libres por grupo, al cambiar personas, día o área), `rapidoMesa` (horas rápidas para «Más horarios»), `retenerMesa` (retiene la mesa 5 min al continuar).

#### Pestaña (RsvTab, L135 · «Ficha · reservaciones» móvil / «· desktop»)
- [x] **Mi reservación** · `mine` (hay una reservación viva y no se está cambiando) · tarjeta con etiqueta PENDIENTE / TE PROPONEN UN CAMBIO / CONFIRMADA y tocar → `/reserva/{numero}` · :107-120, :143 → PestMesa.tsx:22
- [x] **Cambiando tu reservación (aviso)** · `editando` · «Tu hora actual está marcada; elige la nueva…»; «Cancelar cambio» → `/reserva/{editar}` (`onEditCancel`) · :145-151 → PestMesa.tsx:22
- [x] **Título y resumen** · `p != null` · «Reservar mesa» + texto de políticas corto · :152 → PestMesa.tsx:22
- [x] **¿Cuántos son? / Personas (chips 1…max y «N+»)** · siempre · `setP` (limpia la hora elegida) · :154-156 → PestMesa.tsx:22
- [x] **Grupo grande** · `big` (más personas que el máximo) · «Para N o más personas» · botón «Pedir evento privado» → `/n/{id}/evento-privado?p=` si `r.evp`; si no, «Llamar a…» (`tel:`) si hay teléfono · :158-169 → PestMesa.tsx:22
- [x] **Fecha (DateStrip)** · `p` elegido y no `big` · cambia `i` y limpia la hora · :170-175 → PestMesa.tsx:22
- [x] **Área (chips)** · más de un área y `p` elegido y no `big` · «Cualquiera» + áreas · `setA` · :176-181 → PestMesa.tsx:22
- [x] **Error al continuar** · `error` · role=alert, texto del servidor; vuelve a pedir horas · :182, :70-71 → PestMesa.tsx:22
- [x] **Horas por turno (TimeSlots)** · `p`, no `big`, `hasSlots` · un bloque por grupo (`t` con su rango) · horas llenas marcadas · `setSel` · :183-192 → PestMesa.tsx:22
- [x] **Sin mesas** · `p`, no `big`, no `cargando`, no `hasSlots` · «El negocio cierra ese día» o «No hay mesas para N personas…»; si hay días con mesa, chips para saltar (`siguientes` → `setI`) · :193-203 → PestMesa.tsx:22
- [x] **Políticas (móvil)** · siempre · depósito/garantía, hold de N min, cambio/cancelación gratis hasta N h antes, duración de la mesa · `pol` · :204, :122-132 → PestMesa.tsx:22
- Diferencias: en desk el ancho es 760 px; la columna de políticas pasa al riel (`RsvRiel`).

#### Riel desktop (RsvRiel, L210 · «Ficha · reservaciones · tu mesa»)
- [x] **Tu mesa (filas)** · siempre · FECHA, HORA, PERSONAS, ÁREA (con «—» si falta) · :211-216 → PestMesa.tsx:77
- [~] **Botón «Continuar» / «Elige una hora» / «¿Cuántos son?»** · deshabilitado sin hora o si `ocupado` · `continuar` (sin sesión → `/entrar?volver=…`; con sesión → `retenerMesa` → `/n/{id}/reservar?hold=…`) · :217 → PestMesa.tsx:77 — el botón dice reservar o lo que falta, sin «Continuar» (limpio/PestMesa.tsx).
- [x] **Nota del riel** · `railNote` (auto: «confirmada al instante» / solicitud: «responde en unos N min») · :218 → PestMesa.tsx:77
- [x] **Políticas (riel)** · siempre · :219 → PestMesa.tsx:77

#### Mesa rápida (RsvRapida, L225 · «Ficha · reservar mesa»)
Se muestra en la ficha (`Ficha.tsx:599` móvil, `:724` desk) y en la nueva (`FichaNueva.tsx:556`).
- [x] **Si ya tiene reservación** · `mine` · muestra la tarjeta «Tu reservación» (Mia) en vez de la mesa rápida · :227 → PestMesa.tsx:15
- [x] **Chips 1…6 y 7+** · siempre · elige personas; «7+» abre la pestaña completa (`onMas`) · :240-241 → FichaLimpia.tsx:260
- [~] **Texto de estado** · «¿CUÁNTOS SON?» / «Día · N personas» / «SIN MESAS PRONTO PARA N» · :237 → En Resumen solo «¿Cuántos son?»; «sin mesas» sale en la pestaña tras escoger (PestMesa.tsx:66).
- [x] **Horas rápidas** · `qp` y hay horas libres (`rapidoMesa`) · chips de hora que abren la pestaña con esa hora (`onMas(p,i,h)`) · :243-245 → Está en la vista nueva.
- [x] **Más horarios** · siempre · abre la pestaña (`onMas()`) · :234 → FichaLimpia.tsx:260

#### Barra de abajo (RsvBarra, L251 · «Ficha · barra de pedido», `lg:hidden`)
Sale solo con `tab === "rsv"` (Ficha.tsx:759).
- [~] **Barra de reserva** · fecha y hora elegidas (o «Reservar mesa») · subtítulo (personas, área, tarjeta en garantía o sin depósito) · botón «Continuar» / «¿Cuántos son?» / «Elige una hora» → `continuar` · :253-259 → PestMesa.tsx:92 — el botón dice reservar o lo que falta, sin «Continuar» (limpio/PestMesa.tsx).

#### Estados y avisos
- [x] **Cargando** · `cargando` · sin «sin mesas» mientras llegan las horas · :229, :193 → PestMesa.tsx:22
- [x] **Sin sesión** · al continuar · a `/entrar?volver=/n/{id}?tab=rsv&p=&d=&h=` · :65 → PestMesa.tsx:22
- [x] **Sesión vencida o «entrar»** · la acción pide entrar · a `/entrar` · :69 → PestMesa.tsx:22
- [x] **Conexión fallida** · error de red · «No se pudo. Revisa tu conexión.» · :67 → PestMesa.tsx:22

### 4. FogonPieza.tsx (venta con fecha abierta, sobre el menú)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/FogonPieza.tsx`. Sin gancho. Montado en `page.tsx:287` (grupo `fogon`) cuando hay `fv`.
- [x] **Fogón prendido (tarjeta)** · `fv` (una venta abierta del negocio) · etiqueta «FOGÓN PRENDIDO», título (es/en), frase de plazo «Pide hasta el [cierre], para el [días]» (o recoge/llega según `recoge`/`lleva`) · foto a la izquierda en desk (280 px) y arriba en móvil (150 px) · :30-42 → Entradas.tsx:2
- [x] **Quedan N / Agotado** · `quedan` > 0 muestra «QUEDA(N) n»; 0 muestra etiqueta AGOTADO · :38 → Entradas.tsx:2
- [x] **Ver y pedir** · siempre · `/venta/{enlace}` · :39 → Entradas.tsx:2
- [x] **Más de 3 días de venta** · `dias.length > 3` · la frase solo dice «Pide hasta el [cierre]» · :27 → Entradas.tsx:2
- [x] **Fechas** · dentro de 7 días muestra el día de la semana; más lejos, la fecha (`diaBoton`) · según zona horaria `f.tz` · :18-26 → Entradas.tsx:2

### 5. SemanaPieza.tsx («Comida por semana»)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/SemanaPieza.tsx`. Montado en `page.tsx:287` cuando hay `sem`.
- [x] **Comida por semana (fila)** · `sem` (oferta semanal publicada) · título de sección, fila MenuItemRow «N platos a la semana» (lista de tamaños), «Recoges los [día]…», «Desde $X» · imagen fija · :11-23 → Entradas.tsx:2
- [x] **Tocar la fila o «+»** · siempre · `/semana/{negocio}` · :12, :21 → Entradas.tsx:2
- Diferencia: en desk la fila va en 2 columnas (`lg:grid-cols-2`).

### 6. PastelesPieza.tsx («Pasteles a la medida»)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/PastelesPieza.tsx`. Montado en `page.tsx:287` cuando hay `pm.length`.
- [x] **Pasteles a la medida (sección)** · lista `L` no vacía · una fila por pastel: nombre, «De a porciones. Pide con N días», «Desde $X», foto del primero · :12-22 → Entradas.tsx:2
- [x] **Tocar la fila o «+»** · `/pastel/{id}` (hoja para pedir precio) · :18-19 → Entradas.tsx:2
- Diferencia: en desk, 2 columnas.

### 7. Paradas.tsx (camión: paradas y elegir una al pagar)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Paradas.tsx`. Sin gancho.

#### CamionPieza (L26 · `data-camion`, sección «Paradas»)
Montado en `page.tsx:286` cuando hay `cam` (negocio tipo camión). `pide` = tiene paradas.
- [x] **Parada actual (sin paradas)** · no hay `L[0]` · «Todavía no hay paradas esta semana» + «Síguelo y te avisamos…» · :43 → Entradas.tsx:2
- [x] **Está aquí** · la parada actual `estado === "aqui"` · «Está aquí: [lugar]» · «Hasta las [hora]» · botón «Cómo llegar» (`abrirComoLlegar`) · :44 → Entradas.tsx:2
- [x] **Próxima parada** · otro estado · «[día], [hora]: [lugar]» · si `tarde` «Todavía no ha llegado» · si `pide && recibe` «Pide ya y recoge cuando llegue» + botón «Pedir» (`pedir`: guarda la parada en sessionStorage `tl-parada:{negocio}` y baja al menú) · si no, «Cómo llegar» · :45 → Entradas.tsx:2
- [x] **Después (lista de paradas)** · más de una parada · hasta 4 filas (HOY o día corto, lugar, horario) · «Ver todas» · :47-57 → Entradas.tsx:2
- [x] **Pedir para esa parada** · fila con `pide && recibe` · botón «Pedir» (aria «Pedir para [lugar]») · marca «ELEGIDA» si ya es la elegida · :54 → Entradas.tsx:83
- [x] **Seguir / Siguiendo** · siempre · sin sesión → `/entrar?volver=/n/{negocio}`; con sesión → acción `seguir(negocio)` (`acciones-novedades.ts`) que alterna; error en role=alert · :58-61, :32-39 → Entradas.tsx:86
- [x] **Aviso «Un aviso al día como mucho»** · siempre · texto informativo · :59 → Entradas.tsx:2

#### ParaParada (L66 · `data-para-cuando`, exportada, la usa Pagar, no es de este carril)
- [-] **Recoges en esta parada** · `par` (la parada elegida) · «Cambiar» (si hay más paradas o se puede en el negocio) · lista de otras paradas y «En el negocio» (`onParada(null)`) · :70-75 → Es de n/[id]/pagar (otro equipo).
- [-] **¿A qué hora?** · `hp.ok` · horas de la parada (TimeSlots; «Lleno» si está llena) · `onHora` · :76-78 → Es de n/[id]/pagar (otro equipo).
- [-] **Parada cerrada (data-parada-cerrada)** · `hp` no ok · mensaje del servidor, «La próxima es…», «No se cobró nada y tu pedido sigue armado.», botón «Pedir para esa» · :79-81 → Es de n/[id]/pagar (otro equipo).
- [-] **Buscando las horas…** · `hp` nulo · :76 → Es de n/[id]/pagar (otro equipo).
- [-] **Error** · `err` · role=alert · :82 → Es de n/[id]/pagar (otro equipo).

#### Funciones exportadas (sin JSX)
- [x] **paradaElegida / guardarParadaElegida** · sessionStorage `tl-parada:{negocio}` · :16-18 → Entradas.tsx:83
- [x] **horasDe / cuandoEs** · «5:00 a 8:00 PM» · «Hoy» / día · :21-22 → Entradas.tsx:83
- [x] **irAlMenu** · baja a la primera sección visible del menú al elegir parada · :24 → Entradas.tsx:77

### 8. encargo.tsx (piezas compartidas de «por encargo»)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/encargo.tsx`. Sin gancho; lo usan MenuCliente, Tienda y Apartar.
- [x] **Días antes / unidad / mínimo / etiquetas** · «1 día antes», «docena», «paquete de N», «mínimo N» · :16-22 → PestMenu.tsx:83
- [x] **CamposEncargo (Personalízalo)** · el producto tiene `campos` · texto (contador, tope) o foto de referencia; «OBLIGATORIO» / «OPCIONAL» · error bajo el campo (role=alert) · :26-55 → PestTienda.tsx:77
- [x] **Foto de referencia (Foto)** · campo tipo foto · sin sesión → «Entra para subir la foto» (`/entrar?volver=`); con sesión → «Subir foto de referencia» (`subirFoto` privada) · con foto: Ver, Cerrar, Quitar · mientras sube bloquea «Agregar» (`onSubiendo`) · :58-89 → PestTienda.tsx:77
- [x] **pedirAbrir / tomarAbrir** · sessionStorage `tl-encargo-abrir` · abre el menú en la línea que el pago corrigió («Corregir») o personalizar otra vez («Volver a pedir») · :92-102 → PestMenu.tsx:83

### 9. Mercado.tsx (productos de mercado: ficha, hoja, carrito de un mercado)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Mercado.tsx`. Montado en `Ficha.tsx:517-519` (tab `svc` con `me`, móvil y desk), `Ficha.tsx:786` (barra), `FichaNueva.tsx:207`.

#### Gancho useMerc (L51)
Ver sección 0. Acciones: `agregar` guarda en localStorage `tl-mercado` (un solo mercado a la vez; si era otro, se reemplaza con aviso «Se reemplazó tu pedido del otro mercado.»); `verPedido` → `/n/{id}/mercado`; `llegar` → `abrirComoLlegar`; `llamar` → `tel:`; `guardar` → corazón del producto (`useGuardados`, sin sesión a entrar).

#### Pestaña Productos (MeTab, L143 · «Ficha · productos» / «· desktop»)
- [x] **Mercado lleno (tope del mes)** · `mp.lleno` (Gratis que llegó a su tope) · «Este mercado no toma más pedidos en línea este mes. Ve directo[o llama].» (`data-merc-lleno`) · :123-124, :146 → PestMercado.tsx:22
- [x] **Al por mayor (MayCatalogo)** · `may` (el negocio vende cajas) · ver sección 10 · :147 → PestMercado.tsx:60
- [x] **Tu pedido del mercado** · `mio` con líneas · botón completo que abre `/n/{id}/mercado»; «TU PEDIDO · N ARTÍCULOS», «Estimado $X», «Lo que va por peso se cobra al pesar» si hay peso · :127-141, :148 → PestMercado.tsx:35
- [~] **Notas (hasta 4)** · hay productos · tarjeta de nota por modo: «Pesan…», «se retiene el estimado + 10 %», «Si algo no hay, te preguntan», EBT, 21+ · :149, :73-77 → PestMercado.tsx:51 — las notas están en «Antes de ir» (limpio/Partes.tsx).
- [x] **Secciones de productos (Fila)** · por sección (las que no tienen sección caen en «OTROS») · fila: foto, nombre, meta (SE COBRA LO QUE PESE, SE ACABÓ HOY, 21+, SOLO EN LA TIENDA, EN TU PEDIDO n), precio (/lb, «LISTO PARA LLEVAR»), precio tachado si hay oferta · tocar abre la hoja · botón «Agregar» (si puede pedir) o «Cómo llegar» (si no y no está agotado) · agotado se ve a 60 % · :102-118, :151-156 → PestMercado.tsx:41

#### Resumen (MeResumen, L347 · «Productos» / «Resumen · productos»)
Montado en `Ficha.tsx:639-640` y `FichaNueva` según el caso.
- [x] **Productos (cabecera)** · «Ver productos» → pestaña (`onAll`) · :370-372 → PestMercado.tsx:117
- [x] **Solo mayorista (Resumen · al por mayor)** · `may` y sin productos en menudeo · «Al por mayor», condiciones, «Ordenar» (si hay cajas en el carrito, `ordenar`; si no, va a la pestaña) o «Lleno» · :357-366 → PestMercado.tsx:117
- [~] **Top 4 productos** · `top` · filas Fila · :375 → El Resumen enseña hasta 8 en carrusel, no 4 filas (FichaLimpia.tsx:164).
- [~] **¿Lo pesan delante de ti?** · siempre · «Sí: la balanza está de frente al cliente» o «Pregunta en el mostrador»; en pedidos, foto de la balanza por artículo por peso · :378-387 → Va como pregunta del acordeón «Antes de comprar», cerrada (PestMercado.tsx:121); la foto de la balanza se dice en la de «por peso».
- [~] **Cómo se cobra lo que va por peso (4 pasos)** · pedidos (`ord`) · :388-393, :354-355 → Los 4 pasos van como respuesta dentro del acordeón (PestMercado.tsx:120).
- [x] **Preguntas del mercado (acordeón)** · `pro` o `ord` · «¿Cómo se cobra lo que va por peso?», «¿Y si algo no hay?», «¿Aceptan EBT?», «¿Piden identificación?» (si `edad21`) · :394-401, :350-353 → PestMercado.tsx:117
- [x] **Mercado lleno en el resumen** · `mp.lleno` · MeLleno · :373 → PestMercado.tsx:22

#### Hoja del producto (HojaMerc, L243 · «Producto · Mercados»; MeHoja, L330)
Abre desde `abrir` (tocar la fila o «Agregar») o desde Tu pedido para editar (`linea`).
- [x] **Cerrar (X)** · cierra · :268, :272 → PestMercado.tsx:83
- [x] **Foto y cabecera** · foto del producto o del negocio; sin foto, solo la X · precio (por libra si es peso) · precio tachado · «SE COBRA LO QUE PESE» / «LISTO PARA LLEVAR» · :271-277, :334-340 → PestMercado.tsx:83
- [x] **Descripción y etiquetas Lleva** · `descr`, `tags` · :278-279 → PestMercado.tsx:83
- [x] **¿Cuánto? · estimado (peso) / ¿Cuántos? (unidades)** · opciones de cantidad: peso [1,2,3,5,10] lb, unidades [1,2,3,6,12], platos [1..4] (o por caja: desde el mínimo, con precio por escalón) · muestra el estimado por opción («aprox.» en peso) · :284-292, :249 → PestMercado.tsx:83
- [x] **Grupos (corte, punto)** · grupos con opciones (OptionGroup) · «¿Cómo lo quieres?» (corte), «¿De qué punto?» (punto) · obligatorio «ELIGE 1» · se deshabilita al pasar del máximo · :293-302, :253 → PestMercado.tsx:83
- [x] **Nota para el mostrador** · producto con `nota` · textarea de NOTA_LINEA_MAX · si la nota no vale, aparece el motivo (`data-bajo-campo`) y se apaga «Agregar» · :303-313, :255 → PestMercado.tsx:83
- [x] **Aviso de retención (pay)** · peso: «Se retiene $X (estimado + 10 %) y se cobra lo que pese, con la foto de la balanza»; unidades: «Precio del estante. Si no hay, te preguntan antes de cambiarlo.» · el 10 % se calcula en la vista · :262-263, :314 → PestMercado.tsx:83
- [x] **Aviso de otro mercado** · `otro` · «Tienes un pedido en otro mercado; si agregas aquí, se reemplaza.» · :314 → PestMercado.tsx:27
- [x] **Total (ESTIMADO / TOTAL)** · `data-total-linea` · :322 → PestMercado.tsx:83
- [x] **Botón «Agregar al pedido» (cta)** · sin grupos obligatorios pendientes y nota válida · «Elige: opción», «Elige N opciones» · `onOk` → `agregar` (toast «Agregado a tu pedido.») · :323 → PestMercado.tsx:83
- [x] **Corazón «Guardar producto» (pieIzq)** · sin sesión → entrar · :335-336, :342 → PestMercado.tsx:83
- [x] **No se puede pedir (noPuede)** · «Se acabó hoy. Vuelve mañana.» / «21+ con ID: se compra en la tienda» / «Este mercado no toma pedidos en To’Latino: ve directo» / «Solo en la tienda» · botón «Cómo llegar» · :341, :343 → PestMercado.tsx:83
- [x] **Aviso en la hoja (aviso)** · al guardar un producto · role=status · :318 → PestMercado.tsx:83

#### Tu pedido del mercado (MeTuPedido y MeOrderBar)
- [~] **Barra «Ver pedido · N productos» (móvil)** · `mio` con líneas y sin hoja · «Est. $X» · `verPedido` · :222-228, :214-230 → La barra de abajo se oculta en la pestaña de productos; el pedido va en el botón «Tu pedido» arriba (PestMercado.tsx) y la barra sale en las otras pestañas.
- [~] **Barra «Ordenar · AL POR MAYOR» (móvil)** · hay cajas en el carrito de mayoreo (`may.C.n`) · `may.ordenar` · :217-221 → La barra de abajo se oculta en la pestaña de productos; el pedido va en el botón «Tu pedido» arriba (PestMercado.tsx) y la barra sale en las otras pestañas.
- [x] **Aviso «Agregado a tu pedido.» (móvil)** · `aviso` · role=status · :225 → Está en la vista nueva.
- [~] **Barra del mercado (móvil, MeBarra)** · «Ficha · barra del mercado» · estimado o «Pide para recoger» / «Ve directo» · riel · botón «Ver pedido» / «Ordenar» / «Cómo llegar» según `ord` · :427-449 (Ficha.tsx:786 sale si tab ≠ shop) → barraMercado (PestMercado.tsx:129) con textos nuevos; no sale mientras la pestaña de productos está abierta.
- [~] **Barra del mayorista (móvil, MeBarra)** · «Ficha · barra del mayorista» · con cajas: total de mayoreo y «Mínimo $X» · «Ordenar» · :431-437 → barraMercado (PestMercado.tsx:129) con textos nuevos; no sale mientras la pestaña de productos está abierta.

#### Columna de pedido (MeRiel, L406 · desk)
- [~] **Columna de mayoreo** · `may` y no lleno · «Pide por caja» o total · riel (RECOGER, ENVÍO, MÍNIMO) · «Ordenar» (sin cajas: `onCta`, va a la pestaña) · :408-414 → PestMercado.tsx:136 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Columna de menudeo** · sin mayoreo · «Estimado $X» / «Pide para recoger» / «Ve directo» · riel (RECOGER, ENVÍO, PAGO) · «Ver pedido» (si hay) o «Ordenar» (`ord`) o «Cómo llegar» · :416-425 → PestMercado.tsx:136 — los datos ya no van en la columna: en la caja «Hoy».
- Ficha.tsx:520 (aside desde 1100 px).

#### Mercado en la ficha nueva (MeMenu, L166 · «Ficha · productos», `data-menu="c"`)
Montado en `FichaNueva.tsx:207` (menú «C», con fotos).
- [x] **Chips de sección («Todo» + secciones)** · más de una sección · filtra por sección (estado local) · :185-188 → PestMercado.tsx:41
- [x] **Lo más pedido** · sección «Todo» y `pop` no vacío · MenuTile con foto · «+» y «−» · :189-196 → PestMercado.tsx:41
- [~] **Tarjetas por sección** · MenuItemRow con tags (AGOTADO, SOLO EN LA TIENDA, 21+, precio por libra, LISTO PARA LLEVAR, EBT) · :197-207 → PestMercado.tsx:41 — EBT ya no sale en la tarjeta: en la hoja del producto.
- [x] **+ directo** · producto por unidad, sin grupos, sin otro mercado en el carrito, no peso · agrega 1 más (`agregar`) · si no, abre la hoja · :170-171 → PestMercado.tsx:41
- [x] **− (menos)** · dos líneas del mismo producto → abre «Tu pedido» · si es directo, resta 1 · si no, quita el producto · :173 → PestMercado.tsx:41
- [~] **Notas y barra (móvil)** · :208-209 → Las notas están en la pestaña; la barra de abajo no sale en esa pestaña (FichaLimpia.tsx:307).

#### Estados y avisos del mercado
- [x] **Otro mercado en el carrito** · `otroMercado` · el «+» deja de ser directo y se abre la hoja con aviso · :82-89, :170 → PestMercado.tsx:41
- [x] **Producto agotado** · `ago` · opacidad 60 %, «Se acabó hoy» · sin botón «Agregar» · :105, :70 → PestMercado.tsx:41
- [x] **Carga del carrito** · `useEffect` lee `tl-mercado` · :59 → ../Mercado.tsx:36

### 10. Mayoreo.tsx (mayoreo por caja: lo que vende un mayorista)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Mayoreo.tsx`. Sin JSX propio más allá de MayCondiciones / MayCatalogo, que los usa Mercado.tsx.

#### Gancho useMay (L45)
Ver sección 0. Carrito local `tl-mayoreo` (negocio + hasta 30 líneas). Con el mes lleno (`cat.lleno`) el carrito se vacía y lo guardado queda para el mes siguiente.

- [x] **Condiciones de mayoreo (MayCondiciones)** · siempre que haya catálogo · «Pedido mínimo $X» (o «Sin pedido mínimo»), «· con entrega $Y» si aplica, «Vende solo a negocios» o «Vende a negocios y a cualquier persona» · `data-may-condiciones` · :66-73 → PestMercado.tsx:56
- [x] **Caja (fila de cada producto)** · `data-caja` · precio por escalón (`precioCaja`), texto «vienen…», precio por unidad, precio tachado (oferta) · tags: «MÍNIMO n cajas», «NO SE PUEDE PEDIR AHORA» (si no puede y no está lleno), «QUEDAN n» (≤ 10) · :84-91 → PestMercado.tsx:60
- [x] **+ (una caja)** · sin opciones → sube de 0 al mínimo y de uno en uno (`cambiar`) · con opciones → abre la hoja · :86, :56 → PestMercado.tsx:60
- [x] **− (una caja)** · sin opciones → baja (`cambiar`) · con opciones → lleva a «Ordenar» · :91 → PestMercado.tsx:60
- [x] **Escalones** · con escalones: texto `data-escalones` (cómo baja el precio) · :92 → PestMercado.tsx:66
- [x] **Cuánto falta para el siguiente escalón** · `data-siguiente` · «Con 2 más pagas $17 cada una» · :93, :40-43 → PestMercado.tsx:66
- [x] **Falta elegir (data-te-falta)** · no está lleno y no hay cajas en el carrito · «Falta: elige al menos una caja» (si hay cajas para pedir) o «Ahora no hay cajas para pedir» · :98 → PestMercado.tsx:69
- [x] **Ordenar · $X** · no lleno · deshabilitado sin cajas · `ordenar` → `/n/{id}/mercado?may=1` · :99, :59-60 → PestMercado.tsx:60
- [x] **Hoja de caja (HojaMerc)** · al tocar una caja con opciones (`abrir`) · cantidades desde el mínimo (hasta 6 pasos, tope 99 o `quedan`) · precio por escalón · «Agregar al pedido» → `agregar` (reemplaza la misma combinación) · :100-102 → PestMercado.tsx:60
- [x] **Cerrar hoja** · `cerrar` · :100 → PestMercado.tsx:60
- [x] **Mes lleno** · `cat.lleno` · se ocultan «Ordenar», la barra y los cambios · las cajas se ven · :48, :98-99 → PestMercado.tsx:60
- Estado de sesión: el carrito de cajas no pide sesión; enviar sí (ver PedidoMayoreo en sección 14).

### 11. Puestos.tsx (mercado de agricultores: puestos, filtros, apartar)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Puestos.tsx`. Sin gancho: `PuestosFicha` recibe `m` (MercadoPuestos). Montado en `Ficha.tsx:636` (si `puestos`) y `FichaNueva.tsx:553`.

#### Ficha (PuestosFicha, L28 · «Ficha · mercado de agricultores»)
- [x] **Próximo día de mercado / ABIERTO AHORA** · siempre · día, hora (abre–cierra), horario semanal, temporada («Vuelve el [día]» si está fuera de temporada) · `data-pieza="proximo-mercado"` · :38-44 → PestPuestos.tsx:25
- [x] **Cómo pagar** · `pagos` o `programas` · pagos (tarjeta, efectivo, SNAP…) y texto de programas · :45-50 → PestPuestos.tsx:25
- [x] **Filtros (Aceptan tarjeta / SNAP (EBT))** · cada filtro cubre algunos puestos pero no todos · chips «Todos» + filtros · :56-59 → PestPuestos.tsx:31
- [x] **Sin puestos** · lista filtrada vacía · «Todavía no hay puestos publicados.» · :60 → PestPuestos.tsx:31
- [x] **Aparta y paga en el puesto** · `apartar` · texto en la cabecera de Puestos · :54 → PestPuestos.tsx:31
- Diferencia: en desk la lista va en grid de 320 px; en móvil, columna.

#### Tarjeta de puesto (Tarjeta, L69 · `data-puesto`)
- [x] **Datos del puesto** · foto, nombre, lugar, qué vende · «Ver su página» → `/n/{pagina.id}` (si tiene página) · :74-81 → PestPuestos.tsx:39
- [x] **VIENE EL [día] / SIN PRÓXIMA FECHA** · `proximo` · :79 → PestPuestos.tsx:39
- [x] **ESTA SEMANA · HASTA EL [día]** · hay productos y próxima fecha · cada producto: foto, nombre, detalle, «Quedan n» / «Ya está todo apartado», precio y unidad · :83-95 → Está en la vista nueva.
- [x] **Suele traer** · `suele` · :96 → PestPuestos.tsx:41
- [x] **Pagas con / programas** · :97-101 → PestPuestos.tsx:41
- [x] **Apartar** · `apartable` (el mercado lo permite) y hay próxima fecha y algún producto con cupo · si `d.apartar` (la hora de apartar sigue abierta) → botón «Apartar» abre la hoja · si no → «Ya pasó la hora para apartar: cómpralo en el mercado.» · :102-104 → PestPuestos.tsx:42

#### Hoja de apartar (Hoja, L109 · «Puesto · apartar»)
- [x] **Productos a apartar** · cada producto de la semana con cantidad: «Agregar» o QtyStepper; tope = `min(CANT_MAX, quedan)`; «todo apartado» si quedan 0 · :147-155 → PestPuestos.tsx:47
- [x] **Nota para el puesto (opcional)** · máx. 140 · :156-157 → PestPuestos.tsx:47
- [x] **Corte** · «Pagas en el puesto. La app no cobra nada. Puedes apartar y cancelar hasta el [corte]. El puesto confirma antes de que abra el mercado.» · :158-161 → PestPuestos.tsx:47
- [x] **Total (TOTAL / APROXIMADO)** · aproximado si hay libra o «aprox.» en el detalle · :166 → PestPuestos.tsx:47
- [~] **Falta elegir** · sin productos · «Falta: elige qué apartar» · `data-te-falta` · :164 → El botón apagado dice «Escoge qué apartar» (PestPuestos.tsx:52).
- [x] **Botón «Apartar» / «Entra para apartar»** · sin sesión → `/entrar?volver=/n/{negocio}`; con sesión → `puestoApartar` (con llave S-65 `useLlave`, sin repetir el envío); éxito → `/puesto/apartado/{numero}` · deshabilitado sin productos o `busy` · :119-137, :167 → PestPuestos.tsx:47
- [x] **Errores** · «No se pudo apartar. Revisa tu conexión.»; `entrar` → entrar; precios cambiados → se actualizan (`setPrecios`); cantidad mayor a la que queda → se baja (`setQ`); refresco de la página · role=alert · :131-135 → PestPuestos.tsx:47
- [x] **Hoja de llave (S-65)** · `llave.hoja` · :170 → PestPuestos.tsx:47
- Diferencia: móvil = hoja desde abajo (con borde superior); desk = modal de 560 px.

### 12. Tienda.tsx (tienda: apartar artículos, gomas, rentas, encargos)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Tienda.tsx`. Sin gancho: `TiendaTab` tiene todo dentro (carrito, hoja, encargos, planes). Montado en `Ficha.tsx:579-580` (pestaña `shop`), `FichaNueva.tsx:220`, `:614`, `:708`. Se exportan también `BarraTienda`, `desdeTienda`, `quedanDe`, `lineaValida`, `leerCarrito`, `guardarCarrito`, `claveCarrito`, `llaveLinea` (las usan Apartar y Rentar).

#### Ficha de tienda (TiendaTab, L65 · «Ficha · tienda»)
- [x] **Tu apartado (tarjeta)** · hay un apartado abierto (`mia.abiertos[0]`) · «TU APARTADO» / «TU ENCARGO» con etiqueta GUARDADO / CONFIRMADO / ENVIADO / FALTA ALGO · tocar → `/apartado/{numero}` · :137-138 → PestTienda.tsx:50
- [x] **Nota de cómo se aparta** · siempre · texto según caso: pago en línea (puedes pagar al recoger o ahora, sin cargo extra), en la caja, renta (herramientas con depósito), gomas (precio instalado), auto (pagas al recoger en el taller), default; más «Lo que va por encargo se paga en línea…» y «Cambios con el recibo: hasta N días» · :105-109, :111, :140 → PestTienda.tsx:39
- [x] **Filtros de gomas** · hay artículos con medida · «Para tu [modelo · medida]» (si tiene vehículo; si no, «Agrega tu vehículo» → `/n/{id}?tab=svc`), «Todas las medidas», «Nuevas», «Usadas» · :141-148 → PestTienda.tsx:39
- [x] **Sin gomas con ese filtro** · `sinGoma` · «Hoy no hay gomas [medida]» / «No hay gomas con ese filtro»; «Ver todas» limpia filtros · :149-155 → PestTienda.tsx:39
- [x] **Renta (tarjetas RENTA)** · artículos de renta · precio por día · «Apartar» → `/n/{id}/rentar?a=…` · :158, :182 → PestTienda.tsx:39
- [x] **Lo más pedido** · `pop` (de verdad: lo que fija el negocio y lo más apartado en 30 días) · MenuTile con «+» y «−» (modo c) · :159-167 → PestTienda.tsx:39
- [x] **Artículos a la venta (menú c)** · con `c` (ficha nueva): MenuItemRow; tags ENCARGO, SOLO EN LA TIENDA, AGOTADO, QUEDAN n (≤ 3), ABONO plan, NUEVA/USADA, tallas · :168-178 → PestTienda.tsx:39
- [-] **Artículos a la venta (tarjetas)** · sin `c`: tarjetas en cuadrícula de 2/4 columnas con botón «Apartar» o «Encargar» · :181-184 → Rejilla de la ficha vieja (sin modo c).
- [x] **Planes (abono)** · artículos `k: plan` solo si la tienda tiene plan (`plan`) · «ABONO N % · N PAGOS» · :169, :173, :183 → PestTienda.tsx:39
- [x] **Se compra en la tienda / Servicios en la tienda** · `local.arts` (no se aparta en la app) · etiquetas SOLO EN LA TIENDA / EN LA TIENDA / 21+ · `data-local`, `data-screen-label` «Tienda · se compra en la tienda» o «Tienda · servicios» · :187-198 → PestTienda.tsx:39
- [x] **Ver lo que apartas (barra móvil, modo c)** · modo c y `nC > 0` · total y «Ver lo que apartas» / «Ver tu encargo» → `/n/{id}/apartar` · :199-203 → PestTienda.tsx:67
- [x] **Tu apartado (barra móvil o tarjeta desk)** · `nC > 0` (sin modo c, o en desk) · total «en la caja» o en línea · «TU APARTADO · N artículos · HOY NO SE COBRA NADA» (o «SE COBRA AL CONFIRMAR», «TÚ ELIGES CUÁNDO PAGAS») · botón «Ver apartado» / «Ver encargo» → `/n/{id}/apartar` · :204-212 → PestTienda.tsx:67
- [x] **Aviso de carrito** · al pasar de 10 artículos distintos · «Un apartado lleva hasta 10 artículos distintos. Quita uno o manda este primero.» · role=status · :86, :213 → PestTienda.tsx:39
- [x] **Corazón (guardar artículo)** · sin sesión → entrar · :274 (hoja), :75-76 → PestTienda.tsx:39

#### Hoja del artículo (L214-282 · «Tienda · artículo»)
- [x] **Fotos (deslizar)** · `fotos` · `data-fotos`; «N FOTOS» · :237-247 → PestTienda.tsx:70
- [x] **Cerrar (X)** · :229, :247 → PestTienda.tsx:70
- [x] **Nombre, precio, tachado y estado** · «EN EXISTENCIA», «QUEDAN n», «AGOTADO», «POR ENCARGO · N días», «POR [pack]» · :249-251 → PestTienda.tsx:70
- [x] **Descripción** · :252 → PestTienda.tsx:70
- [x] **Tallas (elige 1)** · `tallas` · «Agotada», «quedan n» · no se puede elegir una agotada · :253 → PestTienda.tsx:70
- [x] **Mínimo de encargo** · `enc.min > 1` · «Mínimo …» · :257 → PestTienda.tsx:70
- [x] **Campos de encargo** · `enc.campos` · CamposEncargo + «¿Cuántos?» con mínimo y máximo 20 · :255-262 → PestTienda.tsx:70
- [x] **¿Cuántos? (1…3)** · sin encargo · opciones 1 a 3 (o 1 si es plan) con precio · :263-264 → PestTienda.tsx:70
- [x] **Texto de depósito (DepositNote)** · según caso: agotado («ahora no se aparta ni se encarga»), sin tasa («solo en la tienda»), encargo (con o sin tomar encargos: «se retiene al enviar y se cobra todo cuando la tienda confirma»), plan (abono hoy, pagos, sin intereses), en línea (pagas al recoger o ahora), default («Apartar no cobra nada. Te lo guardan N horas») · :265-267 → PestTienda.tsx:70
- [x] **Cambios** · `cambios` · :268 → PestTienda.tsx:70
- [x] **Aviso de plan** · si lo que va en plan se aparta solo · «se quita lo demás de tu apartado» · :269 → PestTienda.tsx:70
- [x] **Precio que se paga ahora** · «EN LA CAJA» / «ABONO HOY» / «MÁS IMPUESTO» · :275 → PestTienda.tsx:70
- [x] **Botón «Apartar» (o «Encargar»)** · no agotado · sin tallas pendientes · `agregar` (apartar) o `encargar` (valida campos, scroll a `data-campo`, mínimo) · `falta` (elige la talla) · :276-277 → PestTienda.tsx:70
- [x] **Aviso «Guardar»** · `avisoG` · :272 → PestTienda.tsx:70

#### Acciones y lógica interna (sin JSX)
- [x] **Carrito local (tl-apartado-{negocio})** · se lee al montar y se filtran líneas que ya no valen (`lineaValida`) · `quedanDe` para cuántos quedan · :32-39, :69, :84-87, :102, :107-108 → ../Tienda.tsx:31
- [x] **Regla de plan exclusivo** · agregar un plan quita lo demás y al revés · :84 → ../Tienda.tsx:31
- [x] **Abrir por ?producto=** · al llegar con `abrirInicial` abre esa hoja una vez (si la tienda la vende) · :95-97 → ../Tienda.tsx:31
- [x] **Mas y menos (directos)** · sin tallas, sin encargo, sin plan, con cupo · «+» suma 1 hasta 3 (o cupo); si no abre la hoja; «−» resta o quita · :98-102 → ../Tienda.tsx:31

### 13. Dealer.tsx (autos: carros, servicios, hoja)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Dealer.tsx`. Gancho `useDealer` (L28). Montado en `Ficha.tsx:118, 544-545, 544, 663-670`, `FichaNueva.tsx:134, 206`. Llama a `ParaTi` (ParaTi.tsx, no es de este carril) y a `Kit4i` (piezas compartidas: Top, Nota, Lista, Resumen, Riel, Barra, Hoja, Caja, Datos, Renglon).

#### Pestaña (DlTab, L84 · «Ficha · autos» / «· desktop»)
- [x] **Tarjeta de arriba (Top)** · siempre · «¿CUÁNTO PAGO EN TOTAL?» (vende: precio + impuesto + placas + cargo), «¿EL PRECIO ES EL TOTAL?» (no vende) o «¿ME GARANTIZAN LA APROBACIÓN?» (financiamiento: «No, nadie puede») · :54-56 → PestAutos.tsx:30
- [x] **Sello del dealer (top2)** · sello «pa_dealer» · «Verificada por To’Latino con el registro público» · :57-58 → PestAutos.tsx:30
- [~] **Notas (hasta 4)** · línea fija del negocio; «Cada carro dice millaje, título, historial y el total en la puerta» (vende); «Placas aparte» (si ningún carro trae placas); ITIN (`itin`); «Te llevan el carro a tu casa» (`casa`); NO OBLIGATORIA (financiamiento); sellos; «Pedir la prueba o la cita es gratis y no te compromete»; y solo si no es Pro: «Pide la prueba de manejo o la cita aquí, o llama al lugar» · :60-68 → PestAutos.tsx:30 — las notas están en «Antes de ir» (limpio/Partes.tsx).
- [x] **Lista de carros y servicios** · secciones (carros de la pestaña + servicios por sección) · `can` = Pro o `pide` · tocar un carro abre la hoja (Pro) o pide la prueba (no Pro → `/n/{id}/ver?item=`) · vacío: «Ahora no tiene carros a la vista en To’Latino: pregunta en el lote.» · :70-89 → PestAutos.tsx:30
- [x] **Botón del carro** · «Prueba de manejo» (lote o prueba) o «Pedir oferta» / «Pedir precalificación» / «Pedir cita» según el servicio; «Ver en la subasta» (subasta, Pro) · :40-41, :44 → PestAutos.tsx:30

#### Cabecera de cada carro (metaC, L37-39)
- [x] **Línea de meta** · «HELD IN PERSON» («APARTADO EN PERSONA» si pendiente) · «EN LA PUERTA $X» · millas o horas de motor · título (LIMPIO, SALVAGE, etc.) · :37-39 → PestAutos.tsx:25
- [x] **Precio** · `price` (precio de lista) · :40 → PestAutos.tsx:25

#### Riel desktop (DlRiel, L173)
- [~] **Columna «Desde»** · `desde`, `td` (datos, solo Pro), línea fija, botón `cta` · Kit4i Riel · :173-175, :72-77 → FichaLimpia.tsx:144 — los datos ya no van en la columna: en la caja «Hoy».

#### Barra móvil (DlBarra, L176)
- [x] **Barra inferior** · sin hoja abierta · desde, `sub` (SIN CRÉDITO / CON ITIN / ciudad), botón `cta` · :176-179 → Está en la vista nueva.

#### Resumen (DlResumen, L168)
- [~] **Resumen de la ficha** · `primeros` (hasta 4) · top (solo Pro) · pie (no Pro: «Pide la prueba de manejo o la cita aquí, o llama al lugar») · «Ver todo» (si hay más) · :168-172 → Resumen con carrusel de carros, 2 servicios, sello y pie; la tarjeta de arriba «¿Cuánto pago en total?» sale solo en la pestaña (PestAutos.tsx:37).

#### Hoja del carro (DlHoja, L96 · «Carro · hoja»)
Sale si `hoja` (solo Pro; `useDealer` abre con `?item=` o al tocar).
- [x] **Fotos** · `fotos` del carro (o foto del negocio) · :127 → PestAutos.tsx:59
- [x] **En la puerta (desglose)** · Precio, Impuesto (%), Placas y título (o «Aparte»), Cargo del dealer, EN LA PUERTA (total) · «Antes de firmar; nada se agrega después» o «Placas aparte» · «Carro · en la puerta» · :114-136 → PestAutos.tsx:59
- [x] **Para ti (ParaTi)** · si el carro tiene estado para ti · ParaTi.tsx (no leído) · :137 → PestAutos.tsx:49
- [x] **Datos** · AÑO, MILLAS o HORAS DE MOTOR, TÍTULO, TRANSMISIÓN, COMBUSTIBLE, TRACCIÓN, HISTORIAL («No lo trae» si no hay), INSPECCIÓN DEL ESTADO, VIN · :116-124, :138 → PestAutos.tsx:59
- [x] **Lo que debes saber** · notas del carro (`notasCarro`, el salvage va primero) · «Carro · lo que debes saber» · :139 → PestAutos.tsx:59
- [x] **Retiros del fabricante (NHTSA)** · si `retirosCargados` o hay retiros · hasta 4 retiros (campaña, componente, «NO LO MANEJES», resumen en inglés, fecha) · texto para confirmar el arreglo con el VIN; «Arreglarlo es gratis en el concesionario» · `data-retiro` · :141-153 → PestAutos.tsx:59
- [x] **Pago de ejemplo** · si el cálculo de pago existe (enganche, tasa APR, meses) · texto «estimado, sujeto a aprobación» (Regulation Z) · :154-158 → PestAutos.tsx:59
- [x] **Compre aquí pague aquí (SIN CRÉDITO)** · si hay plan `bhph` · :159-163 → PestAutos.tsx:59
- [x] **Nota de prueba gratis** · siempre · «La prueba de manejo es gratis y no te compromete…» · :164 → PestAutos.tsx:59
- [x] **Botón del carro** · `cta` · «Prueba de manejo» / «Pedir cita» (según `QUE`) → cierra la hoja y va a `/n/{id}/ver?item=…`; sin Pro: llamar o escribir · :101-102 → PestAutos.tsx:59
- Diferencia: la hoja sale como modal en desk y hoja en móvil (Kit4i Hoja).

#### Hoja del servicio (DlHoja con `s`, L103)
- [x] **Servicio · autos** · precio total, costo o gratis; «El precio es el total…» / «Es gratis…» / «El negocio no puso precio: pídelo por escrito…» · «Pides el día y la hora aquí; te confirman.» o «Se pide llamando» · botón (pedir cita u oferta, o llamar) · :103-111 → PestAutos.tsx:59

#### Estados
- [x] **Pausa (ap.pausa)** · no vende ni pide; el botón pasa a llamar · :35, :75 → PestAutos.tsx:30
- [x] **Sin Pro** · solo llamar o escribir (`llamarC`) y la fila pide en la app solo si `pide` · :74-75, :79 → PestAutos.tsx:30
- [x] **Sin carros** · lista vacía · texto de «pregunta en el lote» · :89 → PestAutos.tsx:30
- [x] **Desde (precio más bajo)** · Pro: menor precio en la puerta o servicio; no Pro: «Oferta gratis · llama», «Llama o pasa», «Desde $X» · :71-73 → FichaLimpia.tsx:163

### 14. Inmueble.tsx (bienes raíces: propiedades, servicios, hoja, pie de vivienda justa)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/Inmueble.tsx`. Gancho `useInm` (L39). Montado en `Ficha.tsx:117, 537-540, 539, 663-664`; `FichaNueva.tsx:133, 205`. Usa `CuotaCasa` y `ReportarContenido`.

#### Pestaña (InmTab, L108 · «Ficha · bienes raíces» / «· desktop»)
- [x] **Tarjeta de arriba (Top)** · siempre · «¿CUÁNTO NECESITO?» (venta), «¿ME GARANTIZAN LA APROBACIÓN?» (préstamos), «¿CUESTA LA ORIENTACIÓN?» (derechos; «No, es gratis» si todo es gratis), «¿EL PRECIO ES EL TOTAL?» (servicios, almacén, locales), «¿PIDEN SEGURO SOCIAL?» (renta, cuartos: «No» o «Sí, o ITIN») · :73-77 → PestCasas.tsx:25
- [~] **Notas (hasta 4)** · línea fija; renta/cuarto: papeles (y «no piden seguro social» si aplica) y «NO PAGUES» (`NO_PAGUES`); venta sin comisión; NMLS (préstamos, con licencia verificada); sellos; «Precalificar…» o «Pedir una visita o una cita es gratis…»; no Pro: «Pide la visita o la cita aquí, o llama al lugar» · :79-86 → PestCasas.tsx:25 — las notas están en «Antes de ir» (limpio/Partes.tsx).
- [x] **Lista de propiedades** · secciones: CUARTOS o PARA RENTAR (renta), EN VENTA (venta), y servicios por sección · tocar una propiedad: Pro → hoja; no Pro → `/n/{id}/ver?item=` · vacío: «No publica sus servicios…» (sin propiedades por tipo) o «Ahora no tiene propiedades disponibles…» · :109-116 → PestCasas.tsx:25
- [x] **Pie de vivienda justa (pie)** · hay propiedades · «Igualdad de oportunidad en la vivienda» + nota de animales de servicio + enlace «Creo que me discriminaron» → `/soporte/discriminacion?negocio=…` · :28-37, :114 (y en el resumen :185, la hoja :177) → PestCasas.tsx:25

#### Propiedad en la lista (itemP, L55)
- [x] **Precio** · renta: precio por mes (y «con todo» si incluye servicios); venta: precio · :54 → PestCasas.tsx:22
- [x] **Meta** · APARTADA (si pendiente), recámaras/baños (ESTUDIO), PARA MUDARTE $X (renta con depósito) o cuota estimada (venta) y «VER ES GRATIS» · :51-53 → PestCasas.tsx:22
- [x] **Botón «Pedir visita»** · siempre (no Pro → `/n/{id}/ver?item=`; Pro → hoja) · :55 → PestCasas.tsx:22

#### Servicio (itemS, L64)
- [x] **Botón del servicio** · Pro o `pideS` (préstamos, efectivo, sin precio): «Pedir precalificación» / «Pedir oferta» / «Pedir cita» / «Pedir cotización» · :57-64 → PestCasas.tsx:36
- [x] **Precio** · precio total, «Gratis», «Precalificar es gratis», «Pregunta el precio» · :62 → PestCasas.tsx:36

#### Resumen (InmResumen, L182)
- [~] **Resumen** · `primeros` · top (Pro) · pie vivienda justa (si hay propiedades) · «Pide la visita o la cita aquí, o llama al lugar» (no Pro) · «Ver todo» · :182-186 → Resumen con carrusel, 2 servicios y vivienda justa; la tarjeta de arriba sale solo en la pestaña (PestCasas.tsx:34).

#### Riel desktop (InmRiel, L187) y barra móvil (InmBarra, L190)
- [~] **Riel** · `desde`, `td` (Pro), línea fija, `cta` · :187-189 → FichaLimpia.tsx:144 — los datos ya no van en la columna: en la caja «Hoy».
- [~] **Barra móvil** · sin hoja · `desde`, `sub` (N DISPONIBLES · SIN SEGURO SOCIAL; LIBRE DESDE; CON ITIN · ENGANCHE DESDE x %), `cta` · :190-193 → La barra enseña «Desde» y el primer dato de la columna, no el subtítulo de antes (FichaLimpia.tsx:150).

#### Botón principal (cta, L95-97) y «Desde» (L88-93)
- [x] **Botón** · no Pro o derechos: llamar o escribir · hipo: «Pedir precalificación» · venta: «Ver casas» · servicios: «Pedir oferta» / «Pedir cotización» · almacén: «Ver bodegas» · resto: «Pedir visita» (va a la pestaña o a `/ver`) · :94-97 → FichaLimpia.tsx:162
- [x] **Desde** · renta/comercial/almacén: «Desde $X/mes» o «Ver es gratis» · cuarto: «$X/mes con todo» · venta: «Desde $X» o «Asesoría gratis» · préstamo: «Precalificación gratis» · servicios: «Desde $X», «Gratis», «Pregunta el precio» · derechos: «Gratis · llama o pasa» · almacén: «Llama o pasa» · comercial: «Llama para ver el local» · :89-93 → FichaLimpia.tsx:162

#### Hoja de propiedad (InmHoja, L122 · «Propiedad · hoja»)
Sale si `hoja` (Pro). Botón principal «Pedir visita» → `/n/{id}/ver?item=…`.
- [x] **Fotos, precio y cabecera** · `fotos` (o foto del negocio) · precio (o «PARA MUDARTE $X» en renta mensual) · :154-155 → PestCasas.tsx:61
- [x] **Para mudarte** · renta mensual con «para mudarte» · texto de lo que cuesta mudarse (`mudarteTexto`), «Es todo lo que el lugar dice que pide…» y aviso de cobro por animal · «Propiedad · para mudarte» · :156-161 → PestCasas.tsx:61
- [x] **Cuota estimada (CuotaCasa)** · venta con cuota y referencia de préstamo · ver sección 15 · :162 → PestCasas.tsx:61
- [x] **Datos** · RECÁMARAS (Estudio), BAÑOS, PIES², DESDE (disponible), TIPO, MASCOTAS, AMUEBLADO, LAVANDERÍA, PARQUEO, SECTION 8 · :141-151, :163 → PestCasas.tsx:61
- [x] **Incluye** · `utilities` · :164 → PestCasas.tsx:61
- [x] **Lo que piden** · SSN o ITIN (o «No piden seguro social»), papeles (en persona; nunca por la app) · «Propiedad · lo que piden» · :165-169 → PestCasas.tsx:61
- [x] **Contrato** · `lease` · :170 → PestCasas.tsx:61
- [x] **Zona** · ciudad y código postal · «La dirección exacta te llega cuando aceptan la visita» (si solo zona) · «Propiedad · zona» · :171-174 → PestCasas.tsx:61
- [x] **Nota NO PAGUES y nota de ver gratis** · :175-176 → PestCasas.tsx:61
- [x] **Pie de vivienda justa** · :177 → PestCasas.tsx:61
- [x] **Reportar contenido** · sesión → formulario; sin sesión → entrar · `ReportarContenido kind=property` · :178 → PestCasas.tsx:61
- [x] **Hoja de servicio (s)** · «Servicio · bienes raíces» · «BUENO SABER» (`no`) · precio total o costo · «Pide el precio por escrito antes de empezar» · botón (pedir precalificación/oferta/cita/cotización o llamar) · :129-138 → PestCasas.tsx:61

#### Estados
- [x] **Hoja sin propiedad** · si la propiedad ya no existe · no muestra nada · :124-126 → PestCasas.tsx:61
- [x] **Sin Pro** · tocar pide la visita en la app (`pedir`) · :103 → PestCasas.tsx:61

### 15. CuotaCasa.tsx (cuota estimada de una casa en venta)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/CuotaCasa.tsx`. Sin gancho. Montado en `Inmueble.tsx:162` solo si la propiedad es de venta con cuota y hay referencia de préstamo (`ref`). Cálculo local (`cuotaCasa`, lib/cuota-casa.ts); no se guarda ni se manda nada.

- [x] **Total estimado al mes** · `c` no nulo · «$X estimada» (aria-live) · :29 → PestCasas.tsx:48
- [x] **Desglose** · Préstamo, Impuesto a la propiedad, Seguro de la casa, Seguro hipotecario (solo si enganche menor a 20 %), Asociación de vecinos (Pregunta / No tiene / $X), Total estimado al mes · :31-36 → PestCasas.tsx:48
- [x] **Aviso de asociación** · la asociación es `null` · «El anuncio no dice si hay asociación de vecinos. Si la hay, se suma.» · :38 → PestCasas.tsx:48
- [x] **Enganche (chips)** · 3,5 / 5 / 10 / 15 / 20 / 25 / 30 % y el del anuncio · :39-40 → PestCasas.tsx:48
- [x] **Tasa (− / +, 25 pb)** · rango 0,50 % a 30 % (botones deshabilitados fuera de rango) · :41-42 → PestCasas.tsx:48
- [x] **Plazo (chips)** · años según la referencia (30, 20, 15) · :43-44 → PestCasas.tsx:48
- [x] **Volver a la referencia** · algo movido · restaura enganche, tasa y plazo · :45 → PestCasas.tsx:48
- [x] **Nota de fuente** · «Es un cálculo, no una oferta de préstamo…» con tasa de referencia, fecha, impuesto y seguro promedio del estado · :46-49 → PestCasas.tsx:48

### 16. Apartar.tsx (ruta `/n/{id}/apartar`: tu apartado, cuándo pasas, revisar y enviar)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/apartar/Apartar.tsx`. Sin gancho. Página: `apartar/page.tsx`. Pasos de 3 (móvil); desk en dos columnas.

#### Paso 0 «Tu apartado»
- [x] **Tarjeta del apartado** · siempre · «Tu apartado» (o «Tu encargo») · N artículos · total · «Ves el total antes de pagar» o «Pagas en la caja…» · «Editar» → vuelve a la tienda · :153-161 → apartar/ApartarL.tsx:16
- [x] **Líneas (artículos)** · `TD` (todas) · nombre, talla, cantidad, precio, encargo, personalizado (texto entre comillas y fotos) · «Solo queda 1» / «Solo quedan N» / «Se agotó. Quítalo para seguir.» · «Dejar N» (si hay menos de lo apartado) · «Quitar» · :162-177 → apartar/ApartarL.tsx:16
- [~] **Vacío** · `TD` vacío · «No tienes nada apartado en esta tienda.» (el botón de continuar queda deshabilitado) · :164, :118 → apartar/ApartarL.tsx:16 — sin «Continuar»: el botón dice lo que falta.
- [x] **Plan (abono y cuotas)** · `conPlan` (todo lo apartado va en plan, con tarjeta) · «Abono hoy (se retiene)», pagos por día, total sin intereses · :181-188 → apartar/ApartarL.tsx:16
- [x] **Acuerdo del plan** · `conPlan` · texto del acuerdo (`terminos`), tarjeta del abono (cambiar o agregar), checkbox «Leí el acuerdo y lo acepto» · :189-196 → apartar/ApartarL.tsx:16
- [x] **Cómo lo recibes (radios)** · puede enviar (tiene envío y pago) y no es plan · «Lo recojo en la tienda» (Gratis; pagas al recoger o ahora) / «Envío a tu casa» (costo de envío, «Llega en N días · con tarjeta») · :197-205 → apartar/ApartarL.tsx:16
- [x] **Nota para la tienda y avisos por SMS** · siempre · nota (200) · switch «Avisos por SMS» · :216-227 → apartar/ApartarL.tsx:16

#### Paso 1 «Cuándo pasas» (o «A dónde y cómo pagas», «El acuerdo y el abono», «Para cuándo»)
- [x] **Día (DateStrip)** · no encargo, no envío, no plan · días con horario (los del horario de la tienda) · cambia la hora · :228-231 → apartar/ApartarL.tsx:16
- [x] **Hora en que pasas** · horas del día (TimeSlots); «Cerrado ese día.» · :232-234 → apartar/ApartarL.tsx:16
- [x] **Te lo guardan N horas desde esa hora** · :235 → apartar/ApartarL.tsx:16
- [x] **¿Cuándo pagas?** · `puedePagar` (la tienda cobra en línea) · «Al recoger, en la tienda» / «Ahora, con tarjeta» · con «Ahora»: tarjeta («Si no pasas, se suelta…») · :288-298 → apartar/ApartarL.tsx:16
- [x] **A dónde (envío)** · `envio` · dirección guardada (`dirEnvio`) o «Agrega tu dirección en Mis direcciones» (`/cuenta/direcciones`) · tarjeta («Se retiene hoy y se cobra al enviarlo») · aviso de llegada en N días · :206-215 → apartar/ApartarL.tsx:16
- [x] **Para cuándo (encargo)** · `hayEnc` · `data-para-cuando` · «Todo sale junto para el día que elijas» (si hay mezcla) · días con cupo (LLENO si no hay) · «Sin cupo: …» · horas · «Buscando los días…» · «No quedan días disponibles para este encargo.» · :242-262 → apartar/ApartarL.tsx:16
- [x] **Tarjeta del encargo** · `pago` y encargo · «Hoy se retiene; se cobra todo cuando la tienda confirma.» · :264-267 → apartar/ApartarL.tsx:16

#### Paso 2 «Revisa y envía»
- [x] **Antes de enviar (encargo)** · `data-encargo-condiciones` · «Lo recoges», «Total con impuesto», «Se cobra», «La tienda contesta antes del», «Cancelas gratis hasta el» · :271-285 → apartar/ApartarL.tsx:16
- [x] **Resumen** · filas ARTÍCULOS, CÓMO, CUÁNDO, TE LO GUARDAN, PAGO (o las variantes de encargo, plan y envío) · :299-305, :286-287 → apartar/ApartarL.tsx:16
- [x] **Resumen de pago (ResumenPago)** · líneas por artículo, «Impuesto» (si hay cuenta), «Envío», total («En la caja» o «Total») y «HOY SE RETIENE / PAGO» según caso · :305-310 → apartar/ApartarL.tsx:16
- [~] **Bueno saber** · lista por caso (encargo, envío, ahora, caja) · :311-316 → apartar/ApartarL.tsx:16 — sin tarjeta aparte: en gris bajo el total.

#### Barra de abajo (móvil) y aside (desk)
- [x] **Total de hoy** · «HOY PAGAS $0» / «SE RETIENE» / «EN LA CAJA $X» · leyenda «SE COBRA AL CONFIRMAR», «SE COBRA AL ENVIARLO», «SE COBRA AL ENTREGAR» · :338-340 → apartar/ApartarL.tsx:16
- [~] **Botón Continuar / Apartar / Enviar encargo / Aceptar y apartar** · paso 0 y 1 «Continuar»; paso 2 envía · deshabilitado si falta algo · :341 → apartar/ApartarL.tsx:16 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [x] **Falta (texto)** · `miss` · «Tu apartado está vacío», «Un artículo ya no tiene tantos», «Quita lo agotado», «Elige cuándo pasas», «La dirección del envío», «Tu tarjeta», «Acepta el acuerdo del plan», «Calculando el total» · :118, :343 → apartar/ApartarL.tsx:16
- [x] **Solo falta la tarjeta** · `soloTarjeta` · el botón abre la hoja de tarjeta (Agregar tarjeta / Elegir tarjeta) · :120, :341, :361 → apartar/ApartarL.tsx:16
- [x] **Errores** · `errorBox`: texto del servidor (role=alert) y «Corregir» si un artículo o día del encargo cambió (quita la línea y vuelve a la tienda) · :317-321 → apartar/ApartarL.tsx:16
- [x] **Desktop (aside)** · resumen, ResumenPago y botón (`Apartar`/`Enviar`) con los mismos errores · :355-365 → apartar/ApartarL.tsx:16
- [x] **Verificación 3-D Secure** · el banco pide confirmación (`useVerificacion`) · al confirmar, reenvía con la misma clave · :123, :137, :368 → apartar/ApartarL.tsx:16
- [x] **Clave de llave (S-65)** · `llave.hoja` · :369 → apartar/ApartarL.tsx:16
- [x] **Hoja de tarjeta (MetodoPago)** · `hojaT` y `pago` · nota según caso («Se retienen $X. Se cobra al enviarlo.», «Se cobra cuando te lo entregan», «Se cobra todo cuando la tienda confirma», «Se retiene el abono…») · :370-372 → apartar/ApartarL.tsx:16

#### Estados y acciones de servidor
- [x] **Sin sesión** · al enviar → `/entrar?volver=…` · :125 → apartar/ApartarL.tsx:16
- [x] **Cambio de precio (S-48)** · el servidor responde «cambio» → relee, enseña alerta y, en plan, vuelve a aceptar el acuerdo · :139-141 → apartar/ApartarL.tsx:16
- [x] **Apartado creado** · `mandarApartado` ok → vacía el carrito local y va a `/apartado/{numero}` · :135-137 → apartar/ApartarL.tsx:16
- [x] **Reintento** · guarda el intento (`guardarIntento`) y lo olvida al terminar (`olvidarIntento`) · :130-133 → apartar/ApartarL.tsx:16
- [x] **Días y horas del encargo** · `fechasApartado` al cambiar lo apartado · :81-87 → apartar/ApartarL.tsx:16
- [x] **Total con impuesto y envío** · `verCuenta` al cambiar forma, dirección o artículos · :100-104 → apartar/ApartarL.tsx:16

### 17. Rentar.tsx (ruta `/n/{id}/rentar?a=`: renta de herramienta o vehículo)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/rentar/Rentar.tsx`. Sin gancho. Página: `rentar/page.tsx` (sin `?a=` → `/n/{id}?tab=shop`).

- [x] **Dónde la recoges** · siempre · nombre y dirección del negocio · «Te la guardan 48 horas» · «Cómo llegar» (si la dirección se da al confirmar, no sale) · «La dirección se ve al confirmar» · :86-97 → rentar/RentarL.tsx:11
- [x] **¿Cuántos días?** · siempre · 1, 2, 3 o «Semana (paga 5 días)» · el precio se calcula en la vista (semana = 5 días) · :99-102 → rentar/RentarL.tsx:11
- [x] **¿Cuándo la recoges?** · siempre · días con horario (hoy, mañana o día; 24 horas, hasta la hora de cierre o rango) · «El negocio no abre en los próximos días. Llámalo.» si vacío · :103-111 → rentar/RentarL.tsx:11
- [x] **Tarjeta (se cobra al recoger)** · `o.tarjeta` y `pago` · «Agregar tu tarjeta» / «Elegir tu tarjeta» · si el banco la rechazó: «TU BANCO LA RECHAZÓ · CAMBIA DE TARJETA» · «HOY NO SE COBRA NADA» · abre MetodoPago (guardar siempre) · :112-120 → rentar/RentarL.tsx:11
- [x] **Sin renta en la app** · no `o.tarjeta` o sin pago · «Este negocio todavía no renta en la app. Llámalo para apartarla.» · :120 → rentar/RentarL.tsx:11
- [~] **Cómo se cobra (5 pasos)** · siempre · hoy no se cobra nada; al recogerla se cobra la renta y se retiene el depósito; devolución y depósito; días tarde (24 h para decir si no estás de acuerdo; si callas, se cobra) · sin depósito: textos «se arregla en el local»; vehículo: licencia y 21+, millas incluidas y milla de más · :55-68, :121-125 → rentar/RentarL.tsx:11 — en gris bajo el total; lo del vehículo, en «Para manejarlo» (rentar/RentarL.tsx).
- [x] **Nota de retención** · con depósito · «Lo retenido no es un cobro: el depósito vuelve a tu tarjeta…» · :124 → rentar/RentarL.tsx:11
- [x] **Barra (móvil) y bloque (desk)** · siempre · «TE FALTA · …» (fecha, tarjeta), «HOY NO SE COBRA NADA», botón: «Agregar/Elegir tarjeta» (si solo falta la tarjeta) o «Apartar · $X al recoger» → `apartarLaRenta` → `/renta/{numero}` · :71-77, :129, :127 → rentar/RentarL.tsx:11
- [x] **Error** · role=alert (texto del servidor; si la tarjeta falla, marca la tarjeta declinada; si cambió el precio, relee y avisa) · :126, :52-54 → rentar/RentarL.tsx:11
- [x] **Sin sesión** · al apartar → `/entrar?volver=…` · :46 → rentar/RentarL.tsx:11
- [x] **Clave de llave (S-65)** · `llave.hoja` · :130 → rentar/RentarL.tsx:11
- [x] **Hoja de tarjeta** · MetodoPago con «Se cobra al recoger la herramienta. Hoy no se cobra nada.» · :131-134 → rentar/RentarL.tsx:11

### 18. Plan.tsx (ruta `/n/{id}/plan?s=`: empezar el plan de visitas del hogar)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/plan/Plan.tsx`. Sin gancho (usa `useOficio` de Oficios.tsx). Página: `plan/page.tsx` (sin servicio tipo plan o no hogar → `/n/{id}?tab=svc`).

- [x] **Tu casa** · siempre · «OBLIGATORIO» / «TU CASA» · dirección y meta · compatibilidad de zona (texto de punto de servicio) · «Cambiar» / «Agregar» → hoja de casa (HojaCasa) · :83-91 → plan/PlanL.tsx:14
- [x] **¿Qué día? (día fijo)** · `o.dias` con datos · chips de día de la semana · cambia el día y reinicia la fecha · :94-98 → plan/PlanL.tsx:14
- [x] **Sin días para la primera visita** · `o.dias` vacío · «Ahora mismo no hay días…» · con teléfono: botón «Llamar» (`tel:`) · `data-pieza="plan-sin-dias"` · :99-104 → plan/PlanL.tsx:14
- [x] **Primera visita (radios)** · día elegido · hasta 3 fechas con ventana de 2 horas («La más cercana» en la primera) · :105-114 → plan/PlanL.tsx:14
- [x] **Qué quieres que revisen (opcional, 300)** · siempre · :115-120 → plan/PlanL.tsx:14
- [x] **Cómo entrar si no estás (100)** · siempre · :121-124 → plan/PlanL.tsx:14
- [x] **Tarjeta del plan** · `o.tarjeta` y `pago` · «SE COBRA $X CADA MES · HOY NADA» (o «…EL DÍA DE CADA VISITA») · «Elige tu tarjeta» · declinada: «TU BANCO LA RECHAZÓ…» · sin tarjeta en app: «Este negocio todavía no cobra planes en la app. Llámalo para empezar.» · :125-133 → plan/PlanL.tsx:14
- [~] **Cómo funciona (4 puntos)** · siempre · visitas el mismo día en franja de 2 h · primer cobro (fecha) y luego cada mes · si no llegan, la visita se repone una vez al mes sin costo · cambiar o cancelar desde el plan · :134-137, :59-65 → plan/PlanL.tsx:14 — sin tarjeta aparte: en gris bajo el total.
- [x] **Barra (móvil) y bloque (desk)** · «TE FALTA · …» (casa, compatibilidad, día, tarjeta) · «HOY NO SE COBRA NADA · CANCELAS CUANDO QUIERAS» · «Próximo cobro» (`data-pieza="plan-cobro"`, sin plan mensual) · botón «Empezar el plan · $X/mes» → `empezarElPlan` → `/plan/{numero}` (`?bajo=1` si aplica) · :66-73, :141, :139 → plan/PlanL.tsx:14
- [x] **Error y precio vigente** · role=alert; si el precio cambió, se enseña el nuevo · :138, :56 → plan/PlanL.tsx:14
- [x] **Hoja de tarjeta** · MetodoPago con «Se cobra cada mes el mismo día. Cancelas cuando quieras.» · :144-147 → plan/PlanL.tsx:14
- [x] **Hoja de casa y clave (S-65)** · HojaCasa y `llave.hoja` · :142-143 → plan/PlanL.tsx:14
- [x] **Sin sesión** · al empezar → `/entrar?volver=…` · :49 → plan/PlanL.tsx:14

### 19. Pieza.tsx (ruta `/n/{id}/pieza?s=`: preguntar por una pieza o llantas, auto)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/pieza/Pieza.tsx`. Sin gancho. Página: `pieza/page.tsx` (sin servicio de auto, sin cotización o sin pieza ni llanta → `/n/{id}?tab=svc`; `maxN` entre 1 y 3; `apagado` si el negocio tiene la pregunta apagada).

- [x] **Servicio (cabecera)** · siempre · nombre · «LA MISMA PREGUNTA A CADA UNO» · «GRATIS · NO TE COMPROMETE» · :73-76 → pieza/PiezaL.tsx:13
- [x] **Aviso apagado** · `apagado` · «Por ahora no se puede preguntar por una pieza en la app.» (role=status) · :78 → pieza/PiezaL.tsx:13
- [x] **Tu vehículo** · `vehM` ≠ «no» · «OBLIGATORIO» / «OPCIONAL» / «TU VEHÍCULO» · abre la hoja de vehículo (HojaVehiculo) · compatibilidad (`compatVeh`) · :79-91 → pieza/PiezaL.tsx:13
- [x] **Tamaño de tu carro (c / s / v)** · pide tamaño y no hay vehículo · al elegir, vuelve a pedir la lista de negocios por tamaño (`negociosPorTamano`) · :92-95 → pieza/PiezaL.tsx:13
- [x] **Llantas (medida, cantidad, nuevas o usadas)** · servicio con llantas (`admiteLlanta`) · medida (ej. 225/65R17, validada; si es LT → llamar), cuántas (1 a LL_TOPE) y nuevas / usadas / me da igual (obligatorio) · nota (máx. PZ_NOTA_MAX) · :96-112 → pieza/PiezaL.tsx:13
- [x] **Pieza (no llantas)** · pieza (texto con mín. y máx.), número de parte (opcional), lado o posición (chips toggle), VIN de 17 caracteres (opcional; solo mayúsculas y números) y nota · :113-133 → pieza/PiezaL.tsx:13
- [x] **Sobre tu pedido (preguntas del servicio)** · el servicio tiene preguntas · `PreguntasServicio` · :134-137 → pieza/PiezaL.tsx:13
- [x] **Fotos (opcional, máx. PZ_FOTOS_MAX)** · sube (sin sesión → entrar) · quitar · aviso «Que no se vea la placa en las fotos» · :138-147 → pieza/PiezaL.tsx:13
- [x] **¿A quién se lo mandas? (hasta maxN)** · lista de negocios de piezas (`cands`), con foto, millas o «Misma ciudad» · «el de la ficha» para el negocio actual · desactivado si no atiende la pregunta o si ya llegó al máximo («Ya elegiste N») · «Todos son de tu ciudad. Guarda un lugar en Mi cuenta para ver las millas.» · sin negocios: «Ahora no hay negocios de piezas que reciban esta pregunta» / «Por ahora no hay negocios para elegir.» · :148-160 → pieza/PiezaL.tsx:13
- [~] **Cómo funciona (3 puntos)** · siempre · cada negocio responde en N horas; el precio vale N horas; apartas y pagas en caja · :161-165, :67-69 → pieza/PiezaL.tsx:13 — ahora es la lista «Es gratis» de tres puntos y su línea gris (limpio/Pide.tsx, GratisL).
- [x] **Barra (móvil) y bloque (desk)** · «TE FALTA · …» · botón «Preguntar por la pieza» o «Preguntar precio» (llantas) → `preguntarPieza` → `/pre/{numero}` · deshabilitado si falta algo o apagado · :168-173, :181, :182 → pieza/PiezaL.tsx:13
- [x] **Error** · role=alert · :165 → pieza/PiezaL.tsx:13
- [x] **Hoja de vehículo (HojaVehiculo)** · vin obligatorio si la pregunta lo pide · :183 → pieza/PiezaL.tsx:13
- [x] **Sin sesión** · subir foto o enviar → entrar · :50, :53, :58 → pieza/PiezaL.tsx:13

### 20. ver/Visita.tsx y ver/ElegirHora.tsx (pedir visita, prueba de manejo, cita, llamada)

Ruta: `/home/user/tolatino/apps/web/app/(app)/n/[id]/ver/`. Sin gancho. Página `ver/page.tsx`: sin `?item=` → `/n/{id}`; si ya hay visita viva → `/vis/{numero}`.

#### Visita.tsx (`Visita`, L42 · «APP-NEG-VISITA» móvil / desktop)
- [~] **Tarjeta del bien** · siempre · nombre, «Apartado en persona», precio (Para mudarte, En la puerta o Precio) · «Cambiar» → vuelve a la ficha · :90-98 → ver/VisitaL.tsx:13 — sin botón «Cambiar»: se vuelve con la flecha.
- [x] **Día y hora (ElegirHora)** · no bloqueado · días con horas libres; horas con «QUEDAN n», «LIBRE» o «TOMADA» (no se pueden elegir) · :106-118 → ver/VisitaL.tsx:13
- [x] **Bloqueado** · `tope` (ya se usaron las solicitudes del mes), `pausa` (no recibe solicitudes) o sin horas · texto según caso («Llama al lugar: te dicen las horas.») + botón «Llamar» si hay teléfono · :108-114 → ver/VisitaL.tsx:13
- [x] **Nota de llamada** · llamada (cita telefónica) · «Es la hora en que te llaman…» · :117 → ver/VisitaL.tsx:13
- [x] **Prueba en casa (calle y código postal)** · `casa` del negocio · toggle «Prueba de manejo en tu casa» · calle (≥4) y ZIP (5 dígitos) obligatorios si está encendido · :119-126 → ver/VisitaL.tsx:13
- [x] **Línea fija del negocio** · siempre · :89, :127 → ver/VisitaL.tsx:13
- [x] **Resumen (paso 2)** · PROPIEDAD / CARRO / SERVICIO, DÍA o TE LLAMAN, DÓNDE, precio · :134-139 → ver/VisitaL.tsx:13
- [x] **Cómo se paga (ResumenPago)** · «HOY PAGAS $0» · «Si la rentas o compras» / «Si lo compras» / «Si lo tomas» / «En el lugar» · :140-146 → ver/VisitaL.tsx:13
- [~] **Bueno saber** · línea fija, «No piden seguro social», «Lo que piden», «Los papeles se llevan en persona», NO PAGUES, dirección al confirmar, «Cancelar es gratis, con un toque» · lote: SIN_MOVERLO · prueba de manejo: licencia y checkbox «Tengo licencia vigente» obligatorio · :147-164 → ver/VisitaL.tsx:13 — sin tarjeta aparte: en gris bajo el total.
- [x] **Carro a cambio (trade-in, toggle)** · el negocio lo acepta (`trade`) · año (4), millas (con validación), marca, modelo · :167-175 → ver/VisitaL.tsx:13
- [x] **Nota (200)** · todo menos Bienes Raíces (`rubro`) · :176-182 → ver/VisitaL.tsx:13
- [x] **Avisos (SMS, toggle)** · «Te avisamos en Avisos cuando confirmen y 2 horas antes de ir» (o de la llamada) · :183 → ver/VisitaL.tsx:13
- [x] **Pie de vivienda justa** · solo visita de propiedad (`que` visita), paso 2 y no bloqueado · :195, :212 → ver/VisitaL.tsx:13
- [~] **Barra (móvil)** · no bloqueado · «HOY PAGAS $0» · botón «Continuar» / «Enviar solicitud» → `pedirVisitaAccion` → `/vis/{numero}` · :198-204 → ver/VisitaL.tsx:13 — una sola página, sin pasos ni «Continuar»; el botón dice lo que falta.
- [~] **Errores** · role=alert · precio cambió → refresca (`refrescar`) · hora tomada → vuelve al paso 1 · :74-77, :186 → ver/VisitaL.tsx:13 — ya no hay paso al que volver: el aviso sale junto al botón, en la misma página.
- [x] **Desktop (aside)** · resumen, pago y botón «Enviar solicitud» · :206-227 → ver/VisitaL.tsx:13
- [x] **Sin sesión** · enviar → `/entrar?volver=…` · :67 → ver/VisitaL.tsx:13
- Cada paso del móvil se cambia con el botón de atrás del encabezado (StepHeader) · :191-192

#### ElegirHora.tsx (`ElegirHora`, L14 · exportada `horaLibre`)
- [x] **Días (chips)** · días que tienen horas · el elegido se marca · :31 → ver/VisitaL.tsx:13
- [x] **Horas (radios)** · horas del día elegido · «QUEDAN n» / «LIBRE» / «TOMADA» (la tomada se ve pero no se elige) · :17-27, :33 → ver/VisitaL.tsx:13
- Usada también por «Cambiar la hora» de una visita ya pedida (vis/[num]/cambiar, fuera de este carril).

### 21. PedidoMercado.tsx y PedidoMayoreo.tsx (rutas `/n/{id}/mercado` y `/n/{id}/mercado?may=1`)

NOTA: estos dos archivos NO se leyeron completos (solo grep de exports y atributos). Lo que sigue sale de la grep; falta la lista de funciones detallada.
- [~] **PedidoMercado (pantalla del pedido de mercado)** · `mercado/page.tsx` sin `?may=1` y con datos del mercado (si no, `/n/{id}`) · export `PedidoMercado({o, es, yo, pago})` (PedidoMercado.tsx:37) · secciones: «Pedido del mercado · tu pedido» (:155), «· cuándo» (:194), «· revisa» (:206), barra «· barra» (:256); pantalla `APP-NEG-MERC-PEDIDO` (:245); aviso «te falta» `data-te-falta` (:261) → mercado/MercadoL.tsx:18 — la cantidad se cambia ahí mismo (mercado/MercadoL.tsx).
- [x] **PedidoMayoreo (pedido por caja)** · `mercado/page.tsx?may=1` · si no hay catálogo o el mes está lleno → `/n/{id}` (page.tsx:22-23) · export `PedidoMayoreo({cat, es, yo, pago, comprador})` (PedidoMayoreo.tsx:34) · líneas `data-linea` (:120), «Mayoreo · tarjeta» (:167), barra «Pedido al por mayor · barra» (:208), hoja «Mayoreo · datos de tu negocio» (:245); pantalla `APP-NEG-MAY-PEDIDO` (:196) → mercado/MayoreoL.tsx:22
- [x] **Pago** · la página pasa tarjetas y llave solo si el modo de pago no está apagado y el mercado cobra con tarjeta (page.tsx:25, :31) → mercado/MercadoL.tsx:18

### 22. Páginas de ruta (mercado/, apartar/, rentar/, plan/, ver/, pieza/) y entrada de pagar/

Rutas bajo `/home/user/tolatino/apps/web/app/(app)/n/[id]/`. Todas `force-dynamic`. Sin sesión, ver no pide cuenta; enviar sí (en todas las pantallas).

- [-] **mercado/page.tsx** · `?may=1` → PedidoMayoreo · sin `may` → PedidoMercado · redirect a `/n/{id}` si no hay mercado o mayoreo lleno · :18-32 → Página del servidor, la misma para los dos diseños.
- [-] **apartar/page.tsx** · redirect a `/n/{id}` si no hay apartado · pago (tarjeta y llave) solo si la tienda envía, tiene plan, cobra en línea lo que se recoge o tiene encargos · dirección de envío (`dirEnvio`) si envía y hay sesión · zona horaria de la tienda · :16-26 → Página del servidor, la misma para los dos diseños.
- [-] **rentar/page.tsx** · `?a=` obligatorio; si no → `/n/{id}?tab=shop` · pago si el modo no está apagado · :15-21 → Página del servidor, la misma para los dos diseños.
- [-] **plan/page.tsx** · `?s=` con servicio tipo plan; si no hay negocio (`op`) → 404; si no puede, no es hogar, o no hay servicio/opciones → `/n/{id}?tab=svc` · :16-25 → Página del servidor, la misma para los dos diseños.
- [-] **ver/page.tsx** · `?item=` con formato numérico; si no → `/n/{id}`; si la visita no existe → 404; si ya hay visita viva → `/vis/{numero}` · :14-21 → Página del servidor, la misma para los dos diseños.
- [-] **pieza/page.tsx** · `?s=` servicio de auto con pregunta o llantas; si no (sin cotización, o pregunta apagada en el negocio) → `/n/{id}?tab=svc` · maxN entre 1 y 3 · candidatos (`candidatosPz`) vacío si la pregunta está apagada · :17-24 → Página del servidor, la misma para los dos diseños.
- [-] **pagar/page.tsx (solo entrada; lo demás es de otro carril)** · sin nombre en la cuenta → `/entrar?volver=/n/{id}/pagar` · menú vacío o no existe → `/n/{id}?tab=menu` · tarjeta solo si el negocio cobra con tarjeta (y modo no apagado) · aviso de alergias (`alergiasDe`) · acepta términos vigentes · :19-32 → Es de n/[id]/pagar (otro equipo).
- [-] **pagar: ParaParada y AlergiaPedido** · ParaParada está en Paradas.tsx (sección 7); AlergiaPedido.tsx no se leyó → Es de n/[id]/pagar (otro equipo).

### 23. Piezas compartidas que estas vistas usan (no son de este carril; solo se nombran)

- Kit4i.tsx: Top, Nota, Fila, Lista, Resumen, Riel, Barra, Caja, Renglon, Datos, Hoja, Item/Td/Cta (lo pintan Dealer, Inmueble y CuotaCasa). Solo grep, no leído.
- ParaTi.tsx (dentro de la hoja del carro), Corazon.tsx (CorazonGuardar, useGuardados), Lleva.tsx, FotosPlato.tsx, PrecioAntes.tsx, ReportarContenido.tsx: no leídos (solo se ve su uso).
- Oficios.tsx (`useOficio`, `HojaCasa`, `HojaVehiculo`, `PreguntasServicio`, `compatVeh`, `compatCasa`): no leído.
- Ficha.tsx y FichaNueva.tsx: no leídos enteros; solo grep de montajes y de `tab ===` (se cita la línea del montaje).

### 24. Vistas mezcladas con la lógica (sin gancho aparte)

- **TiendaTab** (Tienda.tsx:65): carrito, hoja, encargos y planes dentro de la vista; no hay gancho. Hay que sacar la lógica antes de pintar una vista nueva.
- **CamionPieza** (Paradas.tsx:26): estado de seguir y de elegir parada dentro; llama a la acción `seguir`.
- **PuestosFicha y Hoja de puesto** (Puestos.tsx:28, :109): filtros, cantidades, total y llave S-65 dentro; sin gancho.
- **MeMenu, MeResumen y HojaMerc** (Mercado.tsx:166, :347, :243): MeMenu y MeResumen tienen estado local (sección, FAQ); HojaMerc tiene su selección y calcula la retención (estimado + 10 %) en la vista.
- **MayCatalogo** (Mayoreo.tsx:75): calcula el precio por escalón y tiene estado de «abierto» dentro.
- **CuotaCasa** (CuotaCasa.tsx:16): estado de enganche, tasa y plazo, y el cálculo (cuotaCasa) dentro.
- **FogonPieza** (FogonPieza.tsx:15): calcula las fechas y la frase del plazo dentro.
- **Apartar, Rentar, Plan, Pieza, Visita** (apartar/Apartar.tsx:44, rentar/Rentar.tsx:30, plan/Plan.tsx:32, pieza/Pieza.tsx:29, ver/Visita.tsx:42): pantallas enteras con estado, validación y acciones dentro; no tienen gancho.
- **PedidoMercado y PedidoMayoreo**: no leídas completas (ver sección 21).
- Sin problema de mezcla (vista pura con gancho): MenuCliente (todas sus piezas reciben `mn`), BuscaMenu, RsvTab/RsvRiel/RsvRapida/RsvBarra (reciben `v`), Dealer y Inmueble (reciben `v` de su gancho, aunque DlHoja e InmHoja tienen su propio cálculo de texto).

### ATTRS
data-agotado -> (sin prueba)
data-avisos-drive -> error-a-la-vista.cjs, mer0-envio-ui.cjs, ped9dd7.cjs
data-bajo-campo -> error-a-la-vista.cjs
data-bloque -> app8e.cjs, c6-dieta-ui.cjs, cms9f.cjs, sugerido-de-producto.cjs, tarjeta-hoja.cjs, vec9m.cjs
data-busca-menu -> c6-busca-menu.cjs, c6-fuera-hora.cjs
data-busca-nada -> c6-busca-menu.cjs
data-caidos -> c6-busca-menu.cjs
data-caja -> mer0-envio-ui.cjs, prd3-mayoreo-ui.cjs
data-cajas -> (sin prueba)
data-cambios -> tie0-tienda-ui.cjs
data-camion -> camion-ui.cjs
data-campo -> prd2-comida-ui.cjs
data-cant -> llanta-cantidad-ui.cjs, llanta-medida-ui.cjs
data-cargos-info -> din9sf-cargos.cjs
data-chip -> cat019.cjs, fic9cab.cjs
data-comida-semana -> semana-ui.cjs
data-corte -> (sin prueba)
data-dia-elegido -> (sin prueba)
data-dieta -> c6-busca-menu.cjs, c6-filtros-dieta.cjs
data-dieta-nota -> c6-busca-menu.cjs
data-encargo-como -> (sin prueba)
data-encargo-condiciones -> prd2-comida-ui.cjs, prd2-tiendas-ui.cjs, prd2b-ui.cjs
data-encargos-abiertos -> (sin prueba)
data-escalones -> (sin prueba)
data-fogon-pieza -> fogon-f3-ui.cjs
data-fotos -> c6-busca-menu.cjs, tie0-tienda-ui.cjs
data-fotos-plato -> c6-busca-menu.cjs
data-guardar-plato -> guardar-al-volver.cjs, plat9t.cjs
data-linea -> prd1-corte-ui.cjs
data-lista-menu -> (sin prueba)
data-llanta -> (sin prueba)
data-llenos -> prd2-comida-ui.cjs
data-local -> (sin prueba)
data-may-cajas -> prd3-mayoreo-ui.cjs
data-may-cambios -> prd3-mayoreo-ui.cjs
data-may-condiciones -> (sin prueba)
data-may-negocio -> prd3-mayoreo-ui.cjs
data-may-pago -> prd3-mayoreo-ui.cjs
data-may-revisar -> prd3-mayoreo-ui.cjs
data-may-total -> (sin prueba)
data-mchips -> fic9cab.cjs
data-medida -> llanta-medida-ui.cjs
data-menu -> apt4q.cjs, env4q.cjs, fic008.cjs, lay4r.cjs, res4s.cjs, tie0-tienda-ui.cjs (+2)
data-merc-lleno -> mer0-envio-ui.cjs
data-mezcla -> (sin prueba)
data-msec -> a11y9c.cjs, fic9cab.cjs, menu2b.cjs, vec9m.cjs
data-no-se-pide -> c6-fuera-hora.cjs
data-nota-encargo -> (sin prueba)
data-pantalla -> a11y9c.cjs, alta-auto.cjs, app8e.cjs, ayu4f.cjs, ayu4g.cjs, ayu4if.cjs (+42)
data-para-cuando -> camion-ui.cjs, fogon-f1-ui.cjs, prd2-comida-ui.cjs, prd2-tiendas-ui.cjs, prd2b-ui.cjs, prd3-mayoreo-ui.cjs
data-parada -> camion-ui.cjs, doc-parada.cjs
data-parada-cerrada -> camion-ui.cjs
data-pasteles-medida -> (sin prueba)
data-personaliza-otra -> prd2-comida-ui.cjs
data-personalizado -> prd2-comida-ui.cjs
data-pieza -> auto-etiqueta-y-punto-ui.cjs, autos-segunda.cjs, bus9t.cjs, cat9n2.cjs, cita-silencio-respuestas.cjs, cita-silencio.cjs (+30)
data-precio-antes -> fic008.cjs, ofe9n.cjs
data-puesto -> prd3-puestos-ui.cjs
data-reportar -> (sin prueba)
data-retiro -> (sin prueba)
data-screen-label -> a1-ui-cliente.cjs, a1-ui-panel.cjs, a11y9c.cjs, a2-ui-panel.cjs, alta-auto.cjs, alta-catalogo.cjs (+194)
data-siguiente -> (sin prueba)
data-sin-envio -> mer0-envio-ui.cjs
data-solo-recoger -> mer0-envio-ui.cjs
data-te-falta -> mdo9w11.cjs
data-total-linea -> prd1-corte-ui.cjs
### LABELS
APP-NEG-AUTO-PIEZA -> (sin prueba)
APP-NEG-HOGAR-PLAN -> (sin prueba)
APP-NEG-RENTAR -> (sin prueba)
APP-NEG-TIENDA-APARTADO · desktop -> prd2-tiendas-ui.cjs
APP-NEG-TIENDA-APARTADO · móvil -> apt4f.cjs, apt4q.cjs, env4q.cjs, lay4r.cjs, ofe9n.cjs, prd1-pagar-ui.cjs
APP-NEG-VISITA · desktop -> (sin prueba)
APP-NEG-VISITA · móvil -> (sin prueba)
Apartado · acuerdo del plan -> (sin prueba)
Apartado · barra -> (sin prueba)
Apartado · cuándo pagas -> (sin prueba)
Apartado · cómo lo recibes -> (sin prueba)
Apartado · envío -> (sin prueba)
Apartado · tarjeta del encargo -> prd2-tiendas-ui.cjs
Apartado · tu plan -> (sin prueba)
Ficha · Tienda · columna -> tie1-encender.cjs
Ficha · al por mayor -> (sin prueba)
Ficha · autos · desktop -> (sin prueba)
Ficha · barra de la tienda -> tie1-encender.cjs
Ficha · barra de pedido -> a11y9c.cjs, cambio2k.cjs, menu2b.cjs, rsv2e.cjs, rsvpanel.cjs
Ficha · barra del mayorista -> (sin prueba)
Ficha · barra del mercado -> (sin prueba)
Ficha · barra del pedido -> a11y9c.cjs, alta-delivery.cjs, dlv2f4.cjs, fic9cab.cjs, menu2b.cjs, pedidos2c.cjs
Ficha · bienes raíces · desktop -> (sin prueba)
Ficha · menú -> a11y9c.cjs, fic008.cjs, fic9cab.cjs, menu2b.cjs
Ficha · menú · desktop -> menu2b.cjs
Ficha · menú · tu pedido -> menu2b.cjs
Ficha · mercado de agricultores -> (sin prueba)
Ficha · ordenar al por mayor -> (sin prueba)
Ficha · pedido al por mayor · columna -> (sin prueba)
Ficha · pedido del mercado · columna -> (sin prueba)
Ficha · productos · desktop -> (sin prueba)
Ficha · productos · lo más pedido -> (sin prueba)
Ficha · reservaciones · desktop -> (sin prueba)
Ficha · reservaciones · tu mesa -> rsv2e.cjs
Ficha · reservar mesa -> rsv2e.cjs
Ficha · tienda -> apt4f.cjs, apt4q.cjs, env4q.cjs, lay4r.cjs, ofe9n.cjs, renta4f.cjs
Ficha · tienda · lo más pedido -> (sin prueba)
Ficha · tu pedido del mercado -> (sin prueba)
Ficha · ver pedido del mercado -> fic008.cjs
Mayoreo · datos de tu negocio -> (sin prueba)
Mayoreo · tarjeta -> (sin prueba)
Menú · plato y opciones -> menu2b.cjs
Menú · plato · desktop -> bus9t.cjs, menu2b.cjs, plat9t.cjs
Menú · tu pedido -> a11y9c.cjs, dlv2f4.cjs, menu2b.cjs, vec9m.cjs
Pedido al por mayor · barra -> (sin prueba)
Pedido del mercado · barra -> (sin prueba)
Pedido del mercado · cuándo -> merc-pausa.cjs
Pedido del mercado · revisa -> (sin prueba)
Pedido del mercado · tu pedido -> (sin prueba)
Pieza · barra -> (sin prueba)
Plan · barra -> (sin prueba)
Plan · tarjeta -> (sin prueba)
Producto · Mercados -> plat9t.cjs, prd1-corte-ui.cjs
Propiedad · vivienda justa -> (sin prueba)
Puesto · apartar -> (sin prueba)
Rentar · barra -> (sin prueba)
Rentar · tarjeta -> (sin prueba)
Resumen desktop · lista -> (sin prueba)
Resumen desktop · menú -> (sin prueba)
Resumen desktop · productos -> (sin prueba)
Resumen · al por mayor -> (sin prueba)
Resumen · cómo se cobra lo que va por peso -> (sin prueba)
Resumen · preguntas del mercado -> (sin prueba)
Resumen · ¿lo pesan delante de ti? -> (sin prueba)
Tienda · artículo -> apt4f.cjs, apt4q.cjs, env4q.cjs, lay4r.cjs, plat9t.cjs, res4s.cjs
Tienda · servicios -> tie1-encender.cjs, tie1b-cita.cjs
Tienda · tu apartado -> (sin prueba)
Tienda · ver lo que apartas -> fic008.cjs
Visita · barra -> (sin prueba)
Visita · bueno saber -> (sin prueba)
Visita · carro a cambio -> (sin prueba)
Visita · prueba en casa -> (sin prueba)
```

## visita/ (Visita, CambiarHora, VisitaGarantia)
### Visita
- [~] servicio con foto, opciones, extras, tarifa y depósito; «Cambiar» (v) — sin botón «Cambiar»: se vuelve con la flecha.
- [x] aviso «Con tu pre-estimado / traslado / presupuesto» (c)
- [x] tu vehículo / tu casa: agregar, cambiar, fijo por cotización, «Ya no está guardada», si sirve o no y por qué, notas de casa y carro fijo (v agregar; c lo demás)
- [x] tamaño del carro con precio · medida con «No sé la medida», total y nota de unidad · cantidad con mínimo de horas · medida de llantas con «No la sé» (c)
- [x] luces, dónde es, qué pasa con contador, fotos (opcional o al menos una), preguntas, seguro, aviso del trabajo (v áreas, nota y fotos; c lo demás)
- [x] recoger y entregar con millas (c) · dónde está el carro, con LugarL (v)
- [x] día, franja u hora, sin horas con «siguiente día libre», baja las horas, cuándo elegido, días en el taller (v día y franja; c lo demás)
- [x] ¿vas a estar en casa? y cómo entrar (v)
- [x] resumen, plazo de respuesta, precio, cómo se cobra, tarjeta, casos del depósito (v sin depósito; c con depósito)
- [x] permiso del landlord (c), piezas viejas, recordatorio (v)
- [x] lo que falta, error de envío, «Elegir/Agregar tarjeta», enviando; hojas de carro, casa, verificación, llave y método de pago (v casa; c lo demás)
### CambiarHora (c: la base local no tiene una cita que cambiar)
- [x] aviso en sus 3 formas · no se puede, con Llamar y Mensaje · día, franja/hora, vacío y siguiente día · resumen y lo que no cambia · lo que falta, error, enviando
### VisitaGarantia (c: la base local no tiene una garantía aceptada)
- [x] sin cargo, con su cita · no se puede: Llamar, Mensaje, Pedir revisión · día y franja · acceso y landlord · lo que cubre y «¿Necesitas algo más?» · hoja de la llave
- [~] cambió: el enlace de arriba en computadora decía «Tu cita», «Tu solicitud» o el negocio; ahora es la flecha «Volver» del marco, al mismo sitio

## consulta/
- [x] tu seguro, obligatorio: los de la cuenta, «No tengo seguro» con su precio, agregar, entrar (v sin sesión y hoja de agregar; c con seguros guardados)
- [x] si lo aceptan; no lo aceptan: pagar sin seguro y buscar otro lugar (c)
- [x] para quién, avisos de hijo y de otra persona, edad mínima (v para quién; c avisos) · motivo · nota con contador y borrado (v)
- [x] con quién (c) · día, hora, tope, vacío y siguiente día (v día y hora) · lista de espera (c) · duración e idioma (v)
- [x] emergencia 911, resumen, plazo, precio, sesión del paquete, precio que se pregunta, cómo se paga (v lo básico; c paquete y precio que se pregunta)
- [~] visitas y qué traer, con piezas nuevas (c) · intérprete (c) · avisos y bueno saber (v) — «bueno saber» ya no es tarjeta: en gris bajo el total.
- [x] hoy pagas, nota del pie, lo que falta, error, enviando · hoja del seguro (v)
- [x] CambiarHora también aquí (c)

## preestimado/
- [x] servicio, negocio, gratis sin compromiso (v) · vehículo / casa, obligatorio u opcional, si sirve (v agregar; c lo demás) · dónde está el carro (c aquí; v en visita) · tamaño (c)
- [x] qué le pasa, luces, nota con contador, código del escáner (v) · áreas, marca y edad del equipo (c, Hogar)
- [x] fotos 0/6; sin sesión manda a entrar (v) · preguntas y aviso del trabajo (c)
- [~] para cuándo · cómo funciona · es un rango (v) · lo que falta (v) · error, enviando (c) · hojas de carro y casa — «cómo funciona» es ahora la lista «Es gratis» con su línea gris.

## tramite/
- [x] puede hacerlo por ley y qué no puede · cómo la quieres · qué pasa con tu trámite (v) · aviso de fecha límite (c)
- [x] opciones obligatorias con precio · preguntas (c) · nota con contador y borrado (v)
- [x] con quién y su licencia · día y hora (v) · tope, vacío, siguiente día, llamar a la oficina (c)
- [~] resumen, precio, cómo se paga, bueno saber, avisos (v) · plazo de respuesta · hoy pagas, lo que falta (v) · error, enviando (c) — «bueno saber» ya no es tarjeta: en gris bajo el total.

## fotos (GaleriaL)  [x]=conservado
[x] volver (aria = nombre del negocio)  [x] ojo (N fotos)  [x] título (nombre en teléfono, t.titulo en computadora)  [x] sección y subtítulo
[x] cuadrícula (mosaico) con aria "i / n"  [x] visor role=dialog, data-screen-label "Galería · foto", data-escape  [x] del negocio + i/n, cerrar
[x] flechas, deslizar, teclado (gancho)  [x] pista (computadora)  [x] Reportar foto / ya reportada  [x] sin sesión → Entra
[x] hoja: motivos radio, nota 200, error, enviar/cancelar, enviado + listo (ahora con Hoja)
Falta en el servidor: categorías de foto para filtros (Airbnb/Yelp); fotos de vecinos.

## resena (EscribirL)
[x] volver, título Escribir/Editar  [x] negocio (logo, nombre, meta)  [x] estrellas 1-5 (aria "n ★", data-screen-label) + palabra
[x] ¿sobre qué visita? radios (deshabilitado al editar), Verificada/Visitante, nota de verificación
[x] lo que importa por rubro + datos del pedido/cita (no editables) + nota  [x] recomiendas  [x] texto 20-1000, contador, aviso teléfonos/correos
[x] niños / iglesia (avisos, sin fotos)  [x] fotos hasta 6, quitar  [x] calificación baja + botones de Ayuda  [x] reglas  [x] error  [x] falta / se publica al instante
[x] Así la van a ver (computadora)  [x] Publicar / Guardar cambios  [x] data-screen-label "Reseña · barra"
Cambio: el error sale junto al botón (antes arriba); etiqueta desktop/móvil la da Flujo.

## resena/tuya (TuyaL)
[x] volver  [x] aviso tras publicar/actualizar  [x] estado (rótulo, título, texto; pub/rep/disp/kept/hid)  [x] tarjeta como la ven (VistaResena)
[x] pasos con hora  [x] editar hasta (fecha)  [x] Editar (deshabilitado si no puede)  [x] Borrar con confirmación  [x] error  [x] Ver en la página  [x] data-screen-label

## pieza (PiezaL)
[x] volver, título (pieza o llantas), servicio  [x] gratis / misma pregunta  [x] apagado  [x] vehículo (obligatorio/opcional, compatibilidad, hoja)
[x] tamaño  [x] llantas: medida (data-medida), cantidad (data-cant), nuevas/usadas, nota  [x] pieza, número de parte, lado, VIN, nota
[x] preguntas del servicio  [x] fotos (4) y aviso de placa; sin cuenta → Entra  [x] a quién (checkbox, tope, millas/misma ciudad, el de la ficha, vacíos)
[~] cómo funciona (ahora la lista «Es gratis»)  [x] error  [x] te falta  [x] botón  [x] data-screen-label "Pieza · barra"
Visto solo con el servicio forzado en pieza/page.tsx (ya revertido): la base local no tiene servicios con subcategoría de piezas; lista de negocios candidatos sin ver.

## vacante (VacanteL)
[x] volver, compartir  [x] tu solicitud (estado, fecha)  [x] negocio, puesto, tipo y hace, pago, propinas, "Por hora, antes de impuestos."
[x] horario, días, idiomas, puestos  [x] el trabajo  [x] necesitas / te ofrecen  [x] aviso sin CV/SSN  [x] parecidas  [x] reportar  [x] guardar (aria, aria-pressed)
[x] Aplicar / Ver mi solicitud  [x] sin CV 1 minuto (computadora)  [x] barra "Vacante · barra"  [x] aviso de fallo

## aplicar (AplicarL)
[x] volver, negocio y puesto  [x] nombre, teléfono (ahora con rótulo visible)  [x] experiencia (radios)  [x] cuéntales 200
[x] días (marcados los del puesto), "Puedes todos los días", horario del puesto  [x] idiomas  [x] confirmar requisitos (checkbox)
[x] privacidad  [x] resumen (computadora)  [x] error  [x] falta / lo ves en tu solicitud  [x] Enviar solicitud  [x] "Aplicar · barra"

## /viaje
- [~](v) Foto, nombre, precio (persona/niño, caja, desde, hasta N personas, gratis), Cambiar — sin botón «Cambiar»: se vuelve con la flecha.
- [x](v) Asiento: adultos, niños, topes (14), maletas incluidas, maletas extra
- [x] Asiento de niño (sale con niños > 0 y si el negocio lo ofrece): no visto
- [x](v) Vehículo: personas y «Caben hasta» · Caja: 1 a 4
- [x](v) Mudanza: fotos n/6, subir, y sin sesión manda a entrar · quitar y «Subiendo…»: no vistos
- [x] Direcciones (radio, fuera de su zona apagada): no visto, la cuenta de prueba no tiene
- [x](v) Agregar otra dirección (guarda el borrador) / Entra para elegir tu dirección
- [x](v) Destinatario (5 campos, texto de privacidad) y «Lo que no se puede mandar» (role=switch, mismo nombre)
- [~](v) A dónde va · Nota n/200 · línea fija del precio cerrado en los pasos 1 y 2 — ya no hay pasos: sale una vez, en la única página.
- [x](v) 7 días, salidas u horas, tomadas apagadas, quedan N asientos y de dónde sale · día sin horas: no visto
- [x](v) Resumen, precio, cómo se paga, tarjeta, tu dinero caso por caso, Te avisamos (data-avisos-viaje)
- [x](v) Barra: monto, lo que falta, Agregar tarjeta · Enviando, error, tarjeta rechazada, hoja del banco: no vistos

## /fiesta
- [~](v) Foto, nombre, precio y detalle, depósito, Cambiar · texto de la visita — sin botón «Cambiar»: se vuelve con la flecha.
- [x](v) Evento (7), invitados (radiogroup, 6) · precio por invitados cuando la unidad es por persona, y «Caben hasta»: no vistos
- [x](v) Cuántas horas (mínimo), cuántas unidades · «Para N invitados: …»: no visto
- [~](v) Nota n/300 · línea fija en los pasos 1 y 2 — ya no hay pasos: sale una vez, en la única página.
- [x](v) Días (ocupados apagados), Otra fecha, tu fecha y si está libre, horas, cuánto dura · ocupada o «solo se vende los…»: no vistos
- [x] Dónde es la fiesta (direcciones, salones, agregar otra, van hasta N millas): no visto
- [~](v) Resumen, precio, cómo se paga, tu depósito caso por caso, bueno saber, recordatorio — «bueno saber» ya no es tarjeta: en gris bajo el total.
- [~](v) Hoja de tarjeta · atrás del teléfono vuelve un paso (history, igual que hoy): no probado a mano — ya no hay pasos: atrás vuelve a la ficha.
- [x] Enviando, error, tarjeta rechazada, hoja del banco: no vistos

## /inscribirme
- [~](v) Foto, nombre, precio, semanas, Cambiar · Para quién (radio) — sin botón «Cambiar»: se vuelve con la flecha.
- [x](v) Hijo: nombre de pila, edad o grado (uno borra al otro; la edad elige su banda), escuela solo si aplica, «Soy su mamá, papá o tutor legal», lo que no pedimos
- [x] Nivel y nombre del equipo: no vistos
- [~](v) Nota n/200 con su aviso (médico, cifrado, oficina) · línea fija en los pasos 1 y 2 — ya no hay pasos: sale una vez, en la única página.
- [x](v) Grupos con inicio, fin y cupos · edades con cupos, llenas apagadas · Pedir fecha (14, Más fechas, franja)
- [x] Sin grupos, «empiezas cuando te confirmen», lista de espera (anotarme, anotado, ofrecido): no vistos
- [~](v) Resumen, cómo se paga, bueno saber, avisos · contrato, cuota de inscripción y primera clase: no vistos — «bueno saber» ya no es tarjeta: en gris bajo el total.
- [x](v) Plan de pagos (role=switch «Plan de pagos»), cuotas con fecha, aceptar por escrito
- [x] Matrícula en la app (tarjeta y casos), tope del mes, Enviando, error (data-insc-error), hoja del banco: no vistos
