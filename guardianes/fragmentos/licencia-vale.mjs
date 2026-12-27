// 23 dic (Seguridad · S-58) · Guardián licenciaValeUnaSola: si una licencia vale lo dice una sola función, licencia_vale (1234): verificada y con su fecha sin pasar.
//   (1) todo SQL de la app que lee `licenses` buscando las verificadas (status = 'valid') pregunta también a licencia_vale (o a licencia_con_fecha, 1235, que la incluye);
//   (2) next_review (cuándo la vuelve a mirar el equipo) no decide si vale: solo la cola la compara (lib/licencias.ts);
//   (3) en la base, licencia_vale compara expires_on y la fecha de la ficha de licor en la ciudad, y las marcas de la tarjeta (licencias_refrescar) salen de ella;
//   (4) el barrido rehace esas marcas al pasar la fecha;
//   (5) la tarjeta «¿Puede hacerlo por ley?» (tarjetaLey) cuenta solo las que valen, con lo que respondió licencia_vale;
//   (6) en Doctores y Profesionales, quién atiende lo dice puede_atender (1302) para el DÍA de la cita y el permiso de ese servicio: las horas (gente y rangos), confirmar, mover y pasar.
// Al revés: pruebas/alreves/alrevesLicenciaVale.cjs. Prueba: pruebas/e2e/licencia-vale.cjs.
const G = "licenciaValeUnaSola";
export const NOMBRE = G;
const LI = "apps/web/lib/licencias.ts", M = "packages/db/migrations/1234_licencia_vale.sql";
// Dónde se mira el estado sin preguntar si vale, y por qué. No se agrega uno sin su motivo.
const APARTE = {
  [LI]: "enseña la vencida como vencida (COLS compara expires_on) y los barridos buscan justo las que vencen",
  "apps/web/lib/alcohol-licencia.ts": "el motor del licor: su ficha y alcohol_licencia_vigente (0438)",
  "apps/web/lib/admin-alcohol.ts": "la lista de licor por vencer y vencida del equipo",
};
// Una lectura suelta que mira el estado para otra cosa (no para decir que vale).
const SALVO = [
  ["apps/web/app/panel/acciones.ts", /as pronto\s+from licenses/, "renovar: compara la fecha con su plazo de aviso"],
  ["apps/web/lib/ayuda-cita.ts", /select 'lic', 'license', l\.id::text/, "abre el caso para que el equipo la vuelva a mirar, valga o no"],
];
const LEE = /\b(?:from|join)\s+licenses\b/, VALIDA = /\bstatus\s*(?:=\s*'valid'|in\s*\([^)]*'valid'[^)]*\))/;
export function licenciaValeUnaSola({ codigo, existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la función licencia_vale");
  for (const f of codigo) {
    if (!/^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(f) || APARTE[f]) continue;
    const t = sinComent(f);
    if (!/\blicenses\b/.test(t)) continue;
    for (const s of t.split("`")) {
      if (SALVO.some(([a, re]) => a === f && re.test(s))) continue;
      if (LEE.test(s) && VALIDA.test(s) && !/\blicencia_(?:vale|con_fecha)\(/.test(s)) falla(G, f, 0, `lee licencias verificadas sin mirar si valen: agrega «and licencia_vale(l.id)» en «${s.replace(/\s+/g, " ").slice(Math.max(0, s.replace(/\s+/g, " ").search(LEE) - 20)).slice(0, 110)}»`);
      if (LEE.test(s) && /next_review\s*(?:<|>|between)/.test(s)) falla(G, f, 0, "usa next_review para decidir si una licencia vale: la fecha que manda es expires_on (licencia_vale)");
    }
  }
  const v = String(ultimaFn("licencia_vale") ?? "").replace(/--.*$/gm, "").replace(/\s+/g, " "), r = String(ultimaFn("licencias_refrescar") ?? "");
  if (!/l\.status = 'valid' and \(l\.expires_on is null or l\.expires_on >= fecha_en_ciudad\(l\.city_id, p_at\)\)/.test(v) || !/al\.verified_at is not null and al\.expires_on >= fecha_en_ciudad\(al\.city_id, p_at\)/.test(v) || /next_review/.test(v)) falla(G, M, 0, "licencia_vale ya no pide verificada y con su fecha sin pasar en la ciudad");
  if (!v.includes("and (k.alcohol is not true or al.license_id is not null)") || !v.includes("and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)")) falla(G, "packages/db/migrations/1239_licencia_una_sola_verdad.sql", 0, "licencia_vale da por buena una de licor sin su ficha o una de autoridad local sin fecha: el sello saldría donde no se puede vender");
  if (!/^\s*select licencia_vale\(p_licencia, p_at\) and exists \(/.test(String(ultimaFn("licencia_con_fecha") ?? "").replace(/--.*$/gm, ""))) falla(G, "packages/db/migrations/1235_licencia_con_fecha.sql", 0, "licencia_con_fecha ya no empieza por licencia_vale");
  if ((r.match(/licencia_vale\(l\.id\)/g) ?? []).length < 2) falla(G, M, 0, "las marcas «con licencia» de la tarjeta (licencias_refrescar) no salen de licencia_vale");
  if (!/function tarjetaLey\(todas: LicFila\[\],[^)]*\) \{\s*const lic = todas\.filter\(\(x\) => x\.vale\);/.test(sinComent(LI)) || (sinComent(LI).match(/\btodas\b/g) ?? []).length !== 2 || !/licencia_vale\(l\.id\) as vale`/.test(sinComent(LI))) falla(G, LI, 0, "la tarjeta «¿Puede hacerlo por ley?» cuenta licencias que no valen");
  { const fi = sinComent("apps/web/lib/ficha.ts"), usos = codigo.filter((f) => /^apps\/web\/.*\.tsx?$/.test(f) && f !== LI && /tarjetaPorVerificar/.test(sinComent(f)));
    if (!fi.includes('const val = lic.filter((l) => l.vale), rv = lic.filter((l) => l.status === "review" && !l.checked), rev = !val.length && rv.length > 0;') || !fi.includes('x && { ...x, rev, texto: rev ? `${lang === "es" ? "Por verificar:') || usos.join() !== "apps/web/lib/ficha.ts") falla(G, "apps/web/lib/ficha.ts", 0, "lo que espera revisión sale en la tarjeta de la ley sin decir «Por verificar»"); }
  // (6)
  const una = (x) => x.replace(/\s+/g, " "), fn = (n) => una(String(ultimaFn(n) ?? "").replace(/--.*$/gm, "")), MA = "packages/db/migrations/1302_quien_puede_atender.sql", LB = "apps/web/lib/", lee = (x) => una(sinComent(`${LB}${x}.ts`));
  const trozo = (t, a, z) => { const i = t.indexOf(a), j = i < 0 ? -1 : t.indexOf(z, i + a.length); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  // Los cuatro cuerpos, enteros: un «or …» añadido al final también se ve.
  if (fn("trabaja_con_licenciados").trim() !== "select exists (select 1 from licenses l where l.business_id = p_business and l.member_id is not null and l.status <> 'withdrawn' and (l.status = 'valid' or l.verified_at is not null))") falla(G, MA, 0, "trabaja_con_licenciados cambió: con la única licencia vencida el negocio atendería cualquiera");
  if (fn("clases_del_articulo").trim() !== "select coalesce(array_agg(distinct x.clase), '{}') from ( select t.license_need as clase from items i join service_templates t on t.id = i.template_id where i.id = p_item and t.control = 'permiso' union all select p.license_need from items i join businesses b on b.id = i.business_id join subcategorias_controladas p on case when i.subcategory_id is not null then p.subcategory_id = i.subcategory_id else p.subcategory_id = any (b.subcategory_ids) and (b.category_id = 'NEG-PRO' or not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id))) end where i.id = p_item and p.control = 'permiso' and not (coalesce(i.created_at < p.control_at, false) and (p.control_grace_until is null or p_at < p.control_grace_until))) x where x.clase is not null") falla(G, MA, 0, "clases_del_articulo ya no da los permisos de la plantilla y de la subcategoría");
  if (fn("puede_atender").trim() !== "select (not trabaja_con_licenciados(p_business) or exists (select 1 from licenses l join business_members m on m.id = l.member_id and m.business_id = p_business and m.status = 'active' where l.business_id = p_business and l.member_id = p_member and l.status = 'valid' and licencia_vale(l.id, p_at))) and not exists (select 1 from unnest(clases_del_articulo(p_item, p_at)) k(clase) where permiso_de_persona(p_business, k.clase, p_member, p_at) is not true)") falla(G, MA, 0, "puede_atender ya no pide que la licencia de esa persona valga en ese momento y cumpla el permiso del servicio");
  if (fn("dias_que_atiende").trim() !== "declare n int := least(greatest(p_dias, 1), 60); hoy date; tz text; a int; z int; d int; begin select (now() at time zone c.timezone)::date, c.timezone into hoy, tz from businesses b join cities c on c.id = b.city_id where b.id = p_business; if hoy is null or not (trabaja_con_licenciados(p_business) or cardinality(clases_del_articulo(p_item, (hoy + n - 1 + time '12:00') at time zone tz)) > 0) then return; end if; for member_id in select m.id from business_members m where m.business_id = p_business and m.status = 'active' loop if puede_atender(p_business, p_item, member_id, (hoy + n - 1 + time '12:00') at time zone tz) then a := n; z := n; else a := 0; z := n - 1; end if; while a < z loop d := (a + z) / 2; if puede_atender(p_business, p_item, member_id, (hoy + d + time '12:00') at time zone tz) then a := d + 1; else z := d; end if; end loop; dias := case when a = 0 and not exists (select 1 from licenses l where l.business_id = p_business and l.member_id = dias_que_atiende.member_id and l.status <> 'withdrawn' and (l.status = 'valid' or l.verified_at is not null)) then -1 else a end; return next; end loop; end") falla(G, MA, 0, "dias_que_atiende ya no pregunta a puede_atender por el día de la cita, o deja sin mirar a un negocio con licenciados");
  const ci = lee("citas"), cs = lee("citas-salud"), cp = lee("citas-pro"), cf = lee("citas-flujo"), cn = lee("citas-negocio");
  if (!ci.includes('CON_LICENCIA = ["NEG-SALUD", "NEG-PRO"]') || !ci.includes("from dias_que_atiende($1, $2::bigint, $3)`, [x.id, svc, DIAS + 1])") || !ci.includes("lic: lic?.size ? lic.get(m.id) ?? -1 : null,")) falla(G, `${LB}citas.ts`, 0, "gente() ya no trae hasta qué día puede atender cada persona");
  if (!trozo(ci, "function rangos(", "export type Hueco").slice(0, 260).includes("if (p.lic != null && i >= p.lic) return [];")) falla(G, `${LB}citas.ts`, 0, "rangos() da horas a quien ese día ya no tiene su licencia");
  if (!cs.includes("const { G, sinLic } = quienToma(await gente(c, x, s.id), s.who, cat);") || !cs.includes("return { G: T.filter((p) => p.lic == null || p.lic > 0), sinLic:") || !cs.includes('const T = who.length && (cat === "NEG-PRO" || W.some((p) => p.lic == null || p.lic >= 0)) ? W : R;')) falla(G, `${LB}citas-salud.ts`, 0, "el motor de Doctores y Profesionales ofrece a quien no puede atender ese servicio");
  for (const [f, t] of [["citas-salud", trozo(cs, "export async function enviarCitaSalud(", "export async function avisar")], ["citas-pro", trozo(cp, "export async function enviarCitaPro(", "export async function avisar")]]) {
    const i = t.indexOf("const lic = porLicencia(P, i); if (lic) {"), j = t.indexOf("huecos(x, P.cand");
    if (i < 0 || j < i) falla(G, `${LB}${f}.ts`, 0, "al pedir la cita no se dice que ese día no hay quien atienda con licencia");
  }
  // Cada llamada a gente() de los motores que comparten estas dos categorías dice de qué servicio es.
  // La ficha y el panel miran todos los servicios de una vez: leen la agenda sin servicio y ponen la licencia servicio por servicio, con la misma cuenta.
  const sp = trozo(cs, "export async function tomanSP(", "export async function prepararSP(");
  if (!sp.includes("cross join lateral dias_que_atiende($1, i.id, 1) d") || !sp.includes("quienToma(G.map((p) => ({ ...p, lic: d ? d.get(p.id) ?? -1 : null })), who, cat)")) falla(G, `${LB}citas-salud.ts`, 0, "la ficha y el panel ofrecen un servicio sin mirar la licencia que ese servicio pide");
  for (const [f, t] of [["citas-flujo", cf], ["citas-negocio", cn], ["citas-salud", cs.replace(sp, sp.replace("const G = await gente(c, x), D =", ""))], ["citas-pro", cp]]) for (const m of t.matchAll(/\bgente\((?:c|pool|db\(\)), x(, [^)]*)?\)/g)) if (!m[1] || /^, null/.test(m[1])) falla(G, `${LB}${f}.ts`, 0, "gente() sin el servicio de la cita: no mira el permiso que ese trámite pide");
  if (!trozo(cf, "export async function sigueLibre(", "export type QueCliente").includes(">= p.lic) return SIN_LIC_ESE_DIA;")) falla(G, `${LB}citas-flujo.ts`, 0, "sigueLibre deja mover o pasar una cita a un día en que su licencia ya no vale");
  if (!['if (!o.mid || (o.det?.rubro !== "salud" && o.det?.rubro !== "pro")) return true;', "select puede_atender($1, $2::bigint, $3::uuid, o.scheduled_at) as ok from operations o"].every((x) => trozo(cf, "async function puedeAtenderla(", "export async function sigueLibre(").includes(x))) falla(G, `${LB}citas-flujo.ts`, 0, "puedeAtenderla ya no mira la licencia a la hora de la cita");
  if (!trozo(cf, "export async function citaPaso(", "export async function citaCambio(").includes("if (ok && !(await puedeAtenderla(c, o))) return no(") || !trozo(cf, 'if (que === "sinseguro") {', "status = 'confirmed'").includes("if (!(await puedeAtenderla(c, o))) return no(")) falla(G, `${LB}citas-flujo.ts`, 0, "se confirma una cita para un día en que quien la atiende ya no tiene su licencia");
  if (!/not licencia_vale\(l\.id\)[\s\S]{0,900}licencias_refrescar\(\$1\)/.test(sinComent(LI))) falla(G, LI, 0, "el barrido no rehace las marcas de la tarjeta al pasar la fecha");
}
