// 23 dic (Seguridad · S-58) · Guardián licenciaValeUnaSola: si una licencia vale lo dice una sola función, licencia_vale (1234): verificada y con su fecha sin pasar.
//   (1) todo SQL de la app que lee `licenses` buscando las verificadas (status = 'valid') pregunta también a licencia_vale (o a licencia_con_fecha, 1235, que la incluye);
//   (2) next_review (cuándo la vuelve a mirar el equipo) no decide si vale: solo la cola la compara (lib/licencias.ts);
//   (3) en la base, licencia_vale compara expires_on y la fecha de la ficha de licor en la ciudad, y las marcas de la tarjeta (licencias_refrescar) salen de ella;
//   (4) el barrido rehace esas marcas al pasar la fecha;
//   (5) la tarjeta «¿Puede hacerlo por ley?» (tarjetaLey) cuenta solo las que valen, con lo que respondió licencia_vale.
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
      if (LEE.test(s) && VALIDA.test(s) && !/\blicencia_(?:vale|con_fecha)\(/.test(s)) falla(G, f, 0, `lee licencias verificadas sin mirar si valen: agrega «and licencia_vale(l.id)» en «${s.replace(/\s+/g, " ").slice(Math.max(0, s.replace(/\s+/g, " ").search(LEE) - 20)).slice(0, 110)}»`);
      if (LEE.test(s) && /next_review\s*(?:<|>|between)/.test(s)) falla(G, f, 0, "usa next_review para decidir si una licencia vale: la fecha que manda es expires_on (licencia_vale)");
    }
  }
  const v = String(ultimaFn("licencia_vale") ?? "").replace(/--.*$/gm, "").replace(/\s+/g, " "), r = String(ultimaFn("licencias_refrescar") ?? "");
  if (!/l\.status = 'valid' and \(l\.expires_on is null or l\.expires_on >= fecha_en_ciudad\(l\.city_id, p_at\)\)/.test(v) || !/al\.verified_at is not null and al\.expires_on >= fecha_en_ciudad\(al\.city_id, p_at\)/.test(v) || /next_review/.test(v)) falla(G, M, 0, "licencia_vale ya no pide verificada y con su fecha sin pasar en la ciudad");
  if (!v.includes("and (k.alcohol is not true or al.license_id is not null)") || !v.includes("and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)")) falla(G, "packages/db/migrations/1239_licencia_una_sola_verdad.sql", 0, "licencia_vale da por buena una de licor sin su ficha o una de autoridad local sin fecha: el sello saldría donde no se puede vender");
  if (!/^\s*select licencia_vale\(p_licencia, p_at\) and exists \(/.test(String(ultimaFn("licencia_con_fecha") ?? "").replace(/--.*$/gm, ""))) falla(G, "packages/db/migrations/1235_licencia_con_fecha.sql", 0, "licencia_con_fecha ya no empieza por licencia_vale");
  if ((r.match(/licencia_vale\(l\.id\)/g) ?? []).length < 2) falla(G, M, 0, "las marcas «con licencia» de la tarjeta (licencias_refrescar) no salen de licencia_vale");
  if (!/function tarjetaLey\(todas: LicFila\[\],[^)]*\) \{\s*const lic = todas\.filter\(\(x\) => x\.vale\);/.test(sinComent(LI)) || (sinComent(LI).match(/\btodas\b/g) ?? []).length !== 2 || !/licencia_vale\(l\.id\) as vale`/.test(sinComent(LI))) falla(G, LI, 0, "la tarjeta «¿Puede hacerlo por ley?» cuenta licencias que no valen");
  { const fi = sinComent("apps/web/lib/ficha.ts"), usos = codigo.filter((f) => /^apps\/web\/.*\.tsx?$/.test(f) && f !== LI && /tarjetaPorVerificar/.test(sinComent(f)));
    if (!fi.includes('const val = lic.filter((l) => l.vale), rv = lic.filter((l) => l.status === "review" && !l.checked), rev = !val.length && rv.length > 0;') || !fi.includes('x && { ...x, rev, texto: rev ? `${lang === "es" ? "Por verificar:') || usos.join() !== "apps/web/lib/ficha.ts") falla(G, "apps/web/lib/ficha.ts", 0, "lo que espera revisión sale en la tarjeta de la ley sin decir «Por verificar»"); }
  if (!/not licencia_vale\(l\.id\)[\s\S]{0,900}licencias_refrescar\(\$1\)/.test(sinComent(LI))) falla(G, LI, 0, "el barrido no rehace las marcas de la tarjeta al pasar la fecha");
}
