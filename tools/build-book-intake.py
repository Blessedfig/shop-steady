#!/usr/bin/env python3
"""Builds the Book Intake ("Old and rare books") data from Christian's knowledge database.

Ported from book-intake/app/tools/build_app_reference.py (the Apps Script version).
Reads  <book-intake>/research/ai-reference/ (core.json, digest/*.txt, slots/*.json, taxonomy.json)
       <book-intake>/research/first_edition_points.json (publisher first-printing rules)
Writes app/intake-data.js        book types, subjects, eras and rarity tiers for the screen (public, like any app file)
       <out>/book-reference.json  the reference the AI reads, plus an id index for the "Why" panel. This is the
                                  store's private knowledge database: it is NOT committed to this public repo. The owner
                                  loads it once on the screen (Settings > Load the knowledge file), which puts it in the
                                  private storage bucket the book-ai function reads.

Run:  python3 -I tools/build-book-intake.py /mnt/project-files/book-intake [out-dir]
"""
import json, os, re, datetime

import sys
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
ROOT = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/book-intake'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'build')
REF = os.path.join(ROOT, 'research', 'ai-reference')
POINTS = os.path.join(ROOT, 'research', 'first_edition_points.json')

# App photo slot -> reference slot files.
SLOT_FILES = {
    'Cover': ['cover'], 'Spine': ['spine'], 'Title page': ['title-page'],
    'Copyright page': ['copyright-page'], 'Jacket flap': ['jacket-flap'],
    'Signature': ['signature'], 'Other': ['rear-board', 'edges', 'endpapers', 'other'],
}
SLOT_ORDER = ['cover', 'spine', 'title-page', 'copyright-page', 'jacket-flap', 'signature',
              'rear-board', 'edges', 'endpapers', 'other']


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def clean(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip()


def main():
    core = load(os.path.join(REF, 'core.json'))
    tax = load(os.path.join(REF, 'taxonomy.json'))
    pts = load(POINTS)
    psrc = pts.get('sources', {})

    srcs, src_ix = [], {}

    def sref(items):
        out = []
        for s in items or []:
            if isinstance(s, str) and s in psrc:  # points library abbreviation
                d = psrc[s]
                s = d.get('title', s) + (' ' + d['url'] if d.get('url') else '')
            elif isinstance(s, dict):
                s = (s.get('title') or '') + (' ' + s['url'] if s.get('url') else '')
            s = clean(s)
            if not s:
                continue
            if s not in src_ix:
                src_ix[s] = len(srcs)
                srcs.append(s)
            out.append(src_ix[s])
        return out

    ids = {}

    def add(i, kind, where, text, conf='', signal='', human=0, src=None):
        if i in ids:
            if where and where not in ids[i][1]:
                ids[i][1] = (ids[i][1] + ', ' + where).strip(', ')
            return
        ids[i] = [kind, where, clean(text), conf or '', signal or '', 1 if human else 0, sref(src)]

    # ---- core (always sent)
    L = ['# AI PITFALLS (id | pitfall | guard)']
    for p in core['pitfalls']:
        L.append('%s | %s | guard: %s' % (p['id'], clean(p['pitfall']), clean(p['guard'])))
        add(p['id'], 'pitfall', 'core', p['pitfall'] + ' Guard: ' + p['guard'])
    L.append('\n# TRAIT COMBOS (id | when all of these are seen | signal | says)')
    for n, c in enumerate(core['combos'], 1):
        cid = 'combo-%d-%s' % (n, '-'.join(c['all']))
        L.append('%s | %s | %s | %s' % (cid, ' + '.join(c['all']), c['signal'], clean(c['says'])))
        add(cid, 'combo', 'core', 'When ' + ' + '.join(c['all']) + ': ' + c['says'], signal=c['signal'])
    L.append('\n# GLOBAL POINTS RULES (id | topic | rule | exceptions)')
    for r in core['globalRules']:
        L.append('%s | %s | %s | exceptions: %s' % (r['id'], clean(r['topic']), clean(r['rule']), clean(r.get('exceptions'))))
        add(r['id'], 'rule', 'core', r['topic'] + ': ' + r['rule'] +
            (' Exceptions: ' + r['exceptions'] if r.get('exceptions') else ''), src=r.get('sources'))
    L.append('\n# BOOK CLUB INDICATORS (id | indicator | strength | note)')
    for b in core['bookClubIndicators']:
        L.append('%s | %s | %s | %s' % (b['id'], clean(b['indicator']), b.get('strength', ''), clean(b.get('note'))))
        add(b['id'], 'bookclub', 'core', b['indicator'] + (' ' + b['note'] if b.get('note') else ''),
            conf={'strong': 'high', 'moderate': 'medium', 'weak': 'low'}.get(b.get('strength'), ''))
    L.append('\n# DETAIL ERAS AND DATING CLUES (id | name | years | clues)')
    for e in core['eras']:
        L.append('%s | %s | %s-%s | %s' % (e['id'], clean(e['name']), e['years'][0], e['years'][1],
                                           '; '.join(clean(x) for x in e.get('datingClues', []))))
        add(e['id'], 'era', 'core', '%s (%s to %s): %s' % (e['name'], e['years'][0], e['years'][1],
                                                         ' '.join(e.get('datingClues', [])[:3])))
    core_txt = '\n'.join(L)

    # ---- publisher first-printing rules (sent with title or copyright page)
    L = ['# PUBLISHER FIRST-PRINTING RULES (id | publisher; aliases | rules by years [confidence] | later printing signs | exceptions)']
    for p in pts['publishers']:
        pid = 'pub-' + p['id']
        rules = '; '.join('%s: %s [%s]' % (r.get('years', ''), ' / '.join(clean(x) for x in r.get('first_printing_signs', [])),
                                           r.get('confidence', '')) for r in p.get('rules', []))
        L.append('%s | %s (%s)%s | %s | later: %s | exceptions: %s' % (
            pid, p['name'], p.get('country', ''), ('; ' + ', '.join(p['aliases'])) if p.get('aliases') else '', rules,
            '; '.join(clean(x) for x in p.get('later_printing_signs', [])),
            '; '.join(clean(x) for x in p.get('known_exceptions', []))))
        confs = [r.get('confidence') for r in p.get('rules', [])]
        add(pid, 'publisher', 'points library', p['name'] + ' first printings. ' + rules,
            conf='high' if 'high' in confs else ('medium' if 'medium' in confs else 'low'), src=p.get('sources'))
    pub_txt = '\n'.join(L)
    for r in pts.get('global_rules', []):
        add(r['id'], 'rule', 'points library', r['topic'] + ': ' + r['rule'], src=r.get('sources'))

    # ---- taxonomy (sent when classifying: always, since type comes first)
    tax_txt = read(os.path.join(REF, 'digest', 'taxonomy.txt')).strip()
    L = ['\n# ERAS (eraId | name | years | photo clues)']
    for e in tax['eras']:
        L.append('%s | %s | %s-%s | %s' % (e['id'], e['name'], e['years'][0], e['years'][1],
                                           '; '.join(clean(x) for x in e.get('photoClues', []))))
        add(e['id'], 'era', 'taxonomy', '%s (%s to %s). %s' % (e['name'], e['years'][0], e['years'][1], e.get('summary', '')),
            src=[e['source']] if isinstance(e.get('source'), (str, dict)) else e.get('source'))
    tax_txt += '\n' + '\n'.join(L)
    for f in tax['formats']:
        add(f['id'], 'type', 'taxonomy', f['name'] + '. ' + f.get('description', '') +
            (' Traps: ' + '; '.join(f.get('typicalTraps', [])) if f.get('typicalTraps') else ''),
            signal=f.get('defaultSignal'), src=f.get('sources'))
    for s in tax['subjects']:
        add(s['id'], 'subject', 'taxonomy', s['name'] + '. ' + s.get('description', ''),
            signal=s.get('defaultSignal'), src=s.get('sources'))
    for r in tax['rarityScale']:
        add(r['id'], 'rarity', 'taxonomy', 'Tier %s, %s: %s' % (r['tier'], r['label'], r['definition']))
    for a in tax['aiUsage']:
        add('ai-' + a['id'], 'ai-rule', 'taxonomy', a['rule'] + ' ' + a.get('detail', ''))

    # ---- photo slots
    slot_txt, counts = {}, {}
    for s in SLOT_ORDER:
        slot_txt[s] = read(os.path.join(REF, 'digest', s + '.txt')).strip()
        d = load(os.path.join(REF, 'slots', s + '.json'))
        counts[s] = len(d['clues'])
        for c in d['clues']:
            era = c.get('era')
            era_s = (' Era %s to %s.' % (era[0], era[1])) if isinstance(era, list) and len(era) == 2 else ''
            add(c['id'], 'trait' if c.get('from') else 'clue', d.get('slot', s),
                c['see'] + ' ' + c.get('means', '') + era_s +
                (' Not if: ' + '; '.join(c['notIf']) if c.get('notIf') else ''),
                conf=c.get('conf'), signal=c.get('signal'), human=c.get('human'), src=c.get('src'))

    built = datetime.date.today().isoformat()
    lists = write_types(tax, built)
    ref = {
        'lists': lists,
        'version': 'ref-' + built + '-tax' + str(tax.get('version', '')),
        'built': built,
        'slotFiles': SLOT_FILES,
        'prompt': {'core': core_txt, 'publishers': pub_txt, 'taxonomy': tax_txt, 'slots': slot_txt},
        'ids': ids,
        'src': srcs,
    }
    out = json.dumps(ref, ensure_ascii=False, separators=(',', ':'))
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'book-reference.json'), 'w', encoding='utf-8') as f:
        f.write(out)

    print('book-reference.json %d KB, %d ids, %d sources; prompt core %d KB, publishers %d KB, taxonomy %d KB' % (
        len(out.encode()) // 1024, len(ids), len(srcs), len(core_txt) // 1024, len(pub_txt) // 1024, len(tax_txt) // 1024))
    print('slot clues:', counts)


def write_types(tax, built):
    groups = [{'id': g['id'], 'name': g['name']} for g in tax['formatGroups']]
    gorder = tax.get('sortOrder', {})
    types = []
    for f in tax['formats']:
        types.append({
            'id': f['id'], 'name': f['name'], 'group': f['parent'], 'signal': f.get('defaultSignal', 'info'),
            'says': clean(f.get('description', '')),
            'traps': [clean(x) for x in f.get('typicalTraps', [])[:3]],
            'productType': (f.get('shopify') or {}).get('productType', ''),
        })
    # Groups in the order formats appear inside the taxonomy's group sort, falling back to listed order.
    subjects = [{'id': s['id'], 'name': s['name'], 'parent': s['parent'] or '', 'signal': s.get('defaultSignal', 'info')}
                for s in tax['subjects']]
    eras = [{'id': e['id'], 'name': e['name'], 'from': e['years'][0], 'to': e['years'][1]} for e in tax['eras']]
    rarity = [{'tier': r['tier'], 'id': r['id'], 'label': r['label'], 'action': clean(r.get('staffAction', ''))}
              for r in tax['rarityScale']]
    j = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    out = ('''// Book types for "Old and rare books" (app/intake.js): sort a book by type first, then subject, era and rarity.
// GENERATED by tools/build-book-intake.py from Christian's knowledge database (research/ai-reference/taxonomy.json,
// version %s, built %s). Do not edit by hand: change the research files and rebuild.
// Saved books keep the names; ids stay stable for Shopify tags (format:, subject:, era:, rarity:). Never rename an id.
(function(){
  const D = {
    groups:%s,
    types:%s,
    subjects:%s,
    eras:%s,
    rarity:%s};
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else window.SSIntakeData = D;
})();
''') % (tax.get('version', ''), built, j(groups), j(types), j(subjects), j(eras), j(rarity))
    with open(os.path.join(REPO, 'app', 'intake-data.js'), 'w', encoding='utf-8') as f:
        f.write(out)
    return {'groups': groups, 'types': [{k: t[k] for k in ('id', 'name', 'group', 'signal')} for t in types],
            'subjects': subjects, 'eras': eras, 'rarity': [{k: r[k] for k in ('tier', 'id', 'label')} for r in rarity]}


if __name__ == '__main__':
    main()
