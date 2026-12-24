// Seguridad · S-70 (23 dic) · Guardián yaEsHora (dinero: CE, nace con su «al revés»). Lo que cobra, retiene, quita una cancelación o abre una reseña no se marca antes de su momento.
//   (1) lib/ya-es-hora.ts: la hora sale de la base (now()) y es la del lugar; «falto» nunca antes de la hora, ni con el sí de la persona; el sí vale para ese paso y esa hora.
//   (2) MARCA: cada paso enganchado llama a yaEsHora y se para ANTES de escribir. Al enganchar un motor se agrega aquí, y no sale. «archivo:función» o «archivo:función:paso» (el trozo que empieza en === "paso").
//   (3) nadie más escribe early_requests.
// Al revés: pruebas/alreves/alrevesYaEsHora.cjs. Lo que pasa de verdad: pruebas/e2e/ya-es-hora.cjs.
export const NOMBRE = "yaEsHora";
const L = "apps/web/lib/", M = L + "ya-es-hora.ts";
const MARCA = [
  "citas-flujo.ts:citaPaso:llego", // citas de Belleza, Doctores y Profesionales
  "noche-reservas.ts:marcarNoche:entraron", "noche-reservas.ts:marcarNoche:llegaron", "noche-reservas.ts:marcarLlegada", // la noche, desde el panel y desde la app Puerta («no llegaron»: puertaASuHora)
];
export function yaEsHora({ falla, sinComent, archivos }) {
  const G = NOMBRE, t = sinComent(M);
  if (/Date\.now|new Date/.test(t) || !/now\(\) >= t\.desde as vale/.test(t) || !/join cities ci on ci\.id = o\.city_id/.test(t)) falla(G, M, 0, "la hora sale de la base y es la del lugar");
  if (!/when \$5 = 'falto' then case when o\.sin_hora then inicio_de\(o\.dia \+ 1, 0, o\.tz\) else o\.inicio end/.test(t)) falla(G, M, 0, "«no llegó» nunca antes de la hora");
  if (!/else greatest\(inicio_de\(o\.dia, 0, o\.tz\), o\.inicio - make_interval\(mins => cfg_int\('antes_min_' \|\| o\.cat\)\)\)/.test(t)) falla(G, M, 0, "el margen es el de la categoría y siempre el mismo día");
  if (!/if \(x\.que === "hecho" && f\.pedido === "accepted"\)/.test(t) || !/e\.step = \$2 and e\.starts_at = t\.inicio/.test(t)) falla(G, M, 0, "el sí de la persona vale solo para «hecho», para ese paso y esa hora");
  if (!/and e\.status = 'open' and o\.id = e\.operation_id and o\.user_id = \$3::uuid/.test(t)) falla(G, M, 0, "contesta solo la persona de esa operación, una vez");
  for (const x of MARCA) {
    const [a, fn, paso] = x.split(":"), s = sinComent(L + a), i = s.search(new RegExp(`function ${fn}\\(`));
    let z = i < 0 ? "" : s.slice(i).split(/\n}\n/)[0];
    if (paso) { const j = z.search(new RegExp(`=== "${paso}"\\)`)); z = j < 0 ? "" : z.slice(j); }
    if (!z) { falla(G, L + a, 0, `${x}: está en la lista del guardián y no la encuentro: cambió de nombre o se fue`); continue; }
    const w = z.search(/\bupdate \w+(?: \w+)? set\b|\binsert into\b|\bcobrar\w*\(|\bsoltar\w*\(/), b = w < 0 ? z : z.slice(0, w), h = b.match(/const (\w+) = await yaEsHora\(c, \{ op: [^\n]*?que: (?:"hecho"|"falto"|[^\n]*\?)/)?.[1];
    if (!h || !new RegExp(`if \\(!${h}\\.vale\\) return\\b`).test(b)) falla(G, L + a, 0, `${x}: se marca sin mirar antes si ya es su hora (yaEsHora, y parar si no vale)`);
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && x !== M)) if (/(?:insert into|update|delete from) early_requests/.test(sinComent(f))) falla(G, f, 0, "los pedidos de adelantar los escribe solo lib/ya-es-hora.ts");
}
