# Cursos · recorrido en pantalla y mandato Cu-1a

23 dic 2026. Acompaña a `cursos-completa.md`. Sirve también a Niños y Deporte, que usan el mismo motor.

## Lo que se vio

Cliente, escuela y equipo; teléfono en español e inglés, computadora en español; base local. Unas 22 pantallas, todas abren, sin desborde ni error.
**El plan se confirma y ninguna de las siete decisiones cambia.**

- **S1, reproducido:** con el barrido real, un grupo mensual que empezó ayer queda «terminado». Desaparece del panel, la alumna sigue activa y otra persona se inscribe sin grupo y sin tope de cupos.
- **D8, confirmado:** el Super Admin enseña $240 de un curso cuando por la app solo pasan los $50 de la matrícula.

Detalles que el plan no traía:

| Dónde | Qué se ve | Va en |
|---|---|---|
| Ficha | «El precio del curso es el total…» sale también en mes y clase suelta | Cu-1a |
| Panel, Inscripciones | «0 inscritos · 8 libres de 9» y en la herramienta «1 ya inscritos»: una cuenta las pendientes y la otra no; «1 inscritos» | Cu-1a |
| Panel, grupos | la fecha dos veces: «Dom 27 dic · 7 PM · empieza el 27 dic» | Cu-1a, hecho |
| Super Admin, transacciones | la fecha en crudo: «empieza 2026-12-25» | Cu-1a, hecho |
| Panel, Hoy | «Tu semana está libre» con una clase confirmada esa semana | Cu-1b |
| Servicios | un curso enseña «1 h» | Cu-2 |
| Buscador | «aprender ingles» y «licencia de camion» no llevan a los cursos | Cu-2 |

## Cu-1a: cuentas y grupos vivos

**Comparación (BU):** rige la de `cursos-completa.md`; aquí no se añade otra.

| # | Regla | Dónde | Estado |
|---|---|---|---|
| 1 | Por mes o por semana, el grupo sigue abierto hasta que la escuela lo cierra. Lo decide la base | migración 0961, `edu.ts` | hecho |
| 2 | La semana de campamento termina a los 7 días; en otra clase por semana la escuela elige «Solo esa semana» | 0961, `edu.ts`, `panel/Edu.tsx` | hecho |
| 3 | Reparación única: se reabre lo que cerró el barrido, no lo que cerró la escuela. Quien entró sin grupo pasa al suyo si cabe; si no, queda marcado y conserva su sitio | 0961 | hecho |
| 4 | El barrido no toca un grupo que sigue; una semana con fecha termina también sus inscripciones | `inscripciones.ts` | hecho |
| 4b | Se puede entrar en un grupo que sigue y ya empezó: hoy `grupos()` lo esconde desde el día siguiente. «El grupo no abre» y «Empezó» no salen en un grupo que ya va en marcha | `inscripciones.ts:87`, `panel/Inscripciones.tsx:74-78` | hecho |
| 5 | El tope vale siempre: si el servicio tuvo grupos y todos cerraron, no se entra sin grupo | `inscripciones.ts` | falta |
| 6 | «Cerrar este grupo»: avisa a cuántos alcanza y termina a sus inscritos en la misma transacción. Cerrar a nuevas inscripciones sin terminar a nadie es otra cosa: cupos en 0 | `inscripciones.ts`, `panel/Inscripciones.tsx` | hecho |
| 7 | Terminar a una sola persona de mes o semana | `inscripciones.ts`, panel | hecho |
| 8 | La escuela ve a quien quedó sin grupo y lo pone en uno | panel | falta |
| 9 | D1: «se cobró» solo si se cobró; si falla, lo saben la persona y la escuela | `inscripciones.ts` | falta |
| 10 | D2: si la matrícula cambió mientras llenaba el formulario, se enseña la nueva antes de retener | `inscripciones.ts` | hecho |
| 11 | D4: si cancela la escuela con el curso empezado, puede devolver todo o una parte, nunca menos de lo que toca | `inscripciones.ts` | pasa a Cu-5, con la regla de retiro |
| 11c | CAT-15 (carril Revisión): «Esperan 0» con inscripciones por contestar, y la fecha dos veces en la inscripción; mirar también una parroquia | Hoy del panel, `inscripciones.ts:900` | hecho; probado también en una parroquia |
| 12 | D8: el Super Admin separa el precio del curso de lo que pasó por la app | Super Admin | hecho |

Cerrar un grupo de Niños pone en marcha el plazo para borrar los datos del niño: solo pasa cuando la inscripción termina de verdad. Se conservan las comprobaciones de
licencia vigente al responder y al enviar.

**Orden de salida:** 1, 2 y 3 no salen sin 4b y 6: nadie podría entrar en un grupo ya empezado y la escuela no podría cerrarlo con inscritos.

## Relevo (24 dic)

Todo está en `claude/carril-cursos`, que trae S-36 (carril Pendientes) y FI-1a hasta 1593b99ed (carril Fiestas). Nada de esto está en `main`.

- **Hecho:** Cu-1a filas 1 a 4b, 6, 7, 10 y 12, y Seguridad S-50, S-62, S-48 (solo Inscripciones) y S-46 (Inscripciones, primera mitad).
- **Falta de Cu-1a:** filas 5, 8 y 9. Y un texto: al cancelar un curso mensual, la hoja y el botón dicen «membresía»; en una escuela es «inscripción» (`InscEstado.tsx`).
- **Falta de S-46:** cancelar lo pendiente cuando se oculta por seguridad. La escribió Planes en `inscripciones.ts` (`claude/carril-planes`, 32b12c70d, sin juntar aquí); no hay que engancharla. Si al juntar choca `ayuda-estafa.ts`, vale la versión de Planes.
- **Falta juntar:** S-51 y Ni-1 (Niños y Deporte, c389c571e de `claude/carril-ninos-deporte`, que parte de esta rama y cambia `inscripciones.ts` e `Inscribirme.tsx`; trae un cierre nuevo, `done` con `no_respondio`) y S-42 en Inscripciones; S-70, con la función común de Servicios (`lib/ya-es-hora.ts` y 0607, `claude/carril-servicios`: 0270b61d5, entregada en 31a975ab7; ejemplo de uso en Noche, d64c56840): engancharla en `marcarInsc` y `marcarGrupo`, que hoy solo miran el día de inicio, y sumarlas a `MARCA` en su guardián como «archivo:función:paso:hecho» o «:falto». `contestarAdelanto` y `adelantoAbierto` llevan el mismo `cuando` que `yaEsHora`.
- **Sin correr:** la verificación completa del CI y los 9 dispositivos.
- **Rojos conocidos:** `repartoAsignado` y `dirigidaEnPartes` (los regenera Integración) y `loQueCuelgaClasificado` (`fiesta_dia`, de Fiestas). Por esos tres, las suites «al revés» terminan con «limpios después: NO», aunque cazan todos sus casos.
- **Orden de subida:** detrás de S-36.
- **Pruebas nuevas:** cursos-grupo-sigue, cancelar-pide-cobros, cancelar-cobros-pantalla, insc-lo-que-vio, insc-oculto. **«Al revés» nuevos:** alrevesCancelarPideCobros, alrevesCancelarInscLoQueVio, alrevesInscOculto.
