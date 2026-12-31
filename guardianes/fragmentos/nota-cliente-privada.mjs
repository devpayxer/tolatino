/* C-12 (N1 y N2; 1508) · La nota de un negocio sobre su cliente: solo la lee y la escribe lib/clientes-comida.ts, para quien atiende pedidos en ese negocio; ni avisos, ni registros, ni auditoría llevan su
   texto; el equipo que mira el panel no la ve; un cliente se ve solo con sus pedidos de ese negocio; y el cierre del día y los informes, solo de su negocio y de su cuenta. Al revés:
   pruebas/alreves/alrevesNotaClientePrivada.cjs. */
import { readdirSync } from "node:fs";
const G = "notaClientePrivada";
export const NOMBRE = G;
const W = "apps/web", L = `${W}/lib/clientes-comida.ts`, C = `${W}/lib/cierre-dia.ts`, AC = `${W}/app/panel/acciones-comida.ts`, MD = "packages/db/migrations", M = `${MD}/1508_notas_de_clientes.sql`, MAPA = "packages/db/mapa-de-datos.json";
export function notaClientePrivada({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [L, C, AC, M]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), l = sinComent(L), c = sinComent(C), ac = sinComent(AC), m = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  const anda = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === ".next" ? [] : e.isDirectory() ? anda(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...anda(`${W}/lib`), ...anda(`${W}/app`)]) if (f !== L && f !== `${W}/lib/datos/fusionar.ts` && /\bcliente_notas\b/.test(readFileSync(f, "utf8")) && /\bcliente_notas\b/.test(sinComent(f))) no(f, "lee las notas de clientes: eso solo lo hace lib/clientes-comida.ts");
  if (/avisar|audit_entries|console\.|operation_events|u\.phone|u\.email|\busers\.phone/.test(l)) no(L, "la nota, el teléfono y el correo no van a avisos, registros ni auditoría");
  if ((l.match(/and \$\{PUEDE\}/g) ?? []).length < 3 || !l.includes("atiende_pedidos(b.id, $2::uuid)`")) no(L, "la lista, la ficha y guardar: solo quien atiende pedidos en ese negocio");
  if (!l.includes("soloLectura() ? { ...f, nota: null, notaAt: null, conNota: false } : f") || !l.includes("if (soloLectura() || !uuidONulo(persona)")) no(L, "el equipo que mira el panel ni ve ni escribe notas");
  if (!l.includes("const DE_AQUI = `o.business_id = $1 and o.status = 'done'") || (l.match(/where (?:o\.kind = 'order' and )?\$\{DE_AQUI\}/g) ?? []).length !== (l.match(/where o\.kind = 'order' and \$\{DE_AQUI\}/g) ?? []).length || !l.includes("where o.kind = 'order' and ${DE_AQUI}")) no(L, "un cliente se ve solo con sus pedidos de ese negocio");
  if (!l.includes("from operations o where o.business_id = $1 and o.kind = 'order' and o.user_id = u.id")) no(L, "sus últimos pedidos son solo los de ese negocio");
  if (!/await entrar\(id, "ord"\);\s*if \(!a\) return SIN_ACCESO;\s*const r = await txAcceso\(\{ negocio: a\.negocio\.id \}/.test(ac) || !ac.includes(`auditar(c, a, "clientes.nota", { nota: x.habia }, { nota: x.hay })`)) no(AC, "guardar la nota pide Hoy y pedidos, declara el negocio y se audita sin su texto");
  if (!/export async function diaEmpieza[^{]*\{\s*const a = await entrar\(id, "pay"\);\s*if \(!a\) return SIN_ACCESO;/.test(ac)) no(AC, "la hora del cierre pide Cobros");
  if (!c.includes("const MIO = `o.business_id = $1 and not o.mayoreo and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(o.id))`;")) no(C, "el cierre y los informes son de ese negocio y de su cuenta de hoy");
  const ct = sinComent("apps/web/lib/cobro-tardio.ts"), ee = ct.slice(ct.indexOf("export async function efectivoEntregado"));
  if (!ee.slice(0, 1600).includes("where o.business_id = $1 and o.kind = 'order' and not o.mayoreo and not cuenta_de_dueno_anterior($1, operacion_cuenta_cobro(o.id)) and k.dado is not null")) no("apps/web/lib/cobro-tardio.ts", "el efectivo del cierre es de ese negocio y de su cuenta de hoy");
  for (const x of c.matchAll(/`select[^`]*`/g)) if (/operations o\b/.test(x[0]) && !/where o\.kind = 'order' and \$\{MIO\} and/.test(x[0])) no(C, "una cuenta del cierre que no empieza por el negocio que pide");
  if (!/force row level security/.test(m) || !/'comida\.clientes', false, true/.test(m) || !m.includes("using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false))")) no(M, "RLS forzada (solo ese negocio) e interruptor apagado de fábrica");
  const a = String(ultimaFn("cliente_notas_antes") ?? ""); if (!a.includes("atiende_pedidos(new.business_id, new.escrita_por)") || !a.includes("o.business_id = new.business_id and o.user_id = new.user_id")) no(M, "la base exige que la escriba quien atiende ahí, sobre alguien que ya pidió ahí");
  const r = JSON.parse(readFileSync(MAPA, "utf8")).tablas?.cliente_notas?.reglas?.[0]; if (r?.accion !== "borrar" || !r?.exporta) no(MAPA, "la nota sale en el archivo de la persona y se borra con su cuenta");
}
