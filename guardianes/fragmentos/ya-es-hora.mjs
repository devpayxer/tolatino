// Seguridad · S-70 (23 dic) · Guardián yaEsHora (dinero: CE, nace con su «al revés»). Lo que cobra, retiene, quita una cancelación o abre una reseña no se marca antes de su momento.
//   (1) lib/ya-es-hora.ts: la hora sale de la base (now()) y es la del lugar; «falto» nunca antes de la hora, ni con el sí de la persona; el sí vale para ese paso y esa hora.
//   (2) MARCA: cada paso enganchado llama a yaEsHora y se para ANTES de escribir. Al enganchar un motor se agrega aquí, y no sale. «archivo:función:paso:que» (el trozo que empieza en === "paso"), o «archivo:función::que» si la función entera es ese paso.
//   (3) nadie más escribe early_requests.
//   (4) TOMA: lo que cancela o vence una renta la toma (tomarRenta) antes de escribirla: el que espera ve el cobro que acaba de anotar «La recogió».
// Al revés: pruebas/alreves/alrevesYaEsHora.cjs. Lo que pasa de verdad: pruebas/e2e/ya-es-hora.cjs.
export const NOMBRE = "yaEsHora";
const L = "apps/web/lib/", M = L + "ya-es-hora.ts";
const MARCA = [
  "citas-flujo.ts:citaPaso:llego:hecho", "citas-flujo.ts:citaPaso:nollego:falto", // citas de Belleza, Doctores y Profesionales («terminada» solo sale de «en atención»)
  "noche-reservas.ts:marcarNoche:entraron:hecho", "noche-reservas.ts:marcarNoche:llegaron:hecho", "noche-reservas.ts:marcarLlegada::hecho", // la noche, desde el panel y desde la app Puerta («no llegaron»: puertaASuHora)
  "rentas.ts:rentaNegocio:recogio:hecho", // la entrega de una renta (herramienta y vehículos)
  "rentas.ts:barrerRentas::falto", // y su «no la recogió»
];
// Los tres caminos de cancelar (la persona, el negocio, el negocio que se fue) y vencer.
const TOMA = [["rentaCliente", "cancelar"], ["rentaNegocio", "cancelar"], ["noRecogida"], ["barrerRentas"]];
export function yaEsHora({ falla, sinComent, archivos }) {
  const G = NOMBRE, t = sinComent(M);
  if (/Date\.now|new Date/.test(t) || !/now\(\) >= t\.desde as vale/.test(t) || !/join cities ci on ci\.id = o\.city_id/.test(t)) falla(G, M, 0, "la hora sale de la base y es la del lugar");
  if (!/when \$5 = 'falto' then case when o\.sin_hora then inicio_de\(o\.dia \+ 1, 0, o\.tz\) else o\.inicio end/.test(t)) falla(G, M, 0, "«no llegó» nunca antes de la hora");
  if (!/else greatest\(inicio_de\(o\.dia, 0, o\.tz\), o\.inicio - make_interval\(mins => cfg_int\('antes_min_' \|\| o\.cat\)\)\)/.test(t)) falla(G, M, 0, "el margen es el de la categoría y siempre el mismo día");
  if (!/if \(x\.que === "hecho" && f\.pedido === "accepted"\)/.test(t) || !/e\.step = \$2 and e\.starts_at = t\.inicio/.test(t)) falla(G, M, 0, "el sí de la persona vale solo para «hecho», para ese paso y esa hora");
  if (!/and e\.status = 'open' and o\.id = e\.operation_id and o\.user_id = \$3::uuid/.test(t)) falla(G, M, 0, "contesta solo la persona de esa operación, una vez");
  for (const x of MARCA) {
    const [a, fn, paso, que] = x.split(":"), s = sinComent(L + a), i = s.search(new RegExp(`function ${fn}\\(`));
    let z = i < 0 ? "" : s.slice(i).split(/\n}\n/)[0];
    if (paso) { const j = z.search(new RegExp(`=== "${paso}"\\)`)); z = j < 0 ? "" : z.slice(j); }
    else if (z) z = z.slice(Math.max(0, z.indexOf("{\n"))); // el cuerpo, sin su firma: su propio nombre (marcar…) no es una escritura
    if (!z) { falla(G, L + a, 0, `${x}: está en la lista del guardián y no la encuentro: cambió de nombre o se fue`); continue; }
    const w = z.search(/\bupdate \w+(?: \w+)? set\b|\binsert into\b|\bdelete from\b|\b(?:cobrar|soltar|cerrar|devolver|mover|pasa|marcar|anotar)\w*\(|\bev\(/), b = w < 0 ? z : z.slice(0, w), h = b.match(/const (\w+) = await yaEsHora\(c, \{ op: \w+\.id, [^\n]*?que: "(\w+)"/);
    if (!h || h[2] !== que || !new RegExp(`if \\(!${h[1]}\\.vale\\) return\\b`).test(b)) falla(G, L + a, 0, `${x}: se marca sin mirar antes si ya es su hora (yaEsHora, y parar si no vale)`);
  }
  const re = sinComent(L + "rentas.ts");
  for (const [fn, paso] of TOMA) {
    const i = re.search(new RegExp(`function ${fn}\\(`)); let z = i < 0 ? "" : re.slice(i).split(/\n}\n/)[0];
    if (paso) { const j = z.indexOf(`=== "${paso}")`); z = j < 0 ? "" : z.slice(j); }
    const w = z.search(/`update rentals set status = '(?:cancelled|expired)'/);
    if (w < 0 || !/await tomarRenta\(c, x\);/.test(z.slice(0, w))) falla(G, L + "rentas.ts", 0, `${fn}${paso ? `:${paso}` : ""}: escribe la renta sin tomarla antes (tomarRenta)`);
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && x !== M)) if (/(?:insert into|update|delete from) early_requests/.test(sinComent(f))) falla(G, f, 0, "los pedidos de adelantar los escribe solo lib/ya-es-hora.ts");
}
