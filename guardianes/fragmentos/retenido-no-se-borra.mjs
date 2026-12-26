// 24 dic (S-120; datos personales: CE, nace con su «al revés») · Guardián retenidoNoSeBorra. Ningún borrado automático se lleva lo que retiene un caso abierto. Reglas:
//   (1) foto_se_queda (1357) cuenta los dos casos: la copia aparte que falta y el aviso de derechos con el caso vivo;
//   (2) todo archivo que borra fotos con borrarConVariantes no elige las retenidas (foto_se_queda en su consulta) y borra con los candados de quien retiene (lib/foto-libre.ts);
//   (3) las fotos de una ayuda, de la categoría que sea, esperan a que el banco cierre su disputa;
//   (4) la purga de Soporte y El Compa espera, como la de la cuenta, a los casos vivos de esa cuenta.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesRetenidoNoSeBorra.cjs. De verdad: pruebas/e2e/retenido-no-se-borra.cjs.
const G = "retenidoNoSeBorra", L = "apps/web/lib/";
export const NOMBRE = G;
const HOGAR = new Set([`${L}fotos-privadas.ts`, `${L}foto-libre.ts`]); // donde vive el borrado y donde vive su candado

export function retenidoNoSeBorra({ existsSync, falla, sinComent, codigo, ultimaFn }) {
  const no = (f, t) => falla(G, f, 0, t), M = "packages/db/migrations/1357_foto_se_queda.sql", FL = `${L}foto-libre.ts`, AC = `${L}ayuda-cita.ts`;
  for (const f of [M, FL, AC]) if (!existsSync(f)) return no(f, "falta un archivo de la regla de lo retenido");
  const q = ultimaFn("foto_se_queda");
  if (!/select retencion_espera\(p_media\) or derechos_caso_vivo\('media', p_media::text\)/.test(q)) no(M, "foto_se_queda no cuenta los dos casos que retienen una foto");
  const fl = sinComent(FL), a = fl.indexOf("select retencion_candado($1::uuid)"), b = fl.indexOf("await candadoCosas(c, ["), d = fl.indexOf("select foto_se_queda($1::uuid)");
  if (a < 0 || b < a || d < b || !fl.includes("rows[0]?.x !== false;")) no(FL, "fotoSeQueda mira sin tomar antes los candados de quien retiene, o da por libre lo que no supo");
  if (!/if \(await fotoSeQueda\(c, id\)\) return false;\s*await borrar\(\);/.test(fl)) no(FL, "conFotoLibre borra una foto retenida");
  for (const f of codigo.filter((x) => x.startsWith("apps/web/") && /\.tsx?$/.test(x) && !HOGAR.has(x))) {
    const t = sinComent(f), B = [...t.matchAll(/\bborrarConVariantes\((?!llave: )/g)];
    if (!B.length) continue;
    if (!/not foto_se_queda\(|purged_at is null and foto_se_queda\(/.test(t)) no(f, "elige para borrar fotos que un caso abierto retiene");
    for (const m of B) if (!/conFotoLibre\([\w.]+, async \(\) => \{[\s\S]{0,400}$|fotoSeQueda\(c, f\.id\)\) (?:throw|return)[\s\S]{0,200}$/.test(t.slice(0, m.index)) && !(f === `${L}viaje-purga.ts` && /for \(const f of fotos\) if \(await fotoSeQueda\(c, f\.id\)\) return false;\s*if \(!\(await sacarFotos\(fotos\)\)\)/.test(t))) no(f, "saca una foto del almacén sin los candados de quien la retiene");
  }
  const ac = sinComent(AC);
  if (!/const SIN_DISPUTA = `not exists \(select 1 from disputes dp where dp\.operation_id = h\.operation_id and dp\.status in \('needs_response', 'under_review'\)\)`;/.test(ac) || !ac.includes("and ${SIN_DISPUTA} and not foto_se_queda(m.id)")) no(AC, "borra las fotos de una ayuda con la disputa del banco abierta");
  if ((ultimaFn("compa_purgar").match(/not derechos_retiene_cuenta\(u\.id\)/g) ?? []).length !== 2) no(M, "compa_purgar vacía los casos o las conversaciones de una cuenta que un caso vivo retiene");
}
