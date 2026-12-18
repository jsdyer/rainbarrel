// Station rainfall has tenths of a millimetre. Whole square metres and
// percentages let us do every step exactly in millilitres.
export const complete = days => Array.isArray(days) && days.length > 0 &&
  days.every(x => x === 'T' || Number.isFinite(x) && x >= 0);

export function simulate(days, {roof, draw, capacity, rate}, count = 1) {
  if (!complete(days)) throw new RangeError('A full month of rain observations is required');
  if (![roof, draw, capacity, rate, count].every(x => Number.isSafeInteger(x) && x > 0) || rate > 100)
    throw new RangeError('Invalid garden settings');
  let stored = 0, used = 0, spilled = 0, input = 0, full = 0, rain = 0;
  const rows = days.map((mm, index) => {
    const tenths = mm === 'T' ? 0 : Math.round(mm * 10);
    const inflow = tenths * roof * rate;
    const spill = Math.max(0, stored + inflow - capacity * count * 1000);
    const take = Math.min(draw * 1000, stored + inflow - spill);
    stored += inflow - spill - take;
    input += inflow;
    rain += tenths;
    used += take;
    spilled += spill;
    if (take === draw * 1000) full++;
    return {day:index + 1, mm, inflow:inflow / 1000, used:take / 1000, spilled:spill / 1000, left:stored / 1000};
  });
  return {rows, used:used/1000, spilled:spilled/1000, left:stored/1000, input:input/1000,
    full, rain:rain/10, demand:days.length * draw, capacity:capacity * count};
}

export function compare(days, settings) {
  if (!complete(days)) return null;
  const one = simulate(days, settings), two = simulate(days, settings, 2);
  return {one, two, extra:Math.round((two.used - one.used)*1000)/1000};
}

export function readSettings(data, hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const state = {...data.defaults};
  const stations = new Set(data.stations.map(s => s.id));
  for (const key of ['a','b']) if (stations.has(q.get(key))) state[key] = q.get(key);
  if (state.a === state.b) state.b = data.stations.find(s => s.id !== state.a).id;
  const months = data.stations[0].months;
  if (Object.hasOwn(months, q.get('month'))) state.month = q.get('month');
  for (const [key, [min, max]] of Object.entries({...data.limits, day:[1, months[state.month].length]})) {
    const v = q.get(key);
    if (/^\d+$/.test(v) && +v >= min && +v <= max) state[key] = +v;
  }
  return state;
}

export function weatherLink({a,b,month}, last) {
  const params = new URLSearchParams({a, b, from:month+'-01', through:month+'-'+last, metric:'TOTAL_RAIN'});
  return 'https://coolcode.ca/weatherarchive/?'+params+'#results';
}

export function source(id, month) {
  const [year, m] = month.split('-');
  const params = new URLSearchParams({f:'json', CLIMATE_IDENTIFIER:id, LOCAL_YEAR:year, LOCAL_MONTH:Number(m), limit:31});
  return 'https://api.weather.gc.ca/collections/climate-daily/items?'+params;
}

export function csv(pairs, settings, capture) {
  const lines = ['capture,climate_id,date,rain_mm,flag,roof_m2,collection_pct,demand_L,capacity_L,inflow_L,overflow_L,used_L,left_L'];
  for (const {station, result} of pairs) {
    if (!result) continue;
    for (const tank of [result.one, result.two]) {
      for (const r of tank.rows) {
        const date = settings.month + '-' + String(r.day).padStart(2,'0');
        lines.push([capture,station.id,date,r.mm === 'T' ? 0 : r.mm,r.mm === 'T' ? 'T' : '',
          settings.roof,settings.rate,settings.draw,tank.capacity,r.inflow,r.spilled,r.used,r.left].join(','));
      }
    }
  }
  return lines.join('\r\n')+'\r\n';
}
