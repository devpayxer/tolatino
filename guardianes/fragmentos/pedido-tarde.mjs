// 24 dic (S-89; plan docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · Guardián pedidoTarde (dinero y permisos: CE, nace con su «al revés»). Un pedido aceptado que pasa su hora, y el listo
// que nadie recoge. Afirma:
//   (a) Cuándo se cancela lo dice UN reloj (lib/pedido-tarde-comun.ts) y se mira otra vez con los cobros y el pedido tomados. No se cancela solo sin haber avisado antes, ni lo que espera a DoorDash.
//   (b) Lo cancela solo quien lo pidió (la acción de su página, con su sesión) o el barrido; vuelve todo, por la función que ya cancelaba.
//   (c) La otra hora sale de una lista del servidor, dos veces como mucho; solo la acepta quien pidió y solo la que vio.
//   (d) «Nadie lo recogió»: solo cuando se cumple la hora que se le dijo al cliente y después de recordárselo; lo cobrado se queda, salvo el alcohol, que vuelve al estante y se devuelve con la
//       llave de siempre. Pide «Cobros» y no vale con ayuda abierta, disputa ni cobro a medias. Ningún barrido lo devuelve por su cuenta. Más tiempo, tres veces como mucho y nunca con alcohol.
//   (f) Mayoreo (docs/diseno/plan/s89-mayoreo.md): el mismo reloj, por lib/mayoreo-tarde.ts. Vuelve TODO, también si nadie lo recogió: una vez (llave ccx-<pedido>, la de los encargos), con las
//       cajas de vuelta al inventario, y no con una disputa abierta.
//   (e) El barrido corre, y la alerta del equipo existe. Los plazos salen de Configuración.
// Al revés: pruebas/alreves/alrevesPedidoTarde.cjs. Contra la base: pruebas/e2e/c6-tarde-base.cjs.
import { readdirSync, readFileSync } from "node:fs";
export const NOMBRE = "pedidoTarde";

export function pedidoTarde({ existsSync, falla, sinComent }) {
  const G = NOMBRE, W = "apps/web", R = `${W}/lib/pedido-tarde-comun.ts`, T = `${W}/lib/pedido-tarde.ts`, C = `${W}/lib/pedido-cancelar.ts`, B = `${W}/lib/barrido.ts`, E = `${W}/lib/encargos.ts`, AC = `${W}/app/(app)/pedido/[num]/acciones.ts`, AP = `${W}/app/panel/acciones-pedidos.ts`,
    MT = `${W}/lib/mayoreo-tarde.ts`, CB = `${W}/lib/vendido-hoy.ts`, M = "packages/db/migrations/0864_pedido_que_no_queda_listo.sql";
  for (const f of [R, T, C, B, E, AC, AP, M, MT, CB]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del pedido que pasa su hora");
  const no = (f, t) => falla(G, f, 0, t), r = sinComent(R), t = sinComent(T), c = sinComent(C);
  const de = (s, n) => { const i = s.search(new RegExp(`\\bfunction ${n}\\(`)); if (i < 0) return ""; const j = s.slice(i + 1).search(/\n(?:export )?(?:async )?(?:function|const|type) /); return j < 0 ? s.slice(i) : s.slice(i, i + 1 + j); };
  const val = (n) => new RegExp(`const ${n} = ([\\s\\S]*?);\\n(?:\\/\\*|export|const|\\n|$)`).exec(r)?.[1] ?? "";

  // C-4a · La primera promesa no lleva los minutos de más; la vigente los suma una vez, y con ella se propone otra hora y se sabe si va tarde.
  if (!val("PROMETIDA_SQL").startsWith("`coalesce(${ENC_PROMETIDA}, o.promised_at, o.ready_at)`")) no(R, "la hora prometida es la primera (promised_at), sin los minutos de más");
  if (!val("VIGENTE_SQL").startsWith("`coalesce(${ENC_PROMETIDA}, o.promised_at + make_interval(mins => o.extra_min), o.ready_at)`") || !/^`greatest\(\$\{VIGENTE_SQL\}, \(select td\.new_at /.test(val("EFECTIVA_SQL")) || (r.match(/extra_min/g) ?? []).length !== 1) no(R, "los minutos de más se suman una sola vez, en la hora vigente");
  if (!/now\(\) >= \$\{VIGENTE_SQL\} - case/.test(val("PROPONE_SQL"))) no(R, "se propone otra hora desde la vigente: antes, «Más minutos»");

  // (a) · Un reloj, releído con los candados.
  const solo = val("SE_CANCELA_SOLO_SQL"), cli = val("CLIENTE_CANCELA_SQL");
  if (!/^`\(\$\{SIN_LISTO_SQL\} and not \$\{ESPERA_DOORDASH_SQL\} and not \$\{DRIVE_SOPORTE\} and \(/.test(solo) || !/td\.warned_at <= now\(\) - \$\{PLAZO_CANCELA_SQL\}/.test(solo)) no(R, "se cancela solo únicamente lo que no está listo, no espera a DoorDash y avisó antes al negocio con tiempo");
  if (!/^`\(\$\{SIN_LISTO_SQL\} and /.test(cli) || !/when td\.accepted_at is not null then now\(\) >= greatest\(td\.new_at, \$\{PROMETIDA_SQL\}\) \+/.test(cli)) no(R, "el cliente cancela solo lo que no está listo, y si aceptó otra hora, cuando también pasa");
  if (!/o\.status = 'confirmed'/.test(val("SIN_LISTO_SQL")) || !/not \$\{RECOGIDO\}/.test(val("SIN_LISTO_SQL"))) no(R, "lo recogido o lo que ya salió no es de este reloj");
  if (!/greatest\(\$\{AVISO_CLIENTE_SQL\}/.test(val("PLAZO_CANCELA_SQL")) || !/^`greatest\(\$\{PLAZO_CANCELA_SQL\}/.test(val("PLAZO_SOLO_SQL"))) no(R, "los plazos no se cruzan aunque Configuración los deje cruzados");
  if ((c.match(/\$\{q\.k === "cliente" \? CLIENTE_CANCELA_SQL : q\.k === "sistema" \? SE_CANCELA_SOLO_SQL : "false"\} as tarde/g) ?? []).length !== 2 || !/porQueNo\(\{ \.\.\.o,[^}]*tarde: z\.tarde \}, q\)/.test(c)) no(C, "cada quien con su reloj, y se mira otra vez con los cobros y el pedido tomados");
  if (!/return o\.tarde \? null : \{/.test(c)) no(C, "sin pasar su hora no se cancela por aquí");

  if (!/\n    if \(o\.disputa\) return \{[^\n]*reclamo en tu banco/.test(c)) no(C, "con una disputa el cliente no lo cancela: lo resuelve la disputa");

  // (b) · Quién.
  if (!/\(\$6::uuid is null or o\.user_id = \$6::uuid\)/.test(c) || !/q\.k === "cliente" \? q\.id : null, esTarde\(q\)\]/.test(c)) no(C, "el cliente cancela solo un pedido suyo");
  const ver = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? ver(`${d}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const SOLO = { cancelarTardeCliente: [C, AC, T], cancelarTardeSolo: [C, T], cerrarNoRecogido: [T, AP, `${W}/lib/fogon-cerrar.ts` /* el equipo, uno del Fogón: lo mira fogonSinSobreventa */], guardarMas: [T, AP], pedidoGuardarMas: [AP, `${W}/app/panel/PedidoTarde.tsx`], pedidoOtraHora: [AP, `${W}/app/panel/PedidoTarde.tsx`], cancelarMayoreoTardeCliente: [MT, C], cancelarMayoreoTardeSolo: [MT, C], cerrarMayoreoNoRecogido: [MT, T], operation_delays: [T, R, `${W}/lib/panel-vivo.ts`] };
  for (const f of ver(W)) {
    const crudo = readFileSync(f, "utf8");
    for (const [n, donde] of Object.entries(SOLO)) if (crudo.includes(n) && !donde.includes(f) && new RegExp(`\\b${n}\\b`).test(sinComent(f)) && !(n === "operation_delays" && f === `${W}/lib/pedidos.ts`)) no(f, `${n} solo se usa en ${donde.map((x) => x.split("/").pop()).join(" y ")}`);
  }
  const a = de(sinComent(AC), "pedidoTarde");
  if (!/if \(!\(await mismoOrigen\(\)\)\)/.test(a) || !/cancelarTardeCliente\(u\.id, num\)/.test(a) || !/aceptarHora\(u\.id, num, visto\) : await T\.seguirEsperando\(u\.id, num\)/.test(a)) no(AC, "la persona es la de la sesión, y la página comprueba de dónde viene");

  // (c) · La otra hora.
  const p = de(t, "proponerHora"), k = de(t, "contestar");
  if (!/for update of o/.test(p) || !/\$\{PROPONE_SQL\} as puede/.test(p) || !/horasQuePuede\(c, id, o\.enc, vio\)\)\.find\(\(x\) => x\.min === min\)/.test(p)) no(T, "la otra hora es una de la lista del servidor, con el pedido tomado");
  if (!/if \(h\.at\.getTime\(\) !== vio\?\.getTime\(\)\) return no\(/.test(p)) no(T, "se propone la hora que decía el botón, no otra"); // COM-26
  if (!/td\.times >= \$\{OTRA_HORA_VECES\} or td\.new_at > now\(\)/.test(val("PROPONE_SQL")) || !/not \$\{DRIVE_VIVO\}/.test(val("PROPONE_SQL"))) no(R, "se propone dos veces como mucho, una a la vez, y no con DoorDash ya pedido");
  if (!/o\.user_id = \$1::uuid and o\.number = \$2/.test(k) || !/o\.user_id = \$2::uuid and \$\{SIN_LISTO_SQL\} and \$\{acepta \?/.test(k)) no(T, "contesta solo quien pidió y con el pedido todavía sin estar listo");
  if (!/d\.new_at is not null and d\.accepted_at is null and \$\{pared\("d\.new_at"\)\} = \$3/.test(k) || !/contestar\(userId, numero, true, String\(visto \?\? ""\)\)/.test(de(t, "aceptarHora"))) no(T, "se acepta la hora que se vio en la pantalla, no otra");
  if (!/entrar\(id, "ord"\)/.test(de(sinComent(AP), "pedidoOtraHora"))) no(AP, "propone quien atiende pedidos en ese negocio");

  // (d) · Nadie lo recogió.
  const n = de(t, "cerrarNoRecogido"), pn = de(sinComent(AP), "pedidoNoRecogido");
  if (/anotarDevolucion|devolver|liberar|insert into refunds|update payments/i.test(n) || !/const alc = o\.alcohol \? await alcoholAlEstante\(c, o0\.id, o\.app\) : \{ monto: 0, ids: \[\] \};/.test(n)) no(T, "de lo que nadie recogió solo vuelve el alcohol");
  const al = de(t, "alcoholAlEstante");
  if (!/Math\.min\(await \(await import\("\.\/alcohol-entrega"\)\)\.alcoholDevuelto\(op, c\) - z\.ya, z\.saldo\)/.test(al) || !/centavos: monto,[^}]*idem: `alc-vuelta-\$\{op\}`/.test(al) || !/if \(!a\.ok\) throw/.test(al) || !/devolver\(c, op, true\)/.test(al)) no(T, "el alcohol se devuelve por su parte, una vez (la llave de su vuelta), y si no se puede anotar no se cierra nada");
  const gm = de(t, "guardarMas");
  if (!/for update of o/.test(gm) || !/if \(!o\.vivo\) return/.test(gm) || !/if \(o\.alcohol\) return/.test(gm) || !/if \(o\.veces >= GUARDA_VECES\) return/.test(gm) || !/\$\{ES_ENCARGO\} and not o\.alcohol then 2 else 1/.test(val("DIAS_GUARDA"))) no(T, "más tiempo: con el pedido tomado, tres veces como mucho, y el alcohol no pasa la noche");
  if (!/case when p_alcohol then least\(h\.t, \(\(date_trunc\('day', h\.l - interval '5 hours'\) \+ interval '29 hours'\)/.test(readFileSync(M, "utf8"))) no(M, "el alcohol tiene tope de madrugada aunque el local no cierre");
  if (!/from payments where operation_id = \$1::bigint order by payments\.id for update[\s\S]*from operations o where o\.id = \$1::bigint for update of o/.test(n)) no(T, "los cobros tomados por id y después el pedido");
  if (!/now\(\) >= \$\{SE_CIERRA_SQL\}, false\) as toca/.test(n) || !/is not null and \$\{RECORDADO_SQL\} is not null then greatest\(\$\{HASTA_SQL\}, \$\{RECORDADO_SQL\} \+ interval '45 minutes'\) end/.test(val("SE_CIERRA_SQL"))) no(T, "no se cierra antes de la hora que se le dijo al cliente, ni sin habérselo recordado");
  if (!/where operation_delays\.hold_until is null/.test(de(t, "barrerPedidosTarde"))) no(T, "la hora que se le dijo no se cambia sola");
  if (!/x\.at > \$\{PROMETIDA_SQL\}/.test(de(t, "horasQuePuede"))) no(T, "la otra hora es siempre después de la prometida");
  for (const x of ["if (!o.vivo) return", "if (!o.toca) return", "if (o.disputa) return", "if (o.ayuda) return", 'if (o.app && !["captured", "partially_refunded", "refunded"].includes(o.pago ?? "")) return'])
    if (!n.includes(x)) no(T, "«Nadie lo recogió» no vale antes de tiempo, con ayuda abierta, con una disputa ni con el cobro a medias");
  if (!/'pedido\.no_recogido'/.test(n)) no(T, "queda en la auditoría quién lo dijo");
  if (!/entrar\(id, "ord"\)/.test(de(sinComent(AP), "pedidoGuardarMas"))) no(AP, "le da más tiempo quien atiende pedidos en ese negocio");
  if (!/entrar\(id, "ord"\)/.test(pn) || !/a\.kind !== "owner" && !a\.partes\.includes\("all"\) && !a\.partes\.includes\("pay"\)/.test(pn)) no(AP, "cerrar sin devolver pide el dueño, «todo el panel» o «Cobros»");
  if (!/and \(o\.mayoreo or coalesce\(o\.cancel_reason, ''\) <> 'no_recogido'\)/.test(sinComent(E))) no(E, "el barrido de los encargos no devuelve lo que nadie recogió");

  // (f) · Mayoreo.
  const my = sinComent(MT), mc = de(my, "cerrar"), pos = (x) => mc.indexOf(x);
  if (!r.includes("DEL_RELOJ_SQL = `(o.kind = 'order' or o.kind = 'market_order' and o.mayoreo)`;")) no(R, "el reloj es de los pedidos y del mayoreo, de nada más");
  if (!/\(\$2::uuid is null or o\.user_id = \$2::uuid\) and \(\$3::text is null or o\.business_id = \$3\)`,\s*\[numero, q\.k === "cliente" \? q\.id : null, q\.k === "negocio" \? q\.negocio : null\]/.test(mc)) no(MT, "el mayoreo lo cierra solo quien lo pidió, su mayorista o el reloj");
  if (!/const toca = que === "no_recogido" \? z\.sinRecoger && z\.recoger : q\.k === "cliente" \? z\.alCliente : z\.solo,/.test(mc) || !/\$\{CLIENTE_CANCELA_SQL\} as "alCliente", \$\{SE_CANCELA_SOLO_SQL\} as solo, \$\{SIN_RECOGER_SQL\} as "sinRecoger", coalesce\(now\(\) >= \$\{SE_CIERRA_SQL\}, false\) as recoger,/.test(mc) || !/if \(!toca\) return/.test(mc)) no(MT, "el mayoreo usa el mismo reloj, cada quien el suyo");
  if (!(pos("tomarCobro(c, numero)") > 0 && pos("tomarCobro(c, numero)") < pos("for update of o") && pos("for update of o") < pos("if (!toca) return") && pos("if (!toca) return") < pos("update operations set status"))) no(MT, "el cobro tomado, después el pedido, y el reloj releído antes de escribir");
  if (!/if \(z\.disputa\) return/.test(mc) || !/que === "no_recogido" && z\.ayuda\) return/.test(mc)) no(MT, "el mayoreo no se cierra con una disputa, ni «no lo recogieron» con ayuda abierta");
  if (!/await cajasVuelven\(c, o\.id\);/.test(mc)) no(MT, "las cajas vuelven al inventario en la misma escritura");
  if (!/await deber\(c, \{ opId: o\.id, idem: `ccx-\$\{o\.id\}`, motivo: nota, por: "policy", actorId: actor \}\);/.test(mc) || !/await devolverEncargo\(o\.id, actor\)/.test(mc)) no(MT, "vuelve todo lo cobrado, una vez, con la llave de los encargos");
  if (!/if \(x\.may && !k\.startsWith\("mas"\)\) \{[\s\S]*?"biz_sin_recoger"[\s\S]*?=== false\) return;[\s\S]*?"ord_sin_recoger"/.test(de(t, "recordar"))) no(T, "antes de cerrar uno de mayoreo y devolverlo todo, se avisa al mayorista; sin ese aviso no se cierra");
  if (!/'no_recogido' and not o\.mayoreo and/.test(sinComent(CB))) no(CB, "lo de mayoreo que nadie recogió se devolvió: no cuenta como vendido");

  // (g) · Quien dejó varios sin recoger (Configuración): el mayorista dice que lo sabe antes de aceptar u ofrecer menos, y nadie enciende el mayoreo sin leer que se devuelve todo.
  const ML = `${W}/lib/mayoreo.ts`, AM = `${W}/app/panel/acciones-mayoreo.ts`, ml = sinComent(ML), am = sinComent(AM), sr = de(ml, "sinRecogerAntes");
  if (!/o\.user_id = \$1::uuid and o\.mayoreo and o\.status = 'cancelled' and o\.cancel_reason = 'no_recogido' and o\.cancelled_at > now\(\) - make_interval\(days => z\.dias\)/.test(sr) || !/x\.veces >= x\.tope/.test(sr) || !/cfgSql\("mayoreo_no_recogido_veces"\)/.test(sr) || !/cfgSql\("mayoreo_no_recogido_dias"\)/.test(sr)) no(ML, "se cuentan los pedidos sin recoger de esa persona, en los días de Configuración");
  if (!/const antes = paso === "aceptar" && !sabe \? await sinRecogerAntes\(c, o\.uid\) : null;\s*if \(antes\) return FALTA_SABER\(antes\);/.test(de(ml, "pasoMayoreo")) || !/const antes = sabe \? null : await sinRecogerAntes\(c, o\.uid\);\s*if \(antes\) return FALTA_SABER\(antes\);/.test(de(ml, "proponerMenos"))) no(ML, "ni «Aceptar» ni «Tengo menos» valen sin decir que se sabe lo de los pedidos sin recoger");
  if (!/if \(p\.on && !r\.on && p\.leido !== true\) return/.test(de(am, "mayoreoGuardarAjustes"))) no(AM, "encender el mayoreo pide haber leído que lo que nadie recoge se devuelve completo");

  // (e) · Corre, avisa y se configura.
  if (!/barrerPedidosTarde\(\)/.test(sinComent(B))) no(B, "el barrido de los pedidos que pasan su hora tiene que correr");
  if ((t.match(/alertar\("listo_stuck"/g) ?? []).length !== 2 || !/cerrarAlertaSola\("listo_stuck"/.test(t)) no(T, "el equipo se entera, y la alerta se cierra sola");
  const m = readFileSync(M, "utf8").replace(/--.*$/gm, "");
  for (const x of ["pedido_tarde_cancela_min", "pedido_tarde_equipo_min", "pedido_tarde_auto_min", "encargo_tarde_min", "encargo_tarde_equipo_min", "encargo_tarde_auto_h", "sinrecoger_aviso_min", "sinrecoger_cierra_h", "sinrecoger_aviso2_min", "sinrecoger_cierre_min", "repartidor_llega_min"])
    if (!m.includes(`'${x}'`) || !r.includes(`"${x}"`)) no(M, `el plazo ${x} sale de Configuración`);
  if (!/times[^\n]*check \(times between 0 and 2\)/.test(m)) no(M, "la base no guarda una tercera hora");
  if (!/hold_times[^\n]*check \(hold_times between 0 and 3\)/.test(m)) no(M, "la base no guarda más de tres esperas");
}
