"""Rebuild the pinned study from the original download after reviewing the release."""
from pathlib import Path
import csv
import hashlib
import io
import json
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf8'))


def parse(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        rows = csv.DictReader(io.StringIO(z.read('38100282.csv').decode('utf-8-sig')))
        for i, r in enumerate(rows, 2):
            if (r['Type of supply'], r['Outdoor water use']) != (
                    'Municipal and non-municipal water supply', 'Had a barrel or cistern'):
                continue
            if r['UOM'] != 'Percent' or r['STATUS'] not in ('', 'F', 'E'):
                raise ValueError('Check unit or quality flag')
            value = int(r['VALUE']) if r['VALUE'] else None
            if (value is None) != (r['STATUS'] == 'F') or (value is not None and not 0 <= value <= 100):
                raise ValueError('Check estimate')
            yield dict(row=i, year=int(r['REF_DATE']), place=r['GEO'], vector=r['VECTOR'],
                       value=value, flag=r['STATUS'])

def validate(rows, expected):
    keys = {(r['year'], r['place']) for r in rows}
    if len(rows) != expected or len(keys) != expected:
        raise ValueError('Incomplete or duplicate records')

def build(data, config=CONFIG):
    if hashlib.sha256(data).hexdigest() != config['sha256']:
        raise ValueError('Source changed. Review before pinning a new release.')
    rows = list(parse(data))
    validate(rows, config['expected'])
    return dict(**config, rows=rows)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        raw = Path(sys.argv[1]).read_bytes()
    else:
        request = urllib.request.Request(CONFIG['file'], headers={'User-Agent': 'CoolCode.ca data review'})
        with urllib.request.urlopen(request, timeout=120) as response:
            raw = response.read()
    archive = build(raw)
    target = ROOT / 'web' / ('survey-' + archive['captured'] + '.json')
    out = json.dumps(archive, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n'
    if target.exists() and json.loads(target.read_text(encoding='utf-8'))['sha256'] != archive['sha256']:
        raise ValueError('Keep prior captures. Choose a new date.')
    target.write_text(out, encoding='utf-8')
