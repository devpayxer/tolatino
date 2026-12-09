# Triaje de LAUNCH-CHECKLIST (439 líneas abiertas)

Verificación: grep de «- [ ]» en LAUNCH = 439; filas de datos en triaje.tsv = 439.

## Por clase
- BLOQUEA: 11
- TERCERO: 152
- DESPUES: 262
- DESCARTAR: 14

9W=sí: 83 líneas (BLOQUEA 5, TERCERO 14, DESPUES 58, DESCARTAR 6).

## BLOQUEA con 9W=no (bloquea si se abre sin 9w): 6
## BLOQUEA con 9W=sí (solo si se abre con 9w): 5

## Por destino (B/T/D/X)
- 9q: 62 (BLOQUEA 0, TERCERO 40, DESPUES 22, DESCARTAR 0)
- 9b: 56 (BLOQUEA 1, TERCERO 0, DESPUES 53, DESCARTAR 2)
- 9s: 52 (BLOQUEA 0, TERCERO 48, DESPUES 3, DESCARTAR 1)
- 9u: 45 (BLOQUEA 0, TERCERO 11, DESPUES 34, DESCARTAR 0)
- 9r: 41 (BLOQUEA 0, TERCERO 20, DESPUES 21, DESCARTAR 0)
- 9w-10: 36 (BLOQUEA 3, TERCERO 0, DESPUES 30, DESCARTAR 3)
- 9w-12: 34 (BLOQUEA 1, TERCERO 10, DESPUES 23, DESCARTAR 0)
- 9t: 31 (BLOQUEA 2, TERCERO 3, DESPUES 24, DESCARTAR 2)
- 9p: 28 (BLOQUEA 2, TERCERO 9, DESPUES 17, DESCARTAR 0)
- 9o: 11 (BLOQUEA 1, TERCERO 1, DESPUES 8, DESCARTAR 1)
- 9n: 11 (BLOQUEA 0, TERCERO 0, DESPUES 10, DESCARTAR 1)
- 9v: 6 (BLOQUEA 0, TERCERO 2, DESPUES 4, DESCARTAR 0)
- Paquete 9-4: 5 (BLOQUEA 0, TERCERO 0, DESPUES 5, DESCARTAR 0)
- 9w-11: 5 (BLOQUEA 1, TERCERO 1, DESPUES 3, DESCARTAR 0)
- 9c: 3 (BLOQUEA 0, TERCERO 0, DESPUES 2, DESCARTAR 1)
- 9w-7: 2 (BLOQUEA 0, TERCERO 2, DESPUES 0, DESCARTAR 0)
- 9w-1: 2 (BLOQUEA 0, TERCERO 0, DESPUES 0, DESCARTAR 2)
- Paquete 9-5: 2 (BLOQUEA 0, TERCERO 2, DESPUES 0, DESCARTAR 0)
- 9w-2: 2 (BLOQUEA 0, TERCERO 1, DESPUES 0, DESCARTAR 1)
- 9k: 1 (BLOQUEA 0, TERCERO 0, DESPUES 1, DESCARTAR 0)
- Paquete 9-3: 1 (BLOQUEA 0, TERCERO 1, DESPUES 0, DESCARTAR 0)
- Paquete 9-1: 1 (BLOQUEA 0, TERCERO 1, DESPUES 0, DESCARTAR 0)
- 9w-5: 1 (BLOQUEA 0, TERCERO 0, DESPUES 1, DESCARTAR 0)
- 9w-9: 1 (BLOQUEA 0, TERCERO 0, DESPUES 1, DESCARTAR 0)

## Lista completa de BLOQUEA por tema
- [Dinero/seguridad] L5900 (9W) Llamada oculta, antes de encender Telnyx real (revisión 2 de 9w-6, 4 dic; detalle en el in — Llamada oculta antes de Telnyx real: presupuesto de avisos, lista blanca EE. UU. y costos
- [Permisos] L41 (base) Código de arranque del primer Admin: — Admin de arranque: huella del sandbox debe cambiarse por una nueva en producción (permisos)
- [Permisos/privacidad] L3106 (base) Una foto borrada sigue en el borde de Cloudflare: — Foto borrada de una cuenta sigue en caché de Cloudflare hasta un año (privacidad)
- [Permisos/privacidad] L3161 (base) La foto oculta por reportes sigue en el borde de Cloudflare: — Foto ocultada por reportes sigue servida por Cloudflare hasta un año
- [Permisos/seguridad] L5714 (base) Lista blanca de formatos en todas las subidas (revisión 9w-5, clase previa): — Lista blanca de formatos en todas las subidas: sharp acepta SVG (seguridad)
- [Permisos/seguridad] L5758 (9W) Mandar el link a la otra persona: — Link de la otra persona: falta límite por IP y barrido de Mandaos fijos
- [Flujos rotos] L5685 (9W) Pantallas del alta del independiente — Alta del independiente sin pantallas: no puede subir documentos ni consentir antecedentes
- [Flujos rotos] L5779 (9W) Pantallas de Envíos y Mandao: — Pantallas de Envíos y Mandao sin diseño: panel del negocio, link y vista del repartidor
- [Flujos rotos] L6143 (9W) Envío de un negocio que nadie tomó, en el panel (§3.6): — Envío que nadie tomó: sin pantalla ni función de cancelar con devolución completa
- [Infraestructura] L1986 (base) El ensayo completo en máquinas desechables NO corrió (el sandbox no tiene el token del pro — Ensayo completo en máquinas desechables sin correr: respaldos y vuelta atrás sin probar
- [Infraestructura] L2005 (base) Reconstruir la base o la réplica en máquinas: — Reconstruir base y réplica en máquinas: camino no ensayado

Temas sin líneas BLOQUEA: legal y tiendas (todo cae en TERCERO: abogado, Apple/Google) y dinero puro (todo cae en TERCERO Stripe, ver abajo).

## Terceros (líneas)
- Abogado: 41
- Apple/Google/Firebase: 33
- Telnyx: 24
- Anthropic: 12
- Stripe: 10
- Contador: 6
- Cloudflare/dominio: 4
- Meta: 4
- Proveedor de producción: 3
- Checkr: 3
- GitHub: 2
- Amazon SES: 2
- Fundador (teléfonos reales): 2
- Fundador (teléfono real): 2
- Abogado + Copyright Office (DMCA): 1
- Copyright Office (DMCA): 1
- Fundador (OK-2): 1
- Abogado + contador: 1

## Líneas no clasificadas con certeza (elegí lo más probable)
- L51 (Publica tu negocio): casi todo hecho, resta El Compa y precios; DESPUES.
- L5709 (TOLATINO_ENTORNO vacío cae a «local»): DESPUES porque el compose de producción lo fija; sería BLOQUEA si no.
- L665 (modelo de fotos sin prueba con desnudez real): DESPUES por la revisión humana en Medios marcados; sería BLOQUEA si no existiera.
- L3106/L3161 (foto borrada/ocultada sigue en el borde de Cloudflare hasta un año): BLOQUEA por privacidad; si la URL no se puede adivinar, bajaría a DESPUES.
- L5758, L5779, L6143, L5685 (9w): BLOQUEA solo si se abre con 9w; textos antiguos, pueden estar ya parcialmente hechos.
- L1252, L1315, L914, L938 (pruebas en teléfonos reales del fundador): TERCERO «Fundador (teléfono real)».

Nota: BLOQUEA no incluye lo que espera a un tercero; Stripe real, Telnyx/10DLC, abogado, tiendas y dominio de producción son prerrequisitos duros de apertura aunque queden en TERCERO.
