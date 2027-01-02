// 23 dic (Equipo E-2, docs/diseno/plan/carril-equipo.md) · Guardián equipoNadieSeSubeSolo. «Qué puede hacer»: dar permisos es en sí un permiso, así que nace con su guardián (regla 6).
//   (1) la lista de partes es cerrada y sin «all»; Cobros y Equipo van aparte y ningún puesto los trae; «Clientes» (1524) tampoco la trae ninguno, se da donde existe y «Hoy y pedidos» no la incluye;
//   (2) lib/equipo-permisos.ts: quien actúa se lee de equipo_hoy dentro de la transacción y con el candado del equipo; no toca lo suyo, ni al dueño, ni a quien tiene una parte que a él
//       le falta, ni da una que no tiene; y al dueño no se le escribe ninguna;
//   (3) acciones-equipo.ts: todo pide «team»; cada cambio sobre otra persona pasa por puedeTocar en su transacción; invitar, por puedeInvitar; y queda el antes y el después;
//   (4) al aceptar una invitación se vuelve a mirar si quien invitó puede dar esas partes hoy.
// Al revés: pruebas/alreves/alrevesEquipoNadieSeSube.cjs. Lo que pasa de verdad: pruebas/e2e/equipo-que-puede-hacer.cjs.
//   (5) la cuenta del banco la conecta y la cambia solo el dueño, y solo él ve quién cambió qué (JT);
//   (8) al cambiar de categoría o de especialidad a una donde «Profesional» no se da, quien lo tenía lo pierde en ese momento;
//   (6) al cambiar el dueño por cualquier camino, las invitaciones mueren y las partes de los demás quedan vacías (S-71, 1246).
import { readdirSync, readFileSync } from "node:fs";
const G = "equipoNadieSeSubeSolo";
export const NOMBRE = G;
const P = "apps/web/lib/equipo-partes.ts", R = "apps/web/lib/equipo-permisos.ts", A = "apps/web/app/panel/acciones-equipo.ts", I = "apps/web/lib/equipo-invitacion.ts";
const u = (t) => t.replace(/\s+/g, " ");
const archivosTs = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.name === "node_modules" || x.name.startsWith(".") ? [] : x.isDirectory() ? archivosTs(`${d}/${x.name}`) : /\.tsx?$/.test(x.name) ? [`${d}/${x.name}`] : []));
export function equipoNadieSeSubeSolo({ existsSync, falla, sinComent }) {
  for (const f of [P, R, A, I]) if (!existsSync(f)) return falla(G, f, 0, "no existe");
  const p = u(sinComent(P)), r = u(sinComent(R)), a = u(sinComent(A)), i = u(sinComent(I));
  const pide = (t, f, L) => { for (const [x, m] of L) if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, m); };
  // (1)
  const tipo = /export type Parte = ([^;]+);/.exec(p)?.[1] ?? "";
  if (!tipo || /"all"/.test(tipo) || /\{ k: "all"/.test(p)) falla(G, P, 0, "la lista de partes es cerrada y no trae «all»");
  for (const k of ["pay", "team"]) {
    if (!new RegExp(`\\{ k: "${k}",[^{}]*aparte: true \\}`).test(p)) falla(G, P, 0, `«${k}» va aparte, con su aviso`);
    for (const m of p.matchAll(/partes: (?:n\.dlv \? )?\[[^\]]*\](?: : \[[^\]]*\])?/g)) if (m[0].includes(`"${k}"`)) falla(G, P, 0, `ningún puesto trae «${k}»: se da aparte`);
  }
  for (const m of p.matchAll(/partes: (?:[\w.()"-]+ \? )?\[[^\]]*\](?: : \[[^\]]*\])?/g)) if (m[0].includes('"cli"')) falla(G, P, 0, "ningún puesto trae «cli»: se da a mano");
  pide(p, P, [['(k !== "cli" || n.cli)', "«Clientes» se ofrece solo donde existe"], ['export const cubre = (yo: readonly string[], k: string) => yo.includes("all") || yo.includes(k) || (k === "own" && yo.includes("ord"));', "«Hoy y pedidos» incluye solo «Mis citas»: «Clientes» la da quien la tiene"]]);
  pide(u(sinComent("apps/web/app/panel/EquipoPartes.tsx")), "apps/web/app/panel/EquipoPartes.tsx", [["cli: c.d.hayClientes,", "«Clientes» se ofrece solo donde existe"]]);
  pide(u(sinComent("apps/web/lib/panel.ts")), "apps/web/lib/panel.ts", [["hayClientes: eq && b.cat === \"NEG-FOOD\" && (await db().query<{ si: boolean }>(`select flag_en_ciudad('comida.clientes', $1) as si`, [b.city])).rows[0]?.si === true,", "«Clientes» se ofrece solo en Comida y con su interruptor"]]);
  // (2)
  const fn = (t, ini) => { const k = t.indexOf(ini); if (k < 0) return ""; const z = t.indexOf(" async function ", k + ini.length); return t.slice(k, z < 0 ? undefined : z); };
  const tocar = fn(r, "export async function puedeTocar("), invitar = fn(r, "export async function puedeInvitar("), mias = fn(r, "async function mias("), poner = fn(r, "export async function ponerPartes("), acep = fn(r, "export async function partesAlAceptar(");
  pide(r, R, [["if (!Array.isArray(x) || x.length > 20 || !x.every(esParte)) return null;", "las partes que llegan se miran contra la lista; una desconocida se rechaza"],
    ['const cabe = (yo: readonly string[], x: readonly string[]) => x.every((k) => cubre(yo, k));', "solo da lo que él tiene (cabe)"]]);
  pide(mias, R, [["for update", "la fila de quien actúa se bloquea"], ["select partes from equipo_hoy where business_id = $1 and user_id = $2::uuid", "lo que tiene quien actúa sale de equipo_hoy, en la transacción"],
    ['return p && (p.includes("all") || p.includes("team")) ? p : null;', "solo maneja el equipo quien tiene «team» o todo"]]);
  pide(tocar, R, [["await candadoEquipo(c, a.negocio.id);", "dos cambios a la vez van uno detrás del otro"], ["if (!m || !estado.includes(m.status)) return no(", "la persona sigue en el momento que se espera (activa, invitada, pide unirse)"], ["if (!yo) return no(", "quien ya no maneja el equipo no toca a nadie"],
    [/where id = \$1::uuid and business_id = \$2 for update/, "la otra persona es de este negocio y su fila se bloquea"], ["leaving is not null as saliendo", "se lee si la persona ya está saliendo"], ["if (m.saliendo) return no(", "a quien está saliendo no se le toca nada: no recupera el acceso"], ['if (m.kind === "owner") return no(', "al dueño nadie le cambia el acceso"],
    ["if (m.user_id === a.yo.id) return no(", "nadie cambia lo suyo"], ["if (!cabe(yo, m.partes)) return no(", "no toca a quien tiene una parte que a él le falta"], ["if (partes && !cabe(yo, partes)) return no(", "no da una parte que no tiene"]]);
  pide(r, R, [["select category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', city_id) as si from businesses where id = $1", "«Clientes» existe solo en Comida y con su interruptor"], ['return partes.length && !partes.includes("cli") && antes.includes("cli") && !(await hayClientes(c, negocio)) ?', "guardar otros permisos no borra «Clientes»"]]);
  pide(tocar, R, [['if (partes?.includes("cli") && !m.partes.includes("cli") && !(await hayClientes(c, a.negocio.id))) return {', "«Clientes» no se da donde no existe"]]);
  pide(invitar, R, [['partes.includes("cli") && !(await hayClientes(c, a.negocio.id))) return SIN_CLIENTES;', "al invitar, «Clientes» no se da donde no existe"]]);
  pide(invitar, R, [["return !yo ? SIN : cabe(yo, partes) ? null :", "al invitar tampoco da una parte que no tiene"]]);
  pide(poner, R, [["where id = $1::uuid and kind <> 'owner'", "al dueño no se le escriben partes"], ["invited_by = case when status = 'invited' then coalesce($4::uuid, invited_by) else invited_by end", "quien cambia las partes de una invitación queda como quien las dio"]]);
  pide(acep, R, [["await mias(c, m.negocio, m.invito, false)", "al aceptar se mira lo que tiene hoy quien invitó"], ["yo && m.partes.every(esParte) && cabe(yo, m.partes) ? m.partes : []", "si quien invitó ya no las puede dar, entra sin partes"],
    ["if (!quedan.length) await ponerPartes(c, miembro, [], false);", "y se quitan de la fila"]]);
  // (3)
  pide(a, A, [['accesoPanel(id, "team") : null;', "las acciones de Equipo piden «team»"]]);
  const accion = (n) => { const k = a.indexOf(`export async function ${n}(`); if (k < 0) return ""; const z = a.indexOf("export async function ", k + 30); return a.slice(k, z < 0 ? undefined : z); };
  for (const [n, e] of [["equipoReenviar", ', undefined, ["invited"]'], ["equipoCancelar", ', undefined, ["invited"]'], ["equipoResponder", ', undefined, ["requested"]'], ["equipoMostrar", ""], ["equipoQuitar", ""]]) if (!accion(n).includes(`exige(await puedeTocar(c, a, m.id${e}));`)) falla(G, A, 0, `${n}: pasa por puedeTocar en su transacción`);
  if (!["empezarSalida(c, m.id, a.yo.id);", 'retirar(c, a, m.id, "owner");'].every((x) => accion("equipoQuitar").includes(`exige(await puedeTocar(c, a, m.id)); await ${x}`))) falla(G, A, 0, "equipoQuitar: pasa por puedeTocar en su transacción, elija o no qué pasa con las citas");
  if (!/if \(!propio\) exige\(await puedeTocar\(c, a, m\.id\)\);/.test(accion("equipoGuardar"))) falla(G, A, 0, "equipoGuardar: pasa por puedeTocar, salvo el dueño con su propio perfil");
  if (!/const falta = await puedeInvitar\(c, a, partes\); if \(falta\) throw new NoToca\(falta\);/.test(accion("equipoInvitar"))) falla(G, A, 0, "equipoInvitar: pasa por puedeInvitar en su transacción");
  pide(accion("equipoPermisos"), A, [['exige(await puedeTocar(c, a, mid, partes, ["active", "invited"]));', "equipoPermisos: pasa por puedeTocar con las partes que da"], ['"panel.equipo_permisos", m.id, { antes, partes }', "equipoPermisos: queda el antes y el después"], ["avisarPersonaEquipo(mid,", "equipoPermisos: la persona se entera"]]);
  if (a.replace(/invite_sends, panel_access, panel_said_at, sort\)/, "").replace(/panel_access = '\{\}'/g, "").includes("panel_access")) falla(G, A, 0, "las partes se escriben con ponerPartes (aquí, solo al crear la invitación, o vacías al quitar a alguien)");
  // (4)
  pide(i, I, [["await partesAlAceptar(c, m.id)", "aceptar la invitación pasa por partesAlAceptar"], [/if \(bid\) await candadoEquipo\(c, bid\);[\s\S]*for update of m/, "aceptar toma el candado del equipo antes que la fila"]]);
  // (5) JT · la cuenta del banco, solo el dueño
  const K = "apps/web/app/panel/acciones-cobros.ts", k = existsSync(K) ? u(sinComent(K)) : "";
  // Con la 1147 la regla es más estricta (esElDueno: la persona dueña, no solo el puesto) y va antes de tocar Stripe, en las tres.
  for (const [n, antes] of [["cobrosConectar", "pasarela.modo()"], ["cobrosStripe", "gastarCodigoBanco("], ["cobrosBancoCodigo", "pedirCodigoBanco("]]) {
    const t = fn(k, `export async function ${n}(`), i = t.indexOf("if (!(await esElDueno(a))) return { ok: false, mensaje: SOLO_DUENO };"), j = t.indexOf(antes);
    if (!(t.includes("const a = await entrar(id); if (!a) return SIN_ACCESO;") && i > 0 && j > i)) falla(G, K, 0, `${n}: la cuenta del banco la toca solo el dueño`);
  }
  const pag = u(sinComent("apps/web/app/panel/[id]/[[...r]]/page.tsx"));
  if (!/if \(acc\.kind === "owner" && [^{]*\) \{[^}]*cambiosDePartes\(acc\.negocio\.id,/.test(pag)) falla(G, "apps/web/app/panel/[id]/[[...r]]/page.tsx", 0, "quién cambió qué lo ve solo el dueño");
  if (!accion("equipoEnlace").includes('exige(await puedeTocar(c, a, m?.id ?? "", undefined, ["invited"]));')) falla(G, A, 0, "equipoEnlace: pasa por puedeTocar en su transacción");
  // (6) S-71 · al cambiar el dueño por cualquier camino, en la base (la última definición manda)
  const migs = readdirSync("packages/db/migrations").filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(`packages/db/migrations/${f}`, "utf8")).filter((t) => t.includes("equipo_cambio_de_dueno")), M = "packages/db/migrations/1246_equipo_cambio_de_dueno.sql";
  const ult = u((migs.filter((t) => /create or replace function equipo_cambio_de_dueno\(/.test(t)).at(-1) ?? "").replace(/--.*$/gm, "")), cuerpo = /function equipo_cambio_de_dueno\(\)([\s\S]*?)end \$\$;/.exec(ult)?.[1] ?? "", todo = u(migs.join("\n").replace(/--.*$/gm, ""));
  const inv = cuerpo.search(/set status = 'removed'[^;]*invite_code = null[^;]*status = 'invited'/), par = cuerpo.search(/set panel_access = '\{\}', panel_said_at = null, partes_antes = v\.antes/);
  if (inv < 0) falla(G, M, 0, "al cambiar el dueño se cancelan las invitaciones sin aceptar");
  if (par < 0) falla(G, M, 0, "al cambiar el dueño quedan vacías las partes de los demás");
  if (inv >= 0 && par >= 0 && inv > par) falla(G, M, 0, "primero las invitaciones: la que se acepta en ese instante cae en el paso siguiente");
  if (!/insert into audit_entries/.test(cuerpo)) falla(G, M, 0, "el cambio de dueño deja en la auditoría lo que abría cada quien");
  if (!/after update of owner_user_id on businesses for each row when \(new\.owner_user_id is not null and new\.owner_user_id is distinct from old\.owner_user_id\) execute function equipo_cambio_de_dueno\(\)/.test(todo) || (todo.match(/drop trigger if exists businesses_cambio_de_dueno/g) ?? []).length !== (todo.match(/create trigger businesses_cambio_de_dueno/g) ?? []).length) falla(G, M, 0, "el disparador del cambio de dueño está puesto");
  const nc = u(sinComent("apps/web/lib/negocio-cambios.ts")), qc = u(sinComent("apps/web/app/admin/acciones-colas.ts"));
  if ((nc.match(/hashtext\('cita:' \|\| \$1\)\)`, \[(?:x\.)?id\]\);(?: for \(const id of \[x\.queda, x\.dup\]\.sort\(\)\))? await candadoEquipo\(c, (?:x\.)?id\); await tomarTraspasos\(c, /g) ?? []).length !== 2) falla(G, "apps/web/lib/negocio-cambios.ts", 0, "transferir y unir toman el candado del equipo antes que las filas");
  if (!/hashtext\('cita:' \|\| \$1\)\)`, \[q\.business_id\]\); await \(await import\("@\/lib\/equipo-permisos"\)\)\.candadoEquipo\(c, q\.business_id!?\); if \(aprobar && q\.business_id\) await NC\.tomarTraspasos\(/.test(qc)) falla(G, "apps/web/app/admin/acciones-colas.ts", 0, "aprobar un reclamo toma el candado del equipo antes que las filas");
  // Los caminos que cambian el dueño son esos tres: uno nuevo se suma aquí, con su candado.
  const caminos = archivosTs("apps/web").flatMap((f) => { const t = sinComent(f); return Array((t.match(/(?<!function )\bponerDueno\(/g) ?? []).length + (t.match(/update businesses set (?:(?!where)[\s\S]){0,400}?\bowner_user_id = /g) ?? []).length).fill(f.replace("apps/web/", "")); }).sort().join();
  if (caminos !== "app/admin/acciones-colas.ts,lib/negocio-cambios.ts,lib/negocio-cambios.ts,lib/negocio-cambios.ts") falla(G, "apps/web/lib/negocio-cambios.ts", 0, `cambia el dueño por otro camino, sin el candado del equipo (${caminos})`);
  // (7) JT · «Profesional» espera en Doctores, abogados y Niños, al dar partes y al invitar
  if (!u(sinComent("apps/web/lib/equipo-permisos.ts")).includes("const espera = partes ? await profesionalEspera(c, a.negocio.id, partes) : null; return espera ? { ok: false, mensaje: espera } : { ok: true, m };")) falla(G, "apps/web/lib/equipo-permisos.ts", 0, "«Profesional» espera donde el cliente es reservado, al dar partes");
  if (!u(sinComent("apps/web/lib/equipo-permisos.ts")).includes("if (quedan.length && (await profesionalEspera(c, m.negocio, quedan as Parte[]))) { await ponerPartes(c, miembro, [], false); return []; }")) falla(G, "apps/web/lib/equipo-permisos.ts", 0, "«Profesional» espera donde el cliente es reservado, al aceptar");
  for (const f of ["equipoReenviar", "equipoEnlace"]) if (!accion(f).includes("await sinEspera(c, a, hoy.partes);")) falla(G, A, 0, `«Profesional» espera donde el cliente es reservado, en ${f}`);
  if (!accion("equipoInvitar").includes("const espera = await profesionalEspera(c, a.negocio.id, partes); if (espera) throw new NoToca(espera);")) falla(G, A, 0, "«Profesional» espera donde el cliente es reservado, al invitar");
  // (8) JT · El negocio pasa a una categoría o especialidad donde no se da: quien lo tenía lo pierde en ese momento, con aviso al dueño
  // «Ver motivo y nota del paciente» (pac): se suma a ord, nunca sola; solo en Doctores; y no se ofrece mientras la ficha de la cita no lo use.
  const ptes = u(sinComent("apps/web/lib/equipo-partes.ts")), perm = u(sinComent(R)), lista = /PACIENTE_LISTO: boolean = true/.test(ptes), usa = /leePaciente\(/.test(u(sinComent("apps/web/lib/citas-panel.ts")));
  if (!ptes.includes('partes.includes("ord") ? partes.filter((k) => k !== "own") : partes.filter((k) => k !== "pac")') || !ptes.includes('partes.includes("all") || (partes.includes("ord") && partes.includes("pac"))')) falla(G, "apps/web/lib/equipo-partes.ts", 0, "el motivo del paciente lo lee solo quien tiene «Hoy y pedidos» y además ese permiso");
  if (!ptes.includes('(k !== "pac" || (PACIENTE_LISTO && n.cat === CON_PACIENTE))') || !perm.includes('if (pac && b?.cat !== CON_PACIENTE) return {')) falla(G, R, 0, "el permiso del motivo del paciente se da fuera de Doctores");
  if (!ptes.includes('partes.every((k) => k === "ord" || k === "pac" || k === "dlv" || k === "evt" || k === "cli")')) falla(G, "apps/web/lib/equipo-partes.ts", 0, "sumar el permiso del motivo salta la espera de los clientes reservados");
  if (!/if \(b && b\.cat !== CON_PACIENTE\) await c\.query\(`with q as \(update business_members set panel_access = array_remove\(panel_access, 'pac'\)/.test(perm)) falla(G, R, 0, "al salir de Doctores el permiso del motivo queda guardado y vuelve encendido");
  if (lista !== usa) falla(G, "apps/web/lib/equipo-partes.ts", 0, "PACIENTE_LISTO va a la par de la ficha de la cita: se ofrece solo si lib/citas-panel.ts pregunta leePaciente");
  const qp = fn(u(sinComent(R)), "export async function quitarProfesional("), NC = "apps/web/lib/negocio-cambios.ts", AN = "apps/web/app/admin/acciones-negocios.ts", an = u(sinComent(AN));
  pide(qp, R, [["if (!b || !clienteReservado(b.cat, b.subs)) return [];", "al cambiar de categoría se mira si «Profesional» se puede dar ahí"], [/status in \('active', 'invited'\) and kind <> 'owner' order by business_members\.id for update`, \[negocio\]\)\)\.rows\.filter\(\(m\) => soloProfesional\(m\.partes\)\);/, "quien era Profesional, o lo traía en su invitación, pierde el puesto al cambiar de categoría"],
    [/for \(const m of L\) \{ await ponerPartes\(c, m\.id, \[\], false\); await c\.query\(`insert into audit_entries/, "perder Profesional queda vacío y en la auditoría"], [/if \(L\.length && b\.dueno\) avisos\.push\(\{ uid: b\.dueno, tpl: "biz_equipo_sin_puesto"/, "el dueño se entera de que tiene que elegir otro puesto"]]);
  if (!/export async function aplicarCategoria\([^)]*\): Promise<Aplicado> \{ await candados\(c, x\.id\); await candadoEquipo\(c, x\.id\);.*?update businesses set category_id = .*?avisos\.push\(\.\.\.\(await quitarProfesional\(c, x\.id\)\)\); return \{ ok: true, dentro: g\.dentro\.length, avisos,/.test(nc)) falla(G, NC, 0, "cambiar de categoría quita «Profesional» donde no se da, con el candado del equipo");
  if (!/set subcategory_ids = \$2::text\[\].*?avisos = await EP\.quitarProfesional\(c, b\.id\); return null; \}, E2\([^)]*\), false, null, \(c\) => EP\.candadoEquipo\(c, id\)\);/.test(an) || !/if \(vivas\) await candados\(c, id\); await primero\?\.\(c\); const b = await negocio\(c, e\.s, id\);/.test(an)) falla(G, AN, 0, "cambiar las especialidades quita «Profesional» donde no se da, con el candado del equipo");
  const CT = "apps/web/app/admin/acciones-catalogo.ts", ct = u(sinComent(CT)), tras = fn(u(sinComent(R)), "export async function quitarProfesionalTras<T>(");
  if (!/for \(const n of L\) await candadoEquipo\(c, n\.id\); const r = await aplicar\(\); for \(const n of L\) avisos\.push\(\.\.\.\(await quitarProfesional\(c, n\.id\)\)\);/.test(tras)) falla(G, R, 0, "fusionar o separar especialidades quita «Profesional», con el candado antes de tocar los negocios");
  for (const q of ["catalogo_fusionar", "catalogo_separar"]) if (!new RegExp(`quitarProfesionalTras\\(c, suyos, async \\(\\) => await conTipo\\([^;]*select ${q}\\(`).test(ct)) falla(G, CT, 0, `${q}: la especialidad cambia sin quitar «Profesional» donde ya no se da`);
  const escriben = archivosTs("apps/web").filter((f) => /set (?:category_id = [^`]*, )?subcategory_ids = /.test(u(sinComent(f)))).sort().join();
  if (escriben !== `${AN},${NC}`) falla(G, NC, 0, `la categoría o las especialidades de un negocio se cambian en otro sitio (${escriben}): ahí también hay que quitar «Profesional»`);
}
