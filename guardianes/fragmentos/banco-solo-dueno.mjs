/* 1147 (VIII, S-72) · bancoSoloDueno: el banco de una cuenta de cobro que ya recibe lo toca solo el dueño, lo decide el servidor, con un código a SU teléfono y aviso por otros medios.
   Quien maneja Cobros la ve sin poder tocarla. Al revés: pruebas/alreves/alrevesBancoSoloDueno.cjs. */
import { execSync } from "node:child_process";
export const NOMBRE = "bancoSoloDueno";
export function bancoSoloDueno({ falla, sinComent, readFileSync }) {
  const lee = (f) => sinComent(f).replace(/\s+/g, " ");
  const G = "bancoSoloDueno", A = "apps/web/app/panel/acciones-cobros.ts", L = "apps/web/lib/banco-cobro.ts", P = "apps/web/app/panel/[id]/[[...r]]/page.tsx", C = "apps/web/app/panel/Cobros.tsx";
  const a = lee(A), l = lee(L), c = lee(C), pide = (f, s, re, m) => { if (!re.test(s)) falla(G, f, 0, m); };
  const fn = (s, n) => { const i = s.indexOf(`export async function ${n}(`); if (i < 0) return ""; const j = s.indexOf("export async function ", i + 10); return s.slice(i, j < 0 ? undefined : j); };
  const abre = fn(a, "cobrosStripe"), cod = fn(a, "cobrosBancoCodigo"), con = fn(a, "cobrosConectar");
  const orden = (s, ...x) => { let i = -1; return x.every((y) => { const k = s.indexOf(y, i + 1); if (k < 0) return false; i = k; return true; }); };
  if (!orden(abre, "await entrar(id)", "const acct = ", "if (!(await esElDueno(a))) return", "const mal = await gastarCodigoBanco(a,", "if (mal) return { ok: false, mensaje: mal };", "await avisarBancoAbierto(a);", "pasarela.cuentaPanel(")) falla(G, A, 0, "abrir la cuenta en Stripe no pide, en orden, ser el dueño, el código y el aviso");
  if (!/owner_user_id is null or cuenta_que_queda\(owner_user_id\) = cuenta_que_queda\(\$2::uuid\)/.test(abre)) falla(G, A, 0, "la cuenta que se abre no se comprueba que sea de quien pide");
  // 25 dic · Lo mismo en TODAS las lecturas de la cuenta de este archivo (abrir, conectar y lo que venga), no en una cualquiera: con tres iguales, quitarla de otra no se veía.
  const cuentas = a.match(/select stripe_account_id\b[^`]*? from stripe_accounts\b[^`]*`/g) ?? [];
  if (cuentas.length < 3 || cuentas.some((x) => !/where business_id = \$1 and \(owner_user_id is null or cuenta_que_queda\(owner_user_id\) = cuenta_que_queda\(\$2::uuid\)\)`$/.test(x))) falla(G, A, 0, "una lectura de la cuenta de cobro no comprueba que sea de quien pide");
  // 24 dic · «Conectar» también la lee, antes y después de crearla: cada lectura lleva la misma comprobación (la de «Cambiar banco» sola dejaba pasar esta).
  const DE_QUIEN = /select stripe_account_id as a(?:, charges_enabled as on)? from stripe_accounts where business_id = \$1 and \(owner_user_id is null or cuenta_que_queda\(owner_user_id\) = cuenta_que_queda\(\$2::uuid\)\)/g;
  for (const [n, s, min] of [["cobrosConectar", con, 2], ["cobrosStripe", abre, 1]]) { const k = (s.match(DE_QUIEN) ?? []).length; if (k < min || k !== (s.match(/select stripe_account_id\b/g) ?? []).length) falla(G, A, 0, `${n}: lee la cuenta de cobro sin comprobar que sea de quien pide`); }
  if (!orden(cod, "await entrar(id)", "if (!(await esElDueno(a))) return", "return pedirCodigoBanco(a.yo.phone);")) falla(G, A, 0, "el código del banco lo pide otro, o sale a otro teléfono");
  if (!orden(con, "await actualizarCuenta(a.negocio.id);", "if (await cuentaProtegida(a.negocio.id)) return no(", "if (!(await cuentaSigueSinBanco(a.negocio.id, acct))) return", "pasarela.cuentaEnlace(")) falla(G, A, 0, "«Conectar» abre una cuenta que ya recibe: se cambia el banco sin código");
  pide(L, l, /if \(a\.soloVer\) return false;/, "la vista del equipo pasa por dueño");
  pide(L, l, /else cuenta_que_queda\(b\.owner_user_id\) = cuenta_que_queda\(\$2::uuid\) end as si/, "el dueño no es la persona que dice el negocio");
  pide(L, l, /m\.kind = 'owner' and m\.status = 'active'/, "alguien del equipo pasa por dueño");
  pide(L, l, /charges_enabled or payouts_enabled or bank_last4 is not null as si/, "una cuenta con su banco puesto no cuenta como protegida");
  pide(L, l, /consumirCodigo\(c, a\.yo\.phone, "bank_change", codigo\)/, "el código no se gasta, o vale uno de otra cosa");
  pide(L, l, /if \(v !== "ok"\) return .{0,220}insert into audit_entries .{0,160}'cobros\.cambiar_banco'/, "el cambio de banco no queda en la auditoría, o queda sin código");
  pide(L, l, /avisar\(a\.yo\.id, "biz_banco_abierto"/, "el dueño no recibe el aviso en la campana y la app");
  pide(L, l, /and email_verified .{0,1200}tpl: "bank_change"/, "el dueño no recibe el correo, o sale a uno sin verificar");
  pide(P, lee(P), /dueno: await \(await import\("@\/lib\/banco-cobro"\)\)\.esElDueno\(acc\)/, "la pantalla decide sola quién es el dueño");
  pide(C, c, /l: E2\("Cambiar banco", "Change bank"\), v: "secondary", icon: "card", off: c\.pending \|\| !dueno/, "«Cambiar banco» se deja tocar a quien no es el dueño");
  pide(C, c, /\(protegida \? pedirCodigo : conectar\)\(\)/, "una cuenta a la que Stripe le pide un dato se queda sin cómo terminarla");
  pide(C, c, /off: c\.pending \|\| \(protegida && \(!dueno \|\| F\.d\.abierto\)\), onClick: protegida \? pedirCodigo : conectar/, "una cuenta a medias se queda sin cómo terminarla, o una con banco se sigue sin código");
  pide("packages/db/migrations/1147_cambiar_banco_con_codigo.sql", readFileSync("packages/db/migrations/1147_cambiar_banco_con_codigo.sql", "utf8"), /'biz_banco_abierto', 'crit', null,/, "el aviso del banco se puede apagar");
  // El panel de Stripe de una cuenta se abre en un solo sitio.
  for (const f of execSync("git ls-files -z 'apps/web/app/*.ts' 'apps/web/app/*.tsx'", { encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(Boolean)) if (f !== A && /\bcuentaPanel\(/.test(lee(f))) falla(G, f, 0, "abre el panel de Stripe por otro camino (sin dueño ni código)");
}
