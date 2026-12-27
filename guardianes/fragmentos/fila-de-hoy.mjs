// 24 dic (C-11a) · Guardián filaDeHoy (permisos y datos personales: CE, nace con su «al revés»). Afirma:
//   (a) El cliente ve cuántos hay delante, nunca quiénes; contesta y sale solo de SU lugar, con la persona de la sesión.
//   (b) Quien atiende («Hoy y pedidos») lee la lista y la mueve, en SU negocio; quien solo lleva los ajustes no lee a nadie. De una persona con cuenta sale el nombre y la inicial: nunca su
//       teléfono ni su id. Cada paso queda en la auditoría sin el nombre de nadie.
//   (c) El nombre que se escribe en la puerta se borra a las 24 horas.
//   (d) Una fila viva por persona y un tope por día, con candado; anotarse es solo mientras el restaurante recibe.
//   (e) El equipo ve cuántos, no quiénes.
// Al revés: pruebas/alreves/alrevesFilaDeHoy.cjs. Contra la base: pruebas/e2e/fila-hoy-base.cjs.
import { readFileSync } from "node:fs";
export const NOMBRE = "filaDeHoy";

export function filaDeHoy({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", L = `${W}/lib/fila-hoy.ts`, AC = `${W}/app/(app)/n/[id]/acciones-fila.ts`, AP = `${W}/app/panel/acciones-fila.ts`, PG = `${W}/app/panel/[id]/[[...r]]/page.tsx`, AD = `${W}/lib/admin-negocios.ts`,
    Q = "packages/db/migrations/0869_fila_hoy.sql";
  for (const f of [L, AC, AP, PG, AD, Q]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la fila de hoy");
  const no = (f, t) => falla(G, f, 0, t), de = (s, n) => { const i = s.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 1 + j); };
  const l = sinComent(L), pub = de(l, "filaPublica"), yo = de(l, "anotarme"), con = de(l, "contestarFila"), pan = de(l, "filaPanel"), paso = de(l, "pasoFila"), pue = de(l, "anotarEnPuerta"), bar = de(l, "barrerFila"), ac = sinComent(AC), ap = sinComent(AP);

  // (a)
  if (!pub || /guest_name|first_name|last_name|phone/.test(pub)) no(L, "el cliente ve cuántos hay delante, nunca quiénes");
  if ((con.match(/where id = \$1::bigint and user_id = \$2::uuid and status/g) ?? []).length !== 2) no(L, "contesta y sale solo de su propio lugar");
  if (!/anotarme\(u\.id, /.test(ac) || !/contestarFila\(u\.id, /.test(ac) || (ac.match(/await mismoOrigen\(\)/g) ?? []).length !== 2) no(AC, "la persona es la de la sesión");

  // (b)
  if (!/const f = !conGente \? \[\] : /.test(pan) || !/filaPanel\(d\.id, ord && !acc\.soloVer\)/.test(sinComent(PG))) no(L, "quien solo lleva los ajustes no lee quién está en la fila");
  if (!/where q\.business_id = \$1 and/.test(pan) || /phone|email|q\.user_id::text|q\.user_id as/.test(pan) || !/left\(u\.last_name, 1\)/.test(pan)) no(L, "de cada persona sale el nombre y la inicial, solo en su negocio");
  if ((paso.match(/where id = \$1::bigint and business_id = \$2 and status/g) ?? []).length !== 3) no(L, "cada paso es sobre la fila de ESE negocio y su estado");
  for (const [f, parte] of [["filaPaso", "ord"], ["filaPuerta", "ord"], ["filaPausa", "ord"], ["filaAjustes", "cat"]]) if (!new RegExp(`const a = await entrar\\(id, "${parte}"\\);\\s*if \\(!a\\) return SIN_ACCESO;`).test(de(ap, f)) || !/auditar\(c, a, /.test(de(ap, f))) no(AP, `${f}: el permiso «${parte}» y la auditoría`);
  if (!/await mismoOrigen\(\)/.test(de(ap, "entrar")) || !/accesoPanel\(id, parte\)/.test(de(ap, "entrar"))) no(AP, "el acceso es el de ese negocio, desde la app");
  if (/auditar\(c, a, "fila\.anotar", \{[^}]*nombre/.test(ap)) no(AP, "la auditoría no guarda el nombre de nadie");

  // (c)
  if (!/update walkin_queue set guest_name = null where guest_name is not null and joined_at < now\(\) - interval '24 hours'/.test(bar)) no(L, "el nombre de la puerta se borra a las 24 horas");

  // (d)
  const iP = yo.indexOf("hashtext('persona:'"), iL = yo.indexOf("hashtext('fila:'"), iI = yo.indexOf("insert into walkin_queue");
  if (iL < 0 || iP < iL || iI < iP || !/if \(n\.viva\) return no\(/.test(yo) || !/n\.aqui >= FILA_DIA_LOCAL \|\| n\.total >= FILA_DIA_TOTAL/.test(yo)) no(L, "una fila viva por persona y un tope del día, con el candado puesto");
  if (!/if \(!l \|\| !ofrece\(l\)\) return no\(/.test(yo) || !/if \(!l\.abierto\) return no\(/.test(yo) || !/if \(l\.pausa\) return no\(/.test(yo) || !/const ofrece = \(l: Local\) => l\.activo && l\.pro && l\.on && !l\.off;/.test(l)) no(L, "se anota solo mientras el restaurante recibe");
  if (!/create unique index[^;]*walkin_queue[^;]*\(user_id\)[^;]*where/.test(readFileSync(Q, "utf8"))) no(Q, "una fila viva por persona también en la base");
  if (!/insert into walkin_queue \(city_id, business_id, guest_name, party_size, added_by\) values/.test(pue) || !/if \(\/\\d\{5,\}\/\.test\(n\.replace\(/.test(pue)) no(L, "en la puerta se pide solo el nombre: un teléfono no entra");

  if (!/if \(!l\.abierto\) return no\(/.test(pue)) no(L, "en la puerta también se anota solo con el local abierto");
  if (!/cuenta_estado\(u\.status, u\.status_until\) not in \('active', 'muted'\)/.test(bar) || !/b\.status <> 'active'/.test(bar)) no(L, "una cuenta o un local que ya no está activo sale de la fila");

  // (e)
  const ad = sinComent(AD), x = [...ad.matchAll(/\(select ([^()]*(?:\([^()]*\))?[^()]*) from walkin_queue/g)];
  if (x.length !== 4 || x.some((y) => !/^count\(\*\)/.test(y[1]))) no(AD, "el equipo ve cuántos hay en la fila, no quiénes");
}
