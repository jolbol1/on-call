import { chapters } from './simulation.js'
import { icon } from './icons.js'

const $=s=>document.querySelector(s)
const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
const timestamp=t=>clock(t)+'.'+Math.floor(t*10)%10
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const state=e=>e.end!=null?'Resolved':e.ack!=null?'Acknowledged':'Ongoing'
const services={fan:'Cooling',cpu:'Compute',disk:'NVMe storage',psu:'Power',nic:'Networking',ram:'ECC memory',restart:'Cooling',rescue:'NVMe storage',route:'Networking',scan:'Compute',parity:'NVMe storage'}
const signals={
  restart:['Cooling bus offline','No fan heartbeat','Backup power is on. Land by the left reset switch, press it, and walk across the fan housings to restart the second bank.'],
  rescue:['Packets stranded','Replication stalled','Fly through the lit packets at their marked altitudes. Carry the recovered data to the green receiver and hold E to transmit while hovering.'],
  scan:['Sensor drift','Out of calibration','Hover over each amber sensor at the marked altitude. Hold E while stationary to scan it. Keep the probe in range until the ring closes.'],
  route:['Fiber link down','Signal lost','Fly to a patch terminal. Take the lead with E and carry it to the matching port. Plug it in with another press. Reconnect the blue and pink circuits.'],
  parity:['Parity mismatch','Array degraded','Land at the array and watch the order of the lights. Stand still on each pad in sequence. Press E to replay without losing your progress. Each pad reached from memory awards 75 bonus points. Hint walks to the next one for you.'],
  fan:['Fan stalled', '0 RPM', 'The second rotor is carrying the load. Fly within range and hold E to spray coolant.'],
  cpu:['Thermal limit exceeded','99 °C','Fly through the blue rings in order to charge the coolant tank. Spray the processor from just outside the flames.'],
  disk:['Drive failure','I/O timeout','The mirrored copy is serving traffic. Lower the claw over bay 04. Carry it to the service pad. Lift a new drive from the green pad and fly it back to the bay.'],
  psu:['Redundancy lost','AC input lost','The other supply is carrying the full load. Stand on the + or − plate to adjust supply A. Step off at 50% and keep both supplies within 44–56% for 1.5 seconds.'],
  nic:['Network card failure','Link down','Traffic has switched to the secondary interface. Land and pick up the loose cable. Walk it to the green socket. The other ports can shock you.'],
  ram:['ECC error threshold','Uncorrectable error','The controller has isolated a memory bank. Land on the bank, secure the clips at each end, then jump onto the center pad to seat the DIMM.']
}
function incidentData(j){
  const [event,value,help]=signals[j.type]
  const title=j.fire?j.part+' on fire':event
  const reason=j.fire?j.type==='fan'?'Fan stalled at 0 RPM · 96 °C':'Thermal limit exceeded · '+(j.type==='cpu'?value:'94 °C'):j.part+' · '+value
  return {title,reason,service:services[j.type],help:j.fire&&!['fan','cpu'].includes(j.type)?'Fly within range and spray coolant until the flames go out.':help}
}
const dot=(ok=true)=>'<span class="circle '+(ok?'ok':'fault')+'">'+icon(ok?'check':'warn',13)+'</span>'

function metrics(records){
  // Only completed actions contribute. Acknowledgment at t=0 is valid.
  const average=field=>{
    const samples=records.filter(r=>r[field]!=null)
    if(!samples.length)return '—'
    const seconds=samples.reduce((sum,r)=>sum+r[field]-r.start,0)/samples.length
    return seconds.toFixed(1)+' s'
  }
  return '<dl class="shift-metrics">'+
    '<div><dt>Resolved</dt><dd>'+records.filter(r=>r.end!=null).length+' / '+records.length+'</dd><small>Shift incidents</small></div>'+
    '<div><dt>MTTA</dt><dd id="mtta">'+average('ack')+'</dd><small>Mean time to acknowledge</small></div>'+
    '<div><dt>MTTR</dt><dd id="mttr">'+average('end')+'</dd><small>Mean time to resolve</small></div></dl>'
}

const signalsLog={
  packet:['info','Telemetry','Blue packet collected'],
  hit:['error','Protection','Power surge hit'],
  crash:['error','Flight','Collision with hardware'],
  shock:['error','Protection','Electric shock'],
  heat:['error','Protection','Heat damage'],
  surge:['warn','Power','Power surge detected'],
  launch:['info','Flight','Returning to ship'],
  landing:['info','Flight','Landing initiated'],
  arrive:['info','Repair','Engineer on deck'],
  winch:['info','Repair','Claw deployed'],
  won:['info','On-call','Shift complete'],
  lost:['error','On-call','Shift failed']
}

function fieldsFor(row,unlocked){
  const fields=[['Source',row.source],['Component',row.part]]
  if(unlocked>=1)fields.push(['System health',row.health+'%'],[row.flying?'Hull integrity':'Suit integrity',row.hull+'%'])
  if(unlocked>=2)fields.push(['Position (x, z)',row.position],['Altitude',row.altitude+' mm'])
  if(unlocked>=3)fields.push(['Mode',row.flying?'Flight':'On foot'],['Operation',row.operation],['Score',row.score+' pts'])
  return fields
}

// This log belongs only to the current playthrough. Nothing is sent to an API.
export function incidentConsole({current,suspend,release,acknowledged,navigate}){
  let records=[],tab='status',latest=-1
  const entries=[]
  let query='',level='',source=''
  const dialog=$('#console')
  const card=$('#incident')
  const logsTab=document.createElement('button')
  logsTab.id='logsTab'
  logsTab.textContent='Logs'
  $('#closePanel').before(logsTab)
  const shield='<span class="shield">'+icon('shield',20)+'</span>'
  $('#detail .shield').innerHTML=icon('shield',19)
  $('#detail .chevron').innerHTML=icon('chevron',16)
  $('#closePanel').innerHTML=icon('close',18)
  $('#navigate').innerHTML=icon('route',14)+' Navigate'
  const active=()=>records.at(-1)
  // Snapshot on an event, never on a render frame. Unlocks reveal the
  // original readings, even if the player has since moved or taken damage.
  function append(severity,origin,message){
    const game=current(),r=active()
    if(!r)return
    const p=game.player
    entries.push({
      time:game.time,level:severity,source:origin,message,part:r.job.part,incident:records.length-1,
      health:Math.ceil(game.integrity),hull:Math.ceil(game.hull),flying:game.flying,
      position:Math.round(p.x*35)+', '+Math.round(p.z*35)+' mm',altitude:Math.round(p.y*35),
      operation:r.end!=null?'Resolved':game.cargo?.phase??game.relay?.prompt??(game.field?.active?game.field.prompt:game.spraying?'Cooling':game.gate?'Coolant route':state(r)),
      score:game.score
    })
  }
  function telemetry(type){
    const spec=signalsLog[type]
    if(!Array.isArray(spec))return
    const [severity,origin,message]=spec
    append(severity,origin,message+(type==='packet'?' · '+current().collected+' / '+current().packets.length:''))
  }
  function begin(){
    const game=current()
    if(!game.job||game.job===active()?.job)return
    const job=game.job
    const data=incidentData(job)
    if(game.index===0){
      const [chapter,brief]=chapters[game.level]
      if(game.paired){
        data.title=job.type==='fan'?'Two fans on fire':'Both supplies on fire'
        data.reason=game.job.part+' + '+game.spread.part
      }
      if(game.level===7){
        data.title='Backup power offline'
        data.reason='Six unresponsive probes'
      }
      data.help='<strong>'+chapter+'</strong> · '+brief+' '+data.help
    }
    records.push({job,...data,start:game.time,ack:null,end:null,events:[]})
    if(game.index===0)append('info','On-call',chapters[game.level].join(' · '))
    append('error',active().service,active().title+' · '+active().reason)
    append('info','On-call','Incident assigned to you')
    latest=-1
    renderCard()
    card.animate([{transform:'translateY(-8px)',opacity:.45},{transform:'translateY(0)',opacity:1}],{duration:230,easing:'ease-out'})
  }
  function renderCard(){
    const e=active()
    const status=state(e)
    card.dataset.state=status.toLowerCase()
    $('#mission').textContent=e.title
    $('#part').textContent=e.reason
    $('#state').textContent=status
    $('#ack').hidden=status!=='Ongoing'
    $('#navigate').hidden=status!=='Acknowledged'
    $('#statusLink').classList.toggle('healthy',status==='Resolved')
    $('#statusLink').setAttribute('aria-label',status==='Resolved'?'Status page, all services online':'Status page, degraded performance')
    updateAge()
  }
  function updateAge(){
    const e=active()
    $('#age').textContent=' · '+clock((e.end??current().time)-e.start)
  }
  function acknowledge(){
    const e=active(),game=current()
    if(state(e)!=='Ongoing'||game.mode==='lost')return
    e.ack=game.time
    game.score+=100
    append('info','On-call','Acknowledged '+e.job.part)
    renderCard()
    acknowledged()
    if(dialog.open)show('incident')
  }
  function statusScreen(){
    const game=current()
    const live=active().end==null
    const lost=game.mode==='lost'
    const status=lost?'Major outage':live?'Degraded performance':'Operational'
    const timeline=records.map((e,i)=>'<button class="row" data-index="'+i+'" data-state="'+state(e).toLowerCase()+'">'+shield+
        '<span><b>'+e.title+'</b><small>'+e.reason+'</small></span><span class="time">'+clock(e.start)+'</span></button>').reverse().join('')
    const rows=[...new Set(Object.values(services))].map(name=>{
      const affected=records.filter(r=>r.service===name)
      const fault=lost||live&&active().service===name
      const duration=Math.max(1,Math.ceil(game.time))
      const left=Math.max(0,duration-90)
      const bars=Array.from({length:90},(_,i)=>{
        const t=left+(i+.5)*(duration-left)/90
        const down=affected.some(r=>t>=r.start&&t<(r.end??duration))
        const value=down?'Degraded':t<0?'Before shift':'Operational'
        return '<i class="'+(down?'bad':'')+'" title="'+(t<0?value:clock(t)+' · '+value)+'"></i>'
      }).join('')
      return '<div class="service"><div>'+dot(!fault)+name+'<small class="'+(fault?'degraded':'')+'">'+(fault?status:'Operational')+'</small></div>'+
        '<div class="bars">'+bars+'</div><div class="scale"><span>'+clock(left)+'</span><span>Now</span></div></div>'
    }).join('')
    return '<div class="overview">'+dot(!live)+'<h2>'+(lost?'Server offline':live?'Some services are degraded':'All services are online')+'</h2>'+
      '<p>On Call · Shift 0'+(game.level+1)+' · Updated at '+clock(game.time)+'</p></div>'+
      '<details class="services" open><summary>Better Stack Cloud <span>'+dot(!live)+status+'</span></summary>'+rows+'</details>'+
      '<h3>Incident history</h3>'+metrics(records)+'<div class="history">'+timeline+'</div>'
  }
  function incidentScreen(i){
    const game=current()
    const e=records[i]??active()
    const status=state(e)
    const monitor='On Call / '+e.job.part
    const feedback=e.end==null&&!['lost','won'].includes(game.mode)?'<button class="'+(status==='Ongoing'?'ack':'')+'" data-command="'+(status==='Ongoing'?'ack':'navigate')+'">'+(status==='Ongoing'?'Acknowledge':'Navigate')+'</button>':''
    const log=[[e.start,'Incident started.'],[e.start,'Notified you, the on-call engineer.']]
    if(e.ack!=null)log.push([e.ack,'You acknowledged the incident.'])
    log.push(...e.events)
    if(e.end!=null)log.push([e.end,e.job.fire?'Fire extinguished. Temperature normal.':'Repair complete. Monitor recovered.'])
    return '<div class="incident-title" data-state="'+status.toLowerCase()+'">'+shield+'<div><h2>'+e.title+'</h2><span>'+status+'</span> · '+clock(e.start)+'</div>'+feedback+'</div>'+
      '<div class="case"><div>Monitor <strong>'+monitor+'</strong></div><div>On-call <strong>You</strong></div><div>Team <strong>Cloud Test</strong></div><div>Cause <code>'+e.reason+'</code></div></div>'+
      '<h3>Runbook</h3><p>'+e.help+'</p><h3>Incident timeline</h3><ol>'+log.sort((a,b)=>a[0]-b[0]).map(([t,line])=>'<li><time>'+clock(t)+'</time>'+escapeText(line)+'</li>').join('')+'</ol>'+
      '<h3>Shift metrics</h3>'+metrics(records)+
      (records.length>1?'<h3>Shift incidents</h3><div class="history">'+records.map((r,n)=>'<button data-index="'+n+'" class="row" data-state="'+state(r).toLowerCase()+'">'+shield+'<b>'+r.title+'</b><span class="time">'+clock((r.end??game.time)-r.start)+'</span></button>').reverse().join('')+'</div>':'')
  }
  function logsScreen(){
    const game=current()
    const unlock=[
      'Collect a blue packet to reveal health readings.',
      'Health unlocked. Collect another packet for position.',
      'Position unlocked. Collect another packet for operations.',
      'Health, position and operations unlocked.'
    ][Math.min(3,game.collected)]
    const sources=[...new Set(entries.map(e=>e.source))].sort()
    const options=items=>items.map(item=>'<option>'+item+'</option>').join('')
    $('#screen').innerHTML='<div class="log-title"><h2>Logs</h2><span>On Call · Shift 0'+(game.level+1)+'</span></div>'+
      metrics(records)+'<div class="log-unlock">'+icon('cube',17)+'<span>'+unlock+'</span></div>'+
      '<div class="log-tools">'+
        '<input id="logSearch" type="search" aria-label="Search logs" placeholder="Search logs" autocomplete="off" spellcheck="false">'+
        '<select id="logLevel" aria-label="Log level"><option value="">All levels</option>'+options(['error','warn','info'])+'</select>'+
        '<select id="logSource" aria-label="Log source"><option value="">All sources</option>'+options(sources)+'</select>'+
      '</div><div class="log-meta"><span id="logCount" role="status"></span><button id="logReset">Clear filters</button></div>'+
      '<div id="logStream" aria-label="Shift events"></div>'
    const search=$('#logSearch'),levels=$('#logLevel'),origins=$('#logSource')
    search.value=query
    levels.value=level
    origins.value=source
    search.oninput=levels.onchange=origins.onchange=renderLogs
    $('#logReset').onclick=()=>{
      search.value=levels.value=origins.value=''
      renderLogs()
      search.focus({preventScroll:true})
    }
    renderLogs()
  }
  function renderLogs(){
    query=$('#logSearch').value
    level=$('#logLevel').value
    source=$('#logSource').value
    const words=query.trim().toLowerCase().split(/\s+/)
    const unlocked=current().collected
    const rows=[]
    for(let i=entries.length-1;i>=0;i--){
      const row=entries[i]
      if(level&&row.level!==level||source&&row.source!==source)continue
      const time=timestamp(row.time)
      const fields=fieldsFor(row,unlocked)
      const text=[time,row.level,row.message,...fields.flat()].join(' ').toLowerCase()
      if(!words.every(word=>text.includes(word)))continue
      rows.push('<details class="log-line" data-level="'+row.level+'"><summary>'+
        '<time>'+time+'</time><span class="log-level">'+row.level+'</span>'+
        '<span class="log-text">'+escapeText(row.message)+'</span>'+icon('chevron',14)+'</summary>'+
        '<div class="log-fields"><dl>'+fields.map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+escapeText(value)+'</dd></div>').join('')+
        '</dl><button data-index="'+row.incident+'">View incident '+icon('chevron',13)+'</button></div></details>')
    }
    $('#logCount').textContent=rows.length+' of '+entries.length+' events · Newest first'
    $('#logReset').hidden=!(query||level||source)
    $('#logStream').innerHTML=rows.join('')||'<p class="log-empty">No matching events. Try another search or clear the filters.</p>'
  }
  function show(name,index){
    if(!dialog.open){
      suspend()
      dialog.showModal()
    }
    tab=name
    for(const id of ['incident','status','logs']){
      const button=$('#'+id+'Tab')
      button.classList.toggle('selected',tab===id)
      button.setAttribute('aria-pressed',String(tab===id))
    }
    $('#screen').dataset.view=tab
    if(tab==='logs')logsScreen()
    else $('#screen').innerHTML=tab==='status'?statusScreen():incidentScreen(index)
    $('#screen').scrollTop=0
    $('#closePanel').focus({preventScroll:true})
  }
  $('#screen').onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.index!=null)show('incident',Number(b.dataset.index))
    if(b.dataset.command==='ack')acknowledge()
    if(b.dataset.command==='navigate'){
      close()
      navigate()
    }
  }
  function close(){
    if(dialog.open){dialog.close();release()}
  }
  $('#ack').onclick=()=>{acknowledge();$('#ack').blur()}
  $('#navigate').onclick=()=>{navigate();$('#navigate').blur()}
  $('#detail').onclick=()=>show('incident')
  $('#statusLink').onclick=()=>show('status')
  $('#closePanel').onclick=close
  $('#incidentTab').onclick=()=>show('incident')
  $('#statusTab').onclick=()=>show('status')
  logsTab.onclick=()=>show('logs')
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onclick=e=>{if(e.target===dialog)close()}
  return {
    reset(){records=[];entries.length=0;query=level=source='';begin()},
    tick(){
      const g=current()
      if(!g.grace&&g.job&&g.job!==active().job){begin();return true}
      if(Math.floor(g.time)!==latest){latest=Math.floor(g.time);updateAge()}
    },
    log(message){
      if(!message)return
      active().events.push([current().time,message])
      append(message.startsWith('Fire spread')?'error':'info',active().service,message)
    },
    fixed(){
      const e=active()
      e.end=current().time
      append('info',e.service,e.job.part+' restored')
      renderCard()
    },
    open:()=>dialog.open,show,close,acknowledge,telemetry
  }
}
