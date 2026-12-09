// Prueba al revés del guardián webhookConnectConSuSecreto (9 dic, encargo whconn: las DOS firmas de los avisos de Stripe y «Conectar los avisos de Stripe»).
// Cada caso siembra UN defecto (la ruta con un solo secreto; una firma que acepta la forma de la otra; el rechazo sin anotar o anotado en cada reintento;
// mirar la forma después de procesar; el tipo nuevo fuera del llavero, de la lista cerrada, de Salud o de «Lo que te toca»; un evento en el endpoint que no
// le toca, en el código o en la ayuda; «Conectar» sin el código, sin candado, con una llave de otro entorno, guardando por otro camino o sin apagar los
// viejos; «Probar» que no mira el endpoint; y lo de la revisión de Sonnet: un secreto que aplica los tipos del otro endpoint (por comportamiento), las
// dos iguales, firmaValida por letras, «Conectar» con una firma del entorno, sin TOLATINO_URL o gastando el código antes), corre el guardián solo y exige SU renglón; después restaura el archivo (try/finally). No toca la base.
// Uso: node pruebas/alreves/alrevesWebhookConnect.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'webhookConnectConSuSecreto';
const RO = 'apps/web/app/api/stripe/webhook/route.ts', L = 'apps/web/lib/stripe-eventos.ts', LL = 'apps/web/lib/tiendas/llavero.ts', SJ = 'infra/comun/secretos.json',
  PQ = 'apps/web/lib/tiendas/paquete.ts', SA = 'apps/web/lib/sistema/salud.ts', SU = 'apps/web/app/admin/SistemaSalud.tsx', DOC = 'docs/ayuda/admin-conciliacion.md',
  GUIA = 'docs/ayuda/admin-llaves-de-las-tiendas.md', AV = 'apps/web/lib/pagos/stripe-avisos.ts', AR = 'apps/web/app/api/admin/llavero/stripe-avisos/route.ts', PR = 'apps/web/lib/llaves-probar.ts';
// [qué, archivo, buscar, poner]
const casos = [
  ['la ruta con UN solo secreto', RO, 'const connect = await llave("STRIPE_WEBHOOK_SECRET_CONNECT");', 'const connect = await llave("STRIPE_WEBHOOK_SECRET");'],
  ['la firma de la plataforma acepta un evento con account', RO, 'firma === "plataforma" && ev.account !== undefined && ev.account !== null ?', 'firma === "plataforma" && ev.account === "nunca" ?'],
  ['la firma de Connect acepta un evento sin account', RO, 'firma === "connect" && !(typeof ev.account === "string" && /^acct_[A-Za-z0-9]{1,200}$/.test(ev.account)) ?', 'firma === "connect" && ev.account === "nunca" ?'],
  ['con las dos firmas iguales, todo cuenta como de la plataforma (no decide la forma)', RO, 'conPlataforma && conConnect ? (ev.account !== undefined && ev.account !== null ? "connect" : "plataforma")', 'conPlataforma && conConnect ? "plataforma"'],
  ['la firma de la plataforma también aplica los tipos de Connect (comportamiento)', RO, '!(firma === "connect" ? DE_CONNECT : DE_PLATAFORMA).has(ev.type)', '!(firma === "connect" ? DE_CONNECT : new Set([...DE_PLATAFORMA, ...DE_CONNECT])).has(ev.type)'],
  ['la firma de Connect aplica cualquier tipo (comportamiento)', RO, '!(firma === "connect" ? DE_CONNECT : DE_PLATAFORMA).has(ev.type)', '!(firma === "connect" ? { has: () => true } : DE_PLATAFORMA).has(ev.type)'],
  ['un tipo de ningún endpoint se aplica (comportamiento)', RO, '!(firma === "connect" ? DE_CONNECT : DE_PLATAFORMA).has(ev.type) ?', '(firma === "connect" ? DE_PLATAFORMA : DE_CONNECT).has(ev.type) ?'],
  ['firmaValida compara la longitud de las cadenas (un v1 multibyte → 500)', 'apps/web/lib/pagos/stripe.ts', 'return b.length === e.length && timingSafeEqual(b, e);', 'return f.length === esperado.length && timingSafeEqual(b, e);'],
  ['guardarTexto deja guardar las dos firmas iguales', LL, '      if (await firmaRepetida(c, x.tipo, x.valor)) throw new FirmaRepetida();\n', ''],
  ['la firma repetida no mira la del entorno', LL, 'process.env[otra.toUpperCase()]', 'process.env["NADA"]'],
  ['pegar: la firma repetida se dice DESPUÉS de gastar el código', 'apps/web/app/api/admin/llavero/route.ts', '  if (await firmaRepetida(db(), tipo, rev.valor)) return no(repetida[0], 409, repetida[1]);\n', ''],
  ['el rechazo no se anota', RO, '    await anotarRechazo(ev, firma, malo).catch(() => undefined);', '    void 0;'],
  ['la forma se mira DESPUÉS de procesar', RO, '  if (malo) {', '  const r0 = await procesarEvento(ev, cuerpo); void r0;\n  if (malo) {'],
  ['el rechazo se anota en cada reintento', L, "\n      where not exists (select 1 from audit_entries where target_kind = 'stripe_event' and target_id = $2 and action = $1)`", '`'],
  ['el tipo nuevo fuera de PROVEEDORES', LL, '  stripe_webhook_secret_connect: { prov: "stripe" },\n', ''],
  ['la forma whsec_ no se revisa para el de Connect', LL, 'case "stripe_webhook_secret": case "stripe_webhook_secret_connect": if', 'case "stripe_webhook_secret": if'],
  ['la lista cerrada sin STRIPE_WEBHOOK_SECRET_CONNECT', SJ, '"llavero": "stripe_webhook_secret_connect"', '"llavero": "stripe_webhook_secret_conect"'],
  ['«Lo que te toca» da Stripe por listo con una sola firma', PQ, ', "stripe_webhook_secret", "stripe_webhook_secret_connect"]', ', "stripe_webhook_secret"]'],
  ['Salud no dice si falta la de Connect', SA, 'sinConnect: !co?.origen,', 'sinConnect: false,'],
  ['Salud da Stripe por completo con las dos firmas iguales', SU, 'completo = !p.faltan.length && !f?.iguales', 'completo = !p.faltan.length'],
  ['account.updated pasa al endpoint de la cuenta', L, 'new Set(["account.updated", "payout.created"', 'new Set(["payout.created"'],
  ['un evento en los dos endpoints', L, 'export const DE_PLATAFORMA: ReadonlySet<string> = new Set(["payment_intent.canceled",', 'export const DE_PLATAFORMA: ReadonlySet<string> = new Set(["payout.paid", "payment_intent.canceled",'],
  ['la lista escrita pone payout.paid en el endpoint de la cuenta', L, '     charge.dispute.created · charge.dispute.updated · charge.dispute.closed\n', '     charge.dispute.created · charge.dispute.updated · charge.dispute.closed · payout.paid\n'],
  ['la ayuda del equipo (ES) olvida un evento de Connect', DOC, '`account.updated` · `payout.created` · `payout.updated` · `payout.paid` · `payout.failed` · `payout.canceled`\n\n**Cada firma', '`account.updated` · `payout.created` · `payout.updated` · `payout.paid` · `payout.failed`\n\n**Cada firma'],
  ['la guía del fundador (EN) pone un evento de Connect en el endpoint de la cuenta', GUIA, '`charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`. Save it', '`charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `payout.paid`. Save it'],
  ['«Conectar» suscribe el de Connect con los eventos de la cuenta', AV, 'connect: true, eventos: () => [...DE_CONNECT].sort()', 'connect: true, eventos: () => [...DE_PLATAFORMA].sort()'],
  ['«Conectar» con una llave de otro entorno', AV, '  if (!llaveDelEntorno(key)) return { error: "llave_de_otro_entorno" };\n', ''],
  ['«Conectar» con una firma del entorno crea y apaga endpoints', AV, '  if (env.length) return { error: "firma_del_entorno", detalle: env.sort().join(",") };\n', ''],
  ['«Conectar» no vuelve a mirar el entorno con el candado', AV, '      const otra = await revisarAntes();\n      if (otra) return { ok: false, ...otra };\n', ''],
  ['«Conectar» registra endpoints sin TOLATINO_URL (a nombre del sandbox)', AV, '(paraCrear || ENTORNO === "produccion" ? "" :', '(ENTORNO === "produccion" ? "" :'],
  ['«Conectar»: si soltar el candado falla, la conexión vuelve al pool con él', AV, ".catch(() => { descartar = true; })", ".catch(() => undefined)"],
  ['«Conectar» gasta el código antes de mirar lo que se sabe sin Stripe', AR, '  const antes = await revisarAntes();\n  if (antes) return negado({ ok: false, ...antes });\n', ''],
  ['«Conectar» sin candado (dos toques crean cuatro endpoints)', AV, "    await c.query(`select pg_advisory_lock(hashtext('tl:stripe-avisos'))`);\n", ''],
  ['«Conectar» guarda el secreto por otro camino', AV, 'await tx((t) => guardarTexto(t, { tipo: f.tipo, valor: secreto,', 'await tx((t) => guardarTexto(t, { tipo: f.tipo, valor: secreto.trim(),'],
  ['«Conectar» deja encendidos los endpoints viejos', AV, '{ disabled: true }); apagados++; }', '{ disabled: false }); apagados++; }'],
  ['«Conectar» sin el código al teléfono', AR, 'const cod = await tx((c) => consumirCodigo(c, s.phone, "llavero", codigo));', 'const cod = "ok" as string;'],
  ['«Conectar» sin el permiso de editar', AR, '!s.puede("integ", "editar")', '!s.puede("integ", "ver")'],
  ['«Probar» de las firmas sin mirar el endpoint', PR, '"stripe_secret_key", "stripe_webhook_secret", "stripe_webhook_secret_connect",', '"stripe_secret_key",'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; }
  catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; }
};
total++; const limpioAntes = !correr(); if (limpioAntes) bien++; console.log(`  ${limpioAntes ? '✓' : '✗'} ${G} pasa limpio antes de inyectar`);
for (const [que, f, a, b] of casos) {
  total++;
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 80)}`); continue; }
  let linea;
  try { fs.writeFileSync(ruta, orig.replace(a, () => b)); linea = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (linea) bien++;
  console.log(`  ${linea ? '✓' : '✗'} ${que}${linea ? ' → ' + linea.trim().slice(0, 180) : ' → NO CAYÓ'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
