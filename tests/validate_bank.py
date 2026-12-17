import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {
    'cr': (209, 'q001', 'q209'),
    'csp': (190, 'q210', 'q399'),
    'nat': (258, 'q400', 'q657'),
}
all_ids = []
for bank, (count, first, last) in EXPECTED.items():
    path = ROOT / 'data' / f'questions-{bank}.json'
    payload = json.loads(path.read_text(encoding='utf-8'))
    questions = payload['questions']
    ids = [q['id'] for q in questions]
    assert len(questions) == count, (bank, len(questions), count)
    assert ids[0] == first and ids[-1] == last, (bank, ids[0], ids[-1])
    assert len(ids) == len(set(ids)), f'{bank}: duplicate IDs'
    for q in questions:
        assert q['question'].strip(), f"{bank}/{q['id']}: empty question"
        assert q['theme'].strip(), f"{bank}/{q['id']}: empty theme"
        assert len(q['options']) == 4, f"{bank}/{q['id']}: expected 4 options"
        assert sum(bool(o['correct']) for o in q['options']) == 1, f"{bank}/{q['id']}: expected one correct answer"
        assert all(o['text'].strip() for o in q['options']), f"{bank}/{q['id']}: empty option"
        assert q['explanation'].strip(), f"{bank}/{q['id']}: empty explanation"
    all_ids.extend(ids)
    print(f'OK {bank.upper()}: {len(questions)} questions, {first}–{last}')
assert len(all_ids) == 657 and len(set(all_ids)) == 657
print('OK: 657 questions, globally unique IDs, 4 options and exactly one correct answer per question.')
