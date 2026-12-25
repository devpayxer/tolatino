// 24 dic (TIE-0 · S4; docs/diseno/plan/tiendas-completa.md, decisión FL; dinero y permisos: nace con su «al revés») · Guardián apartadoSoltado.
// Soltar un apartado ya confirmado (la tienda o el equipo). Afirma, en apps/web:
//   (a) quién: la tienda por la puerta del panel con «Hoy y pedidos», y con dinero en la app además «Cobros», mirado con los candados puestos; el equipo con
//       tx:aprobar, en las ciudades de su rol y nunca lo suyo;
//   (b) qué: solo lo confirmado que no ha salido y que no es un encargo; candados cobros → plan → apartado, y la auditoría en la misma transacción;
//   (c) el dinero: un plan soltado no deja cargo y vuelve todo; lo que se debe queda escrito (seDebe) antes de soltar; lo que ya no está no vuelve a las existencias;
//   (d) pagar una cuota mira el estado del plan con el candado puesto, y la reparación no suelta el abono de un cambio propuesto (D4);
//       y una cuota retenida de un plan cancelado se suelta, nunca se cobra;
//   (e) el texto libre de la tienda no sale en el aviso.
// Al revés: pruebas/alreves/alrevesApartadoSoltado.cjs. De punta a punta: pruebas/e2e/tie0-soltar.cjs.
export const NOMBRE = "apartadoSoltado";

export function apartadoSoltado({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", S = `${W}/lib/apartado-soltar.ts`, A = `${W}/app/panel/acciones-apartados.ts`, L = `${W}/lib/layaway.ts`;
  for (const f of [S, A, L]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza de soltar un apartado");
  const no = (f, t) => falla(G, f, 0, t), s = sinComent(S), a = sinComent(A), l = sinComent(L);
  const fn = (t, n) => { const i = t.search(new RegExp(`async function ${n}\\b`)), j = i < 0 ? -1 : t.indexOf("\n}", i); return i < 0 ? "" : t.slice(i, j); };
  const en = (t, ...xs) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return false; i = j; } return true; }; // todo, y en ese orden

  const p = fn(a, "apartadoSoltar");
  if (!en(p, "mismoOrigen()", 'accesoPanel(id, "ord")', "if (!x) return SIN;", "soltarApartadoNegocio(")) no(A, "apartadoSoltar: por la puerta del panel, con «Hoy y pedidos»");
  if (!p.includes('const cobros = x.kind === "owner" || x.partes.includes("all") || x.partes.includes("pay");') || !/negocio: x\.negocio\.id, userId: x\.yo\.id, cobros,/.test(p)) no(A, "apartadoSoltar: «Cobros» lo dice la sesión, y el negocio también");
  if (!/\(c\) => c\.query\(\s*`insert into audit_entries/.test(p)) no(A, "apartadoSoltar: la auditoría va en la misma transacción");
  const e = fn(s, "soltarApartadoEquipo"), n = fn(s, "soltar");
  if (!/^[^\n]*\n\s+if \(!s\.puede\("tx", "aprobar"\)\) return no\(/.test(e) || !e.includes("ciudades: s.ciudadesRol")) no(S, "el equipo: primero tx:aprobar, y solo las ciudades de su rol");
  if (!n.includes("($2::text is null or o.business_id = $2) and (cardinality($3::text[]) = 0 or o.city_id = any($3::text[]))")) no(S, "solo un apartado de ese negocio (o de las ciudades de ese rol)");
  if (!/if \(q\.k === "equipo"\) \{\s+if \(await esSuPersona\([^\n]*return no\([^\n]*\s+if \(await esSuNegocio\([^\n]*return no\(/.test(n)) no(S, "nadie del equipo suelta lo suyo ni lo de su negocio");
  if (!en(n, "from payments where operation_id = $1::bigint order by payments.id for update", "from layaway_plans where operation_id = $1::bigint for update", "for update of o")) no(S, "los candados: cobros, plan y apartado, en ese orden");
  const tras = n.slice(n.indexOf("for update of o"));
  for (const [t, d] of [["if (z.enc) return no(", "un encargo tiene su propio «Cancelar»"], ['if (z.st !== "confirmed") return no(', "solo se suelta lo confirmado"], ['if (z.etapa === "on_the_way") return no(', "lo que ya salió no se suelta"],
    ['if (q.k === "negocio" && (z.app || o.plan) && !q.cobros) return no(', "con dinero en la app hace falta «Cobros»"], ["if (z.paga) return no(", "no se suelta mientras se cobra una cuota"]])
    if (!en(tras, t, "update operations set status = 'cancelled'")) no(S, `${d}, mirado con los candados puestos`);
  if (!en(tras, "await seDebe(c, { opId: o.id, idem: llave,", "update operations set status = 'cancelled'") || /seQueda/.test(tras)) no(S, "lo que se debe devolver queda escrito antes de soltarlo, entero");
  if (!en(tras, "\n  });", "await saldar(llave)", "await dicho(llave)")) no(S, "el dinero se mueve con lo ya escrito, después de guardar");
  if (!/update layaway_plans set status = 'cancelled'[^`]*fee_kept_cents = 0[^`]*status in \('pending', 'active', 'late', 'paid'\)/.test(tras)) no(S, "un plan soltado no deja cargo: vuelve todo lo abonado");
  if (!en(tras, "await volver(c, o.id, sin);", "auditar(c,", "await alGuardar?.(c);", "\n  });")) no(S, "las existencias y la auditoría, en la misma transacción");
  if ((fn(s, "volver").match(/and not \(l\.id = any\(\$2::bigint\[\]\)\)/g) ?? []).length !== 2) no(S, "lo que ya no está no vuelve a las existencias");
  const br = sinComent(`${W}/lib/barrido.ts`);
  if (!en(br, '["soltados", async () => (await import("./apartado-soltar")).barrerSoltados()]', '["deudas", ')) no(`${W}/lib/barrido.ts`, "el aviso que no quedó se manda antes de «deudas»");
  if (!/await avisar\(q, o, numero, motivoCxNegTexto\(mo\.m, null\),/.test(n)) no(S, "el texto libre no sale en el aviso");
  if (!/export const planTomado = [^\n]*`select status as st from layaway_plans where operation_id = \$1::bigint for update`/.test(l) || !/const vivo = await planTomado\(c, x\.op\);(?:(?!retenerPedido|\bcob\.)[\s\S]){0,900}?\n\s+if \(vivo === "cancelled"\) return [^\n]*\n\s+if \(vivo !== "active" && vivo !== "late"\) return no\(/.test(fn(l, "pagarCuota"))) no(L, "pagarCuota: el estado del plan se mira con el candado puesto, antes de retener");
  const rp = fn(l, "repararPlanes"), sc = fn(l, "soltarCuotas");
  if (!/if \(x\.kind === "balance" && x\.lst === "cancelled"\) await soltarCuotas\(x\.op\);\s+else if \(x\.kind === "balance"\) await liquidarCuota\(/.test(rp) || !en(fn(l, "reembolsarPlan"), "await soltarCuotas(opId);", "await deberPlan(") || !/lp\.status = 'cancelled'/.test(sc) || !/interval '10 minutes'/.test(sc) || /liquidarCuota/.test(sc)) no(L, "un plan cancelado no cobra la cuota que quedó retenida: la suelta");
  if (!rp.includes('else if (["cancelled", "declined", "expired"].includes(x.ost) && !x.debe)')) no(L, "repararPlanes: con un cambio propuesto el abono sigue retenido (D4)");
}
