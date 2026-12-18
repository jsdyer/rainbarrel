import unittest
from scripts.capture import capture, parse


def sample(station='1102912', year=2025):
    items = [dict(properties=dict(CLIMATE_IDENTIFIER=station, LOCAL_DATE=f'{year}-06-{d:02}',
        STN_ID=1234, STATION_NAME='Test', PROVINCE_CODE='BC',
        TOTAL_RAIN=d, TOTAL_RAIN_FLAG=None)) for d in range(30, 0, -1)]
    return dict(features=items,numberMatched=30,numberReturned=30)


class Capture(unittest.TestCase):
    def test_reordering_and_flags(self):
        raw = sample()
        raw['features'][0]['properties'].update(TOTAL_RAIN=0,TOTAL_RAIN_FLAG='T')
        raw['features'][1]['properties'].update(TOTAL_RAIN=10,TOTAL_RAIN_FLAG='E')
        raw['features'][2]['properties'].update(TOTAL_RAIN=None)
        _, months = parse(raw,'1102912',2025,[6])
        self.assertEqual(months['2025-06'],list(range(1,28))+[None,None,'T'])

    def test_truncation_substitution_duplicate_bad_value(self):
        raw = sample()
        raw['features'].pop()
        with self.assertRaises(ValueError):
            parse(raw,'1102912',2025,[6])
        for values in [dict(CLIMATE_IDENTIFIER='BAD'),dict(LOCAL_DATE='2025-06-01'),
                       dict(TOTAL_RAIN=-1),dict(TOTAL_RAIN_FLAG='T'),dict(TOTAL_RAIN='0')]:
            raw = sample()
            raw['features'][0]['properties'].update(values)
            with self.assertRaises(ValueError):
                parse(raw,'1102912',2025,[6])

    def test_expansion(self):
        cfg=dict(stations={'AAAAAAA':'A','BBBBBBB':'B','CCCCCCC':'C'},years=[2025],months=[6],
                 defaults=dict(a='AAAAAAA',b='BBBBBBB',month='2025-06'),limits={})
        self.assertEqual(len(capture(cfg,sample)['stations']),3)
