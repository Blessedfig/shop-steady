#!/usr/bin/env python3
"""Build app/credits-data.js: how many prompts and decisions Christian gave to build Downtown Stube.

Never edit app/credits-data.js by hand (data rule, Dec 5 2026). Re-run this script instead:

    python3 tools/credits/build.py /mnt/project-files/credits/raw

The raw folder is an export of the project's message log, made by a Claude session with the project tools
(see tools/credits/README.md). It holds ids and dates only, never message text:
  project-chat-messages.jsonl      {"id","date","time"}  one per message Christian wrote in the project chat
  project-chat-routes.jsonl        {"message_id","thread_root_id"}  which thread a project-chat message went to
  project-chat-thread-starts.jsonl {"thread_root_id","time"}  when each work thread started
  project-chat-decisions.jsonl     {"id","date"}  decision cards he answered in the project chat
  threads-*.jsonl                  {"thread_id","christian_messages":[{"id","date"}],"decisions":[{"id","date"}]}

  thread-areas.json                {thread id: area id}

Areas come from that thread-areas.json, which stays with the private export. Guidance moments come from
tools/credits/guidance.json. Output is deterministic for the same inputs.
"""
import json, os, sys, glob, datetime
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
AREAS = [  # fixed order and names shown in the app and on the site
    ('app', 'Building the app', '🛠️'),
    ('training', 'Training and tutorials', '🎓'),
    ('store', 'Store, stock and ordering', '📚'),
    ('money', 'Money, legal and papers', '💵'),
    ('brand', 'Brand, website and marketing', '🎨'),
    ('story', 'Story, cast and art', '🎭'),
    ('research', 'Research and planning', '🧭'),
    ('side', 'Side projects', '🧩'),
    ('chat', 'Steering in the project chat', '💬'),
]
ROUTE_WINDOW = 180  # seconds: a message followed by a new thread within this time started that thread


def jl(path):
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [json.loads(l) for l in f if l.strip()]


def ts(s):
    return datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))


def main(raw):
    areas = json.load(open(os.path.join(raw, 'thread-areas.json')))
    guidance = json.load(open(os.path.join(HERE, 'guidance.json')))
    area_of = lambda tid: areas.get(tid, 'chat')

    msgs = {}  # id -> (date, area, where)
    routes = {r['message_id']: r['thread_root_id'] for r in jl(os.path.join(raw, 'project-chat-routes.jsonl'))}
    starts = sorted((ts(s['time']), s['thread_root_id']) for s in jl(os.path.join(raw, 'project-chat-thread-starts.jsonl')))
    for m in jl(os.path.join(raw, 'project-chat-messages.jsonl')):
        tid = routes.get(m['id'])
        if not tid and m.get('time'):
            t = ts(m['time'])
            tid = next((r for (s, r) in starts if 0 <= (s - t).total_seconds() <= ROUTE_WINDOW), None)
        msgs[m['id']] = (m['date'], area_of(tid) if tid else 'chat', 'chat')

    decisions = {}
    for d in jl(os.path.join(raw, 'project-chat-decisions.jsonl')):
        decisions[d['id']] = (d['date'], 'chat')
    threads_seen = set()
    for f in sorted(glob.glob(os.path.join(raw, 'threads-*.jsonl'))):
        for t in jl(f):
            tid = t['thread_id']; threads_seen.add(tid)
            for m in t.get('christian_messages', []):
                msgs.setdefault(m['id'], (m['date'], area_of(tid), 'thread'))
            for d in t.get('decisions', []):
                decisions.setdefault(d['id'], (d['date'], area_of(tid)))

    dates = sorted({v[0] for v in msgs.values()} | {v[0] for v in decisions.values()})
    by_month = defaultdict(lambda: {'prompts': 0, 'decisions': 0})
    by_day = Counter()
    by_area = defaultdict(lambda: {'prompts': 0, 'decisions': 0})
    for d, a, _ in msgs.values():
        by_month[d[:7]]['prompts'] += 1; by_area[a]['prompts'] += 1; by_day[d] += 1
    for d, a in decisions.values():
        by_month[d[:7]]['decisions'] += 1; by_area[a]['decisions'] += 1
    thread_count = Counter(area_of(tid) for (_, tid) in starts) if starts else Counter(area_of(t) for t in threads_seen)

    items = sorted(guidance['items'], key=lambda g: g['date'])
    data = {
        'asOf': dates[-1] if dates else '',
        'from': dates[0] if dates else '',
        'project': 'Downtown Stube',
        'who': 'Christian',
        'totals': {
            'prompts': len(msgs),
            'inChat': sum(1 for v in msgs.values() if v[2] == 'chat'),
            'inThreads': sum(1 for v in msgs.values() if v[2] == 'thread'),
            'decisions': len(decisions),
            'threads': len(starts) or len(threads_seen),
            'guidance': len(items),
            'days': len(by_day),
        },
        'byMonth': [{'m': m, **by_month[m]} for m in sorted(by_month)],
        'byDay': [{'d': d, 'n': by_day[d]} for d in sorted(by_day)],
        'byArea': [{'id': i, 't': t, 'ic': ic, 'threads': thread_count.get(i, 0), **by_area[i]}
                   for (i, t, ic) in AREAS if by_area[i]['prompts'] or by_area[i]['decisions'] or thread_count.get(i)],
        'kinds': guidance['kinds'],
        'guidance': items,
    }
    out = os.path.join(ROOT, 'app', 'credits-data.js')
    with open(out, 'w') as f:
        f.write('// GENERATED by tools/credits/build.py. Do not edit by hand; re-run the script (see tools/credits/README.md).\n')
        f.write('// Counts of Christian\'s prompts (messages he wrote) and decisions (cards he answered) while building Downtown Stube,\n')
        f.write('// by month and by area, plus the themes of his key guidance. No message text, names or money figures.\n')
        f.write('window.SSCreditsData = ' + json.dumps(data, indent=1, ensure_ascii=False) + ';\n')
    print('wrote', os.path.relpath(out, ROOT), data['totals'])
    write_site(data)


def esc(x):
    return str(x).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def nice_day(d):
    return datetime.date.fromisoformat(d).strftime('%B %-d, %Y') if d else ''


def write_site(data):
    """Fill the Credits section of the public site (index.html) between the credits:start and credits:end markers."""
    path = os.path.join(ROOT, 'index.html')
    if not os.path.exists(path):
        return
    s = open(path).read()
    a, b = s.find('<!-- credits:start'), s.find('<!-- credits:end -->')
    if a < 0 or b < 0:
        return
    a = s.index('-->', a) + 3
    T = data['totals']
    stat = lambda n, t: '        <div class="stat"><b>%s</b><span class="small muted">%s</span></div>' % (format(n, ','), t)
    top = [g for g in data['guidance'] if g.get('site')]
    # Thread count can be newer than the message count: it takes one call to read, the messages take hundreds.
    later = json.load(open(os.path.join(HERE, 'site-totals.json')))
    if later['asOf'] <= data['asOf']:
        later = {'threads': T['threads'], 'asOf': data['asOf']}
    short = lambda d: datetime.date.fromisoformat(d).strftime('%b %-d')
    span = ', %s to %s' % (short(data['from']), short(data['asOf']))
    html = '\n'.join([
        '',
        '    <p>Downtown Stube was built by %s, the owner of an independent bookstore, directing an AI helper one ask and one decision at a time. Every rule the app follows came from him and the shop floor.</p>' % esc(data['who']),
        '      <div class="stats">',
        stat(T['prompts'], 'prompts he wrote' + span),
        stat(T['decisions'], 'decisions he made' + span),
        stat(later['threads'], 'pieces of work started by ' + short(later['asOf'])),
        '      </div>',
        '    <h3>The guidance behind every screen</h3>',
        '    <ul class="ticks">',
        *['      <li><b>%s:</b> %s</li>' % (esc(g['t']), esc(g['s'])) for g in top],
        '    </ul>',
        '    <p class="small muted">Prompts and decisions are counted from the project\'s message log for the first stretch, %s to %s, by a script. Pieces of work are counted through %s. %s rules and ideas in all; see them all on the app\'s Credits screen.</p>' % (nice_day(data['from']), nice_day(data['asOf']), nice_day(later['asOf']), T['guidance']),
        '    '])
    s = s[:a] + html + s[b:]
    open(path, 'w').write(s)
    print('updated index.html credits section')


def site_only():
    """Refill the website block from the data file already in the app, without touching app/."""
    s = open(os.path.join(ROOT, 'app', 'credits-data.js')).read()
    write_site(json.loads(s[s.index('window.SSCreditsData = ') + len('window.SSCreditsData = '):].strip().rstrip(';')))


if __name__ == '__main__':
    site_only() if sys.argv[1:] == ['--site'] else main(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/credits/raw')
