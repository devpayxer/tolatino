// Prueba al revés del guardián mensajesDelDueno (2 ene: los mensajes de antes se quedan con quien atendió la conversación).
const M = 'packages/db/migrations/1520_los_mensajes_del_dueno.sql', W = 'apps/web', L = `${W}/lib`, J = `${L}/mensajes.ts`;
const bien = require('../lib/alreves-casos.cjs')('mensajesDelDueno', [
  [M, "or m.sender = 'auto' and m.compa and not exists (select 1 from compa_handoffs h where h.chat_message_id = m.id))", ')', 'también El Compa'],
  [`${L}/de-quien-sql.ts`, '${m}.id <= (select hilo_contestado_antes(${hilo})) and ', '', 'lo que nadie contestó lo ve quien llega'],
  [`${L}/de-quien.ts`, '?.si !== false', '?.si === true', 'sin saberlo, no se enseña'],
  [`${W}/app/api/mensajes/foto/[id]/route.ts`, ' && !(await mensajeDeAntes(m.biz, m.msg))', '', 'no se le entrega al negocio'],
  [J, '`and not ${MSJ_DE_ANTES("m", "$2", "$1")}`', '""', 'no traen lo de antes'],
  [J, 'and m.id > $2 and not ${MSJ_DE_ANTES("m", "$3", "$1")}', 'and m.id > $2', 'no traen lo de antes'],
  [J, "when ua.si is true then '${DEL_ANTERIOR}' else t.last_text", 'else t.last_text', 'no dice lo último de antes'],
  [J, 'city_id as city from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`', 'city_id as city from chat_threads t where t.id = $1 and t.business_id = $2`', 'mira de quién es (7 sitios)'],
  [J, 'city_id as city from chat_threads t where t.id = $1 and t.business_id = $2 and not ${HILO_DE_ANTES("t", "$2")}`', 'city_id as city from chat_threads where id = $1 and business_id = $2`', 'por su número sin la regla'],
  [`${L}/compa/conversacion.ts`, ' and not ${HILO_DE_ANTES("t")} left join', ' left join', 'el borrador de El Compa'],
  [`${L}/compa/conversacion.ts`, ' and not ${DE_ANTES("m.at")}', '', 'por WhatsApp o SMS'],
  [`${L}/compa/interruptores.ts`, '`not ${MSJ_DE_ANTES(m, neg, "$1")} and ', '`', 'El Compa lee lo mismo'],
  [`${L}/compa/respuesta-auto.ts`, ' and not ${MSJ_DE_ANTES("m", "$1", "t.id")}', '', 'lo que contestó El Compa antes'],
  [`${L}/traduccion.ts`, ' and not ${MSJ_DE_ANTES("m", "t.business_id", "t.id")}', '', 'solo lo que puede leer'],
  [`${L}/panel-menu.ts`, 'count(*)::int as n from chat_threads where', 'count(*)::int as n from chat_messages where', 'no está anotado'],
]);
console.log(bien ? '✓ todos los defectos se cazaron' : '✗ algún defecto no se cazó');
process.exit(bien ? 0 : 1);
