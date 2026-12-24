// 24 dic · Guardián dineroDeLaSilla (S-105): con sillas rentadas, el depósito de una cita es de quien renta la silla, y así se dice y se avisa (dinero, permisos y datos: CE, nace con su «al revés»).
//   (1) De quién es lo dice un solo sitio (lib/dinero-silla.ts): la propia cita y, en las de antes, si quien la atiende renta. Al panel sale solo el nombre y si es de quien mira.
//   (2) Cobros: la semana y el arrastre suman solo lo del negocio; de un depósito ajeno no salen la comisión, la tarjeta ni la disputa; la página dice quién mira; la fila de una cita abre la cita.
//   (3) El detalle y la lista de citas dicen de quién es, y «se queda contigo» solo sale si es de quien lee.
//   (4) La disputa de una cita le llega a quien tiene el dinero, habla de la cita y la abre; en lo delicado, el aviso neutro, con la única lista (la de la base).
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesDineroDeLaSilla.cjs. Lo que pasa de verdad: pruebas/e2e/silla-deposito.cjs.
const G = "dineroDeLaSilla";
export const NOMBRE = G;
export function dineroDeLaSilla({ readFileSync, existsSync, falla, sinComent }) {
  const L = "apps/web/lib", P = "apps/web/app/panel", S = `${L}/dinero-silla.ts`, CO = `${L}/cobros.ts`, CP = `${L}/citas-panel.ts`, DI = `${L}/disputas.ts`, CT = `${P}/Citas.tsx`, CB = `${P}/Cobros.tsx`, PG = `${P}/[id]/[[...r]]/page.tsx`, M = "packages/db/migrations/0624_aviso_disputa_de_cita.sql";
  for (const f of [S, CO, CP, DI, CT, CB, PG, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la regla del depósito de la silla");
  const de = (f, n) => { const t = sinComent(f), i = t.search(new RegExp(`function ${n}\\(`)); if (i < 0) { falla(G, f, 0, `${n}: esa función no existe`); return ""; } return t.slice(i, t.indexOf("\n}", i)); };
  const pide = (t, f, x, que) => { if (!t.includes(x)) falla(G, f, 0, que); };
  // (1)
  const s = sinComent(S);
  pide(s, S, "coalesce(${o}.details->>'cuenta', case when ${m}.kind = 'renter' then 'silla' end, 'negocio') = 'silla'", "de quién es el depósito: lo que guardó la cita y, sin el dato, la silla de quien la atiende");
  pide(s, S, "jsonb_build_object('nombre', coalesce(${m}.display_name, ''), 'mia', coalesce(${m}.user_id::text = ${quien}::text, false)) end", "al panel sale solo el nombre y si es de quien mira");
  // (2)
  const cp = de(CO, "cobrosPanel"), NO = "p.transfer_group is null and not ${PAGO_DE_SILLA(\"p.operation_id\")}";
  pide(cp, CO, NO, "Cobros: la semana suma solo lo del negocio"); pide(de(CO, "arrastreDeViajes"), CO, NO, "el arrastre suma solo lo del negocio");
  pide(cp, CO, "const ajena = !!r.silla && !r.silla.mia;", "Cobros: es ajeno si es de una silla y no de quien mira");
  for (const x of ["comision: ajena ? 0 : r.comision", "servicio: ajena ? 0 : r.servicio", "tarjeta: !ajena && r.brand", "disputa: ajena ? null : r.disputa"]) pide(cp, CO, x, `Cobros: del depósito de otra persona no sale lo de su cobro (${x.split(":")[0]})`);
  const pg = sinComent(PG);
  for (const x of ["cobrosPanel(d.id, acc.yo.id)", "citasVivas(d.id, acc.yo.id)", ": null, acc.yo.id) : undefined, f: fC, q,"]) pide(pg, PG, x, "la página dice quién mira (la sesión, nunca la pantalla)");
  const cb = sinComent(CB);
  pide(cb, CB, 'appointment: { t: ["Cita", "Booking"], det: "cita" }', "la fila de una cita en Cobros abre la cita"); pide(cb, CB, "p.silla && !p.silla.mia ?", "la fila de Cobros dice de quién es el depósito");
  // (2b) S-118 · La ficha de dinero del Super Admin y el archivo del negocio: tampoco suman lo de las sillas, y dicen de quién es.
  const AD = `${L}/admin-dinero.ts`, EX = `${L}/datos/exportar.ts`, ad = de(AD, "datosDinero"), ex = sinComent(EX);
  pide(ad, AD, "created_at > now() - interval '90 days' and not ${PAGO_DE_SILLA(\"p.operation_id\")}`", "Super Admin › Dinero: lo cobrado en 90 días suma lo de las sillas");
  pide(ad, AD, "p.captured_at > now() - interval '50 days' and not ${PAGO_DE_SILLA(\"p.operation_id\")}", "Super Admin › Dinero: los pagos semanales al banco suman lo de las sillas");
  pide(ad, AD, "case when ${EN_SILLA(\"o\", \"m\")} then coalesce(m.display_name, '—') end as silla", "Super Admin › Dinero: la lista de cobros no dice cuál es de una silla");
  pide(ex, EX, "where p.business_id = $1 and not ${PAGO_DE_SILLA(\"p.operation_id\")}", "el archivo del negocio lleva entre sus cobros los de las sillas");
  pide(ex, EX, "filter (where (${EN_SILLA(\"o\", \"m\")}) is not true))::int as total_cents", "el archivo del negocio suma en sus clientes lo que cobró una silla");
  pide(ex, EX, "end as cobra_quien_renta_silla", "el archivo del negocio no dice qué citas cobra quien renta una silla");
  // (3)
  const c = sinComent(CP), t = sinComent(CT);
  if ((c.match(/SILLA_VISTA\("o", "m", `\$\$\{n\}`\)/g) ?? []).length !== 1 || (c.match(/\$\{COLS\(\d\)\}/g) ?? []).length !== 3) falla(G, CP, 0, "las tres lecturas de citas traen de quién es el depósito");
  pide(c, CP, "dep: r.dep, silla: r.silla,", "el detalle de la cita trae de quién es el depósito");
  pide(t, CT, "const deOtra = (x: FilaCita): string | null => (x.silla && !x.silla.mia ? x.silla.nombre : null);", "de quién es, según el servidor");
  pide(t, CT, "...notaSilla(c, x),", "el detalle dice quién tiene el depósito");
  for (const l of t.split("\n")) if (/deposit stays with you/.test(l) && !/deOtra\(x\) \? /.test(l)) falla(G, CT, 0, "«se queda contigo» solo sale si el depósito es de quien lee");
  if ((t.match(/ya está pagado\)/g) ?? []).length !== 3) falla(G, CT, 0, "«el depósito ya está pagado» pasa por depPagado (fuera de Auto y Hogar, que no rentan sillas)");
  // (4)
  const a = de(DI, "avisarDeCita");
  pide(a, DI, '${OPERACION_DELICADA("o")} as neutro, ${EN_SILLA("o", "m")} as silla', "el aviso de una disputa pregunta de quién es el dinero y si es delicado, con las reglas de la casa");
  pide(a, DI, "const tpl = x.neutro ? neutro : siempre", "en lo delicado, el aviso neutro");
  pide(a, DI, "if (!x.silla) return A.avisarNegocio(d.biz, tpl, vars, { href: cita, ref, unaVez });\n  if (!x.uid) return undefined;", "al dueño solo si el dinero es del negocio");
  pide(a, DI, "m.id = coalesce(o.member_id, (select z.de_member from cita_relevos z where z.operation_id = o.id", "si quien rentaba la silla ya no está, la disputa le llega igual: el dinero es suyo");
  pide(a, DI, "A.avisar(x.uid, tpl, vars,", "el de una silla, a quien la renta"); pide(a, DI, "cita = `/panel/${d.biz}/hoy?det=cita:${x.num}`", "el enlace abre esa cita"); pide(a, DI, "equipo_hoy_puede(o.business_id, m.user_id, '{ord}')", "su enlace al panel, solo si lo abre");
  for (const [n, x] of [["avisarDisputa", "CITA_ABRE"], ["avisarCierreDisputa", "CITA_FIN"], ["avisarCorreccion", "CITA_FIN"]]) { const b = de(DI, n), i = b.indexOf("avisarDeCita("), j = b.indexOf("avisarNegocio("); if (i < 0 || i > j || !b.includes(`${x}, {`) || !/!== null\) return/.test(b)) falla(G, DI, 0, `${n}: una cita va primero por avisarDeCita`); }
  const m = readFileSync(M, "utf8");
  for (const k of ["biz_cita_disputa", "biz_cita_disputa_fin", "biz_sal_disputa", "biz_sal_disputa_fin"]) { const f = m.slice(m.indexOf(`('${k}',`)).split("}')")[0]; if (!m.includes(`('${k}',`) || /pedido|\border\b/.test(f) || (k.startsWith("biz_sal") && (/\{(num|monto|cliente|servicio)\}/.test(f) || !/true, true, 'negocio'/.test(f)))) falla(G, M, 0, `${k}: habla de la cita; el neutro, sin número ni monto y privado en la pantalla bloqueada`); }
}
