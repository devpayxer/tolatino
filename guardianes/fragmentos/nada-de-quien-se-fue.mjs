// 24 dic (Equipo E-4, docs/diseno/plan/carril-equipo.md) · Guardián nadaDeQuienSeFue. El fallo real: quitar a alguien del equipo dejaba sus citas confirmadas a su nombre y nadie lo decía.
//   (1) en la base (1245): al pasar a «removed», venga de donde venga, sus citas vivas quedan por asignar, sus propuestas se cierran, sus conversaciones se sueltan y queda anotado; y una
//       cita viva no se pone a nombre de quien no está activo;
//   (2) equipoQuitar mira lo que tiene y pasa por resolver antes de quitar; primero el candado de las citas; quitar y salirse usan la misma «retirar»;
//   (3) resolverLoSuyo pide Hoy, y Cobros si hay dinero; con una devolución que no salió, la persona no se quita; lo cobrado por una silla se cancela siempre;
//   (4) sin decir quién la atiende no se confirma, no se acepta otra hora, no se «pasa» ni se propone hora;
//   (5) el aviso al cliente y la devolución salen de cita_relevos, en el barrido, y se reclaman antes de mandar;
//   (6) quien es dueño no puede salirse;
//   (4b) ni se marca, ni se manda estimado o total, ni se cierra sola como «sin marcar»; (3b) una devolución se da por hecha mirando el dinero; (8) su archivo de datos, sin avisos de ese negocio;
//   (7) el panel abierto de quien se fue se cierra en el momento.
//   (9) la marca de quien ya salió no cuenta (25 dic: salió la única persona marcada en un servicio y su trabajo empezado, con dinero retenido, no lo podía tomar ni cancelar nadie): quién hace un
//       servicio, en una cita que ya existe, son los marcados que están hoy; el dueño siempre la puede tomar y la puede cancelar, y al cancelarla se suelta lo aprobado.
// Al revés: pruebas/alreves/alrevesNadaDeQuienSeFue.cjs. Lo que pasa de verdad: pruebas/e2e/equipo-quitar.cjs.
const G = "nadaDeQuienSeFue";
export const NOMBRE = G;
const MIG = "packages/db/migrations/", L = "apps/web/lib/", S = `${L}equipo-salida.ts`, R = `${L}citas-relevo.ts`, N = `${L}citas-negocio.ts`, F = `${L}citas-flujo.ts`, B = `${L}barrido.ts`, A = "apps/web/app/panel/acciones-equipo.ts", V = `${L}panel-vivo.ts`, E = `${L}estimados.ts`, T = `${L}total-escrito.ts`, CS = `${L}citas-salidas.ts`, X = `${L}datos/exportar.ts`, W = "apps/web/app/panel/EnVivo.tsx";
const u = (t) => t.replace(/\s+/g, " ");
export function nadaDeQuienSeFue({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [S, R, N, F, B, A, E, T, CS, X]) if (!existsSync(f)) return falla(G, f, 0, "no existe");
  const pide = (t, f, lista) => { for (const [x, m] of lista) if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, m); };
  const fn = (t, ini) => { const k = t.indexOf(ini); if (k < 0) return ""; const z = t.slice(k + ini.length).search(/ (?:export |async function )/); return t.slice(k, z < 0 ? undefined : k + ini.length + z); };
  // (1)
  const migs = archivos.filter((f) => f.startsWith(MIG) && f.endsWith(".sql") && existsSync(f)).sort();
  const sql = (f) => u(readFileSync(f, "utf8").replace(/--[^\n]*/g, ""));
  const ultima = (re) => { let r = ["", ""]; for (const f of migs) { const t = sql(f), m = [...t.matchAll(re)].pop(); if (m) r = [f, t.slice(m.index, t.indexOf("$$;", m.index) + 3)]; } return r; };
  const [fs, so] = ultima(/create or replace function equipo_suelta_lo_suyo\(/g), [fv, vi] = ultima(/create or replace function citas_vivas_de\(/g), [fq, qu] = ultima(/create or replace function cita_con_quien_esta\(/g);
  if (!so || !vi || !qu) return falla(G, `${MIG}1245_quitar_sin_dejar_citas.sql`, 0, "faltan equipo_suelta_lo_suyo, citas_vivas_de o cita_con_quien_esta");
  pide(vi, fv, [["o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') not in ('done', 'noshow')", "viva = pendiente, con cambio propuesto o confirmada sin terminar"]]);
  pide(so, fs, [["set member_id = null", "la cita queda por asignar"], ["update change_proposals set status = 'declined'", "se cierran sus propuestas de hora"], ["insert into cita_relevos", "queda anotado (de ahí salen el aviso y la devolución)"],
    ["p.status in ('held', 'captured', 'partially_refunded')", "lo cobrado por la silla queda por devolver"], ["update chat_threads set assigned_user_id = null", "sus conversaciones se sueltan"]]);
  pide(qu, fq, [["m.id = new.member_id and m.business_id = new.business_id and m.status = 'active' for share", "una cita viva, solo con quien está activo en ese negocio"]]);
  const todo = migs.map(sql).join(" ");
  for (const [re, m] of [[/create trigger business_members_suelta after update of status on business_members for each row when \(new\.status = 'removed' and old\.status is distinct from 'removed'\) execute function equipo_suelta_lo_suyo\(\)/, "el disparador de quien sale del equipo"],
    [/create trigger operations_cita_quien before insert or update of member_id, status on operations for each row when \(new\.kind = 'appointment' and new\.member_id is not null and new\.status in \('pending', 'change_proposed', 'confirmed'\)\)/, "el disparador de la cita con quien está"]]) if (!re.test(todo)) falla(G, fs, 0, `falta ${m}`);
  for (const f of migs) if (f > `${MIG}1245_` && /drop trigger (?:if exists )?(?:business_members_suelta|operations_cita_quien)(?![\s\S]*create trigger (?:business_members_suelta|operations_cita_quien))/.test(sql(f))) falla(G, f, 0, "quita el disparador que suelta lo de quien se fue");
  // (7) su panel abierto se cierra en el momento
  if (!/create trigger business_members_panel_vivo after update of status, panel_access, panel_off_at, hidden_by_admin on business_members/.test(todo)) falla(G, fs, 0, "los paneles abiertos se enteran de que cambió el equipo");
  for (const f of [V, W]) if (!existsSync(f)) return falla(G, f, 0, "no existe");
  if (!u(sinComent(V)).includes('f(esParte(parte) ? parte : null)')) falla(G, V, 0, "el aviso «equipo» hace que cada panel vuelva a mirar su acceso");
  if (!/if \(ev === "cerrada"\) \{ morir\(\); refrescar\(T\.router\); return; \}/.test(u(sinComent(W)))) falla(G, W, 0, "al perder el acceso la pantalla se vuelve a pedir: no sigue enseñando lo del negocio");
  // (2)
  const a = u(sinComent(A)), q = fn(a, "export async function equipoQuitar("), sa = fn(a, "export async function equipoSalir("), re = fn(a, "async function resolver(");
  pide(q, A, [[/if \(t && t\.citas \+ t\.empezadas > 0\) \{ const q = await resolver\(/, "equipoQuitar: con citas a su nombre, primero se decide qué pasa con ellas"], [/await mirando\(a, async \(c\) => \{ exige\(await puedeTocar\(c, a, m\.id\)\); await retirar\(c, a, m\.id, "owner"\);/, "equipoQuitar: el candado de las citas va antes que la fila"], ['await retirar(c, a, m.id, "owner");', "equipoQuitar: sale por «retirar»"],
    [/if \(!x\) \{ let g; try \{ g = await mirando\(a, async \(c\) => \{ exige\(await puedeTocar\(c, a, m\.id\)\); await empezarSalida\(c, m\.id, a\.yo\.id\);/, "equipoQuitar sin elegir: queda saliendo, con su acceso cortado, y pasa por puedeTocar"]]);
  if (!/const LE_QUEDA = `\(exists \(select 1 from citas_vivas_de\(m\.id\)\) or exists \(select 1 from cita_relevos z where z\.de_member = m\.id and z\.devolver and z\.devuelta_at is null\) or exists \(select 1 from refund_dues d join operations o on o\.id = d\.operation_id where o\.member_id = m\.id and d\.status <> 'done'\)\)`;/.test(u(sinComent(S)))) falla(G, S, 0, "quien está saliendo no se va con una cita viva (también empezada o sin marcar) ni con una devolución sin salir");
  if (!u(sinComent(CS)).includes("(negocio_se_fue(o.business_id) or ${POR_ASIGNAR}) as ido`")) falla(G, CS, 0, "quien cancela una cita por asignar no pierde el depósito: quien la llevaba se fue");
  if (!/where m\.id = \$1::uuid and m\.kind <> 'owner' and m\.leaving is not null/.test(u(sinComent(S)))) falla(G, S, 0, "a quien es dueño no lo saca una baja a medias");
  if (!/kind = 'owner', panel_access = '\{all\}', leaving = null,[^`]*where business_id = \$1 and user_id = \$2 and status = 'active'`/.test(u(sinComent("apps/web/lib/negocio-cambios.ts")))) falla(G, "apps/web/lib/negocio-cambios.ts", 0, "quien estaba saliendo y pasa a ser dueño ya no está saliendo");
  if (!/set takes_bookings = false, panel_access = '\{\}', leaving = /.test(u(sinComent(S)))) falla(G, S, 0, "empezarSalida corta el acceso y las citas nuevas en ese toque");
  pide(re, A, [["exige(await puedeTocar(c, a, mid));", "resolver: pasa por puedeTocar antes de tocar una cita"], ['ord: !!(await accesoPanel(id, "ord")), pay: !!(await accesoPanel(id, "pay"))', "resolver: los permisos los dice el servidor"]]);
  // (6)
  pide(sa, A, [['if (a.kind === "owner") return no(', "equipoSalir: quien es dueño no puede salirse"], ["e.user_id = $2::uuid and e.kind <> 'owner'", "equipoSalir: solo su propia fila"], ['await retirar(c, a, m.id, "left");', "equipoSalir: sale por «retirar»"]]);
  // (3)
  const rs = fn(u(sinComent(S)), "export async function resolverLoSuyo(");
  pide(rs, S, [["if (!x.ord) return no(", "resolverLoSuyo pide Hoy y pedidos"], ["if (cancela.some((v) => v.dinero) && !x.pay) return no(", "resolverLoSuyo pide Cobros si hay que devolver"], ['x.que === "cancelar" || v.silla', "lo cobrado por la silla se cancela siempre"],
    [/r\.devolucion && fallo\(r\.devolucion\)\) return no\(/, "una devolución que no salió detiene la salida"], [/x\.que === "soltar" && L\.some\(\(v\) => v\.empezada\)\) return no\(/, "un trabajo empezado no queda sin nadie"]]);
  // (4)
  const f = u(sinComent(F)), n = u(sinComent(N)), rl = u(sinComent(R));
  pide(f, F, [["if (ok && (await porAsignar(c, o))) return SIN_QUIEN;", "no se confirma sin decir quién la atiende"], [/await porAsignar\(c, o\)\) return SIN_QUIEN; if \(o\.detail\)/, "no se acepta otra hora sin decir quién la atiende"]]);
  for (const k of ["pasarCita", "proponerHora"]) if (!fn(n, `export async function ${k}(`).includes("if (await porAsignar(c, o)) return ASIGNA;")) falla(G, N, 0, `${k}: la que está por asignar se asigna (citas-relevo)`);
  // (4b) y ningún paso: ni marcarla (un «No llegó» se queda el depósito), ni el estimado, ni el total por escrito; ni se cierra sola como «sin marcar»
  pide(f, F, [[/if \(o\.status !== "confirmed"\) return ya; if \(await porAsignar\(c, o\)\) return SIN_QUIEN;/, "ningún paso de la cita (Llegó, No llegó, en camino…) sin decir quién la atiende"]]);
  for (const [k, w] of [["mandarEstimado", E], ["pedirExtra", E], ["ajustarFinal", E], ["pasoPro", T], ["mandarTotal", T]]) if (!fn(u(sinComent(w)), `export async function ${k}(`).includes("if (await sinNadie(c, o.id)) return SIN_QUIEN;")) falla(G, w, 0, `${k}: sin nadie que la atienda no se sigue`);
  if (!/const SIN_MARCAR = `[^`]*and \$\{SIN_OTRO_DUENO\}/.test(u(sinComent(CS))) || !/const SIN_OTRO_DUENO = `[^`]*and not \$\{POR_ASIGNAR\}`;/.test(u(sinComent(CS)))) falla(G, CS, 0, "una cita por asignar no se cierra sola como «sin marcar» (se quedaría el depósito)");
  // (3b) la devolución que no salió no se olvida: se mira el dinero, no lo que dijo la cancelación, y la persona no se quita mientras tanto
  pide(fn(rl, "export async function cerrarDevueltas("), R, [["and not exists (select 1 from payments p where p.operation_id = o.id", "una devolución se da por hecha mirando el dinero"]]);
  if ((rl.match(/set devuelta_at = now\(\)/g) ?? []).length !== 1) falla(G, R, 0, "devuelta_at lo pone solo cerrarDevueltas");
  pide(q, A, [[/const debe = await sinDevolver\(a\.negocio\.id, m\.id\); if \(debe\) return no\(/, "equipoQuitar: con una devolución sin salir, la persona no se quita"]]);
  // (8) el archivo de sus datos no trae los avisos de un negocio que ya no puede ver
  if (!/notifications: " and aviso_vive\(member_id, tpl\)"/.test(u(sinComent(X)))) falla(G, X, 0, "el archivo de sus datos, sin los avisos de un negocio donde ya no está");
  // (5)
  pide(fn(rl, "export async function relevar("), R, [["await aQuien(c, o, true)", "relevar mira quién puede tomarla (servicio, licencia, hora libre)"], ["insert into cita_relevos", "relevar lo anota"]]);
  pide(fn(rl, "export async function barrerRelevos("), R, [[/update cita_relevos set avisado_at = now\(\) where operation_id = \$1::bigint and avisado_at is null[\s\S]*await AVISOS\.cliente\(/, "el aviso se reclama antes de mandarlo"], ["await cancelarCitaNegocio(x.negocio, x.numero,", "lo cobrado por la silla de quien se fue se cancela y se devuelve"], ["o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and o.scheduled_at", "un trabajo ya empezado se cancela solo y se devuelve: eso lo decide el negocio"]]);
  pide(u(sinComent(B)), B, [['["relevos", async () => (await import("./citas-relevo")).barrerRelevos()]', "el barrido manda los avisos y las devoluciones de quien se fue"]]);
  // (9)
  const PA = `${L}cita-por-asignar.ts`, CI = `${L}citas.ts`, FH = `${L}fuera-de-horario.ts`, pa = u(sinComent(PA)), ci = u(sinComent(CI)), le = fn(n, "export async function leerEquipo("), li = fn(n, "export function libresPara("), ca = fn(n, "export async function cancelarCitaNegocio("), sn = fn(n, "export async function salidasNegocio(");
  if (!pa.includes("export const MARCA_VIVA = `exists (select 1 from business_members eq where eq.id = s.member_id and eq.status = 'active')`;")) falla(G, PA, 0, "MARCA_VIVA: solo cuenta la marca de quien está hoy en el equipo");
  if (!pa.includes("export const MARCA_LIBRE = `exists (select 1 from business_members eq where eq.id = s.member_id and eq.status = 'active' and eq.leaving is null)`;")) falla(G, PA, 0, "MARCA_LIBRE: tampoco cuenta la marca de quien está saliendo");
  // Toda lectura de las marcas en estos archivos lleva MARCA_VIVA o MARCA_LIBRE, menos preguntar si esa persona concreta (ya mirada en el equipo) está marcada.
  for (const w of [N, CI, FH]) for (const [q0] of sinComent(w).matchAll(/`[^`]*\bstaff_services\b[^`]*`/g)) if (!/\$\{MARCA_(?:VIVA|LIBRE)\}/.test(q0)) falla(G, w, 0, "una lectura de quién hace un servicio cuenta la marca de quien ya salió");
  if (!/not exists \(select 1 from staff_services s where s\.item_id = \$1::bigint and \$\{MARCA_LIBRE\}\)/.test(fn(ci, "export async function haceServicio("))) falla(G, CI, 0, "haceServicio: sin nadie marcado de los que están hoy, lo hace cualquiera que recibe citas");
  pide(le, N, [["where ${MARCA_VIVA} and s.item_id", "leerEquipo: las marcas, solo de quien está hoy"], ['M.find((m) => m.kind === "owner" && m.si)', "leerEquipo trae al dueño aunque no reciba citas"]]);
  pide(li, N, [["return vale ? { no: null, L: [...q.L, D] } : q;", "el dueño siempre puede tomar un trabajo empezado que quedó sin nadie"], ['!q.fijo && o.det?.rubro !== "salud" && o.det?.rubro !== "pro"', "el dueño no toma lo cobrado por una silla ni lo que pide licencia"]]);
  pide(ca, N, [["sinTerminar(o) && (await porAsignar(c, o)) && (actorId === null || (await esDuenoHoy(c, negocio, actorId)))", "un trabajo empezado sin nadie lo cancela solo el dueño (o el sistema), y nunca uno terminado"],
    ["suelta = await retenidoTrabajo(c, o.id)", "al cancelarlo se cuenta lo retenido por el trabajo aprobado"], ['if (suelta || o.detail === "in"', "al cancelarlo se suelta en el momento lo retenido por el trabajo aprobado"]]);
  pide(sn, N, [["if (!sinTerminar(o) || !(await porAsignar(c, o))) return null;", "la pantalla ofrece cancelar un trabajo empezado solo si quedó sin nadie"], ["cancelar: { puede: soy, no: soy ? null : SOLO_DUENO, ...m }", "la pantalla se lo ofrece solo al dueño"]]);
}
