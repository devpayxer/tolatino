// 23 dic (decisión ED; docs/diseno/plan/permisos-de-comida.md; permisos) · Guardián permisosDeComida: los permisos que dan las autoridades locales (0690).
//   (1) license_guides sin confirmar no sale del equipo: solo la leen la cola del Super Admin (lib/admin-colas.ts) y lib/permisos-negocio.ts, y esta última solo la fila confirmada; la app no la escribe;
//   (2) quién la dio (licenses.issued_by) y el número los exige el SERVIDOR al mandarla y al cambiarla, y cambiarlos la vuelve a revisión sin su fecha;
//   (3) lo que escribió el negocio en «quién la dio» no llega a la página pública: licenciasDe y licenciasEquipo no lo leen;
//   (4) las cuatro clases de Comida tienen su regla US con una licencia de autoridad local, y ninguna migración la quita ni la apaga;
//   (5) antes de encender una categoría se nombran las clases sin regla con lo que dejan sin salida: en la pantalla y en la auditoría.
//   (6) se decide sobre lo que se miró; (7) la de una autoridad local, solo en la cola, con su fecha y con su propio aviso.
// Que la licencia de una autoridad local cuente solo en su estado lo mira controlEnTodoLector (permiso_vigente). Al revés: pruebas/alreves/alrevesPermisosComida.cjs. Prueba: permisos-comida.
const G = "permisosDeComida", W = "apps/web", LIB = `${W}/lib`, DM = "packages/db/migrations", M = `${DM}/0690_permisos_de_comida.sql`;
const PN = `${LIB}/permisos-negocio.ts`, AQ = `${LIB}/admin-colas.ts`, LC = `${LIB}/licencias.ts`, AC = `${W}/app/panel/acciones.ts`, CAT = `${W}/app/admin/Catalogo.tsx`, ACT = `${W}/app/admin/acciones-catalogo.ts`, ADM = `${LIB}/admin-catalogo.ts`;
const CLASES = { alimentos: "comida_preparada", licencia_alimentos_casa: "comida_casera", licencia_alimentos_movil: "comida_movil", licencia_venta_ambulante: "comida_ambulante" };
export const NOMBRE = G;
const u = (t) => t.replace(/\s+/g, " ");
export function permisosDeComida({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  for (const f of [PN, AQ, LC, AC, CAT, ACT, ADM, M]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de los permisos de comida");
  const fuentes = [], ver = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name === "node_modules" || e.name.startsWith(".")) continue; const p = `${d}/${e.name}`; if (e.isDirectory()) ver(p); else if (/\.tsx?$/.test(e.name)) fuentes.push(p); } };
  ver(`${W}/app`); ver(LIB);
  // (1) y (3)
  const LEE_QUIEN = new Set(["apps/web/lib/licencias-comun.ts", LC, AQ, AC, `${W}/app/admin/acciones-colas.ts`]);
  for (const f of fuentes) {
    const crudo = readFileSync(f, "utf8"); if (!/license_guides|issued_by/.test(crudo)) continue;
    const t = sinComent(f);
    if (/\blicense_guides\b/.test(t) && f !== PN && f !== AQ) falla(G, f, 0, "lee license_guides: la guía sin confirmar solo la ve el equipo (lib/admin-colas.ts) y al negocio solo le llega la confirmada (lib/permisos-negocio.ts)");
    if (/(insert into|update|delete from) license_guides\b/.test(t)) falla(G, f, 0, "la app escribe license_guides: confirmar una guía es una migración");
    if (/\bissued_by\b/.test(t) && !LEE_QUIEN.has(f)) falla(G, f, 0, "lee licenses.issued_by: lo que escribió el negocio es para su panel y el equipo");
  }
  const pn = u(sinComent(PN));
  if ((pn.match(/\blicense_guides\b/g) ?? []).length !== 1 || !pn.includes("x.city_id nulls last) g where g.confirmed`") || !pn.includes("select g.clase, g.quien, g.url from ("))
    falla(G, PN, 0, "la guía sin confirmar llegaría al negocio: solo sale la fila de su ciudad (o su estado) con confirmed, y sin decir que hay otra por confirmar");
  const lc = u(sinComent(LC)), fn = (n) => lc.slice(lc.indexOf(`export async function ${n}(`)).split("export ")[1] ?? "";
  if (!lc.includes("const FILAS = `select ${COLS} ${DESDE}`;") || (lc.match(/issued_by/g) ?? []).length !== 2 || !lc.includes("const FILAS_CASA = `select l.issued_by as quien,") || !/const FILAS_EQUIPO = `select \(select q\.id::text from queue_items q [^()]*\) as caso, l\.issued_by as quien,/.test(lc) || !fn("licenciasDe").includes("`${FILAS} where") || !fn("licenciasEquipo").includes("`${FILAS} where") || !fn("licenciaPagina").includes("await licenciasDe(id)"))
    falla(G, LC, 0, "quién dio la licencia (texto del negocio) llegaría a la página pública");
  // (2)
  const ac = u(sinComent(AC));
  if (!ac.includes("select local_issuer as l from license_kinds where key = $1") || !ac.includes("dio = local ? quienLaDio(quien) : null") || !ac.includes('if (local && !num) return "numero";') || !ac.includes('if (local && !dio) return "quien";') || !ac.includes("mid, num, adm.estado, dio]"))
    falla(G, AC, 0, "licenciaAgregar ya no exige en el servidor el número y quién la dio en la que da una autoridad local");
  if (!ac.includes("const dio = l.local && quien != null ? quienLaDio(quien) : l.quien;") || !ac.includes('if (l.local && !dio) return "quien";') || !ac.includes("if (l.number === n && l.quien === dio)") || !ac.includes("issued_by = $3, expires_on = null, status = 'review'"))
    falla(G, AC, 0, "licenciaNumero deja cambiar quién la dio sin volver a revisión");
  // (4)
  const regla = {};
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const crudo = readFileSync(`${DM}/${f}`, "utf8"); if (!crudo.includes("license_rules") && !crudo.includes("license_kind")) continue;
    for (const s of u(crudo.replace(/--[^\n]*/g, "")).split(";")) {
      if (s.includes("insert into license_rules")) for (const [c, k] of Object.entries(CLASES)) if (s.includes(`('${c}', 'US', '${k}')`)) regla[c] = true;
      if (/(delete from|update) license_rules\b/.test(s) && Object.entries(CLASES).some(([c, k]) => s.includes(`'${c}'`) || s.includes(`'${k}'`))) falla(G, `${DM}/${f}`, 0, "quita o apaga la regla US de un permiso de comida: su dueño se quedaría sin salida");
      if (s.includes("insert into license_kind_categories") && Object.values(CLASES).some((k) => s.includes(`'${k}'`))) falla(G, `${DM}/${f}`, 0, "un permiso de comida se ofrecería a toda la categoría y no solo a quien lo necesita");
    }
  }
  for (const c of Object.keys(CLASES)) if (!regla[c]) falla(G, M, 0, `la clase «${c}» ya no tiene su regla US: en un estado sin la suya nadie podría cumplirla`);
  const m = u(readFileSync(M, "utf8").replace(/--[^\n]*/g, ""));
  if (!/v\.sort, true from \(values/.test(m) || !m.includes("delete from license_kind_categories where kind in ('comida_preparada', 'comida_casera', 'comida_movil', 'comida_ambulante')")) falla(G, M, 0, "los permisos de comida ya no son de autoridad local (o quedan en una categoría entera)");
  if (!m.includes("confirmed boolean not null default false") || !m.includes("revoke insert, update, delete on license_guides from tolatino_app")) falla(G, M, 0, "una guía nace confirmada, o la app puede escribirla");
  // (5)
  const adm = u(sinComent(ADM)), cat = u(sinComent(CAT)), act = u(sinComent(ACT));
  if (!adm.includes("not exists (select 1 from license_rules r where r.license_class = p.clase and r.status = 'on') group by p.clase") || !adm.includes("query<ClaseSinRegla>(SIN_REGLA, [id])")) falla(G, ADM, 0, "SIN_REGLA ya no dice qué clases de permiso no tienen ninguna regla encendida");
  if (!cat.includes("c.sinRegla.map((x) => `${permisoL(x.clase, en)} (${sinSalida(x)})`)") || !cat.includes("[x.subs ? nEsp(x.subs) : \"\", x.sugeridos ? nSug(x.sugeridos) : \"\"") || !cat.includes('+ (sinReglaT ? ` ${sinReglaT}` : "")')) falla(G, CAT, 0, "encender una categoría ya no nombra las clases de permiso sin regla ni lo que dejan sin salida");
  if (!act.includes("encender ? (await c.query<ClaseSinRegla>(SIN_REGLA, [cat])).rows : []") || !act.includes("permisos_sin_regla: sinRegla.map(")) falla(G, ACT, 0, "la auditoría de encender ya no nombra las clases de permiso sin regla");
  // (6) Se decide sobre lo que se miró, en la cola y en la ficha 360, en las cuatro decisiones: tipo, número, quién la dio, estado, y nombre y dirección del negocio.
  const COL = `${W}/app/admin/acciones-colas.ts`, NEG = `${W}/app/admin/acciones-negocios.ts`, PCO = `${W}/app/admin/Colas.tsx`, P360 = `${W}/app/admin/N360.tsx`, LCO = `${LIB}/licencias-comun.ts`;
  const col = u(sinComent(COL)), neg = u(sinComent(NEG)), pco = u(sinComent(PCO)), p360 = u(sinComent(P360)), lco = u(sinComent(LCO));
  for (const [f, t, cond] of [[COL, col, " if (x?.visto !== l.visto) return E2(LIC_CAMBIO.es"], [NEG, neg, " if (visto !== l.visto) return E2(LIC_CAMBIO.es"]])
    if (!t.includes(cond) || !t.includes('${VISTO_LIC_SQL("l")} as visto') || t.indexOf(cond) > t.indexOf("update licenses set status = $2")) falla(G, f, 0, "una licencia se decide sin comparar con lo que miró quien verifica");
  const vis = lco.slice(lco.indexOf("VISTO_LIC_SQL =")).split("export ")[0];
  for (const c of ["${l}.kind", "${l}.number", "${l}.issued_by", "${l}.state", "${l}.fecha_dicha", "${l}.sin_fecha_hasta", "vn.name", "vn.address"]) if (!vis.includes(c)) falla(G, LCO, 0, `lo que se miró de una licencia ya no lleva «${c}»`);
  for (const [f, t, re] of [[PCO, pco, /decidirLicencia\(k\.id, "\w+", [^{}]*(\{[^{}]*\})?\)/g], [P360, p360, /\blicencia\(n\.id, l\.id, "\w+", [^()]*\)/g]]) {
    const ll = t.match(re) ?? [];
    if (ll.length < 4 || ll.some((x) => !x.includes("l.visto"))) falla(G, f, 0, "una decisión sobre una licencia no manda lo que se miró");
  }
  // (7) La que da una autoridad local no se da por buena sin hasta cuándo vale; se verifica solo en la cola, y su aviso no habla de un registro oficial.
  if (!col.includes("l.expires_on is null as sin_fecha") || !col.includes('if (accion === "valid" && l.local && !vence && l.sin_fecha) return E2(LIC_SIN_FECHA.es') || !col.includes('if (accion === "valid" && !vence && l.vencida) return')) falla(G, COL, 0, "una licencia de autoridad local se verifica sin fecha: valdría para siempre");
  if (!u(sinComent(AQ)).includes('((k.local_issuer or not k.no_vence) and coalesce(l.expires_on < fecha_en_ciudad(l.city_id, now()), true)) as "pideFecha"') || !pco.includes('...(l.pideFecha ? [] : [{ l: E2("Verificada", "Verified")')) falla(G, PCO, 0, "la cola ofrece «Verificada» sin fecha para una licencia de autoridad local");
  if (!neg.includes('if (accion === "valid" && l.local) return') || !neg.includes("k.local_issuer as local")) falla(G, NEG, 0, "la ficha 360 da por buena una licencia de autoridad local");
  if (!p360.includes("...(!l.local ? [verificar(l)]") || (p360.match(/\bverificar\(l\)/g) ?? []).length !== (p360.match(/!l\.local \? \[verificar\(l\)\]/g) ?? []).length || (p360.match(/licencia\(n\.id, l\.id, "valid"/g) ?? []).length !== 1) falla(G, P360, 0, "la ficha 360 ofrece «Verificar» en una licencia de autoridad local");
  const tpl = m.split("'biz_licencia_ok_local'")[1]?.split(";")[0] ?? "";
  if (!col.includes('av.local ? "biz_licencia_ok_local" : "biz_licencia_ok"') || !tpl || /registro|registry/i.test(tpl)) falla(G, COL, 0, "el aviso de una licencia de autoridad local dice que coincide con un registro oficial");
}
