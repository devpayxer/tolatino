# Doctores · relevo (24 dic)

Rama `claude/carril-doctores`. Plan: `doctores-completa.md` (decisión GL). Doctores sigue **apagada**. Orden del fundador del 24 dic: se termina lo abierto y no se empieza nada nuevo.

## Hecho
| Mandato | Estado |
|---|---|
| DO-1, DO-2, DO-3 | Hechos. De DO-3 faltan el nombre del paciente, «Mi familia» y el permiso del motivo (abajo) |
| DO-4 | Hecho: sin cita y su fila de hoy (de Pro), pantalla de la sala, examen DOT, cómo prepararse, próxima hora en la tarjeta |
| DO-7 | Sesiones de un paquete y visitas de un tratamiento. Falta el plan dental de un paciente |
| Pedidos de Revisión | DOC-1 («Solo con seguro») y DOC-2 (agregar un seguro de un toque). DOC-1 no tiene prueba ni captura propia |

## Falta, y de quién depende
| Qué | Depende de |
|---|---|
| Nombre del paciente (hijo u otra persona) y «Mi familia» | S-36 (Pendientes), en `main`. La pantalla es de Doctores; guarda `lib/paciente-cita.ts` |
| «Ver motivo y nota del paciente». **Condición para encender Doctores** | Equipo ya lo entregó (`f7c7a41a2`, clave `pac`, `leePaciente` en `lib/equipo-partes.ts`), aún no en `main`. En un mismo commit: `PACIENTE_LISTO = true`, la lectura en `citas-panel.ts`, su auditoría, la pantalla y la ayuda. Recepción lee «Hay un motivo escrito, lo ve quien atiende»; quien atiende, solo sus citas; si la cita cambia de persona, el permiso va con ella. El motivo no viaja a quien no puede verlo |
| Consulta por video: puerta de forma | País, `formaExigir` en `main`. Va en `enviarCitaSalud`, dentro de la transacción, con la forma `cita_video`, y su fila en `formas-por-lugar.mjs`. Mover o cancelar no pregunta |
| Licencia vigente, examinador DOT, repaso de estética y nutrición | S-58 (Confianza), en `main` |
| Plan dental de un paciente | S-36. Se construye apagado y suma su fila a la tabla de datos antes de encender |
| DO-8 veterinario, DO-5 en casa y traslados, DO-6 farmacia y equipo, DO-9 cierre | No empezados. Se abren cuando el fundador lo diga. DO-5 espera a Transporte y H-2; DO-6, a Tiendas |

DO-8, por dónde empezar: tabla propia de mascotas (nombre, especie, peso) con el patrón de `lib/vehiculos.ts`; luego vacunas y recordatorios; luego urgencia de 24 horas. No hay código. Primera migración libre del rango: **1094**.

## No probado
La batería completa, los 9 dispositivos y `alrevesRls` no se han corrido en esta rama. El recorrido en pantalla de a domicilio y de Super Admin tampoco.

## Abierto, menor (para LAUNCH)
- Opciones y extras: la reserva de Doctores no los pide y el editor ya no los ofrece. Al construirlos se puede reusar H2 de Profesionales (`783f3408e`). Las plantillas de óptica, laboratorio y vacunas traen opciones que hoy nadie ve.
- «Para mi hijo» no distingue entre dos hijos con el mismo paquete: el consultorio corrige el número.
- Si se cancela la primera sesión, la segunda enseña el precio completo, pero su total guardado sigue en 0.
- Las citas pedidas antes de las sesiones no cuentan como sesión.
- El detalle del servicio en Super Admin no enseña el texto de las visitas.
- Al apagar un seguro y volver a encenderlo, «gratis con tu seguro» no vuelve solo.
- La política de privacidad tiene que decir los 12 meses de los mensajes.
- Medir con volumen real: el barrido de la lista de espera, el de la próxima hora y el refresco del panel.
- «Cita hoy»: cerrar por hoy, el horario, la pausa y «no tomo pacientes nuevos» se reflejan en el minuto siguiente; un cambio en un servicio o en una licencia puede tardar hasta una hora.
- Veterinario: el editor todavía ofrece «sin desodorante» y «posible embarazo», que son de personas. Se quita en DO-8.
- «Llega 15 minutos antes» lo dice la app, no el consultorio: decidir si se queda.
