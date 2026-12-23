// 9al-6 (BQ, CA F2; plan docs/diseno/plan/alcohol.md §4.3, §4.4, §4.6, §4.7, §9.1 afirmaciones 4, 5 y 10) · Fragmento del guardián alcoholLleva: quién
// LLEVA el alcohol, cuándo se entrega y la vuelta sin ID. Lo integra Fable en guardianes/run.mjs (encargo 9al-9) como parte del guardián de alcohol;
// mientras tanto corre solo: «node guardianes/fragmentos/alcohol-entrega.mjs» (sale 1 con las líneas «[alcoholLleva] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholLleva.cjs (usa run.mjs --solo alcoholLleva si ya está integrado). De punta a punta: pruebas/e2e/alc9al6.cjs.
// Se engancha solo: guardianes/run.mjs carga cada .mjs de guardianes/fragmentos y registra su única función exportada (14 dic).
//
// Afirma:
// (1) repartidor_puede_alcohol (su ÚLTIMA definición): solo la constancia RAMP «approved», vigente en la fecha de SU ciudad en cada consulta, de un
//     repartidor FIJO y activo del negocio (la misma persona y el mismo negocio). Una sola rama (sin or ni union).
// (2) Las constancias las escribe solo la base (alcohol_ramp_*): la app no tiene insert/update/delete sobre driver_alcohol_certs y ningún código de
//     apps/web escribe en ella; el disparador exige la dueña o la marca de sus funciones, nace «review», no se borra y solo cambia por sus transiciones.
// (3) La base no deja asignar un pedido con alcohol a quien no puede llevarlo (operations_alcohol_repartidor: fijo del negocio y repartidor_puede_alcohol).
// (4) alcohol_entrega_motivo: sin repartidor del negocio (Drive, independiente) falla cerrada; la revisión «ok» es la de ESE repartidor, en la puerta,
//     reciente (alcohol_id_vigencia_min); sin ubicación, sin dirección del cliente o lejos (alcohol_id_radio_m), no. En el mostrador, la del equipo.
// (5) operations_alcohol_entregado: «Entregado» / «Lo recogió» / done pasan por alcohol_entrega_motivo; «devuelto» solo con una revisión que no pasó
//     (o la vuelta del proveedor); esa vuelta, y nada más, se cierra sin la prueba de entrega (operations_prueba). Los disparadores y la regla «nunca en
//     la puerta» (operations_alcohol_en_mano) existen y nadie los quita.
// (6) El servidor pregunta antes de escribir: pasoRepartidor y cambiarPaso (motivoEntrega antes del update a done; «Lo recogió» con el pedido listo),
//     ofrecer / misOfertas / aceptarOferta / asignarRepartidor (repartidor_puede_alcohol), misEntregas (con alcohol, siempre «en mano»).
// (7) La vuelta: devueltoSinId cierra solo con la revisión que no pasó (alcohol_vuelta_de), solo un pedido activo con líneas de alcohol y sin cambiar el
//     estado de las líneas (0442 vuelve a decidir la venta si cambia); volvioALaTienda la confirma solo el equipo del negocio con «Hoy y pedidos», tras el
//     aviso de SU repartidor (a domicilio); el dinero: se cobra como entregado (liquidarVueltaMercado solo para el devuelto con alcohol) y vuelve lo del
//     alcohol (con descuento e impuesto como pedir.ts, menos la reposición) de lo cobrado, con su llave (alc-vuelta-<pedido>), nunca conservar, nunca en
//     efectivo; el barrido central termina lo que quedó (alcoholVueltas) sin tragarse el error (Fallos + fin()) y a los 7 días abre su alerta.
// (8) La constancia: el equipo de la ciudad (no el de otra, no del negocio, no el repartidor mismo) la revisa o la revoca; rechazada no se aprueba; la
//     política RLS no es abierta; nada se da a public; quién la retiró queda escrito; los topes de la configuración no se aflojan.
export const NOMBRE = "alcoholLleva";

export function alcoholLleva({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, DIR = "packages/db/migrations", M = `${DIR}/0443_alcohol_entrega.sql`;
  if (!existsSync(M)) return falla(G, M, 0, "(lleva) falta la migración de la entrega propia con alcohol (0443)");
  const migs = readdirSync(DIR).filter((x) => x.endsWith(".sql")).sort();
  const todo = migs.map((x) => readFileSync(`${DIR}/${x}`, "utf8")).join("\n");
  const linea = (cuerpo, re) => cuerpo.split("\n").some((l) => re.test(l.trim()));
  // ── (1) Quién puede llevarlo ──
  const p = ultimaFn("repartidor_puede_alcohol");
  if (!p) return falla(G, M, 0, "(lleva) no encuentro repartidor_puede_alcohol en las migraciones");
  if (!linea(p, /^and r\.status = 'approved'$/) || /'(review|rejected|expired|withdrawn)'/.test(p)) falla(G, M, 0, "(lleva) repartidor_puede_alcohol: solo la constancia RAMP aprobada (r.status = 'approved')");
  if (!linea(p, /^and r\.expires_on >= fecha_en_ciudad\(r\.city_id, now\(\)\)$/)) falla(G, M, 0, "(lleva) repartidor_puede_alcohol: la constancia vence sola, en la fecha de su ciudad, en cada consulta (r.expires_on >= fecha_en_ciudad(r.city_id, now()))");
  if (!linea(p, /^and d\.status = 'active' and d\.kind = 'fixed'\)$/)) falla(G, M, 0, "(lleva) repartidor_puede_alcohol: solo un repartidor FIJO y activo del negocio (el independiente nunca lleva alcohol)");
  if (!/join delivery_drivers d on d\.id = r\.driver_id and d\.user_id = r\.user_id and d\.business_id = r\.business_id/.test(p)) falla(G, M, 0, "(lleva) repartidor_puede_alcohol: la constancia es de esa persona como repartidor de ESE negocio");
  if (/\b(union|intersect|except)\b|\bor\b/i.test(p.replace(/--[^\n]*/g, ""))) falla(G, M, 0, "(lleva) repartidor_puede_alcohol: una sola rama (sin union ni or)");
  // ── (2) Las constancias las escribe la base ──
  if (!/revoke insert, update, delete on driver_alcohol_certs from tolatino_app;/.test(todo) || /grant [^;]*(insert|update|delete)[^;]* on driver_alcohol_certs to tolatino_app/.test(todo))
    falla(G, M, 0, "(lleva) la app no escribe driver_alcohol_certs directo: solo por alcohol_ramp_subir / _revisar / _retirar");
  const an = ultimaFn("driver_alcohol_certs_antes");
  if (!/if not \(acceso_es_dueno\(\) or coalesce\(current_setting\('tl\.alc_ramp', true\), ''\) = '1'\) then/.test(an)) falla(G, M, 0, "(lleva) driver_alcohol_certs_antes: solo la dueña o las funciones de la constancia (marca tl.alc_ramp) la escriben");
  if (!/if tg_op = 'DELETE' then raise exception/.test(an)) falla(G, M, 0, "(lleva) driver_alcohol_certs_antes: una constancia no se borra (estados)");
  if (!/if new\.status <> 'review'/.test(an)) falla(G, M, 0, "(lleva) driver_alcohol_certs_antes: una constancia nace en revisión; la aprueba el equipo");
  const andar = (d, out = []) => { for (const f of readdirSync(d, { withFileTypes: true })) { if (f.name === "node_modules" || f.name === ".next") continue; const q = `${d}/${f.name}`; if (f.isDirectory()) andar(q, out); else if (/\.(ts|tsx)$/.test(f.name)) out.push(q); } return out; };
  for (const f of existsSync("apps/web") ? andar("apps/web") : []) {
    if (/\b(insert into|update|delete from)\s+driver_alcohol_certs\b/.test(sinComent(f))) falla(G, f, 0, "(lleva) el servidor escribe driver_alcohol_certs directo: solo por las funciones de la base (alcohol_ramp_*)");
  }
  const ram = ultimaFn("alcohol_ramp_revisar");
  if (!/perform acceso_exigir_equipo\(p_staff, 'alcohol_ramp_revisar'\);/.test(ram) || !/if es_su_negocio\(p_staff, array\[r\.business_id\]\) then raise exception/.test(ram))
    falla(G, M, 0, "(lleva) alcohol_ramp_revisar: la revisa el equipo que la app declaró (acceso_exigir_equipo) y nunca del propio negocio (es_su_negocio)");
  const CIUDAD = /if not exists \(select 1 from staff_members s where s\.user_id = p_staff and s\.status = 'active' and \(cardinality\(s\.cities\) = 0 or r\.city_id = any\(s\.cities\)\)\) then\s+raise exception/;
  if (!CIUDAD.test(ram)) falla(G, M, 0, "(lleva) alcohol_ramp_revisar: la revisa el equipo activo de la ciudad del negocio (o de todas), no el de otra ciudad");
  if (!/if r\.user_id = p_staff then raise exception '[^']*' using errcode = '42501'; end if;/.test(ram)) falla(G, M, 0, "(lleva) alcohol_ramp_revisar: nadie aprueba su propia constancia (del equipo y repartidor)");
  const rvk = ultimaFn("alcohol_ramp_revocar");
  if (!/perform acceso_exigir_equipo\(p_staff, 'alcohol_ramp_revocar'\);/.test(rvk) || !CIUDAD.test(rvk) || !/if es_su_negocio\(p_staff, array\[r\.business_id\]\) or r\.user_id = p_staff then/.test(rvk)
      || !/if r\.status <> 'approved' then return/.test(rvk) || !/update driver_alcohol_certs set status = 'withdrawn', ended_by = p_staff where id = r\.id;/.test(rvk))
    falla(G, M, 0, "(lleva) alcohol_ramp_revocar: el equipo de la ciudad (no del negocio, no el repartidor) revoca solo una aprobada y queda quién");
  const sub = ultimaFn("alcohol_ramp_subir");
  if (!/if not \(exists \(select 1 from businesses b where b\.id = d\.business_id and b\.owner_user_id = p_by\)\s+or exists \(select 1 from business_members m where m\.business_id = d\.business_id and m\.user_id = p_by and m\.status = 'active'\)\) then\s+raise exception/.test(sub)
      || !/perform acceso_exigir_persona\(p_by, 'alcohol_ramp_subir'\);/.test(sub))
    falla(G, M, 0, "(lleva) alcohol_ramp_subir: la sube la persona que la app declaró y que es del negocio del repartidor (dueña o miembro activo)");
  if (!/or not \(\(old\.status = 'review' and new\.status in \('approved', 'rejected', 'withdrawn'\)\) or \(old\.status = 'approved' and new\.status in \('withdrawn', 'expired'\)\)\) then/.test(an))
    falla(G, M, 0, "(lleva) driver_alcohol_certs_antes: solo review → approved | rejected | withdrawn y approved → withdrawn | expired (rechazada no se aprueba)");
  if (!/if new\.status = 'withdrawn' and new\.ended_by is null then\s+raise exception/.test(an)) falla(G, M, 0, "(lleva) driver_alcohol_certs_antes: la constancia retirada dice quién la retiró (ended_by)");
  const pol = [...todo.matchAll(/create policy acceso on driver_alcohol_certs ([^;]*);/g)].pop()?.[1]?.replace(/\s+/g, " ") ?? "";
  // Seguridad · S-03 (0469): quién pide va en «(select …)» (una verificación por sentencia).
  if (pol !== "to tolatino_app using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()))" || !/alter table driver_alcohol_certs force row level security;/.test(todo))
    falla(G, M, 0, "(lleva) driver_alcohol_certs: RLS forzada con la política «persona» (lo suyo, o el equipo y el sistema); nunca abierta");
  const m443 = readFileSync(M, "utf8");
  if (/\bgrant [^;]*\bto public\b/i.test(m443)) falla(G, M, 0, "(lleva) 0443 no da nada a public: las funciones, solo a tolatino_app");
  const TOPES = { alcohol_id_vigencia_min: [2, 60, 15], alcohol_id_radio_m: [50, 1000, 200], alcohol_reposicion_cents: [0, 2000, 0], alcohol_vuelta_espera_min: [15, 240, 45] };
  // N21 · Retirar la constancia: solo la persona declarada y que es del negocio de la constancia (dueña o miembro activo).
  const ret = ultimaFn("alcohol_ramp_retirar");
  if (!/if not \(exists \(select 1 from businesses b where b\.id = r\.business_id and b\.owner_user_id = p_by\)\s+or exists \(select 1 from business_members m where m\.business_id = r\.business_id and m\.user_id = p_by and m\.status = 'active'\)\) then\s+raise exception/.test(ret)
      || !/perform acceso_exigir_persona\(p_by, 'alcohol_ramp_retirar'\);/.test(ret))
    falla(G, M, 0, "(lleva) alcohol_ramp_retirar: la retira la persona declarada y que es del negocio de la constancia");
  for (const [k, [mn, mx, df]] of Object.entries(TOPES)) {
    const f = m443.match(new RegExp(`\\('${k}', (\\d+), (\\d+), (\\d+),`));
    if (!f || +f[1] < mn || +f[2] > mx || +f[3] < mn || +f[3] > mx || +f[3] !== df) falla(G, M, 0, `(lleva) config_keys ${k}: los topes (${mn}–${mx}) y la fábrica (${df}) no se aflojan`);
  }
  // La de la venta (0442, misma firma): solo con un repartidor fijo y activo del negocio con RAMP vigente; y ninguna otra sobrecarga.
  const ql = ultimaFn("alcohol_quien_lleva");
  if (!/delivery_drivers d where d\.business_id = p_business and d\.kind = 'fixed' and d\.status = 'active' and d\.user_id is not null\s+and repartidor_puede_alcohol\(d\.user_id, p_business\)\)/.test(ql) || /exige_ramp/.test(ql))
    falla(G, M, 0, "(lleva) alcohol_quien_lleva: la venta a domicilio solo con un repartidor fijo del negocio con su RAMP vigente (repartidor_puede_alcohol), siempre");
  if (/create or replace function alcohol_quien_lleva\(p_business text, p_op\b/.test(todo)) falla(G, M, 0, "(lleva) alcohol_quien_lleva tiene otra sobrecarga: la de un pedido se llama alcohol_quien_lleva_op");
  // ── (3) Asignar ──
  const ar = ultimaFn("operations_alcohol_repartidor");
  if (!/select d\.user_id into uid from delivery_drivers d where d\.id = new\.driver_id and d\.business_id = new\.business_id and d\.kind = 'fixed';/.test(ar)
      || !/if uid is null or not repartidor_puede_alcohol\(uid, new\.business_id\) then/.test(ar))
    falla(G, M, 0, "(lleva) operations_alcohol_repartidor: la base no deja asignar un pedido con alcohol a quien no es fijo del negocio con su RAMP vigente");
  if (!/if new\.alcohol and new\.driver_id is not null and \(tg_op = 'INSERT' or new\.driver_id is distinct from old\.driver_id or new\.alcohol is distinct from old\.alcohol\) then/.test(ar))
    falla(G, M, 0, "(lleva) operations_alcohol_repartidor: se revisa al asignar, al REASIGNAR y al ponerle alcohol a un pedido que ya tiene repartidor");
  const qo = ultimaFn("alcohol_quien_lleva_op");
  if (!/return case when uid is not null and repartidor_puede_alcohol\(uid, p_business\) then 'repartidor' end;/.test(qo) || !/d\.kind = 'fixed' and d\.status = 'active';/.test(qo))
    falla(G, M, 0, "(lleva) alcohol_quien_lleva_op: con repartidor asignado, ESE (fijo, activo) con su RAMP vigente");
  // ── (4) El motivo ──
  const mo = ultimaFn("alcohol_entrega_motivo");
  if (!/if p_driver is null then return 'sin_revision'; end if;/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: sin repartidor del negocio (Drive, Uber) falla cerrada");
  if (!/from delivery_drivers d join operations o on o\.id = p_op and o\.business_id = d\.business_id where d\.id = p_driver and d\.kind = 'fixed';/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: solo el repartidor FIJO del negocio del pedido (nunca el independiente)");
  if (!/where x\.id = alcohol_revision_ok\(p_op, uid\);/.test(mo) || !/c\.by_kind <> 'repartidor' or c\.where_at <> 'puerta'/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: la revisión «ok» es la de ESE repartidor, en la puerta");
  if ((mo.match(/if c\.checked_at < now\(\) - make_interval\(mins => cfg_int\('alcohol_id_vigencia_min'\)\) then return 'vencida'; end if;/g) ?? []).length !== 2) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: la revisión es reciente (alcohol_id_vigencia_min), en la puerta y en el mostrador");
  if (!/if c\.geo is null then return 'sin_ubicacion'; end if;/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: sin la ubicación de la revisión, falla cerrada");
  if (!/where a\.id = uuid_o_nulo\(p_details->'to'->>'addressId'\) and a\.user_id = cli;/.test(mo) || !/if dest is null then return 'sin_direccion'; end if;/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: la dirección es la del cliente del pedido; sin ella, falla cerrada");
  if (!/if not st_dwithin\(c\.geo, dest, cfg_int\('alcohol_id_radio_m'\)\) then return 'lejos'; end if;/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: la revisión se hizo cerca de la dirección (alcohol_id_radio_m)");
  if (!/where x\.id = alcohol_revision_ok\(p_op, null\);/.test(mo) || !/c\.by_kind <> 'equipo' or c\.where_at <> 'mostrador'/.test(mo)) falla(G, M, 0, "(lleva) alcohol_entrega_motivo: al recoger, la revisión del equipo en el mostrador");
  // ── (5) Disparadores y «nunca en la puerta» ──
  const en = ultimaFn("operations_alcohol_entregado");
  if (!/if coalesce\(new\.stage, ''\) in \('delivered', 'picked_up'\) and new\.stage is distinct from old\.stage then\s+m := alcohol_entrega_motivo\(new\.id, new\.mode, new\.driver_id, new\.details\);/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: «Entregado» y «Lo recogió» pasan por alcohol_entrega_motivo");
  if (!/if not \(exists \(select 1 from alcohol_vuelta_de\(new\.id, null\)\)\s+or exists \(select 1 from drive_deliveries d where d\.operation_id = new\.id and d\.status = 'returned'\)\) then/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: «devuelto» solo con una revisión que no pasó y sin «ok» después (alcohol_vuelta_de), o con la entrega del proveedor que VOLVIÓ (returned)");
  if (!/if old\.status <> 'confirmed' or new\.status <> 'done' or coalesce\(new\.stage, ''\) in \('delivered', 'picked_up'\) then\s+raise exception/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: solo un pedido ACTIVO se cierra como devuelto, cerrado y sin la etapa de entregado");
  if (!/if old\.status = 'done' and old\.status_detail is not distinct from 'devuelto' then\s+if new\.status is distinct from old\.status or new\.status_detail is distinct from old\.status_detail or new\.stage is distinct from old\.stage then\s+raise exception/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: «devuelto» es final (no se reabre ni pasa a entregado)");
  if (!/elsif new\.status = 'done' and old\.status is distinct from 'done' then\s+m := alcohol_entrega_motivo\(new\.id, new\.mode, new\.driver_id, new\.details\);/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: cerrar (done) sin etapa también pasa por la revisión");
  const vd = ultimaFn("alcohol_vuelta_de");
  if (!/where x\.operation_id = p_op and x\.result <> 'ok' and \(p_by is null or x\.by_user_id = p_by\)\s+and alcohol_revision_ok\(p_op, null\) is null/.test(vd))
    falla(G, M, 0, "(lleva) alcohol_vuelta_de: el «no» cuenta solo si no hay un «ok» después (alcohol_revision_ok)");
  if (!/create index concurrently if not exists operations_alcohol_devueltos on operations \(done_at\) where alcohol and status = 'done' and status_detail = 'devuelto';/.test(todo))
    falla(G, M, 0, "(lleva) falta el índice parcial del barrido de la vuelta (operations_alcohol_devueltos)");
  if (!/raise exception 'alcohol: no se entrega sin la identificación revisada/.test(en)) falla(G, M, 0, "(lleva) operations_alcohol_entregado: con un motivo, la base no deja entregar");
  // La prueba de entrega: solo el «devuelto» con alcohol (sin la etapa de entregado) se salta la foto o el código; nada más (lo demás, idéntico a 0177).
  const pr = ultimaFn("operations_prueba"), iK = pr.indexOf("if new.kind = 'order'");
  if (iK < 0 || pr.slice(0, iK).replace(/\s+/g, " ").trim() !== "begin if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then return new; end if;")
    falla(G, M, 0, "(lleva) operations_prueba: solo la vuelta sin ID (alcohol, «devuelto», sin etapa de entregado) se cierra sin la prueba de entrega");
  const DISP = [
    ["operations_alcohol_repartidor", /create trigger operations_alcohol_repartidor before insert or update of driver_id, alcohol on operations for each row\s+when \(new\.alcohol and new\.driver_id is not null\) execute function operations_alcohol_repartidor\(\);/],
    ["operations_alcohol_entregado", /create trigger operations_alcohol_entregado before update of status, stage, status_detail on operations for each row\s+when \(new\.alcohol and \(new\.status is distinct from old\.status or new\.stage is distinct from old\.stage or new\.status_detail is distinct from old\.status_detail\)\)\s+execute function operations_alcohol_entregado\(\);/],
    ["driver_alcohol_certs_antes", /create trigger driver_alcohol_certs_antes before insert or update or delete on driver_alcohol_certs for each row execute function driver_alcohol_certs_antes\(\);/],
  ];
  for (const [n, re] of DISP) {
    if (!re.test(todo)) { falla(G, M, 0, `(lleva) falta el disparador ${n}`); continue; }
    const resto = todo.slice(todo.lastIndexOf(`create trigger ${n} `));
    if (new RegExp(`drop trigger (if exists )?${n} on \\w+;`).test(resto) || new RegExp(`disable trigger (${n}|all)\\b`).test(todo)) falla(G, M, 0, `(lleva) una migración quita o apaga el disparador ${n}`);
  }
  const chk = [...todo.matchAll(/add constraint operations_alcohol_en_mano check \(([^\n]*)\) not valid;/g)].pop()?.[1] ?? "";
  if (chk !== "not alcohol or coalesce(details->'drop'->>'drop', 'mano') <> 'puerta'" || /drop constraint (if exists )?operations_alcohol_en_mano;(?![\s\S]*add constraint operations_alcohol_en_mano )/.test(todo))
    falla(G, M, 0, "(lleva) operations_alcohol_en_mano: un pedido con alcohol nunca se deja en la puerta");
  // ── (6) El servidor pregunta antes de escribir ──
  const cuerpo = (f, ini) => { if (!existsSync(f)) return ""; const t = sinComent(f); const i = t.indexOf(ini); if (i < 0) return ""; const j = t.indexOf("\nexport ", i + ini.length); return t.slice(i, j < 0 ? undefined : j); };
  const RP = "apps/web/lib/repartidor.ts", PE = "apps/web/lib/pedidos.ts", OF = "apps/web/lib/repartidor-ofertas.ts", AE = "apps/web/lib/alcohol-entrega.ts";
  const paso = cuerpo(RP, "export async function pasoRepartidor(");
  const iM = paso.indexOf('if (o.alcohol) { const m = await (await import("./alcohol-entrega")).motivoEntrega(c, o.id); if (m) return { ok: false, msg: m } as const; }');
  const iU = paso.indexOf("await c.query(`update operations set status = 'done', stage = 'delivered'");
  if (iM < 0 || iU < 0 || iM > iU) falla(G, RP, 0, "(lleva) pasoRepartidor: con alcohol, «Entregado» pregunta a la base (motivoEntrega) antes de marcarlo entregado");
  if (!/if \(o\.alcohol && \(paso === "empezar" \|\| paso === "recogi"\) && !\(await c\.query<\{ x: boolean \}>\(`select repartidor_puede_alcohol\(\$1::uuid, \$2\) as x`, \[userId, o\.negocio\]\)\)\.rows\[0\]\?\.x\)/.test(paso))
    falla(G, RP, 0, "(lleva) pasoRepartidor: el alcohol sale de la tienda solo con quien tiene su RAMP vigente hoy");
  const cp = cuerpo(PE, "export async function cambiarPaso(");
  if (!/if \(paso === "entregado" && o\.alcohol\) \{\s+if \(o\.mode === "pickup" && o\.stage !== "ready"\) return/.test(cp) || !/const m = await \(await import\("\.\/alcohol-entrega"\)\)\.motivoEntrega\(c, o\.id\);\s+if \(m\) return \{ ok: false, msg: m \};/.test(cp))
    falla(G, PE, 0, "(lleva) cambiarPaso: «Lo recogió» / «Entregado» con alcohol, con el pedido listo y la revisión «ok» (motivoEntrega)");
  const ofr = cuerpo(OF, "export async function ofrecer("), mis = cuerpo(OF, "export async function misOfertas("), ace = cuerpo(OF, "export async function aceptarOferta(");
  if (!/and \(not \$3::boolean or repartidor_puede_alcohol\(user_id, \$1\)\)`, \[negocio, driverId, o\.alcohol\]/.test(ofr)) falla(G, OF, 0, "(lleva) ofrecer: un pedido con alcohol solo se ofrece a quien tiene su RAMP vigente");
  if (!/and \(not o\.alcohol or repartidor_puede_alcohol\(\$1::uuid, f\.business_id\)\)/.test(mis)) falla(G, OF, 0, "(lleva) misOfertas: el repartidor sin RAMP vigente no ve la oferta de un pedido con alcohol");
  if (!/if \(o\?\.alcohol && !\(await c\.query<\{ x: boolean \}>\(`select repartidor_puede_alcohol\(\$1::uuid, \$2\) as x`, \[userId, f\.negocio\]\)\)\.rows\[0\]\?\.x\)/.test(ace)) falla(G, OF, 0, "(lleva) aceptarOferta: al aceptar, la RAMP vigente HOY (pudo vencer desde que se ofreció)");
  const asg = cuerpo(RP, "export async function asignarRepartidor(");
  if (!/if \(o\.alcohol && !\(d\.uid && \(await c\.query<\{ x: boolean \}>\(`select repartidor_puede_alcohol\(\$1::uuid, \$2\) as x`, \[d\.uid, negocio\]\)\)\.rows\[0\]\?\.x\)\)/.test(asg)) falla(G, RP, 0, "(lleva) asignarRepartidor: un pedido con alcohol solo a quien tiene su RAMP vigente");
  if (!/entrega: x\.det\?\.drop \? \(x\.alcohol \? \{ \.\.\.x\.det\.drop, drop: "mano" \} : x\.det\.drop\) : null,/.test(cuerpo(RP, "export async function misEntregas("))) falla(G, RP, 0, "(lleva) misEntregas: con alcohol el repartidor ve siempre «en mano», nunca «dejar en la puerta»");
  // ── (7) La vuelta ──
  const dv = cuerpo(AE, "export async function devueltoSinId(");
  if (!/select exists \(select 1 from alcohol_vuelta_de\(\$1::bigint, null\) v where v\.id = \$2::bigint\) as ok/.test(dv) || !/if \(!k\?\.ok\) return no\(/.test(dv))
    falla(G, AE, 0, "(lleva) devueltoSinId: vuelve a la tienda solo con la revisión que no pasó (alcohol_vuelta_de)");
  if (!/if \(o\.status === "done" && o\.detail === "devuelto"\) return \{ ok: true as const, cerro: false/.test(dv)) falla(G, AE, 0, "(lleva) devueltoSinId: el segundo toque no vuelve a cerrar ni a avisar");
  if (!/if \(o\.status !== "confirmed"\) return no\(/.test(dv)) falla(G, AE, 0, "(lleva) devueltoSinId: solo un pedido activo se cierra como devuelto");
  const upL = dv.match(/update operation_lines l set ([^`]*)`/)?.[1] ?? "";
  if (!/^returned_at = now\(\)\s+from operation_lines x left join items i on i\.id = x\.item_id\s+where l\.id = x\.id and l\.operation_id = \$1::bigint and l\.returned_at is null and l\.status = 'ok' and coalesce\(x\.alcohol_class, i\.alcohol_class\) is not null$/.test(upL.trim()))
    falla(G, AE, 0, "(lleva) devueltoSinId: solo marca returned_at en las líneas de ALCOHOL; nunca cambia el estado de una línea (0442 vuelve a decidir la venta)");
  if (!/if \(!L\.rowCount\) return no\(/.test(dv)) falla(G, AE, 0, "(lleva) devueltoSinId: sin líneas de alcohol que devolver, no cierra como devuelto");
  const vv = cuerpo(AE, "export async function volverConAlcohol(");
  if (!/where o\.number = \$2 and d\.user_id = \$1::uuid and d\.status = 'active' and d\.kind = 'fixed'/.test(vv) || !/from alcohol_vuelta_de\(\$1::bigint, \$2::uuid\)`, \[o\.id, userId\]/.test(vv))
    falla(G, AE, 0, "(lleva) volverConAlcohol: solo SU repartidor declara la vuelta, con la revisión que ÉL anotó");
  const vt = cuerpo(AE, "export async function volvioALaTienda(");
  if (!/from operations o where o\.business_id = \$1 and o\.number = \$2 and o\.alcohol/.test(vt)
      || !/exists \(select 1 from business_members m where m\.business_id = o\.business_id and m\.user_id = \$3::uuid and m\.status = 'active' and m\.panel_off_at is null\s+and \(m\.kind = 'owner' or m\.panel_access && array\['all', 'ord'\]::text\[\]\)\) as puede/.test(vt)
      || !/if \(!o\.puede \|\| o\.cli === actorId\) return no\(/.test(vt))
    falla(G, AE, 0, "(lleva) volvioALaTienda: la confirma solo el equipo de ESE negocio con «Hoy y pedidos» (dueña o 'ord'), nunca el cliente");
  if (!/if \(o\.mode === "delivery" && o\.drv && !o\.vuelta && !o\.vieja\) return no\(/.test(vt)
      || !/exists \(select 1 from delivery_drivers d where d\.id = o\.driver_id and d\.business_id = o\.business_id and d\.status = 'active' and d\.kind = 'fixed'\) as drv,/.test(vt)
      || !/coalesce\(\(select v\.checked_at < now\(\) - make_interval\(mins => cfg_int\('alcohol_vuelta_espera_min'\)\) from alcohol_vuelta_de\(o\.id, null\) v\), false\) as vieja/.test(vt))
    falla(G, AE, 0, "(lleva) volvioALaTienda: a domicilio, después del aviso de SU repartidor (alc_vuelta), o si ya no hay repartidor activo asignado o pasó alcohol_vuelta_espera_min desde la revisión");
  const ae = existsSync(AE) ? sinComent(AE) : "";
  if (!/idem: `alc-vuelta-\$\{opId\}`/.test(ae)) falla(G, AE, 0, "(lleva) la devolución del alcohol va con su llave (alc-vuelta-<pedido>): un reintento no la repite");
  if (/\bconservar\b/.test(ae)) falla(G, AE, 0, "(lleva) la devolución del alcohol nunca conserva la comisión (conservar): vuelve entero");
  const dd = cuerpo(AE, "async function dineroDeLaVuelta(") || ae.slice(ae.indexOf("async function dineroDeLaVuelta("), ae.indexOf("export async function barrerVueltasAlcohol("));
  if (!/\(alcohol and status = 'done' and status_detail = 'devuelto'\) as ok/.test(dd) || !/if \(!o\?\.ok \|\| o\.pay !== "app"\) return 0;/.test(dd))
    falla(G, AE, 0, "(lleva) dineroDeLaVuelta: solo el pedido con alcohol cerrado como devuelto, y solo con tarjeta (en efectivo no se cobró el alcohol)");
  const iLq = dd.indexOf('liquidarVueltaMercado(opId)'), iDv = dd.indexOf("cb.devolverOperacion(");
  if (iLq < 0 || iDv < 0 || iLq > iDv || !/kinds: \["full", "extra"\]/.test(dd) || !/const m = Math\.min\(n, t\.neto\);/.test(dd) || !/if \(t\.held > 0\) throw/.test(dd))
    falla(G, AE, 0, "(lleva) dineroDeLaVuelta: primero se cobra como entregado (también lo ya capturado por aprobar el peso), después vuelve el alcohol de lo cobrado (full y extra), nunca más de lo cobrado");
  const ad = cuerpo(AE, "export async function alcoholDevuelto(");
  if (!/where l\.operation_id = \$1::bigint and l\.returned_at is not null and coalesce\(l\.alcohol_class, i\.alcohol_class\) is not null/.test(ad) || !/cfg_int\('alcohol_reposicion_cents'\)/.test(ad) || !/tasa_de_linea\(l\)::float8 as tax/.test(ad)
      || !/return L\.length \? cuentaDeLaVuelta\(L, L\[0\]!\.rep, L\[0\]!\.merc\) : 0;/.test(ad) || !/o\.kind = 'market_order' as merc/.test(ad))
    falla(G, AE, 0, "(lleva) alcoholDevuelto: solo las líneas de alcohol devueltas, con su tasa (tasa_de_linea), la reposición y, en el mercado, el impuesto por línea");
  const cu = cuerpo(AE, "export function cuentaDeLaVuelta(");
  // 22 dic (porción C) · El cupón nunca rebaja el alcohol (pedir.ts): lo que vuelve es su precio y su impuesto enteros. Aquí NO entra ningún descuento.
  if (/\bdesc\w*\b|discount|impuestoConDescuento|cup[oó]n/i.test(cu + ad)) falla(G, AE, 0, "(lleva) la vuelta del alcohol no lleva descuento: el cupón no lo rebajó, así que vuelve lo que se cobró, entero");
  if (!/L\.reduce\(\(a, x\) => a \+ x\.total, 0\), G = L\.map\(\(x\) => \(\{ c: x\.total, pct: x\.tax \}\)\);/.test(cu) || !/: impuestoDeGrupo\(G\);/.test(cu) || !/const i = impuestoDeGrupo\(\[x\]\);/.test(cu)
      || !/if \(imp === null\) throw/.test(cu) || !/return Math\.max\(0, base \+ imp - Math\.max\(0, reposicion\)\);/.test(cu))
    falla(G, AE, 0, "(lleva) cuentaDeLaVuelta: el precio y el impuesto enteros del alcohol, redondeado como se cobró, menos la reposición");
  const av = cuerpo(AE, "async function avisarVuelta(");
  if (!/const toca = hecho \?\? \(x\.pay === "app" \? await alcoholDevuelto\(opId\) : 0\);/.test(av) || !/toca > 0\s+\? avisar\(x\.uid, "alc_devuelto", \{[^}]*monto: money\(toca\) \}/.test(av)
      || !/: avisar\(x\.uid, "alc_devuelto_sin_cobro"/.test(av) || !/await avisarVuelta\(opId, null\);/.test(dv) || /devuelto > 0/.test(dv))
    falla(G, AE, 0, "(lleva) el aviso al cliente sale por la forma de pago y lo que TOCA devolver (alcoholDevuelto), no por lo que salió de la pasarela");
  // N8 · alc_dinero (el barrido ya no lo busca) solo después de devolver bien; ante un fallo, se releen las llaves antes de lanzar (la carrera no falla).
  const iThr = dd.indexOf("if (!d.ok && !(await yaDevuelto(opId, m))) throw"), iAd = dd.indexOf("'alc_dinero', 'system'");
  if (iThr < 0 || iAd < 0 || iThr > iAd || !/r\.idem_key like 'alc-vuelta-' \|\| \$1 \|\| '-p%' and r\.status in \('pending', 'done'\)`, \[opId\]\)\)\.rows\[0\]!\.n;\s+return n >= m;/.test(dd))
    falla(G, AE, 0, "(lleva) dineroDeLaVuelta: alc_dinero solo después de devolver bien (o de ver con las llaves que otro ya lo hizo)");
  const lv = cuerpo(RP, "export async function liquidarVueltaMercado(");
  const iChk = lv.indexOf("(kind = 'market_order' and alcohol and status = 'done' and status_detail = 'devuelto') as ok"), iLiq = lv.indexOf("liquidarMercado(opId)");
  if (iChk < 0 || iLiq < 0 || iChk > iLiq || !/if \(!o\?\.ok\) return false;/.test(lv)) falla(G, RP, 0, "(lleva) liquidarVueltaMercado: solo liquida el pedido del mercado con alcohol cerrado como devuelto (no es una puerta trasera de mercadoConRepartidor)");
  const br = cuerpo(AE, "export async function barrerVueltasAlcohol(");
  if (!/new \(await import\("\.\/barrido-uno"\)\)\.Fallos\("alcoholVueltas"\)/.test(br) || !/\n  B\.fin\(\);\n/.test(br) || !/dineroDeLaVuelta\(p\.id, false\)/.test(br))
    falla(G, AE, 0, "(lleva) barrerVueltasAlcohol no traga el error: cada vuelta con Fallos y la tarea sale fallida (B.fin())");
  if (!/o\.done_at <= now\(\) - interval '7 days' as viejo/.test(br) || !/and o\.done_at > now\(\) - interval '60 days'/.test(br) || !/alertar\("refund_stuck", `alc-vuelta:\$\{p\.id\}`/.test(br)
      || !/and not exists \(select 1 from operation_events e where e\.operation_id = o\.id and e\.kind = 'alc_dinero'\)/.test(br))
    falla(G, AE, 0, "(lleva) barrerVueltasAlcohol: reintenta 7 días lo que no terminó (sin alc_dinero) y después abre su alerta de dinero; no lo suelta en silencio");
  // N19 · Con tope, y las ya alertadas al final (las nuevas siempre entran); si la devolución sale en el barrido, el cliente recibe su aviso.
  if (!/order by exists \(select 1 from money_alerts a where a\.kind = 'refund_stuck' and a\.subject_id = 'alc-vuelta:' \|\| o\.id\), o\.done_at limit 100`/.test(br) || !/if \(m > 0\) await avisarVuelta\(p\.id, m\);/.test(br))
    falla(G, AE, 0, "(lleva) barrerVueltasAlcohol: tope de 100 con las ya alertadas al final, y avisa al cliente lo que devuelve");
  const BA = "apps/web/lib/barrido.ts";
  if (!existsSync(BA) || !/\["alcoholVueltas", async \(\) => \(await import\("\.\/alcohol-entrega"\)\)\.barrerVueltasAlcohol\(\)\]/.test(sinComent(BA))) falla(G, BA, 0, "(lleva) el barrido central termina la vuelta sin ID (alcoholVueltas)");
}

// Solo: «node guardianes/fragmentos/alcohol-entrega.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  alcoholLleva({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la entrega propia) — sin fallos`);
}
