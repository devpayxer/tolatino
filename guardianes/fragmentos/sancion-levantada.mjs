// 23 dic (ADM-4, TAR-3, TAR-4, ADM-2) · Guardián sancionLevantada (permisos y datos personales): lo que se levanta o vuelve a verse se dice, y su apelación no queda colgada.
//   (1) una sanción a una persona se levanta SOLO en levantarSanciones() (lib/apelaciones.ts), con la cuenta bloqueada antes; «Levantar» del 360° la usa, cierra las apelaciones y avisa;
//   (2) quien devuelve contenido por otro camino (mostrar el evento, permitir los eventos, «Se queda», publicar la foto) cierra su apelación abierta con cerrarApelacionesDe();
//   (3) decidirApelacion no «mantiene» lo que ya volvió, y la base (la última appeals_antes, como su dueño) tampoco; sin decidor solo se cierra a favor y si ya volvió;
//   (4) apelar y decidir toman primero lo apelado; quien no podía decidir la apelación queda sin firmarla;
//   (5) un aviso viejo se abre solo a su dueño;  (6) los motivos de plantilla viven en lib/motivos-plantilla.ts, y un aviso no pone dos puntos finales.
//   (7) Seguridad · S-66 (servidor, pantalla y base);  (8) aplicar una sanción nunca baja el estado de la cuenta: lo pone ponerCuentaAlDia con la más fuerte viva;
//   (9) la purga de una cuenta cierra sus apelaciones abiertas y su caso, sin decidirlas (la base solo lo deja con la cuenta borrada).
//   (10) el motivo con que se levantó una sanción llega a la persona solo si se escribió para ella (lift_reason_visible, 1164); lo de antes nunca.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesSancionLevantada.cjs. Lo que pasa de verdad: pruebas/e2e/sancion-levantada.cjs.
const G = "sancionLevantada";
export const NOMBRE = G;
const W = "apps/web/", AP = `${W}lib/apelaciones.ts`, AU = `${W}app/admin/acciones-usuarios.ts`, AC = `${W}app/admin/acciones-confianza.ts`, FR = `${W}lib/fotos-revision.ts`, AV = `${W}lib/avisos.ts`, MP = `${W}lib/motivos-plantilla.ts`, COLAS = `${W}lib/admin-colas.ts`, PU = `${W}lib/datos/purgar.ts`, MIG = "packages/db/migrations (la última appeals_antes)";
const u = (t) => t.replace(/\s+/g, " ");

export function sancionLevantada({ existsSync, falla, sinComent, archivos, ultimaFn, readFileSync, readdirSync }) {
  for (const f of [AP, AU, AC, FR, AV, MP, COLAS, PU]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const fnDe = (t, n) => { const i = t.search(new RegExp(`\\n(?:export )?(?:async )?function ${n}\\(`)); if (i < 0) return ""; const j = t.indexOf("\n}", i + 1); return t.slice(i, j < 0 ? undefined : j + 2); };
  const fn = (f, n) => u(fnDe(sinComent(f), n));
  const antes = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b); return i >= 0 && j > i; };
  const dia = fn(AP, "ponerCuentaAlDia");
  // (1)
  const lev = fn(AP, "levantarSanciones");
  if (!antes(lev, "select 1 from users where id = $1::uuid for update", "update sanctions set lifted_at") || !antes(lev, "order by sanctions.id for update", "update sanctions set lifted_at")) falla(G, AP, 0, "levantarSanciones toma la cuenta y sus sanciones antes de levantarlas");
  const DEVUELVE = [/update events set hidden_at = null/, /update event_organizers set blocked_at = null/, /update (?:com_posts|com_comments|\$\{tabla\}) set status = 'visible', hidden_by = null/];
  for (const f of archivos.filter((x) => /^(apps\/web\/(app|lib)|services|scripts)\/.*\.(tsx?|mjs)$/.test(x) && existsSync(x))) {
    const crudo = readFileSync(f, "utf8");
    if (!/sanctions|users set|events set|event_organizers set|set status = 'visible'|razón: no rompe las reglas/.test(crudo)) continue;
    const t = sinComent(f), resto = f === AP ? u(t).replace(lev, "").replace(dia, "") : u(t);
    if (/update sanctions set[^`]*lifted_at/.test(resto)) falla(G, f, 0, "una sanción se levanta solo con levantarSanciones() (lib/apelaciones.ts)");
    if (/update users set status = 'active'[^`]*status in \('muted', 'suspended', 'banned'\)/.test(resto)) falla(G, f, 0, "la cuenta vuelve a activa solo con levantarSanciones() (lib/apelaciones.ts)");
    if (/update users set status = (?:'(?:muted|suspended|banned)'|\$\d)/.test(resto)) falla(G, f, 0, "el estado de una cuenta sancionada lo pone solo ponerCuentaAlDia() (lib/apelaciones.ts)");
    if (f !== MP && t.includes("Tenía razón: no rompe las reglas")) falla(G, f, 0, "los motivos de plantilla viven solo en lib/motivos-plantilla.ts");
    // (2) · en lib/apelaciones.ts lo devuelve decidirApelacion, que decide esa misma apelación.
    if (f !== AP) for (const m of t.matchAll(/\n(?:export )?async function (\w+)\(/g)) {
      const b = fnDe(t, m[1]);
      for (const re of DEVUELVE) { const i = b.search(re); if (i >= 0 && !/await cerrarApelacionesDe\(/.test(b.slice(i))) falla(G, f, 0, `«${m[1]}» devuelve algo y no cierra su apelación abierta (cerrarApelacionesDe)`); }
    }
  }
  const l = fn(AU, "levantar");
  if (!antes(l, "await levantarSanciones(c,", 'await cerrarApelacionesDe(c, "sanction", L.map((x) => x.id), s.id, m)')) falla(G, AU, 0, "«Levantar» usa levantarSanciones y cierra las apelaciones de esas sanciones en la misma transacción");
  if (!l.includes("if (r.ok && hecho) await avisarLevantada(hecho);")) falla(G, AU, 0, "«Levantar» avisa a la persona después de guardar");
  const rev = fn(FR, "revisarRetenida"), per = fn(FR, "decidirFotoPorPersona");
  if (!antes(rev, "await aVisible(", "await cerrarPedidoDeRevision(c, f.id, null)") || !per.includes('if (accion === "lifted" && !enApelacion) await cerrarPedidoDeRevision(c, mediaId, staffId);') || !/cerrarApelacionesDe\(/.test(fn(FR, "cerrarPedidoDeRevision")))
    falla(G, FR, 0, "una foto que se publica sin pasar por su apelación cierra su pedido de revisión");
  // (3)
  const d = fn(AP, "decidirApelacion");
  if (!d.includes("apelado_ya_volvio(target_kind, target_id) as volvio") || !antes(d, 'if (accion === "upheld" && a.volvio) return { err:', "update appeals set status")) falla(G, AP, 0, "decidirApelacion no «mantiene» lo que ya se levantó o volvió");
  if (!d.includes("await levantarSanciones(c, { userId: a.uid")) falla(G, AP, 0, "decidirApelacion levanta la sanción con levantarSanciones()");
  const b = u(ultimaFn("appeals_antes"));
  if (!b.includes("if new.status = 'upheld' and apelado_ya_volvio(old.target_kind, old.target_id) then raise exception")) falla(G, MIG, 0, "la base rechaza «mantener» lo que ya volvió");
  if (!b.includes("if new.decided_by is null and not (new.status = 'lifted' and apelado_ya_volvio(old.target_kind, old.target_id)) then raise exception")) falla(G, MIG, 0, "la base solo deja sin decidor lo que ya volvió, y a favor");
  let ult = ""; for (const x of readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).sort()) for (const m of readFileSync(`packages/db/migrations/${x}`, "utf8").matchAll(/create or replace function appeals_antes\(\)[^$]*\$\$|alter function appeals_antes\(\)[^;]*;/g)) ult = m[0];
  if (!/security definer set search_path = public, pg_temp/.test(ult)) falla(G, MIG, 0, "appeals_antes corre como su dueño (0455): quien la vuelve a crear lo repite");
  // (4)
  if (!antes(fn(AC, "decidirApel"), "await tomarLoApelado(c, id);", 'abrir(c, s, id, "apel")')) falla(G, AC, 0, "decidirApel toma lo apelado antes de abrir el caso");
  if (!antes(fn(AP, "apelar"), "await tomarCosa(c,", "insert into appeals")) falla(G, AP, 0, "apelar toma lo apelado antes de guardar la apelación");
  if (!d.includes("if (a.por_suya || a.suya) decide = null;") || !d.includes("[a.id, accion, decide, motivo]")) falla(G, AP, 0, "quien sancionó (o apela) no firma la decisión aunque la haya levantado");
  // (7)
  if (!antes(d, "if (a.oculta_hoy) a.por_suya = true;", "if (a.por_suya) return { err:") || !d.includes("cuenta_que_queda(apelado_oculto_por(target_kind, target_id)) = cuenta_que_queda($2::uuid)")) falla(G, AP, 0, "Seguridad · S-66 en el servidor");
  if (!fn(AP, "cerrarPorElCaso").includes("and coalesce(cuenta_que_queda(apelado_oculto_por(target_kind, target_id)) <> cuenta_que_queda($2::uuid), true)")) falla(G, AP, 0, "Seguridad · S-66 al cerrar por el caso");
  if (!antes(d, "update appeals set status", '"upheld", motivo)')) falla(G, AP, 0, "la decisión se guarda antes de rechazar la foto (la foto rechazada lleva a quien decidió)");
  if (!b.includes("if cuenta_que_queda(new.decided_by) = cuenta_que_queda(apelado_oculto_por(old.target_kind, old.target_id)) then raise exception")) falla(G, MIG, 0, "Seguridad · S-66 en la base");
  const cola = u(sinComent(COLAS));
  if (!cola.includes("esSuPersona(db(), s.id, ap.por_hoy)") || !cola.includes("const mia = sanciono || hoy;")) falla(G, COLAS, 0, "Seguridad · S-66 en la ficha");
  // (8)
  if (!fn(AP, "aplicarSancion").includes("await ponerCuentaAlDia(c, s.userId);")) falla(G, AP, 0, "aplicarSancion deja la cuenta con la sanción más fuerte viva (ponerCuentaAlDia)");
  if (!lev.includes("await ponerCuentaAlDia(c, x.userId, true);")) falla(G, AP, 0, "levantarSanciones deja la cuenta con la sanción más fuerte que le quede");
  if (!dia.includes("levanta ? FUERZA.slice(nivel(r.kind)) : FUERZA.slice(0, nivel(r.kind) + 1)") || !dia.includes("sort((a, b) => nivel(b.kind) - nivel(a.kind))[0]") || !dia.includes("else if (levanta) await c.query(`update users set status = 'active'")) falla(G, AP, 0, "sin levantar nada, la cuenta nunca baja de estado");
  // (9)
  const pu = fn(PU, "purgarUna");
  if (!antes(pu, "const n = await paso(c, f, cuenta, u.phone, lote);", "select appeals_cerrar_de_cuenta($1::uuid)")) falla(G, PU, 0, "la purga cierra las apelaciones abiertas de la cuenta, ya marcada como borrada");
  if (!/if new\.status = 'closed' then if not exists \(select 1 from users u where u\.id = cuenta_que_queda\(old\.user_id\) and \(u\.status = 'deleted' or u\.delete_at <= now\(\)\)\) then raise exception/.test(b)) falla(G, MIG, 0, "la base solo cierra sin decidir la apelación de una cuenta borrada");
  if (!/new\.decided_by := null; new\.decided_at := null; new\.decision_reason := null; return new; end if;/.test(b)) falla(G, MIG, 0, "una apelación cerrada sin decidir no lleva decidor, fecha ni motivo (no cuenta como decidida)");
  const cc = u(ultimaFn("appeals_cerrar_de_cuenta"));
  if (!antes(cc, "update queue_items set status = 'decided'", "update appeals set status = 'closed' where user_id = p_user and status = 'open'")) falla(G, MIG, 0, "al cerrar las apelaciones de una cuenta sale también su caso de la cola");
  // (10)
  if (!lev.includes("lift_reason = $3, lift_reason_visible = true where")) falla(G, AP, 0, "levantarSanciones marca su motivo como escrito para la persona (lift_reason_visible)");
  const m64 = readdirSync("packages/db/migrations").filter((y) => y.endsWith(".sql")).map((y) => u(readFileSync(`packages/db/migrations/${y}`, "utf8")).replace(/--[^;]*?(?=begin;)/, ""));
  if (!m64.some((t) => t.includes("alter table sanctions add column if not exists lift_reason_visible boolean not null default false;")) || m64.some((t) => /update sanctions set[^;]*lift_reason_visible = true|lift_reason_visible set default true/.test(t))) falla(G, "packages/db/migrations", 0, "los motivos de antes se quedan sin enseñar (lift_reason_visible falso)");
  // Quien lee lift_reason de una sanción: el equipo (sus dos lecturas) o, para la persona, con la marca.
  const DEL_EQUIPO = [`${W}lib/admin-usuarios.ts`, `${W}lib/repartidor-admin.ts`, `${W}app/admin/U360.tsx`, `${W}lib/compa/interruptores.ts`, AU];
  for (const f of archivos.filter((x) => /^(apps\/web\/(app|lib)|services)\/.*\.(tsx?|mjs)$/.test(x) && existsSync(x) && !DEL_EQUIPO.includes(x))) {
    if (!readFileSync(f, "utf8").includes("lift_reason")) continue;
    const t = u(sinComent(f)).replaceAll("lift_reason = $3, lift_reason_visible = true", "")
      .replaceAll("update door_revoked_devices set lifted_at = clock_timestamp(), lifted_by = $3::uuid, lifted_kind = $4, lift_reason = $5 where", "") /* el teléfono revocado de la puerta: solo se escribe */.replaceAll("case when s.lifted_at is not null and s.lift_reason_visible then s.lift_reason end as porque", "");
    if (t.includes("lift_reason")) falla(G, f, 0, "el motivo de «Levantar» solo sale del equipo con su marca (lift_reason_visible)");
  }
  if (/lift_reason/.test(readFileSync("packages/db/mapa-de-datos.json", "utf8"))) falla(G, "packages/db/mapa-de-datos.json", 0, "el motivo de «Levantar» no va en la exportación de datos");
  // (5)
  const s = u(sinComent(AP)), p = s.slice(s.indexOf("const PASADO = `"), s.indexOf("const pasadoDe"));
  if (!p.includes("and s.target_kind = 'user' and s.target_id = $1::text and") || !p.includes("where $2::text <> 'sanction' and a.user_id = $1::uuid and a.target_kind = $2::text")) falla(G, AP, 0, "un aviso viejo se abre solo a su dueño");
  if (!p.includes("where $2::text = 'evt_org' and b.id = $3::text and exists (select 1 from business_members bm where bm.business_id = b.id and bm.user_id = $1::uuid and bm.kind = 'owner' and bm.status = 'active') and exists (select 1 from notifications n where n.user_id = $1::uuid")) falla(G, AP, 0, "el aviso del organizador se abre solo a su dueño, y si lo recibió");
  if (!p.includes("case when a.target_kind = 'media' then null else a.hidden_reason end")) falla(G, AP, 0, "el motivo copiado de una foto no sale a la persona");
  if ((fn(AP, "avisoDe").match(/\?\? pasadoDe\(userId, k, id\)/g) ?? []).length !== 2) falla(G, AP, 0, "un aviso que ya se levantó o volvió se puede abrir");
  // (6)
  if (!u(sinComent(AV)).includes("return punto && /[.!?…]\\s*$/.test(s) ? s.trimEnd() : s + punto;")) falla(G, AV, 0, "un aviso no pone un punto después de un valor que ya cierra la frase");
}
