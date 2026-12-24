# Relevo: la ayuda contra la app (24 dic)

Lo que hizo la sesión «Catálogo» con el encargo de la coordinadora: cotejar `docs/ayuda` con lo que hace la app de verdad, ES y EN, para que
El Compa y el Centro de ayuda no digan nada falso. Por orden de la coordinadora (decisión JV del fundador), hasta el reinicio de tokens solo
siguen Autos, Comida, Hogar y Belleza, más seguridad y dinero. Esta sesión para aquí.

## Hecho

| Parte | Dónde | Estado |
|---|---|---|
| Dinero | `ayuda-contra-app-dinero.md` | Lotes mandados a cada dueño; varios ya aplicados en sus carriles. |
| Cuentas y privacidad, primera tanda | `ayuda-contra-app-cuentas.md` | Lotes mandados a cada dueño. |
| Cuentas y privacidad, segunda tanda | `ayuda-cuentas-y-privacidad.mbox` (+ `.md`) | 1 commit para Integración, Paquete 6. |
| Notas del equipo en la ayuda pública | `ayuda-sin-notas-internas.md` | Ya en el Paquete 5: el guardián de Arreglos y el mío juntos. |
| Autos, Comida, Hogar y Belleza | `ayuda-autos-comida-hogar-belleza.mbox` | 5 commits para Integración, después de la segunda tanda de cuentas. |

**El de Autos, Comida, Hogar y Belleza lleva:**
- **La regla nueva:** `ayudaSinNotasInternas` también caza una ruta con número y puntos suspensivos. Lleva su «al revés» en español y en
  inglés (20/20).
- **110 frases falsas en 41 artículos:**
  - Auto: 52.
  - Comida: 26, de ellas 3 que ya arregla su carril.
  - Hogar: 28 (emergencia-24-7 se queda como está, por decisión de la coordinadora).
  - Belleza: 11.
- **Cómo se halló cada una:** una búsqueda las encontró y una segunda mirada intentó tumbar cada frase. Se cotejó contra el código de main,
  de `claude/integracion` y de la rama de cada carril.

**Se aplican así**, en este orden, sobre `claude/integracion`:

```sh
git am -3 docs/diseno/plan/ayuda-cuentas-y-privacidad.mbox
git am -3 docs/diseno/plan/ayuda-autos-comida-hogar-belleza.mbox
node scripts/ayuda/indexar.mjs
```

**Comprobado sobre 267c39b3d con los dos puestos:**
- Los seis commits aplican limpios.
- Los guardianes enteros pasan.
- `indexar --revisar` da 309 artículos con la forma única.
- El indexador corrió contra la base local en una transacción que se deshace, sin errores.

## Lo que quedó con su dueño (la frase de la ayuda se queda hasta que cierre)

- **Pendientes:**
  - El STOP también en los SMS de Mandao.
  - Lo que reciben Apple y Google en un aviso privado.
  - Las horas de silencio y el teléfono apagado.
  - El texto final ya lo tiene esa sesión.
- **Arreglos:** borrar la cuenta (CTA-2). Ya puso las frases en su rama.
- **Equipo:** dar partes del panel, y la invitación mandada de noche.
- **POR-7:** planes del hogar y renta de herramienta necesitan la cuenta de cobro, y hoy Hogar no puede conectarla.
- **Auto:** «El precio depende de la medida» en las llantas. La app lo promete y no hay dónde marcarlo. Auto pone la casilla, y las dos
  frases de la ayuda se quedan. Auto pega él mismo `inventario-del-lote` con su pieza de los topes del dealer.
- **Servicios:** un cobro de Belleza que la ayuda dice bien y la app no hace.
- **La coordinadora:** un fallo de Hogar que tiene en privado; ya lo asignó, y su artículo se queda como está.
- **Apertura:** lo que contradice `docs/legal` (borrado, ubicación, fotos de mensajes, permisos, reportar, STOP), en una lista aparte.

## Falta

1. **Las demás categorías, cuando les toque su grupo**, con el mismo método. Cada lote es de hasta unos 110 KB de artículos:
   - Mercados y Tiendas.
   - Alcohol y Noche.
   - Doctores y Profesionales.
   - Fiestas y Transporte.
   - Cursos, Niños y Deporte.
   - Bienes raíces, Venta de autos e Iglesias.
   - Eventos, y el panel de Eventos y la Puerta.
   - Reparto y Mandao. Planes 2 ya vio dos fallos en la app de Repartidor: el aviso del alcohol, y que el pago del lunes es de todo lo
     disponible. Están en su `revision-apps-23dic.md`.
   - Comunidad y explorar.
   - El resto del panel del negocio.
   - Los `admin-*`, que son para el equipo.
2. **Dos frases falsas en la línea `_Pantallas_` de la cabecera**, que el indexador guarda pero no enseña: panel-pedidos (el pago) y
   renta-de-herramienta (el nombre de la pantalla). Se corrigen cuando su dueño toque el artículo.
3. **Una pregunta abierta al fundador:** si esta sesión puede editar `docs/ayuda` directamente en su rama. Hoy no lo hace: entrega commits en
   `.mbox` dentro de `docs/diseno/plan`, porque el fundador le pidió solo archivos nuevos ahí.

## Método, para la próxima sesión

- **Lotes:** por categoría, con los artículos de `docs/ayuda` que tratan de ella.
- **Antes de mirar,** se apartan:
  - lo que ya se reportó en las partes de dinero y de cuentas;
  - las notas del equipo, que las caza el guardián.
- **Por lote, dos agentes:**
  - Sonnet lee cada artículo entero y comprueba cada frase en el código.
  - Opus intenta tumbar cada hallazgo, revisa que el texto corregido sea exacto y busca lo que faltó.
- **Las ramas de los carriles:** las dos miradas leen la rama de cada carril que toca el artículo o su código, para no corregir lo que ya
  cambia.
- **Lo que es fallo de la app** va a su dueño, no al texto.
- **Los textos aprobados se pegan:** un agente por grupo de artículos, en una copia de la punta de Integración. Se comprueba con los
  guardianes enteros, la forma de la ayuda y el indexador, y sale como commit en `.mbox`.
