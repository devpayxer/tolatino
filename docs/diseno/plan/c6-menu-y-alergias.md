# C-6 · Menú completo y alergias (carril Comida 2, 23 dic 2026)

**Pedido.** `comida-completa.md`, C-6 (EA). Rama `claude/carril-comida2`, sobre `claude/carril-comercio`. Migraciones 0850–0869. Costo: 9 a 11 h, 21 % de los tokens de la semana.

**Lo que hay.** Siete marcas en `items.tags`, dos de ellas juntan dos alérgenos («Pescado o mariscos», «Maní o nueces»); una marca sin poner no se distingue de «no lleva». Un nivel de opciones, cada una una vez. Se
muestra una foto de las cinco. Lo que va por libra se pide en libras enteras. El precio se suma en dos sitios: `lib/pedir.ts` (cobra) y `MenuCliente.tsx` (enseña).

**Comparado (regla 4; leído por el buscador, no página por página).**
- **DoorDash** ([opciones](https://developer.doordash.com/docs/marketplace/explainers/menu_configuration_reference), [en pasos](https://help.doordash.com/en-us/merchants/article/editing-modifier-settings-on-your-menu)): máximo por grupo y por opción, y una opción que abre otro grupo.
- **Uber Eats** ([alergias](https://www.uber.com/blog/managing-allergy-requests-on-uber-eats)): la petición sale en rojo en la cocina y aparte en el recibo; el negocio contesta, y puede apagar la función.
- **Toast** ([alérgenos](https://support.toasttab.com/en/article/Configure-Allergens-on-Menu-Items), [en pasos](https://support.toasttab.com/en/article/Building-Nested-Modifiers?lang=en_US)): las opciones también llevan alérgenos; la que abre otro grupo se elige una sola vez. Combos y venta por peso: no se encontró fuente; se siguen las reglas de abajo.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Nueve alérgenos por separado (leche, huevo, pescado, mariscos, nueces, maní, trigo, soya, sésamo) y gluten, vegano, vegetariano, halal y picante. Cada uno: «sí», «no» o **no dicho** (no hay clave). Solo el negocio lo dice |
| 2 | Nunca se deduce un «no lleva»: ni de otra marca, ni de la descripción, ni del sugerido, ni de la carta leída. Lo contradictorio (vegano con leche; trigo sin gluten) no se guarda: se le pregunta al dueño |
| 3 | Lo marcado antes pasa tal cual cuando dice una sola cosa. «Pescado o mariscos» y «Maní o nueces» siguen diciendo eso hasta que el dueño separe cuál; mientras, cada uno cuenta como no dicho |
| 4 | Una opción también declara. Si lo elegido lleva algo, o no lo dice y el plato decía «no lleva», la hoja lo avisa: el «no lleva» del plato ya no vale para esa línea |
| 5 | «Sin maní» (buscar, categoría y dentro del menú) enseña solo lo declarado «no», y lo dice. El negocio sale si tiene un plato así que su ficha enseña (mismas puertas de `visible-publico.ts`) |
| 6 | El Compa dice solo lo declarado; si no está dicho, manda a preguntar al restaurante |
| 7 | El precio de una línea sale de **una sola función**, `lib/linea-menu.ts`: opciones, cantidad por opción, opción dentro de opción, combo y libras. La usan la pantalla y el servidor; decide el servidor, con lo que lee de la base |
| 8 | Opción dentro de opción: un nivel. La que abre otro grupo se elige una sola vez. Sin ciclos ni grupos de otro negocio (lo impide la base) |
| 9 | El máximo del grupo cuenta unidades («hasta 3», una puede ir doble si su tope lo permite) |
| 10 | Combo (Pro, EA-9): precio propio más lo que sume cada elección. Cada parte descuenta su inventario y, agotada, no se elige; si una obligatoria no tiene ninguna, el combo está agotado. Sin alcohol, 21+, encargos ni otro combo; todas de la misma clase de impuesto que el combo (`tax_class`, no el mismo porcentaje: dos clases pueden coincidir en un estado y no en otro), y si no, no se guarda ni se vende. Si el negocio deja Pro, no se vende. No junta alérgenos: enseña los de cada parte |
| 11 | Por libra: pasos de una, media o un cuarto, según el negocio. La línea guarda sus libras; total = (precio + opciones) × libras, redondeado una vez. Sin báscula ni cobro después: se cobra lo pedido |
| 12 | La petición de alergia (alérgenos y una nota corta) viaja con el pedido. La ven el cliente, quien atiende pedidos en ese negocio y el equipo si hay un caso; **nunca** el repartidor, DoorDash, un aviso, la reseña ni El Compa de otra persona. Entra en exportar y borrar la cuenta |
| 13 | Con petición, «aceptar solo» no acepta: una persona la acepta, propone un ajuste que el cliente aprueba, o la rechaza, y entonces no se cobra. El negocio puede no atenderlas, y se dice antes de pagar |
| 14 | La carta se lee con la IA de El Compa ya contratada (mismo único archivo que habla con el proveedor), con tope propio en Configuración y por negocio, y su interruptor. Sale un **borrador**: nada se publica sin que el dueño lo revise; lo ilegible queda vacío; nunca trae alérgenos. Sin llave o al tope, se dice y se escribe a mano |

## Piezas, en serie, y quién las hace
| | Pieza | Tablas (migración) | Archivos |
|---|---|---|---|
| 1 | Declarar y enseñar (opus) | 0850: `items.dietary` jsonb, su check y paso desde `tags`; 0851: su índice | nuevo `lib/dieta.ts`; `lib/menu.ts`, `lib/unidades-menu.ts`, `lib/compa/contexto-negocio.ts`, `Lleva.tsx`, `app/panel/Menu.tsx`, `acciones-menu.ts` |
| 2 | Buscar y filtrar (sonnet) | – | `lib/buscar.ts`, `buscar-platos.ts`, `busqueda-datos.json`, `categoria.ts`, `categoria-comida.ts`, la página de la categoría (dieta, envío y tiempo) |
| 3 | Buscador en el menú y varias fotos (sonnet) | – | nuevos `BuscaMenu.tsx` y `FotosPlato.tsx`; enganche en `MenuCliente.tsx` |
| 4 | Una función del precio; opciones en dos pasos y con cantidad (opus) | 0852: disparador sobre `option_groups.options` (`sub`, `max`, `dietary`) | nuevo `lib/linea-menu.ts`; editor de grupos, hoja del plato |
| 5 | Combos (opus) | 0853: `combo_slots`, `combo_slot_items` | `lib/combos.ts`, editor, hoja |
| 6 | Libra y media (sonnet) | 0854: `items.lb_step`; `operation_lines.lb` | editor, hoja |
| 7 | Petición de alergia (opus) | 0855: `operation_allergies` con RLS; ajuste en `menu_settings` | nuevos `lib/alergia-pedido.ts`, pieza del cliente y pieza del panel |
| 8 | Leer la carta (opus) | 0856: `menu_readings`, tope y reserva del gasto | nuevos `lib/carta-foto.ts` y su pantalla; `lib/compa/modelo.ts` (un uso más) |
| 9 | Enganche con el pedido, detrás de C-4a. Antes, una prueba compara con los platos de la semilla el total de hoy y el de `linea-menu.ts`: iguales al centavo | – | **De Productos:** `lib/pedir.ts`, `lib/pedidos.ts`, el pago, el tablero, y lo que copia líneas (repetir, reponer en `lib/ayuda.ts`) |
| 10 | Super Admin, ayuda ES/EN, capturas, revisión de dos miradas, prueba de punta a punta | – | `docs/ayuda/`, `pruebas/`, fragmentos de `guardianes/` |

Hasta la 9, las opciones en dos pasos, la cantidad por opción, los combos, las medias libras y la petición quedan **apagados con un solo interruptor** (`menu_completo`): el servidor de hoy no los sabe cobrar y el panel no los ofrece.

**Guardianes que nacen aquí (con su «al revés»):** `alergenoDeclarado` (2, 3, 5, 6), `precioDeLineaUno` (7, 10, 11), `alergiaPrivada` (12, 13), `cartaEsBorrador` (14).
