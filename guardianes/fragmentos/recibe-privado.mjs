/* C-7a (O1 y O2; 1502) · Los datos de quien recibe un pedido de otra persona: solo los lee y escribe lib/recibe-otra.ts; el teléfono sale al negocio solo mientras vería el del cliente; quien reparte, solo
   mientras lo lleva; no entran en avisos, registros ni auditoría; se vacían a los días de Configuración y al borrar la cuenta. Al revés: pruebas/alreves/alrevesRecibePrivado.cjs. */
import { readdirSync } from "node:fs";
const G = "recibePrivado";
export const NOMBRE = G;
const W = "apps/web", L = `${W}/lib/recibe-otra.ts`, PE = `${W}/lib/pedir.ts`, RT = `${W}/lib/datos/retener.ts`, MD = "packages/db/migrations", M = `${MD}/1502_pedir_para_otra_persona.sql`;
const M2 = `${MD}/1520_recibe_quien_lo_ve.sql`; // quién los ve, en la base: la revisa recibeEnLaBase
const DEJA = new Set([L, `${W}/lib/datos/fusionar.ts`]);
export function recibePrivado({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [L, PE, RT, M]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), l = sinComent(L), pe = sinComent(PE), m = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  const anda = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === ".next" ? [] : e.isDirectory() ? anda(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...anda(`${W}/lib`), ...anda(`${W}/app`)]) { const t = readFileSync(f, "utf8"); if (!DEJA.has(f) && /\boperation_recibe\b|\brecibe_de_reparto\b/.test(t) && /\boperation_recibe\b|\brecibe_de_reparto\b/.test(sinComent(f))) no(f, "lee los datos de quien recibe: eso solo lo hace lib/recibe-otra.ts"); }
  for (const f of readdirSync(MD)) if (f.endsWith(".sql") && `${MD}/${f}` !== M && `${MD}/${f}` !== M2 && /\boperation_recibe\b/.test(readFileSync(`${MD}/${f}`, "utf8").replace(/--.*$/gm, ""))) no(`${MD}/${f}`, "otra migración toca operation_recibe: si es a propósito, este guardián la revisa y la nombra");
  if (/avisar|audit_entries|console\.|operation_events|\{ ?equipo:/.test(l)) no(L, "los datos de quien recibe no van a avisos, registros, auditoría ni al equipo");
  // El equipo solo sabe si lo hay y cuántos: sus dos consultas no leen ni una columna de la persona.
  const deEquipo = [...l.matchAll(/qAcceso(?:<[^(]*>)?\(\{ equipo \}, `([^`]*)`/g)].map((x) => x[1]);
  if (deEquipo.length !== (l.match(/\(\{ ?equipo\b/g) ?? []).length || deEquipo.some((x) => !/^select recibe_(?:hay\(\$1::bigint\)|cuantos\(\$1\)) as n$/.test(x) || /nombre|telefono|nota|r\.\*/.test(x))) no(L, "al equipo solo se le dice si es para otra persona y cuántos, nunca sus datos");
  if (!l.includes("case when ${VE_TELEFONO(\"o\")} then r.telefono end as telefono") || !l.includes("if (soloLectura() || !uuidONulo(persona) || !numeros.length) return new Map();") || !l.includes("o.business_id = $1 and o.number = any ($2::text[]) and atiende_pedidos(o.business_id, $3::uuid)"))
    no(L, "al negocio: solo sus pedidos, solo a quien los atiende, y el teléfono solo mientras vería el del cliente");
  if (!l.includes("where o.user_id = $1::uuid and o.number = $2`") || /db\(\)/.test(l)) no(L, "a quien pidió: solo sus pedidos, declarando quién pide");
  const orden = ["leerRecibe(p.recibe, modo)", "if (RD && RB.v)", "if (conAlcohol && RB.v)", "await retenerPedido(", "if (RB.v) await guardarRecibe(", "await dinero.guardar();"].map((t) => pe.indexOf(t));
  if (orden.some((n, i) => n < 0 || (i && n < orden[i - 1]))) no(PE, "quién recibe se revisa antes de retener (sin DoorDash ni alcohol) y se guarda con el pedido, en la misma transacción");
  if (/JSON\.stringify\([^;]*\bRB\b/.test(pe) || /RB\.v\.(nombre|telefono|nota)/.test(pe)) no(PE, "los datos de quien recibe no se copian al pedido");
  const f = String(ultimaFn("recibe_de_reparto") ?? ""), a = String(ultimaFn("operation_recibe_antes") ?? "");
  for (const t of ["p_user = acceso_usuario()", "d.status = 'active'", "o.status = 'confirmed'", "r.purged_at is null"]) if (!f.includes(t)) no(M, "quien reparte los ve solo mientras lo lleva, y solo los suyos");
  for (const t of ["o.user_id is distinct from (select acceso_usuario())", "if o.alcohol then", "flag_en_ciudad('comida.otra_persona', o.city_id)"]) if (!a.includes(t)) no(M, "la base exige que lo escriba quien pide, sin alcohol y con el interruptor de su ciudad");
  if (!/alter table operation_recibe force row level security/.test(m) || !/'comida\.otra_persona', false, true/.test(m)) no(M, "RLS forzada e interruptor apagado de fábrica");
  if (!sinComent(RT).includes(`await una("recibe", () => retenerRecibe());`) || !/cfg_int\('retener_recibe_dias'\)/.test(String(ultimaFn("recibe_retener") ?? ""))) no(RT, "a los días de Configuración se vacían");
  const r = JSON.parse(readFileSync("packages/db/mapa-de-datos.json", "utf8")).tablas?.operation_recibe?.reglas?.[0];
  if (r?.accion !== "vaciar" || ["nombre", "telefono", "nota"].some((k) => r?.set?.[k] !== "null")) no("packages/db/mapa-de-datos.json", "al borrar la cuenta se vacían");
}
