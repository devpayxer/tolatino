#!/usr/bin/env python3
# 14 dic · Mide el proceso con datos, no con impresiones (docs/VELOCIDAD.md, «Diagnóstico del 14 dic»).
# Uso: python3 -I scripts/medir/proceso.py [--desde 2026-12-05]
# Lee: las transcripciones de esta máquina (~/.claude/projects/*/), git y las corridas del CI (gh api).
# Imprime: tokens y pasos por modelo, contexto de arranque y medio por paso, en qué se van las horas de los agentes,
# revisiones, pendientes de LAUNCH, tamaño de la «fábrica» (guardianes, al revés, e2e) y corridas del CI.
import json, glob, os, re, sys, subprocess, collections, datetime, statistics

desde = sys.argv[sys.argv.index('--desde') + 1] if '--desde' in sys.argv else None
raiz = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True).stdout.strip() or '.'

def t(s): return datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))

def leer(p):
    """(llamadas por modelo, contexto de la 1a llamada, contextos, horas por herramienta, primera, última)"""
    vistos, ctx, pend = set(), [], {}
    pasos = collections.Counter(); leido = collections.Counter(); escrito = collections.Counter()
    horas = collections.Counter(); prim = ult = None
    for linea in open(p, errors='ignore'):
        try: e = json.loads(linea)
        except Exception: continue
        ts = e.get('timestamp')
        if ts and desde and ts[:10] < desde: continue
        if ts: prim = prim or ts; ult = ts
        m = e.get('message') or {}
        if e.get('type') == 'assistant' and isinstance(m, dict):
            for b in m.get('content') or []:
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    pend[b['id']] = (clase(b), ts)
            u = m.get('usage')
            if u and m.get('id') not in vistos:
                vistos.add(m.get('id')); mod = (m.get('model') or '?').replace('claude-', '')
                c = sum(u.get(k, 0) or 0 for k in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'))
                ctx.append(c); pasos[mod] += 1; leido[mod] += c; escrito[mod] += u.get('output_tokens', 0) or 0
        if e.get('type') == 'user' and isinstance(m, dict) and isinstance(m.get('content'), list):
            for b in m['content']:
                if isinstance(b, dict) and b.get('type') == 'tool_result' and b.get('tool_use_id') in pend:
                    nom, t0 = pend.pop(b['tool_use_id'])
                    if t0 and ts:
                        d = (t(ts) - t(t0)).total_seconds()
                        if 0 <= d < 7200: horas[nom] += d / 3600
    return pasos, leido, escrito, ctx, horas, prim, ult

def clase(b):
    n = b.get('name')
    if n in ('Edit', 'Write', 'NotebookEdit'): return 'escribir'
    if n == 'Read': return 'leer'
    if n in ('Grep', 'Glob'): return 'buscar'
    if n != 'Bash': return 'otras'
    c = b.get('input', {}).get('command', '')
    if re.search(r'\buntil\b|\bwhile\b', c) and 'sleep' in c: return 'esperar pruebas'  # bucles que esperan una corrida en segundo plano
    for rx, k in ((r'pruebas/alreves/', 'pruebas al revés'), (r'pruebas/e2e/|correr\.mjs', 'pruebas e2e'),
                  (r'guardianes/run\.mjs', 'guardianes'), (r'\btsc\b', 'tipos'), (r'\bgrep\b|\brg\b|git grep|\bfind ', 'buscar'),
                  (r'sed -n|\bcat\b|\bhead\b|\btail\b', 'leer'), (r'base\.sh|docker|psql', 'base')):
        if re.search(rx, c): return k
    return 'otras'

tr = [p for p in glob.glob(os.path.expanduser('~/.claude/projects/*/**/*.jsonl'), recursive=True)]
ag = [p for p in tr if '/subagents/' in p]; orq = [p for p in tr if '/subagents/' not in p]
P = collections.Counter(); L = collections.Counter(); E = collections.Counter(); H = collections.Counter()
arr, medios, revisores, n = [], [], 0, 0
for p in ag:
    pasos, leido, escrito, ctx, horas, prim, ult = leer(p)
    if not ctx: continue
    n += 1; P.update(pasos); L.update(leido); E.update(escrito); H.update(horas); arr.append(ctx[0]); medios += ctx
    try: d = json.load(open(p.replace('.jsonl', '.meta.json'))).get('description', '')
    except Exception: d = ''
    if re.search(r'revis|review|audit|verific', d, re.I): revisores += 1
print(f'ENCARGOS: {n} (revisiones ~{revisores}) · pasos {sum(P.values())}')
for mod in P: print(f'  {mod:14s} pasos {P[mod]:6d}  tokens leídos {L[mod]/1e6:8.0f} M  escritos {E[mod]/1e6:6.1f} M')
if arr: print(f'  contexto al arrancar (mediana) {statistics.median(arr)/1000:.0f}k · por paso (media) {sum(medios)/len(medios)/1000:.0f}k')
T = sum(H.values()) or 1
print(f'HORAS DE LOS ENCARGOS DENTRO DE HERRAMIENTAS: {T:.0f} h')
for k, v in H.most_common(): print(f'  {k:18s} {v:6.1f} h {100*v/T:4.0f} %')
for p in orq:
    pasos, leido, escrito, ctx, horas, prim, ult = leer(p)
    if ctx:
        comp = sum(1 for l in open(p, errors='ignore') if '"compact_boundary"' in l)
        print(f'ORQUESTADOR {os.path.basename(p)[:8]}: pasos {sum(pasos.values())} · contexto medio {sum(ctx)/len(ctx)/1000:.0f}k · compactaciones {comp} · {prim[:10] if prim else ""}..{ult[:10] if ult else ""}')

def sh(*a): return subprocess.run(a, capture_output=True, text=True, cwd=raiz).stdout
launch = open(os.path.join(raiz, 'docs/LAUNCH-CHECKLIST.md'), errors='ignore').read()
print(f'LAUNCH abiertos {launch.count(chr(10)+"- [ ]")} · cerrados {launch.count(chr(10)+"- [x]")}')
fab = {'guardianes/run.mjs (KB)': os.path.getsize(os.path.join(raiz, 'guardianes/run.mjs')) // 1024,
       'suites al revés': len(glob.glob(os.path.join(raiz, 'pruebas/alreves/*.cjs'))),
       'pruebas e2e': len(glob.glob(os.path.join(raiz, 'pruebas/e2e/*.cjs')))}
print('FÁBRICA', fab)
try:
    q = f'created=>={desde}' if desde else 'per_page=100'
    rs = json.loads(sh('gh', 'api', f'repos/devpayxer/tolatino/actions/runs?per_page=100&{q}'))['workflow_runs']
    g = collections.defaultdict(collections.Counter)
    for r in rs:
        k = 'dirigida' if r['event'] == 'workflow_dispatch' and r['name'].startswith('CI ·') else ('nocturna' if r['event'] == 'schedule' and r['name'].startswith('CI') else ('main' if r['name'] == 'CI · push · main' else None))
        if k: g[k][r['conclusion'] or 'en curso'] += 1
    print('CI (últimas 100 corridas)', {k: dict(v) for k, v in g.items()})
except Exception as ex:
    print('CI: sin datos', ex)
