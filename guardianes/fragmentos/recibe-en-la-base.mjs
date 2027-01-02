/* Comida (O1; 1520) · Quién ve los datos de quien recibe lo decide la base: la tabla, solo quien pidió y el sistema; el negocio, por recibe_de_negocio, con la persona que entró y que hoy atiende sus
   pedidos, y el teléfono con la misma regla de lib/ve-telefono.ts; el equipo, solo si lo hay y cuántos. Al revés: pruebas/alreves/alrevesRecibeEnLaBase.cjs. De verdad: pruebas/e2e/c7-otra-base.cjs. */
import { readdirSync } from "node:fs";
const G = "recibeEnLaBase";
export const NOMBRE = G;
const MD = "packages/db/migrations", M = `${MD}/1520_recibe_quien_lo_ve.sql`, L = "apps/web/lib/recibe-otra.ts", V = "apps/web/lib/ve-telefono.ts", J = "packages/db/rls.json";
const llano = (t) => t.replace(/\s+/g, " ").trim();
export function recibeEnLaBase({ existsSync, falla, sinComent, ultimaFn, readFileSync }) {
  for (const f of [M, L, V, J]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const no = (f, m) => falla(G, f, 0, m), l = sinComent(L);
  // La política vigente (la última que se crea, en cualquier migración) es la de la 1520, y nada la cambia después.
  const todas = readdirSync(MD).filter((f) => f.endsWith(".sql")).sort().map((f) => [f, readFileSync(`${MD}/${f}`, "utf8").replace(/--.*$/gm, "")]);
  const POL = "(coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))";
  const crea = todas.flatMap(([f, t]) => [...t.matchAll(/create policy \w+ on (?:public\.)?operation_recibe\b([^;]*);/gi)].map((m) => [f, llano(m[1])]));
  if (crea.at(-1)?.[1] !== `to tolatino_app using ${POL} with check ${POL}`) no(M, "la tabla: solo quien pidió y el sistema, al leer y al escribir");
  if (todas.some(([, t]) => /(?:alter policy \w+ on|alter table(?: only)?) (?:public\.)?operation_recibe\b[^;]*(?:\busing\b|\bdisable row|\bno force row)/i.test(t))) no(M, "la tabla sigue con su RLS puesta y forzada");
  if (JSON.parse(readFileSync(J, "utf8")).activas?.operation_recibe?.politica !== "persona_sola") no(J, "operation_recibe es «persona_sola»: quien pidió y el sistema");
  // El negocio: la persona que entró (declarada y firmada) atiende hoy los pedidos de ese negocio.
  const n = llano(String(ultimaFn("recibe_de_negocio") ?? ""));
  for (const t of ["o.business_id = p_negocio", "o.number = any (p_numeros)", "p_user = acceso_usuario()", "atiende_pedidos(o.business_id, p_user)"]) if (!n.includes(t) || / or (?:true|p_|acceso_)/.test(n)) no(M, "el negocio: solo sus pedidos, y solo quien entró y los atiende hoy");
  // El teléfono, con la regla de la app, letra por letra.
  const regla = llano((/VE_TELEFONO = \(o: string\) =>\s*`([^`]*)`/.exec(readFileSync(V, "utf8"))?.[1] ?? "").replaceAll("${o}", "o").replaceAll("${H}", "make_interval(hours => cfg_int('tel_negocio_h'))"));
  if (!regla || regla.includes("${") || !n.includes(`case when ${regla} then r.telefono end`) || (n.match(/r\.telefono/g) ?? []).length !== 1) no(M, "el teléfono que da la base al negocio sigue la misma regla que lib/ve-telefono.ts");
  // El equipo: sí o no, y cuántos.
  for (const f of ["recibe_hay", "recibe_cuantos"]) { const t = String(ultimaFn(f) ?? ""); if (!t.includes("acceso_ve_todo()") || /nombre|telefono|nota|r\.\*/.test(t)) no(M, `${f}: solo para el equipo y el sistema, y sin ningún dato de la persona`); }
  if (!l.includes("from recibe_de_negocio($1, $3::uuid, $2::text[]) r join operations o") || !/recibeDelNegocio[\s\S]{0,400}?\(\{ usuario: persona \},/.test(l) || /\(\{ ?negocio\b/.test(l)) no(L, "la app pregunta por el negocio con la persona que entró, por recibe_de_negocio");
  for (const f of ["recibe_de_negocio(text, uuid, text[])", "recibe_hay(bigint)", "recibe_cuantos(text)"]) if (!readFileSync(M, "utf8").includes(`revoke execute on function ${f} from public;`)) no(M, `${f}: solo la llama la app`);
}
