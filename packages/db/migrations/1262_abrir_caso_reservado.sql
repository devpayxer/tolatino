-- Seguridad · S-99. Abrir un caso reservado con su motivo: break_glass (0140) admite más clases que la ayuda. Cada apertura es de UNA persona del equipo y de UN caso, dura 10 minutos
-- (la tabla no deja pasar de 30) y solo se inserta: ni se cambia ni se borra. Las clases son las de lib/sistema/vidrio.ts (CLASES), con su permiso y su ciudad.
-- Repetible: dos veces deja lo mismo. Compatible con la app anterior: ella solo escribe 'help_request'.
-- compatible: la lista solo se amplía y la app anterior solo escribe 'help_request', que sigue en ella; la tabla es chica (una fila por apertura).
-- Vuelta atrás: no hace falta para que la app anterior funcione.
begin;
alter table break_glass drop constraint if exists break_glass_target_kind_check;
alter table break_glass add constraint break_glass_target_kind_check
  check (target_kind in ('help_request', 'support_case', 'dispute', 'chat_thread', 'compa_conversation', 'operation', 'ticket'));
commit;
