// 9al-7 (BQ, CA; plan docs/diseno/plan/alcohol.md §7.1, §7.2, §7.6) · Fragmento del guardián alcoholPanelYAdmin: el panel del negocio y el Super Admin
// conectados al alcohol, en lo que toca permisos, dinero o datos personales. Lo integra Fable en guardianes/run.mjs (encargo 9al-9); mientras tanto corre
// solo: «node guardianes/fragmentos/alcohol-admin.mjs» (sale 1 con las líneas «[alcoholPanelYAdmin] …», el mismo formato de run.mjs).
// Al revés: pruebas/alreves/alrevesAlcoholAdmin.cjs. Integrar: dentro del guardián, `alcoholAdmin({ readFileSync, existsSync, falla, ultimaFn, sinComent })`.
//
// Afirma:
// (1) Paso doble: alcohol_confirmaciones (0444) la confirma OTRA persona del equipo activa, dentro de 72 h, sin cambiar lo propuesto, y nada se borra.
//     La acción de confirmar (licAlcConfirmar, alcCatalogoConfirmar) marca la confirmación con quien confirma ANTES de verificar la licencia o de escribir
//     la regla o la zona, y pasa su propio id (staff: s.id). verificarLicenciaAlcohol solo se llama desde licAlcConfirmar.
// (2) La cola general (decidirLicencia) y la ficha 360 (licencia) NO deciden una licencia de licor: leen k.alcohol y se niegan antes de escribir licenses.
// (3) El mostrador: operations_alcohol_mostrador (su última definición) no deja pasar a «picked_up»/«delivered» un pedido con alcohol para recoger sin
//     alcohol_revision_ok, y su disparador sigue en operations (before update of stage). pedidoPaso solo traduce su hint (sin_revision) a palabras.
// (4) Solo inserción: alcohol_casos y alcohol_bloqueos con su disparador *_inmutable; alcohol_bloqueos_antes exige equipo activo, que no sea su negocio
//     (es_su_negocio) ni uno mismo.
// (5) El panel: cada acción de app/panel/acciones-alcohol.ts entra con su parte (entrar(id, "page"|"cat"|"ord")) antes de leer o escribir; clasificar un
//     artículo exige licenciaAlcoholVigente; la revisión del mostrador pasa por revisarId con quien = "equipo" y no escribe nada más (ni auditoría ni
//     inserción: las fechas de la identificación no salen de revisarId).
// (6) F4: alcohol_comision_pct y alcohol_servicio nacen con editable = false (solo una migración aprobada las cambia).
export const NOMBRE = "alcoholPanelYAdmin";

/* El cuerpo de `export async function nombre(` hasta la siguiente función exportada (o el final). */
const cuerpoDe = (txt, nombre) => {
  const i = txt.indexOf(`export async function ${nombre}(`);
  if (i < 0) return "";
  const j = txt.indexOf("\nexport ", i + 10);
  return txt.slice(i, j < 0 ? txt.length : j);
};

export function alcoholAdmin({ readFileSync, existsSync, falla, ultimaFn, sinComent }) {
  const G = NOMBRE, M = "packages/db/migrations/0444_alcohol_avisos_colas.sql";
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración de colas y avisos del alcohol (0444)");
  const mig = readFileSync(M, "utf8");
  // ── (1) Paso doble ──
  const conf = ultimaFn("alcohol_confirmaciones_antes");
  if (!/if cuenta_que_queda\(new\.decided_by\) = cuenta_que_queda\(old\.proposed_by\) then raise exception/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: la confirma OTRA persona (cuenta_que_queda de las dos: ni la misma cuenta ni una fusionada)");
  if (!/old\.proposed_at < now\(\) - interval '72 hours'/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: se confirma dentro de 72 horas");
  if (!/m\.user_id = new\.decided_by and m\.status = 'active'/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: la confirma una persona del equipo activa");
  if (!/new\.payload <> old\.payload/.test(conf) || !/if old\.status <> 'open' then raise/.test(conf)) falla(G, M, 0, "(paso doble) alcohol_confirmaciones_antes: lo propuesto no cambia y se decide una sola vez");
  if (!/if tg_op = 'DELETE' then raise exception/.test(conf) || !/create trigger alcohol_confirmaciones_antes before insert or update or delete on alcohol_confirmaciones/.test(mig))
    falla(G, M, 0, "(paso doble) alcohol_confirmaciones: nada se borra (disparador before insert or update or delete)");
  const AA = "apps/web/app/admin/acciones-alcohol.ts";
  const aa = existsSync(AA) ? sinComent(AA) : "";
  const MARCA = "update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint";
  const lc = cuerpoDe(aa, "licAlcConfirmar"), cc = cuerpoDe(aa, "alcCatalogoConfirmar");
  const antes = (b, re) => { const i = b.indexOf(MARCA), m = re.exec(b); return i >= 0 && m && i < m.index; };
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
  if (!/new\.alcohol and new\.mode = 'pickup' and new\.stage in \('picked_up', 'delivered'\)/.test(mo) || !/alcohol_revision_ok\(new\.id, null\) is null then\s+raise exception/.test(mo))
    falla(G, M, 0, "(mostrador) operations_alcohol_mostrador: un pedido con alcohol para recoger no se entrega sin una revisión en regla (alcohol_revision_ok)");
  if (!/create trigger operations_alcohol_mostrador before update of stage on operations for each row execute function operations_alcohol_mostrador\(\);/.test(mig))
    falla(G, M, 0, "(mostrador) el disparador operations_alcohol_mostrador sigue en operations (before update of stage)");
  const PP = "apps/web/app/panel/acciones-pedidos.ts", pp = existsSync(PP) ? cuerpoDe(sinComent(PP), "pedidoPaso") : "";
  if (!/\.catch\(\(e: unknown\) => \{ if \(\(e as \{ hint\?: string \}\)\?\.hint === "sin_revision"\) return null; throw e; \}\)/.test(pp))
    falla(G, PP, 0, "(mostrador) pedidoPaso solo traduce el hint sin_revision; cualquier otro error sigue su camino");
  // ── (4) Solo inserción y quién pausa ──
  for (const t of ["alcohol_casos", "alcohol_bloqueos"])
    if (!new RegExp(`create trigger ${t}_inmutable before update or delete on ${t} for each row execute function reparto_solo_insercion\\(\\);`).test(mig)) falla(G, M, 0, `(solo inserción) ${t} no se cambia ni se borra (${t}_inmutable)`);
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
  const rv = cuerpoDe(pa, "alcRevisar");
  if (!/await revisarId\(a\.yo\.id, "equipo", op, e\)/.test(rv) || /auditar\(|insert into|update /.test(rv))
    falla(G, PA, 0, "(panel) alcRevisar pasa por revisarId como «equipo» y no escribe nada más: las fechas de la identificación no salen de revisarId");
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
  alcoholAdmin({ readFileSync: fs.readFileSync, existsSync: fs.existsSync, falla, ultimaFn, sinComent });
  if (fallos.length) { console.error(`\n✗ ${fallos.length} fallo(s) de guardianes:\n` + fallos.map((x) => "  " + x).join("\n") + "\n"); process.exit(1); }
  console.log(`✓ guardianes: ${NOMBRE} (fragmento del panel y el Super Admin) — sin fallos`);
}
