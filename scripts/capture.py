"""Build a new historical edition from ECCC GeoMet daily rainfall."""
import argparse
import calendar
from datetime import date
import json
from pathlib import Path
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://api.weather.gc.ca/collections/climate-daily/items'
FIELDS = 'CLIMATE_IDENTIFIER,STATION_NAME,PROVINCE_CODE,LOCAL_DATE,TOTAL_RAIN,TOTAL_RAIN_FLAG,STN_ID'


def parse(data, station, year, months):
    features = data['features']
    if not features or len(features) != data['numberMatched'] or len(features) != data['numberReturned']:
        raise ValueError(f'Truncated response for {station} {year}')
    values = {}
    identity = set()
    for item in features:
        row = item['properties']
        day = date.fromisoformat(row['LOCAL_DATE'][:10])
        if day in values or day.year != year or row['CLIMATE_IDENTIFIER'] != station:
            raise ValueError(f'Unexpected station, year or duplicate day {station} {day}')
        if day.month in months:
            identity.add((row['STATION_NAME'], row['PROVINCE_CODE'], row['STN_ID']))
        rain, flag = row['TOTAL_RAIN'], row['TOTAL_RAIN_FLAG']
        if rain is not None and (type(rain) not in (float, int) or not 0 <= rain <= 2000 or round(rain, 1) != rain):
            raise ValueError(f'Invalid rain value {station} {day}')
        if flag == 'T' and rain != 0:
            raise ValueError(f'Unexpected trace {station} {day}')
        # Only unflagged numeric values and explicitly coded traces enter the model.
        values[day] = 'T' if flag == 'T' else (rain if flag is None else None)
    if len(identity) != 1:
        raise ValueError(f'Station identity changed for {station}')
    periods = {}
    for month in months:
        dates = [date(year, month, k+1) for k in range(calendar.monthrange(year, month)[1])]
        if any(d not in values for d in dates):
            raise ValueError(f'Incomplete date coverage {station} {year}-{month}')
        periods[f'{year}-{month:02}'] = [values[d] for d in dates]
    return identity.pop(), periods


def capture(config, read):
    output = {key: config[key] for key in ('defaults', 'limits')}
    output['stations'] = []
    for station, label in config['stations'].items():
        if not re.fullmatch('[A-Z0-9]{7}', station):
            raise ValueError('Invalid climate ID')
        periods = {}
        ids = set()
        for year in config['years']:
            raw = read(station, year)
            identity, data = parse(raw, station, year, config['months'])
            ids.add(identity)
            periods.update(data)
        if len(ids) != 1 or not any(None not in days for days in periods.values()):
            raise ValueError(f'No complete month or ambiguous station {station}')
        name, province, stn = ids.pop()
        output['stations'].append(dict(id=station, label=label, name=name, province=province, stn=stn, months=periods))
    available = {s['id']:s['months'] for s in output['stations']}
    default = config['defaults']
    for field in ('a', 'b'):
        if None in available[default[field]][default['month']]:
            raise ValueError('Default comparison has gaps')
    return output


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, help='Reuse raw GeoMet responses saved on the capture date')
    args = parser.parse_args()
    def read(station, year):
        if args.cache:
            return json.loads((args.cache / f'{station}-{year}.json').read_text())
        with urlopen(f'{URL}?f=json&LOCAL_YEAR={year}&CLIMATE_IDENTIFIER={station}&limit=366&properties={FIELDS}', timeout=60) as r:
            return json.load(r)
    output = capture(json.loads((ROOT/'config.json').read_text()), read)
    output['retrieved'] = date.today().isoformat()
    destination = ROOT/'web'/f"rain-{output['retrieved']}.json"
    # Keep older captures addressable by the links that select them.
    with destination.open('x') as f:
        f.write(json.dumps(output, ensure_ascii=False, separators=(',',':'))+'\n')
    print(destination, len(output['stations']), 'stations')


if __name__ == '__main__':
    main()
