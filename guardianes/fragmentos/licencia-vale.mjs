// 23 dic (Seguridad · S-58) · Guardián licenciaValeUnaSola: si una licencia vale lo dice una sola función, licencia_vale (1234): verificada y con su fecha sin pasar.
//   (1) todo SQL de la app que lee `licenses` buscando las verificadas (status = 'valid') pregunta también a licencia_vale;
//   (2) next_review (cuándo la vuelve a mirar el equipo) no decide si vale: solo la cola la compara (lib/licencias.ts);
//   (3) en la base, licencia_vale compara expires_on y la fecha de la ficha de licor en la ciudad, y las marcas de la tarjeta (licencias_refrescar) salen de ella;
//   (4) el barrido rehace esas marcas al pasar la fecha.
// Al revés: pruebas/alreves/alrevesLicenciaVale.cjs. Prueba: pruebas/e2e/licencia-vale.cjs.
const G = "licenciaValeUnaSola";
export const NOMBRE = G;
const LI = "apps/web/lib/licencias.ts", M = "packages/db/migrations/1234_licencia_vale.sql";
// Dónde se mira el estado sin preguntar si vale, y por qué. No se agrega uno sin su motivo.
const APARTE = {
  [LI]: "enseña la vencida como vencida (COLS compara expires_on) y los barridos buscan justo las que vencen",
  "apps/web/lib/alcohol-licencia.ts": "el motor del licor: su ficha y alcohol_licencia_vigente (0438)",
  "apps/web/lib/admin-alcohol.ts": "la lista de licor por vencer y vencida del equipo",
  // Los cambia el carril Doctores (lo pidió el 23 dic); al unirse su rama, estas tres líneas se quitan.
  "apps/web/lib/citas-salud.ts": "Doctores", "apps/web/lib/salud-publico.ts": "Doctores", "apps/web/lib/salud-pro.ts": "Doctores",
};
// Una lectura suelta que mira el estado para otra cosa (no para decir que vale).
const SALVO = [
  ["apps/web/app/panel/acciones.ts", /as pronto\s+from licenses/, "renovar: compara la fecha con su plazo de aviso"],
  ["apps/web/lib/ayuda-cita.ts", /select 'lic', 'license', l\.id::text/, "abre el caso para que el equipo la vuelva a mirar, valga o no"],
];
const LEE = /\b(?:from|join)\s+licenses\b/, VALIDA = /\bstatus\s*(?:=\s*'valid'|in\s*\([^)]*'valid'[^)]*\))/;
export function licenciaValeUnaSola({ codigo, existsSync, falla, sinComent, ultimaFn }) {
  if (!existsSync(M)) return falla(G, M, 0, "falta la función licencia_vale");
  for (const f of codigo) {
    if (!/^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(f) || APARTE[f]) continue;
    const t = sinComent(f);
    if (!/\blicenses\b/.test(t)) continue;
    for (const s of t.split("`")) {
      if (SALVO.some(([a, re]) => a === f && re.test(s))) continue;
      if (LEE.test(s) && VALIDA.test(s) && !/\blicencia_vale\(/.test(s)) falla(G, f, 0, `lee licencias verificadas sin mirar si valen: agrega «and licencia_vale(l.id)» en «${s.replace(/\s+/g, " ").slice(Math.max(0, s.replace(/\s+/g, " ").search(LEE) - 20)).slice(0, 110)}»`);
      if (LEE.test(s) && /next_review\s*(?:<|>|between)/.test(s)) falla(G, f, 0, "usa next_review para decidir si una licencia vale: la fecha que manda es expires_on (licencia_vale)");
    }
  }
  const v = String(ultimaFn("licencia_vale") ?? "").replace(/--.*$/gm, "").replace(/\s+/g, " "), r = String(ultimaFn("licencias_refrescar") ?? "");
  if (!/l\.status = 'valid' and \(l\.expires_on is null or l\.expires_on >= fecha_en_ciudad\(l\.city_id, p_at\)\)/.test(v) || !/al\.verified_at is not null and al\.expires_on >= fecha_en_ciudad\(al\.city_id, p_at\)/.test(v) || /next_review/.test(v)) falla(G, M, 0, "licencia_vale ya no pide verificada y con su fecha sin pasar en la ciudad");
  if ((r.match(/licencia_vale\(l\.id\)/g) ?? []).length < 2) falla(G, M, 0, "las marcas «con licencia» de la tarjeta (licencias_refrescar) no salen de licencia_vale");
  if (!/not licencia_vale\(l\.id\)[\s\S]{0,900}licencias_refrescar\(\$1\)/.test(sinComent(LI))) falla(G, LI, 0, "el barrido no rehace las marcas de la tarjeta al pasar la fecha");
}
