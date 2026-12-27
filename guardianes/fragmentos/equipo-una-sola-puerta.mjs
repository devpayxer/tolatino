// 23 dic (Equipo E-1, docs/diseno/plan/carril-equipo.md) · Guardián equipoUnaSolaPuerta. El fallo real: cada lectura del equipo escribía su propia condición y no todas decían lo
// mismo. Quién es del equipo hoy y con qué partes se dice UNA vez: la vista equipo_hoy y la función equipo_hoy_puede (1240).
//   (1) la vista: activa, con cuenta, con su acceso al panel puesto, de un negocio que no se unió a otro; la dueña, «all»; y equipo_hoy_puede sale de la vista;
//   (2) en la app nadie lee las partes ni el acceso (panel_access, panel_off_at) por su cuenta: solo quien los ESCRIBE o el Super Admin que los muestra;
//   (3) nadie pregunta «¿esta persona es del negocio?» a business_members, salvo donde importa ser de la casa y no abrir el panel (lista CASA, con su porqué);
//   (4) una función nueva de la base tampoco lee panel_access: usa equipo_hoy o equipo_hoy_puede (las de antes, en VIEJAS);
//   (5) quien reparte o da permiso usa la puerta: los sitios de USAN.
// Al revés: pruebas/alreves/alrevesEquipoUnaPuerta.cjs. Lo que pasa de verdad: pruebas/e2e/equipo-una-puerta.cjs.
const G = "equipoUnaSolaPuerta";
export const NOMBRE = G;
const L = "apps/web/lib/", A = "apps/web/app/", MIG = "packages/db/migrations/";
const ESCRIBEN = [`${L}negocio-cambios.ts`, `${A}admin/acciones-negocios.ts`, `${A}admin/acciones-colas.ts`, `${A}(app)/publica/acciones.ts`, `${A}panel/acciones-equipo.ts`, `${L}equipo-salida.ts`, `${L}admin-negocios.ts`,
  `${L}equipo-permisos.ts`]; // E-2 · la única que cambia las partes desde el panel; sus reglas las mira equipoNadieSeSubeSolo
// La puerta de un evento tiene su propia regla (portero o equipo): la lleva su carril.
const PUERTA = [`${L}puerta.ts`, `${A}api/puerta/vivo/route.ts`];
const CASA = {
  [`${L}comunidad.ts`]: "no te recomiendas a ti", [`${L}resenas.ts`]: "no reseñas lo tuyo", [`${L}toques.ts`]: "los toques de la casa no cuentan", [`${L}ficha.ts`]: "la visita de la casa no cuenta",
  [`${L}patrocinio-entrada.ts`]: "la entrada de la casa no cuenta", [`${L}datos/fusionar.ts`]: "a dónde va lo de una cuenta que se une", [`${L}negocio-se-fue.ts`]: "a quién se le dijo que se cerraba",
  [`${L}equipo-invitacion.ts`]: "ya está en el equipo", [`${L}seguridad-cita.ts`]: "quien va a esa visita pide ayuda aunque no abra el panel", [`${L}solicitudes.ts`]: "a nombre de quién queda el trabajo", [`${L}estimados.ts`]: "a nombre de quién queda el estimado",
  [`${L}equipo-permisos.ts`]: "bloquea la fila de quien actúa; lo que puede sale de equipo_hoy",
  [`${L}sillas.ts`]: "la silla rentada y su propia cuenta de cobro", [`${L}admin-usuarios.ts`]: "la ficha de una persona en el Super Admin",
};
const VIEJAS = ["0008_negocios", "0112_puerta", "0113_puerta_sin_conexion", "0163_panel_acceso_equipo", "0260_el_equipo_no_actua_sobre_su_negocio", "0292_links_y_ajustes_con_tope", "0319_puerta_flujo_completo", "0555_partes_vivas", "1240_equipo_hoy", "1353_equipo_hoy_con_cuenta_activa"];
const USAN = [
  [`${L}panel.ts`, /from equipo_hoy/g, 2, "entrar al panel y elegir negocio"], [`${L}mensajes.ts`, /equipo_hoy|equipo_hoy_puede\(|\.avisarHilo\(/g, 4, "a quién se avisa, la lista y a quién se le pasa una conversación"],
  [`${L}compa/conversacion.ts`, /\.avisarHilo\(/g, 1, "a quién le pasa El Compa una conversación"], [`${L}compa/contexto-panel.ts`, /from equipo_hoy/g, 1, "El Compa del panel"],
  [`${L}compa/ayuda-indice.ts`, /from equipo_hoy/g, 2, "quién lee la ayuda de negocios y la de la puerta"], [`${L}soporte.ts`, /from equipo_hoy/g, 2, "los casos del negocio"],
  [`${A}api/ayuda/foto/[id]/route.ts`, /equipo_hoy_puede\(/g, 1, "la foto de un caso"], [`${A}(app)/eventos/publicar/page.tsx`, /from equipo_hoy/g, 1, "publicar un evento a nombre del negocio"],
  [`${L}llamada.ts`, /equipo_hoy_puede\(/g, 1, "la llamada de un envío"], [`${L}alcohol-entrega.ts`, /equipo_hoy_puede\(/g, 2, "lo que volvió a la tienda"], [`${L}repartidor-dinero.ts`, /equipo_hoy_puede\(/g, 1, "la devolución de un tramo"],
  [`${L}puerta.ts`, /from equipo_hoy/g, 1, "las puertas que abre alguien del equipo"], [`${A}api/puerta/vivo/route.ts`, /equipo_hoy_puede\(/g, 1, "el Monitor de la puerta en vivo"],
  [`${L}fotos-privadas.ts`, /from equipo_hoy/g, 1, "las fotos privadas"], [`${L}traduccion.ts`, /equipo_hoy|equipo_hoy_puede\(/g, 2, "«Ver traducción»"], [`${L}fotos-revision.ts`, /from equipo_hoy/g, 1, "la confianza de una foto"],
];
const u = (t) => t.replace(/\s+/g, " ");

export function equipoUnaSolaPuerta({ existsSync, falla, sinComent, archivos, readFileSync }) {
  const linea = (t, i) => t.slice(0, i).split("\n").length;
  // (1) la definición vigente: la última migración que la escribe
  const migs = archivos.filter((f) => f.startsWith(MIG) && f.endsWith(".sql") && existsSync(f)).sort();
  const sql = (f) => u(readFileSync(f, "utf8").replace(/--[^\n]*/g, ""));
  const ultima = (re) => { let r = ["", ""]; for (const f of migs) { const t = sql(f), m = [...t.matchAll(re)].pop(); if (m) r = [f, t.slice(m.index, t.indexOf(";", m.index) + 1)]; } return r; };
  const [fv, v] = ultima(/create or replace view equipo_hoy\b/g), [ff, fn] = ultima(/create or replace function equipo_hoy_puede\(/g);
  if (!v || !fn) return falla(G, `${MIG}1240_equipo_hoy.sql`, 0, "falta equipo_hoy o equipo_hoy_puede");
  if (!/where m\.status = 'active' and m\.user_id is not null and m\.panel_off_at is null and m\.leaving is null and b\.status <> 'merged' and cuenta_estado\(u\.status, u\.status_until\) in \('active', 'muted'\);$/.test(v)) falla(G, fv, 0, "equipo_hoy: activa, con cuenta, con su acceso puesto, sin estar saliendo, de un negocio vivo y con la cuenta sin suspender");
  // S-118 · Quien renta un espacio abre solo lo suyo, tenga lo que tenga guardado.
  if (!v.includes("when m.kind = 'renter' then partes_de_renta(m.panel_access)")) falla(G, fv, 0, "quien renta un espacio abre las citas, los clientes o el dinero de todo el negocio");
  const [fr, pr] = ultima(/create or replace function partes_de_renta\(/g);
  if (!/case when x = 'ord' then 'own' else x end as k from unnest\(coalesce\(p, '\{\}'\)\) x\) q where k = 'own';/.test(pr)) falla(G, fr || fv, 0, "las partes de quien renta: solo sus citas");
  if (!/case when m\.kind = 'owner' then array\['all'\]::text\[\] (?:when m\.kind = 'renter' then partes_de_renta\(m\.panel_access\) )?else coalesce\(m\.panel_access, '\{\}'::text\[\]\) end as partes/.test(v)) falla(G, fv, 0, "equipo_hoy: la dueña, todo; los demás, sus partes");
  if (!/from equipo_hoy e where e\.business_id = p_negocio and e\.user_id = p_persona and e\.partes && \(p_partes \|\| 'all'::text\)/.test(fn)) falla(G, ff, 0, "equipo_hoy_puede: de esa persona, ese negocio y alguna de esas partes, desde equipo_hoy");
  // (2) y (3) la app
  for (const f of archivos.filter((x) => /^(apps\/web|services)\/.*\.(tsx?|mjs|js|cjs)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (!ESCRIBEN.includes(f)) for (const m of t.matchAll(/\bpanel_(access|off_at)\b/g)) falla(G, f, linea(t, m.index), "lee las partes o el acceso del equipo por su cuenta: se usa equipo_hoy o equipo_hoy_puede");
    if (CASA[f]) continue;
    for (const m of t.matchAll(/\bbusiness_members\b(?: (?!where\b|on\b|join\b|set\b)(\w+))?/g)) {
      const z = t.indexOf("`", m.index), q = u(t.slice(m.index, z < 0 ? m.index + 600 : z)), a = m[1] ? `${m[1]}\\.` : "";
      if (/^(insert into|update) $/.test(t.slice(Math.max(0, m.index - 12), m.index).replace(/^.*?(insert into |update )$/s, "$1"))) continue;
      if (new RegExp(`(?<![\\w.])${a}user_id = \\$`).test(q) && !new RegExp(`(?<![\\w.])${a}kind = 'owner' and|and ${a}kind = 'owner'(?! desc)`).test(q)) falla(G, f, linea(t, m.index), "pregunta si alguien es del negocio a business_members: se usa equipo_hoy o equipo_hoy_puede");
    }
  }
  // S-90 · la conexión en vivo de la puerta vuelve a mirar el acceso cuando cambia el equipo y en cada latido, no solo cuando alguien escanea
  const PV = `${A}api/puerta/vivo/route.ts`, pv = existsSync(PV) ? u(sinComent(PV)) : "";
  if (!/escucharPanel\(neg, \(parte\) => \{ if \(parte === null\) pronto\(\); \}\)/.test(pv) || !/latido = setInterval\(\(\) => void \(async \(\) => \{ if \(await mira\(\)\) /.test(pv) || !/const enviar = async \(\) => \{ t = null; if \(!\(await mira\(\)\)\) return;/.test(pv)
    || !/try \{ si = await sigue\(\); \} catch \{ fin\(\); return false; \} if \(!si\) \{ mandar\("cerrada", \{\}\); fin\(\); \}/.test(pv)) falla(G, PV, 0, "la puerta en vivo mira otra vez el acceso cuando cambia el equipo y en cada latido");
  const [fa] = ultima(/create or replace function panel_avisar\(/g), ta = fa ? sql(fa) : "", ia = ta.lastIndexOf("create or replace function panel_avisar(");
  if (!/if p_parte <> 'equipo' and not exists \(select 1 from feature_flags/.test(ta.slice(ia, ia + 900))) falla(G, fa || `${MIG}1245_quitar_sin_dejar_citas.sql`, 0, "panel_avisar: el cambio de equipo se avisa siempre, también con el panel en vivo apagado");
  // (4) la base
  for (const f of migs) if (!VIEJAS.includes(f.slice(MIG.length, -4)) && /\bpanel_access\b\s*(&&|\)|@>)/.test(sql(f)) && /create or replace (function|view)/.test(sql(f))) falla(G, f, 0, "una función nueva lee panel_access: se usa equipo_hoy o equipo_hoy_puede");
  // (5) los sitios
  for (const [f, re, n, que] of USAN) if (!existsSync(f) || (sinComent(f).match(re) ?? []).length < n) falla(G, f, 0, `${que}: sale de equipo_hoy o equipo_hoy_puede`);
}
