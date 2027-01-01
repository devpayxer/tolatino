// 31 dic (paquete 23) · demo-z-eventos-boletos.sql fallaba en una base al día: su «on conflict (event_date_id)» apuntaba a la unicidad que la 1247 cambió por
// (event_date_id, tramo), y como el archivo no quedaba anotado se reintentaba en cada despliegue. Los negocios de demostración no se cargan en el CI (pesan ~800 MB),
// así que aquí se le pide a la base que planifique ESA sentencia, tal como la escribe el generador: si la regla de unicidad no existe, falla al planificar.
const ENT = require('../lib/entorno.cjs');
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) { console.error('FALLO ASSERT ' + m); process.exit(1); } console.log('  ✓', m); };

const fuente = fs.readFileSync(path.join(ENT.RAIZ, 'scripts/semilla/demos/r2-eventos-boletos/sql.mjs'), 'utf8');
const s = /insert into event_settlements \(event_date_id\)[\s\S]*?do nothing;/.exec(fuente)?.[0];
ok(s, 'el generador de los boletos de demostración crea sus liquidaciones');
let error = '';
try { sql(`begin; create temp table k20_map (key text, id bigint) on commit drop; explain ${s} rollback;`); } catch (e) { error = String(e.stderr).split('\n')[0]; }
ok(!error, `la base al día acepta esa sentencia (${error || 'sin error'})`);
console.log('2 comprobaciones');
