# Velocidad y tokens — lo que ya se hizo, lo descartado y lo abierto

> **Se lee ANTES de proponer cualquier mejora de tiempo o de tokens** (CLAUDE.md). Lo que está en «Hecho» o en «Descartado»
> no se vuelve a proponer como nuevo: si algo de ahí no está funcionando, se dice así («X ya existe desde BB y no se está
> cumpliendo porque…») y se arregla eso. Cada medida nueva se anota aquí el mismo día, con su letra de DECISIONES.
> El porqué completo de cada una está en `docs/DECISIONES.md`; aquí va una línea.

## Hecho (vigente)

| Letra | Fecha | Qué | Dónde vive |
|---|---|---|---|
| Z | 5 nov | Modelo por costo de equivocarse; documentos grandes por búsqueda; CLAUDE.md estable (caché); nunca `max` | CLAUDE.md regla 14 |
| AD | 14 nov | La confirmación completa (~3 h) solo en hitos; por bloque, revisión rápida | CLAUDE.md «En el CI» |
| AF | 20 nov | El sandbox no espera la confirmación completa | CLAUDE.md |
| AG | — | Una punta a punta que falla se repite una vez (INESTABLE); al revés y guardianes nunca | CLAUDE.md «En el CI» |
| AL | 22 nov | Vía rápida de diseño, captura primero, entregar por partes, hasta 4 encargos en paralelo | `scripts/ci/subir.mjs --subir` |
| AM | 22 nov | Estructura del CI guardada por guardianes; push de solo documentos = señal rápida | `guardianes/run.mjs` |
| AN | 23 nov | Ajustes de diseño en tandas; pruebas del retoque una vez al cierre de la ronda | CLAUDE.md |
| AR | 24 nov | Comprobaciones a la vez y sin build local en la vía rápida; la imagen no repite tipos; un ajuste sube solo | `subir.mjs`, `tiposAntesDeLaImagen` |
| AU | 24 nov | Tras una roja, `--repaso <corrida>` corre solo rojas + lo tocado (no si cambió `.github/` o `pruebas/lib/`) | `subir.mjs --repaso` |
| AV | 24 nov | Código no sensible por vía rápida — **la parte de código está APAGADA** (no se pudo hacer segura) | CLAUDE.md |
| AY | 28 nov | El CI sale a la vez que las pruebas locales; roja local cancela la corrida; levanta la base si está caída | `subir.mjs` |
| BB-2 | 3 dic | La sesión arranca lista (Docker, base, dependencias, aviso de disco) | `.claude/hooks/session-start.sh` |
| BB-3 | 3 dic | **Varios paquetes revisados y subidos a la vez** (tanda) | `subir.mjs` |
| BB-5 | 3 dic | Se repiten solos los trabajos caídos por red o máquina | CI |
| BB-Pro | 3 dic | GitHub Pro activado: tope ~40 trabajos a la vez (una corrida usa 42) | cuenta |
| BC | 4 dic | Ahorro de tokens: una sola ronda de revisión (lo menor a LAUNCH); sesiones cortas; dejar terminar lo que corre | CLAUDE.md regla 14 |
| BE | 4 dic | Una sola corrida completa por tanda; el push a `main` reusa el verde del mismo árbol (~3 min) | `ci.yml`, guardián del reuso |
| BF | 5 dic | Migraciones locales antes de lo tocado; lo tocado suma al revés que nombran el archivo; repaso de partes; al revés en N partes medidas; build reusado; `main` reusa imágenes | `subir.mjs`, `repartir.mjs`, `ci.yml` |
| CC | 14 dic | Reafirma BB-3/BC para el camino normal (migraciones incluidas); guardián que solo endurece va con su código | CLAUDE.md «Subidas juntas» |
| — | 14 dic | Al revés reequilibrado con tiempos REALES del CI (`repartir.mjs --alreves --duraciones <logs>`), no los locales (salían 10701 s contra 6028 s reales) | `pruebas/reparto-alreves.json` |
| — | 14 dic | Volúmenes viejos de Docker borrados (43 GB); el disco lleno frenaba todo | — |

## Descartado o aparcado (no volver a proponer sin dato nuevo)

- **GitHub Pro para acelerar el CI:** no acelera nada en un repo público (los minutos ya son gratis); solo sube el tope de trabajos a la vez. Servidores más grandes piden el plan Team y se pagan por minuto (BF).
- **Servidor de CI propio en Hetzner:** no (BB-4).
- **Vista previa en servidor aparte (~€10/mes) o servidor más rápido (+€8,50/mes):** no aprobados (AR).
- **Cortar la corrida en el primer rojo:** aparcado, choca con el repaso de AU (BB-1).
- **Vía rápida para código:** apagada; no se pudo hacer segura con alcance útil (AV).
- **Partir `guardianes/run.mjs`:** no; se aceleran los guardianes lentos (BB).

## Reglas de operación que ahorran (las rompo si no las miro)

- No lanzar una subida mientras `main` corre una corrida completa: se encolan (42 trabajos > tope 40) y se pierden 7–11 min.
- Pocos mensajes de estado: solo cambios reales.
- Antes de lanzar una dirigida, correr aquí las pruebas que más probablemente caen (AU): dos rojas de hoy (9al-6, 9al-7) se cazaron solo en el CI, ~1 h perdida.
- Si la confirmación pasa de 25 min o `main` queda rojo por el propio CI, se arregla antes que nada (CLAUDE.md).

## Abierto (en curso, 14 dic)

- Elegir las pruebas locales por pantalla tocada (`scripts/ci/alcance.mjs`) — encargo en curso.
- Guardián de pruebas frágiles (campos por posición, texto ambiguo) — encargo en curso.
- Rojas de la corrida nocturna (roja 7 de 8 noches, 57 min dos veces al día compitiendo por el tope) — encargo en curso.
