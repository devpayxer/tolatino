// 9al-7 (BQ, CA; plan docs/diseno/plan/alcohol.md §7.1, §7.2, §7.6) · Fragmento del guardián alcoholPanelYAdmin: el panel del negocio y el Super Admin
// conectados al alcohol, en lo que toca permisos, dinero o datos personales. Lo integra Fable en guardianes/run.mjs (encargo 9al-9); mientras tanto corre
// solo: «node guardianes/fragmentos/alcohol-admin.mjs» (sale 1 con las líneas «[alcoholPanelYAdmin] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholAdmin.cjs. Se engancha solo: guardianes/run.mjs carga cada .mjs de guardianes/fragmentos y registra su única función exportada (14 dic).
//
// Afirma:
// (1) Paso doble: alcohol_confirmaciones (0444) la confirma OTRA persona del equipo activa, dentro de 72 h, sin cambiar lo propuesto, y nada se borra.
//     La acción de confirmar (licAlcConfirmar, alcCatalogoConfirmar) marca la confirmación con quien confirma ANTES de verificar la licencia o de escribir
//     la regla o la zona, y pasa su propio id (staff: s.id). verificarLicenciaAlcohol solo se llama desde licAlcConfirmar.
// (2) La cola general (decidirLicencia) y la ficha 360 (licencia) NO deciden una licencia de licor: leen k.alcohol y se niegan antes de escribir licenses.
// (3) El mostrador: operations_alcohol_mostrador (su última definición) no deja pasar a «picked_up»/«delivered» un pedido con alcohol para recoger
//     (o sin modo; de cualquier tipo de pedido) sin alcohol_revision_ok, y su disparador sigue en operations (before update of stage). pedidoPaso solo traduce su hint (sin_revision, y alcohol_entrega de 0443) a palabras.
// (4) Solo inserción: alcohol_casos y alcohol_bloqueos con su disparador *_inmutable; alcohol_bloqueos_antes exige equipo activo, que no sea su negocio
//     (es_su_negocio) ni uno mismo.
// (5) El panel: cada acción de app/panel/acciones-alcohol.ts entra con su parte (entrar(id, "page"|"cat"|"ord")) antes de leer o escribir; clasificar un
//     artículo exige licenciaAlcoholVigente; quien solo mira (soloVer) no escribe; la revisión del mostrador busca el pedido en SU negocio, pasa por
//     revisarId con quien = "equipo" con las fechas de la pantalla convertidas (MM/DD/AAAA → fechaIso) y solo deja su auditoría con el resultado (las
//     fechas de la identificación no salen de revisarId).
// (6) F4: alcohol_comision_pct y alcohol_servicio nacen con editable = false (solo una migración aprobada las cambia).
// (7) RLS (revisión de Fable): alcohol_casos, alcohol_bloqueos y alcohol_confirmaciones con RLS forzada y la política «sistema», listadas en
//     packages/db/rls.json; la app no borra propuestas ni escribe casos; el panel lee lo suyo por alcohol_pausa_de y alcohol_bloqueado.
// (8) Las puertas de cada acción del Super Admin: LICENCIAS, CASOS y enCiudad con su forma; confirmar lee la propuesta abierta y de su ciudad y compara
//     la huella de la licencia; cancelar un paso 1 de licencia mira esSuNegocio antes de escribir; pausar y quitar dejan su auditoría; la base exige
//     equipo activo para proponer y para cancelar; un envío nuevo de la licencia cancela su paso 1; los tres tienen su disparador contra truncate.
// (9) La venta respeta lo que el equipo pausa (la última definición, hoy 0444 sobre el cuerpo de 0442): alcohol_articulo_ok no da un artículo pausado,
//     alcohol_negocio_venta no da un negocio pausado (el catálogo y alcohol_vendible), alcohol_puede_vender dice «negocio» con el negocio pausado y «edad»
//     con la cuenta pausada; alcohol_bloqueado de una cuenta sigue a cuenta_que_queda (las fusionadas en ella) y manda la última fila. El mostrador
//     también en los pedidos del mercado: alcRevisar y el detalle (pedidoAlc) buscan order y market_order, MercadoPanel muestra la revisión y apaga
//     «Lo recogió» sin una en regla, y pasoMercado solo traduce el hint sin_revision (o alcohol_entrega).
export const NOMBRE = "alcoholPanelYAdmin";

/* El cuerpo de `export async function nombre(` hasta la siguiente función exportada (o el final). */
const cuerpoDe = (txt, nombre) => {
  const i = txt.indexOf(`export async function ${nombre}(`);
  if (i < 0) return "";
  const j = txt.indexOf("\nexport ", i + 10);
  return txt.slice(i, j < 0 ? txt.length : j);
};

export function alcoholPanelYAdmin({ readFileSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, M = "packages/db/migrations/0444_alcohol_avisos_colas.sql";
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración de colas y avisos del alcohol (0444)");
  const mig = readFileSync(M, "utf8");
  // ── (1) Paso doble ──
  const conf = ultimaFn("alcohol_confirmaciones_antes");
  if (!/if cuenta_que_queda\(new\.decided_by\) = cuenta_que_queda\(old\.proposed_by\) then raise exception/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: la confirma OTRA persona (cuenta_que_queda de las dos: ni la misma cuenta ni una fusionada)");
  if (!/old\.proposed_at < now\(\) - interval '72 hours'/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: se confirma dentro de 72 horas");
  if (!/m\.user_id = new\.decided_by and m\.status = 'active'\) then\s+raise exception 'alcohol_confirmaciones: la confirma/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: la confirma una persona del equipo activa");
  if (!/m\.user_id = new\.proposed_by and m\.status = 'active'\) then\s+raise exception 'alcohol_confirmaciones: lo propone/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: lo propone una persona del equipo activa");
  if (!/if new\.status = 'cancelled' and pg_trigger_depth\(\) < 2 and not exists \(select 1 from staff_members m where m\.user_id = new\.decided_by and m\.status = 'active'\) then\s+raise exception/.test(conf))
    falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: cancelar también es del equipo activo (solo la base, desde un envío nuevo de la licencia, cancela sin serlo)");
  const ree = ultimaFn("alcohol_license_events_reenvio");
  if (!/update alcohol_confirmaciones set status = 'cancelled', decided_by = new\.actor_id\s+where kind = 'licencia_verificar' and subject = new\.license_id::text and status = 'open'/.test(ree)
      || !/create trigger alcohol_license_events_reenvio after insert on alcohol_license_events for each row when \(new\.kind = 'enviada' and new\.actor_id is not null\)/.test(mig))
    falla(G, M, 0, "(paso doble) un envío nuevo de la licencia cancela su paso 1 abierto (alcohol_license_events_reenvio)");
  if (!/new\.payload <> old\.payload/.test(conf) || !/if old\.status <> 'open' then raise/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: lo propuesto no cambia y se decide una sola vez");
  if (!/if tg_op = 'DELETE' then raise exception/.test(conf) || !/create trigger alcohol_confirmaciones_antes before insert or update or delete on alcohol_confirmaciones/.test(mig))
    falla(G, M, 0, "(paso doble) alcohol_confirmaciones: nada se borra (disparador before insert or update or delete)");
  const AA = "apps/web/app/admin/acciones-alcohol.ts";
  const aa = existsSync(AA) ? sinComent(AA) : "";
  const MARCA = "update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint";
  const lc = cuerpoDe(aa, "licAlcConfirmar"), cc = cuerpoDe(aa, "alcCatalogoConfirmar");
  const antes = (b, re) => { const i = b.indexOf(MARCA), m = re.exec(b); return i >= 0 && m && i < m.index; };
  if (!/from alcohol_confirmaciones where id = \$1::bigint and kind = 'licencia_verificar' and status = 'open' for update/.test(lc) || !/if \(!p \|\| !enCiudad\(s, p\.ciudad\)\) return /.test(lc))
    falla(G, AA, 0, "(paso doble) licAlcConfirmar lee solo la propuesta ABIERTA (status = 'open', for update) y de su ciudad (enCiudad)");
  { const iH = lc.indexOf("if (!mismaHuella(p.payload.huella, await huellaDe(c, l.id)))"), iM = lc.indexOf(MARCA);
    if (iH < 0 || (iM >= 0 && iH > iM) || !/payload = \{[^}]*, huella \};/.test(cuerpoDe(aa, "licAlcProponer")))
      falla(G, AA, 0, "(paso doble) el paso 2 confirma lo mismo que comparó el paso 1: la huella de la licencia (número, documento, último envío) se guarda al proponer y se compara ANTES de confirmar"); }
  if (!antes(lc, /verificarLicenciaAlcohol\(c, \{ licencia: p\.licencia, staff: s\.id,/)) falla(G, AA, 0, "(paso doble) licAlcConfirmar marca la confirmación de quien confirma ANTES de verificar, con su propio id y la licencia de la propuesta");
  if (!antes(cc, /nuevaVersionRegla\(c, \{ staff: s\.id,/) || !antes(cc, /agregarZona\(c, \{ staff: s\.id,/) || !antes(cc, /retirarZona\(c, \{ staff: s\.id,/))
    falla(G, AA, 0, "(paso doble) alcCatalogoConfirmar marca la confirmación ANTES de escribir la regla o la zona, con el id de quien confirma");
  for (const f of ["apps/web/app/admin/acciones-colas.ts", "apps/web/app/admin/acciones-negocios.ts", "apps/web/app/admin/acciones.ts", "apps/web/app/panel/acciones.ts", "apps/web/app/panel/acciones-alcohol.ts"])
    if (existsSync(f) && /verificarLicenciaAlcohol\(/.test(sinComent(f))) falla(G, f, 0, "(paso doble) verificarLicenciaAlcohol solo se llama desde licAlcConfirmar (paso 2 de 2)");
  if ((aa.match(/verificarLicenciaAlcohol\(/g) ?? []).length !== 1) falla(G, AA, 0, "(paso doble) verificarLicenciaAlcohol solo se llama desde licAlcConfirmar (paso 2 de 2)");
  // ── (2) La cola general y la ficha 360 no deciden pa_plcb* ──
  for (const [f, fn] of [["apps/web/app/admin/acciones-colas.ts", "decidirLicencia"], ["apps/web/app/admin/acciones-negocios.ts", "licencia"]]) {
    const b = existsSync(f) ? cuerpoDe(sinComent(f), fn) : "";
    const iNo = b.search(/\n\s*if \(l\.alcohol\) return /), iUp = b.indexOf("update licenses set status");
    if (!/k\.alcohol from licenses l join license_kinds k on k\.key = l\.kind/.test(b) || iNo < 0 || iUp < 0 || iNo > iUp)
      falla(G, f, 0, `(cola general) ${fn} no decide una licencia de licor: lee k.alcohol y se niega antes de escribir licenses`);
  }
  // ── (3) El mostrador ──
  const mo = ultimaFn("operations_alcohol_mostrador");
  if (!/new\.alcohol and new\.mode is distinct from 'delivery' and new\.stage in \('picked_up', 'delivered'\)/.test(mo) || !/alcohol_revision_ok\(new\.id, null\) is null then\s+raise exception/.test(mo))
    falla(G, M, 0, "(mostrador) operations_alcohol_mostrador: un pedido con alcohol para recoger (o sin modo) no se entrega sin una revisión en regla (alcohol_revision_ok)");
  if (/new\.kind\b/.test(mo)) falla(G, M, 0, "(mostrador) operations_alcohol_mostrador vale para todo pedido con alcohol (Comida y Mercados): no se limita por kind");
  if (!/create trigger operations_alcohol_mostrador before update of stage on operations for each row execute function operations_alcohol_mostrador\(\);/.test(mig))
    falla(G, M, 0, "(mostrador) el disparador operations_alcohol_mostrador sigue en operations (before update of stage)");
  const PP = "apps/web/app/panel/acciones-pedidos.ts", pp = existsSync(PP) ? cuerpoDe(sinComent(PP), "pedidoPaso") : "";
  if (!/\.catch\(\(e: unknown\) => \{ if \(\["sin_revision", "alcohol_entrega"\]\.includes\(\(e as \{ hint\?: string \}\)\?\.hint \?\? ""\)\) return null; throw e; \}\)/.test(pp))
    falla(G, PP, 0, "(mostrador) pedidoPaso solo traduce los hints del mostrador (sin_revision, alcohol_entrega); cualquier otro error sigue su camino");
  // ── (4) Solo inserción y quién pausa ──
  for (const t of ["alcohol_casos", "alcohol_bloqueos"])
    if (!new RegExp(`create trigger ${t}_inmutable before update or delete on ${t} for each row execute function reparto_solo_insercion\\(\\);`).test(mig)) falla(G, M, 0, `(solo inserción) ${t} no se cambia ni se borra (${t}_inmutable)`);
  for (const t of ["alcohol_casos", "alcohol_bloqueos", "alcohol_confirmaciones"])
    if (!new RegExp(`create trigger ${t}_sin_truncate before truncate on ${t} for each statement execute function reparto_solo_insercion\\(\\);`).test(mig)) falla(G, M, 0, `(solo inserción) ${t} no se vacía con truncate (${t}_sin_truncate)`);
  const bl = ultimaFn("alcohol_bloqueos_antes");
  if (!/m\.user_id = new\.by_staff and m\.status = 'active'/.test(bl) || !/es_su_negocio\(new\.by_staff, array\[new\.business_id\]\)/.test(bl) || !/cuenta_que_queda\(uuid_o_nulo\(new\.subject_id\)\) = cuenta_que_queda\(new\.by_staff\)/.test(bl))
    falla(G, M, 0, "(pausas) alcohol_bloqueos_antes: lo hace una persona del equipo activa, nunca sobre su negocio ni sobre sí misma");
  // ── (5) El panel ──
  const PA = "apps/web/app/panel/acciones-alcohol.ts";
  const pa = existsSync(PA) ? sinComent(PA) : "";
  if (!pa) falla(G, PA, 0, "(panel) faltan las acciones del alcohol del panel");
  for (const [fn, parte] of [["alcLicEnviar", "page"], ["alcLicRenovar", "page"], ["alcArticulo", "cat"], ["alcRevisar", "ord"]]) {
    const b = cuerpoDe(pa, fn), iE = b.indexOf(`await entrar(id, "${parte}")`), iD = b.search(/\b(db|tx)\(/);
    if (iE < 0 || (iD >= 0 && iD < iE)) falla(G, PA, 0, `(panel) ${fn} entra con su parte («${parte}») antes de leer o escribir`);
  }
  const art = cuerpoDe(pa, "alcArticulo"), iV = art.indexOf("await licenciaAlcoholVigente(c, a.negocio.id)"), iU = art.indexOf("update items set alcohol_class = $3");
  if (iV < 0 || iU < 0 || iV > iU) falla(G, PA, 0, "(panel) alcArticulo clasifica alcohol solo con la licencia vigente (licenciaAlcoholVigente antes del update)");
  for (const fn of ["alcLicEnviar", "alcLicRenovar", "alcArticulo", "alcRevisar"]) {
    const b = cuerpoDe(pa, fn), iS = b.indexOf("if (a.soloVer) return SIN_ACCESO;"), iD = b.search(/\b(db|tx)\(/);
    if (iS < 0 || (iD >= 0 && iD < iS)) falla(G, PA, 0, `(panel) ${fn}: quien solo mira el panel (soloVer) no escribe ni revisa`);
  }
  const rv = cuerpoDe(pa, "alcRevisar");
  if (!/await revisarId\(a\.yo\.id, "equipo", op, e\.vista === true \? \{ \.\.\.e, nacimiento: dia\(e\.nacimiento\), vence: dia\(e\.vence\) \} : e\)/.test(rv) || !/const dia = \(v: unknown\) => \(typeof v === "string" \? fechaIso\(v\) \?\? v : v\);/.test(rv)
      || /insert into|update /.test(rv) || (rv.match(/auditar\(/g) ?? []).length !== 1
      || !/await tx\(\(c\) => auditar\(c, a, "panel\.alcohol_revision", null, \{ pedido: numero, resultado: r\.resultado, ref: \{ revision: r\.id \} \}\)\);/.test(rv))
    falla(G, PA, 0, "(panel) alcRevisar pasa por revisarId como «equipo» con las fechas de la pantalla (MM/DD/AAAA → fechaIso) y solo deja su auditoría con el resultado: las fechas de la identificación no salen de revisarId");
  if (!/select id::text from operations where business_id = \$1 and number = \$2 and kind in \('order', 'market_order'\) and alcohol`, \[a\.negocio\.id, numero\]/.test(rv))
    falla(G, PA, 0, "(panel) alcRevisar busca el pedido SOLO en su negocio (business_id = a.negocio.id)");
  // ── (7) RLS en las tres tablas ──
  let rls = null; try { rls = JSON.parse(readFileSync("packages/db/rls.json", "utf8")); } catch { rls = null; }
  for (const t of ["alcohol_casos", "alcohol_bloqueos", "alcohol_confirmaciones"]) {
    if (rls?.activas?.[t]?.politica !== "sistema" || rls?.activas?.[t]?.migracion !== "0444") falla(G, "packages/db/rls.json", 0, `(RLS) ${t} va en «activas» con la política «sistema» (migración 0444)`);
    if (!new RegExp(`alter table ${t} enable row level security;\\s+alter table ${t} force row level security;\\s+drop policy if exists acceso on ${t};\\s+create policy acceso on ${t} to tolatino_app\\s+using \\(acceso_ve_todo\\(\\)\\) with check \\(acceso_ve_todo\\(\\)\\);`).test(mig))
      falla(G, M, 0, `(RLS) ${t}: RLS encendida y forzada con la política «sistema» (acceso_ve_todo): solo el equipo y el sistema, declarados`);
  }
  if (!/^revoke delete on alcohol_confirmaciones from tolatino_app;$/m.test(mig)) falla(G, M, 0, "(RLS) la app no borra propuestas (revoke delete on alcohol_confirmaciones)");
  if (!/^revoke insert on alcohol_casos from tolatino_app;$/m.test(mig)) falla(G, M, 0, "(RLS) la app no escribe casos: solo los disparadores (revoke insert on alcohol_casos)");
  const PL = "apps/web/lib/panel-alcohol.ts", pl = existsSync(PL) ? sinComent(PL) : "";
  if (/\bfrom alcohol_(bloqueos|casos|confirmaciones)\b/.test(pl) || !/alcohol_pausa_de\('business', \$1\)/.test(pl)) falla(G, PL, 0, "(RLS) el panel no abre las tablas del equipo: lee su pausa por alcohol_pausa_de y alcohol_bloqueado");
  // ── (8) Las puertas de cada acción del Super Admin ──
  if (!/^const LICENCIAS = \(s: Staff\) => s\.puede\("colas", "aprobar"\) && colasVisibles\(s\)\.includes\("lic"\);$/m.test(aa)) falla(G, AA, 0, "(puertas) LICENCIAS = colas:aprobar y la cola «lic» que su rol ve");
  if (!/^const CASOS = \(s: Staff\) => s\.puede\("colas", "aprobar"\) && colasVisibles\(s\)\.includes\("alc"\);$/m.test(aa) || !/if \(!s \|\| !CASOS\(s\)\) return no\(/.test(cuerpoDe(aa, "alcCasoCerrar")))
    falla(G, AA, 0, "(puertas) alcCasoCerrar exige CASOS (colas:aprobar y la cola «alc» que su rol ve)");
  if (!/^const enCiudad = \(s: Staff, ciudad: string \| null\) => !s\.cities\.length \|\| \(!!ciudad && s\.cities\.includes\(ciudad\)\);$/m.test(aa)) falla(G, AA, 0, "(puertas) enCiudad: todas solo sin ciudades en el rol; si no, la ciudad tiene que ser suya");
  { const b = cuerpoDe(aa, "alcPropuestaCancelar"), iN = b.indexOf("if (await esSuNegocio(c, s.id, neg)) return"), iU = b.indexOf("update alcohol_confirmaciones set status = 'cancelled'");
    if (iN < 0 || iU < 0 || iN > iU) falla(G, AA, 0, "(puertas) alcPropuestaCancelar: una licencia de su negocio no la cancela (esSuNegocio antes del update)"); }
  for (const fn of ["hacer", "cuentaSinAlcohol"]) {
    const t = aa.slice(aa.indexOf(`function ${fn}(`)), b = t.slice(0, Math.max(0, t.indexOf("\n}\n")));
    const iI = b.indexOf("insert into alcohol_bloqueos"), iA = b.indexOf("await auditar(c, { actor: s.id, action:");
    if (iI < 0 || iA < iI) falla(G, AA, 0, `(puertas) ${fn}: cada pausa o cuenta sin alcohol deja su auditoría en la misma transacción`);
  }
  // ── (9) La venta respeta las pausas; el mostrador también en el mercado ──
  const sq = (t) => (t ?? "").replace(/--.*$/gm, "").replace(/\s+/g, " ");
  if (!sq(ultimaFn("alcohol_articulo_ok")).includes("from items i where i.id = p_item), false) and not alcohol_bloqueado('item', p_item::text)"))
    falla(G, M, 0, "(pausas) alcohol_articulo_ok no da un artículo que el equipo pausó (alcohol_bloqueado('item'))");
  if (!sq(ultimaFn("alcohol_negocio_venta")).includes("if alcohol_bloqueado('business', bz.id) then return; end if; regla := r.id;"))
    falla(G, M, 0, "(pausas) alcohol_negocio_venta no da un negocio que el equipo pausó (justo antes de su fila)");
  { const pv = sq(ultimaFn("alcohol_puede_vender"));
    if (!pv.includes("if alcohol_bloqueado('business', b.id) then return jsonb_build_object('ok', false, 'motivo', 'negocio'"))
      falla(G, M, 0, "(pausas) alcohol_puede_vender: el negocio pausado por el equipo no vende («negocio»)");
    if (!pv.includes("if alcohol_bloqueado('user', p_user::text) then return jsonb_build_object('ok', false, 'motivo', 'edad'"))
      falla(G, M, 0, "(pausas) alcohol_puede_vender: la cuenta a la que el equipo le quitó el alcohol no pide («edad»)"); }
  { const ab = sq(ultimaFn("alcohol_bloqueado"));
    if (!ab.includes("case when p_kind = 'user' then (with recursive f(id) as (select cuenta_que_queda(uuid_o_nulo(p_id)) union select u.id from users u join f on u.merged_into = f.id)")
        || !ab.includes("order by b.id desc limit 1), false)"))
      falla(G, M, 0, "(pausas) alcohol_bloqueado de una cuenta sigue a cuenta_que_queda (la que queda y las fusionadas en ella) y manda la última fila"); }
  if (!/o\.number = \$2 and o\.kind in \('order', 'market_order'\) and o\.alcohol/.test(cuerpoDe(pl.replace(/^async function pedidoAlc/m, "export async function pedidoAlc"), "pedidoAlc")))
    falla(G, PL, 0, "(mostrador) el detalle de un pedido con alcohol (pedidoAlc) es de comida y del mercado (order, market_order), de su negocio");
  const MP = "apps/web/app/panel/MercadoPanel.tsx", mp = existsSync(MP) ? sinComent(MP) : "";
  if (!mp.includes("if (alc) out.push(...alcoholPedido(c, alc));") || !mp.includes("off: c.pending || (!!alc && alc.modo !== \"delivery\" && !alc.ok), onClick: () => c.run(() => mercPaso(c.d.id, x.numero, \"entregado\")"))
    falla(G, MP, 0, "(mostrador) el pedido del mercado con alcohol muestra la revisión de identificación y apaga «Lo recogió» sin una en regla");
  const ME = "apps/web/lib/mercado.ts", pm = existsSync(ME) ? cuerpoDe(sinComent(ME), "pasoMercado") : "";
  if (!/\}\)\.catch\(\(e: unknown\): ResM => \{\s*if \(\["sin_revision", "alcohol_entrega"\]\.includes\(\(e as \{ hint\?: string \}\)\?\.hint \?\? ""\)\) return no\("[^"]+", "[^"]+"\);\s*throw e;\s*\}\);/.test(pm))
    falla(G, ME, 0, "(mostrador) pasoMercado traduce los hints del mostrador (sin_revision, alcohol_entrega) a palabras (ES/EN) y deja pasar cualquier otro error");
  // ── (6) F4 ──
  for (const k of ["alcohol_comision_pct", "alcohol_servicio"])
    if (!new RegExp(`\\('${k}', 0, 100, 100, [^\\n]*\\n[^\\n]*\\n[^\\n]*\\n\\s*false, '\\{"es":"Pregunta F4`).test(mig)) falla(G, M, 0, `(F4) ${k} nace fija (editable = false) hasta la respuesta del abogado`);
}

// Solo: «node guardianes/fragmentos/alcohol-admin.mjs» desde la raíz del repo (mismo formato de salida que run.mjs).
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const fs = await import("node:fs");
  const fallos = [];
  const falla = (g, f, l, msg) => fallos.push(`[${g}] ${f}${l ? ":" + l : ""} — ${msg}`);
  const sinComent = (f) => fs.readFileSync(f, "utf8").replace(/\/\*(?=["'`])/g, "/_").replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
  const ultimaFn = (nombre) => { let b = ""; for (const x of fs.readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) { const t = fs.readFileSync(`packages/db/migrations/${x}`, "utf8"); const re = new RegExp(`create or replace function ${nombre}\\([\\s\\S]*?\\$\\$([\\s\\S]*?)\\$\\$`, "g"); for (const m of t.matchAll(re)) b = m[1]; } return b; };
  alcoholPanelYAdmin({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento del panel y el Super Admin) — sin fallos`);
}
