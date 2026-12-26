// 24 dic · Guardián topesQueSeGuardan. El barrido (topes_purgar) borra cada contador a los 10 minutos, salvo los de ventana larga, que van en su lista. Dos migraciones la volvieron a escribir y la
// segunda dejó fuera los de la primera: un tope de un día duraba 10 minutos. Aquí se lee la ÚLTIMA definición:
//   (1) cada tope de un día se guarda 25 horas y cada uno de una hora, 70 minutos;
//   (2) un tope nuevo con una ventana de más de 10 minutos escrita en el código tiene que estar en la lista.
// Al revés: pruebas/alreves/alrevesTopesQueSeGuardan.cjs. De verdad: pruebas/e2e/avisos-por-su-puerta.cjs.
const G = "topesQueSeGuardan", M = "packages/db/migrations/1305_topes_que_se_guardan.sql";
export const NOMBRE = G;
const DIA = ["errores_descartados", "baja_tel", "baja_mandao", "codigo_baja", "codigo_baja_total", "dmca_ip_dia", "dmca_dia"], HORA = ["ramp_subir", "com_editar", "dmca_ip_hora", "dmca_intentos"];
export function topesQueSeGuardan({ codigo, falla, sinComent, ultimaFn }) {
  const t = String(ultimaFn("topes_purgar") ?? "").replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
  const guarda = new Map();
  for (const m of t.matchAll(/when scope (?:= ('\w+')|in \(([^)]*)\)) then interval '(\d+) (hours|minutes)'/g)) for (const s of (m[1] ?? m[2]).matchAll(/'(\w+)'/g)) if (!guarda.has(s[1])) guarda.set(s[1], Number(m[3]) * (m[4] === "hours" ? 60 : 1));
  for (const [L, min, dice] of [[DIA, 1500, "un día"], [HORA, 70, "una hora"]]) for (const s of L) if ((guarda.get(s) ?? 10) < min) falla(G, M, 0, `el barrido borra «${s}» antes de que acabe su ventana de ${dice}: el tope no se cumple`);
  for (const f of codigo) {
    if (!/^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(f)) continue;
    for (const m of sinComent(f).matchAll(/\b(?:dentroDelTope\("(\w+)",[^;]*?, [\w.]+, ([\d_]+)\)|sumarTope\("(\w+)",[^;]*?ventanaS: ([\d_]+) \})/g)) {
      const s = m[1] ?? m[3], v = Number((m[2] ?? m[4]).replace(/_/g, ""));
      if (v > 600 && (guarda.get(s) ?? 10) * 60 < v) falla(G, f, 0, `el tope «${s}» cuenta ${v} s y el barrido lo borra antes: agrégalo a topes_purgar`);
    }
  }
}
