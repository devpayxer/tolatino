-- 1472 · 31 dic · «No ha llegado nadie» (docs/diseno/plan/nadie-llego.md; dinero). En una visita de Hogar, o de Auto a domicilio, que el negocio marcó «Llegué» y nada más, la persona puede decir que no
-- hay nadie. Es el mismo reclamo que «No me atendieron» (help_requests.reason = 'noatendio'): si el negocio lo acepta o no contesta en su plazo, la visita se cancela (cancel_reason = 'nadie_vino') y
-- vuelve todo lo pagado.
--   · nadie_llego_min (Configuración): cuánto espera la persona, el espejo de nadie_espera_min.
--   · Seis avisos, con el grupo y los canales de sus hermanos de hoy (0584, 0609, 0221 y 1242).
--   · plan_meses_calcular: la visita que el negocio no dio cuenta como puesta con las mismas razones que lib/cita-razones.ts › REPONEN_SQL (faltaban nadie_vino y silencio).
-- compatible: solo agrega filas; la función contesta lo mismo mientras nadie escriba esas dos razones. Repetible.
-- Vuelta atrás: el código de antes; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('nadie_llego_min', 0, 60, 10, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Visitas · «No ha llegado nadie»: se puede decir después de","en":"Visits · “Nobody has come”: can be said after"}',
   '{"es":"Hogar y Auto a domicilio. Minutos desde que el negocio marcó «Llegué» o desde que empieza la franja, lo que pase después. Si no contesta en su plazo, la visita se cancela y vuelve todo lo pagado.","en":"Home services and mobile Auto. Minutes since the business marked “I arrived” or since the window starts, whichever is later. If it does not reply in time, the visit is cancelled and everything paid is refunded."}', 74)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, biz_parte, biz_suyo, title, body)
select n.key, t.grp, t.pref, t.sms, t.sms_mode, t.push, t.push_private, t.app, t.biz_pref, t.biz_parte, t.biz_suyo, n.title::jsonb, n.body::jsonb
  from (values
    ('cita_nadie_vino', 'tx', 'cita_noatendio', '{"es":"Tu visita quedó cancelada","en":"Your visit was cancelled"}', '{"es":"{negocio} no llegó a tu visita del {dia} a las {hora}: quedó cancelada.{dinero}","en":"{negocio} did not come to your visit on {dia} at {hora}: it was cancelled.{dinero}"}'),
    ('cita_nadie_si', 'tx', 'cita_noat_si', '{"es":"El negocio dice que sí estuvo","en":"The business says they were there"}', '{"es":"{negocio} contestó que sí estuvo en tu visita. Si no fue así, pide que To''Latino lo revise.","en":"{negocio} replied that they were at your visit. If that is not right, ask To''Latino to review it."}'),
    ('biz_cita_nadie_vino', 'biz', 'biz_cita_noatendio', '{"es":"Una visita quedó cancelada","en":"A visit was cancelled"}', '{"es":"{cliente} dijo que no llegó nadie el {dia} a las {hora}: la visita {num} quedó cancelada.{dinero}","en":"{cliente} said nobody came on {dia} at {hora}: visit {num} was cancelled.{dinero}"}'),
    ('biz_help_nadie', 'biz', 'biz_help_cita', '{"es":"El cliente dice que no ha llegado nadie","en":"The client says nobody has come"}', '{"es":"{cliente} espera la visita {num}. Llama o escribe, y contesta en {horas}: si no, la visita se cancela y vuelve lo pagado.","en":"{cliente} is waiting for visit {num}. Call or message, and reply within {hours}: if not, the visit is cancelled and what was paid is refunded."}'),
    ('biz_help_nadie_rev', 'biz', 'biz_help_rev', '{"es":"El cliente dice que no ha llegado nadie","en":"The client says nobody has come"}', '{"es":"{cliente} espera la visita {num}. Llama o escribe. To''Latino ya revisa esta visita y decide.","en":"{cliente} is waiting for visit {num}. Call or message. To''Latino is already reviewing this visit and will decide."}'),
    ('biz_nadie_retira', 'biz', 'biz_cita_noatendio', '{"es":"El cliente dice que ya llegaste","en":"The client says you are there"}', '{"es":"{cliente} retiró su aviso de la visita {num}: ya puedes seguir.","en":"{cliente} withdrew their notice about visit {num}: you can go on."}')
  ) as n(key, grp, igual, title, body) join notif_templates t on t.key = n.igual and t.grp = n.grp
on conflict (key) do nothing;

do $m$
declare f text; viejo text := $v$o.cancel_reason in ('no_llego', 'negocio', 'lic_vencida')$v$;
begin
  select pg_get_functiondef('plan_meses_calcular(bigint, date)'::regprocedure) into f;
  if position('nadie_vino' in f) = 0 then
    if position(viejo in f) = 0 then raise exception '1472: plan_meses_calcular cambió; revisar'; end if;
    execute replace(f, viejo, $v$o.cancel_reason in ('no_llego', 'negocio', 'nadie_vino', 'silencio', 'lic_vencida')$v$);
  end if;
  if (select count(*) from notif_templates where key in ('cita_nadie_vino', 'cita_nadie_si', 'biz_cita_nadie_vino', 'biz_help_nadie', 'biz_help_nadie_rev', 'biz_nadie_retira')) <> 6
     or not exists (select 1 from config_keys where key = 'nadie_llego_min') then raise exception '1472: falta un aviso o la Configuración'; end if;
end $m$;
select tolatino_privilegios();
commit;
