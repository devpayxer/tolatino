// 23 dic (Equipo E-3, docs/diseno/plan/carril-equipo.md) · Guardián avisosDelEquipo. El fallo real: los avisos de citas, pedidos, solicitudes, viajes, inscripciones, noche y mensajes
// le llegaban solo a la dueña, aunque la app los promete a quien los atiende. A quién le toca lo dice UNA función (avisos_equipo, 1242).
//   (1) la función: sale de equipo_hoy; la dueña siempre; los demás, solo con la parte que abre el aviso; quien renta, lo suyo; y sin lo que ESA persona apagó;
//   (2) avisarNegocio reparte con ella y anota por cuál persona del equipo llegó; nadie más arma su lista de dueños para avisar;
//   (3) un aviso que ya no es suyo (la quitaron, perdió la parte) no se ve, no cuenta, no se abre, y no sale por push ni por SMS;
//   (4) lo de dinero, sanciones, licencias y textos de To'Latino no tiene parte: solo la dueña; un aviso nuevo de negocio tampoco sale a todos sin decir su parte;
//   (5) cada quien apaga lo suyo: avisoNegocio escribe en member_notif_prefs la fila de quien actúa, de una parte que tiene.
// Al revés: pruebas/alreves/alrevesAvisosDelEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/equipo-avisos.cjs.
const G = "avisosDelEquipo";
export const NOMBRE = G;
const L = "apps/web/lib/", MIG = "packages/db/migrations/";
const AV = `${L}avisos.ts`, CO = `${L}push/cola.ts`, SM = `${L}sms/index.ts`, RU = "apps/web/app/(cascara)/app/aviso/[id]/route.ts", AC = "apps/web/app/panel/acciones.ts", PN = `${L}panel.ts`;
// Avisos del negocio que NUNCA llevan parte: dinero, disputas, sanciones, licencias, plan.
const SOLO_DUENA = /^(pay_|biz_dispute|biz_disputa|biz_licencia|biz_sancion|biz_plan|biz_susc|biz_payout|evt_bloqueado|evt_venta_congelada|biz_msg_equipo)/;
const u = (t) => t.replace(/\s+/g, " ");
export function avisosDelEquipo({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [AV, CO, SM, RU, AC, PN]) if (!existsSync(f)) return falla(G, f, 0, "no existe");
  const pide = (t, f, lista) => { for (const [x, m] of lista) if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, m); };
  const fn = (t, ini) => { const k = t.indexOf(ini); if (k < 0) return ""; const z = t.indexOf(" export ", k + ini.length); return t.slice(k, z < 0 ? undefined : z); };
  // (1) y (3) la base: la definición vigente es la de la última migración que la escribe
  const migs = archivos.filter((f) => f.startsWith(MIG) && f.endsWith(".sql") && existsSync(f)).sort();
  const sql = (f) => u(readFileSync(f, "utf8").replace(/--[^\n]*/g, ""));
  const ultima = (re) => { let r = ["", ""]; for (const f of migs) { const t = sql(f), m = [...t.matchAll(re)].pop(); if (m) r = [f, t.slice(m.index, t.indexOf("$$;", m.index) + 3)]; } return r; };
  const [fe, eq] = ultima(/create or replace function avisos_equipo\(/g), [fv, vi] = ultima(/create or replace function aviso_vive\(/g);
  if (!eq || !vi) return falla(G, `${MIG}1242_avisos_del_equipo.sql`, 0, "falta avisos_equipo o aviso_vive");
  pide(eq, fe, [[/from \(select member_id, business_id, user_id, kind, partes, true as viva from equipo_hoy union all select .*?\) q cross join t where q\.business_id = p_negocio/, "avisos_equipo: el equipo de hoy (equipo_hoy), de ese negocio"],
    [/array\['all'\]::text\[\], false from business_members m join businesses b on b\.id = m\.business_id join users u on u\.id = m\.user_id where m\.kind = 'owner' and m\.status = 'active' and m\.leaving is null and m\.panel_off_at is null and b\.status <> 'merged' and cuenta_estado\(u\.status, u\.status_until\) = 'suspended'\) q/, "avisos_equipo: lo del dueño con la cuenta suspendida se guarda, y solo lo suyo"],
    ["bool_or(e.asignada and e.puede and e.viva)", "avisos_equipo: si quien lo lleva es el dueño y está suspendido, lo atienden los demás"],
    ["q.kind = 'owner' or (t.biz_parte is not null and q.partes && array['all', t.biz_parte]) as puede", "avisos_equipo: la dueña, o quien tiene la parte; sin parte, solo la dueña"],
    ["where e.puede and (e.duena or e.asignada or (e.kind <> 'renter' and not (e.suyo and s.hay)))", "avisos_equipo: lo que lleva alguien, a esa persona y a la dueña; quien renta, solo lo suyo"],
    ["p.member_id = e.member_id and p.pref = e.pref and p.off", "avisos_equipo: lo que apagó ESA persona no le llega, y solo a ella"]]);
  pide(vi, fv, [["from equipo_hoy e join notif_templates t on t.key = p_tpl where e.member_id = p_member", "aviso_vive: sigue en el equipo (equipo_hoy)"],
    ["(e.kind = 'owner' or (t.biz_parte is not null and e.partes && array['all', t.biz_parte]))", "aviso_vive: y con la parte que abre el aviso"]]);
  // (1b) en un negocio delicado el aviso cambia de texto (lib/delicado.ts), no de gente: su variante vive para quien vive el de siempre
  const sinParte = [...sql(`${MIG}0805_subcategorias_delicadas.sql`).matchAll(/\('(biz_(?:sal|del)_\w+)', 'biz', null, \w+, '\w+', \w+, \w+, 'negocio', \w+, null,/g)].map((m) => m[1]), DE = u(sinComent(`${L}delicado.ts`));
  if (!sinParte.length) falla(G, `${MIG}0805_subcategorias_delicadas.sql`, 0, "no se encontraron las variantes delicadas de los avisos del negocio");
  for (const k of sinParte) {
    const de = [...DE.matchAll(/(\w+): \["(\w+)", "(\w+)"\]/g)].find((m) => m[2] === k || m[3] === k)?.[1], rama = [...vi.matchAll(/p_tpl in \(([^)]*)\) and aviso_vive\(p_member, '(\w+)'\)/g)].some((m) => m[1].includes(`'${k}'`) && m[2] === de);
    if (!de || !rama) falla(G, fv, 0, `«${k}» no lo ve quien lleva esa parte: aviso_vive lo trata como «${de}»`);
  }
  // (4) ninguna migración le da parte a lo que es solo de la dueña
  for (const f of migs) for (const m of sql(f).matchAll(/update notif_templates set biz_parte = '\w+' where ([^;]+);/g)) for (const k of m[1].matchAll(/'(\w+)'/g)) if (SOLO_DUENA.test(k[1])) falla(G, f, 0, `«${k[1]}» es de dinero, sanción o licencia: solo la dueña (sin biz_parte)`);
  // (2)
  const av = u(sinComent(AV)), neg = fn(av, "export async function avisarNegocio(");
  pide(neg, AV, [["from avisos_equipo($1, $2, $3, $4, $5::uuid)", "avisarNegocio reparte con avisos_equipo"], ["equipo: { member: u.member, sms: u.sms, fuera: u.fuera }", "avisarNegocio anota por cuál persona llegó, si lleva SMS y si está fuera de su turno"]]);
  if (/business_members|kind = 'owner'|business_notif_prefs/.test(neg)) falla(G, AV, 0, "avisarNegocio arma su propia lista: sale de avisos_equipo");
  pide(fn(av, "export async function avisar("), AV, [["eq?.member ?? null]", "avisar guarda member_id"], [/eq\?\.fuera \? "turno"[\s\S]*eq\?\.fuera \? "turno"/, "fuera de su turno no suena: ni push ni SMS"]]);
  pide(av, AV, [["export const AVISO_SUYO = `(n.member_id is null or aviso_vive(n.member_id, n.tpl))`;", "AVISO_SUYO es la regla de la base (aviso_vive)"]]);
  for (const [f, re] of [["misAvisos", "misAvisos"], ["noLeidos", "noLeidos"], ["abrirAviso", "abrirAviso"]]) if (!fn(av, `export async function ${re}(`).includes("${AVISO_SUYO}")) falla(G, AV, 0, `${f}: mira que el aviso siga siendo de esa persona (AVISO_SUYO)`);
  pide(fn(av, "export async function smsRespaldo("), AV, [["when not aviso_vive(n.member_id, n.tpl) then 'apagado'", "el SMS de respaldo mira que siga siendo suyo"]]);
  pide(u(sinComent(RU)), RU, [["and ${AVISO_SUYO} returning", "abrir el aviso desde el teléfono mira que siga siendo suyo"]]);
  pide(u(sinComent(CO)), CO, [["member_id is not null and not aviso_vive(member_id, tpl)", "encolar: lo que ya no es suyo no entra a la cola"], ["if (!f.suyo) return", "al enviar se vuelve a mirar que siga siendo suyo"]]);
  pide(u(sinComent(SM)), SM, [["if (pr && !suyo) return cerrar(", "el SMS que esperaba no sale si ya no es suyo"], [/if \(pr\) suyo = !\(await ajeno\(id\)\); \} catch \{ return "pendiente"; \}/, "si no se puede saber de quién es, el SMS espera: nunca sale por las dudas (24 dic: un catch tapaba una consulta rota y salía)"], ["not aviso_vive(n.member_id, n.tpl) limit 1", "ajeno mira aviso_vive"]]);
  // (2b) nadie más avisa a una lista de dueños armada por su cuenta
  for (const f of archivos.filter((x) => /^apps\/web\/(lib|app)\/.*\.tsx?$/.test(x) && x !== AV && existsSync(x))) {
    const t = u(sinComent(f));
    for (const m of t.matchAll(/for \(const (\w+) of [^)]{1,80}\) (?:if \(\()?await avisar\(\1\.(?:id|user_id|u), "((?:biz|compa_te_paso)\w*)"/g)) falla(G, f, 0, `«${m[2]}» se manda a una lista propia: va por avisarNegocio (o avisarHilo)`);
  }
  // (5)
  const ac = fn(u(sinComent(AC)), "export async function avisoNegocio(");
  pide(ac, AC, [["insert into member_notif_prefs (member_id, pref, off) select e.member_id, $3, $4 from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid", "avisoNegocio: escribe solo la fila de quien actúa"],
    ["if (parte && !abreGrupo(a.partes, pref as keyof typeof GRUPOS_AVISO)) return no(", "avisoNegocio: solo un grupo de una parte que tiene"]]);
  pide(u(sinComent(PN)), PN, [["from member_notif_prefs p where p.member_id = (select e.member_id from equipo_hoy e where e.business_id = $1 and e.user_id = $2::uuid", "el panel muestra lo que apagó quien mira"]]);
}
