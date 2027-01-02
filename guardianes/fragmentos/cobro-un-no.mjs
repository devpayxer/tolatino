// 2 ene · Guardián cobroUnNo: con un «no» del banco sin aplicar, el reloj no anota otro intento. El «no» se marca en una transacción y se aplica en otra; una segunda vuelta que entraba en medio anotaba un intento de más (una
// semana rechazada recibía 3 en vez de 2; un evento y el mes de un plan, igual). Se mira con el objeto tomado, y lo que espera es exactamente lo que alguien aplica: si no, se esperaría para siempre.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesCobroUnNo.cjs. Lo que pasa de verdad, con el proceso que muere a la mitad: pruebas/e2e/cobro-un-no.cjs.
const G = "cobroUnNo";
export const NOMBRE = G;
export function cobroUnNo({ existsSync, readdirSync, falla, sinComent }) {
  const L = "apps/web/lib/", S = `${L}semana-cobro.ts`, K = `${L}catering-cobro.ts`, P = `${L}planes.ts`, F = `${L}cobro-fuera.ts`;
  for (const f of [S, K, P, F]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los cobros del reloj");
  const trozo = (t, a) => { const i = t.indexOf(a), j = t.indexOf("\n}", i); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, `${m} (falta o está fuera de orden: ${x.slice(0, 70)})`); i = j; } };
  // La semana: una sola pieza para aplicar y para esperar, después de mirar lo que está en camino y solo para el reloj.
  const s = sinComent(S), pieza = s.slice(s.indexOf("const noSinAplicar = "), s.indexOf("async function aplicarFallo("));
  orden(S, pieza, ["i.status = 'failed' and i.detail->>'quien' = 'corte' and i.id > coalesce(x.fallo_de, 0) order by i.id desc limit 1) i on true", "x.estado = 'por_cobrar' and not (coalesce(i.last_error, '') = any($2::text[]))", "[caja, NO_ES_BANCO]"], "semana: el «no» sin aplicar no es el último del corte, o cuenta como «no» lo que nunca llegó al banco: la caja esperaría para siempre");
  orden(S, trozo(s, "async function aplicarFallo("), ["const x = await noSinAplicar(c, caja);", "select semana_fallo("], "semana: el «no» se aplica con otra condición que la que hace esperar");
  orden(S, trozo(s, "async function empezar("), ["from semana_tomar($1::bigint)", "ref_id = $1 and status = 'pending'", 'if (quien === "corte" && (await noSinAplicar(c, caja))) return null;', "CF.anotarCobro("], "semana: se anota otro intento con un «no» sin aplicar, o frena a la persona que paga con otra tarjeta");
  orden(S, trozo(s, "export async function cobrarCaja("), ['if (quien === "corte") await aplicarFallo(caja);', "await empezar(caja, quien)"], "semana: si el proceso muere a la mitad, nadie aplica el «no»");
  // El evento: la misma condición en el barrido que lo aplica y en el que cobra.
  const k = sinComent(K);
  orden(K, k, ["const NO_SIN_APLICAR = `(i.purpose = 'resto' and i.status = 'failed' and coalesce(i.last_error, '') not in ('sin_mandar', 'nunca_llego', 'devuelto') and (i.detail->>'quien' = 'primera' and e.resto = 'por_cobrar' or i.detail->>'quien' = 'segunda' and e.resto = 'fallo'))`;"], "catering: cambió lo que cuenta como un «no» sin aplicar (tiene que ser lo que aplica aplicarNo)");
  orden(K, trozo(k, "async function empezar("), ['await leer(c, { sistema: "catering" }, numero, true)', "} else {", "if (!toca) return null;", "(i.status = 'pending' or ${NO_SIN_APLICAR}) limit 1`, [s.id])).rowCount) return null;", "CF.anotarCobro("], "catering: se anota otro intento con un «no» sin aplicar, o frena a la persona que paga con otra tarjeta");
  orden(K, trozo(k, "export async function barrerCatering("), ["await qAcceso<{ id: string; num: string }>(SIS, `select i.id::text, i.detail->>'numero' as num from offsession_charges i", "where i.kind = 'catering' and ${NO_SIN_APLICAR}", "aplicarNo(x.num, x.id)", 'cobrar(x.num, "primera")'], "catering: el barrido no encuentra el «no» que quedó a medias (sin decir quién pide, la base no le enseña el evento)");
  // El plan: los dos caminos, con el plan tomado y su reintento mirado otra vez.
  const p = sinComent(P), f = sinComent(F);
  orden(F, trozo(f, "export async function sinTerminar("), ["where kind = $1 and ref_id = $2 and (status = 'pending' or fail_step = 'owed') limit 1`, [kind, ref]"], "sinTerminar: lo que está en camino y el «no» sin aplicar se miran en una sola consulta");
  for (const n of ["cobrarPeriodo", "cobrarMes"]) orden(P, trozo(p, `async function ${n}(`), ["await tx(async (c) => {", "and (retry_on is null or retry_on <=", "for update`", 'if (await CF.sinTerminar(c, "plan", subId)) return null;', "CF.anotarCobro("], `${n}: se anota otro intento del mes con un «no» sin aplicar, o el mismo día de un «no» ya aplicado`);
  // La clase: quien anota un cobro con tarjeta guardada está en esta lista. Los otros no tienen la ventana: la garantía de la mesa cambia de estado al anotarlo, los días tarde fijan el cierre, el patrocinio guarda su fila tomada y mesa_qr lo paga la persona.
  const VISTOS = new Set(["semana-cobro.ts", "catering-cobro.ts", "planes.ts", "mesa-garantia.ts", "rentas.ts", "patrocinio.ts", "mesa-qr-cobro.ts"]);
  for (const x of readdirSync(L)) if (/\.tsx?$/.test(x) && !VISTOS.has(x) && /\bCF\.anotarCobro\(|\banotarCobro\b[^;\n]*from "\.\/cobro-fuera"/.test(sinComent(L + x))) falla(G, L + x, 0, "un cobro nuevo con tarjeta guardada: mira que un «no» sin aplicar no deje anotar otro intento y agrégalo a la lista de este guardián");
}
