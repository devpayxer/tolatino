// 24 dic (Va-1f; docs/diseno/plan/venta-autos-completa.md §5 «Por estado, siempre dato», D9; DG, GU) · Guardián dealerReglasPorEstado:
// (1) el tope del cargo del dealer es el de SU estado y de cómo hace los papeles, y por encima el techo de la app; la base lo hace cumplir;
// (2) sin regla vigente no se pone ni se sube un cargo y no sale ningún pago: nunca un número por defecto ni el de otro estado;
// (3) toda cuenta de plan pasa por la tasa máxima del año de ese carro; (4) solo un Admin pone una regla, con fuente y auditoría, y no se corrige una puesta; (5) el equipo recibe el aviso.
// Al revés: pruebas/alreves/alrevesDealerReglasPorEstado.cjs. Prueba: pruebas/e2e/dealer-reglas-estado.cjs.
import { readFileSync } from "node:fs";
const G = "dealerReglasPorEstado";
export const NOMBRE = G;

export function dealerReglasPorEstado({ falla, sinComent }) {
  const A = "apps/web/lib/autos.ts", E = "apps/web/lib/dealer-estado.ts", D = "apps/web/lib/admin-dealer-estado.ts", W = "apps/web/app/admin/acciones-dealer-estado.ts", M = "packages/db/migrations/1051_reglas_del_dealer_por_estado.sql", B = "apps/web/lib/barrido.ts";
  const a = sinComent(A), e = sinComent(E), w = sinComent(W), d = sinComent(D), m = readFileSync(M, "utf8").replace(/--[^\n]*/g, "");
  const pide = (si, f, q) => { if (!si) falla(G, f, 0, q); };
  // (1)
  pide(/dealer_tope\(b\.city_id, s\.doc_electronic\) as suyo/.test(a) && /const tope = Math\.min\(b\.tope, b\.suyo \?\? b\.tope\);/.test(a), A, "el tope del cargo es el de su estado y nunca pasa del techo de la app");
  pide(/when p_electronic then \(r->>'alt'\)::int else least\(\(r->>'num'\)::int, \(r->>'alt'\)::int\) end/.test(m), M, "sin decir cómo hace los papeles vale el tope más bajo");
  pide(/suyo := dealer_tope\(ciudad, elec\);\s*if new\.doc_fee_cents > suyo then\s*raise exception/.test(m) && /if new\.doc_fee_cents > techo then\s*raise exception/.test(m), M, "la base rechaza un cargo por encima del tope del estado o del techo de la app");
  pide(/r\.scope = ci\.state and r\.topic = p_topic\s*where ci\.id = p_city and r\.as_of <= [^;]*? and r\.expires_on > /.test(m), M, "la regla es la de su propio estado y sin vencer");
  pide(/set doc_electronic = \$2, doc_fee_cents = least\(s\.doc_fee_cents, coalesce\(dealer_tope\(s\.city_id, \$2\), s\.doc_fee_cents\)\)/.test(a), A, "al pasar a papel, el cargo baja con el tope en el mismo toque");
  pide(/from businesses where id = \$1 and not exists \(select 1 from dealer_settings where business_id = \$1\) on conflict/.test(a), A, "la fila de la herramienta se crea solo si no existe: el candado del tope mira también un insert que no entra");
  // (2) y (3)
  pide(/if new\.doc_fee_cents > coalesce\(puesto, 0\) and dealer_regla\(ciudad, 'doc_fee'\) is null then\s*raise exception/.test(m), M, "sin la regla de su estado, la base tampoco deja poner ni subir un cargo");
  pide(/b\.fee \?\? \(b\.regla \? /.test(a), A, "sin la regla de su estado, lo que se dijo al publicar no nace como cargo");
  pide(/if \(v > h\.fee && !h\.topeRegla\) return err\(/.test(a), A, "sin el tope de su estado, un dealer no pone ni sube su cargo");
  pide(/if \(!r\) return null;/.test(e) && !/\?\? \d{3,}|return \d{3,}/.test(e), E, "sin regla no hay tasa máxima: ni un número por defecto");
  pide(/hoy - anioCarro <= r\.years \? r\.num : r\.alt/.test(e) && /anioCarro == null \? Math\.min\(r\.num, r\.alt\)/.test(e), E, "la tasa máxima cambia con el año del carro; sin año, la más baja");
  pide(/return max == null \|\| apr > max \? \{ est: null, bhph: null, no: \{ apr, max \} \} : p;/.test(a) && (a.match(/cuentaPlan\(/g) ?? []).length === 2, A, "todo plan pasa por la tasa máxima de su estado; sin ella, ningún pago");
  pide(/planDe\(h, p\.otd, x\.plan, x\.year\)/.test(a), A, "el plan se mira con el año de ese carro");
  pide(/if \(pl && sinPago\) return/.test(a), A, "un plan propio por encima de la tasa no se guarda y dice por qué");
  pide(/from dealer_rules r join cities ci on ci\.state = r\.scope/.test(a) && /\$\{x\.reglas \?\? "-"\}/.test(a), A, "un cambio o un vencimiento de regla rehace los totales de todos");
  // S12 · Sin el impuesto de su ciudad, borrador: ni sale ni enseña un total.
  pide(/planDe\(h, puerta\.otd, espera \? \{ off: true \} : plan, year\)/.test(a) && /return espera \? \{ ok: true, id \} : \{ ok: true, id, puerta \};/.test(a) && /set status = 'hidden', waits_tax = true/.test(a), A, "sin el impuesto de su ciudad el carro queda en borrador, sin total ni pago");
  pide(/if \(visibleCarro\(st\) && \(await herramientaAutos\(negocio, c\)\)\?\.taxBp == null\) \{[^}]*?waits_tax = true[^}]*? return err\(/.test(a) && /check \(not waits_tax or status = 'hidden'\)/.test(readFileSync("packages/db/migrations/1052_carro_en_borrador_sin_impuesto.sql", "utf8")), A, "un borrador que espera el impuesto no se enseña: ni el servidor ni la base lo dejan");
  // D2 y D3 · El estimado para quien compra: aparte, del servidor, con la regla del estado que elige; sin ella, sin número. Nunca escribe.
  const T = "apps/web/lib/autos-para-ti.ts", TC = "apps/web/lib/autos-para-ti-comun.ts", U = "apps/web/app/(app)/n/[id]/ParaTi.tsx", t = sinComent(T), tc = sinComent(TC), u = sinComent(U);
  pide(/const tasaBp = casa \? propia : !r \? null :/.test(tc) && /if \(tasaBp == null \|\| /.test(tc) && /cambio > c\.precio\) return null/.test(tc), TC, "sin el impuesto de ese estado no hay estimado, y un cambio que pasa del precio tampoco");
  pide(/r\.scope = \$2 and r\.topic = 'car_tax'/.test(t) && /r\.expires_on > /.test(t) && /CONTROL_OK\("i"\)/.test(t) && /\(cambio > 0 && !x\.trade\)/.test(t) && !/\b(update|insert into|delete from)\b/.test(t), T, "el estimado usa la regla vigente del estado que se elige, solo de un carro que se ve, y no escribe nada");
  pide(/Es un estimado: el precio del anuncio no cambia\./.test(u) && /Total estimado para ti/.test(u), U, "el estimado dice que lo es y que el anuncio no cambia");
  // (4)
  pide(/if \(!s \|\| s\.role !== "admin"\) return no\(/.test(w) && w.indexOf('s.role !== "admin"') < w.indexOf("insert into dealer_rules") && /if \(fuente\.length < 3\) return no\(/.test(w) && /action: "catalogo\.dealer_regla\.poner"/.test(w), W, "solo un Admin pone una regla, con su fuente y su auditoría");
  pide(/if \(ya\?\.luego\) return E2\(/.test(w) && /as_of > \$3::date as luego/.test(w), W, "una regla con fecha anterior a la que manda no se guarda como si mandara");
  pide(/bajarAlTope\(c, x\.st\)/.test(w) && /action: "autos\.cargo\.bajado_al_tope"/.test(w), W, "los cargos que pasan bajan en la misma transacción, cada uno en la auditoría");
  pide(/revoke update, delete on dealer_rules from tolatino_app;/.test(m) && !/(update|delete from) dealer_rules/.test(a + w + d), M, "una regla puesta no se cambia ni se borra: se pone otra");
  // (5)
  pide(/avisarReglasDealer\(\)/.test(sinComent(B)) && /else if \(r\.vieja\)/.test(d) && /else if \(r\.vencida\)/.test(d) && /if \(!r\) L\.push/.test(d), D, "el equipo recibe el aviso si una regla falta, vence o es del año pasado");
}
