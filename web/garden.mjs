import {complete, source} from './model.mjs';
import {bonus, coverage, deck, drySpell, firstExtra, game, winner} from './garden-model.mjs';

const $ = id => document.getElementById(id);
const clone = id => $(id).content.firstElementChild.cloneNode(true);
const names = {enough:'Full', some:'Partial', empty:'None'};

function illustration(plot) {
  const svg = plot.querySelector('svg');
  const tank = svg.querySelector('.garden-tank').cloneNode(true);
  tank.setAttribute('transform','translate(70 0)');
  tank.classList.add('spare');
  svg.querySelector('.tank-pair').append(tank);
  for (const [i, colour] of ['#ffca27','#fd7958','#ffca27'].entries()) {
    const stem = clone('sprout').firstElementChild;
    stem.style.color = colour;
    stem.setAttribute('transform',`translate(${276+i*57} 113) scale(${i===1?1.24:.86})`);
    svg.querySelector('.sprouts').append(stem);
  }
  const drops = svg.querySelector('.drops');
  for (let i=0; i<39; i++) {
    const line = document.createElementNS(svg.namespaceURI,'path');
    line.setAttribute('d',`M${(i*113)%460} ${(i*53)%120}l-3 6`);
    line.style.animationDelay = -i*.14+'s';
    drops.append(line);
  }
}

export function createGarden({data, edition, selectDay, update, L, rain, period}) {
  let current, pairs, timer, contest, paused=false;
  const playable=Object.keys(data.stations[0].months)
    .some(month=>data.stations.filter(s=>complete(s.months[month])).length>=2);
  let size = 'two';
  const plots = ['A','B'].map(() => {
    const plot = clone('plot');
    illustration(plot);
    document.querySelector('.garden-plots').append(plot);
    return plot;
  });
  const guessing = () => contest && !contest.revealed;

  function render(state, stations, keepGame=false) {
    stop();
    if (!keepGame) contest=null;
    current=state;
    pairs=stations;
    const {draw,roof,rate,capacity,month}=state;
    const pending=guessing();
    const label=period(month);
    const peak=Math.max(...stations.flatMap(s=>s.days.map(v=>Number(v)||0)));
    const last=stations[0].days.length;
    $('garden-period').textContent=label+' · '+last+' evenings';
    $('routine').textContent=`Aim for ${L(draw)} each night. ${roof} m² roof · ${rate}% collection · ${L(capacity)} per barrel.`;
    $('garden-source').textContent='ECCC daily rainfall · retrieved '+edition;
    $('garden-day').max=last;
    $('challenge').hidden=!!contest || !playable;
    $('round').hidden=!contest;
    $('tank-choice').hidden=!!pending;
    $('bonus-key').hidden=!!pending;
    $('another').hidden=!!pending;
    $('votes').hidden=$('task').hidden=!pending;
    $('verdict').textContent='';
    if (contest) {
      const {index, hands, points} = contest;
      $('score').textContent=`Round ${index+1} of ${hands.length} · ${points} ${points===1?'point':'points'}`;
      for(const {station,key} of stations) $('vote-'+key).textContent=station.label;
    }
    for (const [i,{station,days,result}] of stations.entries()) {
      const plot=plots[i];
      const find=key=>plot.querySelector(key);
      find('h3').textContent=station.label;
      const ref=find('.station-link');
      ref.href=source(station.id,month);
      ref.title='Opens ECCC daily records with this station and month';
      ref.textContent='ECCC rain · '+station.id+', '+station.province+' ↗';
      ref.setAttribute('aria-label',station.label+' ECCC TOTAL_RAIN for '+period(month)+', '+station.id);
      find('.rows').replaceChildren();
      find('.gap').hidden=!!result;
      for (const cls of ['.garden-scene','.today','.bonus','.summary']) find(cls).hidden=!result;
      if (!result) {
        find('.gap').textContent='Missing or flagged rain on day '+days.flatMap((v,i)=>v===null?[i+1]:[]).join(', ')+'. Choose another month for this garden.';
        continue;
      }
      const gain=bonus(result);
      find('.bonus').textContent=pending ? L(result.one.spilled)+' spilled' : '+'+gain+' full '+(gain===1?'day':'days');
      const dry=drySpell(days);
      find('.summary span').textContent=`${result.one.rain} mm of rain`;
      const start=find('.dry-start');
      start.hidden=!dry.length;
      start.textContent=`${dry.length}-day dry spell from day ${dry.start}`;
      start.setAttribute('aria-label',`Jump to ${dry.start} ${label}, start of the longest dry spell at ${station.label}`);
      start.onclick=()=>{stop();selectDay(dry.start)};
      const scale=document.createElement('div');
      scale.className='garden-row';
      const rainLabel=document.createElement('span');
      rainLabel.textContent='Rain';
      const bars=document.createElement('div');
      bars.className='strip rain-strip';
      bars.setAttribute('aria-hidden','true');
      days.forEach((mm,index)=>{
        const bar=document.createElement('i');
        bar.style.height=mm>0?`max(2px, ${mm/peak*84}%)`:'0';
        bar.title=`${index+1} ${label} · ${rain(mm)}`;
        bars.append(bar);
      });
      scale.append(rainLabel,bars,document.createTextNode('mm'));
      find('.rows').append(scale);
      for (const tier of pending ? ['one'] : ['one','two']) {
        const bucket=result[tier];
        const row=document.createElement('div');
        row.className='garden-row';
        const title=document.createElement('span');
        title.textContent=tier==='one'?'1 barrel':'2 barrels';
        const strip=document.createElement('div');
        strip.className='strip';
        strip.setAttribute('aria-hidden','true');
        for (const day of bucket.rows) {
          const mark=document.createElement('i');
          mark.className=coverage(day,draw);
          mark.title=`${day.day} ${label} · ${names[mark.className]} · ${L(day.used)} supplied`;
          strip.append(mark);
        }
        const count=document.createElement('strong');
        count.textContent=bucket.full+'/'+last;
        count.setAttribute('aria-label',bucket.full+' of '+last+' full evenings');
        row.append(title,strip,count);
        find('.rows').append(row);
      }
    }
    const example=stations.find(p=>p.result && bonus(p.result)>0);
    $('rescue').hidden=!!pending || !example;
    if (example && !pending) {
      const day=firstExtra(example.result,draw);
      $('first-extra').textContent='See '+day.day+' '+period(month);
      $('why').textContent=`At ${example.station.label}, one barrel supplies ${L(example.result.one.rows[day.day-1].used)} that evening. Two cover all ${L(draw)}.`;
      $('first-extra').onclick=()=>{
        stop();
        size='two';
        selectDay(day.day);
        plots[stations.indexOf(example)].scrollIntoView({block:'center'});
      };
    }
    $('play').disabled=$('garden-day').disabled=!stations.some(p=>p.result);
  }

  function select(n) {
    const tier=guessing()?'one':size;
    const date=n+' '+period(current.month);
    $('garden-day').value=n;
    $('garden-date').textContent=date;
    const summary=pairs.map(({station,result})=>{
      if (!result) return station.label+' unavailable';
      const row=result[tier].rows[n-1];
      return station.label+', '+rain(row.mm)+', '+L(row.used)+' used, '+L(row.left)+' left';
    });
    $('garden-day').setAttribute('aria-valuetext',[date,...summary].join('. '));
    $('show-one').setAttribute('aria-pressed',tier==='one');
    $('show-two').setAttribute('aria-pressed',tier==='two');
    const url=new URL(location.href);
    url.hash=new URLSearchParams({...current,edition,view:'garden',barrels:tier==='two'?2:1});
    $('garden-link').href=url.href;
    for (const [i, {result}] of pairs.entries()) {
      if (!result) continue;
      const plot=plots[i], bucket=result[tier], row=bucket.rows[n-1];
      const kind=coverage(row,current.draw);
      plot.dataset.flower=kind;
      plot.classList.toggle('rainy',row.mm>0);
      plot.classList.toggle('single',tier==='one');
      plot.querySelector('.today').textContent=`${rain(row.mm)} · ${L(row.used)} used · ${L(row.left)} left · ${L(row.spilled)} spilled`;
      for (const level of plot.querySelectorAll('.water-level')) level.style.transform=`scaleY(${row.left/bucket.capacity})`;
      for (const strip of plot.querySelectorAll('.strip')) {
        strip.querySelector('.now')?.classList.remove('now');
        strip.children[n-1].classList.add('now');
      }
    }
  }

  function stop() {
    clearInterval(timer);
    timer=null;
    paused=false;
    $('garden-board').classList.remove('playing');
    $('play').textContent='▶ Replay month';
  }
  $('play').onclick=()=>{
    if (timer) {
      stop();
      paused=true;
      $('play').textContent='▶ Resume';
      return;
    }
    if (!paused) selectDay(1);
    paused=false;
    $('play').textContent='Ⅱ Pause';
    $('garden-board').classList.add('playing');
    timer=setInterval(()=>{
      selectDay(current.day+1);
      if (current.day===+$('garden-day').max) stop();
    },game.frameMs);
  };
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stop()});
  $('garden-day').oninput=()=>{stop();selectDay(+$('garden-day').value)};
  for (const tier of ['one','two']) $('show-'+tier).onclick=()=>{
    size=tier;
    select(current.day);
  };
  // Day scrubber is the keyboard and touch equivalent of selecting a mark.
  for (const plot of plots) plot.addEventListener('click',e=>{
    const strip=e.target.closest('.strip');
    if (!strip) return;
    const {left,width}=strip.getBoundingClientRect();
    stop();
    selectDay(1+Math.floor((e.clientX-left)/width*strip.children.length));
  });

  function hand() {
    contest.revealed=false;
    update(contest.hands[contest.index],true);
    $('vote-A').focus({preventScroll:true});
    $('garden').scrollIntoView({block:'start'});
  }
  function begin() {
    contest={hands:deck(data),index:0,points:0,previous:{...current},previousSize:size};
    hand();
  }
  $('challenge').onclick=begin;
  $('leave').onclick=()=>{
    size=contest.previousSize;
    update(contest.previous);
    $('challenge').focus({preventScroll:true});
  };
  for (const choice of ['A','B','tie']) $('vote-'+choice).onclick=()=>{
    if (!guessing()) return;
    const right=winner(pairs[0].result,pairs[1].result);
    const correct=right===choice;
    if (correct) contest.points++;
    contest.revealed=true;
    size='two';
    const best=pairs[right==='B'?1:0].result;
    const rescue=firstExtra(best,current.draw);
    update({day:rescue?.day||current.day},true);
    const gains=pairs.map(p=>p.station.label+' +'+bonus(p.result)).join(', ');
    const last=contest.index+1===contest.hands.length;
    $('verdict').textContent=(correct?'You got it! ':'Here’s the result. ')+gains+' full days.'+
      (last?` Final score ${contest.points}/${contest.hands.length}.`:'');
    $('another').textContent=last?'Play again':'Next round';
    $('another').focus({preventScroll:true});
  };
  $('another').onclick=()=>{
    if (++contest.index===contest.hands.length) {
      contest.index=contest.points=0;
      contest.hands=deck(data);
    }
    hand();
  };
  function fromLink() {
    size=new URLSearchParams(location.hash.slice(1)).get('barrels')==='1'?'one':'two';
  }
  fromLink();
  return {render,select,stop,fromLink};
}
