import { incidentConsole } from './incident.js'
import { stage } from './stage.js'
import { Shift,shifts,chapters,distance,clamp } from './simulation.js'
import { controls } from './input.js'
import { icon } from './icons.js'
import { synthesizer } from './sound.js'

const $=sel=>document.querySelector(sel)
const audio=synthesizer()
const set=(sel,value)=>{const el=$(sel);if(el.textContent!==String(value))el.textContent=value}
const settings={hullIcon:'fly',riskIcon:'clock',map:'map',boardBtn:'land',diveBtn:'jump',pause:'pause',pulse:'pulse',cubeIcon:'cube',starIcon:'star',mouse:'mouse',serverIcon:'server',repairBtn:'wrench',jumpBtn:'jump'}
for(const [key,name] of Object.entries(settings))$('#'+key).innerHTML=icon(name,key.endsWith('Btn')?25:18)

let world
try {
  world=stage($('#stage'))
} catch(error) {
  $('#loading').textContent='Could not start the 3D view. Enable WebGL 2 and reload.'
  throw error
}
let game,paused=false,elapsed=0,last=0,messageUntil=0,tickBuffer=0
let frames=0,windowStart=0,slow=0,fast=0,workTick=0
const hsKey='server-walk:best'
const checkpointKey='server-walk:checkpoint'
const availableKey='server-walk:unlocked'
const readValue=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
let totalTime=0,runStart=0,checkpointSaved=true
function saveCheckpoint(level,score,seconds){
  checkpointSaved=save(checkpointKey,{level,score,seconds,runStart:level?runStart:0})
  save(availableKey,Math.max(level,Number(readValue(availableKey,0))||0))
}
function restoreCheckpoint(){
  const saved=readValue(checkpointKey)
  if(!Number.isInteger(saved?.level)||!shifts[saved.level]||!Number.isSafeInteger(saved.score)||saved.score<0)return start()
  totalTime=Number.isFinite(saved.seconds)?saved.seconds:0
  runStart=Number.isInteger(saved.runStart)&&saved.runStart>=0&&saved.runStart<=saved.level?saved.runStart:saved.level
  start(saved.level,saved.score)
  if(saved.level)toast('Shift 0'+(saved.level+1)+' · '+chapters[saved.level][0],3.5)
}
const overlay=$('#overlay')
const mobile=matchMedia('(pointer:coarse)')
const readable=val=>val.toLocaleString('en-US')
const isActive=()=>game&&!paused&&['ready','running'].includes(game.mode)
const rating=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
function muteButton(){
  $('#audio').innerHTML=icon(audio.enabled()?'sound':'muted',19)
  $('#audio').setAttribute('aria-label',audio.enabled()?'Mute sound':'Enable sound')
}
function mute(){
  audio.toggle()
  muteButton()
}
function syncFullscreen(){
  $('#full').innerHTML=icon(document.fullscreenElement?'exit':'full',19)
  $('#full').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Enter full screen')
}
async function fullscreen() {
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{toast('Full screen is unavailable in this window.')}
}
function toast(text,t=1.89) {
  set('#message',text)
  messageUntil=elapsed+t
  $('#message').hidden=false
}
function pop(pos,text,color) {
  const point=world.project(pos.x,pos.y+1.47,pos.z)
  const el=document.createElement('span')
  el.className='reward'
  el.textContent=text
  Object.assign(el.style,{top:point.y+'px',left:point.x+'px',color})
  $('#game').append(el)
  el.addEventListener('animationend',()=>el.remove())
}
function updateObjective(){
  const job=game.job
  set('#shift','Shift 0'+(game.level+1))
  set('#chapter',chapters[game.level][0])
  set('#count','Incident '+Math.min(game.index+1,game.jobs.length)+' of '+game.jobs.length)
  set('#verbFix',game.relay?({route:'Patch',scan:'Scan',rescue:'Transmit'})[job.type]:game.gate?'Coolant':game.cargo?'Claw':job?.fire?'Spray':'Repair')
  $('#repairBtn').innerHTML=icon(job?.fire?'water':'wrench',25)
  $('#repairBtn').setAttribute('aria-label',job?.fire?'Hold to spray coolant':game.cargo?'Operate claw':'Repair component')
  $('#taskIcon').innerHTML=icon(game.gate?'water':({restart:'fan',parity:'disk',rescue:'cube',route:'nic',scan:'pulse'})[job?.type]??job?.type??'server',16)
  beaconContent(job)

}
function beaconContent(job) {
  $('#beacon').innerHTML='<span>'+icon(game.gate?'water':job?.fire?'flame':'wrench',19)+'</span>'
}
function notify(event,pos) {
  incidents.telemetry?.(event)
  if(event!=='fixed'||game.job)audio.play(event)
  switch(event){
    case 'arrive':
      input.clear()
      world.deck(game)
      break
    case 'relay':
      world.fx.burst(pos.point,0x65e7ff,18,1.38)
      incidents.log(pos.message+'.')
      toast(pos.message,1.33)
      break
    case 'parity':
      incidents.log(pos+'.')
      toast(pos,1.63)
      break
    case 'field':{
      const note=pos.type==='restart'?['','First bank online','Cooling restored'][pos.phase]:pos.type==='nic'?['','Cable recovered','Link reconnected'][pos.phase]:['','Front clip locked','Rear clip locked','DIMM seated'][pos.phase]
      incidents.log(note+'.')
      world.fx.burst(game.player,0x65e7ff,11,1.14)
      toast(note,1.15)
      break
    }
    case 'contained':
      incidents.log(game.job.part+' cooled. Secondary fire still active.')
      toast('First fire out · Cool '+pos.part,2.3)
      break
    case 'spread':
      incidents.log('Fire spread to '+pos.part+'.')
      toast('Fire spread to '+pos.part+' · System −8%',3)
      break
    case 'locked':
      toast('Finish the lift before landing.')
      break
    case 'cargo':
      incidents.log({deliver:'Drive 04 removed. Mirror serving reads.',pickup:'Failed drive delivered to the service pad.',install:'Replacement drive collected.'}[pos.phase])
      toast(pos.phase==='deliver'?'Drive secured · Fly to the service pad':pos.phase==='install'?'Spare secured · Return to bay 04':'Drive unloaded',1.58)
      break
    case 'gate':
      world.fx.burst(pos,0x4dedff,24,3.24)
      incidents.log('Coolant ring '+game.gateIndex+' of '+game.route.length+' cleared.')
      toast(game.gate?'Coolant '+game.gateIndex+' / '+game.route.length+(game.assisted?'  +100':'  +200'):'Coolant charged · Cool the CPU',1.53)
      updateObjective()
      break
    case 'land':
      world.bot.land()
      world.fx.burst(pos,0xbcdfff,8,1.8)
      break
    case 'boost':world.fx.burst(pos,0x53dfff,19,3.3);break
    case 'packet':
      world.fx.burst(pos,0x5fefff,21,3.7)
      pop(pos,'+100','#75edff')
      break
    case 'fixed':
      world.fx.burst(pos,0x72ffc4,65,5.58)
      incidents.fixed()
      toast(pos.part+' restored  +'+(400+game.streak*100)+' pts',1.3)
      break
    case 'surge':
      toast(game.flying?'Power surge! Climb above 92 mm.':'Power surge! Jump over the red line.',2.56)
      break
    case 'shock':
      toast('Electric shock  −20% · Avoid live contacts',1.9)
      world.fx.burst(pos,0xaaadff,18,2.91)
      break
    case 'crash':
      world.fx.burst(pos,0xffae4c,14,2.48)
      toast(mobile.matches?'Impact −8% · Climb with ↑':'Impact −8% · Space to climb',1.63)
      break
    case 'bump':
      world.fx.burst(pos,0xffdc92,5,1.13)
      break
    case 'heat':toast('Heat damage  −14% · Back away',1.64);break
    case 'hit':
      world.fx.burst(pos,0xff553c,29,5)
      $('#game').animate([{boxShadow:'inset 0 0 120px #ff382554'},{boxShadow:'none'}],{duration:470})
      toast('Surge hit  −17%',1.46)
      break
    case 'won':case 'lost':
      save(hsKey,Math.max(game.score,Number(readValue(hsKey,0))))
      if(event==='won'){
        const next=game.level+1
        if(next<shifts.length)saveCheckpoint(next,game.score,totalTime+game.time)
        else saveCheckpoint(0,0,0)
      }
      dialog()
  }
}
function dialog(){
  input.release()
  input.clear()
  audio.tick(null)
  const won=game.mode==='won', lost=game.mode==='lost', complete=won&&game.level===shifts.length-1
  set('#label','On Call · Shift 0'+(game.level+1)+' / 0'+shifts.length+' · '+chapters[game.level][0])
  set('#heading',complete?'All systems online':won?'Shift complete':lost?game.hull?'Server offline':'Rescue team offline':'Shift paused')
  $('#summary').innerHTML='<span>'+rating(game.time)+'</span><span>'+game.collected+' / 12 packets</span><span>'+readable(game.score)+' pts</span>'
  const help=mobile.matches
    ?'Fly with the stick and arrows. Tap the marker to approach. Hold the droplet to spray or tap the wrench to use a tool.'
    :'Fly with WASD or the arrow keys. Space climbs and Shift descends. Press F to land or call your ship. On foot, Space jumps and a second press boosts.'
  const next=chapters[game.level+1]
  const tip=mobile.matches?'Drag to orbit and tap the map to see the whole server.':'Click to look around in flight, or press L. Esc releases the cursor. Q acknowledges an incident. You can also drag to orbit and scroll to zoom. M opens the map. R aims the camera. N steers toward the marker.'
  $('#info').innerHTML=won
    ?'<p>'+(complete?(runStart?'':'All ')+shifts.slice(runStart).flat().length+' incidents resolved in '+rating(totalTime+game.time)+'.':'<strong>Up next · '+next[0]+'</strong><br>'+next[1])+'</p><p>'+(complete?'Best score &nbsp; '+readable(Number(readValue(hsKey,0)))+' pts':(checkpointSaved?'Checkpoint saved on this device':'Storage unavailable · Keep this tab open'))+'</p>'
    :lost?'<p>'+(game.hull?'System health ran out. Put out fires before they spread.':'Electrical faults, heat and surges depleted your protection.')+' Blue packets restore 20% armor and 5% system health.</p>'
    :'<p>'+help+'</p><p>Navigate steers toward a marker. Control altitude yourself to clear the hardware. Hold E to spray coolant or tap E to use a tool. Blue packets repair your hull and the server. Climb over red surges and avoid sparking contacts. Flying through a coolant ring by hand doubles its points.</p><p>'+tip+'</p>'
  set('#resume',complete?'Play again':won?'Start next shift':lost?'Retry shift':'Resume')
  const unlocked=Math.min(shifts.length-1,Math.max(game.level,Number(readValue(availableKey,0))||0))
  $('#missions').hidden=lost||won||!unlocked
  if(!$('#missions').hidden){
    $('#missionPick').innerHTML=chapters.slice(0,unlocked+1).map(([name],i)=>'<option value="'+i+'">0'+(i+1)+' · '+name+'</option>').join('')
    $('#missionPick').value=game.level
  }
  $('#restart').hidden=lost||won
  $('#report').hidden=!lost&&!won
  overlay.hidden=false
  $('#resume').focus({preventScroll:true})
}
function pause(){
  if(paused){resume();return}
  if(!isActive())return
  paused=true
  audio.tick(null)
  dialog()
}
function resume() {
  if(game.mode==='won'){
    if(game.level===shifts.length-1){totalTime=runStart=0;start()}
    else {totalTime+=game.time;start(game.level+1,game.score)}
  } else if(game.mode==='lost')restart()
  else {
    paused=false
    overlay.hidden=true
    $('#resume').blur()
  }
  last=0
  windowStart=0
  audio.unlock()
  audio.play('tap')
}
function start(level=0,score=0){
  game=new Shift(level,score,notify,world.terrain)
  tickBuffer=0
  input.clear()
  world.reset()
  if(level)world.face(game)
  paused=false
  messageUntil=0
  $('#message').hidden=true
  overlay.hidden=true
  incidents.reset()
  updateObjective()
}
function restart(){start(game.level,game.previous)}

const input=controls(world,{active:isActive,unlock:audio.unlock,pause,fullscreen,mute,
  jump:()=>game.jump(),job:()=>game.target,game:()=>game,status:()=>incidents.show('status'),
  board:()=>{if(isActive()){world.overview(false);game.board()}},
  ack:()=>{audio.unlock();incidents.acknowledge()},
  look:(locked,error)=>{
    set('#lookMode',locked?'Esc to release':game.flying?'Click to look':'Drag to look')
    if(error)toast('Mouse look unavailable · Drag to orbit')
    else if(locked)toast('Click to use tool · Q to acknowledge · Esc to release',2.7)
  },
  aim:()=>world.face(game)})
const incidents=incidentConsole({
  current:()=>game,
  suspend(){paused=true;input.release();input.clear();audio.tick(null)},
  release(){paused=false;last=windowStart=0;document.activeElement?.blur()},
  acknowledged(){audio.unlock();audio.play('tap');toast('Acknowledged  +100 pts',1.1)},
  navigate:input.navigate
})
$('#map').onclick=()=>{world.overview();$('#map').blur()}
$('#audio').onclick=mute
$('#pause').onclick=pause
$('#task').onclick=()=>{input.navigate();$('#task').blur()}
$('#report').onclick=()=>incidents.show('status')
$('#resume').onclick=resume
$('#restart').onclick=restart
$('#replay').onclick=()=>{
  const level=Number($('#missionPick').value)
  if(level===game.level)return restart()
  totalTime=0
  runStart=level
  saveCheckpoint(level,0,0)
  start(level)
}
$('#full').onclick=fullscreen
if(!document.fullscreenEnabled)$('#full').hidden=true
document.addEventListener('fullscreenchange',syncFullscreen)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&isActive()&&game.mode==='running')pause()
  last=windowStart=0
})
window.addEventListener('blur',()=>{if(isActive()&&game.mode==='running')pause()})
document.addEventListener('keydown',event=>{
  if(!overlay.hidden&&!incidents.open()&&event.key==='Tab'){
    event.preventDefault()
    const options=[...overlay.querySelectorAll('button,select')].filter(el=>el.offsetParent)
    const i=options.indexOf(document.activeElement)
    options[(i+(event.shiftKey?-1:1)+options.length)%options.length].focus()
  }
})
muteButton()
syncFullscreen()
restoreCheckpoint()

const beacon=$('#beacon'),hint=$('#hint'),arrow=$('#player'),edge=$('#edge')
const move=(el,{x,y},rotation=0)=>el.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) rotate('+rotation+'deg)'
function hud(){
  const p=game.player,j=game.target
  const health=Math.ceil(game.integrity)
  const hull=Math.ceil(game.hull)
  set('#hullValue',hull+'%')
  set('#hullName',game.flying?'Hull integrity':'Suit integrity')
  $('#hullGauge div').style.width=hull+'%'
  $('#status').style.setProperty('--armor',hull>40?'#6dceff':'#ff857a')
  $('#game').classList.toggle('hurt',game.recovery>1.25)
  const f=game.field
  const threat=game.job?.fire&&!game.spread&&!game.grace
  const loading=f?.active&&f.type==='psu'
  const warning=game.arcWarning
  const steer=game.clearance
  const guide=steer+(steer?(steer.startsWith('Climb')?(mobile.matches?' ↑':' · Space'):(mobile.matches?' ↓':' · Shift')):'')
  set('#pilotText',guide)
  $('#pilot').hidden=!steer
  const risk=loading?'A '+Math.round(f.load)+'%  /  B '+Math.round(100-f.load)+'%  ·  '+(f.hold>0?(1.5-f.hold).toFixed(1)+'s':'44–56%'):
    warning?(warning.phase==='live'?'Live contacts · Keep clear':'Contacts charging'):
    threat?'Fire spreads in '+game.spreadIn+' s':''
  $('#risk').hidden=!risk
  if(risk){
    set('#riskText',risk)
    $('#risk').classList.toggle('critical',!loading&&(!!warning||game.spreadIn<7))
    $('#risk').classList.toggle('balanced',!!loading&&f.hold>0)
  }
  set('#hp',health+'%')
  $('#gauge div').style.width=health+'%'
  $('#status').style.setProperty('--hp',health>50?'var(--green)':health>23?'#ffba5f':'#ff7878')
  set('#points',readable(game.score))
  set('#packets',game.collected)
  if(messageUntil<elapsed)$('#message').hidden=true
  if(incidents.tick())updateObjective()
  set('#action',game.instruction)
  const memory=f?.active&&f.type==='parity'
  if(memory!==parityHelp){
    parityHelp=memory
    $('#navigate').innerHTML=icon('route',14)+(memory?' Hint':' Navigate')
  }
  $('#task').hidden=!game.instruction
  $('#task').disabled=!!game.cargo?.busy
  syncFlightHUD()
  set('#travel',game.flying?'ALT':'ON FOOT')
  set('#altitude',game.flying?Math.round(p.y*35)+' mm':'')
  arrow.hidden=!world.map||game.near
  if(!arrow.hidden)move(arrow,world.project(p.x,p.y+.88+.062*Math.sin(elapsed*3),p.z))
  hint.hidden=!game.near
  if(!hint.hidden){
    const hold=j.fire||game.relay&&game.relay.kind!=='route'
    const verb=game.relay?game.relay.verb:game.cargo?game.cargo.text[1]:j.fire?'Spray coolant':game.flying?'Land on '+game.job.part:game.field?.verb??'Repair'
    const label=game.releaseRequired?(mobile.matches?'Release, then spray again':'Release <kbd>E</kbd> to retarget'):
      game.field?.type==='ram'&&game.field.active&&game.field.phase===2?
      (mobile.matches?'Tap to jump on the pad':'<kbd>Space</kbd> Jump on the pad'):mobile.matches?(hold?'Hold to ':'Tap to ')+verb.toLowerCase():(hold?'Hold ':'')+'<kbd>E</kbd> '+verb
    if(hint.dataset.verb!==label){
      hint.dataset.verb=label
      $('#verb').innerHTML=label
    }
    hint.querySelector('i').style.transform='scaleX('+(game.relay?.progress??game.extinguished)+')'
  }
  const visible=!!j&&!(f?.type==='parity'&&f.active)&&game.grace<=0&&(!game.field?.active||world.map||distance(p,j)>2.35)&&!game.repair&&!game.transition&&!game.field?.finishing&&!game.cargo?.busy&&(!game.near||world.map)
  edge.hidden=beacon.hidden=!visible
  if(visible){
    const base=world.project(j.x,j.y+(game.field?.active?.12:.33),j.z)
    const screen=world.project(j.x,j.y+(game.field?.active?.372:j.fire?1.83:1.16)+.055*Math.sin(elapsed*3.3),j.z)
    const short=innerHeight<546
    const slim=innerWidth<590
    screen.y=clamp(screen.y,short?53:slim?78:92,innerHeight-(short?62:mobile.matches?185:112))
    screen.x=clamp(screen.x,39,innerWidth-39)
    const outside=base.behind||base.x<6||base.x>innerWidth-6||base.y<6||base.y>innerHeight-15
    const avoidUI=point=>{
      const right=short?259:slim?282:innerWidth<920?318:367
      const bottom=short?226:slim?263:341
      if(point.x<right&&point.y<bottom){
        if(slim||right-point.x>bottom-point.y)point.y=bottom
        else point.x=right
      }
      if(mobile.matches)point.y=Math.min(point.y,innerHeight-(short?66:212))
      else if(point.x<300&&point.y>innerHeight-165)point.y=innerHeight-165
      return point
    }
    beacon.hidden=outside
    edge.hidden=!outside
    if(outside){
      const dx=j.x-p.x,dz=j.z-p.z
      const a=Math.atan2(dx*Math.sin(world.angle)+dz*Math.cos(world.angle),dx*Math.cos(world.angle)-dz*Math.sin(world.angle))
      const w=innerWidth*.5-45,h=innerHeight*.5-(short?62:108)
      const r=Math.min(w/Math.max(.001,Math.abs(Math.cos(a))),h/Math.max(.001,Math.abs(Math.sin(a))))
      move(edge,avoidUI({x:innerWidth*.5+r*Math.cos(a),y:innerHeight*.5+r*Math.sin(a)}),a*180/Math.PI)
    } else move(beacon,avoidUI(screen),45)
  }
}
let lastFlight,parityHelp
function syncFlightHUD(){
  if(lastFlight!==game.flying){
    lastFlight=game.flying
    $('#hullIcon').innerHTML=icon(game.flying?'fly':'shield',17)
    set('#verbMove',game.flying?'Fly':'Move')
    if(!document.pointerLockElement)set('#lookMode',game.flying?'Click to look':'Drag to look')
    set('#verbBoard',game.flying?'Land':'Board')
    set('#verbRise',game.flying?'Rise':'Jump')
    $('#descend').hidden=$('#diveBtn').hidden=!game.flying
    $('#boardBtn').innerHTML=icon(game.flying?'land':'fly',25)
    $('#boardBtn').setAttribute('aria-label',game.flying?'Land':'Board ship')
    $('#jumpBtn').setAttribute('aria-label',game.flying?'Climb':'Jump')
  }
  $('#map').classList.toggle('active',world.map)
}

function measure(ms) {
  if(!windowStart){windowStart=ms;frames=0;return}
  frames++
  const span=ms-windowStart
  if(span<1000)return
  const fps=Math.round(frames*1000/span)
  set('#fps',fps+' FPS')
  slow=fps<54?slow+1:0
  fast=fps>=59?fast+1:0
  if(slow>=2&&world.quality>.6) {
    world.resolution(Math.max(.6,world.quality-.15))
    slow=0
  }else if(fast>=12&&world.quality<1) {
    world.resolution(Math.min(1,world.quality+.05))
    fast=0
  }
  frames=0
  windowStart=ms
}
function frame(ms) {
  requestAnimationFrame(frame)
  const dt=last?Math.min(.069,Math.max(0,(ms-last)/1000)):1/60
  last=ms
  if(!isActive())return
  elapsed+=dt
  tickBuffer+=dt
  const tick=1/120
  while(tickBuffer>=tick){
    game.advance(tick,input.read(game))
    tickBuffer-=tick
  }
  audio.tick(game)
  world.render(game,dt,elapsed)
  hud()
  $('#loading').hidden=true
  measure(ms)
}
requestAnimationFrame(frame)
