/* Seguridad · S-94 · codigoUnaSolaVez: los códigos que salen a un teléfono (entrar y todos los demás) se emiten y se gastan por una sola función (apps/web/lib/codigos.ts).
   Cada código es del aparato que lo pidió, sirve una vez y solo para su fin; 3 vivos como mucho; topes por código, aparato, red y teléfono. Al revés: pruebas/alreves/alrevesCodigoUnaSolaVez.cjs.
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
  const fn = (n) => { const i = s.search(new RegExp(`export (?:(?:async )?function ${n}\\(|const ${n} = )`)); if (i < 0) return ""; const j = s.indexOf(" export ", i + 8); return s.slice(i, j < 0 ? undefined : j); };
  const orden = (t, ...x) => { let i = -1; return x.every((y) => { const k = t.indexOf(y, i + 1); if (k < 0) return false; i = k; return true; }); };
  const APA = "where phone = $1 and purpose = $2 and aparato = $3 and used_at is null";
  if (!orden(fn("emitirCodigo"), "x = { ...x, ip: redDe(x.ip) };", "return tx(async (c) => {", 'await candado(c, "tel", x.tel);', 'if (x.ip) await candado(c, "red", x.ip);', "const tope = await topeDePedir(c, x.tel, x.fin, x); if (tope || !x.aparato) return tope;", "const ap = huellaAparato(x.aparato), conocido = await esConocido(c, x.tel, x.fin, x.aparato);", "update otp_codes set used_at = now() " + APA + "`, [x.tel, x.fin, ap]", "if (conocido) await c.query(", "and o.conocido and o.used_at is null", "[x.tel, x.fin, MAX_VIVOS - 2]", "order by o.conocido desc, o.created_at desc, o.id desc offset $3)`, [x.tel, x.fin, MAX_VIVOS - 1]", "insert into otp_codes (phone, purpose, code_hash, ip, channel, aparato, conocido,", "x.canal, ap, conocido, CODIGO_MIN]")) no(L, "pedir otro código no lo ata a su aparato, no anula el anterior de ese aparato o deja más vivos de la cuenta (en la misma transacción, con el candado y los topes)");
  if (!/update otp_codes set used_at = now\(\) where phone = \$1 and purpose = \$2 and used_at is null`/.test(fn("anularCodigos"))) no(L, "anular no alcanza a todos los vivos de ese teléfono y ese fin");
  if (!orden(fn("codigoVivo"), 'await candado(c, "tel", tel);', "if (!aparato) return null;", APA + " and expires_at > clock_timestamp()", "for update", "[tel, fin, huellaAparato(aparato)]")) no(L, "el código no se lee con candado, vivo, de su fin y del aparato que lo pidió");
  if (!orden(fn("gastarCodigo"), "const f = await codigoVivo(c, tel, fin, q.aparato);", 'if (!f || !q.aparato) return "codigo_vencido";', "[f.ip, q.ip].map(redDe)", 'await candado(c, "aparato", q.aparato);', "const conocido = f.conocido && (await esConocido(c, tel, fin, q.aparato));", 'if (!conocido) for (const r of redes) await candado(c, "red", r);', "sum(attempts) filter (where phone = $1 and not conocido and hora)", "sum(attempts) filter (where aparato = $2 and hora)", "sum(attempts) filter (where ip = any($3::inet[]) and not conocido and hora)", "sum(attempts) filter (where phone = $1 and not conocido)", "o.created_at > now() - interval '1 hour' as hora", "o.created_at > now() - interval '1 day') x`, [tel, huellaAparato(q.aparato), redes]", "if (f.attempts >= MAX_INTENTOS_CODIGO || n.aparato >= MAX_INTENTOS_APARATO_HORA || (!conocido && (n.tel >= MAX_INTENTOS_TELEFONO_HORA || n.red >= MAX_INTENTOS_RED_HORA || n.dia >= MAX_FALLOS_DIA))) { if (!conocido && n.dia >= MAX_FALLOS_DIA) q.porHoy?.(); return \"demasiados\";", "timingSafeEqual(a, b)", "attempts = attempts + 1, conocido = $2 where id = $1::bigint\", [f.id, conocido]);", "if (!conocido && n.dia + 1 >= MAX_FALLOS_DIA) q.alLlegar?.();", "await anularCodigos(c, tel, fin);", "return \"ok\";")) no(L, "gastar un código no mira sus topes (código, aparato, red y teléfono), no cuenta el intento, deja otro vivo o los fallos de otros frenan al aparato que ya entró");
  const k0 = s.indexOf("async function esConocido("), con = s.slice(k0, s.indexOf(" export ", k0));
  if (k0 < 0 || !orden(con, 'if (fin === "claim_call") return false;', "from sessions s join users u on u.id = s.user_id where u.phone = $1 and s.device = $2::uuid and not s.blocked and s.expires_at > now() and (s.signed_out_at is null or s.salio_solo)", "not exists (select 1 from sessions r where r.user_id = s.user_id and r.device = s.device and r.signed_out_at >= s.created_at and not r.salio_solo)", "not exists (select 1 from blocked_devices b where b.device = s.device and b.lifted_at is null)")) no(L, "un aparato cuenta como conocido sin haber entrado a ESA cuenta, estando bloqueado o para reclamar un negocio");
  const pedir = fn("topeDePedir");
  if (!pedir.includes("q = { ...q, ip: redDe(q.ip) };") || !/\.slice\(0, 4\)/.test(fn("redDe"))) no(L, "la red de una IPv6 es su bloque /64, no la dirección");
  if (!orden(pedir, 'if (!q.aparato) return { codigo: "demasiados" };', "if (await esConocido(c, tel, fin, q.aparato)) {", "where phone = $1 and conocido and created_at", "(x?.hora ?? 0) >= TOPES.conocido.tel || (x?.juntos ?? 0) >= TOPES.conocido.juntos || (x?.dia ?? 0) >= TOPES.conocido.dia", "and not conocido and created_at > now() - interval '1 day' and ($3::text <> 'claim_call' or purpose = 'claim_call')", "if ((x?.fallos ?? 0) >= MAX_FALLOS_DIA) return", "(x?.hora ?? 0) >= t.tel || (x?.dia ?? 0) >= t.dia || (x?.ip ?? 0) >= t.ip || (x?.mia ?? 0) >= MAX_ENVIOS_RED_TELEFONO")) no(L, "los envíos que gasta otro le quitan los suyos a un aparato que ya entró, o faltan los topes de pedir");
  const tope = (k) => Number(new RegExp(`${k} = (\\d+)`).exec(s)?.[1] ?? 0), hasta = (k, m) => tope(k) >= 1 && tope(k) <= m;
  if (!hasta("MAX_INTENTOS_CODIGO", 5) || !hasta("MAX_INTENTOS_APARATO_HORA", 15) || !hasta("MAX_INTENTOS_RED_HORA", 30) || !hasta("MAX_INTENTOS_TELEFONO_HORA", 50) || !hasta("MAX_FALLOS_DIA", 100) || !hasta("MAX_ENVIOS_RED_TELEFONO", 3) || !hasta("MAX_VIVOS", 3)) no(L, "los topes pasaron de 5 intentos por código, 15 por aparato, 30 por red, 50 por teléfono en una hora, 100 fallos en un día, 3 envíos por red y teléfono o 3 códigos vivos");
  const T = [...s.matchAll(/(normal|claim_call|conocido): \{ tel: (\d+), (?:juntos: (\d+), )?dia: (\d+)(?:, ip: (\d+))? \}/g)].map((m) => [m[1], ...m.slice(2).map(Number)]), de = (k) => T.find((x) => x[0] === k) ?? [k, 99, 99, 9999, 99];
  if (T.length !== 3 || de("normal")[1] > 5 || de("normal")[4] > 20 || de("claim_call")[1] > 3 || de("claim_call")[3] > 5 || de("claim_call")[4] > 5 || de("conocido")[1] > 5 || !(de("conocido")[2] <= 10) || de("conocido")[3] > 30 || tope("REENVIO_SEG") < 30 || !hasta("CODIGO_MIN", 10)) no(L, "se aflojaron los topes de pedir, la espera entre códigos o cuánto dura uno");
  // Los aparatos nuevos, solos, no llegan al techo del teléfono: si llegaran, cualquiera que sepa el número dejaría a su dueño sin entrar.
  if ((de("normal")[1] + de("claim_call")[1]) * tope("MAX_INTENTOS_CODIGO") >= tope("MAX_INTENTOS_TELEFONO_HORA")) no(L, "con los topes de pedir, otros aparatos pueden gastar todos los intentos del teléfono");
  const cu = sinComent("apps/web/lib/cuenta.ts").replace(/\s+/g, " ");
  if (!/jar\.set\("tl_dev", n, \{[^}]*httpOnly: true/.test(cu) || !cu.includes("return gastarCodigo(c, tel, fin, codigo, { aparato: await dispositivo(false), ip: await ipCliente(), alLlegar: () => void avisarTopeDelDia(tel) });")
    || !cu.includes("const ip = await ipCliente(), aparato = await dispositivo(true);") || !cu.includes("topeDePedir(db(), tel, proposito, { aparato, ip })") || (cu.match(/emitirCodigo\(\{/g) ?? []).length !== (cu.match(/emitirCodigo\(\{[^}]*\), aparato, ip, canal/g) ?? []).length
    || !cu.includes("const dev = await dispositivo(true);") || !cu.includes('codigoVivo(c, tel, "login", dev)') || !cu.includes('gastarCodigo(c, tel, "login", codigo, { aparato: dev, ip, alLlegar: () => void avisarTopeDelDia(tel), porHoy: () => { hoy = true; } })')) no("apps/web/lib/cuenta.ts", "el aparato no sale de su cookie httpOnly: el código valdría desde cualquier otro");
  if (!/avisar\(u\.id, "cuenta_intentos"/.test(cu) || !/avisar\(a\.id, "equipo_intentos"/.test(cu)) no("apps/web/lib/cuenta.ts", "al llegar al tope del día no se avisa al dueño y al equipo");
  // «Salió en este aparato» lo dice solo salir(): si otro cierre lo marcara, un aparato echado a distancia conservaría su cupo.
  for (const f of execSync("git ls-files -z -co --exclude-standard 'apps/web/lib/*.ts' 'apps/web/app/*.ts' 'apps/web/app/*.tsx'", { encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean)) {
    if (!existsSync(f)) continue;
    const m = sinComent(f).match(/salio_solo\s*=\s*true/g) ?? [];
    if (m.length !== (f === "apps/web/lib/cuenta.ts" ? 1 : 0)) no(f, "solo salir() marca que la persona cerró sesión en ese aparato");
    // Echar un aparato alcanza también a aquel del que ya se había salido: si no, seguiría siendo conocido y nadie podría quitárselo.
    for (const q of sinComent(f).matchAll(/update sessions\b[^`"]*?\bset\b[^`"]*?signed_out_at\s*=[^`"]*/g)) if (!/salio_solo\s*=/.test(q[0]) || (/salio_solo\s*=\s*false/.test(q[0]) && /signed_out_at is null(?! or salio_solo)/.test(q[0]))) no(f, "cierra sesiones sin decir si el aparato deja de ser conocido, o deja fuera aquellas de las que la persona ya había salido");
  }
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
