import json
from pathlib import Path
import unittest
from scripts import survey as data


class StudyTest(unittest.TestCase):
    def setUp(self):
        archive = json.loads((Path(__file__).resolve().parents[1] / 'web' / 'survey-2026-12-24.json').read_text())
        self.rows = archive['rows']
        self.expected = archive['expected']
        self.assertEqual(archive['sha256'], data.CONFIG['sha256'])

    def test_safeguards(self):
        data.validate(self.rows[::-1], self.expected)
        with self.assertRaises(ValueError):
            data.validate(self.rows[1:], self.expected)
        with self.assertRaises(ValueError):
            data.validate([self.rows[1], *self.rows[1:]], self.expected)
        with self.assertRaises(ValueError):
            data.build(b'changed')

    def test_results(self):
        def find(year, place):
            return next(r for r in self.rows if r['place']==place and r['year']==year)
        self.assertEqual(26, find(2023,'Calgary, Alberta')['value'])
        self.assertEqual(6, find(2023,'Vancouver, British Columbia')['value'])
        self.assertEqual('E', find(2019,'Vancouver, British Columbia')['flag'])
        self.assertIsNone(find(2023,'Kelowna, British Columbia')['value'])
        self.assertEqual(14, find(2023,'Canada')['value'])
        self.assertEqual(14, find(2023,'Halifax, Nova Scotia')['value'])
