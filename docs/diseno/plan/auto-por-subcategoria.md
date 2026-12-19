# Plan · Servicios de Auto (NEG-AUTO) por subcategoría — 18 dic 2026 (aprobado por el fundador, decisión CR)

Sustituye, para Auto, el patrón único de taller de `fase4-hogar-auto.md`: el motor de cita y estimado se conserva y pasa a ser una de las 10 familias. La fuente del catálogo es `packages/db/catalogo/auto.json`.

## Lo que existe hoy (comprobado)
- 40 subcategorías NEG-AUTO-01..40 en `subcategories` (solo etiqueta: id, nombre, orden). 29 negocios demo, 142 servicios, 0 operaciones, 0 vehículos.
- Motor de taller completo y genérico: cita + depósito + estimado línea por línea + extras + pre-estimado con fotos (lib/citas-flujo.ts, solicitudes.ts, oficios*.ts, panel/Oficios.tsx). Compartido con Hogar.
- Servicios = `items` module 'svc' con svc_kind (fijo, desde, cotiza, diag, lav, goma, insp, grua) y svc_attrs. Sin vínculo servicio↔subcategoría.
- Hogar ya tiene emergencia «el primero que acepta» (mode em) y presupuesto a 3 negocios (mode pq) en lib/solicitudes.ts: reusables para Auto.
- Nada cambia por subcategoría en página, ficha, panel, admin, cuenta, pruebas ni ayuda. Plantillas de servicios: 2 listas fijas por regex en lib/onb/datos.ts.
- Fallos vistos: onb de Auto con «Barbería Don Fello»; NEG-AUTO-38 «deshuesadero» en minúscula; la cita no guarda el vehículo (det.veh) — por comprobar; compatibilidad solo validada en pantalla; Mi cuenta sin «Mis vehículos» ni progreso del taller.

## Arquitectura
El flujo cuelga del SERVICIO: servicio → plantilla → subcategoría → familia de experiencia. Un negocio con 3 subcategorías mezcla familias sin problema.
- `subcategory_profiles`: familia, botón, qué pide al cliente, formas de cobrar permitidas, filtros que aplican, datos del negocio (certificaciones, vehículos que atiende, zona, 24/7).
- `service_templates`: servicios sugeridos por subcategoría (ES/EN, forma de cobrar, duración, preguntas).
- `items.subcategory_id` + `items.template_id`.

## 10 familias (40 subcategorías)
1. Taller con cita y estimado: 1,4,5,6,7,8,9,10,11,12,29,31,32
2. Servicio rápido de precio fijo: 3,15,36,40
3. A domicilio: 2,24
4. Cotización con fotos: 16,17,18,21,25,26,27,28
5. Cristales: 19
6. Estética y lavado: 20,22,23
7. Llantas y rines: 13,14
8. Urgencias en carretera: 33,34,35
9. Repuestos y yonke: 37,38
10. Flotas y traslado: 30,39

## Mandatos
A. Base y catálogo (migración 0484, perfiles de las 40, ~400 servicios plantilla, Admin › Catálogo por subcategoría, Panel › servicios sugeridos, datos demo con operaciones).
B. Página pública por subcategoría (categoría: «Qué necesitas», filtros y botón por familia; ficha: servicios por subcategoría, formulario por servicio).
C. Flujos que faltan (a domicilio, urgencias con despacho, cotización a 3 talleres, llantas por medida, repuestos/yonke, flotas/traslado; arreglos de vehículo en la cita).
D. Cuenta del usuario (Mis vehículos, progreso del taller, Mis solicitudes, historial por vehículo, recordatorios).
E. Cierre del triángulo (analítica y colas por subcategoría, ayuda ES/EN, guardianes, pruebas por familia, plantilla del onboarding).

## Decisiones del fundador (18 dic)
1. Diseño: las pantallas del panel y del admin se componen con el sistema de diseño y se cierran con capturas; el canvas solo si cambia la ficha.
2. Grúa, auxilio y cerrajero: despacho dentro de la app (motor de emergencias de Hogar), no solo «Llamar».
3. Cotización a hasta 3 talleres en Auto (carrocería, pintura y similares).
4. La lista de servicios se revisó antes de cargarla: aprobada (428 servicios, 40 subcategorías). Sin precios: el negocio pone el suyo.

BU: RepairPal, YourMechanic, Jiffy Lube, Valvoline, Safelite, Caliber, Spiffy, Discount Tire, Urgently/Honk, Yelp, Openbay (4 confirmadas en web hoy; el resto se verifica con captura antes de citarlo como base).
