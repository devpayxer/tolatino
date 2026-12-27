// 24 dic (S-72 · 1144) · El negocio cambia de dueño con un cliente a mitad de la verificación de su banco (3-D Secure, ···· 3184), contra el simulador, en el teléfono:
//   1 · el dueño nuevo todavía no conectó: el cliente confirma y no se cobra a la cuenta del anterior; lo que confirmó se suelta;
//   2 · el dueño nuevo ya conectó: el cliente confirma en la hoja que tenía abierta, la app pide confirmar otra vez y queda UN depósito, en la cuenta nueva.
// Uso: node pruebas/e2e/verificacion-cambio-dueno.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const N = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, sql = N.sql, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓ ' + m); };
const hex = () => crypto.randomBytes(5).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const crudo = async (fn) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const viva = async (b) => (await q1(`select stripe_account_id as a from stripe_accounts where business_id = $1`, [b]))?.a ?? null;
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const errores = [];
const pagina = async (br, tel) => { const x = await br.newContext(tel ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await N.medios(x); const p = await x.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
const foto = async (p, k) => { if (CAP) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(CAP, `${k}.png`), fullPage: true }); } };
const conectar = async (p, id) => { await p.goto(`${B}/panel/${id}/cobros`); await clic(p.getByRole('button', { name: 'Conectar con Stripe' })); await p.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor({ timeout: 20000 }); };


const hoja = (p) => p.locator('[data-pantalla="PAGO-3DS"]');
(async () => {
  const br = await chromium.launch();
  try {
    const CB = cargarApp('apps/web/lib/negocio-cambios.ts', { 'apps/web/lib/db.ts': D });
    const negocio = async () => {
      const A = await N.publicarBarberia(br, { nombre: 'Ana', apellido: 'Primera' }), id = A.id;
      const pa = await pagina(br, true); await N.entrarComo(pa, A.tel); await conectar(pa, id);
      await db.query(`insert into booking_policies (business_id, deposit_cents) values ($1, 1000) on conflict (business_id) do update set deposit_cents = 1000`, [id]);
      await db.query(`update items set price_cents = 3000, sell = true where business_id = $1 and module = 'svc'`, [id]);
      // La cita es con alguien del equipo que sigue al cambiar el dueño: con quien se fue ya no se reserva (BEL-2).
      const con = (await q1(`insert into business_members (business_id, kind, display_name, panel_access, status, takes_bookings, show_on_page, same_as_business_hours) values ($1, 'staff', 'Leo Sigue', '{}', 'active', true, true, true) returning id::text as i`, [id])).i;
      await db.query(`insert into staff_services (member_id, item_id) select $2::uuid, id from items where business_id = $1 and module = 'svc' and removed_at is null on conflict do nothing`, [id, con]);
      return { id, a1: await viva(id) };
    };
    const segundo = async (id) => { const t = N.telLibre(), p = await pagina(br, true); await N.entrarComo(p, t, { nombre: 'Beto', apellido: 'Segundo' });
      return { p, u: (await q1(`select id::text as u from users where phone = $1`, [`+1${t}`])).u }; };
    // Un negocio que cobra por la app no cambia de dueño (el freno, cobraPorLaApp): se comprueba, y el cambio se hace con el paso de adentro para probar lo que la base hace con su cuenta.
    let frenados = 0;
    const transferir = async (id, a) => { const c = await db.connect(); try { await c.query('begin'); let r = await CB.aplicarTransferencia(c, { id, a }); if (!r.ok && /ya cobra por la app/.test(r.msg)) { frenados++; await CB.tomarTraspasos(c, [id]); await CB.ponerDueno(c, id, a, 'transfer', null); r = { ok: true }; } if (!r.ok) throw new Error(JSON.stringify(r)); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
    const cliente = async () => { const t = N.telLibre(), p = await pagina(br, true); await N.entrarComo(p, t, { nombre: 'Celia', apellido: 'Cliente' }); N.tarjeta(t, '3184'); return { p, u: (await q1(`select id::text as u from users where phone = $1`, [`+1${t}`])).u }; };
    const llenar = async (m, id) => {
      const sv = (await q1(`select id::text as i from items where business_id = $1 and module = 'svc' and removed_at is null order by id limit 1`, [id])).i;
      await m.goto(`${B}/n/${id}/cita?s=${sv}&con=any`); // «Cualquiera»: con el dueño de entonces, al cambiar de dueño la cita ya no se acepta (dejó el equipo) y no se llegaría al cobro
      const bk = m.locator('[data-screen-label="APP-NEG-BOOKING · móvil"]'), barra = m.locator('[data-screen-label="Booking · barra"]'); await bk.getByText('DÍA', { exact: true }).waitFor().catch(async (e) => { console.log(m.url(), (await m.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)); throw e; });
      const quieto = () => m.waitForFunction(() => !document.querySelector('[aria-busy="true"]')); await quieto();
      for (let d = 1; d < 8; d++) {
        const dia = bk.getByRole('radio', { name: /^(LUN|MAR|MIÉ|JUE|VIE|SÁB|DOM|HOY) / }).nth(d); if (await dia.getAttribute('aria-disabled') === 'true') continue; // un día cerrado (el domingo) no se toca
        await dia.click(); await m.waitForTimeout(400); await quieto();
        const libres = bk.locator('[role="radio"][aria-checked="false"]:not([disabled]):not([aria-disabled="true"])').filter({ hasText: /^\d{1,2}:\d{2} (AM|PM)$/ });
        if (await libres.count()) { await libres.last().click(); break; }
      }
      for (let k = 0; k < 2; k++) { await barra.getByRole('button', { name: 'Continuar' }).click(); await m.waitForTimeout(300); }
      await bk.getByText('ANTES DE ENVIAR').waitFor(); await barra.getByRole('button', { name: 'Enviar solicitud' }).click();
      await hoja(m).first().waitFor({ timeout: 20000 }).catch(async (e) => { console.log(m.url(), (await m.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500)); throw e; });
    };
    const verif = async (u) => q(`select a.pi, a.status as st, s.status as sim, s.destination as d from payment_actions a join sim_intents s on s.id = a.pi where a.user_id = $1::uuid order by a.created_at`, [u]);
    const citas = async (u) => q(`select p.status as st, p.cuenta_cobro as cta, p.stripe_payment_intent as pi from operations o left join payments p on p.operation_id = o.id where o.user_id = $1::uuid and o.kind = 'appointment'`, [u]);
    const confirmar = async (m) => clic(hoja(m).getByRole('button', { name: 'Confirmar con mi banco' }));

    console.log('1 · El dueño nuevo todavía no conectó');
    { const X = await negocio(), C = await cliente(), S = await segundo(X.id); await llenar(C.p, X.id);
      ok((await verif(C.u))[0].d === X.a1, 'la verificación nació para la cuenta del dueño de entonces');
      await transferir(X.id, S.u); await confirmar(C.p); await C.p.waitForURL(/\/cita\/C-\d+$/, { timeout: 25000 }); await foto(C.p, 'verif-1-sin-cuenta');
      const cs = await citas(C.u), v = (await verif(C.u))[0];
      ok(cs.length === 1 && !cs[0].pi && (await q1(`select pay_mode as m, deposit_cents::int as d from operations where user_id = $1::uuid and kind = 'appointment'`, [C.u])).d === 0, 'confirma y la cita sale sin depósito: se arregla en el local');
      ok(v.st === 'verificada' && !(await q1(`select 1 as x from payments where stripe_payment_intent = $1`, [v.pi])), 'lo que confirmó no se cobra a la cuenta del dueño anterior');
      const V = cargarApp('apps/web/lib/pagos/verificacion.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async () => undefined } });
      await db.query(`update payment_actions set expires_at = now() - interval '1 minute' where pi = $1`, [v.pi]);
      for (let i = 0; i < 5 && (await verif(C.u))[0].sim !== 'canceled'; i++) await V.vencerVerificaciones();
      ok((await verif(C.u))[0].sim === 'canceled', 'y al vencer (30 min) se le suelta en la tarjeta');
    }
    console.log('2 · El dueño nuevo ya conectó');
    { const X = await negocio(), C = await cliente(), S = await segundo(X.id); await llenar(C.p, X.id);
      await transferir(X.id, S.u); await conectar(S.p, X.id); const a2 = await viva(X.id); ok(a2 && a2 !== X.a1, 'la cuenta nueva es otra');
      await confirmar(C.p); let L = []; for (let i = 0; i < 40 && L.length < 2; i++) { L = await verif(C.u); await C.p.waitForTimeout(500); }
      await hoja(C.p).getByRole('button', { name: 'Confirmar con mi banco' }).waitFor({ timeout: 15000 }); await foto(C.p, 'verif-2-otra-vez');
      ok(L.length === 2 && L[0].sim === 'canceled' && L[0].st === 'soltada' && L[1].d === a2 && L[1].st === 'pendiente', 'lo confirmado para el anterior se suelta y la app pide confirmar otra vez, ahora para la cuenta nueva');
      ok((await citas(C.u)).length === 0, 'todavía no hay cita ni cobro');
      await confirmar(C.p); await C.p.waitForURL(/\/cita\/C-\d+$/, { timeout: 25000 });
      const cs = await citas(C.u); ok(cs.length === 1 && cs[0].st === 'held' && cs[0].cta === a2 && cs[0].pi === L[1].pi, 'confirma y queda UN depósito retenido, en la cuenta del dueño nuevo');
    }
    ok(frenados === 2, `los dos negocios ya cobran por la app: el cambio de dueño se frena las dos veces (${frenados})`);
    ok(errores.length === 0, 'sin errores en las pantallas' + errores.join(' · '));
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await br.close(); await db.end().catch(() => undefined); }
})().then(() => process.exit(0)).catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 900)); process.exit(1); });
