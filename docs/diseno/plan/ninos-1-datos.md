# Ni-1 · Los datos y el permiso de un menor (24 dic) — plan de una página

Sale de `ninos-completa.md` §5 (GQ) y va encima de S-36, S-51 y S-52. Cierra la categoría para los datos; no enciende nada. Migraciones 1201–1206.

**Comparado con (BU).** Brightwheel: la familia ve y pide borrar lo de su hijo, y cada acceso del personal queda registrado; se toma. Procare / HiMama: preguntan si el niño sigue inscrito
antes de archivar; se toma, con aviso a los dos lados. Booksy y Fresha: la cita «para otra persona» pide solo el nombre; se toma, sin su perfil permanente del niño.

| # | Regla | Dónde | Comprobación |
|---|---|---|---|
| 1 | **La cita de un niño guarda lo mismo que una inscripción:** nombre de pila, edad por tramo y nota corta, cifrados en `op_private` (motivo `nino`); `operations` no lleva ninguno de los tres | `guardarNinoCita`, `enviarCita` | tras pedir la cita, `details` sin nombre ni edad y `customer_note` vacía; el cliente y el negocio la ven igual |
| 2 | **Un adulto lo declara:** sin «Soy su mamá, papá o tutor legal» no hay cita de niño; queda la versión del texto y la hora | hoja de la cita, `enviarCita` | sin la casilla, el servidor dice que no; con ella, `guardian_v` y `guardian_at` |
| 3 | **Las de antes** pasan a su sitio cifrado en tandas, en el barrido, y salen de `operations`; la que ya cumplió su plazo se vacía sin copiarla | `cifrarCitasDeNinos` | una cita vieja en claro queda cifrada; repetirlo no cambia nada |
| 4 | **Se borra** a los `ninos_purga_dias` de su final; la cita que nadie cierra, a esos días más 30 desde su hora | `borrarCumplidas` | terminada hace 31 días: vacía; hace 29: no |
| 5 | **¿Sigue viniendo?** Cada `ninos_sigue_dias` (90) se pregunta por la mensualidad o semana sin fecha de fin de un niño, a la familia y al lugar, sin decir nada del niño. Con un «sí» de cualquiera, cuenta de nuevo. Sin respuesta en `ninos_sigue_resp_dias` (30), termina sola: suelta el cupo, avisa a los dos y desde ahí corre el plazo de borrado | `lib/ninos-sigue.ts`, barrido | pregunta una vez; el sí la aplaza; sin respuesta termina una vez y devuelve un cupo, no dos; con una baja pedida no pregunta |
| 6 | **Borrar ya:** quien inscribió o pidió la cita borra los datos de su niño cuando terminó, venció o no se dio, salvo con un caso de Cuidado abierto | Tu inscripción y Tu cita | borra lo suyo; lo de otra persona y lo vivo, no |
| 7 | **Su copia:** «Descargar mis datos» trae lo privado que esa persona escribió, abierto solo en su archivo. En el archivo que arma el equipo y en «Ver como», ni la parte ni su cuenta | `datosDeCuenta`, `paraElEquipo` | el suyo lo trae; el del equipo, no; el del negocio, tampoco |
| 8 | **Quién miró:** `leerNino` anota la vista ANTES de devolver nada, en un solo sitio (negocio o equipo; la familia no se anota). Si no se pudo anotar, no se enseña | `leerNino` | ver el detalle deja una fila; con la auditoría fallando, no hay datos |
| 9 | **El Super Admin lo ve:** Sistema › «Quién vio datos de un menor»: quién, de qué lugar, qué operación, cuándo y por qué, las del mismo día juntas; nunca un dato del niño | `VistasMenores` | salen las dos clases de vista con nombre; el permiso es el de Sistema |
| 10 | La reseña tampoco lleva el nombre del niño de una **cita** | `lib/resenas.ts` | con el nombre, no |

**Orden y carreras.** 1 y 2 van en la transacción que ya crea la cita, y se comprueban antes de retener. 5 usa el candado del negocio (`insc:`) y vuelve a leer la fila antes de escribir: dos barridos a
la vez terminan una vez. 6 bloquea la fila y vuelve a mirar el estado. 3 toma las filas con `skip locked`.

**Lo que no entra, y por qué.** Limitar en el equipo del lugar quién ve al niño a «quien lo necesita ese día»: Ni-5, con la lista del día. La mayoría de edad de quien dice «para mí» en Cursos y Deporte,
y COPPA: pregunta A-27 al abogado. El chat y las fotos de la cita son libres: la hoja pide no poner datos del niño. La nota de Salud ya va cifrada con su propio plazo.

**Lo que cazó la revisión del plan (otro modelo) y cómo quedó.** «Otra persona» pasa a ser de 18 o más y la opción de menor llega a 17 (tramo nuevo 13–17). La reseña mira toda cita de niño, en cualquier
rubro. Las vistas del equipo y del panel se anotan solo en `leerNino`. Con contrato no se pregunta hasta que se cumple. Cambiar la hora no vuelve a pedir ni toca los datos. La cita o inscripción con datos de un
niño no la cuenta El Compa: es lo seguro, y la ayuda lo dice.

**Guardián:** `datosDeMenores` (fragmento propio) con su «al revés». **Prueba:** `ninos-datos`. **Ayuda:** citas, privacidad de datos de niños, descargar mis datos y Super Admin, ES/EN.

## Relevo (24 dic)

Ni-1 terminada y entregada a Integración (`c389c571e`; migraciones 1201–1206). El carril queda en pausa por la decisión JV: solo cambia el orden, no el plan.

**Al volver, en este orden:**
1. **Recorrer a mano en pantalla una inscripción completa: pago, cambio, cancelación y devolución** (cliente, negocio y Super Admin; teléfono y computadora; ES/EN). En Ni-1 no se hizo; solo corrieron en verde `nin4b` e `ins4e`.
2. Mirar por qué `adm4eg` sale roja en una base de trabajo usada y verde en la limpia («dice el rubro y el curso»); parece que otras inscripciones empujan esa fila de la lista, sin confirmar.
3. Repetir entera `alrevesPuertaInsc`: cazó 17 de 17, pero su pasada final se cortó por tiempo.
4. Comprobar que la función común de licencias ya está unida en este carril (la une Confianza) y repetir `ninos-puerta`.
5. Seguir con Ni-2 a Ni-7 y De-1 a De-7 (sin empezar). Las dos categorías siguen apagadas hasta su cierre.

**Para no olvidar:** migraciones libres de este carril, 1207–1219. El motor de inscripciones es de Cursos: lo cambiado ahí se le avisó.

`lib/frenar.ts` (Planes, `claude/carril-planes` @ `32b12c70d`, paquete 6) es la única entrada para frenar un negocio; las inscripciones ya pasan por ahí. Si Ni-2+ o De-1+ cobran algo fuera de `operations` o de las inscripciones, se suma en `frenar-negocio.ts` y en `sinTerminar`, con el candado del negocio primero (guardián frenarPorSeguridad).
