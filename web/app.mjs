import {createGarden} from './garden.mjs';
import {compare, complete, readSettings, weatherLink, source, csv} from './model.mjs';

const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('en-CA', {maximumFractionDigits:1});
const L = n => (n > 0 && n < .05 ? '<0.1' : fmt.format(n)) + ' L';
const period = key => new Date(key+'-01T12:00:00Z').toLocaleDateString('en-CA', {year:'numeric',month:'long',timeZone:'UTC'});
const rain = n => n === 'T' ? 'Trace' : n === null ? 'Gap' : n+' mm';
const units = {roof:' m²',draw:' L',capacity:' L',rate:'%'};
const elem = (tag, text, cls) => {
  const item = document.createElement(tag);
  if (text != null) item.textContent = text;
  if (cls) item.className = cls;
  return item;
};
const letters = ['A','B'];

async function start() {
  const editions = document.querySelector('meta[name="rain-editions"]').content.split(',');
  const requested = new URLSearchParams(location.hash.slice(1)).get('edition');
  const edition = editions.includes(requested) ? requested : editions.at(-1);
  const file = './rain-'+edition+'.json';
  const response = await fetch(file);
  if (!response.ok) throw new Error('Rainfall data unavailable');
  const data = await response.json();
  const months = Object.keys(data.stations[0].months);
  const all = data.stations.flatMap(s => Object.values(s.months));
  let state = readSettings(data, location.hash);
  let pairs, last, peak;
  $('scope').textContent = data.stations.length+' Canadian stations · '+all.filter(complete).length+' complete station-months of '+all.length+' examined · Retrieved '+edition+' · ';
  const raw = elem('a','Download observations (JSON)');
  raw.href = file;
  $('scope').append(raw);
  for (const name of ['a','b']) {
    for (const station of data.stations) $(name).add(new Option(station.label+', '+station.province, station.id));
  }
  for (const m of months) $('month').add(new Option(period(m),m));
  for (const name of Object.keys(units)) {
    [$(name).min, $(name).max] = data.limits[name];
    $(name).oninput = () => {state[name]=+$(name).value; render()};
  }
  for (const name of ['a','b','month']) {
    $(name).onchange = () => {
      if (name !== 'month') {
        const other = name === 'a' ? 'b' : 'a';
        if (state[other] === $(name).value) state[other] = state[name];
      }
      state[name] = $(name).value;
      render();
    };
  }

  const garden=createGarden({data,edition,selectDay,period,L,rain,update(patch,keepGame){
    Object.assign(state,patch);
    render(keepGame);
  }});

  function render(keepGame=false) {
    const month = period(state.month);
    for (const id of ['a','b','month',...Object.keys(units)]) $(id).value=state[id];
    for (const [id, unit] of Object.entries(units)) {
      document.querySelector('[for="'+id+'"]').value = state[id] + unit;
      $(id).setAttribute('aria-valuetext',state[id]+unit);
    }
    pairs = [state.a,state.b].map((id,i) => {
      const station = data.stations.find(s => s.id === id);
      const days = station.months[state.month];
      return {station,days,result:compare(days,state),key:letters[i]};
    });
    last = pairs[0].days.length;
    state.day = Math.min(last,state.day);
    $('setup').textContent = 'Start empty · '+last+' evenings × '+L(state.draw)+' = '+L(last*state.draw)+' requested per garden';
    $('totals').replaceChildren();
    $('links').replaceChildren();
    $('charts').replaceChildren();
    $('archive').href = weatherLink(state,last);
    const traces = pairs[0].days.filter((v,i)=>v==='T' || pairs[1].days[i]==='T').length;
    $('traces').textContent = traces ? 'Rain Barrel counts trace rain as zero. Weather Archive excludes trace days from its matched totals.'+
      (pairs.every(p=>p.result) ? ' This gives '+(last-traces)+' matched days out of '+last+' in the archive for this snapshot.' : '') : '';
    const highs = pairs[0].days.map((v,i) => Math.max(+v||0,+pairs[1].days[i]||0));
    const maximum = Math.max(...highs);
    peak = highs.indexOf(maximum)+1;
    $('wet').disabled = maximum === 0;
    $('scale').textContent = month+' · Daily rain, same scale at both stations (0–'+(maximum||1)+' mm). Choose a day below. T marks trace rain, × a gap.';
    $('save').disabled = !pairs.some(p=>p.result);
    $('save').textContent = pairs.every(p=>p.result) ? 'Download daily CSV' : 'CSV for complete stations';
    $('updates').textContent = pairs.map(({station,result})=>station.label+' '+(result?L(result.extra)+' extra':'incomplete')).join('. ');
    for (const {station,days,result,key} of pairs) {
      const card = elem('article',null,'card station '+key);
      const heading = elem('h2');
      heading.append(elem('span',key,key.toLowerCase()),station.label);
      card.append(heading,elem('p',month+' · '+(result?result.one.rain+' mm of rain':'incomplete month'),'subtitle'));
      if (result) {
        const extra = elem('b',L(result.extra));
        extra.id = 'extra'+key;
        const badge = elem('div',null,'gain');
        badge.append(extra,' extra with barrel two');
        card.append(badge);
        for (const tier of ['one','two']) {
          const t = result[tier];
          const used = elem('strong',L(t.used));
          used.id = tier+key;
          const row = elem('div',null,'title');
          row.append(elem('b',L(t.capacity)+' storage'),used);
          used.setAttribute('aria-label',L(t.used)+' used');
          const bar = elem('div',null,'bar');
          const fill = elem('i');
          fill.style.width = t.used/t.demand*100+'%';
          bar.append(fill);
          const pct = t.used < t.demand && Math.round(t.used/t.demand*100)===100 ? '>99' : Math.round(t.used/t.demand*100);
          card.append(row,bar,elem('p',pct+'% supplied · '+L(t.spilled)+' overflow · '+L(t.left)+' left','fine'));
        }
        const note = result.extra > 0 ? 'Full watering on '+result.one.full+' evenings with one barrel and '+result.two.full+' with two.' :
          result.one.full===last?'One barrel supplied the full amount every evening.':
          result.one.spilled===0?'One barrel caught all the inflow. Extra storage stayed empty.':'Both setups supplied the same amount. The extra water stayed in storage.';
        card.append(elem('p',note,'reason'));
      } else {
        card.append(elem('p','No estimate for '+month+'. The station has missing or flagged rain on day(s) '+days.flatMap((d,i)=>d===null?[i+1]:[]).join(', ')+'.','reason'));
        const jump=elem('a','Find a complete month ↓');
        jump.href='#months';
        card.append(jump);
      }
      $('totals').append(card);
      const ref = elem('div');
      const sourceLink = elem('a','ECCC daily records ↗');
      sourceLink.id = 'source'+key;
      sourceLink.href = source(station.id,state.month);
      ref.append(elem('b',key+' · '+station.name+', '+station.province),elem('p',station.id+' · '+month),sourceLink);
      $('links').append(ref);
      const chart = elem('div',null,'chart '+key);
      chart.append(elem('b',station.label));
      const bars = elem('div',null,'bars');
      bars.setAttribute('aria-hidden','true');
      days.forEach((mm,i)=>{
        const col = elem('span',mm==='T'?'T':mm===null?'×':'');
        col.title = state.month+'-'+String(i+1).padStart(2,'0')+' · '+rain(mm);
        const fill = elem('i');
        fill.style.height = mm>0 ? 'max(2px,'+mm/maximum*100+'%)':'0';
        col.append(fill);
        col.onclick = () => selectDay(i+1);
        bars.append(col);
      });
      const axis = elem('div',null,'title fine');
      axis.append(elem('span','Day 1'),elem('span','Day '+last));
      chart.append(bars,axis);
      $('charts').append(chart);
    }
    $('day').max = last;
    garden.render(state,pairs,keepGame);
    selectDay(state.day);
    $('choices').replaceChildren();
    months.forEach(m=>{
      const button=elem('button');
      button.append(elem('b',period(m)));
      for (const {key,station} of pairs) {
        const r=compare(station.months[m],state);
        button.append(elem('span',key+' · '+(r?L(r.extra):'Gap')));
      }
      button.setAttribute('aria-pressed',m===state.month);
      button.onclick=()=>{state.month=m;render();$('totals').focus();$('totals').scrollIntoView()};
      $('choices').append(button);
    });
    if ($('log').open) drawLog();
  }

  function selectDay(n) {
    $('url').hidden = true;
    $('copied').textContent = '';
    state.day = Math.max(1, Math.min(last,n));
    garden.select(state.day);
    $('day').value = state.day;
    const text = state.day+' '+period(state.month);
    $('dayText').value = text;
    $('day').setAttribute('aria-valuetext',text);
    $('prev').disabled = state.day === 1;
    $('next').disabled = state.day === last;
    $('readings').replaceChildren();
    document.querySelectorAll('.bars').forEach(el=>Array.from(el.children).forEach((c,i)=>c.classList.toggle('active',i===state.day-1)));
    for (const {station,days,result,key} of pairs) {
      const card = elem('article',null,'reading '+key);
      card.append(elem('h3',station.label+' · '+rain(days[state.day-1])));
      if (result) {
        const input = result.one.rows[state.day-1].inflow;
        card.append(elem('p',L(input)+' arrived from the roof.'));
        for (const tank of [result.one,result.two]) {
          const row = tank.rows[state.day-1];
          const gauge = elem('div',null,'tank');
          const level = elem('i');
          level.style.height = row.left/tank.capacity*100+'%';
          gauge.append(level);
          const group = elem('div',null,'line');
          const info = elem('div');
          info.append(elem('b',L(row.left)+' left of '+L(tank.capacity)),elem('div',L(row.used)+' used · '+L(row.spilled)+' spilled','fine'));
          group.append(gauge,info);
          card.append(group);
        }
      } else card.append(elem('p','Storage unknown due to gaps in this month.'));
      $('readings').append(card);
    }
  }

  function drawLog() {
    $('tables').replaceChildren();
    for (const {station,result,days} of pairs) {
      const box = elem('div',null,'tablebox');
      box.tabIndex=0;
      const table = elem('table');
      table.append(elem('caption',station.label+' · '+period(state.month)+' · water in litres'));
      const head=table.createTHead().insertRow();
      for(const label of ['Day','Rain','Inflow','Tank size','Spill','Used','Left']) head.append(elem('th',label));
      const body = table.createTBody();
      days.forEach((mm,i)=>{
        for (const tank of result?[result.one,result.two]:[null]) {
          const row = body.insertRow(), r = tank?.rows[i];
          const values = r ? [r.inflow,tank.capacity,r.spilled,r.used,r.left].map(v=>fmt.format(v)) : Array(5).fill('—');
          for (const v of [i+1,rain(mm),...values]) row.insertCell().textContent = v;
        }
      });
      box.append(table);
      $('tables').append(box);
    }
  }

  $('daily').addEventListener('input',garden.stop);
  $('daily').addEventListener('click',garden.stop);
  $('log').ontoggle=()=>{if ($('log').open) drawLog()};
  $('day').oninput=()=>selectDay(+$('day').value);
  $('prev').onclick=()=>selectDay(state.day-1);
  $('next').onclick=()=>selectDay(state.day+1);
  $('wet').onclick=()=>selectDay(peak);
  $('reset').onclick=()=>{state={...data.defaults};render()};
  $('print').onclick=()=>window.print();
  $('copy').onclick=async()=>{
    const link=new URL(location.href);
    link.hash = new URLSearchParams({...state,edition});
    try {await navigator.clipboard.writeText(link.href);$('copied').textContent='Link copied'}
    catch {$('url').hidden=false;$('url').value=link.href;$('url').select();$('copied').textContent='Copy the selected link'}
  };
  $('save').onclick=()=>{
    const link=elem('a');
    link.href=URL.createObjectURL(new Blob([csv(pairs,state,edition)], {type:'text/csv;charset=utf-8'}));
    link.download='rain-barrel-'+state.month+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  };
  function showGarden() {
    const params=new URLSearchParams(location.hash.slice(1));
    if (params.get('view')==='garden' || location.hash==='#garden') {
      $('garden').scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('hashchange',()=>{
    if (location.hash.includes('=')) {
      const target=new URLSearchParams(location.hash.slice(1)).get('edition');
      if (target && editions.includes(target) && target!==edition) return location.reload();
      state=readSettings(data,location.hash);
      garden.fromLink();
      render();
      showGarden();
    }
  });
  render();
  $('calc').hidden=false;
  showGarden();
}
start().catch(error=>{
  console.error(error);
  $('error').textContent='The rainfall snapshot could not load. Reload to try again, or open Weather Archive below.';
  $('error').hidden=false;
});
