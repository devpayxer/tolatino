// Carril PAÍS, pieza 1 (docs/diseno/plan/todo-el-pais.md §4 y §5) · De quién es la hora: apps/web/lib/zona.ts (el archivo REAL) y las funciones de la 0780.
// 1 · Las cinco ciudades: la forma nueva y la de antes (Intl con la zona escrita) dan LO MISMO en 400 instantes de un año, ES y EN, con los dos cambios de hora.
// 2 · Pacífico, Phoenix y Hawái: marzo, noviembre, medianoche, siglas y zona que no existe.
// 3 · En la base: dos ciudades de ejemplo, creadas dentro de una transacción que se deshace (nunca quedan guardadas).
// Fechas fijas: no depende del día en que corre ni de la zona del equipo. Sin servidor.
const ENT = require('../lib/entorno.cjs');
const { execFileSync } = require('child_process');
const { cargar } = require('../lib/ts-servidor.cjs');
const periodo = cargar('apps/web/lib/periodo-pro.ts'), Z = cargar('apps/web/lib/zona.ts', { './periodo-pro': periodo });
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const igual = (a, b, m) => ok(a === b, `${m}${a === b ? '' : ` → salió «${a}» y tenía que ser «${b}»`}`);
const LA = 'America/Los_Angeles', PHX = 'America/Phoenix', HI = 'Pacific/Honolulu', NY = 'America/New_York';
const HORA = { hour: 'numeric', minute: '2-digit' };

(() => {
  // ── 1 · Nada cambia hoy ──
  const FORMAS = [{ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }, { day: 'numeric', month: 'long', year: 'numeric' }, { weekday: 'short', day: 'numeric', month: 'short' },
    HORA, { dateStyle: 'medium', timeStyle: 'short' }, { weekday: 'short', hour: 'numeric', minute: '2-digit' }];
  const t0 = Date.UTC(2026, 11, 1, 3, 17), paso = Math.floor(365 * 86400e3 / 380), T = Array.from({ length: 380 }, (_, i) => t0 + i * paso);
  for (const c of [Date.UTC(2027, 2, 14, 7), Date.UTC(2027, 10, 7, 6)]) for (let k = -5; k < 5; k++) T.push(c + k * 1800e3);
  let dif = 0;
  for (const t of T) for (const o of FORMAS) for (const es of [true, false]) {
    const antes = new Intl.DateTimeFormat(es ? 'es-US' : 'en-US', { ...o, timeZone: NY }).format(new Date(t));
    if (Z.fechaEn(new Date(t).toISOString(), es, NY, o) !== antes || Z.fechaConSigla(t, es, NY, o) !== antes) dif++;
  }
  igual(T.length, 400, 'se comparan 400 instantes, con las orillas de los dos cambios de hora');
  igual(dif, 0, 'en la hora de las cinco ciudades el texto es idéntico al de antes, sin sigla (6 formas, ES y EN)');

  // ── 2 · Otras zonas ──
  igual(Z.fechaEn('2027-01-16T06:00:00Z', false, LA, { weekday: 'short', day: 'numeric', ...HORA }), new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', ...HORA, timeZone: LA }).format(Date.UTC(2027, 0, 16, 6)), 'una cita de Los Ángeles se escribe en su hora');
  ok(/10:00/.test(Z.fechaEn('2027-01-16T06:00:00Z', false, LA, HORA)) && /1:00/.test(Z.fechaEn('2027-01-16T06:00:00Z', false, NY, HORA)), 'las 10 PM de Los Ángeles son la 1 AM de Hazleton');
  igual(Z.sigla('2027-01-16T06:00:00Z', LA), 'PST', 'la sigla de invierno'); igual(Z.sigla('2027-07-16T06:00:00Z', LA), 'PDT', 'la de verano');
  igual(Z.sigla('2027-07-16T06:00:00Z', 'America/Detroit'), '', 'dos sitios con la misma hora no llevan sigla');
  igual(Z.sigla('2027-01-16T06:00:00Z', LA, LA), '', 'respecto a su propia zona, tampoco');
  ok(/ PST$/.test(Z.fechaConSigla('2027-01-16T06:00:00Z', true, LA, HORA)), 'fechaConSigla la pone al final');
  igual(Z.desfaseMin('2027-07-01T12:00:00Z', PHX), Z.desfaseMin('2027-07-01T12:00:00Z', LA), 'en verano Phoenix va igual que Los Ángeles');
  igual(Z.desfaseMin('2027-01-01T12:00:00Z', PHX) - Z.desfaseMin('2027-01-01T12:00:00Z', LA), 60, 'en invierno va una hora por delante');
  igual(Z.desfaseMin(-1, 'UTC'), 0, 'un instante anterior a 1970 no corre un minuto');
  for (const mala of [null, undefined, '', 'Marte/Olimpo']) igual(Z.fechaEn('2027-01-16T06:00:00Z', false, mala, HORA), Z.fechaEn('2027-01-16T06:00:00Z', false, NY, HORA), `zona ${JSON.stringify(mala) ?? 'sin definir'}: la de la casa, sin error`);
  for (const z of [NY, LA, HI, 'Pacific/Auckland']) igual(Z.fechaEn('2027-03-01', false, z, { day: 'numeric', month: 'short' }), 'Mar 1', `una fecha sin hora no se convierte (${z})`);
  igual(Z.fechaEn('no es fecha', true, LA, HORA) + Z.fechaConSigla(undefined, true, LA, HORA), '', 'una fecha rota sale vacía, sin tumbar la pantalla');
  igual(Z.fechaConSigla('2027-01-15T20:00:00Z', false, LA, { day: 'numeric', month: 'short' }), 'Jan 15', 'un día sin hora no lleva sigla');
  igual(Z.sigla('2027-03-01', LA), '', 'una fecha sin hora no lleva sigla');

  const inst = (d, m, z) => Z.instanteEn(d, m, z).toISOString();
  igual(inst('2027-01-15', 22 * 60, LA), '2027-01-16T06:00:00.000Z', 'las 10 PM de Los Ángeles, a su instante');
  igual(inst('2027-03-14', 150, LA), '2027-03-14T10:30:00.000Z', 'marzo: las 2:30 no existen y caen a las 3:30');
  igual(inst('2027-03-14', 150, PHX), '2027-03-14T09:30:00.000Z', 'en Phoenix sí existen');
  igual(inst('2027-11-07', 90, LA), '2027-11-07T08:30:00.000Z', 'noviembre: de las dos 1:30, la primera');
  igual(inst('2027-12-31', 1440, HI), '2028-01-01T10:00:00.000Z', 'el minuto 1440 es la medianoche del día siguiente');
  let vuelta = 0; for (const z of [NY, LA, PHX, HI, 'America/Anchorage', 'America/Chicago', 'America/Denver']) for (const m of [0, 1, 719, 720, 1439]) if (Z.minutoEn(Z.instanteEn('2027-06-10', m, z), z) !== m) vuelta++;
  igual(vuelta, 0, 'ida y vuelta: instanteEn y minutoEn se corresponden en las siete zonas');
  let tira = false; try { Z.instanteEn('10/06/2027', 0, NY); } catch { tira = true; } ok(tira, 'una fecha mal escrita se rechaza');
  for (const z of ['', null, undefined, 'Marte/Olimpo']) { tira = false; try { Z.instanteEn('2027-06-10', 0, z); } catch { try { Z.minutoEn(0, z); } catch { tira = true; } } ok(tira, `para calcular, la zona es obligatoria (${JSON.stringify(z) ?? 'sin definir'})`); }

  const C = cargar('apps/web/lib/ciudades/comun.ts');
  igual(C.ZONAS_HORARIAS.length, 7, 'el Super Admin ofrece las siete zonas de los 50 estados');
  ok(C.ZONAS_HORARIAS.every((z) => Z.zonaBuena(z) === z && C.NOMBRE_ZONA[z]?.es && C.NOMBRE_ZONA[z]?.en), 'todas existen y tienen nombre ES y EN');

  // ── 3 · La base ──
  const q = `begin;
    insert into cities (id, name, state, status, center, tax_rate, timezone) values ('zz-pac', 'Prueba Pacífico', 'CA', 'off', st_geogfromtext('POINT(-118.24 34.05)'), 0, '${LA}'),
      ('zz-phx', 'Prueba Phoenix', 'AZ', 'off', st_geogfromtext('POINT(-112.07 33.45)'), 0, '${PHX}');
    select 'pac=' || zona_ciudad('zz-pac'); select 'phx=' || zona_ciudad('zz-phx');
    select 'nada=' || zona_ciudad(null) || '|' || zona_ciudad('no-existe') || '|' || zona_negocio('no-existe') || '|' || zona_persona(null);
    select 'cinco=' || count(*) filter (where zona_ciudad(id) = '${NY}') || '/' || count(*) from cities where id in ('hzl', 'alw', 'wbr', 'scr', 'rdg') and state = 'PA';
    select 'neg=' || count(*) filter (where zona_negocio(id) is distinct from (select timezone from cities c where c.id = b.city_id)) from (select * from businesses order by id limit 200) b;
    select 'dia=' || fecha_en_ciudad('zz-pac', '2027-01-16T06:00:00Z') || '|' || fecha_en_ciudad('hzl', '2027-01-16T06:00:00Z');
    update users set home_city_id = 'zz-pac' where id = (select id from users where home_city_id is not null order by id limit 1) returning 'per=' || zona_persona(id);
    select 'per2=' || zona_persona((select id from users where home_city_id = 'zz-pac' limit 1));
    select 'zonas=' || string_agg((timestamptz '2027-01-01 12:00Z' at time zone z)::text, '|') from unnest(array['${C.ZONAS_HORARIAS.join("','")}']) z;
    rollback; select 'queda=' || count(*) from cities where id like 'zz-%';`;
  const r = Object.fromEntries(execFileSync('docker', ['exec', '-i', ENT.DB, 'psql', '-U', 'tolatino', '-d', 'tolatino', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: q }).toString().trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  igual(r.pac, LA, 'zona_ciudad: la ciudad de Pacífico'); igual(r.phx, PHX, 'zona_ciudad: Phoenix');
  igual(r.nada, [NY, NY, NY, NY].join('|'), 'sin ciudad, sin negocio o sin persona: la de la casa, nunca nula');
  igual(r.cinco, '5/5', 'las cinco ciudades siguen en la hora del Este');
  igual(r.neg, '0', 'zona_negocio es la de la ciudad del negocio (200 negocios)');
  igual(r.dia, '2027-01-15|2027-01-16', 'a la 1 AM de Hazleton, en Los Ángeles todavía es el día anterior');
  igual(r.per2, LA, 'zona_persona: la de su ciudad');
  igual(r.zonas.split('|').length, 7, 'la base conoce las siete zonas');
  igual(r.queda, '0', 'las ciudades de ejemplo no quedan guardadas');
  console.log(`LISTO ${n} ✓`);
})();
