# H-3 de Hogar · Confianza y alta (plan de una página, 23 dic)

Aprobado en `hogar-completa.md` §5 y §6 (DR). Lo construye el carril Hogar 2 (`claude/carril-hogar2`), a la vez que Auto y Hogar hace el plazo del negocio y H-2 (`claude/keen-mccarthy-tnz3yq`). Migraciones **0830-0839**
(0840-0849 quedan para H-7). Costo aprobado: 19 % de los tokens de la semana. Leído sobre 204bd03; nada recorrido en pantalla todavía.

**Comparado** (leído el 23 dic por el buscador, no recorrido en sus apps):
- **Thumbtack:** el sello de licencia sale solo si encontraron el número en un registro público, y avisa que no pueden comprobar todas ([seguridad](https://www.thumbtack.com/safetyguidelines/)); su garantía dice qué cubre y hasta cuándo
  ([garantía](https://thumbtack.com/guarantee), ya citada en `hogar-completa.md`). Se toman las dos cosas.
- **Angi:** se apoya en lo que declara el negocio ([reportaje](https://www.wsmv.com/2024/09/20/how-much-does-angi-actually-vet-its-home-improvement-pros/?outputType=amp), [reseña](https://www.lawnstarter.com/blog/reviews/angi-review/)). Se toma pedir licencia y seguro en el
  alta; se mejora diciendo siempre cuál dato es declarado.

## Lo que hay y lo que falta
- Hay: `licenses`, `license_kinds`, `license_rules`, `permiso_vigente`, la pantalla «Tus licencias», la cola «Licencias» y los avisos de vencimiento. Ninguna clase es de Hogar. El JSON de Hogar ya dice qué dato pide cada subcategoría (`fuera.datos_negocio`) y nadie lo lee.
- Hay: `trade_settings.warranty_months` (Auto, con millas). En Hogar no se puede poner.
- Hay: Soporte ya tiene el tema `seguridad`, que entra con prioridad alta; y cambiar a la persona de una cita ya deja el evento `reassigned`.
- Falta: dónde declarar licencia, seguro y garantía; enseñarlo; filtrarlo; y el botón de seguridad.

## Reglas (cada una es una prueba)
| # | Regla |
|---|---|
| 1 | Tres palabras y ninguna más: **verificada** (una licencia que el equipo encontró en el registro, vigente), **declarada** (lo dice el negocio) y **sin declarar**. Declarar nunca verifica, ni abre uno de los 7 sugeridos con permiso |
| 2 | Seguro, fianza, compensación laboral y antecedentes: siempre «declarado», aunque el equipo los mire |
| 3 | Una declaración con fecha vencida vuelve a «sin declarar» en la consulta misma, sin esperar a ningún barrido |
| 4 | Qué oficio pide qué licencia y en qué estado es dato. Un estado sin regla no dice «hace falta»; dice «declarada» o nada. Ningún texto nombra un estado |
| 5 | Garantía por negocio o por subcategoría: meses, qué cubre y qué no (listas cerradas, ES/EN). «Sin garantía» también se puede decir. La de la subcategoría manda sobre la general |
| 6 | La garantía de un trabajo es la que se veía **al reservar**: se guarda con la cita y cambiarla después no toca las ya pedidas |
| 7 | El número de la licencia y de la póliza lo ven el negocio y el equipo. El público ve la clase, el estado y su procedencia |
| 8 | Filtros: «Licencia verificada», «Con seguro (declarado)» y «Garantía del trabajo», puestos por la base, nunca a mano |
| 9 | «No me siento seguro»: solo las dos partes de esa cita, desde «en camino» hasta 24 h después. Primero el 911; el caso se abre con un toque, sin escribir. A la otra parte no se le dice nada. Dos toques, un caso |
| 10 | Quién va: nombre y foto de la persona asignada, y un aviso si cambia. Sin apellido completo ni teléfono |
| 11 | Todo cambio exige permiso «Tu página» en el servidor, deja auditoría y se ve en el 360 del Super Admin, que puede retirar una declaración falsa con motivo |

## Base (0830-0839)
| Migración | Qué |
|---|---|
| 0830 | `trust_classes` y `trust_class_subs` (qué se declara y qué subcategoría lo pide, sacado del catálogo) y `business_declarations` (lo declarado, aparte de `licenses`: ninguna consulta de permiso la lee) |
| 0831 | `work_warranties` (negocio, subcategoría o general, meses, cubre, no cubre) y `operation_warranties` (copia por cita: un disparador al insertar la cita lee `details.svcId`, que ya ponen la reserva, la urgencia y la visita de un plan) |
| 0832 | `confianza_de(negocios[], subcategoría)`: la única lectura pública. `filtros_derivados` suma los tres filtros de Hogar y el barrido repasa lo que venció |
| 0833 | `license_kinds` del registro de contratista de PA (búsqueda pública del Fiscal General), con su regla encendida: no abre ningún servicio. **Los 7 con permiso siguen apagados y sin regla** hasta el abogado (9s). La EPA 608 la dan organizaciones privadas ([EPA](https://epa.gov/section608/section-608-technician-certification-0)) y no se halló un registro público: cómo se verifica queda para el abogado |
| 0834 | `safety_reports` (cita, quién, caso de Soporte), con acceso solo del equipo y de quien reporta. El aviso «cambió quién va» ya existe (`cita_pasada`): no hace falta otro |

Todo con `city_id`, nada se borra, y entra en `mapa-de-datos.json` (borrar, exportar y fusionar cuentas).

## Archivos míos (nuevos: nadie más los abre)
`lib/confianza.ts`, `lib/confianza-comun.ts`, `lib/seguridad-cita.ts` · `app/panel/Confianza.tsx`, `app/panel/acciones-confianza.ts` · `app/(app)/n/[id]/Confianza.tsx` · `app/(app)/publica/PasoConfianza.tsx` ·
`app/(app)/cita/[num]/NoMeSientoSeguro.tsx` y su acción · `app/admin/N360Confianza.tsx`, `app/admin/acciones-confianza.ts` · pruebas `hogar-confianza`, `hogar-garantia`, `hogar-seguridad`, `hogar-alta-confianza` · 3 guardianes
(`declaradoNoEsVerificado`, `garantiaCongelada`, `reporteSeguridadPrivado`) · ayuda ES/EN.

## Archivos que ya existen y pido tocar yo
`lib/licencias*.ts`, `lib/permisos-negocio.ts`, `app/panel/Licencias.tsx` (enlaza a Confianza) · `lib/categoria-vista.ts` (solo el grupo «Confianza» de Hogar) · `lib/ficha.ts`, `n/[id]/Ficha.tsx` y `FichaNueva.tsx` (una línea, en el sitio de la tarjeta de
la ley, con su mismo diseño) · `publica/acciones.ts`, `logica.ts`, `Publica.tsx` · `app/admin/N360.tsx` (una línea).

## Lo que es de Auto: yo dejo la pieza, el enganche va al final
| Enganche | Archivo | Qué se pone |
|---|---|---|
| Comparador | `presupuestos/Presupuestos.tsx`, `pre/[num]/Solicitud.tsx`, `lib/solicitudes.ts` | `confianzaDe(ids, sub)` en la lectura y `<ConfianzaFila>` por negocio |
| Seguridad del cliente | `cita/[num]/Estado.tsx` | `<NoMeSientoSeguro num>` |
| Seguridad del técnico | `app/panel/Citas.tsx` | lo mismo, lado negocio |
| Cambió quién va | `lib/citas-negocio.ts` (reasignar) | `avisarQuienVa(c, opId)` después del evento |
| Tu herramienta de Hogar | `app/panel/Oficios.tsx` | una fila que abre Confianza |
| Mudanza (H-2, pieza 9) | `lib/solicitudes.ts` | `declaro(c, negocio, "transporte_mudanza")`, entregada pronto para que H-2 no espere |

No toco: `lib/oficios*.ts`, `lib/onb/alta-catalogo.ts`, `packages/db/catalogo/hogar.json`, `lib/catalogo-kinds.ts`, `n/[id]/Oficios.tsx`, `CatalogoSub.tsx`, `acciones-catalogo-sub.ts` ni el bloque de Hogar de `contenido.sql`.
Los comunes (`guardianes/run.mjs`, `mapa-de-datos.json`, `reparto.json`, cadenas del CMS): cada quien añade su bloque y el generado se vuelve a generar al juntar.

## Acordado con Auto y Hogar (23 dic)
- Sí al reparto. Los enganches los pongo yo cuando Auto suelte cada archivo: `Estado.tsx`, `panel/Citas.tsx` y `citas-negocio.ts`, tras la subida del plazo (el aviso de «cambió quién va» sale después del commit, nunca dentro de la
  transacción); `presupuestos/`, `pre/[num]`, `solicitudes.ts` y `panel/Oficios.tsx`, tras H-2a. En `FichaNueva.tsx` los dos ponemos líneas y al juntar se conservan.
- El disparador de la garantía nunca impide guardar la cita: sin servicio o con error, la cita entra sin garantía. Solo `kind = 'appointment'` con `rubro = 'hogar'`. La visita de regreso sin cargo (`details.warr`) no estrena garantía: sigue la del
  trabajo original.
- `declaro` acepta muchos negocios a la vez (arreglo de ids), una sola consulta.
- Productos está subiendo cambios en `lib/licencias*.ts`, `permisos-negocio.ts`, `lib/ficha.ts`, `Ficha.tsx` y `N360.tsx`: no los abro hasta que esa subida esté en `main` y la haya juntado aquí.
- Qué pasa cuando vence una licencia **verificada** lo mira Pendientes, en todas las categorías: esa parte no se escribe aquí sin acordarlo. Lo de aquí es solo la fecha de lo **declarado** (regla 3).

## Piezas
1. Base y `lib/confianza.ts` (Opus; revisión de otro modelo en dos miradas: permisos y datos; garantía y carreras) · 2. Panel · 3. Ficha y filtros · 4. Alta · 5. Seguridad y quién va (Opus, revisada) · 6. Super Admin y ayuda · 7. Enganches con Auto, capturas y una
verificación. De la 2 a la 4 pueden ir a la vez, con 3 ayudantes como mucho.

**Lo elegido por ser lo más seguro y reversible (va a REVISION):** las licencias declaradas viven en su propia tabla y no en `licenses`, para que ninguna consulta de permiso pueda contarlas; y el filtro dice «verificada», no «con licencia».
