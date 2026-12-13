// 9al-6 (BQ, CA F2; plan docs/diseno/plan/alcohol.md §4.3, §4.4, §4.6, §4.7, §9.1 afirmaciones 4, 5 y 10) · Fragmento del guardián alcoholLleva: quién
// LLEVA el alcohol, cuándo se entrega y la vuelta sin ID. Lo integra Fable en guardianes/run.mjs (encargo 9al-9) como parte del guardián de alcohol;
// mientras tanto corre solo: «node guardianes/fragmentos/alcohol-entrega.mjs» (sale 1 con las líneas «[alcoholLleva] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholLleva.cjs (usa run.mjs --solo alcoholLleva si ya está integrado). De punta a punta: pruebas/e2e/alc9al6.cjs.
// Integrar: dentro del guardián, `alcoholEntrega({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent })`.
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
// (7) La vuelta: devueltoSinId cierra solo con la revisión que no pasó (alcohol_vuelta_de), el dinero va con su llave (alc-vuelta-<pedido>), y el
//     barrido central termina lo que quedó (alcoholVueltas) sin tragarse el error (Fallos + fin()).
export const NOMBRE = "alcoholLleva";

export function alcoholEntrega({ readFileSync, readdirSync, existsSync, falla, ultimaFn, sinComent }) {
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
  if (!/if not \(\(alcohol_revision_ok\(new\.id, null\) is null and exists \(select 1 from alcohol_id_checks x where x\.operation_id = new\.id and x\.result <> 'ok'\)\)/.test(en))
    falla(G, M, 0, "(lleva) operations_alcohol_entregado: «devuelto» solo con una revisión que no pasó y sin «ok» después");
  if (!/raise exception 'alcohol: no se entrega sin la identificación revisada/.test(en)) falla(G, M, 0, "(lleva) operations_alcohol_entregado: con un motivo, la base no deja entregar");
  // La prueba de entrega: solo el «devuelto» con alcohol (sin la etapa de entregado) se salta la foto o el código; nada más (lo demás, idéntico a 0177).
  const pr = ultimaFn("operations_prueba"), iK = pr.indexOf("if new.kind = 'order'");
  if (iK < 0 || pr.slice(0, iK).replace(/\s+/g, " ").trim() !== "begin if new.alcohol and new.status_detail is not distinct from 'devuelto' and coalesce(new.stage, '') not in ('delivered', 'picked_up') then return new; end if;")
    falla(G, M, 0, "(lleva) operations_prueba: solo la vuelta sin ID (alcohol, «devuelto», sin etapa de entregado) se cierra sin la prueba de entrega");
  const DISP = [
    ["operations_alcohol_repartidor", /create trigger operations_alcohol_repartidor before insert or update of driver_id, alcohol on operations for each row\s+when \(new\.alcohol and new\.driver_id is not null\) execute function operations_alcohol_repartidor\(\);/],
    ["operations_alcohol_entregado", /create trigger operations_alcohol_entregado before update of status, stage on operations for each row\s+when \(new\.alcohol and \(new\.status is distinct from old\.status or new\.stage is distinct from old\.stage\)\) execute function operations_alcohol_entregado\(\);/],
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
  const ae = existsSync(AE) ? sinComent(AE) : "";
  if (!/idem: `alc-vuelta-\$\{opId\}`/.test(ae)) falla(G, AE, 0, "(lleva) la devolución del alcohol va con su llave (alc-vuelta-<pedido>): un reintento no la repite");
  const br = cuerpo(AE, "export async function barrerVueltasAlcohol(");
  if (!/new \(await import\("\.\/barrido-uno"\)\)\.Fallos\("alcoholVueltas"\)/.test(br) || !/\n  B\.fin\(\);\n/.test(br) || !/dineroDeLaVuelta\(p\.id, false\)/.test(br))
    falla(G, AE, 0, "(lleva) barrerVueltasAlcohol no traga el error: cada vuelta con Fallos y la tarea sale fallida (B.fin())");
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
  alcoholEntrega({ readFileSync: fs.readFileSync, readdirSync: fs.readdirSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento de la entrega propia) — sin fallos`);
}
