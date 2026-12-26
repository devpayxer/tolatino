// E5 (BM) · Prueba al revés de rlsTablasDelicadas: (1) se siembra cada defecto (una tabla de la tanda 1 sin RLS o sin force, una política que deja ver
// todo, la vista que lee como su dueño, una función que toca una tabla con RLS y vuelve a correr como quien la llama, una tabla delicada nueva fuera de
// la lista, una consulta por db() suelto, quién pide declarado a mano o fuera de una transacción, la purga/fusión/exportación sin declarar) y el guardián
// tiene que fallar; se restaura. (2) Contra la base de la corrida, en UNA transacción que se deshace, como tolatino_app (set local role): sin declarar no
// ve ninguna fila; la persona solo las suyas; el negocio las de sus operaciones; el equipo y el sistema todas; un id mal armado nada; no puede escribir
// la fila de otra persona; la lectura no ve nada aunque declare; op_tiene_privado responde sin abrir la fila.
// Seguridad · S-02 (tanda 2, 0455): el seguro médico (user_insurances) y los mensajes entre vecinos (dm_threads, dm_messages): sin declarar, nada;
// cada persona lo suyo y las dos personas de la conversación; otra persona ni ve ni escribe; un mensaje solo a su propio nombre; el equipo y el sistema
// todo; dm_leido y dm_iniciadas exigen a la persona (lo suyo); datos_vaciar_derivados, datos_purga_pendiente y caso_partes, solo al equipo o al sistema.
// Seguridad · S-02 (tanda 2, 0466): las tarjetas (payment_methods) y la cuenta de pagos del repartidor (driver_stripe_accounts), solo su dueña; la cuenta
// de cobro de una silla (member_payout_accounts), solo la persona de la silla: su negocio no la lee, ni la escribe, ni la borra, ni la bloquea, y ve su
// resumen por sillas_cobro_estado (otro negocio no); el equipo y el sistema todo; tarjeta_resumen y silla_cuenta_cobro responden solo lo suyo;
// tarjeta_viva, driver_cobro_ahora, driver_indep_requisitos y driver_puede_recibir_indep exigen a la persona (lo suyo), y tarjetas_en_varias_cuentas al
// equipo o al sistema.
// Seguridad · S-02 (tanda 2, 0467): la cuenta de cobro del negocio (stripe_accounts), solo el negocio dueño (lee y escribe lo suyo); otra persona nada;
// el equipo y el sistema todo; negocio_cuenta_cobro responde solo la cuenta y si cobra (0474: «pausada», siempre false).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'rlsTablasDelicadas';
const J = 'packages/db/rls.json', M1 = 'packages/db/migrations/0391_rls_tablas_delicadas.sql', M2 = 'packages/db/migrations/0455_rls_tanda2_mensajes_seguros.sql',
  MV = 'apps/web/lib/mensajes-vecinos.ts', MS = 'apps/web/lib/mis-seguros.ts', AC = 'apps/web/lib/acceso-db.ts', RP = 'apps/web/lib/repartidor-papeles.ts',
  PA = 'apps/web/lib/papeles-admin.ts', PU = 'apps/web/lib/datos/purgar.ts', FU = 'apps/web/lib/datos/fusionar.ts', EX = 'apps/web/lib/datos/exportar.ts', IN = 'apps/web/lib/inscripciones.ts',
  CF = 'apps/web/lib/citas-flujo.ts', AU = 'apps/web/app/admin/acciones-usuarios.ts', NUEVA = nuevaMigracion(),
  M53 = 'packages/db/migrations/0453_acceso_exigir_persona_cerrada.sql', M68 = 'packages/db/migrations/0468_acceso_firmado.sql', M69 = 'packages/db/migrations/0469_acceso_verificado.sql', INS = 'apps/web/instrumentation.ts',
  M3 = 'packages/db/migrations/0466_rls_tanda2_cuentas_de_pago.sql',
  M4 = 'packages/db/migrations/0467_rls_tanda2_cuenta_de_cobro_del_negocio.sql',
  PAG = 'apps/web/app/(app)/pago/acciones.ts', SE = 'apps/web/lib/stripe-eventos.ts', CO = 'apps/web/lib/cobros.ts', SI = 'apps/web/lib/sillas.ts',
  PC = 'apps/web/app/panel/acciones-cobros.ts', AD = 'apps/web/app/admin/acciones-dinero.ts',
  CA = 'apps/web/lib/comision-aviso.ts', EL = 'apps/web/lib/evt-liquidacion.ts', PB = 'apps/web/lib/pagos-banco.ts', PE = 'apps/web/lib/pedidos.ts',
  ADI = 'apps/web/lib/admin-dinero.ts', SIM = 'apps/web/app/api/pagos/simulador/alta/route.ts',
  M70 = 'packages/db/migrations/0470_rls_tanda2_mensajes.sql', MJ = 'apps/web/lib/mensajes.ts', SMS = 'apps/web/lib/sms/index.ts',
  MCALC = require('../lib/ultima-fn.cjs').archivoUltimaFn('evt_tramo_calc'), M1333 = 'packages/db/migrations/1333_liquidacion_por_tramo_y_congelado.sql', M71 = 'packages/db/migrations/0471_rls_tanda2_pagos.sql', M74 = 'packages/db/migrations/0474_cuenta_cobro_sin_pausa.sql';
// 14 dic · La migración sembrada es la MÁS NUEVA (un número después de la última), como lo sería una de verdad: con un número fijo viejo (0399), una
// función que una migración posterior redefine (driver_papeles_falta en 0449) dejaba de ser la «última definición» y el caso ya no medía nada.
function nuevaMigracion() {
  const d = 'packages/db/migrations', u = fs.readdirSync(path.join(R, d)).filter((x) => /^\d{4}_.*\.sql$/.test(x) && !x.includes('_zz_')).sort().pop();
  return `${d}/${String(Number(u.slice(0, 4)) + 1).padStart(4, '0')}_zz_alreves_rls.sql`;
}
const casos = [
  // Seguridad · S-02 (0470) · los mensajes: cada política con su dueño (ensanchada, sin «(select …)» o sin forzar, el guardián la caza), la lista no
  // se afloja, las funciones que los cuidan corren como su dueño (y las purgas exigen al equipo o al sistema) y cada consulta de la app declara quién pide.
  [M70, 'create policy acceso on chat_threads to tolatino_app\n  using ((select acceso_ve_todo()) or coalesce(user_id', 'create policy acceso on chat_threads to tolatino_app\n  using ((select acceso_ve_todo()) or (select acceso_usuario()) is not null or coalesce(user_id'],
  [M70, 'using ((select acceso_ve_todo()) or (not internal and exists (select 1 from support_cases', 'using ((select acceso_ve_todo()) or (exists (select 1 from support_cases'],
  [M70, 'using ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false) or exists (select 1 from delivery_drivers d where d.id = o.driver_id', 'using ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false) or exists (select 1 from delivery_drivers d where d.id = delivery_messages.driver_id'],
  [M70, 'using ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and coalesce(c.user_id = (select acceso_usuario()), false)))', 'using ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and (select acceso_usuario()) is not null))'],
  [M70, 'create policy acceso on admin_messages to tolatino_app using ((select acceso_ve_todo())) with check', 'create policy acceso on admin_messages to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check'],
  [M70, 'create policy acceso on phone_messages to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));', 'create policy acceso on phone_messages to tolatino_app using (acceso_ve_todo()) with check (acceso_ve_todo());'],
  [M70, 'alter table delivery_messages force row level security;\n', ''],
  ['packages/db/migrations/1046_vivienda_justa_revision.sql', "  perform acceso_exigir_ve_todo('soporte_purgar_casos'); -- la purga de la cuenta o la retención (sistema), o el equipo\n", ''],
  [M70, 'alter function chat_messages_vivo() security definer set search_path = public, pg_temp;\n', ''],
  [J, '"chat_messages": { "clase": "mensajes", "politica": "chat_mensaje"', '"zz_chat_messages": { "clase": "mensajes", "politica": "chat_mensaje"'],
  [J, '"support_messages": { "clase": "mensajes", "politica": "soporte_mensaje"', '"support_messages": { "clase": "mensajes", "politica": "compa_mensaje"'],
  // Seguridad · S-02 (revisión de 0470, M1, M2, B2) · el with check de los cuatro mensajes con autor vuelve a ser igual a using (sin atar al autor), el
  // repartidor sin «activo», y el «sin leer» del panel (una página .tsx sin funciones de primer nivel) por db() suelto: el guardián cae.
  [M70, "  with check ((select acceso_ve_todo()) or exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and (coalesce(t.user_id = (select acceso_usuario()) and (chat_messages.sender = 'user' and chat_messages.sender_user_id = (select acceso_usuario()) or chat_messages.sender = 'auto' and not chat_messages.compa and chat_messages.sender_user_id is null), false) or coalesce(t.business_id = (select acceso_negocio()) and chat_messages.sender in ('business', 'system'), false))));", "  with check ((select acceso_ve_todo()) or exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and (coalesce(t.user_id = (select acceso_usuario()), false) or coalesce(t.business_id = (select acceso_negocio()), false))));"],
  [M70, "  with check ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and delivery_messages.driver_id = o.driver_id and (coalesce(o.user_id = (select acceso_usuario()) and delivery_messages.sender = 'client', false) or delivery_messages.sender = 'driver' and exists (select 1 from delivery_drivers d where d.id = delivery_messages.driver_id and d.status = 'active' and coalesce(d.user_id = (select acceso_usuario()), false)))));", "  with check ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false) or exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.status = 'active' and coalesce(d.user_id = (select acceso_usuario()), false)))));"],
  [M70, "  with check ((select acceso_ve_todo()) or (not internal and staff_id is null and exists (select 1 from support_cases c where c.id = support_messages.case_id and (coalesce(c.user_id = (select acceso_usuario()) and (support_messages.sender = 'user' and support_messages.user_id = (select acceso_usuario()) or support_messages.sender = 'system' and support_messages.user_id is null), false) or coalesce(c.business_id = (select acceso_negocio()) and (support_messages.sender = 'user' and exists (select 1 from business_members bm where bm.business_id = c.business_id and bm.user_id = support_messages.user_id and bm.status = 'active') or support_messages.sender = 'system' and support_messages.user_id is null), false)))));", "  with check ((select acceso_ve_todo()) or (not internal and exists (select 1 from support_cases c where c.id = support_messages.case_id and (coalesce(c.user_id = (select acceso_usuario()), false) or coalesce(c.business_id = (select acceso_negocio()), false)))));"],
  [M70, "  with check ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and coalesce(c.user_id = (select acceso_usuario()), false)) and (coalesce(compa_messages.sender = 'user' and compa_messages.user_id = (select acceso_usuario()), false) or compa_messages.sender in ('compa', 'system') and compa_messages.user_id is null));", "  with check ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and coalesce(c.user_id = (select acceso_usuario()), false)));"],
  [M70, "d.id = o.driver_id and d.status = 'active' and ", "d.id = o.driver_id and "],
  ["apps/web/app/panel/[id]/[[...r]]/page.tsx", "qAcceso<{ n: number }>({ negocio: d.id }, `select count(*)::int as n from chat_threads where business_id = $1 and biz_unread > 0`", "db().query<{ n: number }>(`select count(*)::int as n from chat_threads where business_id = $1 and biz_unread > 0`"],
  [MJ, 'qAcceso<{ n: number }>({ usuario: userId }, `select coalesce(sum(user_unread), 0)::int', 'db().query<{ n: number }>(`select coalesce(sum(user_unread), 0)::int'],
  [MJ, '    qAcceso<FilaMsj>({ negocio }, MSJS.replace("__filtro__", ""), [t.id]),', '    db().query<FilaMsj>(MSJS.replace("__filtro__", ""), [t.id]),'],
  [SMS, 'qAcceso({ sistema: "sms" }, `update phone_messages set sms_status = \'sin_promo\'', 'db().query(`update phone_messages set sms_status = \'sin_promo\''],
  [CO, '    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "devolucion" });\n', ''],
  // La foto de un mensaje: chat_foto_negocio responde solo el negocio del hilo y solo a la persona declarada; la ruta lee el hilo declarando a quien pide.
  [M70, 'return (select t.business_id from chat_messages m join chat_threads t', 'return (select t.business_id || t.user_id::text from chat_messages m join chat_threads t'],
  [M70, "  perform acceso_exigir_persona(p_usuario, 'chat_foto_negocio');\n", ''],
  ['apps/web/app/api/mensajes/foto/[id]/route.ts', 'qAcceso<HiloFoto>({ usuario: me.id }, HILO_FOTO, [id])', 'db().query<HiloFoto>(HILO_FOTO, [id])'],
  ['apps/web/lib/traduccion.ts', 'qAcceso<FuenteTr>({ negocio: n.b }, FUENTE_TR_CHAT, [userId, id])', 'db().query<FuenteTr>(FUENTE_TR_CHAT, [userId, id])'],
  // Seguridad · S-02 (0471) · los cobros: forzada, su política cerrada (la persona que paga y el negocio que cobra) con «(select …)», lo que la
  // cuida como su dueño, lo que escribe como su dueño exige quién pide, las vistas de Analítica como quien consulta, y la app declara quién pide.
  [M71, 'alter table payments force row level security;\n', ''],
  [M71, 'using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id', 'using ((select acceso_ve_todo()) or (select acceso_usuario()) is not null or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id'],
  [M71, '  using ((select acceso_ve_todo()) or coalesce(user_id', '  using (acceso_ve_todo() or coalesce(user_id'],
  [J, '"payments": { "clase": "pago", "politica": "pago"', '"payments": { "clase": "pago", "politica": "persona"'],
  [M71, 'acceso_usuario() is not distinct from p.user_id or', 'acceso_usuario() is not null or'],
  [require('../lib/ultima-fn.cjs').archivoUltimaFn('refunds_al_banco'), "  perform acceso_exigir_pago(pid, 'refunds_al_banco');\n", ''],
  [M71, "  perform acceso_exigir_ve_todo('metricas_resumir');\n", ''],
  ['packages/db/migrations/0617_devolver_con_disputa.sql', 'function refunds_tope() returns trigger language plpgsql security definer set search_path = public, pg_temp as', 'function refunds_tope() returns trigger language plpgsql as'], // la 0617 la define entera
  // La cuenta de la liquidación vive en evt_tramo_calc (hoy la 1372): el caso va sobre la última definición, la que vale
  [MCALC, 'out vivos_cx int)\nlanguage sql stable security definer set search_path = public, pg_temp as $$\n  with p as (', 'out vivos_cx int)\nlanguage sql stable as $$\n  with p as ('],
  [M71, 'alter view evt_ventas_negocio_dia set (security_invoker = true);\n', ''],
  ['apps/web/lib/barrido.ts', '({ sistema: "barrido" }, ', '('],
  // Seguridad · S-02 (0471) · El nombre se resuelve en su archivo o por su import real: una consulta sin declarar sigue cayendo aunque su función se
  // llame como otras de otros archivos (leer), y quien llama por import a una función que recibe la transacción (anotarDevolucionPago de cobros.ts) sin
  // declarar, también.
  ['apps/web/lib/devolucion-consulta.ts', 'const leerDevolucion = async (id: string) => (await qAcceso<Dv>({ sistema: "devolucion-consulta" }, SEL_DEVC,', 'const leer = async (id: string) => (await db().query<Dv>(SEL_DEVC,'],
  ['apps/web/lib/dinero-alertas.ts', '      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { equipo: s.id }); // Seguridad · S-02 (0471)\n      const r = await anotarDevolucionPago(c,', '      const r = await anotarDevolucionPago(c,'],
  // Seguridad · S-02 (0471) · la tabla tras un paréntesis («left join (payments p …») por db() suelto: Ingresos del Super Admin.
  ['apps/web/lib/admin-planes.ts', 'qAcceso<{ ini: string; fee: number; n: number }>({ equipo: s.id },', 'db().query<{ ini: string; fee: number; n: number }>('],
  ['apps/web/lib/movimientos.ts', '({ usuario: userId }, ', '('],
  ['apps/web/lib/soporte.ts', '({ usuario: userId }, ', '('],
  ['apps/web/app/admin/acciones-tx.ts', 'qAcceso({ equipo: s.id }, `select 1 from payments', 'db().query(`select 1 from payments'],
  ['apps/web/lib/analitica-derivados.ts', '({ sistema: "analitica" }, ', '('],
  // Seguridad · S-02 (0471) · analitica_cobros: la app declara quién pide (equipo o sistema), no devuelve columnas de persona, tarjeta ni Stripe, y
  // el Super Admin la lee solo por conCobros.
  [M71, "  if session_user = 'tolatino_app' then perform acceso_exigir_ve_todo('analitica_cobros'); end if;\n", ''],
  [M71, ' estado text, perdio boolean,', ' estado text, card_last4 text, perdio boolean,'],
  ['apps/web/lib/admin-analitica.ts', 'txAcceso(quienAnalisis(s), (c) => fn(c as unknown as Pool))', 'fn(dbAnalisis())'],
  [SE, '  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "stripe" }); // Seguridad · S-02 (0471)', '  // Seguridad · S-02 (0471)'],
  // Seguridad · S-02 (0467) · la cuenta de cobro del negocio: forzada, su política cerrada, el disparador como su dueño, la función angosta y cada
  // llamada declara quién pide (el panel, el negocio; el Super Admin, el equipo); la compra de un cliente lee por negocio_cuenta_cobro.
  [M4, 'alter table stripe_accounts force row level security;\n', ''],
  [M69, 'using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check', 'using ((select acceso_ve_todo()) or business_id = (select acceso_negocio())) with check'],
  [M69, 'with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));', 'with check (true);'],
  [M1333, 'event_settlements_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp', 'event_settlements_antes() returns trigger language plpgsql'],
  // 0474 · la última definición de negocio_cuenta_cobro (la que mira el guardián) es la de 0474.
  [M74, 'select a.stripe_account_id, a.charges_enabled, false from stripe_accounts a', 'select a.stripe_account_id, a.charges_enabled, a.payouts_paused from stripe_accounts a'],
  [M74, 'revoke execute on function negocio_cuenta_cobro(text) from public;\n', ''],
  [J, '    "stripe_accounts": { "clase": "pago", "politica": "negocio"', '    "zz_stripe_accounts": { "clase": "pago", "politica": "negocio"'],
  [J, '"stripe_accounts": { "clase": "pago", "politica": "negocio"', '"stripe_accounts": { "clase": "pago", "politica": "persona"'],
  [PC, 'qAcceso<{ a: string }>({ negocio: a.negocio.id }, `select stripe_account_id as a from stripe_accounts', 'db().query<{ a: string }>(`select stripe_account_id as a from stripe_accounts'],
  [AD, '      await ponerAcceso(c, { equipo: s.id });\n      const n = q ?', '      const n = q ?'],
  // La cuenta y su pausa son de la plataforma: el negocio no borra la fila ni cambia la pausa (stripe_accounts_quien); el disparador, siempre.
  [M4, "  if tg_op = 'DELETE' then\n    raise exception 'acceso: la cuenta de cobro del negocio la quita solo el equipo o el sistema' using errcode = '42501';\n  end if;\n", ''],
  [M4, '\n     or new.paused_by is distinct from old.paused_by or new.paused_at', '\n     or new.paused_at'],
  [M4, 'before update or delete on stripe_accounts for each row', 'before update on stripe_accounts for each row'],
  [M4, 'if coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then return coalesce(new, old); end if;', 'if coalesce(acceso_es_dueno() or acceso_ve_todo() or acceso_negocio() is not null, false) then return coalesce(new, old); end if;'],
  // Cada lectura o escritura de la cuenta de cobro del negocio declara quién pide (el sistema, el negocio o el equipo): sin ella, el guardián la nombra.
  [CA, 'qAcceso<Falta>({ sistema: "comision-aviso" },', 'db().query<Falta>('],
  // 1247 · dentro de la transacción del martes la cuenta ya se lee por una función que corre como su dueño: el caso va sobre la lectura directa del mismo archivo
  [EL, 'qAcceso<{ biz: string; dest: string }>({ sistema: "liquidacion" },', 'db().query<{ biz: string; dest: string }>('],
  [PB, 'qAcceso<{ acct: string; biz: string; city: string | null }>({ sistema: "pagos-banco" },', 'db().query<{ acct: string; biz: string; city: string | null }>('],
  [PE, 'qAcceso<FilaAjustesPed>({ negocio },', 'db().query<FilaAjustesPed>('],
  [ADI, 'qAcceso<{ estado: string; banco: string | null; pide: string[]; pausado: boolean; motivo: string | null; desde: string | null; quien: string | null; sim: boolean; acct: string }>({ equipo: s.id },', 'db().query<{ estado: string; banco: string | null; pide: string[]; pausado: boolean; motivo: string | null; desde: string | null; quien: string | null; sim: boolean; acct: string }>('],
  [SIM, '    await ponerAcceso(c, { negocio: a.negocio.id });\n', ''],
  [CO, 'from negocio_cuenta_cobro($1) a left join delivery_settings d on d.business_id = $1`', 'from stripe_accounts a left join delivery_settings d on d.business_id = a.business_id where a.business_id = $1`'],
  // Seguridad · S-02 (0466) · tarjetas y cuentas de pago: forzadas, su política, las funciones angostas y cada llamada declara quién pide.
  [M3, 'alter table payment_methods force row level security;\n', ''],
  [M69, 'create policy acceso on driver_stripe_accounts to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario()))', 'create policy acceso on driver_stripe_accounts to tolatino_app using ((select acceso_ve_todo()) or true)'],
  [M69, '  with check ((select acceso_ve_todo()) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id', '  with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id'],
  [M69, 'coalesce(m.user_id = (select acceso_usuario()), false)))\n  with check', 'm.user_id = (select acceso_usuario())))\n  with check'],
  [M69, '  using ((select acceso_ve_todo()) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id', '  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from business_members m where m.id = member_payout_accounts.member_id'],
  [M3, "  perform acceso_exigir_negocio(p_negocio, 'sillas_cobro_estado');\n", ''],
  [M3, 'select mp.member_id, mp.status, mp.bank_last4, mp.charges_enabled from member_payout_accounts mp', 'select mp.member_id, mp.status, mp.bank_last4, mp.charges_enabled or mp.requirements = \'[]\' from member_payout_accounts mp'],
  [M3, '(p_negocio is not null and acceso_negocio() is not distinct from p_negocio)', '(acceso_negocio() = p_negocio)'],
  [M3, "  perform acceso_exigir_lectura(p_usuario, 'tarjeta_viva');\n", ''],
  [M3, "  perform acceso_exigir_lectura(u, 'driver_indep_requisitos');\n", ''],
  [M3, "  perform acceso_exigir_lectura(u, 'driver_puede_recibir_indep');\n", "  perform acceso_exigir_persona(null, 'driver_puede_recibir_indep');\n"],
  [M3, 'alter function driver_payouts_antes() security definer set search_path = public, pg_temp;\n', ''],
  ['packages/db/migrations/1005_pagos_repartidor_en_revision.sql', "  perform acceso_exigir_lectura(u, 'driver_cobro_ahora');\n", ''],
  [M3, "  perform acceso_exigir_ve_todo('tarjetas_en_varias_cuentas');\n", ''],
  [M3, 'from payment_methods m where m.stripe_pm_id = p_pm $$;', 'from payment_methods m where m.stripe_pm_id = p_pm or m.card_fingerprint = p_pm $$;'],
  [M3, 'where mp.member_id = p_miembro and mp.charges_enabled $$;', 'where mp.member_id = p_miembro $$;'],
  [M3, 'revoke execute on function driver_indep_requisitos(uuid), driver_puede_recibir_indep(uuid), tarjeta_resumen(text), ', 'revoke execute on function driver_indep_requisitos(uuid), driver_puede_recibir_indep(uuid), '],
  [J, '"payment_methods": { "clase": "pago", "politica": "persona"', '"payment_methods": { "clase": "pago", "politica": "sistema"'],
  [J, '    "member_payout_accounts": { "clase": "pago", "politica": "silla"', '    "zz_member_payout_accounts": { "clase": "pago", "politica": "silla"'],
  [PAG, 'qAcceso<{ n: number }>({ usuario: u.id }, `select count(*)::int as n from payment_methods', 'db().query<{ n: number }>(`select count(*)::int as n from payment_methods'],
  [SE, '  await ponerAcceso(c, { sistema: "stripe" });\n', ''],
  [SI, 'await qAcceso({ usuario: userId }, `insert into member_payout_accounts', 'await db().query(`insert into member_payout_accounts'],
  // Seguridad · S-02 · la tanda 2: la política de cada tabla es la de su lista, forzada, y cada consulta declara quién pide.
  [M69, 'create policy acceso on dm_threads to tolatino_app\n  using ((select acceso_ve_todo()) or coalesce((select acceso_usuario()) in (a_user_id, b_user_id), false))', 'create policy acceso on dm_threads to tolatino_app\n  using (true)'],
  [M2, 'alter table user_insurances force row level security;', ''],
  [M69, 'using ((select acceso_ve_todo()) or exists (select 1 from dm_threads t where t.id = dm_messages.thread_id and coalesce((select acceso_usuario()) in (t.a_user_id, t.b_user_id), false)))', 'using ((select acceso_ve_todo()) or exists (select 1 from dm_threads t where t.id = dm_messages.thread_id))'],
  [MV, 'return !!(await qAcceso({ usuario: viewer },\n    `select 1 from dm_messages m', 'return !!(await db().query(\n    `select 1 from dm_messages m'],
  [MS, 'return txAcceso({ usuario: userId }, async (c) => {\n    const vivos', 'return tx(async (c) => {\n    const vivos'],
  [J, '"dm_threads": { "clase": "mensajes", "politica": "conversacion"', '"dm_threads": { "clase": "mensajes", "politica": "persona"'],
  [J, '    "op_private": {', '    "zz_op_private": {'],
  [J, '"driver_background_events": { "clase": "antecedentes", "politica": "sistema"', '"driver_background_events": { "clase": "antecedentes", "politica": "persona"'],
  [J, '  "pendientes": {\n', '  "pendientes": {\n    "zz_alreves_pago": { "clase": "pago", "tanda": 1, "motivo": "caso al revés: una pendiente de tanda 1" },\n'],
  [M1, 'alter table op_private force row level security;\n', ''],
  [M1, 'alter table driver_background_events enable row level security;\n', ''],
  [M69, 'create policy acceso on driver_documents to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario()))', 'create policy acceso on driver_documents to tolatino_app using (true)'],
  // Seguridad · S-03 · la política vigente sin «(select …)» (evaluaría la verificación por fila).
  [M69, 'create policy acceso on alcohol_casos to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));', 'create policy acceso on alcohol_casos to tolatino_app using (acceso_ve_todo()) with check (acceso_ve_todo());'],
  // Seguridad · S-03 · cualquier política vigente (también de una tabla fuera de la lista) con una acceso_*() sin «(select …)».
  [M69, 'drop policy if exists acceso on stripe_accounts;\n', 'create policy zz_vecinos on chat_threads to tolatino_app using (acceso_usuario() is not null) with check (true);\ndrop policy if exists acceso on stripe_accounts;\n'],
  [M1, 'create policy acceso on driver_background_checks to tolatino_app', 'create policy acceso on driver_background_checks'],
  [M1, '|sistema:[a-z0-9][a-z0-9_.-]{0,59})$\' $$;', '|sistema:[a-z0-9][a-z0-9_.-]{0,59}|usuario:.*)$\' $$;'],
  [M1, 'alter view driver_documents_now set (security_invoker = true);\n', ''],
  [M1, 'create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql security definer set search_path', 'create or replace function papeles_barrido(lim integer default 500) returns jsonb language plpgsql set search_path'],
  [M1, "  perform acceso_exigir_sistema('papeles_barrido'); -- el barrido\n", ''],
  [M1, "  perform acceso_exigir_sistema('antecedentes_aplicar');", "  perform acceso_exigir_persona(null, 'antecedentes_aplicar');"],
  [M1, "acceso_texto() ~ '^sistema:[a-z0-9][a-z0-9_.-]{0,59}$') then\n    raise exception 'acceso: % la llama solo el sistema", "acceso_ve_todo()) then\n    raise exception 'acceso: % la llama solo el sistema"],
  [M1, "declare k driver_background_checks; a text;\nbegin\n  perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir');", "declare k driver_background_checks; a text;\nbegin\n  begin perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); exception when others then null; end;"],
  [M1, "  perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); -- la persona de Confianza que decide, la misma que declaró", "  -- perform acceso_exigir_equipo(p_staff, 'antecedentes_decidir'); -- la persona de Confianza que decide, la misma que declaró"],
  [M1, "  perform acceso_exigir_persona(u, 'driver_indep_al_dia');", "  perform 1; perform acceso_exigir_persona(u, 'driver_indep_al_dia');"],
  [M1, "where r.rolname = session_user), false) $$;", "where r.rolname = current_user), false) $$;"],
  // Seguridad · S-21 · acceso_exigir_persona responde sí o no (nunca nulo): comparación cerrada, persona no nula, coalesce y ruta fija.
  [M53, 'acceso_usuario() is not distinct from p_usuario), false) then', 'acceso_usuario() = p_usuario), false) then'],
  [M53, '(p_usuario is not null and acceso_usuario() is not distinct from p_usuario)', '(acceso_usuario() is not distinct from p_usuario)'],
  [M53, 'if not coalesce(acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() is not distinct from p_usuario), false) then', 'if not (acceso_es_dueno() or acceso_ve_todo() or (p_usuario is not null and acceso_usuario() = p_usuario)) then'],
  [M53, 'returns void language plpgsql stable set search_path = public, pg_temp as $$', 'returns void language plpgsql stable as $$'],
  [M1, "returns boolean language sql stable set search_path = pg_catalog, pg_temp\n  as $$ select coalesce((select r.rolsuper from pg_catalog.pg_roles r", "returns boolean language sql stable\n  as $$ select coalesce((select r.rolsuper from pg_roles r"],
  ['infra/produccion/compose-base.yml', '      POSTGRES_USER: tolatino\n', '      POSTGRES_USER: tolatino_migra\n'],
  ['packages/db/migrar.sh', '-U tolatino -d tolatino -qAt', '-U tolatino_migra -d tolatino -qAt'],
  ['infra/pruebas/docker-compose.yml', '      POSTGRES_USER: tolatino\n', '      POSTGRES_USER: tolatino_migra\n'],
  // acceso_texto() sin ruta fija, en su definición vigente (0469; 0392 fijaba la de 0391).
  [M69, 'parallel restricted security definer set search_path = pg_catalog, pg_temp as $$', 'parallel restricted security definer as $$'],
  // Seguridad · S-03 · la verificación vigente (0469): que cierre en falso, que corra como su dueño en el proceso de la conexión, que compare por resumen.
  [M69, "then\n    return '';\n  end if;\n  return t;", "then\n    return t;\n  end if;\n  return t;"],
  [M69, 'stable parallel restricted security definer set search_path = pg_catalog, pg_temp as $$', 'stable parallel safe set search_path = pg_catalog, pg_temp as $$'],
  [M69, "public.digest(f, 'sha256') is distinct from public.digest(encode(", "f is distinct from (encode("],
  ['packages/db/migrations/0392_acceso_ruta_fija.sql', 'alter function acceso_exigir_equipo(uuid, text) set search_path = public, pg_temp;', 'alter function acceso_exigir_equipo(uuid, text) set search_path = pg_temp, public;'],
  [PA, 'export async function papelesPorVencer(', 'export async function zzComillas() { return db().query("select 1 from driver_documents limit 1"); }\nexport async function papelesPorVencer('],
  [PA, 'export async function papelesPorVencer(', "export async function zzSimples(c: { query: (s: string) => unknown }) { await Promise.resolve(); return c.query('select count(*) from op_private'); }\nexport async function papelesPorVencer("],
  [M1, 'alter function driver_documents_antes() security definer set search_path = public, pg_temp;\n', ''],
  [M1, 'returns boolean language sql stable security definer set search_path = public, pg_temp\n  as $$ select exists (select 1 from op_private', 'returns boolean language sql stable\n  as $$ select exists (select 1 from op_private'],
  [AC, "select set_config('tolatino.acceso', $1, true) is not null", "select set_config('tolatino.acceso', $1, false) is not null"],
  [AC, 'if (x?.en_tx !== true) throw ', 'if (x?.en_tx === null) throw '],
  [AC, 'const ETIQUETA = /^[a-z0-9][a-z0-9_.-]{0,59}$/;', 'const ETIQUETA = /^.{1,60}$/;'],
  [RP, 'await qAcceso(BARRIDO, `update driver_documents set aviso_dias = $2', 'await db().query(`update driver_documents set aviso_dias = $2'],
  [RP, 'const conFila = new Set(viejos.length ? (await qAcceso<{ k: string }>(BARRIDO, `select object_key', 'const conFila = new Set(viejos.length ? (await db().query<{ k: string }>(`select object_key'],
  [PA, 'qAcceso<', 'db().query<'],
  [PA, 'qAcceso<PapelPorVencer>({ equipo: s.id }, SQL_POR_VENCER,', 'db().query<PapelPorVencer>(SQL_POR_VENCER,'],
  [PU, '    await ponerAcceso(c, { sistema: "purga" }); // E5 · también las tablas con RLS\n', ''],
  [FU, '  await ponerAcceso(c, { sistema: "fusion" });', '  await Promise.resolve();'],
  [EX, ' await ponerAcceso(t, { sistema: "exportar" }); return hacer(t);', ' return hacer(t);'],
  [AU, '    await ponerAcceso(c, { equipo: s.id }); //', '    //'],
  [IN, 'await ponerAcceso(c, { usuario: userId });', 'await Promise.resolve();'],
  // Seguridad · S-03 · quién pide va firmado y la base solo cree lo que verifica.
  [AC, "set_config('tolatino.acceso_firma', $2, true) is not null as ok`,\n    [texto, firmaAcceso(texto, x.pid, x.us, llave)]", "set_config('zz', $2, true) is not null as ok`,\n    [texto, '']"],
  [AC, 'if (!LLAVE.test(h)) throw new Error(', 'if (!LLAVE.test(h)) return Buffer.from("0"); if (!h) throw new Error('],
  [AC, '.update(`${texto}|${pid}|${microsegundos}`, "utf8")', '.update(`${texto}`, "utf8")'],
  [M68, "revoke all on table acceso_llave from tolatino_app, tolatino_lectura, tolatino_monitor;\n", ''],
  [M68, 'alter function acceso_usuario() parallel restricted;\n', ''],
  [INS, '.entornoActual() === "produccion" && !/^[0-9a-f]{64,128}$/i', '.entornoActual() === "zz" && !/^[0-9a-f]{64,128}$/i'],
  ['infra/produccion/deploy.sh', '  DB_ACCESO_LLAVE="$(envval DB_ACCESO_LLAVE)"; export DB_ACCESO_LLAVE\n', ''],
  ['packages/db/roles.sh', 'insert into acceso_llave (id, llave)', 'insert into zz_llave (id, llave)'],
  ['packages/db/roles.sh', 'se detiene aquí" >&2; exit 1; }\n[[ "$DB_ACCESO_LLAVE"', 'se detiene aquí" >&2; }\n[[ "$DB_ACCESO_LLAVE"'],
  ['apps/web/app/api/salud/route.ts', '    ok: base.ok && firma.ok,', '    ok: base.ok,'],
  ['infra/pruebas/deploy.sh', "\n  DB_ACCESO_LLAVE=$(grep -m1 '^DB_ACCESO_LLAVE=' \"$ENV_FILE\" | cut -d= -f2-) \\", ''],
  ['infra/produccion/compose-app.yml', '      DB_ACCESO_LLAVE: ${DB_ACCESO_LLAVE}\n', ''],
  [CF, 'async function borrarNotas() {\n', 'async function borrarNotas() {\n  await db().query(`select set_config(\'tolatino.acceso\', \'sistema:x\', false)`);\n'],
];
// Cada una con lo que el guardián tiene que nombrar (no basta con que falle: tiene que fallar por ESO).
const nuevas = [
  ['create table zz_alreves_kid_notes (id bigint primary key, note_enc bytea);', /clase delicada/],
  ['create table zz_alreves_messages (id bigint primary key, body text);', /clase delicada/],
  ['alter table businesses add column if not exists bank_last4 text;', /dato delicado/],
  ['create or replace function zz_escribe_como_dueno() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin update driver_documents set aviso_dias = 0 where false; end $$;', /acceso_exigir/],
  ["create or replace function zz_dinamico() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin execute format('update %I set aviso_dias = 0 where false', 'driver_documents'); end $$;", /acceso_exigir/],
  ['create or replace function zz_vacia() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin truncate zz_algo; end $$;', /acceso_exigir/],
  ['create or replace function zz_comillas() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin update "driver_documents" set aviso_dias = 0 where false; end $$;', /acceso_exigir/],
  ["create or replace function zz_copia() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin copy driver_documents (aviso_dias) from '/tmp/x'; end $$;", /acceso_exigir/],
  ["create or replace function zz_tarde() returns void language plpgsql security definer set search_path = public, pg_temp as $$ declare x int; begin x := 1; begin perform acceso_exigir_sistema('zz'); end; delete from driver_documents where false; end $$;", /acceso_exigir/],
  // Seguridad · S-02 · driver_papeles_falta la redefine 0449 (después de esta migración de prueba, 0399): el caso va con una cuya última definición es anterior.
  ["create or replace function op_tiene_privado(p_op bigint) returns boolean language sql stable as $$ select exists (select 1 from op_private p where p.operation_id = p_op) $$;", /no corre como su dueño/],
  ['create or replace view zz_alreves_docs as select user_id from driver_documents;', /security_invoker/],
  ['alter table op_private no force row level security;', /RLS encendida y forzada/],
  ['drop policy if exists acceso on driver_documents;', /una sola política/],
  ["create or replace function zz_cadena() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin raise notice '--'; update driver_documents set aviso_dias = 0 where false; end $$;", /acceso_exigir/],
  ['create or replace function zz_borra() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin drop table if exists zz_x; end $$;', /acceso_exigir/],
  ['create or replace function zz_altera() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin alter table driver_documents disable trigger all; end $$;', /acceso_exigir/],
  ['create or replace function zz_llama() returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin call zz_proc(); end $$;', /acceso_exigir/],
  ["create or replace function acceso_exigir_sistema(p_que text) returns void language plpgsql stable as $$\nbegin\n  if not (acceso_es_dueno() or acceso_texto() ~ '^sistema:[a-z0-9][a-z0-9_.-]{0,59}$') then\n    raise exception 'acceso: % sistema', p_que using errcode = '42501';\n  end if;\nend $$;", /acceso_exigir_sistema\(\) sin search_path fijo/],
  // Seguridad · S-21 · una exigencia con «if not (…)» compara quién pide de forma cerrada (sí o no, nunca nulo), en cualquier función.
  ["create or replace function zz_exige_abierta(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or acceso_usuario() = p_by) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_negocio(p_b text) returns void language plpgsql stable as $$ begin if not (p_b = acceso_negocio()) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function acceso_exigir_zz(p_u uuid) returns boolean language sql stable as $$ select acceso_usuario() <> p_u $$;", /S-21/],
  ["create or replace function zz_exige_espacios(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or acceso_usuario ( ) = p_by) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_select(p_by uuid) returns void language plpgsql stable as $$ begin if not (acceso_es_dueno() or p_by = (select acceso_usuario())) then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  ["create or replace function zz_exige_positiva(p_by uuid) returns void language plpgsql stable as $$ begin if acceso_usuario() <> p_by then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
  // Seguridad · S-03 · la base vuelve a creer el texto sin firma, otra función o una política lo lee directo, o la llave queda al alcance de la app.
  ["create or replace function acceso_texto() returns text language sql stable parallel safe set search_path = pg_catalog, pg_temp as $$ select coalesce(current_setting('tolatino.acceso', true), '') $$;", /última acceso_texto\(\) verifica la firma/],
  ["create or replace function zz_lee() returns text language sql stable as $$ select current_setting('tolatino.acceso', true) $$;", /zz_lee\(\) lee «tolatino\.acceso» sin pasar por la verificación/],
  ["create policy zz on op_private to tolatino_app using (current_setting('tolatino.acceso', true) <> '') with check (true);", /política lee «tolatino\.acceso» directo/],
  ['create policy zz on chat_messages to tolatino_app using ((select acceso_ve_todo()) or acceso_usuario() is not null) with check (true);', /sin envolverla en «\(select …\)»/],
  ['grant select on acceso_llave to tolatino_app;', /acceso_llave la lee solo el dueño/],
  ['grant select on all tables in schema public to tolatino_lectura;', /acceso_llave la lee solo el dueño/],
  ["create or replace function acceso_negocio() returns text language sql stable parallel safe as $$ select null::text $$;", /acceso_negocio\(\) parallel restricted/],
  // Seguridad · S-02 (0471) · B2-2: una vista nueva sobre los cobros que lee como su dueño, y un grant suelto sobre payments después de 0471.
  ['create or replace view zz_alreves_cobros as select id, amount_cents from payments;', /la vista zz_alreves_cobros lee una tabla con RLS/],
  ['grant select on payments to tolatino_monitor;', /grant suelto sobre payments/],
  ['grant select (id, amount_cents) on table public.payments, users to tolatino_lectura;', /grant suelto sobre payments/],
  // Seguridad · S-02 (0474) · la compra vuelve a saber si los pagos del negocio están en pausa.
  ["create or replace function negocio_cuenta_cobro(p_negocio text) returns table (cuenta text, cobra boolean, pausada boolean) language sql stable security definer set search_path = public, pg_temp as $$ select a.stripe_account_id, a.charges_enabled, a.payouts_paused from stripe_accounts a where a.business_id = p_negocio $$;", /negocio_cuenta_cobro\(\) responde solo/],
  ["create or replace function zz_exige_elsif(p_b text) returns void language plpgsql stable as $$ begin if p_b is null then return; elsif acceso_negocio() != p_b then raise exception 'zz' using errcode = '42501'; end if; end $$;", /S-21/],
];
// 24 dic · Con 275 casos pasaba de los 25 min del corredor: va en dos partes, un caso sí y otro no (alrevesRlsB.cjs corre la 2). Entre las dos corren TODOS; lo de la base, en la 1.
const PARTE = globalThis.ALREVES_RLS_PARTE ?? 1, toca = () => cuenta++ % 2 === PARTE - 1; let cuenta = 0;
if (!fs.existsSync(path.join(__dirname, 'alrevesRlsB.cjs'))) { console.log('  ✗ falta alrevesRlsB.cjs: la otra mitad de los casos no correría'); process.exit(1); }
let bien = 0, total = 0;
const guardian = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return { falla: false, out: '', lineas: [] }; } catch (e) { const lineas = String(e.stderr).split('\n').filter((l) => l.includes(`[${G}]`) && !l.startsWith('⚠')); return { falla: true, out: lineas[0] || String(e.stderr).split('\n').find((l) => l.includes('[')) || '', lineas }; } };
for (const [f, a, b] of casos) {
  if (!toca()) continue;
  total++;
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r.falla ? '✓' : '✗'} ${G} al revés (${f.split('/').pop()}: ${a.trim().slice(0, 60)})${r.out ? ' → ' + r.out.trim().slice(0, 150) : ''}`); if (r.falla) bien++;
}
// Seguridad · S-02 (0470, sms9p) · (6b) del guardián: la tabla escondida tras «${…}». El patrón viejo de avisos.ts › salirSms («update ${tabla}» con
// tabla: "notifications" | "phone_messages", por db() suelto) tiene que caer nombrando phone_messages; la forma literal de hoy pasa, y el mismo
// patrón con una lista cerrada sin tablas con RLS («tabla: "notifications"») también (el «salvo» de la regla). Cada caso mira el renglón exacto.
const AV = 'apps/web/lib/avisos.ts';
const ANOTAR_HOY = `  const anotar = () => pruebas && !sinPromo
    ? (pm ? qAcceso({ sistema: "avisos" }, \`update phone_messages set sms_id = $2::bigint where id = $1::bigint\`, [id, sms])
      : db().query(\`update notifications set sms_id = $2::bigint where id = $1::bigint\`, [id, sms]))
    : (pm ? qAcceso({ sistema: "avisos" }, \`update phone_messages set sms_id = $2::bigint, sms_status = $3, sms_at = now() where id = $1::bigint\`, [id, sms, est])
      : db().query(\`update notifications set sms_id = $2::bigint, sms_status = $3, sms_at = now() where id = $1::bigint\`, [id, sms, est]));`;
const ANOTAR_VIEJO = `  const anotar = () => pruebas && !sinPromo
    ? db().query(\`update \${tabla} set sms_id = $2::bigint where id = $1::bigint\`, [id, sms])
    : db().query(\`update \${tabla} set sms_id = $2::bigint, sms_status = $3, sms_at = now() where id = $1::bigint\`, [id, sms, est]);`;
const FIRMA = 'async function salirSms(tabla: "notifications" | "phone_messages",';
const interp = [
  ['el patrón viejo (tabla interpolada + db()) cae', [[ANOTAR_HOY, ANOTAR_VIEJO]], /avisos\.ts.*«update \$\{tabla\}» puede ser phone_messages \(tabla con RLS\) y va por db\(\) suelt/],
  ['la forma literal de hoy pasa', [], null],
  ['el patrón viejo con una lista cerrada sin RLS («tabla: "notifications"») pasa', [[ANOTAR_HOY, ANOTAR_VIEJO], [FIRMA, 'async function salirSms(tabla: "notifications",']], null],
];
for (const [que, cambios, esperado] of interp) {
  if (!toca()) continue;
  total++;
  const ruta = path.join(R, AV), orig = fs.readFileSync(ruta, 'utf8');
  const falta = cambios.find(([a]) => !orig.includes(a));
  if (falta) { console.log(`  ✗ ${G} (6b): no encontré el texto a cambiar en avisos.ts: ${falta[0].trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, cambios.reduce((t, [a, b]) => t.replace(a, () => b), orig));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const deAv = r.lineas.filter((l) => l.includes('avisos.ts'));
  const si = esperado ? deAv.some((l) => esperado.test(l)) : deAv.length === 0;
  console.log(`  ${si ? '✓' : '✗'} ${G} (6b): ${que}${si ? '' : ' → ' + (deAv.join(' | ') || r.out || '(el guardián no dijo nada de avisos.ts)').trim().slice(0, 300)}`); if (si) bien++;
}
// LAUNCH 9w («rlsTablasDelicadas, más fino») · La declaración cuenta solo en la función que recibe la transacción con la que se toca la tabla con RLS:
// (a) el callback de noAplica de planes.ts, que recibe su propia `c`, vuelve a anotar el pago sin declarar (pagoDelPlan sin su ponerAcceso) y cae
// aunque el cierre de al lado sí declare; (b) la transacción de «cambiar la tarjeta» de una renta, sin la suya, cae aunque el bloque declare en otra.
// Revisión de cobros (B2-1) · (c) quién pide antes de anotarDevolucionPago no es cualquier id: uno leído de una fila (no de la sesión ni del parámetro) cae.
const PON_V = '      await ponerAcceso(c, { usuario: userId }); // E5 · op_private tiene RLS: el cliente guarda su destinatario\n',
  INS_V = "      await c.query(`insert into op_private (operation_id, reason, note_enc) values ($1::bigint, 'destinatario', $2)`, [op, cifrar(JSON.stringify(dest))]);\n", ANTES_V = PON_V + INS_V, // S-65 declara antes, en la misma función: para probar la de abajo se quita (o, en un control, es ella la que cambia)
  S65 = '    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId }); // Seguridad · S-65 · la llave tiene RLS\n';
const ZZ = 'async function zzAlReves() { await tx(async (c) => { await registrarRetencion(c, {} as never); }); }\nvoid zzAlReves;\nexport async function registrarRetencion('; // quien llama sin declarar
const finos = [
  ['el callback de noAplica de planes sin declarar cae', 'apps/web/lib/planes.ts', '  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });\n  const seq', '  const seq',
    /planes\.ts:\d+ — terminarCobroPlan llama pagoDelPlan\(c, …\) .*desde una función que recibe «c» sin declarar quién pide en ella/],
  ['S-117 · la función que recibe la transacción y anota la devolución sin declarar en ella cae', 'apps/web/lib/planes.ts', '  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });\n  const x = p ?', '  const x = p ?',
    /planes\.ts:\d+ — anotarDevolucionPago\(c, …\) en una transacción que no declaró antes quién pide/],
  ['la transacción de la tarjeta de una renta sin declarar cae', 'apps/web/lib/rentas.ts', '      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: userId });\n      const r = (await c.query<{ cf: boolean }>(', '      const r = (await c.query<{ cf: boolean }>(',
    /rentas\.ts:\d+ — consulta a una tabla con RLS en rentaCliente con «c» sin declarar quién pide en la función que recibe esa transacción/],
  ['quién pide leído de una fila antes de anotarDevolucionPago cae', 'apps/web/app/admin/acciones-colas.ts', 'nada de la vuelta anterior\n    await ponerAcceso(c, { equipo: s.id });', 'nada de la vuelta anterior\n    await ponerAcceso(c, { usuario: fila.uid });',
    /acciones-colas\.ts:\d+ — anotarDevolucionPago\(c, …\): quién pide \(\{ usuario: fila\.uid \}\) sale de la sesión/],
  // Seguridad · S-36 · la declaración va antes de la consulta y en su misma rama; dos ramas valen si las dos declaran.
  ['S-36 · la declaración después de la consulta cae', 'apps/web/lib/viajes.ts', [[S65, ''], [ANTES_V, INS_V + PON_V]], null, /viajes\.ts:\d+ — consulta a una tabla con RLS en reservarViaje con «c» sin declarar quién pide .*antes de la consulta y en su misma rama/],
  ['S-36 · la declaración en otra rama («if» sin llaves) cae', 'apps/web/lib/viajes.ts', [[S65, ''], [ANTES_V, "      if (fotos.length) " + PON_V.trim() + "\n" + INS_V]], null, /viajes\.ts:\d+ — consulta a una tabla con RLS en reservarViaje con «c» sin declarar quién pide .*antes de la consulta y en su misma rama/],
  ['S-36 · la declaración en el bloque de otra rama cae', 'apps/web/lib/viajes.ts', [[S65, ''], [ANTES_V, "      if (fotos.length) {\n" + PON_V + "      }\n" + INS_V]], null, /viajes\.ts:\d+ — consulta a una tabla con RLS en reservarViaje con «c» sin declarar quién pide .*antes de la consulta y en su misma rama/],
  ['S-36 · la declaración tras «&&» cae', 'apps/web/lib/viajes.ts', [[S65, ''], [ANTES_V, "      fotos.length && await ponerAcceso(c, { usuario: userId });\n" + INS_V]], null, /viajes\.ts:\d+ — consulta a una tabla con RLS en reservarViaje con «c» sin declarar quién pide .*antes de la consulta y en su misma rama/],
  ['S-36 · una sola mitad de un if / else cae', 'apps/web/lib/viajes.ts', [[S65, ''], [ANTES_V, "      if (fotos.length) await ponerAcceso(c, { usuario: userId }); else await Promise.resolve();\n" + INS_V]], null, /viajes\.ts:\d+ — consulta a una tabla con RLS en reservarViaje con «c» sin declarar quién pide .*antes de la consulta y en su misma rama/],
  // La llamada queda antes de su declaración: inscribirme declara además antes (las dos mitades del if de la matrícula), así que esas dos se quitan también.
  ['S-36 · la llamada antes de la declaración cae', 'apps/web/lib/inscripciones.ts', [
    [S65, ""],
    ["      await ponerAcceso(c, { usuario: userId });\n      await guardarNotaFe(c, op, nota);\n", "      await guardarNotaFe(c, op, nota);\n      await ponerAcceso(c, { usuario: userId });\n"],
    ["      await ponerAcceso(c, { usuario: userId }); // el libro de cobros tiene RLS\n", ""],
    ["      await ponerAcceso(c, { usuario: userId });\n      await soltarOtroMonto(c, { base: `insc-${f.clave}-`", "      await soltarOtroMonto(c, { base: `insc-${f.clave}-`"],
  ], null,
    /inscripciones\.ts:\d+ — inscribirme llama guardarNotaFe\(c, …\) .*sin declarar quién pide .*antes de la llamada y en su misma rama/],
  ['S-36 · control: las dos mitades de un if / else declaran', 'apps/web/lib/viajes.ts', [[S65, "    if (fotos.length) await ponerAcceso(c, { usuario: userId }); else await ponerAcceso(c, { sistema: \"viajes\" });\n"], [ANTES_V, INS_V]], null, null],
  ['S-36 · control: las dos salidas de «? :» declaran', 'apps/web/lib/viajes.ts', [[S65, "    await (fotos.length ? ponerAcceso(c, { usuario: userId }) : ponerAcceso(c, { sistema: \"viajes\" }));\n"], [ANTES_V, INS_V]], null, null],
  ['S-36 · control: «si no la hay, la pone»', 'apps/web/lib/viajes.ts', [[S65, "    if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });\n"], [ANTES_V, INS_V]], null, null],
  // Quien reserva ya declara antes de cobrar (S-65): el motor de cobros se prueba con una llamada que no declara. Si registrarRetencion declara él, pasa; si no, cae.
  ['S-02 · registrarRetencion sin declarar cae', 'apps/web/lib/cobros.ts', [['  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { usuario: x.userId });\n', ''], ['export async function registrarRetencion(', ZZ]], null,
    /cobros\.ts:\d+ — .*registrarRetencion/],
  ['S-02 · control: registrarRetencion declara él, y esa misma llamada pasa', 'apps/web/lib/cobros.ts', [['export async function registrarRetencion(', ZZ]], null, null],
];
for (const [que, f, a, b, esperado] of finos) {
  if (!toca()) continue;
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const cambios = Array.isArray(a) ? a : [[a, b]], falta = cambios.find(([x]) => orig.split(x).length !== 2); // cada texto, una sola vez
  if (falta) { console.log(`  ✗ ${G} (fino): no encontré una sola vez el texto a cambiar en ${f}: ${falta[0].trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, cambios.reduce((s, [x, y]) => s.replace(x, () => y), orig));
  let r; try { r = guardian(); } finally { fs.writeFileSync(ruta, orig); }
  const si = esperado ? r.falla && r.lineas.some((l) => esperado.test(l)) : !r.falla; // sin «esperado»: un control que tiene que pasar
  console.log(`  ${si ? '✓' : '✗'} ${G} (fino): ${que}${si ? '' : ' → ' + (r.lineas.join(' | ') || r.out || '(el guardián no falló)').trim().slice(0, 300)}`); if (si) bien++;
}
for (const [sql, esperado] of nuevas) {
  if (!toca()) continue;
  total++;
  const ruta = path.join(R, NUEVA);
  if (fs.existsSync(ruta)) { console.log(`  ✗ ${G}: ${NUEVA} ya existe (no la piso)`); continue; }
  fs.writeFileSync(ruta, `begin;\n${sql}\ncommit;\n`);
  let r; try { r = guardian(); } finally { fs.unlinkSync(ruta); }
  const linea = r.lineas.find((l) => esperado.test(l)), ok = r.falla && !!linea;
  console.log(`  ${ok ? '✓' : '✗'} ${G} al revés (migración nueva: ${sql.slice(0, 90)})${ok ? ' → ' + linea.trim().slice(0, 150) : ` → no nombra ${esperado}: ${r.out.trim().slice(0, 150)}`}`); if (ok) bien++;
}

// (2) Contra la base, en una transacción que se deshace (nada queda): el dueño siembra, y como tolatino_app (set local role) se mira qué ve cada quien.
let base = null; try { base = ENT.DB; } catch { base = null; }
if (PARTE !== 1) { /* la base la mira la parte 1 */ }
else if (!base) { total++; console.log(`  ✗ ${G}: sin base de la corrida (PRUEBAS_DB_CONT): la parte contra la base no corrió`); }
else {
  const [t1, t2, t3] = require('../lib/telefono-libre.cjs').telefonosLibres('570555', 3).map((x) => '+1' + x); // tres libres (la transacción se deshace)
  // Seguridad · S-03 · Quién pide va firmado (lib/acceso-db.ts): aquí se firma igual, con la llave de la base, en una función temporal; y una firma hecha
  // en OTRA transacción de esta misma conexión (firma_vieja) para comprobar que no sirve en esta.
  const sql = `\\set ON_ERROR_STOP 1
select encode(hmac(convert_to('sistema:alreves|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), (select llave from acceso_llave where id = 1), 'sha256'), 'hex') as firma_vieja \\gset
begin;
update feature_flags set enabled = true, scope = 'all' where key = 'reparto.independientes';
with a as (insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('${t1}', now(), 'Uno', 'Rls', 'hzl', true), ('${t2}', now(), 'Dos', 'Rls', 'hzl', true) returning id, phone)
select set_config('zz.u1', (select id::text from a where phone = '${t1}'), true) is not null and set_config('zz.u2', (select id::text from a where phone = '${t2}'), true) is not null as sembrado;
insert into driver_profiles (user_id, city_id, display_name) values (current_setting('zz.u1')::uuid, 'hzl', 'Uno'), (current_setting('zz.u2')::uuid, 'hzl', 'Dos');
insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on)
  select u::uuid, 'hzl', 'license', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200 from unnest(array[current_setting('zz.u1'), current_setting('zz.u2')]) u;
select set_config('zz.op', (select o.id::text from operations o where o.user_id is not null and o.business_id is not null and not exists (select 1 from op_private p where p.operation_id = o.id) order by o.id limit 1), true) is not null as op;
select set_config('zz.ou', (select user_id::text from operations where id = current_setting('zz.op')::bigint), true) is not null and set_config('zz.ob', (select business_id from operations where id = current_setting('zz.op')::bigint), true) is not null as op2;
insert into op_private (operation_id, reason, note_enc) values (current_setting('zz.op')::bigint, 'destinatario', null);
select set_config('zz.k', coalesce((select encode(llave, 'hex') from acceso_llave where id = 1), ''), true) is not null as llave;
create function pg_temp.zz_firmar(t text) returns boolean language sql volatile as $f$ select set_config('tolatino.acceso', t, true) is not null and set_config('tolatino.acceso_firma', encode(hmac(convert_to(t || '|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), decode(current_setting('zz.k'), 'hex'), 'sha256'), 'hex'), true) is not null $f$;
-- S-01 (0472) · la lectura ya no tiene select en estas tablas: «no ve nada» es 0 filas o el permiso negado (más cerrado aún).
create function pg_temp.zz_cuenta(t text) returns text language plpgsql as $f$ declare n bigint; begin execute format('select count(*) from %I', t) into n; return n::text; exception when insufficient_privilege then return 'negado'; end $f$;
-- S-02 · el seguro de cada una, una conversación entre u1 y u2 (u2 sigue a u1: u1 le puede escribir) y una tercera persona fuera de ella.
with a as (insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('${t3}', now(), 'Tres', 'Rls', 'hzl', true) returning id)
select set_config('zz.u3', (select id::text from a), true) is not null as tercera;
insert into user_insurances (user_id, kind) select u::uuid, 'none' from unnest(array[current_setting('zz.u1'), current_setting('zz.u2')]) u;
insert into follows (follower_user_id, target_kind, target_id) values (current_setting('zz.u2')::uuid, 'user', current_setting('zz.u1')) on conflict do nothing;
with t as (insert into dm_threads (a_user_id, b_user_id, city_id, started_by) values (least(current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid), greatest(current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid), 'hzl', current_setting('zz.u1')::uuid) returning id)
select set_config('zz.dt', (select id::text from t), true) is not null as hilo;
insert into dm_messages (thread_id, sender_user_id, body) values (current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid, 'Hola, vecino');
-- S-02 (0466) · una tarjeta y la cuenta de pagos de u1 (repartidor) y una silla de u2 en el negocio zz.ob con su cuenta de cobro.
with p as (insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values (current_setting('zz.u1')::uuid, 'pm_sim_visa_4242_zz' || substr(md5(random()::text), 1, 8), 'visa', '4242', '12/30', true) returning stripe_pm_id)
select set_config('zz.pm', (select stripe_pm_id from p), true) is not null as tarjeta;
insert into driver_stripe_accounts (user_id, city_id, stripe_account_id, simulated) values (current_setting('zz.u1')::uuid, 'hzl', 'acct_sim_drv-' || current_setting('zz.u1'), true);
with m as (insert into business_members (business_id, kind, display_name, user_id) values (current_setting('zz.ob'), 'renter', 'Silla Rls', current_setting('zz.u2')::uuid) returning id)
select set_config('zz.mb', (select id::text from m), true) is not null as silla;
insert into member_payout_accounts (member_id, business_id, stripe_account_id, simulated, charges_enabled) values (current_setting('zz.mb')::uuid, current_setting('zz.ob'), 'acct_sim_m-' || current_setting('zz.mb'), true, true);
-- S-02 (0467) · la cuenta de cobro del negocio zz.ob (cobra) y la de otro negocio zz.ob2.
select set_config('zz.ob2', (select id from businesses where id <> current_setting('zz.ob') order by id limit 1), true) is not null as otro;
insert into stripe_accounts (business_id, stripe_account_id, simulated, charges_enabled, bank_last4) values (current_setting('zz.ob'), 'acct_sim_zz-' || md5(random()::text), true, true, '6789')
  on conflict (business_id) do update set charges_enabled = true, payouts_paused = false;
insert into stripe_accounts (business_id, stripe_account_id, simulated) values (current_setting('zz.ob2'), 'acct_sim_zz-' || md5(random()::text), true) on conflict (business_id) do nothing;
-- S-02 (0470) · los mensajes: un hilo de u1 con el negocio zz.ob y su mensaje; un mensaje del reparto en una operación con repartidor (su cliente, su
-- negocio y su repartidor); un caso de Soporte de u1 con su mensaje y una nota interna; una conversación de u1 con El Compa; un mensaje del equipo a
-- u1 y un SMS a un teléfono sin cuenta.
with t as (insert into chat_threads (user_id, business_id, city_id) values (current_setting('zz.u1')::uuid, current_setting('zz.ob'), 'hzl') on conflict (user_id, business_id) do update set last_at = chat_threads.last_at returning id)
select set_config('zz.ct', (select id::text from t), true) is not null as chat;
insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'user', current_setting('zz.u1')::uuid, 'Hola, negocio');
select set_config('zz.dop', (select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id where d.status = 'active' and d.user_id is not null and o.user_id is not null and o.business_id is not null and d.user_id <> o.user_id order by (o.status = 'confirmed') desc, o.id limit 1), true) is not null as reparto;
select set_config('zz.dcu', (select user_id::text from operations where id = current_setting('zz.dop')::bigint), true) is not null and set_config('zz.dob', (select business_id from operations where id = current_setting('zz.dop')::bigint), true) is not null
   and set_config('zz.ddu', (select d.user_id::text from operations o join delivery_drivers d on d.id = o.driver_id where o.id = current_setting('zz.dop')::bigint), true) is not null as reparto2;
insert into delivery_messages (operation_id, city_id, driver_id, kind) select o.id, o.city_id, o.driver_id, 'afuera' from operations o where o.id = current_setting('zz.dop')::bigint;
-- El chat del cliente con su repartidor (delivery_messages_cliente_vivo: la entrega activa y reparto.chat_cliente encendido), solo dentro de esta transacción.
update feature_flags set enabled = true where key = 'reparto.chat_cliente';
with c as (insert into support_cases (number, user_id, city_id, topic, sla_due_at) values ('TK-' || (900000000 + floor(random() * 99999999))::bigint, current_setting('zz.u1')::uuid, 'hzl', 'cuenta', now() + interval '1 day') returning id)
select set_config('zz.sc', (select id::text from c), true) is not null as caso;
insert into support_messages (case_id, city_id, sender, user_id, body) values (current_setting('zz.sc')::bigint, 'hzl', 'user', current_setting('zz.u1')::uuid, 'Necesito ayuda');
insert into support_messages (case_id, city_id, sender, staff_id, body, internal) values (current_setting('zz.sc')::bigint, 'hzl', 'staff', current_setting('zz.u2')::uuid, 'Nota del equipo', true);
with c as (insert into compa_conversations (number, use, surface, user_id, city_id) values ('CP-' || (900000000 + floor(random() * 99999999))::bigint, 'neighbor', 'support_page', current_setting('zz.u1')::uuid, 'hzl') returning id)
select set_config('zz.cc', (select id::text from c), true) is not null as compa;
insert into compa_messages (conversation_id, city_id, sender, user_id, text) values (current_setting('zz.cc')::bigint, 'hzl', 'user', current_setting('zz.u1')::uuid, 'Hola, Compa');
insert into admin_messages (target_kind, target_id, user_id, city_id, channel, body, reason, by_staff) values ('user', current_setting('zz.u1'), current_setting('zz.u1')::uuid, 'hzl', 'push', 'Hola desde el equipo', 'Prueba al revés', current_setting('zz.u2')::uuid);
insert into phone_messages (phone_enc, phone_hash, city_id, tpl, body, sms_status) values (decode('00', 'hex'), encode(sha256(convert_to('zz-rls', 'UTF8')), 'hex'), 'hzl', (select key from notif_templates order by key limit 1), 'Prueba', 'pruebas');
-- S-02 (0471) · un cobro de u1 al negocio zz.ob y uno de u2 al negocio zz.ob2.
with p as (insert into payments (operation_id, user_id, business_id, city_id, kind, seq, amount_cents, status, simulated) values (current_setting('zz.op')::bigint, current_setting('zz.u1')::uuid, current_setting('zz.ob'), 'hzl', 'extra', 498, 1000, 'held', true) returning id)
select set_config('zz.p1', (select id::text from p), true) is not null as cobro1;
with p as (insert into payments (operation_id, user_id, business_id, city_id, kind, seq, amount_cents, status, simulated) values (current_setting('zz.op')::bigint, current_setting('zz.u2')::uuid, current_setting('zz.ob2'), 'hzl', 'extra', 499, 2000, 'held', true) returning id)
select set_config('zz.p2', (select id::text from p), true) is not null as cobro2;
set local session authorization tolatino_app;
select 't3sin:' || (select count(*) from payment_methods where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_stripe_accounts where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from member_payout_accounts where member_id = current_setting('zz.mb')::uuid);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
select 't3u1:' || (select count(*) from payment_methods where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from payment_methods where user_id <> current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_stripe_accounts) || ':' || (select count(*) from member_payout_accounts);
do $w$ begin perform driver_cobro_ahora(current_setting('zz.u1')::uuid); perform set_config('zz.k2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k2', 'negado', true); when others then perform set_config('zz.k2', 'otro:' || sqlstate, true); end $w$;
select set_config('zz.tv1', tarjeta_viva(current_setting('zz.u1')::uuid, current_setting('zz.pm'))::text, true) is not null;
do $w$ begin perform tarjetas_en_varias_cuentas(2); perform set_config('zz.k3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k3', 'negado', true); when others then perform set_config('zz.k3', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u2'));
select 't3u2:' || (select count(*) from payment_methods) || ':' || (select count(*) from driver_stripe_accounts) || ':' || (select count(*) from member_payout_accounts where member_id = current_setting('zz.mb')::uuid);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $w$ declare n bigint; begin update member_payout_accounts set updated_at = updated_at where member_id = current_setting('zz.mb')::uuid; get diagnostics n = row_count; perform set_config('zz.w5', n::text, true); exception when insufficient_privilege then perform set_config('zz.w5', 'negado', true); when others then perform set_config('zz.w5', 'otro:' || sqlstate, true); end $w$;
do $w$ declare n bigint; begin delete from member_payout_accounts where member_id = current_setting('zz.mb')::uuid; get diagnostics n = row_count; perform set_config('zz.w8', n::text, true); exception when insufficient_privilege then perform set_config('zz.w8', 'negado', true); when others then perform set_config('zz.w8', 'otro:' || sqlstate, true); end $w$;
select 't3neg:' || (select count(*) from payment_methods) || ':' || (select count(*) from driver_stripe_accounts) || ':' || (select count(*) from member_payout_accounts where member_id = current_setting('zz.mb')::uuid) || ':' || (select count(*) from (select 1 from member_payout_accounts where member_id = current_setting('zz.mb')::uuid for update) z) || ':' || current_setting('zz.w5', true) || ':' || current_setting('zz.w8', true) || ':' || (select count(*) from sillas_cobro_estado(current_setting('zz.ob')) s where s.miembro = current_setting('zz.mb')::uuid and s.cobra and s.estado = 'pending');
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob2'));
do $w$ begin perform sillas_cobro_estado(current_setting('zz.ob')); perform set_config('zz.k6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k6', 'negado', true); when others then perform set_config('zz.k6', 'otro:' || sqlstate, true); end $w$;
select 't3otro:' || (select count(*) from member_payout_accounts) || ':' || current_setting('zz.k6', true) || ':' || (select count(*) from sillas_cobro_estado(current_setting('zz.ob2')));
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
do $w$ begin insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, simulated) values (current_setting('zz.u1')::uuid, 'pm_sim_visa_1111_zz' || substr(md5(random()::text), 1, 8), 'visa', '1111', '12/30', true); perform set_config('zz.w6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w6', 'negado', true); when others then perform set_config('zz.w6', 'otro:' || sqlstate, true); end $w$;
do $w$ begin perform driver_cobro_ahora(current_setting('zz.u1')::uuid); perform set_config('zz.k1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k1', 'negado', true); when others then perform set_config('zz.k1', 'otro:' || sqlstate, true); end $w$;
with x as (update payment_methods set is_default = is_default where user_id = current_setting('zz.u1')::uuid returning 1), y as (update driver_stripe_accounts set updated_at = updated_at where user_id = current_setting('zz.u1')::uuid returning 1)
select 't3u3:' || (select count(*) from payment_methods) || ':' || (select count(*) from driver_stripe_accounts) || ':' || (select count(*) from member_payout_accounts) || ':' || ((select count(*) from x) + (select count(*) from y)) || ':' || current_setting('zz.w6', true);
do $w$ begin perform tarjeta_viva(current_setting('zz.u1')::uuid, current_setting('zz.pm')); perform set_config('zz.tv3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.tv3', 'negado', true); when others then perform set_config('zz.tv3', 'otro:' || sqlstate, true); end $w$;
select 't3fn:' || current_setting('zz.tv1', true) || ':' || current_setting('zz.tv3', true) || ':' || tarjeta_viva(current_setting('zz.u3')::uuid, current_setting('zz.pm')) || ':' || (select marca from tarjeta_resumen(current_setting('zz.pm'))) || ':' || (silla_cuenta_cobro(current_setting('zz.mb')::uuid) is not null);
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
do $w$ begin perform tarjetas_en_varias_cuentas(2); perform set_config('zz.k4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k4', 'negado', true); when others then perform set_config('zz.k4', 'otro:' || sqlstate, true); end $w$;
select 't3eq:' || (select count(*) from payment_methods where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_stripe_accounts where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from member_payout_accounts where member_id = current_setting('zz.mb')::uuid);
select 't3exige:' || current_setting('zz.k1', true) || ':' || current_setting('zz.k2', true) || ':' || current_setting('zz.k3', true) || ':' || current_setting('zz.k4', true);
select 't4eq:' || (select count(*) from stripe_accounts where business_id in (current_setting('zz.ob'), current_setting('zz.ob2')));
select pg_temp.zz_firmar('sistema:alreves');
select 't4sis:' || (select count(*) from stripe_accounts where business_id in (current_setting('zz.ob'), current_setting('zz.ob2')));
select pg_temp.zz_firmar('');
select 't4sin:' || (select count(*) from stripe_accounts) || ':' || (select count(*) from negocio_cuenta_cobro(current_setting('zz.ob')) k where k.cobra and k.cuenta is not null);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
with x as (update stripe_accounts set updated_at = updated_at where business_id = current_setting('zz.ob') returning 1)
select 't4per:' || (select count(*) from stripe_accounts) || ':' || (select count(*) from x);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $w$ begin insert into stripe_accounts (business_id, stripe_account_id, simulated) values (current_setting('zz.ob2'), 'acct_sim_zzx-' || md5(random()::text), true); perform set_config('zz.w7', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w7', 'negado', true); when others then perform set_config('zz.w7', 'otro:' || sqlstate, true); end $w$;
with x as (update stripe_accounts set updated_at = updated_at where business_id = current_setting('zz.ob2') returning 1), y as (update stripe_accounts set updated_at = updated_at where business_id = current_setting('zz.ob') returning 1)
select 't4neg:' || (select count(*) from stripe_accounts where business_id = current_setting('zz.ob')) || ':' || (select count(*) from stripe_accounts where business_id <> current_setting('zz.ob')) || ':' || (select count(*) from x) || ':' || (select count(*) from y) || ':' || current_setting('zz.w7', true);
do $w$ begin delete from stripe_accounts where business_id = current_setting('zz.ob'); perform set_config('zz.s1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.s1', 'negado', true); when others then perform set_config('zz.s1', 'otro:' || sqlstate, true); end $w$;
do $w$ begin update stripe_accounts set payouts_paused = not payouts_paused where business_id = current_setting('zz.ob'); perform set_config('zz.s2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.s2', 'negado', true); when others then perform set_config('zz.s2', 'otro:' || sqlstate, true); end $w$;
do $w$ begin update stripe_accounts set paused_reason = 'zz' where business_id = current_setting('zz.ob'); perform set_config('zz.s3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.s3', 'negado', true); when others then perform set_config('zz.s3', 'otro:' || sqlstate, true); end $w$;
select 't4pausa:' || current_setting('zz.s1', true) || ':' || current_setting('zz.s2', true) || ':' || current_setting('zz.s3', true) || ':' || (select count(*) from stripe_accounts where business_id = current_setting('zz.ob') and not payouts_paused and paused_reason is null);
select pg_temp.zz_firmar('equipo:' || current_setting('zz.u1'));
do $w$ declare n bigint; begin update stripe_accounts set payouts_paused = true, paused_reason = 'zz', paused_by = current_setting('zz.u1')::uuid, paused_at = now() where business_id = current_setting('zz.ob'); get diagnostics n = row_count; perform set_config('zz.s4', n::text, true); exception when insufficient_privilege then perform set_config('zz.s4', 'negado', true); when others then perform set_config('zz.s4', 'otro:' || sqlstate, true); end $w$;
do $w$ declare n bigint; begin delete from stripe_accounts where business_id = current_setting('zz.ob'); get diagnostics n = row_count; raise exception 'zz:%', n using errcode = 'P0001'; exception when sqlstate 'P0001' then perform set_config('zz.s5', sqlerrm, true); when insufficient_privilege then perform set_config('zz.s5', 'negado', true); when others then perform set_config('zz.s5', 'otro:' || sqlstate, true); end $w$;
select 't4pausaeq:' || current_setting('zz.s4', true) || ':' || current_setting('zz.s5', true);
select pg_temp.zz_firmar('');
select 't5sin:' || (select count(*) from chat_threads) || ':' || (select count(*) from chat_messages) || ':' || (select count(*) from delivery_messages) || ':' || (select count(*) from support_messages) || ':' || (select count(*) from compa_messages) || ':' || (select count(*) from admin_messages) || ':' || (select count(*) from phone_messages);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
select 't5u1:' || (select count(*) from chat_threads where id = current_setting('zz.ct')::bigint) || ':' || (select count(*) from chat_threads where user_id <> current_setting('zz.u1')::uuid) || ':' || (select count(*) > 0 from chat_messages where thread_id = current_setting('zz.ct')::bigint)
  || ':' || (select count(*) from support_messages where case_id = current_setting('zz.sc')::bigint) || ':' || (select count(*) from support_messages where internal) || ':' || (select count(*) from compa_messages where conversation_id = current_setting('zz.cc')::bigint)
  || ':' || (select count(*) from compa_messages where conversation_id <> current_setting('zz.cc')::bigint) || ':' || (select count(*) from admin_messages) || ':' || (select count(*) from phone_messages);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
select 't5neg:' || (select count(*) from chat_threads where id = current_setting('zz.ct')::bigint) || ':' || (select count(*) from chat_threads where business_id <> current_setting('zz.ob')) || ':' || (select count(*) > 0 from chat_messages where thread_id = current_setting('zz.ct')::bigint)
  || ':' || (select count(*) from support_messages where case_id = current_setting('zz.sc')::bigint) || ':' || (select count(*) from compa_messages) || ':' || (select count(*) from admin_messages) || ':' || (select count(*) from phone_messages);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
do $w$ begin insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'user', current_setting('zz.u3')::uuid, 'Hilo ajeno'); perform set_config('zz.w9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w9', 'negado', true); when others then perform set_config('zz.w9', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into compa_messages (conversation_id, city_id, sender, user_id, text) values (current_setting('zz.cc')::bigint, 'hzl', 'user', current_setting('zz.u3')::uuid, 'Ajena'); perform set_config('zz.w10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w10', 'negado', true); when others then perform set_config('zz.w10', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into support_messages (case_id, city_id, sender, user_id, body) values (current_setting('zz.sc')::bigint, 'hzl', 'user', current_setting('zz.u3')::uuid, 'Ajeno'); perform set_config('zz.w11', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w11', 'negado', true); when others then perform set_config('zz.w11', 'otro:' || sqlstate, true); end $w$;
with x as (update chat_threads set last_at = last_at where id = current_setting('zz.ct')::bigint returning 1)
select 't5u3:' || (select count(*) from chat_threads where id = current_setting('zz.ct')::bigint) || ':' || (select count(*) from chat_messages where thread_id = current_setting('zz.ct')::bigint) || ':' || (select count(*) from support_messages where case_id = current_setting('zz.sc')::bigint)
  || ':' || (select count(*) from compa_messages where conversation_id = current_setting('zz.cc')::bigint) || ':' || (select count(*) from delivery_messages where operation_id = current_setting('zz.dop')::bigint) || ':' || (select count(*) from x)
  || ':' || current_setting('zz.w9', true) || ':' || current_setting('zz.w10', true) || ':' || current_setting('zz.w11', true);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.dcu'));
select set_config('zz.r1', (select count(*) from delivery_messages where operation_id = current_setting('zz.dop')::bigint)::text, true) is not null;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.ddu'));
select set_config('zz.r2', (select count(*) from delivery_messages where operation_id = current_setting('zz.dop')::bigint)::text, true) is not null;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.dob'));
select 't5rep:' || current_setting('zz.r1', true) || ':' || current_setting('zz.r2', true) || ':' || (select count(*) from delivery_messages where operation_id = current_setting('zz.dop')::bigint);
-- S-02 (revisión de 0470, M2) · el with check ata al autor: la persona no escribe como negocio ni a nombre de otra (chat, El Compa, Soporte), sí a
-- su nombre; el cliente del reparto no escribe como repartidor, sí como cliente; el negocio no escribe como persona; el repartidor, como repartidor.
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $w$ begin insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'business', current_setting('zz.u1')::uuid, 'Como negocio'); perform set_config('zz.a1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a1', 'negado', true); when others then perform set_config('zz.a1', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'user', current_setting('zz.u3')::uuid, 'A nombre de otra'); perform set_config('zz.a2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a2', 'negado', true); when others then perform set_config('zz.a2', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'user', current_setting('zz.u1')::uuid, 'A mi nombre'); perform set_config('zz.a3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a3', 'negado', true); when others then perform set_config('zz.a3', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into compa_messages (conversation_id, city_id, sender, user_id, text) values (current_setting('zz.cc')::bigint, 'hzl', 'user', current_setting('zz.u3')::uuid, 'A nombre de otra'); perform set_config('zz.a4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a4', 'negado', true); when others then perform set_config('zz.a4', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into support_messages (case_id, city_id, sender, user_id, body) values (current_setting('zz.sc')::bigint, 'hzl', 'user', current_setting('zz.u3')::uuid, 'A nombre de otra'); perform set_config('zz.a5', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a5', 'negado', true); when others then perform set_config('zz.a5', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.dcu'));
do $w$ begin insert into delivery_messages (operation_id, city_id, driver_id, kind, sender) select o.id, o.city_id, o.driver_id, 'afuera', 'driver' from operations o where o.id = current_setting('zz.dop')::bigint; perform set_config('zz.a6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a6', 'negado', true); when others then perform set_config('zz.a6', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into delivery_messages (operation_id, city_id, driver_id, kind, sender) select o.id, o.city_id, o.driver_id, 'c_salgo', 'client' from operations o where o.id = current_setting('zz.dop')::bigint; perform set_config('zz.a7', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a7', 'negado', true); when others then perform set_config('zz.a7', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $w$ begin insert into chat_messages (thread_id, sender, sender_user_id, body) values (current_setting('zz.ct')::bigint, 'user', current_setting('zz.u1')::uuid, 'Como la persona'); perform set_config('zz.a8', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a8', 'negado', true); when others then perform set_config('zz.a8', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.ddu'));
do $w$ begin insert into delivery_messages (operation_id, city_id, driver_id, kind, sender) select o.id, o.city_id, o.driver_id, 'afuera', 'driver' from operations o where o.id = current_setting('zz.dop')::bigint; perform set_config('zz.a9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a9', 'negado', true); when others then perform set_config('zz.a9', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into delivery_messages (operation_id, city_id, driver_id, kind, sender) select o.id, o.city_id, o.driver_id, 'c_salgo', 'client' from operations o where o.id = current_setting('zz.dop')::bigint; perform set_config('zz.a10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.a10', 'negado', true); when others then perform set_config('zz.a10', 'otro:' || sqlstate, true); end $w$;
select 't5aut:' || current_setting('zz.a1', true) || ':' || current_setting('zz.a2', true) || ':' || current_setting('zz.a3', true) || ':' || current_setting('zz.a4', true) || ':' || current_setting('zz.a5', true) || ':' || current_setting('zz.a6', true) || ':' || current_setting('zz.a7', true) || ':' || current_setting('zz.a8', true) || ':' || current_setting('zz.a9', true) || ':' || current_setting('zz.a10', true);
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
select 't5eq:' || (select count(*) from chat_threads where id = current_setting('zz.ct')::bigint) || ':' || (select count(*) from support_messages where case_id = current_setting('zz.sc')::bigint and internal) || ':' || (select count(*) from admin_messages where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) > 0 from phone_messages);
select pg_temp.zz_firmar('sistema:alreves');
do $w$ begin perform soporte_purgar_casos(array[0]::bigint[]); perform set_config('zz.k7', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k7', 'negado', true); when others then perform set_config('zz.k7', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $w$ begin perform compa_purgar_conversaciones(array[current_setting('zz.cc')::bigint]); perform set_config('zz.k8', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k8', 'negado', true); when others then perform set_config('zz.k8', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('sistema:alreves');
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
do $w$ begin perform chat_foto_negocio(current_setting('zz.u1')::uuid, gen_random_uuid()); perform set_config('zz.k9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k9', 'negado', true); when others then perform set_config('zz.k9', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $w$ begin perform chat_foto_negocio(current_setting('zz.u1')::uuid, gen_random_uuid()); perform set_config('zz.k10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.k10', 'negado', true); when others then perform set_config('zz.k10', 'otro:' || sqlstate, true); end $w$;
select 't5foto:' || current_setting('zz.k9', true) || ':' || current_setting('zz.k10', true);
select pg_temp.zz_firmar('sistema:alreves');
select 't5sis:' || (select count(*) > 0 from phone_messages) || ':' || (select count(*) > 0 from admin_messages) || ':' || current_setting('zz.k7', true) || ':' || current_setting('zz.k8', true);
select pg_temp.zz_firmar('');
reset session authorization;
set local role tolatino_app;
select 't2sin:' || (select count(*) from user_insurances where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from dm_threads where id = current_setting('zz.dt')::bigint) || ':' || (select count(*) from dm_messages where thread_id = current_setting('zz.dt')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u2'));
select 't2u2:' || (select count(*) from user_insurances where user_id = current_setting('zz.u2')::uuid) || ':' || (select count(*) from user_insurances where user_id <> current_setting('zz.u2')::uuid) || ':' || (select count(*) from dm_threads where id = current_setting('zz.dt')::bigint) || ':' || (select count(*) from dm_messages where thread_id = current_setting('zz.dt')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
select 't2u3:' || (select count(*) from user_insurances) || ':' || (select count(*) from dm_threads where id = current_setting('zz.dt')::bigint) || ':' || (select count(*) from dm_messages where thread_id = current_setting('zz.dt')::bigint);
with x as (update dm_threads set a_unread = a_unread where id = current_setting('zz.dt')::bigint returning 1), y as (update user_insurances set is_default = is_default where user_id = current_setting('zz.u1')::uuid returning 1) select 't2upd:' || (select count(*) from x) || ':' || (select count(*) from y);
do $w$ begin insert into user_insurances (user_id, kind) values (current_setting('zz.u1')::uuid, 'none'); perform set_config('zz.w1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w1', 'negado', true); when others then perform set_config('zz.w1', 'otro:' || sqlstate, true); end $w$;
do $w$ begin insert into dm_threads (a_user_id, b_user_id, city_id, started_by) values (least(current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid), greatest(current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid), 'hzl', current_setting('zz.u1')::uuid); perform set_config('zz.w2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w2', 'negado', true); when others then perform set_config('zz.w2', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u2'));
do $w$ begin insert into dm_messages (thread_id, sender_user_id, body) values (current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid, 'A nombre de otra'); perform set_config('zz.w3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w3', 'negado', true); when others then perform set_config('zz.w3', 'otro:' || sqlstate, true); end $w$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $w$ begin insert into dm_messages (thread_id, sender_user_id, body) values (current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid, 'A mi nombre'); perform set_config('zz.w4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.w4', 'negado', true); when others then perform set_config('zz.w4', 'otro:' || sqlstate, true); end $w$;
select 't2esc:' || current_setting('zz.w1', true) || ':' || current_setting('zz.w2', true) || ':' || current_setting('zz.w3', true) || ':' || current_setting('zz.w4', true);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
select 't2eq:' || (select count(*) from user_insurances where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from dm_messages where thread_id = current_setting('zz.dt')::bigint);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
select 't2neg:' || (select count(*) from user_insurances) || ':' || (select count(*) from dm_threads) || ':' || (select count(*) from dm_messages);
select pg_temp.zz_firmar('');
reset role;
set local role tolatino_app;
select 'sin:' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private) || ':' || (select count(*) from driver_documents_now) || ':' || op_tiene_privado(current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
select 'u1:' || (select count(*) from driver_documents where user_id = current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_documents where user_id <> current_setting('zz.u1')::uuid) || ':' || (select count(*) from driver_documents_now where user_id = current_setting('zz.u2')::uuid);
with x as (update driver_documents set aviso_dias = aviso_dias where user_id = current_setting('zz.u2')::uuid returning 1) select 'upd:' || count(*) from x;
savepoint s1;
\\set ON_ERROR_STOP 0
insert into driver_documents (user_id, city_id, kind, object_key, content_type, bytes, expires_on) values (current_setting('zz.u2')::uuid, 'hzl', 'insurance', 'privado/docs/' || gen_random_uuid() || '.jpg', 'image/jpeg', 2048, current_date + 200);
\\set ON_ERROR_STOP 1
rollback to savepoint s1;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.ou'));
select 'ou:' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || (select count(*) from op_private p join operations o on o.id = p.operation_id where o.user_id <> current_setting('zz.ou')::uuid);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
select 'ob:' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private p join operations o on o.id = p.operation_id where o.business_id is distinct from current_setting('zz.ob'));
select pg_temp.zz_firmar('sistema:alreves');
select 'sis:' || ((select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) = 2) || ':' || ((select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) = 1);
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
select 'eq:' || ((select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) = 2);
select pg_temp.zz_firmar('equipo:no-es-uuid');
select 'malo:' || (select count(*) from driver_documents) || ':' || (select count(*) from op_private);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1') || ' or true');
select 'inyecta:' || (select count(*) from driver_documents);
select set_config('tolatino.acceso', 'sistema:alreves', true) is not null and set_config('tolatino.acceso_firma', '', true) is not null;
select 'sinfirma:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint) || ':' || acceso_ve_todo();
select set_config('tolatino.acceso_firma', encode(hmac(convert_to('sistema:alreves|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), gen_random_bytes(32), 'sha256'), 'hex'), true) is not null;
select 'otrallave:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select set_config('tolatino.acceso_firma', :'firma_vieja', true) is not null;
select 'otratx:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select set_config('tolatino.acceso_firma', encode(hmac(convert_to('sistema:alreves|' || (pg_backend_pid() + 1) || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), decode(current_setting('zz.k'), 'hex'), 'sha256'), 'hex'), true) is not null;
select 'otraconex:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1')) and set_config('tolatino.acceso', 'sistema:alreves', true) is not null;
select 'cambiado:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
select pg_temp.zz_firmar('sistema:alreves');
select 'plan:' || (select count(*) from driver_documents where user_id = current_setting('zz.u1')::uuid);
explain (costs off) select count(*) from driver_documents;
select 'firmado:' || (select count(*) from driver_documents where user_id in (current_setting('zz.u1')::uuid, current_setting('zz.u2')::uuid)) || ':' || (select count(*) from op_private where operation_id = current_setting('zz.op')::bigint);
do $g$ begin perform 1 from acceso_llave; perform set_config('zz.k1', 'lee', true); exception when insufficient_privilege then perform set_config('zz.k1', 'negado', true); end $g$;
select 'llave:' || current_setting('zz.k1');
reset role;
-- Las funciones como su dueño que escriben exigen quién pide. Con la SESIÓN de la app (no set role: el dueño pasa por ser la sesión).
set local session authorization tolatino_app;
select pg_temp.zz_firmar('');
do $g$ begin perform papeles_barrido(1); perform set_config('zz.g1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g1', 'negado', true); when others then perform set_config('zz.g1', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform antecedentes_aplicar(0, 'clear', 'clear', null); perform set_config('zz.g2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g2', 'negado', true); when others then perform set_config('zz.g2', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u2'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g3', 'negado', true); when others then perform set_config('zz.g3', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g4', 'negado', true); when others then perform set_config('zz.g4', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
do $g$ begin perform antecedentes_retirar(0, gen_random_uuid()); perform set_config('zz.g5', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g5', 'negado', true); when others then perform set_config('zz.g5', 'otro:' || sqlstate, true); end $g$;
select set_config('zz.st', gen_random_uuid()::text, true) is not null;
select pg_temp.zz_firmar('equipo:' || current_setting('zz.st'));
do $g$ begin perform antecedentes_decidir(0, current_setting('zz.st')::uuid, 'approve'); perform set_config('zz.g7', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g7', 'negado', true); when others then perform set_config('zz.g7', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform antecedentes_aplicar(0, 'clear', 'clear', null); perform set_config('zz.g8', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g8', 'negado', true); when others then perform set_config('zz.g8', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('');
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g9', 'negado', true); when others then perform set_config('zz.g9', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $g$ begin perform driver_indep_al_dia(current_setting('zz.u1')::uuid); perform set_config('zz.g10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g10', 'negado', true); when others then perform set_config('zz.g10', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $g$ begin perform acceso_exigir_persona(null, 'zz'); perform set_config('zz.g11', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g11', 'negado', true); when others then perform set_config('zz.g11', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('');
do $g$ begin perform dm_iniciadas(current_setting('zz.u1')::uuid, now() - interval '1 day'); perform set_config('zz.h5', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h5', 'negado', true); when others then perform set_config('zz.h5', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform caso_partes(0); perform set_config('zz.h10', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h10', 'negado', true); when others then perform set_config('zz.h10', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform dm_leido(current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid); perform set_config('zz.h1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h1', 'negado', true); when others then perform set_config('zz.h1', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
do $g$ begin perform dm_leido(current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid); perform set_config('zz.h2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h2', 'negado', true); when others then perform set_config('zz.h2', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform dm_iniciadas(current_setting('zz.u1')::uuid, now() - interval '1 day'); perform set_config('zz.h6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h6', 'negado', true); when others then perform set_config('zz.h6', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
do $g$ begin perform caso_partes(0); perform set_config('zz.h12', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h12', 'negado', true); when others then perform set_config('zz.h12', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
do $g$ begin perform datos_vaciar_derivados(current_setting('zz.u1')::uuid); perform set_config('zz.h3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h3', 'negado', true); when others then perform set_config('zz.h3', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform datos_purga_pendiente(current_setting('zz.u1')::uuid, null); perform set_config('zz.h8', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h8', 'negado', true); when others then perform set_config('zz.h8', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform caso_partes(0); perform set_config('zz.h9', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h9', 'negado', true); when others then perform set_config('zz.h9', 'otro:' || sqlstate, true); end $g$;
do $g$ begin if dm_iniciadas(current_setting('zz.u1')::uuid, now() - interval '1 day') = 1 then perform set_config('zz.h7', 'paso', true); else perform set_config('zz.h7', 'cuenta-mal', true); end if; exception when insufficient_privilege then perform set_config('zz.h7', 'negado', true); when others then perform set_config('zz.h7', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform dm_leido(current_setting('zz.dt')::bigint, current_setting('zz.u1')::uuid); perform set_config('zz.h4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h4', 'negado', true); when others then perform set_config('zz.h4', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
do $g$ begin perform caso_partes(0); perform set_config('zz.h11', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h11', 'negado', true); when others then perform set_config('zz.h11', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform datos_vaciar_derivados(current_setting('zz.u1')::uuid); perform set_config('zz.h13', 'paso', true); exception when insufficient_privilege then perform set_config('zz.h13', 'negado', true); when others then perform set_config('zz.h13', 'otro:' || sqlstate, true); end $g$;
select 't2exige:' || current_setting('zz.h1', true) || ':' || current_setting('zz.h2', true) || ':' || current_setting('zz.h3', true) || ':' || current_setting('zz.h4', true) || ':' || current_setting('zz.h5', true) || ':' || current_setting('zz.h6', true) || ':' || current_setting('zz.h7', true) || ':' || current_setting('zz.h8', true) || ':' || current_setting('zz.h9', true) || ':' || current_setting('zz.h10', true) || ':' || current_setting('zz.h11', true) || ':' || current_setting('zz.h12', true) || ':' || current_setting('zz.h13', true);
select pg_temp.zz_firmar('sistema:alreves');
do $g$ begin perform papeles_barrido(1); perform set_config('zz.g6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.g6', 'negado', true); when others then perform set_config('zz.g6', 'otro:' || sqlstate, true); end $g$;
select 'exige:' || current_setting('zz.g1', true) || ':' || current_setting('zz.g2', true) || ':' || current_setting('zz.g3', true) || ':' || current_setting('zz.g4', true) || ':' || current_setting('zz.g5', true) || ':' || current_setting('zz.g6', true) || ':' || current_setting('zz.g7', true) || ':' || current_setting('zz.g8', true) || ':' || current_setting('zz.g9', true) || ':' || current_setting('zz.g10', true) || ':' || current_setting('zz.g11', true);
select pg_temp.zz_firmar('');
select 't6sin:' || (select count(*) from payments where id in (current_setting('zz.p1')::bigint, current_setting('zz.p2')::bigint));
do $g$ begin perform acceso_exigir_pago(current_setting('zz.p1')::bigint, 'zz'); perform set_config('zz.q1', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q1', 'negado', true); when others then perform set_config('zz.q1', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u1'));
with x as (update payments set updated_at = updated_at where id = current_setting('zz.p2')::bigint returning 1)
select 't6u1:' || (select count(*) from payments where id = current_setting('zz.p1')::bigint) || ':' || (select count(*) from payments where id = current_setting('zz.p2')::bigint) || ':' || (select count(*) from x);
do $g$ begin insert into payments (operation_id, user_id, business_id, city_id, kind, seq, amount_cents, status, simulated) values (current_setting('zz.op')::bigint, current_setting('zz.u2')::uuid, current_setting('zz.ob2'), 'hzl', 'extra', 497, 500, 'held', true); perform set_config('zz.q2', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q2', 'negado', true); when others then perform set_config('zz.q2', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform acceso_exigir_pago(current_setting('zz.p1')::bigint, 'zz'); perform set_config('zz.q3', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q3', 'negado', true); when others then perform set_config('zz.q3', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform refunds_al_banco(current_setting('zz.p2')::bigint); perform set_config('zz.q4', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q4', 'negado', true); when others then perform set_config('zz.q4', 'otro:' || sqlstate, true); end $g$;
do $g$ begin perform metricas_resumir(current_date); perform set_config('zz.q6', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q6', 'negado', true); when others then perform set_config('zz.q6', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob'));
select 't6neg:' || (select count(*) from payments where id = current_setting('zz.p1')::bigint) || ':' || (select count(*) from payments where id = current_setting('zz.p2')::bigint);
select pg_temp.zz_firmar('negocio:' || current_setting('zz.ob2'));
select 't6neg2:' || (select count(*) from payments where id = current_setting('zz.p1')::bigint) || ':' || (select count(*) from payments where id = current_setting('zz.p2')::bigint);
select pg_temp.zz_firmar('usuario:' || current_setting('zz.u3'));
select 't6u3:' || (select count(*) from payments where id in (current_setting('zz.p1')::bigint, current_setting('zz.p2')::bigint));
do $g$ begin perform acceso_exigir_pago(current_setting('zz.p1')::bigint, 'zz'); perform set_config('zz.q5', 'paso', true); exception when insufficient_privilege then perform set_config('zz.q5', 'negado', true); when others then perform set_config('zz.q5', 'otro:' || sqlstate, true); end $g$;
select pg_temp.zz_firmar('equipo:' || gen_random_uuid());
select 't6eq:' || (select count(*) from payments where id in (current_setting('zz.p1')::bigint, current_setting('zz.p2')::bigint));
select pg_temp.zz_firmar('sistema:alreves');
select 't6sis:' || (select count(*) from payments where id in (current_setting('zz.p1')::bigint, current_setting('zz.p2')::bigint));
select 't6exige:' || current_setting('zz.q1', true) || ':' || current_setting('zz.q2', true) || ':' || current_setting('zz.q3', true) || ':' || current_setting('zz.q4', true) || ':' || current_setting('zz.q5', true) || ':' || current_setting('zz.q6', true);
reset session authorization;
set local role tolatino_lectura;
select pg_temp.zz_firmar('sistema:alreves');
select 'lec:' || pg_temp.zz_cuenta('driver_documents') || ':' || pg_temp.zz_cuenta('op_private') || ':' || pg_temp.zz_cuenta('driver_documents_now');
select 't2lec:' || pg_temp.zz_cuenta('user_insurances') || ':' || pg_temp.zz_cuenta('dm_threads') || ':' || pg_temp.zz_cuenta('dm_messages');
select 't3lec:' || pg_temp.zz_cuenta('payment_methods') || ':' || pg_temp.zz_cuenta('driver_stripe_accounts') || ':' || pg_temp.zz_cuenta('member_payout_accounts');
select 't4lec:' || pg_temp.zz_cuenta('stripe_accounts');
select 't5lec:' || pg_temp.zz_cuenta('payments');
rollback;
`;
  const r = spawnSync('docker', ['exec', '-i', base, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt'], { input: sql, encoding: 'utf8' });
  const out = String(r.stdout), err = String(r.stderr);
  const enPlan = /InitPlan/.test(out); total++; console.log(`  ${enPlan ? '✓' : '✗'} base: Seguridad · S-03 · la política evalúa quién pide una vez por sentencia (InitPlan en el plan)`); if (enPlan) bien++;
  const v = (k) => (new RegExp(`^${k}:(.*)$`, 'm').exec(out) ?? [])[1] ?? null;
  // S-01 (0472) · «la lectura no ve nada»: cada tabla da 0 filas o el permiso negado (la lectura ya no tiene select en ellas).
  const NADA1 = /^(0|negado)$/, NADA3 = /^(0|negado):(0|negado):(0|negado)$/;
  const ver = [
    ['sin', (x) => x === '0:0:0:true', 'sin declarar quién pide: ninguna fila (papeles, op_private, la vista); op_tiene_privado sí responde'],
    ['u1', (x) => x === '1:0:0', 'la persona ve solo sus papeles (ni los de otra, ni por la vista)'],
    ['upd', (x) => x === '0', 'la persona no puede tocar el papel de otra (update: 0 filas)'],
    ['ou', (x) => x === '1:0', 'la persona ve lo privado de SU operación y nada de las de otros'],
    ['ob', (x) => x === '1:0:0', 'el negocio ve lo privado de sus operaciones; ningún papel de repartidor; nada de otros negocios'],
    ['sis', (x) => x === 'true:true', 'el sistema (barrido, webhook, purga) ve todo'],
    ['eq', (x) => x === 'true', 'el equipo ve todo'],
    ['malo', (x) => x === '0:0', 'un id mal armado no ve nada'],
    ['inyecta', (x) => x === '0', 'un texto pegado al id no ve nada'],
    ['sinfirma', (x) => x === '0:0:false', 'Seguridad · S-03 · el texto sin su firma: nada visible (y acceso_ve_todo() falso)'],
    ['otrallave', (x) => x === '0:0', 'Seguridad · S-03 · firmado con otra llave: nada visible'],
    ['otratx', (x) => x === '0:0', 'Seguridad · S-03 · la firma de OTRA transacción (misma conexión): nada visible'],
    ['otraconex', (x) => x === '0:0', 'Seguridad · S-03 · la firma de otra conexión (otro pid): nada visible'],
    ['cambiado', (x) => x === '0:0', 'Seguridad · S-03 · la firma de un texto y otro texto declarado: nada visible'],
    ['firmado', (x) => x === '2:1', 'Seguridad · S-03 · el mismo texto, firmado para esta transacción: el sistema ve todo'],
    ['llave', (x) => x === 'negado', 'Seguridad · S-03 · el rol de la app no lee la llave (acceso_llave)'],
    ['exige', (x) => /^negado:negado:negado:paso:negado:paso:otro:P0001:negado:negado:negado:negado$/.test(x), 'las funciones como su dueño que escriben exigen quién pide: sin declarar (barrido, webhook, y la de la persona: driver_indep_al_dia; Seguridad · S-21), declarado como negocio (la de la persona), la persona sin id (acceso_exigir_persona(null)), otra persona, otro del equipo, el equipo llamando lo del sistema (antecedentes_aplicar) → 42501; la persona lo suyo, el sistema y la persona del equipo que decide con su propio id (antecedentes_decidir pasa la exigencia y choca después: la verificación 0 no existe) sí'],
    ['t2sin', (x) => x === '0:0:0', 'S-02 · sin declarar: ningún seguro, ninguna conversación ni mensaje'],
    ['t2u2', (x) => x === '1:0:1:1', 'S-02 · la persona ve su seguro y no el de otra; ve la conversación de la que es parte y sus mensajes'],
    ['t2u3', (x) => x === '0:0:0', 'S-02 · otra persona no ve el seguro de nadie ni una conversación ajena ni sus mensajes'],
    ['t2upd', (x) => x === '0:0', 'S-02 · otra persona no toca una conversación ajena ni un seguro ajeno (update: 0 filas)'],
    ['t2esc', (x) => x === 'negado:negado:negado:paso', 'S-02 · nadie escribe un seguro, una conversación ni un mensaje a nombre de otra persona (with check); su propio mensaje, sí'],
    ['t2eq', (x) => x === '2:2', 'S-02 · el equipo ve todo (ya pasó puede() en la app): los dos seguros y los dos mensajes (el sembrado y el que u1 escribió a su nombre)'],
    ['t2neg', (x) => x === '0:0:0', 'S-02 · un negocio no ve seguros ni mensajes entre vecinos'],
    ['t2exige', (x) => x === 'negado:negado:negado:paso:negado:negado:paso:negado:negado:negado:paso:negado:paso', 'S-02 · exigen quién pide: dm_leido y dm_iniciadas, la persona y solo lo suyo (sin declarar u otra persona, no); datos_vaciar_derivados, datos_purga_pendiente y caso_partes, solo el equipo o el sistema (sin declarar, la persona o un negocio, no)'],
    ['t2lec', (x) => NADA3.test(x), 'S-02 · la lectura no ve seguros ni mensajes aunque declare al sistema'],
    ['t3sin', (x) => x === '0:0:0', 'S-02 · sin declarar: ninguna tarjeta, ninguna cuenta de pagos ni de cobro'],
    ['t3u1', (x) => x === '1:0:1:0', 'S-02 · la persona ve su tarjeta (y ninguna otra) y su cuenta de pagos; ninguna cuenta de cobro de una silla ajena'],
    ['t3u2', (x) => x === '0:0:1', 'S-02 · la persona de la silla ve su cuenta de cobro; ninguna tarjeta ni cuenta de pagos de otra'],
    ['t3neg', (x) => x === '0:0:0:0:0:0:1', 'S-02 · el negocio no lee, ni bloquea, ni actualiza, ni borra la cuenta de cobro de su silla (0 filas); su panel obtiene estado, últimos 4 y si cobra por sillas_cobro_estado; ni tarjetas ni cuentas de repartidor'],
    ['t3otro', (x) => x === '0:negado:0', 'S-02 · otro negocio no ve la cuenta de cobro de una silla ajena ni obtiene su resumen (sillas_cobro_estado: 42501); de las suyas, ninguna'],
    ['t3u3', (x) => x === '0:0:0:0:negado', 'S-02 · otra persona no ve ni toca tarjetas ni cuentas ajenas (update: 0 filas) ni guarda una tarjeta a nombre de otra (with check)'],
    ['t3fn', (x) => x === 'true:negado:false:visa:true', 'S-02 · tarjeta_viva: su dueña pregunta por su tarjeta (sí); otra persona por la de ella, negado (42501); por la suya con una tarjeta ajena, no; tarjeta_resumen solo la marca; silla_cuenta_cobro la cuenta con cobros activos'],
    ['t3eq', (x) => x === '1:1:1', 'S-02 · el equipo ve todo (ya pasó puede() en la app)'],
    ['t3exige', (x) => x === 'negado:paso:negado:paso', 'S-02 · driver_cobro_ahora: otra persona no, la persona sí; tarjetas_en_varias_cuentas: la persona no, el equipo sí'],
    ['t3lec', (x) => NADA3.test(x), 'S-02 · la lectura no ve tarjetas ni cuentas aunque declare al sistema'],
    ['t6sin', (x) => x === '0', 'S-02 (0471) · sin declarar (o sin firma): ningún cobro'],
    ['t6u1', (x) => x === '1:0:0', 'S-02 (0471) · la persona ve su cobro; el de otra persona, ni lo ve ni lo actualiza'],
    ['t6neg', (x) => x === '1:0', 'S-02 (0471) · el negocio ve el cobro que cobra; el de otro negocio, no'],
    ['t6neg2', (x) => x === '0:1', 'S-02 (0471) · el otro negocio ve solo el suyo'],
    ['t6u3', (x) => x === '0', 'S-02 (0471) · una tercera persona: 0 filas'],
    ['t6eq', (x) => x === '2', 'S-02 (0471) · el equipo ve los dos'],
    ['t6sis', (x) => x === '2', 'S-02 (0471) · el sistema ve los dos'],
    ['t6exige', (x) => x === 'negado:negado:paso:negado:negado:negado', 'S-02 (0471) · acceso_exigir_pago: sin declarar no, la persona de ese cobro sí, otra persona no; un cobro a nombre de otra no se crea (with check); refunds_al_banco del cobro de otra persona no; metricas_resumir solo el equipo o el sistema'],
    ['t5lec', (x) => NADA1.test(x), 'S-02 (0471) · la lectura no ve ningún cobro'],
    ['t4sin', (x) => x === '0:1', 'S-02 (0467) · sin declarar: ninguna cuenta de cobro de negocio; negocio_cuenta_cobro sí responde la cuenta y si cobra'],
    ['t4per', (x) => x === '0:0', 'S-02 (0467) · una persona no ve ni toca la cuenta de cobro de ningún negocio (update: 0 filas)'],
    ['t4neg', (x) => x === '1:0:0:1:negado', 'S-02 (0467) · el negocio ve y actualiza su cuenta de cobro; no ve ni toca la de otro negocio ni crea una a su nombre (with check)'],
    ['t4pausa', (x) => x === 'negado:negado:negado:1', 'S-02 (0467) · el negocio no borra su cuenta de cobro ni cambia la pausa de sus pagos (ni el motivo): 42501; la cuenta sigue igual'],
    ['t4pausaeq', (x) => x === '1:zz:1', 'S-02 (0467) · el equipo pausa los pagos de un negocio (con motivo y quién) y puede quitar su cuenta de cobro'],
    ['t4eq', (x) => x === '2', 'S-02 (0467) · el equipo ve las cuentas de cobro de los negocios (ya pasó puede() en la app)'],
    ['t4sis', (x) => x === '2', 'S-02 (0467) · el sistema (webhook de Stripe verificado, pago del martes, pausas) ve las cuentas de cobro'],
    ['t5sin', (x) => x === '0:0:0:0:0:0:0', 'S-02 (0470) · sin declarar: ningún hilo, mensaje del chat, del reparto, de Soporte, de El Compa, del equipo ni SMS'],
    ['t5u1', (x) => x === '1:0:true:1:0:1:0:0:0', 'S-02 (0470) · la persona ve su hilo y sus mensajes, su caso sin la nota interna y su conversación con El Compa; nada ajeno, ni los mensajes del equipo ni los SMS'],
    ['t5neg', (x) => x === '1:0:true:0:0:0:0', 'S-02 (0470) · el negocio ve los hilos de su negocio y sus mensajes; ni los de otro negocio, ni Soporte de una persona, ni El Compa, ni lo del equipo'],
    ['t5u3', (x) => x === '0:0:0:0:0:0:negado:negado:negado', 'S-02 (0470) · otra persona no ve ni toca un hilo, un caso, una conversación ni un reparto ajenos, ni escribe en ellos (with check: 42501)'],
    ['t5rep', (x) => x === '1:1:1', 'S-02 (0470) · el mensaje del reparto lo ven el cliente, el repartidor que lleva la operación y su negocio'],
    ['t5aut', (x) => x === 'negado:negado:paso:negado:negado:negado:paso:negado:paso:negado', 'S-02 (0470, M2) · al escribir, cada quien a su nombre: la persona no escribe como negocio ni a nombre de otra (chat, El Compa, Soporte: 42501), sí a su nombre; el cliente del reparto no escribe como repartidor, sí como cliente; el negocio no escribe como la persona; el repartidor sí como repartidor, no como cliente'],
    ['t5eq', (x) => x === '1:1:1:true', 'S-02 (0470) · el equipo ve el hilo, la nota interna, el mensaje del equipo y los SMS'],
    ['t5foto', (x) => x === 'negado:paso', 'S-02 (0470) · chat_foto_negocio responde solo a la persona declarada (otra persona: 42501)'],
    ['t5sis', (x) => x === 'true:true:paso:negado', 'S-02 (0470) · el sistema ve los SMS y los mensajes del equipo y purga; la persona no llama a la purga (42501)'],
    ['t4lec', (x) => NADA1.test(x), 'S-02 (0467) · la lectura no ve cuentas de cobro aunque declare al sistema'],
    ['lec', (x) => NADA3.test(x), 'la lectura no ve nada aunque declare al sistema (ni por la vista driver_documents_now)'],
  ];
  if (r.status !== 0) { total++; console.log(`  ✗ base: la transacción de prueba no corrió (${r.status}): ${err.trim().slice(0, 300)}`); }
  for (const [k, ok, que] of ver) { total++; const x = v(k); const si = x !== null && ok(x); console.log(`  ${si ? '✓' : '✗'} base: ${que}${si ? '' : ` → ${k}: ${x ?? '(sin salida)'}`}`); if (si) bien++; }
  total++;
  const negada = /new row violates row-level security policy/.test(err);
  console.log(`  ${negada ? '✓' : '✗'} base: la persona no puede escribir una fila de otra (with check)${negada ? '' : ' → ' + err.trim().slice(0, 200)}`); if (negada) bien++;
}
console.log(`\nparte ${PARTE} de 2 · ${cuenta} casos sembrados entre las dos`);
console.log(`\n${bien}/${total} al revés`);
require('../lib/alreves-fin.cjs')(R, { heredar: true });
if (bien !== total) process.exit(1);
module.exports = { parte: PARTE, bien, total, cuenta }; // lo comprueba alrevesRlsB.cjs
