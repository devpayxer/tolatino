import "server-only";

/* Seguridad · S-36 · Si lo que se pidió en una operación es delicado: lo dice la propia operación (details.neutro, que pone quien la crea) o la única lista, la de la base (0805,
   negocio_delicado(), por las subcategorías del negocio). Donde sea verdad, ni el Super Admin ni un archivo exportado dicen qué pidió la persona. `o`: el alias (o la tabla) de
   operations en la consulta, siempre un texto fijo. Guardián inscripcionesReservadas. */
export const OPERACION_DELICADA = (o: string) => `(coalesce(${o}.details->>'neutro', '') = 'true' or negocio_delicado(${o}.business_id))`;
/* Lo que dicen los avisos (en la app, por SMS y por correo) en lugar del servicio cuando la operación es delicada. */
export const SIN_SERVICIO = { es: "una cita", en: "a booking" };
