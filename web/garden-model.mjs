import {complete} from './model.mjs';

// Game settings only. Snapshot coverage and garden defaults stay with the data.
export const game = {rounds:5, frameMs:600};

export function coverage(row, target) {
  return row.used === target ? 'enough' : row.used > 0 ? 'some' : 'empty';
}

export function bonus(result) {
  return result.two.full - result.one.full;
}

export function firstExtra(result, target) {
  return result.two.rows.find((day,i) => day.used===target && result.one.rows[i].used<target);
}

export function winner(first, second) {
  const difference = bonus(first) - bonus(second);
  return difference > 0 ? 'A' : difference < 0 ? 'B' : 'tie';
}

// Sample without replacement, one challenge per month. Allow short captures.
export function deck(data, random = Math.random) {
  const pick = list => list.splice(Math.floor(random()*list.length), 1)[0];
  const available = [];
  for (const month of Object.keys(data.stations[0].months)) {
    const ids = data.stations.filter(s => complete(s.months[month])).map(s => s.id);
    if (ids.length >= 2) available.push({month, a:pick(ids), b:pick(ids), day:1});
  }
  const hands = [];
  while (available.length && hands.length < game.rounds) hands.push(pick(available));
  return hands;
}

export function drySpell(days) {
  let dry = 0, start = 0, length = 0;
  for (const [index,day] of days.entries()) {
    dry = day === 0 || day === 'T' ? dry + 1 : 0;
    if (dry > length) {
      length = dry;
      start = index + 2 - length; // Day numbers start at one.
    }
  }
  return {start,length};
}
