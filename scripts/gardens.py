"""Publish reproducible, fixed-edition Canadian rain-barrel experiments."""
from calendar import monthrange
from dataclasses import dataclass
from datetime import date
from html import escape
import json
from urllib.parse import urlencode

EDITION = '2026-12-18'
PAGES = {
    'fort-langley-july': ('Fort Langley', '1102912', '8202251',
                          'Fort Langley rain barrels in July, 2024 to 2026',
                          'Which July made best use of a second rain barrel?'),
    'halifax-watering-demand': ('Halifax', '8202251', '1102912',
                                'Halifax rain barrel calculator for daily garden watering',
                                'How much watering makes a second barrel useful?'),
    'vancouver-roof-area': ('Vancouver', '1108395', '1102912',
                            'Vancouver rain barrels compared with a larger roof catchment',
                            'More roof or a second barrel in Vancouver?'),
    'toronto-overflow': ('Toronto', '6158731', '6106001',
                         'Toronto rain barrel overflow on July 16, 2024',
                         'How much of Toronto’s July 16 rain fit in the barrels?'),
}


def litres(amount):
    """Format whole millilitres, retaining tenths of litres when necessary."""
    return f'{amount / 1000:,.1f}'.removesuffix('.0') + ' L'


@dataclass(frozen=True)
class Day:
    rain: float | str
    inflow: int
    used: int
    spill: int
    left: int


def balance(days, roof, draw, size):
    """Mirror web/model.mjs in integer mL for the offline, Python-only build."""
    stored = 0
    rows = []
    for mm in days:
        if mm != 'T' and (type(mm) not in (float, int) or mm < 0 or int(mm * 10) != mm * 10):
            raise ValueError('Check rain observations before publishing the comparison')
        incoming = 0 if mm == 'T' else round(mm * 10) * roof * 80
        spill = max(0, stored + incoming - size * 1000)
        used = min(stored + incoming - spill, draw * 1000)
        stored += incoming - spill - used
        rows.append(Day(mm, incoming, used, spill, stored))
    return rows


class Replay:
    def __init__(self, data, a, b, month, day, *, roof=50, draw=20, capacity=200):
        self.params = dict(a=a, b=b, month=month, day=day, roof=roof, draw=draw,
                           capacity=capacity, rate=80, edition=EDITION)
        stations = {s['id']: s for s in data['stations']}
        self.station = stations[a]
        year, m = map(int, month.split('-'))
        self.label = date(year, m, 1).strftime('%B %Y')
        self.source = 'https://api.weather.gc.ca/collections/climate-daily/items?' + urlencode(
            dict(f='json', CLIMATE_IDENTIFIER=a, LOCAL_YEAR=year, LOCAL_MONTH=m, limit=31))
        for name, (lo, hi) in data['limits'].items():
            if not lo <= self.params[name] <= hi:
                raise ValueError('Replay setting outside calculator limits')
        days = self.station['months'][month]
        reference = stations[b]['months'][month]
        if len(days) != monthrange(year, m)[1] or not 1 <= day <= len(days) or len(reference) != len(days) or None in reference:
            raise ValueError('Incomplete comparison month')
        self.one = balance(days, roof, draw, capacity)
        self.two = balance(days, roof, draw, 2 * capacity)
        self.demand = draw * len(days) * 1000
        self.used = sum(d.used for d in self.one)
        self.paired = sum(d.used for d in self.two)
        self.extra = self.paired - self.used
        self.inflow = sum(d.inflow for d in self.one)
        self.rain = round(sum(d for d in days if d != 'T'), 1)

    def link(self, label, day=None):
        query = self.params if day is None else dict(self.params, day=day)
        return f'<a href="../../#{escape(urlencode(query))}">{escape(label)}</a>'


def study(data, slug):
    city, a, b, title, question = PAGES[slug]

    def run(month, day, **changes):
        return Replay(data, a, b, month, day, **changes)

    if slug == 'fort-langley-july':
        rows = [run('2024-07', 28), run('2025-07', 8), run('2026-07', 2)]
        first, focus, last = rows
        lead = (f'A second 200 L barrel added {litres(focus.extra)} of garden water in July 2025 at Fort Langley. '
                f'It added {litres(first.extra)} in 2024 and {litres(last.extra)} in 2026, with the same roof and watering routine.')
        heading = 'Why did the wettest July supply the least water?'
        note = (f'The first measurable rain in July 2024 fell on the 28th. Even with {first.rain} mm that month, '
                f'only four evenings remained to draw water. Both setups delivered {litres(first.used)}. '
                f'The two barrels still held {litres(first.two[-1].left)} at month end. '
                f'In 2025 the rain started on July 8. The second barrel could hold water through a long break before July 21.')
        task = 'Change the month to August 2025. Both barrels start empty again, so July’s leftover water stays out of that comparison.'
        labels = [r.label for r in rows]
        dimension = 'Period'
    elif slug == 'halifax-watering-demand':
        rows = [run('2025-07', 16, draw=d) for d in (10, 20, 25, 30, 40)]
        focus = rows[2]
        lead = (f'At Halifax Stanfield in July 2025, a second barrel supplied {litres(focus.extra)} extra at 25 L per evening. '
                f'At 20 L per evening, one and two barrels both delivered {litres(rows[1].used)}.')
        heading = 'Where did the two setups diverge?'
        note = (f'July 8 brought {focus.one[7].rain} mm. One full 200 L barrel covers eight 25 L draws, including that evening. '
                f'On July 16 it supplied {litres(focus.one[15].used)}, while linked barrels delivered '
                f'{litres(focus.two[15].used)}. Measurable rain returned July 17. '
                'None of the five examples supplied water on July 1. The barrels started empty and measurable rain first arrived on July 2.')
        task = 'Open July 16 and reduce the evening draw from 25 L to 20 L. Count the evenings the single barrel can now cover before the next rain.'
        labels = [str(r.params['draw']) + ' L' for r in rows]
        dimension = 'Nightly draw'
    elif slug == 'vancouver-roof-area':
        rows = [run(f'{year}-08', day, roof=roof) for year, day in ((2025, 15), (2026, 22)) for roof in (50, 100)]
        early, wide, focus, late = rows
        lead = (f'Using Vancouver International’s August 2026 rainfall, doubling the connected roof from 50 to 100 m² '
                f'added {litres(late.used - focus.used)} of usable water. Adding a second 200 L barrel to the 50 m² roof added {litres(focus.extra)}.')
        heading = 'Why was August 2025 different?'
        note = (f'In 2025 a second barrel supplied {litres(early.extra)} extra, compared with {litres(wide.used - early.used)} for more roof. '
                f'The largest rain arrived on August 15. In 2026, the two biggest rains arrived on August 22 and 23. '
                f'Before then, three weeks had brought only 2.7 mm. The extra barrel ended August 2026 with '
                f'{litres(focus.two[-1].left-focus.one[-1].left)} more water still stored.')
        task = 'Try 25 m² of roof if a single downspout serves only part of the house. Compare the litres delivered with the litres that overflow.'
        labels = [f'{r.label[:3]} {r.label[-4:]} · {r.params["roof"]} m²' for r in rows]
        dimension = 'Period · roof'
    else:
        rows = [run('2024-07', 16, capacity=c) for c in (100, 200, 400, 1000)]
        focus = rows[1]
        single, pair = focus.one[15], focus.two[15]
        lead = (f'On July 16, 2024, Toronto International recorded {single.rain} mm of rain. A 50 m² roof at 80% collection '
                f'would have sent {litres(single.inflow)} to the barrels. Only {litres(single.inflow-single.spill)} fit in either setup.')
        heading = 'Why did a second barrel make no difference that day?'
        note = (f'After the July 15 evening draw, one barrel held {litres(focus.one[14].left)} and two held {litres(focus.two[14].left)}. '
                f'Each setup had only 20 L of space. The model sends {litres(single.spill)} to overflow with one barrel '
                f'and {litres(pair.spill)} with two. Empty at the start of that day, two barrels could instead have caught 400 L. '
                'The table below compares the entire month, including the rain that filled the barrels earlier.')
        task = 'Open the daily log and step back to July 15. Change capacity per barrel to see how much space remains before the heaviest day.'
        labels = [f'{r.params["capacity"]:,} L' for r in rows]
        dimension = 'Each barrel'
    return focus, rows, labels, dimension, lead, heading, note, task


def calendar(r):
    columns, daily = [], []
    for day, (one, two) in enumerate(zip(r.one, r.two), 1):
        rain = 'Trace' if one.rain == 'T' else str(one.rain)
        daily.append(f'<tr><th scope="row">{r.link(str(day), day)}</th><td>{rain}</td>'
                     f'<td>{litres(one.inflow)}</td><td>{litres(one.used)}</td><td>{litres(two.used)}</td></tr>')
        height = one.used / (r.params['draw'] * 10)
        extra = (two.used - one.used) / (r.params['draw'] * 10)
        columns.append(f'<i><b style="height:{height:g}%"></b><em style="height:{extra:g}%"></em></i>')
    return f"""<section class="card garden-chart"><h2>Water delivered each evening</h2>
<p>{r.label} · {r.params['roof']} m² roof · {r.params['draw']} L requested daily · {r.params['capacity']} L per barrel</p>
<p class="key"><span>One barrel</span> <span>Extra from two</span> <span>Unfilled request</span></p>
<div class="days" aria-hidden="true">{''.join(columns)}</div>
<div class="ticks" aria-hidden="true"><span>Day 1</span><span>16</span><span>{len(columns)}</span></div>
<p>One barrel supplied {litres(r.used)} of {litres(r.demand)} requested. Two supplied {litres(r.paired)}.
Each column is one evening, including wet days.</p>
<details><summary>Check the daily figures and replay any date</summary>
<table><caption>Choose a day for the full water balance. The last two columns show withdrawals.</caption>
<thead><tr><th scope="col">Day</th><th scope="col">Rain (mm)</th><th scope="col">Inflow</th>
<th scope="col">One</th><th scope="col">Two</th></tr></thead><tbody>{''.join(daily)}</tbody></table>
</details></section>"""


def publish(stage):
    data = json.loads((stage / f'rain-{EDITION}.json').read_text(encoding='utf-8'))
    intro = []
    for slug, (city, a, b, title, question) in PAGES.items():
        focus, rows, labels, dimension, lead, heading, note, task = study(data, slug)
        name = escape(focus.station['label'])
        peer = escape(next(s['label'] for s in data['stations'] if s['id'] == b))
        months = {r.label: r.source for r in rows}
        period = focus.label if len(months) == 1 else f'{focus.label.split()[0]} {rows[0].label[-4:]}–{rows[-1].label[-4:]}'
        caption = ' · '.join(message for key,message in (
            ('roof','50 m² roof'), ('draw','20 L per evening'), ('capacity','200 L per barrel'))
            if len({r.params[key] for r in rows}) == 1)
        table = ''.join(f'<tr><th scope="row">{r.link(label)}</th><td>{litres(r.used)}</td>'
                        f'<td>{litres(r.paired)}</td><td>{litres(r.extra)}</td></tr>' for r,label in zip(rows, labels))
        sources = ''.join(f'<li><a href="{escape(url)}">{label} observations (JSON)</a></li>' for label, url in months.items())
        nearby = ''.join(f'<li><a href="../{s}/">{spec[3]}</a></li>' for s,spec in PAGES.items() if s != slug)
        intro.append(f'<li><a href="./gardens/{slug}/">{city} · {question}</a></li>')
        route = f'gardens/{slug}/'
        content = f"""<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · CoolCode</title>
<meta name="description" content="{escape(lead)}"><meta name="referrer" content="no-referrer">
<link rel="canonical" href="https://coolcode.ca/rainbarrel/{route}">
<link rel="icon" type="image/svg+xml" href="../../favicon.svg"><link rel="stylesheet" href="../../style.css">
<link rel="stylesheet" href="../../gardens.css">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body data-tool-id="rainbarrel"><a class="skip" href="#main">Skip to comparison</a>
<header><a href="../../"><img src="../../favicon.svg" width="32" height="32" alt=""> Rain Barrel</a>
<nav><a href="#figures">Daily figures</a><a href="#sources">Sources</a></nav></header>
<main id="main" data-no-coolcode-discovery>
<div class="garden-intro"><p>{name} · {period}</p><h1>{escape(question)}</h1>
<p>{escape(lead)}</p><p data-coolcode-commitments><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p></div>
<div class="garden-grid">
<section class="card comparison"><h2>Garden water supplied each month</h2>
<p>{caption} · 80% collected · Empty start</p>
<table><caption>{name} · {period}. Choose a row to replay its settings.</caption>
<thead><tr><th scope="col">{dimension}</th><th scope="col">One barrel</th>
<th scope="col">Two barrels</th><th scope="col">Extra</th></tr></thead><tbody>{table}</tbody></table>
<p class="fine">Extra = water drawn with two barrels minus water drawn with one. Water left in storage stays out of the total.</p></section>
<section class="garden-note"><h2>{escape(heading)}</h2><p>{escape(note)}</p>
<div class="replay">{focus.link('Replay ' + focus.label.split()[0] + ' ' + str(focus.params['day']) + ', ' + focus.label[-4:] + ' →')}</div>
<p>{escape(task)} The calculator opens with {name} as station A alongside {peer}.</p></section>
</div>
<div id="figures">{calendar(focus)}</div>
<section id="sources" class="card"><h2>Rainfall and assumptions</h2>
<p>At {focus.params['roof']} m² and 80% collection, 1 mm of rain sends {focus.params['roof']*0.8:g} L to the barrels.
Use the horizontal area draining to one downspout. The model starts empty each month, adds rain, spills anything above capacity,
withdraws up to the evening request and carries the balance to the next day.</p>
<p>These historical examples use complete daily rain records. Trace amounts count as zero.
Station rainfall can differ from your property. The replay ignores evaporation, snowmelt and the timing of rain within a day.
It cannot predict future supply or the watering needs of a garden.</p>
<p><strong>{escape(focus.station['name'])} · {escape(focus.station['province'])} · Climate ID {a}</strong><br>
Retrieved {EDITION}. The live source may be revised.</p>
<ul>{sources}<li><a href="../../rain-{EDITION}.json">Download the archived station data (JSON)</a></li></ul>
<p>Data Source: Environment and Climate Change Canada. Contains information licenced under the <a href="https://github.com/ECCC-MSC/open-data/blob/master/docs/licence/readme_en.md">Data Server End-use Licence of Environment and Climate Change Canada</a>. CoolCode made the calculations independently.</p></section>
<section class="card"><h2>Other Canadian garden comparisons</h2><ul>{nearby}</ul></section>
</main><footer>By Jeffrey Dyer <a href="../../">Rain Barrel calculator</a><a href="https://coolcode.ca/">CoolCode.ca</a></footer></body></html>"""
        folder = stage / route
        folder.mkdir(parents=True)
        (folder / 'index.html').write_text(content, encoding='utf-8')
    path = stage / 'index.html'
    page = path.read_text(encoding='utf-8')
    marker = '<!-- garden-comparisons -->'
    if marker not in page:
        raise ValueError('Missing garden comparisons navigation')
    path.write_text(page.replace(marker, '<section class="card garden-links"><h2>Four gardens, four rainfall questions</h2><ul>'
                                 + ''.join(intro) + '</ul></section>'), encoding='utf-8')
