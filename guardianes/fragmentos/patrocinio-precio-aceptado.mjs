// Seguridad · S-48 (23 dic) · Guardián patrocinioPrecioAceptado (dinero: CE, nace con su «al revés»). La renovación sola de un patrocinio cobra fuera de sesión:
//   · la compara con lo que aceptó quien la paga (TOPE_RENOV: lo que pagó o el precio nuevo que aceptó), nunca con el precio de hoy, y si no vale termina sin cobrar.
//   · ese precio nuevo lo acepta solo quien la paga, con la fila bloqueada y comparado con lo que vio; nadie más escribe renew_ok_cents.
//   · la pantalla manda lo que enseñó, y quien no paga no ve «Aceptar».
// montoQueVio mira que se compare antes de cobrar; aquí, contra QUÉ se compara. Al revés: pruebas/alreves/alrevesPatrocinioPrecioAceptado.cjs.
export const NOMBRE = "patrocinioPrecioAceptado";
const N = "apps/web/lib/patrocinio.ts", E = "apps/web/lib/patrocinio-evento.ts", PN = "apps/web/app/panel/Patrocinio.tsx", PE = "apps/web/app/panel/PatrocinioEvento.tsx";
const trozo = (s, fn) => { const i = s.search(new RegExp(`async function ${fn}\\(`)); if (i < 0) return ""; const j = s.slice(i + 10).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 10 + j); };
export function patrocinioPrecioAceptado({ falla, sinComent, archivos }) {
  const G = NOMBRE;
  if (!sinComent(N).includes('export const TOPE_RENOV = "greatest(s.price_cents, coalesce(s.renew_ok_cents, 0))";')) falla(G, N, 0, "lo más que se cobra sin preguntar es lo que pagó o lo que aceptó (TOPE_RENOV), nada más");
  for (const [f, vence, acepta] of [[N, "vencerUno", "aceptarPrecioRenov"], [E, "vencerUnoEvt", "aceptarPrecioRenovEvento"]]) {
    const s = sinComent(f), v = trozo(s, vence), a = trozo(s, acepta);
    const cmp = v.search(/const v = montoVisto\(\{ total: mandada \? aCobrar : s\.tope \}, \{ total: aCobrar \}\);\s*if \(!v\.vale\) return await sinSuOk\(aCobrar\);/), cob = v.indexOf("await cobrar(");
    if (!v.includes("${TOPE_RENOV} as tope") || cmp < 0 || cob < cmp) falla(G, f, 0, `${vence}: antes de cobrar la renovación se compara con lo que aceptó quien la paga (s.tope de TOPE_RENOV); si no vale, termina sin cobrar`);
    if (!/const sinSuOk = async[\s\S]{0,220}soltarSinMandar[\s\S]{0,120}await terminar\(m\);/.test(v)) falla(G, f, 0, `${vence}: sin su OK se suelta lo que no se mandó y el patrocinio termina`);
    if (!/const camino = await CF\.enCamino\([^)]*\), mandada = !!camino\?\.enviada;/.test(v)) falla(G, f, 0, `${vence}: solo una renovación que de verdad se mandó (camino.enviada) se termina con su monto`);
    if (!/const cobro: Cobro = \{[^\n]*\bcentavos: aCobrar,/.test(v)) falla(G, f, 0, `${vence}: se cobra lo mismo que se comparó (centavos: aCobrar)`);
    if (!/_subio", \{[^\n]*\}, \{ uid: x\.payer, unaVez: /.test(s)) falla(G, f, 0, "el aviso de que subió el precio se le manda a quien lo paga, con su llave");
    const w = a.indexOf("set renew_ok_cents = $2");
    for (const [re, q] of [[/for update`/, "con la fila bloqueada"], [/if \(s\.payer !== quien\) return SOLO_QUIEN_PAGA;/, "solo quien lo paga"], [/const (?:P = [^\n]*, )?cents = [^\n]*v = montoVisto\(visto, \{ total: cents \}\);\s*if \(!v\.vale\) return/, "comparado con lo que vio"]]) {
      const i = a.search(re); if (w < 0 || i < 0 || i > w) falla(G, f, 0, `${acepta}: ${q}, antes de guardar el precio aceptado`);
    }
    if (!s.includes("renew_avisado_cents is distinct from p.cents")) falla(G, f, 0, "el aviso de que subió el precio sale una vez por precio, antes de que termine");
  }
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x))) {
    const n = (sinComent(f).match(/renew_ok_cents\s*=|insert into (?:event_)?sponsorships\s*\([^)]*renew_ok_cents/g) ?? []).length;
    if (n > (f === N || f === E ? 1 : 0)) falla(G, f, 0, "el precio aceptado de una renovación lo escribe solo aceptarPrecioRenov / aceptarPrecioRenovEvento");
  }
  if (!/visto: \{ total: precio\(dur\) \}/.test(sinComent(PN)) || !/visto: \{ total \}/.test(sinComent(PE))) falla(G, PN, 0, "al pagar, la pantalla manda lo que enseñó");
  if (!/\.\.\.\(v\.paga \? \[\{ type: "acts"/.test(sinComent(PN))) falla(G, PN, 0, "«Aceptar» el precio nuevo lo ve solo quien paga");
}
