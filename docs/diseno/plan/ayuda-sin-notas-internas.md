# La ayuda pública sin notas del equipo: el guardián más estricto y las 224 líneas corregidas (23 dic)

**Qué pasa hoy:** el Centro de ayuda y El Compa enseñan a vecinos y negocios frases que solo debería leer el equipo. El guardián
`ayudaSinFaseInterna` usa la lista `FASE_INTERNA` de `scripts/ayuda/forma.mjs`, y esa lista solo caza «Fase N», «bloque N», los códigos
de bloque cortos («5c») y «llega con …». Todo lo demás pasa. Medido el 23 dic sobre `main` 73d51a16, fuera de las secciones
`<!-- solo-equipo -->` y de los artículos del equipo, pasan **224 líneas** de 8 clases:

| Clase | Líneas | Ejemplo de la forma (inventado) |
|---|---|---|
| Nombre de un archivo de ayuda usado como enlace | 130 | «Ver \`pagar-con-tarjeta.md\`» |
| Número sin llenar | 32 | «Llegaste a {n} cotizaciones hoy» |
| Ruta en crudo | 18 | «El aviso abre \`/pre/{número}\`» |
| Datos del sandbox o tarjetas de prueba | 16 | una fila «Sandbox» con la tarjeta 4242 |
| Clave de Configuración en crudo | 10 | «(\`bol_cancelar_h\`, Configuración)» |
| Código de tarea | 8 | «(9x-1a2)», «(R9)» |
| Decisión del equipo por su letra | 8 | «(decisión Z9)» |
| Documento interno | 2 | «(LAUNCH-CHECKLIST)» |

No se citan aquí los artículos ni las líneas: el texto corregido de cada una va por mensaje a su dueño.

**Qué no cambia:**
- **La línea `_Pantallas: …_`:** el indexador la lee como lista de pantallas (`scripts/ayuda/indexar.mjs:22`) y la página no la enseña. Sus rutas se quedan.
- **Lo del equipo:** las secciones `<!-- solo-equipo -->` y los artículos de audiencia `equipo` (`admin-*`) pueden seguir citando claves, tablas del sandbox y decisiones.
- **Los mensajes citados de la pantalla:** pueden llevar sus variables («{negocio} respondió…»). Solo `{n}` y `{N}` se cazan, porque ahí la persona necesita el número de verdad.

## El cambio

**1. `scripts/ayuda/forma.mjs`: una lista y una función nuevas, junto a `FASE_INTERNA`.**

```js
/* Notas del equipo que un vecino, un negocio o un portero nunca deben leer. Fuera de una sección solo-equipo, y en todo artículo que no
   sea de la audiencia «equipo», no van. La línea «_Pantallas: …_» no cuenta: el indexador la lee como lista de pantallas. */
export const NOTA_INTERNA = [
  [/\((?:\d{1,2}[a-z]{1,2}-\d+[a-z0-9]*|[A-Z]{1,4}-?\d{1,3}[a-z]?)\)/, "un código de tarea («(9w-12m2)», «(R1)»)"],
  [/\bdecisi[oó]n [A-Z]{1,2}\d?\b|\bdecision [A-Z]{1,2}\d?\b/, "una decisión del equipo por su letra"],
  [/\bLAUNCH-CHECKLIST\b|\bDESPUES-DE-ABRIR\b|\b(?:PROGRESS|DECISIONES|REVISION|VELOCIDAD|PLAN)\.md\b|docs\/(?:diseno|mapas)\//, "un documento interno del equipo"],
  [/\b[Ss]andbox\b|\b4242 ?4242\b|\b4000 ?0000 ?0000\b/, "datos del sandbox o tarjetas de prueba"],
  [/`[a-z][a-z0-9]*(?:_[a-z0-9]+)+`/, "una clave de Configuración en crudo: di el valor y dónde se cambia"],
  [/(?<![\w/])[a-z0-9]+(?:-[a-z0-9]+)*\.md\b/, "el nombre de un archivo de ayuda: nombra el artículo por su título"],
  [/\{[Nn]\}/, "un número sin llenar («{n}»): pon el número o «el tope del día»"],
  [/(?<![\w.:])\/(?:pre|cita|insc|i|r|p|n|e)\/(?:\{|[A-Z]-|…)/, "una ruta en crudo: di la pantalla"],
];

/* Notas del equipo fuera de lo solo-equipo, en artículos que no son del equipo: [[línea, qué]]. Lo usa ayudaSinFaseInterna. */
export function notaInterna(texto, archivo = "") {
  const r = leerAyuda(texto, archivo), out = [];
  if ((r.meta?.audiencia ?? audienciaPorNombre(r.slug)) === "equipo") return out;
  const L = texto.replace(/\r/g, "").split("\n"), fuera = new Set();
  const S = [...r.secciones].sort((a, b) => a.linea - b.linea);
  S.forEach((s, k) => { if (s.equipo) for (let n = s.linea; n < (S[k + 1]?.linea ?? L.length + 1); n++) fuera.add(n); });
  for (let n = 3; n <= L.length && L[n - 1] !== undefined; n++) { fuera.add(n); if (/_\s*$/.test(L[n - 1])) break; } // la línea _Pantallas: …_
  L.forEach((l, k) => {
    if (fuera.has(k + 1)) return;
    for (const [re, que] of NOTA_INTERNA) if (re.test(l)) { out.push([k + 1, que]); break; }
  });
  return out;
}
```

**2. `guardianes/run.mjs`, en `ayudaSinFaseInterna` (≈ :6906).** Se importa `notaInterna` y el recorrido de `docs/ayuda/*.md` pasa a
llevar llaves, porque hoy es un `for` de una sola línea:

```js
    for (const f of archivos.filter((x) => /^docs\/ayuda\/[^/]+\.md$/.test(x))) {
      const t = readFileSync(f, "utf8");
      for (const [l, que] of faseInterna(t, f)) falla(G, f, l, `lenguaje interno para quien lee la ayuda: ${que} (dilo como es hoy, o va en una sección <!-- solo-equipo -->)`);
      for (const [l, que] of notaInterna(t, f)) falla(G, f, l, `nota del equipo para quien lee la ayuda: ${que} (dilo para quien lee, o va en una sección <!-- solo-equipo -->)`);
    }
```

**3. Al revés, en `pruebas/alreves/alreves7a.cjs`.** Un caso por clase sobre un artículo de vecinos que la limpieza no toca (`P2`,
`cuenta-entrar.md`). Dos casos más prueban que no se cuela por los lados: lo mismo en un artículo de negocio (`P4`) y en el inglés.

```js
  // ayudaSinFaseInterna · notas del equipo (NOTA_INTERNA)
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código** (9w-12m2).'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código** (decisión R1).'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código** (LAUNCH-CHECKLIST).'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código**. En Sandbox, la tarjeta 4242 4242 4242 4242.'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código** (`otp_reenviar_s`).'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código** (ver `mi-cuenta.md`).'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código**: tienes {n} intentos.'],
  ['ayudaSinFaseInterna', P2, 'toca **Enviarme el código**.', 'toca **Enviarme el código**. El aviso abre `/cita/{n}`.'],
  ['ayudaSinFaseInterna', P4, 'Audiencia: negocio. Tema: panel._', 'Audiencia: negocio. Tema: panel._\n\nVer `panel-cobros.md`.'],
  ['ayudaSinFaseInterna', P2, '\n## English\n', '\n## English\n\nSee `mi-cuenta.md` (R1).\n'],
```

El caso de `P4` mete la línea justo después de la línea de metadatos, a propósito: prueba que la excepción de `_Pantallas: …_` acaba
donde acaba esa línea. Si `pruebas/reparto-alreves.json` reparte `alreves7a` por tiempo, sube su peso (12) en proporción a los 10 casos nuevos.

## Cómo entra

Todo está listo en dos parches, junto a esta página, hechos sobre `main` 73d51a16:

- **`ayuda-sin-notas-internas-ayuda.patch`:** las 224 líneas corregidas, en 73 artículos de `docs/ayuda` (370 líneas nuevas, 407 quitadas).
- **`ayuda-sin-notas-internas-codigo.patch`:** el código de arriba, ya puesto en `scripts/ayuda/forma.mjs`, `guardianes/run.mjs` y
  `pruebas/alreves/alreves7a.cjs`.

**Cómo se aplica:**

```sh
git apply -3 docs/diseno/plan/ayuda-sin-notas-internas-ayuda.patch
git apply -3 docs/diseno/plan/ayuda-sin-notas-internas-codigo.patch
git rm docs/diseno/plan/ayuda-sin-notas-internas-*.patch   # no hacen falta después
```

Entra **en un solo commit**, como pide la regla de las subidas juntas (CC): la regla que endurece va con el arreglo que la deja en verde.

**Qué lleva el parche de la ayuda:**
- **Los nombres de archivo:** se cambiaron por «Título» con un script, en el idioma de la línea y con el título del `# Español · English`.
- **Lo demás:** lo reescribió Sonnet. Opus revisó cada línea contra el código y corrigió 71.
  - Lo que corrigió: los valores puestos en lugar de `{n}` o de una clave (con «hoy» cuando se pueden cambiar), los nombres de pantalla,
    las frases que quedaron partidas, un caso de la tabla que se había borrado y los títulos repetidos.
- **Seis frases del cotejo de cuentas y privacidad** caen en las mismas líneas y van incluidas, para no chocar con los lotes de los dueños.
- **Lo que no toca:**
  - `vivienda-justa.md` ni `accesibilidad.md`: los corrigió Apertura en su carril. La versión de `vivienda-justa` de ese carril ya pasa la regla nueva.
  - La línea `_Pantallas: …_`.
  - Las menciones a «Configuración» que no son una clave. Esas no son de las 8 clases; quedan anotadas para cada dueño.

**Comprobado sobre una copia de `main` con los dos parches puestos:**
- Los dos aplican limpios sobre `main` 73d51a16. Sobre el carril de Apertura, solo falla un archivo que esa rama todavía no tiene.
- `node guardianes/run.mjs` pasa entero, sin fallos.
- `node pruebas/alreves/alreves7a.cjs` da 47/47: los 37 de antes y los 10 nuevos.
- `node scripts/ayuda/indexar.mjs --revisar` da 308 artículos con la forma única.
- El indexador, corrido contra la base local en una transacción que se deshace, deja 74 cambiados y ningún error.

**Lo recoge** Integración en el Paquete 5. Lo dejan en verde Confianza y El Compa, que llevan el indexador y la pantalla de ayuda.

**Costo:** el commit es pegar dos parches, de 15 a 30 minutos con la verificación.

## Cómo se hizo

- **La medida:** un script de solo lectura sobre una copia de `main` 73d51a16. Probó las 8 reglas contra todos los `docs/ayuda/*.md` que
  no son del equipo, fuera de lo solo-equipo y de la línea de metadatos, y repasó a mano una muestra de cada clase para quitar los
  aciertos falsos.
- **Las reglas que se ajustaron:**
  - «PROGRESS» suelto cazaba «IN PROGRESS» en una pantalla en inglés: ahora solo caza `PROGRESS.md`;
  - la línea de metadatos cazaba sus propias rutas: ahora no cuenta.
- **Contra quién se mide:** los centros de ayuda de Uber, DoorDash y Airbnb nombran cada artículo por su título y cada pantalla por su
  nombre, nunca por un archivo, una ruta o una clave.
