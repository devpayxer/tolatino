# Niños y Deporte · La puerta de inscripción y la zona del cuidado en casa (plan de una página)

**Qué se construye.** Una sola regla, `cierreInsc` (`apps/web/lib/puerta-insc-comun.ts`), dice si un servicio de inscripción se pide por la app. La usan la ficha, la
página de inscribirse y el servidor; ninguna pantalla decide por su cuenta. Y el cuidado de niños en una casa se publica siempre como zona, nunca como dirección.

| Regla | Dónde se cumple | Prueba |
|---|---|---|
| Niñera o nana: solo contacto | `porQueNoRecibe` (S-36) | guardián, tabla de verdad |
| Guardería, casa o after school sin licencia del estado vigente (estado y fecha): no recibe | `porQueNoRecibe` (S-36): inscribirse, espera, ofrecer cupo, confirmar, proponer y aceptar otro grupo | `ninos-puerta` 1–5 |
| Cuidado por semana o mes sin edades ni grupos: no recibe | «edades» | guardián |
| Liga o cancha, temporada con la fecha límite pasada: no recibe | «fecha»: inscribirse, espera, ofrecer cupo | `ninos-puerta` 7 |
| Lo pedido a tiempo se contesta aunque la fecha haya pasado | `puertaInsc` no se pregunta al contestar | `ninos-puerta` 7 |
| Decir que no hay cupo, cancelar, vencer y devolver: siempre se puede | sin puerta | código |
| La edad **o el grado** caben en el cupo o en lo que el lugar atiende | `edadNoCabe`, antes de retener dinero y de guardar el dato del niño | `ninos-puerta` 6 |
| El «no» llega antes de la primera escritura (en `tx()` un «no» no deshace) | orden de cada función | guardián y `ninos-puerta` (cuenta filas) |
| Cuidado en casa y niñera: `works_from_home` encendido, no se puede apagar | disparadores de la 1200 | `cuidadoEnCasa` y `ninos-puerta` 8 |

**No cambia:** cobros, plazos, cancelaciones, tablas ni el diseño de la ficha. La 1200 solo enciende una marca que ya existía.

**Comparado con (BU).** Winnie y Care.com: el cuidado en casa sale con la zona, y la calle la da quien cuida; se toma igual. TeamSnap y SportsEngine: la inscripción se cierra
sola al pasar la fecha y el organizador la reabre cambiándola; se toma igual.

**Costo.** Medio día.

## Añadido el mismo día · Condiciones de una membresía (ND-2) y la escuela del niño (ND-8)

| Regla | Dónde | Prueba |
|---|---|---|
| La cuota de inscripción y el contrato se dicen antes de enviar | «Revisa y envía», barra de abajo | `insc-condiciones` 1 |
| Si algo empeoró (o la pantalla no lo mandó), no se envía y se enseña lo nuevo; si mejoró, vale lo de ahora | `condicionesVistas`, antes de retener | `insc-condiciones` 1 y 2, guardián |
| Se copia en la solicitud (`details.signup_cents`); la ven la persona y el negocio; una solicitud vieja, sin el dato, no inventa nada | `inscVista`, panel | `insc-condiciones` 1 |
| La cuota se paga en el lugar: la app no la cobra | texto | captura |
| La escuela del niño se pide y se guarda solo en programas de después de la escuela | `pideEscuela`, pantalla y servidor | `insc-condiciones` 3 |

**Comparado con (BU).** Planet Fitness y ClassPass: la cuota de entrada sale en el resumen, antes de aceptar, separada de la mensualidad; se toma igual. Brightwheel: cada programa
pide solo sus datos; se toma igual.
