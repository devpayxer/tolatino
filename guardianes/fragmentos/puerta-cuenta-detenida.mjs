// 24 dic (Seguridad · S-129 · 1370) · Guardián puertaCuentaDetenida. La puerta mira la cuenta de quien la abre, con la misma regla que la sesión de la app:
//   (1) la base: abrir, escanear, leer y subir lo guardado preguntan por cuenta_entra, y las pantallas se enteran al cambiar el estado;
//   (2) el servidor: el en vivo lo mira en cada cambio, y sin sesión distingue la cuenta detenida: el teléfono borra la lista y guarda lo escaneado;
//   (3) el organizador lo ve, sin el motivo; otro portero no.
// Al revés: pruebas/alreves/alrevesPuertaCuentaDetenida.cjs. Lo que pasa de verdad: pruebas/e2e/puerta-cuenta-detenida.cjs.
import { readdirSync } from "node:fs";
const G = "puertaCuentaDetenida";
export const NOMBRE = G;
export function puertaCuentaDetenida({ falla, sinComent, ultimaFn, readFileSync }) {
  const M = "packages/db/migrations/1370_puerta_cuenta_que_entra.sql", W = "apps/web/", PZ = W + "app/(puerta)/puerta/", CU = W + "lib/cuenta.ts", EQ = W + "lib/puerta-equipo.ts", PU = W + "lib/puerta.ts", PS = W + "lib/puerta-sync.ts", V = W + "app/api/puerta/vivo/route.ts", EV = W + "app/panel/EventosPuerta.tsx";
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), lee = (f) => uno(sinComent(f)), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); }, fn = (n, re, m) => pide(M, uno(ultimaFn(n) ?? ""), re, m);
  // (1)
  fn("cuenta_entra", /u\.id = p_user and cuenta_estado\(u\.status, u\.status_until\) in \('active', 'muted'\)\)/, "cuenta_entra no es la regla de la sesión de la app");
  pide(CU, lee(CU), /x\.expires_at > now\(\) and cuenta_estado\(u\.status, u\.status_until\) in \('active', 'muted'\)/, "la sesión de la app cambió de regla: cuenta_entra tiene que decir lo mismo");
  fn("puerta_puede", /where d\.id = fid and cuenta_entra\(uid\) and /, "una cuenta detenida abre o escanea");
  // Ningún «or» suelto en su «where»: dejaría entrar sin mirar la cuenta.
  { const t = uno(ultimaFn("puerta_puede") ?? ""), w = t.slice(t.indexOf("where d.id = fid")); let n = 0, suelto = false; for (const x of w.match(/\(|\)|\bor\b/gi) ?? []) { if (x === "(") n++; else if (x === ")") { if (--n < 0) break; } else if (n === 0) suelto = true; } if (suelto) falla(G, M, 0, "una cuenta detenida abre o escanea por un «or» suelto"); }
  for (const f of readdirSync("packages/db/migrations")) if (f > "1370" && /(drop trigger[^;]*|disable trigger )users_puerta_cuenta(?![^;]*;\s*create trigger users_puerta_cuenta)/i.test(uno(readFileSync("packages/db/migrations/" + f, "utf8"))) && !f.startsWith("1370_")) falla(G, "packages/db/migrations/" + f, 0, "la pantalla abierta no se entera");
  fn("puerta_acceso", /puerta_puede\(s\.event_date_id, uid, s\.door_staff_id\)/, "una cuenta detenida abre o escanea");
  fn("puerta_sesion_cola", /if not cuenta_entra\(p_user\) then raise exception 'puerta_cuenta.*if s\.ended_by in \('removed', 'revoked'\)/, "una cuenta detenida sube lo guardado sin señal");
  pide(M, uno(readFileSync(M, "utf8")), /create trigger users_puerta_cuenta after update of status on users for each row when \(old\.status is distinct from new\.status\) execute function users_puerta_cuenta\(\)/, "la pantalla abierta no se entera");
  fn("users_puerta_cuenta", /pg_notify\('puerta', x\.f\) from .*s\.user_id = new\.id/, "la pantalla abierta no se entera");
  // (2)
  pide(V, lee(V), /equipo_hoy_puede\(\$1, \$2::uuid, '\{evt\}'\) and cuenta_entra\(\$2::uuid\) as si/, "el Monitor en vivo sigue con la cuenta detenida");
  pide(CU, lee(CU), /export async function cuentaDetenida\(\).*from sessions s where s\.token_hash = \$1 and not cuenta_entra\(s\.user_id\)`, \[huellaToken\(t\)\]/, "no se distingue la cuenta detenida de una sesión que terminó");
  pide(W + "app/api/puerta/paquete/route.ts", lee(W + "app/api/puerta/paquete/route.ts"), /if \(!u && \(await cuentaDetenida\(\)\)\) return NO\([^;]*401, \{ cerrada: true, ajena: true \}\); if \(!u\) return/, "el teléfono no borra la lista de una cuenta detenida");
  const es = lee(W + "app/api/puerta/escanear/route.ts");
  if (!/if \(!u && \(await cuentaDetenida\(\)\)\) return NO\([^;]*401, true, true\); if \(!u\) return/.test(es) || !/\.\.\.\(ajena \? \{ ajena: true \} : \{\}\)/.test(es)) falla(G, W + "app/api/puerta/escanear/route.ts", 0, "el teléfono no borra la lista de una cuenta detenida");
  pide(PS, lee(PS), /if \(\/puerta_cuenta\/\.test\(m\)\) return no\([^;]*\{ cerrada: true, ajena: true \}\)/, "detenida a mitad de la subida, el teléfono no se entera");
  for (const f of ["page.tsx", "s/[sesion]/page.tsx"]) pide(PZ + f, lee(PZ + f), /if \(!u && \(await cuentaDetenida\(\)\)\) return <PuertaCerrada es=\{lang === "es"\} cuenta \/>;.*redirect\(/, "la app la manda a «Entrar» sin borrar la lista ni decir qué pasa");
  // (3)
  pide(EQ, lee(EQ), /f\.status = 'active' and not cuenta_entra\(f\.user_id\) as "sinCuenta"/, "el organizador ve activo a un portero que no puede entrar");
  pide(PU, lee(PU), /s\.ended_at is null and cuenta_entra\(s\.user_id\) as activa, s\.ended_at is null and now\(\) <= d\.ends_at \+ [^,]* and not cuenta_entra\(s\.user_id\) as "sinCuenta"/, "el Monitor da por abierta la puerta de una cuenta detenida, o cuenta de más cuando ya no trabaja ahí");
  pide(PU, lee(PU), /not puerta_acceso\(s\.id, s\.user_id\) and \(cuenta_entra\(s\.user_id\) or exists/, "el barrido cierra la puerta de una cuenta detenida y lo que contó sin señal se pierde");
  pide(PS, lee(PS), /puerta_sin_acceso\/\.test\(m\) && !\([^;]*cuenta_entra\(\$1::uuid\)[^;]*throw new Error\("puerta_cuenta"\)/, "detenida a mitad de la subida, el teléfono tira lo que contó");
  pide(PU, lee(PU), /portero_hasta\(f\.owner_change_at, d\.id\) and cuenta_entra\(f\.user_id\) and d\.doors_at between/, "se le avisa que hoy escanea a quien no puede entrar");
  if ((lee(EV).match(/p\.sinCuenta \? E2\("Su cuenta de To’Latino no puede entrar ahora/g) ?? []).length !== 2 || !/x\.sinCuenta \? E2\("Su cuenta de To’Latino no puede entrar ahora/.test(lee(EV))) falla(G, EV, 0, "el organizador no ve por qué dejó de funcionar");
  pide(PZ + "s/[sesion]/page.tsx", lee(PZ + "s/[sesion]/page.tsx"), /\(await equipo\(ctx\.fecha, ctx\.tz\)\)\.map\(\(x\) => \(\{ \.\.\.x, sinCuenta: false, cerradaPor: x\.sinCuenta \? "system" : x\.cerradaPor \}\)\)/, "otro portero se entera del estado de una cuenta");
}
