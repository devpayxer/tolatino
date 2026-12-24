/* Seguridad · S-94 · codigoUnaSolaVez: los códigos que salen a un teléfono (entrar y todos los demás) se emiten y se gastan por una sola función (apps/web/lib/codigos.ts).
   Un código vivo por teléfono y fin, un solo uso, solo para su fin, con tope de intentos por código y por teléfono. Al revés: pruebas/alreves/alrevesCodigoUnaSolaVez.cjs.
   De punta a punta: pruebas/e2e/codigos-una-vez.cjs. */
import { execSync } from "node:child_process";
export const NOMBRE = "codigoUnaSolaVez";
const L = "apps/web/lib/codigos.ts";
// Quien toca la tabla sin emitir ni gastar: la retención borra los viejos y Tiendas anula los de una cuenta de revisión que se apaga.
const OTROS = { "apps/web/lib/datos/retener.ts": /^delete from otp_codes where ctid in/, "apps/web/lib/tiendas/fichas.ts": /^update otp_codes set used_at = now\(\) where channel = 'revision' and used_at is null/ };
export function codigoUnaSolaVez({ falla, sinComent, existsSync }) {
  const G = NOMBRE, no = (f, m) => falla(G, f, 0, m);
  if (!existsSync(L)) return no(L, "falta la función única de los códigos");
  const s = sinComent(L).replace(/\s+/g, " ");
  const fn = (n) => { const i = s.search(new RegExp(`export (?:async function ${n}\\(|const ${n} = )`)); if (i < 0) return ""; const j = s.indexOf(" export ", i + 8); return s.slice(i, j < 0 ? undefined : j); };
  const orden = (t, ...x) => { let i = -1; return x.every((y) => { const k = t.indexOf(y, i + 1); if (k < 0) return false; i = k; return true; }); };
  if (!orden(fn("emitirCodigo"), "return tx(async (c) => {", "await candado(c, x.tel, x.fin);", "const tope = await topeDePedir(c, x.tel, x.fin, x.ip); if (tope) return tope;", "await anularCodigos(c, x.tel, x.fin);", "insert into otp_codes")) no(L, "pedir otro código no anula los anteriores en la misma transacción, con el candado y los topes");
  if (!/update otp_codes set used_at = now\(\) where phone = \$1 and purpose = \$2 and used_at is null`/.test(fn("anularCodigos"))) no(L, "anular no alcanza a todos los vivos de ese teléfono y ese fin");
  if (!orden(fn("codigoVivo"), "await candado(c, tel, fin);", "where phone = $1 and purpose = $2 and used_at is null and expires_at > clock_timestamp()", "for update")) no(L, "el código no se lee con candado, vivo y de su fin");
  if (!orden(fn("consumirCodigo"), "const f = await codigoVivo(c, tel, fin);", 'select coalesce(sum(attempts), 0)::int as n from otp_codes where phone = $1 and ${GRUPO("purpose")} = ${GRUPO("$2::text")} and created_at', "if (f.attempts >= MAX_INTENTOS_CODIGO || n >= MAX_INTENTOS_TELEFONO_HORA) return \"demasiados\";", "timingSafeEqual(a, b)", "attempts = attempts + 1", "await anularCodigos(c, tel, fin);", "return \"ok\";")) no(L, "gastar un código no mira los dos topes, no cuenta el intento o deja otro vivo");
  const tope = (k) => Number(new RegExp(`${k} = (\\d+)`).exec(s)?.[1] ?? 0);
  if (!(tope("MAX_INTENTOS_CODIGO") >= 1 && tope("MAX_INTENTOS_CODIGO") <= 5) || !(tope("MAX_INTENTOS_TELEFONO_HORA") >= 1 && tope("MAX_INTENTOS_TELEFONO_HORA") <= 15)) no(L, "los topes de intentos pasaron de 5 por código o 15 por teléfono en una hora");
  if (!s.includes("then ${x} else 'sesion' end)`") || !s.includes("in ('login', 'claim_call')")) no(L, "el tope por teléfono mezcla lo que intenta un tercero (entrar, reclamar) con lo que confirma la persona en su sesión");
  const T = [...s.matchAll(/\{ tel: (\d+), dia: (\d+), ip: (\d+) \}/g)].map((m) => m.slice(1).map(Number));
  if (T.length !== 2 || T[0][0] > 5 || T[0][2] > 20 || T[1][0] > 3 || T[1][1] > 5 || T[1][2] > 5 || tope("REENVIO_SEG") < 30 || !(tope("CODIGO_MIN") >= 1 && tope("CODIGO_MIN") <= 10)) no(L, "se aflojaron los topes de pedir, la espera entre códigos o cuánto dura uno");
  let usos = 0;
  for (const f of execSync("git ls-files -z -co --exclude-standard 'apps/web/lib/*.ts' 'apps/web/app/*.ts' 'apps/web/app/*.tsx'", { encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean)) {
    if (f === L || !existsSync(f)) continue;
    const t = sinComent(f);
    if (f !== "apps/web/lib/cuenta.ts" && /(?:from|import\()\s*"[^"]*\/codigos"/.test(t)) no(f, "usa lib/codigos.ts directo: los códigos se piden y se gastan por lib/cuenta.ts (pedirCodigo, consumirCodigo)");
    for (const m of t.matchAll(/(?:select|insert into|update|delete from|truncate)\b[^`]*?\botp_codes\b[^`]*/gi)) if (!OTROS[f]?.test(m[0])) no(f, "toca los códigos por fuera de lib/codigos.ts");
    for (const m of t.matchAll(/(?<!function )\b(?:consumirCodigo|verificarCodigoReclamo)\((?!c: )/g)) {
      usos++;
      if (/!== "ok"\) *\{? *throw/.test(t.slice(m.index, m.index + 400))) no(f, "con un código equivocado lanza: el intento se deshace y el tope no cuenta");
    }
  }
  if (usos < 8) no(L, `solo encontré ${usos} sitios que gastan un código: el guardián no está mirando bien`);
}
