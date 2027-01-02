/* Conectar Comida, 5 (1521) · La propina de después va detrás de un cobro firme y de hoy, también en la base: el cobro del pedido sin disputa abierta y hecho con la cuenta de banco que el negocio
   tiene hoy. Y lo que se ofrece en la pantalla lo cobra el motor: los montos salen de un solo sitio. Al revés: pruebas/alreves/alrevesPropinaCobroFirme.cjs. */
const G = "propinaCobroFirme";
export const NOMBRE = G;
const M = "packages/db/migrations", PD = "apps/web/lib/propina-despues.ts", PC = "apps/web/lib/propina-comun.ts";
export function propinaCobroFirme({ existsSync, falla, sinComent, ultimaFn, readFileSync, archivos = [] }) {
  for (const f of [PD, PC]) if (!existsSync(f)) return falla(G, f, 0, "ya no está: el guardián se quedó sin qué mirar");
  const b = String(ultimaFn("payments_propina_firme") ?? "");
  if (!b) return falla(G, M, 0, "la base ya no tiene payments_propina_firme");
  if (!/p\.operation_id = new\.operation_id and p\.kind <> 'tip' and cobro_en_disputa\(p\.id\)\) then\s+raise exception[^;]+hint = 'propina_en_disputa'/.test(b)) falla(G, M, 0, "payments_propina_firme ya no para la propina de un pedido con su cobro en disputa");
  if (!/if operacion_de_banco_anterior\(new\.business_id, new\.operation_id\) then\s+raise exception[^;]+hint = 'propina_otro_banco'/.test(b)) falla(G, M, 0, "payments_propina_firme ya no para la propina de un pedido cobrado con otra cuenta de banco");
  if ([...b.matchAll(/return new;/g)].length !== 2 || !/o\.kind = 'order'\) then return new; end if;/.test(b)) falla(G, M, 0, "payments_propina_firme solo deja pasar sin mirar lo que no es un pedido");
  // El disparador: la última vez que una migración lo nombra, lo crea para toda propina nueva.
  const ult = archivos.filter((f) => f.startsWith(`${M}/`) && f.endsWith(".sql")).sort().map((f) => [f, readFileSync(f, "utf8").replace(/--.*$/gm, "")]).filter(([, t]) => /payments_tip_firme/.test(t)).at(-1);
  if (!ult || !/create trigger payments_tip_firme before insert on payments for each row when \(new\.kind = 'tip'\) execute function payments_propina_firme\(\);(?![\s\S]*(?:drop|disable) trigger[^;]*payments_tip_firme)/.test(ult[1])) falla(G, ult?.[0] ?? M, 0, "el disparador payments_tip_firme ya no corre en cada propina nueva");
  const pd = sinComent(PD);
  if (!pd.includes("p.kind = 'full' and p.status in ('captured', 'partially_refunded') and not cobro_en_disputa(p.id))")) falla(G, PD, 0, "la app ya no mira la disputa antes de ofrecer la propina");
  if (!pd.includes("SUMAS_DESPUES.map(") || !pd.includes("propinaDespues(x.propina)") || !sinComent(PC).includes("SUMAS_DESPUES.find(")) falla(G, PD, 0, "los montos que se ofrecen y los que se aceptan salen de SUMAS_DESPUES, en un solo sitio");
}
