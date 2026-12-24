-- 0774 · Soporte · «Resolver y devolver» de una cita con varios cobros: una fila de support_refunds por cobro, con la llave de su devolución
--   (tk-<intento>-p<cobro>). El tope del rol lo sigue poniendo la base en cada fila (support_refunds_antes suma lo ya devuelto en el caso).
-- compatible: el check solo se ensancha (tk-<intento> sigue valiendo); no cambia ninguna fila. La app de antes escribe la llave de siempre.
begin;
set local lock_timeout = '5s';
alter table support_refunds drop constraint if exists support_refunds_idem_key_check;
alter table support_refunds add constraint support_refunds_idem_key_check check (idem_key ~ '^tk-[0-9a-f-]{36}(-p[0-9]{1,18})?$') not valid;
alter table support_refunds validate constraint support_refunds_idem_key_check;
commit;
