// 25 dic (Seguridad · S-147) · Guardián puertaAparatoFuera. Lo que un aparato que está fuera de la puerta no cambia ni recibe en el resto del panel:
//   (1) un evento publicado: solo se cambian textos, fotos y quién se presenta; lo decide el servidor y la pantalla dice por qué;
//   (1b) toda acción de Eventos, de su patrocinio y de Noche que toque a un cliente o dinero empieza mirando el aparato. Una acción NUEVA sin eso falla, salvo que esté en EXENTAS con su porqué;
//   (2) Noche: el teléfono dado de baja, y quien tiene uno de baja y entra desde otro sin aprobar (salvo el dueño), no marca llegadas ni recibe quién va; quien nunca tuvo uno
//       de baja sigue igual. Quien queda fuera puede pedir permiso, y a quien lo aprueba se le dice que esa persona tiene otro aparato de baja;
//   (3) la lista de teléfonos de la puerta no le llega.
// Al revés: pruebas/alreves/alrevesPuertaAparatoFuera.cjs. Lo que pasa de verdad: pruebas/e2e/puerta-aparato-fuera.cjs.
const G = "puertaAparatoFuera";
export const NOMBRE = G;
export function puertaAparatoFuera({ falla, sinComent, archivos }) {
  const W = "apps/web/", AP = W + "lib/puerta-aparatos.ts", EV = W + "lib/evt.ts", AE = W + "app/panel/acciones-eventos.ts", AN = W + "app/panel/acciones-noche.ts", PG = W + "app/panel/[id]/[[...r]]/page.tsx",
    EP = W + "app/panel/EventosPanel.tsx", NR = W + "app/panel/NocheReservas.tsx";
  const lee = (f) => sinComent(f).replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const cuerpo = (t, n) => { const i = t.search(new RegExp(`export async function ${n}\\(`)); if (i < 0) return ""; const z = t.slice(i + 22).search(/ (export )?(async )?function \w+\(/); return z < 0 ? t.slice(i) : t.slice(i, i + 22 + z); };
  // (1)
  const ev = lee(EV), g = cuerpo(ev, "guardarEvento"), ae = lee(AE);
  pide(AE, cuerpo(ae, "evtGuardar"), /puertaFija: await puertaFija\(a\) \}/, "guardar un evento no mira desde qué aparato");
  pide(AE, ae, /async function puertaFija\(a: Acceso\): [^{]*\{ return \(await noDesdeFuera\(a\.negocio\.id, a\.yo\.id\)\) \? "todo" : \(await desdeFuera\(a\.negocio\.id, a\.yo\.id\)\) \? "quien" : null; \}/, "guardar un evento no mira desde qué aparato");
  const iF = g.search(/const espera = e && e\.pending_status === "review" && !org\.verificado \? e\.pending : null; if \(e && vivo && o\.puertaFija\) \{ const antes = conPendiente\(aBorrador\(e, \{ lu: \[\], fotos: \[\] \}\), espera\); if \(o\.puertaFija === "todo" && \(cambiosQueImportan\(antes, d\)\.length \|\| \(d\.entrada !== "tickets" && d\.cupo !== e\.rsvp_capacity\) \|\| cuantasFechas\(d, x\.b\.hoy\) !== cuantasFechas\(antes, x\.b\.hoy\)\)\) return no\(/),
    iQ = g.search(/if \(d\.edad !== \(espera\?\.edad \?\? e\.min_age\) \|\| d\.entrada !== \(espera\?\.entrada \?\? e\.entry\) \|\| \(d\.entrada !== "tickets" && d\.cupo !== e\.rsvp_capacity\) \|\| d\.dcap !== \(espera\?\.dcap \?\? e\.day_cap\) \|\| cuantos\(d\.boletos, d\.mesas\) !== cuantos\(espera\?\.boletos \?\? e\.tickets_cfg, espera\?\.mesas \?\? e\.tables_cfg\) \|\| cuantasFechas\(d, x\.b\.hoy\) !== cuantasFechas\(antes, x\.b\.hoy\)\) return no\(/),
    iP = g.search(/d\.pideId = e\.id_required; d\.cupo = e\.rsvp_capacity; if \(o\.puertaFija === "todo"\) Object\.assign\(d, \{ personas: e\.party_max, contar: e\.door_count, hasta: e\.sales_until, maxP: e\.max_per_person \?\? 0 \}\); \}/), iE = g.search(/await escribir\(/);
  if (iF < 0 || iQ < iF || iP < iQ || iE < iP) falla(G, EV, 0, "desde fuera de la puerta se cambia un evento publicado");
  pide(EV, g, /if \(e\.pending && \(!o\.puertaFija \|\| espera\)\) \{/, "desde fuera de la puerta se borra el cambio devuelto");
  const iM = g.search(/if \(o\.puertaFija === "todo" && o\.enviar && !vivo && !\(await c\.query\(`select 1 from businesses where id = \$1 and 'eventos' = any\(modules_on\)`, \[a\.negocio\]\)\)\.rowCount\) return no\(/);
  if (iM < 0 || g.search(/enviarEn\(/) < iM) falla(G, EV, 0, "desde fuera de la puerta se enciende Eventos mandando un borrador");
  pide(AE, cuerpo(ae, "evtEnviar"), /await enviarEvento\(\{ userId: a\.yo\.id, negocio: a\.negocio\.id \}, String\(id\), await puertaFija\(a\), /, "desde fuera de la puerta se enciende Eventos mandando un borrador");
  pide(EV, cuerpo(ev, "enviarEvento"), /\{ enviar: true, puertaFija \}/, "desde fuera de la puerta se enciende Eventos mandando un borrador");
  pide(EV, ev, /const cuantos = [^;]*\[x\.id, x\.cap, x\.dy \?\? null, !!x\.off\][^;]*\[x\.id, x\.cap, x\.seats\]/, "desde fuera de la puerta se cambia un evento publicado");
  pide(EV, ev, /const cuantasFechas = [^;]*\["dias", d\.span, d\.dia\][^;]*\["serie", d\.rep\.k, \[\.\.\.d\.rep\.days\]\.map\(Number\)\.sort\(\), d\.rep\.n, d\.dia, d\.rep\.skip\./, "desde fuera de la puerta se cambia un evento publicado");
  pide(AE, cuerpo(ae, "evtSaltar"), /const fuera = saltar \? null : await desdeFuera\(a\.negocio\.id, a\.yo\.id\); if \(fuera\) return \{ ok: false, mensaje: fuera\.msg \}; const r = /, "desde fuera de la puerta se vuelve a abrir una fecha saltada");
  // Cada campo del evento está decidido: o es texto que se cambia desde ahí, o el servidor lo compara (IMPORTA) o lo deja como está. Uno nuevo obliga a mirarlo.
  const TEXTO = ["fmt" /* fijo si está publicado */, "ti", "desc", "fotos", "lu", "gen", "vest", "ninos", "comidaLocal", "antes", "esp"],
    IMP = [...(lee(W + "lib/evt-comun.ts").match(/export const IMPORTA = \[([^\]]*)\]/)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]), QUEDA = ["pideId", "cupo", "personas", "contar", "hasta", "maxP"];
  for (const k of ["dia", "h0", "h1", "puertas", "donde", "lugar", "dir", "cp", "edad", "entrada", "boletos", "mesas", "extras", "rep", "span", "dh", "dcap"]) if (!IMP.includes(k)) falla(G, W + "lib/evt-comun.ts", 0, `${k} ya no cuenta como cambio que importa: desde fuera de la puerta se cambia`);
  const campos = [...(lee(W + "lib/evt-comun.ts").match(/export interface BorradorEvt \{(.*?)\n? \}|export type BorradorEvt = \{(.*?) \};/)?.slice(1).filter(Boolean)[0] ?? "").replace(/\{[^{}]*\}/g, "").matchAll(/(\w+)\??:/g)].map((m) => m[1]);
  const sueltos = campos.filter((k) => !TEXTO.includes(k) && !IMP.includes(k) && !QUEDA.includes(k));
  if (campos.length < 30 || sueltos.length) falla(G, W + "lib/evt-comun.ts", 0, `campos del evento sin decidir si se cambian desde fuera de la puerta: ${sueltos.join(", ") || "no se pudieron leer"}`);
  // (1b) Toda acción exportada: la comprobación va justo después del acceso, antes de leer o escribir nada.
  const APE = W + "app/panel/acciones-patrocinio-evento.ts", CIERRA = /^.*?if \(!a\) return SIN_ACCESO; const cerrada = await cerradaAqui\(a\); if \(cerrada\) return cerrada; /,
    LLEGADA = /^.*?if \(!a\) return SIN_ACCESO; const baja = await dadoDeBaja\(a\.negocio\.id, a\.yo\.id\); if \(baja\) return respuestaSegunCobros\(a, r2\(baja\)\); /, NIEGA = "se hace desde un aparato que está fuera de la puerta";
  const EXENTAS = {
    evtGuardar: "un evento publicado lo decide guardarEvento (arriba); crear un borrador no toca a nadie", evtEnviar: "manda un evento nuevo, sin clientes todavía; no enciende el módulo (arriba)", evtRepetir: "crea un borrador nuevo",
    evtTraducir: "sugiere un texto, no guarda", evtPasadosMas: "lee la lista de eventos del panel, sin clientes",
    evtCortesia: "mira desdeFuera por su cuenta (guardián puertaTelefonoRevocado)", evtBoletosOrden: "mira desdeFuera por su cuenta (guardián puertaTelefonoRevocado)",
    pevPuestos: "lee puestos libres", pevPuestosRenovar: "lee fechas y precio de la renovación",
  };
  for (const [f, t] of [[AE, ae], [APE, lee(APE)], [AN, lee(AN)]]) {
    const L = [...t.matchAll(/export (?:async function|const|let|function|\{|default) ?(\w*)/g)];
    for (const m of L) {
      if (!m[0].startsWith("export async function")) { falla(G, f, 0, `${m[1] || m[0]}: una acción se exporta como función con nombre, para poder mirarla`); continue; }
      const x = cuerpo(t, m[1]);
      if (EXENTAS[m[1]] || CIERRA.test(x) || (f === AN && (LLEGADA.test(x) || /^export async function \w+\([^{]*(\{[^}]*\})?[^{]*\{ return hacer\(negocio, /.test(x)))) continue;
      falla(G, f, 0, `${m[1]}: ${NIEGA}`);
    }
    const nd = f === AN ? /async function cerradaAqui\(.*?\{ const f = await noDesdeFuera\(a\.negocio\.id, a\.yo\.id, true\); return f && \{ ok: false, mensaje: f\.msg \}; \}/ : /async function cerradaAqui\(.*?\{ const f = await noDesdeFuera\(a\.negocio\.id, a\.yo\.id\); return f && \{ ok: false, mensaje: f\.msg \}; \}/;
    pide(f, t, nd, `cerradaAqui ya no mira el aparato: ${NIEGA}`);
  }
  pide(AN, lee(AN), /async function hacer\([^;]*?\{ if \(!\(await mismoOrigen\(\)\)\) return SIN_ACCESO; const a = [^;]*; if \(!a\) return SIN_ACCESO; const cerrada = await cerradaAqui\(a\); if \(cerrada\) return cerrada; /, `el programa de la noche ${NIEGA}`);
  const nf = cuerpo(lee(AP), "noDesdeFuera");
  if (!/if \(e === "ok"\) return null; if \(e === "revocado"\) return \{ \.\.\.no\([^;]*dado de baja[^;]*Hazlo desde otro aparato tuyo[^;]*another device of yours[^;]*llave: false \}; if \(noche && !\(await dadoDeBaja\(negocio, userId\)\)\) return null; if \(\(await db\(\)\.query\(`select 1 from businesses where id = \$1 and owner_user_id = \$2::uuid`, \[negocio, userId\]\)\)\.rowCount\) \{ if \(noche \|\| !\(await llaveVale\(userId, negocio, true\)\)\) return null; return \{ \.\.\.no\([^;]*aquí mismo[^;]*right here[^;]*llave: true \}; \} return \{ \.\.\.no\([^;]*Hazlo desde otro aparato tuyo[^;]*o pide permiso para este[^;]*or ask for permission for this one[^;]*llave: false \}; \}/.test(nf))
    falla(G, AP, 0, "quién queda cerrado cambió: el dado de baja siempre, el dueño nuevo sin llave nunca, y el aviso dice desde dónde sí");
  pide(AP, lee(AP), /async function llaveVale\([^{]*\{ if \(!\(viaja \? await \(await import\("\.\/llaves\/config"\)\)\.llavesEncendidas\(\) : /, "exigir la llave depende de la dirección que dice la petición");
  const PU = W + "app/panel/acciones-puerta.ts";
  pide(AP, cuerpo(lee(AP), "seQuedaSinNinguno"), /!== "revocado"\) return null; const otro = [^;]*x\.e = 'ok' or x\.e = 'espera' and exists[^;]*; return otro \? null : no\(/, "alguien se deja fuera de su negocio dando de baja su único teléfono");
  pide(PU, cuerpo(lee(PU), "evtPuertaRevocar"), /await revocarSesion\([^;]*; const solo = r\.ok \? await seQuedaSinNinguno\(a\.negocio\.id, a\.yo\.id, c\) : null; if \(solo\) throw new SinNinguno\(solo\);/, "alguien se deja fuera de su negocio dando de baja su único teléfono");
  // Las funciones que hacen el trabajo no se llaman desde otra pantalla del negocio.
  const HACEN = /\b(pausarVenta|moverFecha|cancelarEvento|avisarEvento|cancelarNocheNegocio|responderMesa|guardarNoche|guardarPrograma|quitarPrograma|repetirSemana|comprarPatrocinioEvento|terminarPorDuenoEvento|crearCodigo)\(/;
  for (const f of archivos.filter((x) => /^apps\/web\/app\/(?!admin\/).*\.tsx?$/.test(x) && ![AN, AE, APE].includes(x))) { const m = lee(f).match(HACEN); if (m) falla(G, f, 0, `${m[1]} se llama fuera de sus acciones, sin mirar desde qué aparato`); }
  // La pantalla: lo dice y no ofrece lo que no se va a guardar.
  const ES = W + "app/panel/EventosSeries.tsx", EC = W + "app/panel/EventosCambios.tsx", NO = W + "app/panel/Noche.tsx", PN = W + "app/panel/Panel.tsx", OFRECE = "la pantalla ofrece lo que no se va a guardar, o no dice por qué", ep = lee(EP);
  pide(ES, lee(ES), /f\.empezo \|\| !!c\.evt\?\.puertaCierra \|\| \(sk && !!c\.evt\?\.puertaFuera\) \? \[\]/, OFRECE); pide(ES, lee(ES), /if \(live && !x\.empezo && !c\.evt\?\.puertaCierra\) \{/, OFRECE);
  pide(EC, lee(EC), /if \(X\.puertaCierra\) \{ out\.push\(notaFuera\(c\)\); return out; \}/, OFRECE);
  for (const re of [/\.\.\.\(X\.puertaCierra \? \{\} : \{ tgOn: X\.mod\.on, onTg: /, /if \(X\.puertaCierra\) return out;/, /return X\.puertaCierra \? \{ blocks: \[H\([^;]*notaFuera\(c\)\]/, /publico && X\.cobra && !X\.puertaCierra && /, /const cerrada = vivo && !!X\.puertaCierra, desde = out\.length;/,
    /if \(cerrada\) out\.splice\(desde, out\.length - desde, \.\.\.resumenFijo\(c, F, d, noSale\)\);/, /if \(F\.ages\.length > 1 && !cerrada\) ex\.push\(/, /x\.llave \? \{ cta: c\.E2\("Confirmar aquí", "Confirm here"\)/]) pide(EP, ep, re, OFRECE);
  const quietas = (ep.match(/fija \? cuanto\(/g) ?? []).length; // los boletos, las personas de la mesa y las mesas
  if (!/const fija = vivo && !!X\.puertaFuera,/.test(ep) || !/\.filter\(\(v\) => !fija \|\| v === d\.entrada\)/.test(ep) || !/F\.ages\.filter\(\(a\) => !fija \|\| a === d\.edad\)/.test(ep) || !/if \(fija\) out\.push\(porFija\);/.test(ep) || !/if \(fija\) out\.push\(cuanto\(E2\("CUPO", "SPOTS"\)/.test(ep) || !/if \(d\.span > 1 && fija\) out\.push\(cuanto\(E2\("AFORO POR DÍA"/.test(ep) || quietas !== 3 || !/const noSale = vivo && !!X\.puertaFuera && !!e0\?\.pending && \(e0\.pending !== "review" \|\| X\.org\.verificado\) && \(!!X\.puertaCierra \|\| /.test(ep) || !/\(noSale \? e0\.vivo : e0\.d\)/.test(ep) || !/if \(noSale\) out\.push\(/.test(ep) || !/fija && modoDe\(d\) !== "one" \? null : calendario\(/.test(ep) || !/\.\.\.\(fija \? \[cuanto\(E2\("DURACIÓN"/.test(ep) || !/if \(!fija\) out\.push\(crearPorDia\(/.test(ep) || !/link: !fija && d\.boletos\.length < /.test(ep) || !/link: !fija && d\.boletos\.length > 1/.test(ep) || !/link: !fija && d\.mesas\.length < /.test(ep) || !/link: fija \? undefined : E2\("Quitar", "Remove"\), onLink: \(\) => delA\("mesas"/.test(ep) || !/fija \? \(d\.span > 1 \? cuanto\(E2\("VALE PARA"[^:]*:[^:]*: null\) : valePara\(/.test(ep))
    falla(G, EP, 0, OFRECE);
  pide(NO, lee(NO), /if \(c\.noc\?\.baja\) return \{ blocks: \[\.\.\.out, notaBaja\(c, c\.noc\.baja\)/, OFRECE); pide(PN, lee(PN), /!c\.svc\.noche\.porFecha && !c\.noc\?\.baja\) out\.push\(filaAhoraBloque\(/, OFRECE);
  // (2)
  const ap = lee(AP), db = cuerpo(ap, "dadoDeBaja");
  if (!/const e = await estadoAparato\(negocio, userId, await aparatoDeAhora\(\), c\); if \(e === "ok"\) return null; if \(e === "revocado"\) return \{ \.\.\.no\([^;]*pide: false \}; if \(\(await c\.query\(`select 1 from businesses where id = \$1 and owner_user_id = \$2::uuid`, \[negocio, userId\]\)\)\.rowCount\) return null; return \{ \.\.\.no\([^;]*pide: true \}; \}/.test(db))
    falla(G, AP, 0, "Noche: con un teléfono de baja se entra desde otro sin aprobar, o se cierra a quien no toca");
  if (!/const TIENE_PUERTA = `[^`]*or \(equipo_hoy_puede\(\$1, \$2::uuid, '\{ord\}'\) and exists \(select 1 from businesses b where b\.id = \$1 and b\.category_id = 'NEG-NOCHE'\)\)\)`/.test(ap) || !/b\.category_id = 'NEG-NOCHE' and 'ord' = any\(m\.partes\)/.test(cuerpo(ap, "misAparatos")))
    falla(G, AP, 0, "quien atiende la noche queda fuera sin poder pedir permiso");
  const otro = /t\.que = 'espera' then \(select o\.aparato from puerta_telefonos o where o\.negocio = t\.negocio and o\.user_id = t\.user_id and o\.que = 'revocado'/.test(ap) && (ap.match(/\$\{OTRO_DE_BAJA\} from puerta_telefonos t/g) ?? []).length === 2;
  const PA = W + "app/admin/PuertaAdmin.tsx", PP = W + "app/panel/EventosPuerta.tsx";
  if (!otro) falla(G, AP, 0, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
  pide(PP, lee(PP), /conOtro\(E2, es, x\.otroDeBaja\), x\.motivo\]/, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
  pide(PA, lee(PA), /x\.otroDeBaja && E2\(/, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
  const an = lee(AN);
  // Toda acción de Noche que llama a marcar, deshacer, adelantar o aclarar una llegada.
  for (const m of an.matchAll(/export async function (\w+)\(/g)) {
    const t = cuerpo(an, m[1]), i = t.search(/\b(marcarNoche|deshacerEntrada|proponerEntrada|aclararNoche)\(/);
    if (i >= 0 && !/const baja = await dadoDeBaja\(a\.negocio\.id, a\.yo\.id\); if \(baja\) return respuestaSegunCobros\(a, r2\(baja\)\);/.test(t.slice(0, i))) falla(G, AN, 0, `${m[1]}: el teléfono dado de baja marca llegadas de Noche`);
  }
  for (const n of ["nocheMarcar", "nocheAdelantar", "nocheDeshacer", "nocheAclarar"]) if (!cuerpo(an, n)) falla(G, AN, 0, `${n} ya no está: revisar qué acción marca la llegada`);
  const pg = lee(PG);
  if (!/const baja = equipo \|\| !enNoche \? null : await \(await import\("@\/lib\/puerta-aparatos"\)\)\.dadoDeBaja\(d\.id, acc\.yo\.id\);/.test(pg) || !/hoy: baja && hoyN \? \{ \.\.\.hoyN, dudas: \[\], mesas: \[\], lista: \[\] \} : hoyN, det: baja && detN && detN\.st !== "pending" && detN\.st !== "change_proposed" \? null : detN \}/.test(pg))
    falla(G, PG, 0, "al teléfono dado de baja le llega quién va esta noche");
  const nr = lee(NR);
  if (!/if \(c\.noc\?\.baja\) out\.push\(notaBaja\(c, c\.noc\.baja\)\); const fila = /.test(nr) || !/if \(c\.noc\?\.baja\) out\.push\(notaBaja\(c, c\.noc\.baja\)\); if \(x\.st === \"pending\"/.test(nr) || !/if \(!x && c\.noc\?\.baja\) return \{/.test(nr) || !/if \(x\.st === "pending" && !c\.noc\?\.baja\) \{/.test(nr) || !/!lista && !x\.llego && !c\.noc\?\.baja\) \{/.test(nr)) falla(G, NR, 0, "el teléfono dado de baja no sabe por qué no ve la noche");
  pide(NR, nr, /notaBaja\(c, c\.noc\.baja\), \.\.\.ayudaCita\(c,/, "la ayuda que espera respuesta no se contesta desde el teléfono dado de baja");
  // Nadie más los llama: otra pantalla que marque llegadas o guarde un evento ya creado pasa por aquí.
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && x !== AN && x !== AE && x !== EV && x !== W + "lib/noche-reservas.ts")) {
    const t = lee(f);
    if (/\b(marcarNoche|deshacerEntrada|proponerEntrada)\(/.test(t) || /\baclararNoche\((?! ?\{ usuario:)/.test(t)) falla(G, f, 0, "marca llegadas de Noche fuera de acciones-noche.ts, sin mirar el teléfono");
    if (/\bguardarEvento\((?!\{ userId: a\.yo\.id, negocio: a\.negocio\.id \}, null, d, \{ enviar: true, origen: "publica", puertaFija: \(await noDesdeFuera\(a\.negocio\.id, a\.yo\.id\)\) \? "todo" : null \})/.test(t)) falla(G, f, 0, "guarda un evento ya creado sin mirar desde qué aparato");
  }
  // (3)
  if (!/puertaCierra: cierra \? \{ \.\.\.cierra\.msg, llave: cierra\.llave \} : null, telefonos: fuera \? \[\] : await \(await import\("@\/lib\/puerta-aparatos"\)\)\.telefonosDe\(d\.id\)/.test(pg)) falla(G, PG, 0, "al aparato que está fuera le llegan los teléfonos de la puerta");
}
