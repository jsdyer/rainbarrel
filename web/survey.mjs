const $ = id => document.getElementById('survey-' + id)
const node = (tag, text, css) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (css) el.className = css
  return el
}
const params = new URLSearchParams(location.search)
function link(state) {
  const url = new URL(location.href)
  url.search = new URLSearchParams(state)
  url.hash = 'survey'
  $('link').href = url.href
}

const read = row => !row ? '—' : row.value==null ? 'Unavailable (F)' : row.value+'%'+(row.flag?' '+row.flag:'')
const short = place => place.split(',')[0]
const svgNS='http://www.w3.org/2000/svg'
function draw(id,value) {
  const board=document.createElementNS(svgNS,'svg')
  board.setAttribute('viewBox','0 0 340 310')
  for (let i=0;i<100;i++) {
    const home=document.createElementNS(svgNS,'use')
    home.setAttribute('href',i<value?'#survey-wet':'#survey-dry')
    home.setAttribute('x',i%10*34)
    home.setAttribute('y',Math.floor(i/10)*31)
    home.setAttribute('width',32)
    home.setAttribute('height',28)
    board.append(home)
  }
  $(id).replaceChildren(board)
}
function start({rows,defaults}) {
  const places=[...new Set(rows.map(r=>r.place))].sort((a,b)=>a.localeCompare(b))
  const years=[...new Set(rows.map(r=>r.year))].sort((a,b)=>a-b)
  $('year').replaceChildren(...years.slice().reverse().map(y=>new Option(y,y)))
  if (years.includes(+params.get('surveyYear'))) $('year').value=params.get('surveyYear')
  const sides=['a','b']
  const find=(s,y=+$('year').value)=>rows.find(r=>r.year===y && r.place===$(s).value)
  for (const s of sides) {
    $(s).replaceChildren(...places.map(p=>new Option(p,p)))
    const requested=params.get('area'+s)
    const value = places.includes(requested) ? requested : defaults[s==='a'?'first':'second']
    if (places.includes(value)) $(s).value=value
  }
  function choices() {
    const ids = sides.map(s=>defaults.stations[$(s).value])
    const available = [...document.getElementById('a').options]
    const matched=ids.map(id=>available.find(o=>o.value===id))
    const both=matched.every(Boolean) && ids[0]!==ids[1]
    $('nearby').textContent=both ?
      'Use '+matched.map(o=>o.text).join(' and ')+' for your selected month and roof settings. Station rainfall and household survey years differ.' :
      'Choose stations in the roof simulator. This pair has no matching station shortcut.'
    $('replay').textContent=both?'Try both nearby stations ↑':'Open the roof simulator ↑'
    $('replay').onclick=()=>{
      if (both) sides.forEach((s,i)=>{
        const station=document.getElementById(s)
        station.value=ids[i]
        station.dispatchEvent(new Event('change'))
      })
      document.getElementById('month').focus({preventScroll:true})
      document.getElementById('question').scrollIntoView()
    }
  }
  function render(shown=false,vote='') {
    const y=+$('year').value
    const [a,b]=sides.map(s=>find(s))
    const valid=a?.value!=null && b?.value!=null && a.place!==b.place
    const gap=valid?Math.abs(a.value-b.value):null
    const answer=valid?(gap ? (a.value>b.value?'a':'b') : 'tie'):''
    const result=vote?(vote===answer?'You got it! ':'Here’s the result. '):''
    const message=!valid ? ($('a').value===$('b').value?'Choose two different places to play.':'At least one estimate is unavailable. Choose another area or year.') :
      !shown?'Who had the higher share in '+y+'?':
      gap?result+short($(answer).value)+' led by '+gap+' percentage point'+(gap===1?'':'s')+' in '+y+'.':
      result+'The two published percentages were equal in '+y+'.'
    $('answer').textContent=message
    for (const key of ['a','b','tie']) {
      $('vote-'+key).disabled=!valid
      $('vote-'+key).setAttribute('aria-pressed',String(vote===key))
    }
    for (const s of sides) {
      const place=$(s).value, row=find(s)
      const hide=!shown && valid
      $('label-'+s).textContent=s.toUpperCase()+' · '+short(place)+' · '+(hide?'?':read(row))
      if (hide || row?.value!=null) draw('homes-'+s,hide?0:row.value)
      else $('homes-'+s).replaceChildren(node('p',row?'Estimate too unreliable to publish.':'No record this year.'))
    }
    $('details').hidden=!shown && valid
    $('proof').textContent=sides.map(s=>{
      const r=find(s)
      return $(s).value+' · '+(r?r.vector+' · row '+r.row+' · '+read(r):'no row')
    }).join(' / ')
    $('trend').replaceChildren(...years.map(year=>{
      const button=node('button',year)
      for (const s of sides) button.append(node('span',s.toUpperCase()+' · '+read(find(s,year))))
      button.setAttribute('aria-pressed',String(y===year))
      button.onclick=()=>{
        $('year').value=year
        render(true)
        $('trend').querySelector('[aria-pressed=true]').focus({preventScroll:true})
      }
      return button
    }))
    choices()
    link({surveyYear:y,areaa:$('a').value,areab:$('b').value,...(shown?{reveal:1}:{})})
  }
  for (const key of ['a','b','tie']) $('vote-'+key).onclick=()=>render(true,key)
  for (const key of ['a','b','year']) $(key).onchange=()=>render()
  $('show').onclick=()=>render(true)
  render(params.get('reveal')==='1')
  const calc=document.getElementById('calc')
  if (calc.hidden) {
    const ready=new MutationObserver(()=>{choices();ready.disconnect()})
    ready.observe(calc,{attributes:true,attributeFilter:['hidden']})
  }
}

fetch(new URL('./survey-2026-12-24.json', import.meta.url))
  .then(response => {
    if (!response.ok) throw Error('Could not load capture')
    return response.json()
  })
  .then(start)
  .catch(() => {
    $('error').hidden = false
    $('error').textContent = 'This capture could not load. Try reloading or open the publisher’s source below.'
  })
