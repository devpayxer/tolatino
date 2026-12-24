// 24 dic (Fiestas · FI-1a, P4; decisión GO) · Guardián fiestasDatos (datos personales): lo personal de una fiesta vive en un solo sitio y sale solo.
//   (1) el motivo escrito a mano y la dirección de internet no se copian a la línea de tiempo ni al acuerdo aceptado (no se pueden cambiar: ahí se quedarían para siempre);
//   (2) fiestas_retener saca la calle, la nota, los motivos y la dirección de internet, por la FECHA de la fiesta (nunca por su estado) y espera a lo que esté abierto;
//   (3) el barrido la corre y borrar la cuenta saca lo mismo.
// Al revés: pruebas/alreves/alrevesFiestasDia.cjs. Prueba: pruebas/e2e/fi1a-datos.cjs.
const G = "fiestasDatos", R = "apps/web/lib/fiestas-reservas.ts", E = "apps/web/lib/fiestas-equipo.ts", T = "apps/web/lib/datos/retener.ts", J = "packages/db/mapa-de-datos.json";
export const NOMBRE = G;
const u = (t) => t.replace(/\s+/g, " ");

export function fiestasDatos({ readdirSync, readFileSync, existsSync, falla, sinComent }) {
  for (const f of [R, E, T, J]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del cierre de datos de Fiestas");
  const r = u(sinComent(R)), e = u(sinComent(E));
  for (const [f, t] of [[R, r], [E, e]]) {
    if (/\b(es|en): `[^`]*\$\{mot\}/.test(t)) falla(G, f, 0, "copia el motivo escrito a mano a la línea de tiempo, que no se puede borrar: va solo en details");
    if (/avisar(?:Cliente|Neg)\([^;]*\bmot\b/.test(t)) falla(G, f, 0, "copia el motivo escrito a mano a un aviso, que se queda en la bandeja: se lee en la app");
    if (/accepted_ip/.test(t)) falla(G, f, 0, "copia la dirección de internet al acuerdo aceptado, que no se puede cambiar: va solo en terms.ip");
  }
  const MD = "packages/db/migrations"; let fn = "", de = MD;
  for (const x of readdirSync(MD).filter((y) => y.endsWith(".sql")).sort()) { const m = /create or replace function fiestas_retener\([\s\S]*?\nend \$\$;/.exec(readFileSync(`${MD}/${x}`, "utf8").replace(/--[^\n]*/g, "")); if (m) { fn = u(m[0]); de = `${MD}/${x}`; } }
  for (const [p, m] of [["customer_note = null", "la nota"], ["#- '{donde,t}' #- '{donde,id}'", "la calle"], ["- 'motivoNeg'::text - 'motivoEq'::text", "los motivos"], ["#- '{terms,ip}'", "la dirección de internet"]]) if (!fn.includes(p)) falla(G, de, 0, `fiestas_retener no saca ${m}`);
  if (!fn.includes("o.scheduled_at < now() - make_interval(days => coalesce(cfg_int('retener_fiesta_dias'), 30))") || /\bo\.status\b/.test(fn)) falla(G, de, 0, "el plazo cuenta desde la fecha de la fiesta, termine como termine: nunca por su estado");
  if (!e.includes("details = (details - 'datosFuera') ||")) falla(G, E, 0, "el equipo cancela una fiesta ya limpia y su motivo se quedaría para siempre");
  for (const p of ["from help_requests h where h.operation_id = o.id and h.status is distinct from 'resolved'", "join k on s.id = k.merged_into_id) select 1 from k where k.status not in ('resolved', 'merged')", "from disputes d where d.operation_id = o.id and d.closed_at is null"]) if (!fn.includes(p)) falla(G, de, 0, "borra con una ayuda, un caso o una disputa todavía abierta");
  if (!u(sinComent(T)).includes('await una("fiestas", () => retenerFiestas())')) falla(G, T, 0, "el barrido no corre el cierre de datos de Fiestas");
  const quita = (JSON.parse(readFileSync(J, "utf8")).tablas.operations?.reglas ?? []).map((x) => x.set?.details ?? "").join(",").replace("quita:", "").split(",");
  for (const k of ["donde.t", "terms.ip", "motivoNeg", "motivoEq"]) if (!quita.includes(k)) falla(G, J, 0, `borrar la cuenta deja ${k} de una fiesta`);
}
