/* Seguridad · S-74 (24 dic) · ¿Puede un negocio ver el teléfono de esta persona? ÚNICO lugar de la regla, para todos los motores (cita, renta, viaje, fiesta, clase, pedido, empleo). La
   condición vive en la consulta: el número no sale de la base si no toca, así que tampoco llega a una exportación, un aviso, un impreso ni la app Negocios.
   · Una operación: desde que se confirma hasta `tel_negocio_h` horas después de terminar o cancelarse (Configuración). Con un reclamo de ayuda o una disputa abiertos, mientras duren (uno
     contestado, las mismas horas desde la respuesta). Una que nadie cerró y no está en marcha deja de enseñarlo a las mismas horas de cuando debía terminar; sin hora puesta, de cuando se confirmó.
   · Una urgencia que se canceló o que quedó en «No había nadie»: nada, desde ese momento. Quien ya no va no se queda con el teléfono de quien pidió ayuda.
   · Un empleo: mientras la solicitud está viva y la vacante abierta o en pausa. Cubierta la vacante, a quien el negocio había contestado (llamar o entrevista), `tel_empleo_dias` días.
   Un nulo es «no». Después se escribe por Mensajes. El teléfono que el propio negocio anotó en sus clientes es suyo y no pasa por aquí. Quien mira el panel en solo lectura no lo ve.
   `o`, `a` y `j` son los alias de operations, job_applications y job_postings; sale texto SQL fijo. Guardián telefonoSoloMientrasDura. */
import { AYUDA_DE_HOY, DISPUTA_DE_HOY } from "./de-quien-sql";
import { cfgSql } from "./config";

const H = `make_interval(hours => ${cfgSql("tel_negocio_h")})`;
export const VE_TELEFONO = (o: string) =>
  `coalesce(not (${o}.status = 'cancelled' and ${o}.details ? 'emer') and (not (${o}.status = 'done' and coalesce(${o}.status_detail, '') = 'noshow' and ${o}.details ? 'emer')) and ((${o}.status = 'confirmed' and (${o}.status_detail is not null or coalesce(${o}.scheduled_at, ${o}.confirmed_at) + make_interval(mins => coalesce(${o}.duration_min, 0)) > now() - ${H}))
     or (${o}.status = 'done' and ${o}.done_at > now() - ${H}) or (${o}.status = 'cancelled' and ${o}.confirmed_at is not null and ${o}.cancelled_at > now() - ${H})
     or ((${o}.status in ('confirmed', 'done') or ${o}.confirmed_at is not null) and (exists (select 1 from help_requests hr where hr.operation_id = ${o}.id and ${AYUDA_DE_HOY("hr")} and (hr.status in ('open', 'escalated') or (hr.status = 'answered' and hr.reply_at > now() - ${H}))) or exists (select 1 from disputes di where di.operation_id = ${o}.id and ${DISPUTA_DE_HOY("di", o)} and di.status in ('needs_response', 'under_review'))))), false)`;
export const VE_TELEFONO_CANDIDATO = (a: string, j: string) =>
  `coalesce(${j}.hidden_at is null and ((${a}.status in ('sent', 'seen', 'contact', 'interview') and ${j}.status in ('live', 'paused'))
     or (${a}.status in ('contact', 'interview') and ${j}.status = 'filled' and ${j}.filled_at > now() - make_interval(days => ${cfgSql("tel_empleo_dias")}))), false)`;
