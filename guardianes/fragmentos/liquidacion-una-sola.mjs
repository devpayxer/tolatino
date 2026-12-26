// 24 dic (1372) · Guardián liquidacionUnaSola: la cuenta de lo que se le paga a un organizador vive en un solo sitio, evt_tramo_calc, con sus dos reglas (quién paga cada devolución y qué
// dueño vendió); evt_liq_calc es la misma sin tramo. Pasó el 24 dic: dos carriles la escribieron cada uno por su lado (1247 y 1267) y el total salía de una y el pago, de la otra.
// Al revés: pruebas/alreves/alrevesLiquidacionUnaSola.cjs. De punta a punta: pruebas/e2e/liquidacion-una-sola.cjs.
const G = "liquidacionUnaSola", M = "packages/db/migrations/1372_liquidacion_por_dueno_un_solo_cuerpo.sql", MG = "packages/db/migrations";
export const NOMBRE = G;

export function liquidacionUnaSola({ falla, sinComent, ultimaFn, readFileSync, existsSync, archivos, codigo }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la migración que deja un solo cuerpo");
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  // La última definición entera, con su cabecera (ultimaFn da solo el cuerpo).
  const entera = (n) => { let u = ""; for (const f of archivos.filter((x) => x.startsWith(`${MG}/`) && x.endsWith(".sql")).sort()) for (const m of uno(readFileSync(f, "utf8")).matchAll(new RegExp(`create or replace function ${n}\\(.*?as \\$\\$`, "g"))) u = m[0]; return u; };
  if (uno(ultimaFn("evt_liq_calc")).trim() !== "select * from evt_tramo_calc(fid, null::bigint)") falla(G, MG, 0, "evt_liq_calc vuelve a tener su propia cuenta: lo que cambie va en evt_tramo_calc");
  const c = uno(ultimaFn("evt_tramo_calc"));
  // Con RLS, sin «security definer» da menos dinero y no falla: las dos lo llevan, con su ruta fija, y nadie de fuera las llama.
  for (const n of ["evt_liq_calc", "evt_tramo_calc"]) pide(MG, entera(n), /\) language sql stable security definer set search_path = public, pg_temp as \$\$/, `${n}: sin security definer la cuenta sale corta sin fallar`);
  pide(M, uno(readFileSync(M, "utf8")), /revoke execute on function evt_liq_calc\(bigint\), evt_tramo_calc\(bigint, bigint\) from public; .*select tolatino_privilegios\(\);/, "cualquiera puede llamar a la cuenta de la liquidación");
  if ((c.match(/p_tramo is null or evt_tramo\(o\.business_id, o\.sent_at\) = p_tramo/g) ?? []).length !== 2) falla(G, MG, 0, "evt_tramo_calc: la parte de un dueño cuenta ventas de otro");
  pide(MG, c, /not v\.keep_transfer and v\.lines_of is null/, "evt_tramo_calc: al organizador se le descuenta una devolución que paga To'Latino");
  pide(MG, c, /exists \(select 1 from event_dates d where d\.id = fid and d\.status = 'cancelled'\) as cx/, "evt_tramo_calc: cuenta la fecha cancelada, no el evento");
  pide(MG, c, /sum\(greatest\(0, amt - dev - lost2 - fee2\)\)/, "evt_tramo_calc: el neto no es el bruto menos lo devuelto, lo disputado y la comisión");
  // Una migración posterior a la 1372 que toque una de las dos tiene que pasar por aquí: la de una fecha entera no se vuelve a definir.
  for (const f of archivos.filter((x) => x.startsWith(`${MG}/`) && x > M)) if (/function evt_liq_calc\(/.test(uno(readFileSync(f, "utf8")))) falla(G, f, 0, "evt_liq_calc ya no se define: es evt_tramo_calc sin tramo (1372)");
  // La app no hace su propia cuenta de lo que se transfiere.
  const LQ = "apps/web/lib/evt-liquidacion.ts"; pide(LQ, uno(sinComent(LQ)), /evt_tramo_calc\(/, "la liquidación ya no lee la cuenta de la base");
  // 24 dic · El caso de un organizador congelado sumaba la fecha entera por cada liquidación: con dos dueños, el doble. La app pregunta siempre por la parte de un dueño.
  for (const f of codigo) if (f.startsWith("apps/") && /evt_liq_calc\(/.test(sinComent(f))) falla(G, f, 0, "la app pregunta por evt_tramo_calc con su tramo: con dos dueños, evt_liq_calc cuenta la fecha entera en cada liquidación");
  const FR = "apps/web/lib/frenar.ts", fr = sinComent(FR);
  if ((fr.match(/from event_settlements s where s\.event_date_id = d\.id/g) ?? []).length !== (fr.match(/from event_settlements s where s\.event_date_id = d\.id and s\.tramo = evt_tramo\(o\.business_id, o\.sent_at\)/g) ?? []).length) falla(G, FR, 0, "pagarle a un dueño esconde las ventas del otro en el caso del congelado");
}
