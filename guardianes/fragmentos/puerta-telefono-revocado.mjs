// 24 dic (Seguridad · S-67 · 1369) · Guardián puertaTelefonoRevocado. Un teléfono revocado en la puerta de un negocio no vuelve a abrirla ni a leerla hasta que se lo permitan:
//   (1) la base: revocar una puerta deja fuera ese teléfono (y cierra las otras que tenía), nada se borra ni se reescribe, y puerta_aparato decide;
//   (2) el servidor lo pregunta en cada petición: acceso, lista de puertas, abrir, lo guardado sin señal y el paquete; nadie abre ni lee por otro camino;
//   (3) quién permite: el negocio, desde un aparato que esté dentro; el dueño, con su llave de acceso de antes; el Super Admin, con motivo, y nunca lo suyo;
//   (4) desde un aparato que está fuera no se mete a nadie en la puerta; y todo queda en la auditoría.
// Al revés: pruebas/alreves/alrevesPuertaTelefonoRevocado.cjs. Lo que pasa de verdad: pruebas/e2e/puerta-telefono-revocado.cjs.
const G = "puertaTelefonoRevocado";
export const NOMBRE = G;
export function puertaTelefonoRevocado({ falla, sinComent, ultimaFn, readFileSync, codigo }) {
  const M = "packages/db/migrations/1369_puerta_telefono_revocado.sql", AP = "apps/web/lib/puerta-aparatos.ts", PU = "apps/web/lib/puerta.ts", PS = "apps/web/lib/puerta-sync.ts", LL = "apps/web/lib/llaves/llaves.ts",
    A = "apps/web/app/panel/acciones-puerta.ts", PA = "apps/web/app/(puerta)/puerta/acciones.ts", RP = "apps/web/app/api/puerta/paquete/route.ts", HK = "apps/web/app/(puerta)/puerta/sin-conexion/usePuertaLocal.ts", AD = "apps/web/app/admin/acciones-puerta-adm.ts", FL = "apps/web/lib/puerta-flujo.ts";
  const uno = (t) => t.replace(/--[^\n]*/g, "").replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); }, lee = (f) => uno(sinComent(f));
  const fn = (n, re, m) => pide(M, uno(ultimaFn(n) ?? ""), re, m), mig = uno(readFileSync(M, "utf8"));
  const cuerpo = (t, n) => { const e = new RegExp(`(export )?(async )?function ${n}\\(`).exec(t); if (!e) return ""; const i = e.index, d = i + e[0].length, z = t.slice(d).search(/ (export )?(async )?function \w+\(/); return z < 0 ? t.slice(i) : t.slice(i, d + z); };
  // (1)
  pide(M, mig, /create trigger door_sessions_revocada after update of ended_by on door_sessions for each row when \(new\.ended_by = 'revoked' and old\.ended_by is distinct from 'revoked'\)/, "revocar una puerta no deja fuera el teléfono");
  fn("door_sessions_revocada", /insert into door_revoked_devices.*new\.device,.*update door_sessions set ended_at = now\(\), ended_by = 'revoked'.*device = new\.device and id <> new\.id and ended_at is null/, "el teléfono revocado conserva otra puerta abierta, o no queda anotado");
  pide(M, mig, /create trigger door_sessions_aparato before insert on door_sessions for each row/, "la base abre una puerta en un teléfono revocado");
  fn("door_sessions_aparato", /r\.lifted_at is null and r\.device = new\.device\) then raise exception 'puerta_aparato/, "la base abre una puerta en un teléfono revocado");
  fn("puerta_aparato", /r\.business_id = p_business and r\.lifted_at is null and \(r\.device = p_device or r\.device = \(select device from s\)\)\) then 'revocado'/, "el teléfono revocado pasa con otra cuenta, o cambiando su marca o su sesión");
  fn("puerta_aparato", /select q\.status = 'allowed' and q\.decided_at > r\.at .*q\.user_id = p_user and q\.device = e\.id order by q\.id desc limit 1\), false\)/, "vale un permiso de antes de la revocación, de otra persona o ya negado");
  fn("puerta_aparato", /k\.created_at < r\.since - interval '24 hours' and not k\.blocked .*not exists \(select 1 from blocked_devices b .*not aparatos_distintos\(v\.user_agent, k\.user_agent\)/, "se da por conocido un aparato que podría ser el mismo teléfono");
  fn("aparatos_distintos", /array\['ipad', 'iphone'\] and array\[a, b\] && array\['mac'\] and .* !~ 'Chrome\/\|Firefox\/'/, "un iPhone en «sitio de escritorio» pasa por una computadora");
  fn("puerta_aparato", /then 'ok' else 'espera' end/, "lo que no se sabe es «espera», nunca «ok»");
  fn("door_revoked_devices_antes", /tg_op = 'DELETE' then raise exception.*old\.lifted_at is not null then raise exception/, "un teléfono revocado se borra o se reescribe");
  fn("door_device_requests_antes", /tg_op = 'DELETE' then raise exception.*old\.status <> 'waiting' then raise exception/, "una decisión se borra o se reescribe");
  // (2)
  const pu = lee(PU), ps = lee(PS), ap = lee(AP), a = lee(A), pa = lee(PA), ll = lee(LL);
  pide(PU, cuerpo(pu, "accesoPuerta"), /const a = ap \?\? \(await aparatoDeAhora\(\)\);.*puerta_acceso\(s\.id, \$2\) and puerta_aparato\(s\.business_id, \$2, \$3, \$4::uuid\) = 'ok'`, \[sesion, userId, a\.huella, a\.device\]/, "escanear o leer la puerta no mira el aparato en cada petición");
  const mp = cuerpo(pu, "misPuertas");
  pide(PU, mp, /puerta_puede\(d\.id, \$1, x\.staff\) and puerta_aparato\(e\.business_id, \$1, \$2, \$3::uuid\) = 'ok' as abrible/, "la app le ofrece la puerta a un teléfono que está fuera");
  pide(PU, mp, /puerta_acceso\(s\.id, \$1\) and puerta_aparato\(s\.business_id, \$1, \$2, \$3::uuid\) = 'ok' order by/, "la app dice que sigue en la puerta y no borra lo guardado");
  const ab = cuerpo(pu, "abrirPuerta"), iE = ab.search(/if \(est !== "ok"\) return NO_ESTE\(est\);/), iI = ab.search(/insert into door_sessions/);
  if (iE < 0 || iI < 0 || iE > iI || !/estadoAparato\(neg, userId, \{ huella: ap\.huella, device: device \?\? ap\.device \}, c\)/.test(ab)) falla(G, PU, 0, "abrir la puerta no mira el aparato antes de abrir");
  pide(PS, ps, /const est = await estadoEnSesion\(sesion, userId, await aparatoDeAhora\(\)\); if \(est === "revocado"\) return no\([^;]*cerrada: true, revocada: true \}\); if \(est === "espera"\) return no\([^;]*cerrada: true, ajena: true \}\);/, "lo guardado sin señal sube desde un teléfono que está fuera");
  pide(RP, lee(RP), /const ctx = await accesoPuerta\(u\.id/, "el paquete sin señal sale sin mirar el aparato");
  pide(HK, lee(HK), /soloLista \? L\.soloCola\(sesion\) : L\.borrarSesion\(sesion\)/, "el teléfono no borra lo guardado al quedar fuera");
  for (const [f, n] of [[PA, "puertaAbrir"], [A, "evtPuertaAbrir"]]) pide(f, cuerpo(f === PA ? pa : a, n), /await dispositivo\(true\)\)/, `${n}: la puerta se abre sin saber en qué teléfono`);
  for (const f of codigo) {
    if (!/^apps\/web\/.*\.tsx?$/.test(f)) continue;
    const t = sinComent(f);
    if (f !== PU && /insert into door_sessions\b/.test(t)) falla(G, f, 0, "la puerta se abre solo con abrirPuerta");
    if (f !== AP && /(insert into|update) door_(revoked_devices|device_requests)\b/.test(t)) falla(G, f, 0, "los teléfonos de la puerta solo cambian en lib/puerta-aparatos.ts");
  }
  if (ab.search(/pg_advisory_xact_lock\(hashtextextended\('puerta-aparatos:' \|\| \$1, 0\)\)/) < 0 || !/pg_advisory_xact_lock\(hashtextextended\('puerta-aparatos:' \|\| \$1, 0\)\)`, \[negocio\]\); return c\.query\(`select puerta_revocar\(/.test(lee(FL))) falla(G, PU, 0, "abrir y revocar a la vez deja una puerta abierta en el teléfono revocado");
  pide(HK, lee(HK), /export async function revisarGuardadas\(\).*if \(r\.j\.ajena\) await L\.soloCola\(x\.s\); else if \(r\.j\.cerrada\) await L\.borrarSesion\(x\.s\);/, "las otras puertas guardadas en el teléfono revocado no se borran");
  for (const f of ["apps/web/app/(puerta)/puerta/Puerta.tsx", "apps/web/app/(puerta)/puerta/sin-conexion/SinSenal.tsx"]) pide(f, lee(f), /revisarGuardadas\(\)/, "las otras puertas guardadas en el teléfono revocado no se borran");
  // El panel de ese mismo teléfono tampoco lee la puerta
  const PF = "apps/web/app/panel/acciones-puerta-flujo.ts", PG = "apps/web/app/panel/[id]/[[...r]]/page.tsx", V = "apps/web/app/api/puerta/vivo/route.ts", pf = lee(PF), pg = lee(PG);
  for (const m of pf.matchAll(/export async function (\w+)\(/g)) pide(PF, cuerpo(pf, m[1]), /if \(!a\) return SIN_ACCESO; const fuera = await desdeFuera\(a\.negocio\.id, a\.yo\.id\); if \(fuera\) return bi\(fuera\.msg\);/, `${m[1]}: el panel del teléfono que está fuera lee o marca la puerta`);
  if (!/const puerta0 = det6 && !fuera \? /.test(pg) || !/quien: fuera \? \[\] : quien, ventas: fuera && ventas \? \{ \.\.\.ventas, compradores: \[\], mesas: \[\] \} : ventas,/.test(pg) || !/\.porterosDe\(d\.id\)\.then\(\(L\) => \(fuera \? \[\] : L\)\)/.test(pg) || !/despues: fuera \? null : despues, espera: fuera \? null : espera/.test(pg)) falla(G, PG, 0, "el panel del teléfono que está fuera enseña la puerta o la lista de quién va");
  if ((lee(V).match(/\(await estadoAparato\(a\.negocio\.id, u\.id, ap\)\) [!=]== "ok"/g) ?? []).length !== 2) falla(G, V, 0, "el Monitor en vivo no mira el aparato al abrir y en cada cambio");
  // (3)
  const pk = cuerpo(ap, "permitirConLlave"), iD = pk.search(/owner_user_id = \$2::uuid/), iS = pk.search(/if \(e !== "espera"\) return/), iU = pk.search(/usarConfirmacionEn\(c, u, prueba, "door_device", desde\); if \(v !== "ok"\) return/), iP = pk.search(/set status = 'allowed'/);
  if ([iD, iS, iU, iP].some((x) => x < 0) || !(iD < iS && iS < iU && iU < iP) || !/return tx\(/.test(pk)) falla(G, AP, 0, "permitirConLlave: solo el dueño, nunca desde el revocado, con la llave gastada antes de permitir y en la misma transacción");
  pide(AP, ap, /const DESDE = `\(select min\(r\.since\) - interval '24 hours' from door_revoked_devices r where r\.business_id = \$1 and r\.user_id = \$2::uuid and r\.lifted_at is null\)`/, "la llave tiene que ser de antes de abrir la puerta en el teléfono perdido");
  pide(LL, cuerpo(ll, "usarConfirmacionEn"), /if \(proposito === "door_device" && !\(antesDe && \(await c\.query\(`select 1 from passkeys where id = \$1 and created_at < \$2`, \[f\.k\.id, antesDe\]\)\)\.rowCount\)\) return mal\("llave_nueva"\);/, "vale una llave guardada después de perder el teléfono");
  const cs = (n) => [...readFileSync(M, "utf8").matchAll(new RegExp(`add constraint ${n}\\s+check \\(([^;]*)\\);`, "g"))].at(-1)?.[1] ?? "";
  if (!/'data_export', 'account_delete', 'door_device'/.test(cs("webauthn_challenges_purpose_check")) || !/not in \('data_export', 'account_delete', 'door_device'\) or user_id is not null/.test(cs("webauthn_challenges_confirmar_con_cuenta"))) falla(G, M, 0, "el reto de la puerta nace sin cuenta");
  const pp = cuerpo(ap, "pedirPermiso");
  if (!/pg_advisory_xact_lock/.test(pp) || !/\$\{TIENE_PUERTA\}/.test(pp) || !/if \(e === "revocado"\) return NO_ESTE\(e\);/.test(pp) || !/if \(p\.n >= 5\) return no\(/.test(pp)) falla(G, AP, 0, "pedir permiso: solo quien tiene puerta ahí, nunca el revocado, una vez y con tope al día");
  const da = cuerpo(ap, "decidirTelefonoAdmin");
  if (!/if \(!s\.puede\("evt", "aprobar"\)\) return/.test(da) || !/if \(m\.length < 10\) return no\(/.test(da) || !/from puerta_telefonos where id = \$1::bigint and que = \$3 and \(cardinality\(\$2::text\[\]\) = 0 or city_id = any\(\$2::text\[\]\)\)/.test(da) || !/if \(await esSuNegocio\(c, s\.id, x\.negocio\)\) return/.test(da) || !/if \(await esSuPersona\(c, s\.id, x\.uid\)\) return/.test(da) || !/if \(d\.ok\) await auditar\(c, /.test(da))
    falla(G, AP, 0, "el Super Admin decide sin permiso, sin motivo, fuera de su ciudad, lo suyo, o sin dejar registro");
  pide(AD, cuerpo(lee(AD), "puertaTelefono"), /await requerir\("evt", "aprobar"\); if \(!\(await mismoOrigen\(\)\)\) return/, "la acción del Super Admin no pide permiso");
  // (4)
  pide(AP, cuerpo(ap, "desdeFuera"), /const e = await estadoAparato\(negocio, userId, await aparatoDeAhora\(\), c\); return e === "ok" \? null : NO_ESTE\(e\);/, "el panel no mira desde qué aparato se mete a alguien");
  // Toda acción de la puerta del panel, también las que vengan: solo quitar gente vale desde fuera, y abrir lo mira abrirPuerta.
  const SIN_MIRAR = ["evtPorteroQuitar", "evtPorteroDesasignar", "evtPuertaCerrarSesion", "evtPuertaAbrir"], ACC = [...a.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]).filter((n) => !SIN_MIRAR.includes(n));
  for (const n of new Set([...ACC, "evtPorteroInvitar", "evtPorteroReenviar", "evtPorteroAsignar", "evtPorteroDevolver", "evtPuertaRevocar", "evtTelefonoDecidir", "evtTelefonoReabrir", "evtPuertaReglas", "evtIncidenciaCerrar"])) pide(A, cuerpo(a, n), /tx\(async \(c\) => \{ const falta = await yaNoPuede\(c, a\); if \(falta\) return falta; const fuera = await desdeFuera\(a\.negocio\.id, a\.yo\.id, c\); if \(fuera\) return fuera;/, `${n}: desde un teléfono que está fuera se mete a alguien en la puerta o se cambia lo suyo`);
  const AE = "apps/web/app/panel/acciones-eventos.ts", ae = lee(AE);
  pide(AE, cuerpo(ae, "evtCortesia"), /const fuera = await desdeFuera\(a\.negocio\.id, a\.yo\.id\); if \(fuera\) return \{ ok: false, mensaje: fuera\.msg \};.*darCortesia\(/, "evtCortesia: desde un teléfono que está fuera se dan entradas");
  pide(AE, cuerpo(ae, "evtBoletosOrden"), /if \(!a \|\| \(await desdeFuera\(a\.negocio\.id, a\.yo\.id\)\)\) return \[\];.*boletosOrdenPanel\(/, "evtBoletosOrden: desde un teléfono que está fuera se leen los boletos");
  if (!/const fuera = !equipo && \(await \(await import\("@\/lib\/puerta-aparatos"\)\)\.desdeFuera\(d\.id, acc\.yo\.id\)\);/.test(pg)) falla(G, PG, 0, "la página del panel no mira desde qué aparato se abre");
  const EQ = "apps/web/app/panel/acciones-equipo.ts", eq = lee(EQ);
  pide(EQ, cuerpo(eq, "desdeDentro"), /const f = await desdeFuera\(a\.negocio\.id, a\.yo\.id, c\); if \(f\) throw new NoToca\(f\.msg\);/, "el equipo no mira desde qué aparato se mete a alguien");
  for (const [n, re] of [["equipoInvitar", /await desdeDentro\(c, a\);.*insert into business_members/], ["equipoReenviar", /await desdeDentro\(c, a\);.*set invite_code/], ["equipoEnlace", /await desdeDentro\(c, a\);.*select '\/e\/'/], ["equipoResponder", /if \(aceptar\) await desdeDentro\(c, a\);.*set status = 'active'/], ["equipoPermisos", /if \(partes\.some\(\(x\) => !m\.partes\.includes\(x\)\)\) await desdeDentro\(c, a\);.*await ponerPartes\(/]])
    pide(EQ, cuerpo(eq, n), re, `${n}: desde un teléfono que está fuera se mete a alguien por el equipo`);
  for (const n of ["evtTelefonoDecidir", "evtTelefonoReabrir"]) pide(A, cuerpo(a, n), /if \(r\.ok\) await auditar\(c, a, /, `${n}: permitir un teléfono no queda en la auditoría`);
}
