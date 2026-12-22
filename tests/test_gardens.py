from dataclasses import astuple
from html import unescape
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build import ROOT
from gardens import EDITION, PAGES, balance, publish, study


class Gardens(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / f'web/rain-{EDITION}.json').read_text())

    def test_replays_match_every_day_of_the_browser_model(self):
        cases = []
        for slug in PAGES:
            for row in study(self.data, slug)[1]:
                cases.append({'params':row.params, 'one':[astuple(d) for d in row.one],
                              'two':[astuple(d) for d in row.two]})
        program = """
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {compare,readSettings} from './web/model.mjs';
const {cases,data} = JSON.parse(fs.readFileSync(0,'utf8'));
for(const replay of cases) {
  const {edition,...params} = replay.params;
  const hash = new URLSearchParams(replay.params).toString();
  assert.deepEqual(readSettings(data,hash),params);
  const days = data.stations.find(s=>s.id===params.a).months[params.month];
  const actual = compare(days,params);
  for (const key of ['one','two']) {
    const rows = actual[key].rows.map(d=>[d.mm,d.inflow*1000,d.used*1000,d.spilled*1000,d.left*1000]);
    assert.deepEqual(rows,replay[key]);
  }
}
"""
        subprocess.run(['node', '--input-type=module', '-e', program], input=json.dumps(
            dict(cases=cases,data=self.data)), cwd=ROOT, text=True, check=True)

    def test_four_scenarios_source_links_and_drill_down(self):
        expected = {
            'fort-langley-july': [0,200,140],
            'halifax-watering-demand': [0,0,47,142,368],
            'vancouver-roof-area': [124,120,0,0],
            'toronto-overflow': [56,0,0,0],
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'site'
            shutil.copytree(ROOT / 'web', root)
            publish(root)
            home = (root / 'index.html').read_text()
            for slug, gains in expected.items():
                focus, rows, *_ = study(self.data, slug)
                self.assertEqual([r.extra / 1000 for r in rows], gains)
                route = f'gardens/{slug}/'
                self.assertIn(f'href="./{route}"',home)
                page = unescape((root / route / 'index.html').read_text())
                self.assertIn(f'rel="canonical" href="https://coolcode.ca/rainbarrel/{route}"',page)
                self.assertEqual(page.count('<h1>'),1)
                self.assertEqual(page.count('src="/assets/tool-'),1)
                for row in rows:
                    self.assertIn(row.source,page)
                links = re.findall(r'href="../../#([^"]+)"',page)
                self.assertEqual(len(links),len(rows)+1+31)
                self.assertEqual([int(parse_qs(q)['day'][0]) for q in links[-31:]],list(range(1,32)))
                self.assertEqual({k:v[0] for k,v in parse_qs(links[len(rows)]).items()},
                                 {k:str(v) for k,v in focus.params.items()})
                for other in expected.keys()-{slug}:
                    self.assertIn('../'+other+'/',page)
        toronto = study(self.data,'toronto-overflow')[0]
        self.assertEqual(toronto.one[15].spill, 3892000)
        self.assertEqual(toronto.two[15].spill, 3892000)
        vancouver = study(self.data,'vancouver-roof-area')[1]
        self.assertEqual(vancouver[-1].used-vancouver[-2].used,108000)

    def test_gaps_fail_before_publication(self):
        for invalid in [None, 'E', -1, 1.45, True]:
            with self.assertRaises(ValueError):
                balance([0,'T',1.2,invalid],50,20,200)
