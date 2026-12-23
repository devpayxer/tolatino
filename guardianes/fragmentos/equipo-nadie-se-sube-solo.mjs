// 23 dic (Equipo E-2, docs/diseno/plan/carril-equipo.md) · Guardián equipoNadieSeSubeSolo. «Qué puede hacer»: dar permisos es en sí un permiso, así que nace con su guardián (regla 6).
//   (1) la lista de partes es cerrada y sin «all»; Cobros y Equipo van aparte y ningún puesto los trae;
//   (2) lib/equipo-permisos.ts: quien actúa se lee de equipo_hoy dentro de la transacción y con el candado del equipo; no toca lo suyo, ni al dueño, ni a quien tiene una parte que a él
//       le falta, ni da una que no tiene; y al dueño no se le escribe ninguna;
//   (3) acciones-equipo.ts: todo pide «team»; cada cambio sobre otra persona pasa por puedeTocar en su transacción; invitar, por puedeInvitar; y queda el antes y el después;
//   (4) al aceptar una invitación se vuelve a mirar si quien invitó puede dar esas partes hoy.
// Al revés: pruebas/alreves/alrevesEquipoNadieSeSube.cjs. Lo que pasa de verdad: pruebas/e2e/equipo-que-puede-hacer.cjs.
const G = "equipoNadieSeSubeSolo";
export const NOMBRE = G;
const P = "apps/web/lib/equipo-partes.ts", R = "apps/web/lib/equipo-permisos.ts", A = "apps/web/app/panel/acciones-equipo.ts", I = "apps/web/lib/equipo-invitacion.ts";
const u = (t) => t.replace(/\s+/g, " ");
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
  // (2)
  const fn = (t, ini) => { const k = t.indexOf(ini); if (k < 0) return ""; const z = t.indexOf(" async function ", k + ini.length); return t.slice(k, z < 0 ? undefined : z); };
  const tocar = fn(r, "export async function puedeTocar("), invitar = fn(r, "export async function puedeInvitar("), mias = fn(r, "async function mias("), poner = fn(r, "export async function ponerPartes("), acep = fn(r, "export async function partesAlAceptar(");
  pide(r, R, [["if (!Array.isArray(x) || x.length > 20 || !x.every(esParte)) return null;", "las partes que llegan se miran contra la lista; una desconocida se rechaza"],
    ['const cabe = (yo: readonly string[], x: readonly string[]) => yo.includes("all") || x.every((k) => yo.includes(k));', "solo da lo que él tiene (cabe)"]]);
  pide(mias, R, [["for update", "la fila de quien actúa se bloquea"], ["select partes from equipo_hoy where business_id = $1 and user_id = $2::uuid", "lo que tiene quien actúa sale de equipo_hoy, en la transacción"],
    ['return p && (p.includes("all") || p.includes("team")) ? p : null;', "solo maneja el equipo quien tiene «team» o todo"]]);
  pide(tocar, R, [["await candadoEquipo(c, a.negocio.id);", "dos cambios a la vez van uno detrás del otro"], ["if (!m || !estado.includes(m.status)) return no(", "la persona sigue en el momento que se espera (activa, invitada, pide unirse)"], ["if (!yo) return no(", "quien ya no maneja el equipo no toca a nadie"],
    [/where id = \$1::uuid and business_id = \$2 for update/, "la otra persona es de este negocio y su fila se bloquea"], ['if (m.kind === "owner") return no(', "al dueño nadie le cambia el acceso"],
    ["if (m.user_id === a.yo.id) return no(", "nadie cambia lo suyo"], ["if (!cabe(yo, m.partes)) return no(", "no toca a quien tiene una parte que a él le falta"], ["if (partes && !cabe(yo, partes)) return no(", "no da una parte que no tiene"]]);
  pide(invitar, R, [["return !yo ? SIN : cabe(yo, partes) ? null :", "al invitar tampoco da una parte que no tiene"]]);
  pide(poner, R, [["where id = $1::uuid and kind <> 'owner'", "al dueño no se le escriben partes"], ["invited_by = case when status = 'invited' then coalesce($4::uuid, invited_by) else invited_by end", "quien cambia las partes de una invitación queda como quien las dio"]]);
  pide(acep, R, [["await mias(c, m.negocio, m.invito, false)", "al aceptar se mira lo que tiene hoy quien invitó"], ["yo && m.partes.every(esParte) && cabe(yo, m.partes) ? m.partes : []", "si quien invitó ya no las puede dar, entra sin partes"],
    ["if (!quedan.length) await ponerPartes(c, miembro, [], false);", "y se quitan de la fila"]]);
  // (3)
  pide(a, A, [['accesoPanel(id, "team") : null;', "las acciones de Equipo piden «team»"]]);
  const accion = (n) => { const k = a.indexOf(`export async function ${n}(`); if (k < 0) return ""; const z = a.indexOf("export async function ", k + 30); return a.slice(k, z < 0 ? undefined : z); };
  for (const [n, e] of [["equipoReenviar", ', undefined, ["invited"]'], ["equipoCancelar", ', undefined, ["invited"]'], ["equipoResponder", ', undefined, ["requested"]'], ["equipoMostrar", ""], ["equipoQuitar", ""]]) if (!accion(n).includes(`exige(await puedeTocar(c, a, m.id${e}));`)) falla(G, A, 0, `${n}: pasa por puedeTocar en su transacción`);
  if (!/if \(!propio\) exige\(await puedeTocar\(c, a, m\.id\)\);/.test(accion("equipoGuardar"))) falla(G, A, 0, "equipoGuardar: pasa por puedeTocar, salvo el dueño con su propio perfil");
  if (!/const falta = await puedeInvitar\(c, a, partes\); if \(falta\) throw new NoToca\(falta\);/.test(accion("equipoInvitar"))) falla(G, A, 0, "equipoInvitar: pasa por puedeInvitar en su transacción");
  pide(accion("equipoPermisos"), A, [['exige(await puedeTocar(c, a, mid, partes, ["active", "invited"]));', "equipoPermisos: pasa por puedeTocar con las partes que da"], ['"panel.equipo_permisos", m.id, { antes, partes }', "equipoPermisos: queda el antes y el después"], ["avisarPersonaEquipo(mid,", "equipoPermisos: la persona se entera"]]);
  if (a.replace(/invite_sends, panel_access, panel_said_at, sort\)/, "").replace(/panel_access = '\{\}'/g, "").includes("panel_access")) falla(G, A, 0, "las partes se escriben con ponerPartes (aquí, solo al crear la invitación, o vacías al quitar a alguien)");
  // (4)
  pide(i, I, [["await partesAlAceptar(c, m.id)", "aceptar la invitación pasa por partesAlAceptar"], [/if \(bid\) await candadoEquipo\(c, bid\);[\s\S]*for update of m/, "aceptar toma el candado del equipo antes que la fila"]]);
}
