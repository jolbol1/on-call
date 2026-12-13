import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { controls } from '../src/input.js'
import { Shift, distance, shifts } from '../src/simulation.js'
import { hardware, driveHome } from '../src/hardware.js'
import { glowTexture } from '../src/materials.js'
import { indexHardware } from '../src/contact.js'
import { networkKit } from '../src/network.js'

const dt=1/120
let terrain

// Build the same meshes and collision index as the renderer. Only canvas
// painting and browser event targets are stubbed. No WebGL context is needed.
function canvas(){
  const brush=new Proxy({}, {get:(obj,k)=>obj[k]??(()=>brush)})
  return {getContext:()=>brush}
}
test.before(()=>{
  globalThis.document={createElement:canvas}
  const scene=new T.Scene()
  hardware(scene,glowTexture())
  terrain=indexHardware(scene.children,driveHome.name)
})
test.after(()=>{
  delete globalThis.window
  delete globalThis.document
})

test('indexed footing distinguishes the open bay, elevated cables and RAM lane',()=>{
  const {x,y,z}=driveHome
  assert.ok(Math.abs(terrain.surface(x,z)-y)<.001)
  assert.ok(terrain.surface(x,z,Infinity,true)<y-.3)
  assert.ok(terrain.surface(2.016,5.72)>.7)
  assert.ok(terrain.surface(2.016,5.72,.2)<.22)
  assert.ok(terrain.height(0,-1.66,.246)<.22)
  assert.ok(terrain.height(.5585,-1.66,.037)>1.25)
})

function start(t,level,port,score=0){
  // Choose each possible live socket while still using the game's normal
  // randomization for plate polarity and its complete incident sequence.
  t.mock.method(Math,'random',()=>(port+.5)/4)
  const events=[]
  const game=new Shift(level,score,(name,data)=>{
    events.push(name)
    if(name==='relay'){
      // The incident console snapshots the operation during the callback.
      // Even at the last station the prompt must refer to the current point.
      assert.ok(game.relay.prompt.endsWith(Math.round(data.point.y*35)+' mm'))
      assert.equal(game.relay.target,data.point)
    }
  },terrain)
  const nodes=new Map()
  function element(id){
    if(!nodes.has(id))nodes.set(id,Object.assign(new EventTarget(),{
      firstElementChild:{style:{}},blur(){},matches(){return false}
    }))
    return nodes.get(id)
  }
  globalThis.window=element('window')
  globalThis.document={querySelector:element,querySelectorAll:()=>[],createElement:canvas}
  const world={angle:0,map:false,overview(on=!this.map){this.map=on}}
  const input=controls(world,{
    active:()=>true,unlock(){},aim(){world.overview(false)},game:()=>game,job:()=>game.target,
    board(){world.overview(false);game.board()},jump:()=>game.jump()
  })
  function key(code,held=true,repeat=false){
    window.dispatchEvent(Object.assign(new Event(held?'keydown':'keyup'),{code,repeat}))
  }
  function tap(code){key(code);key(code,false)}
  let pressed=false
  function step(repair=false){
    if(repair!==pressed){
      pressed=repair
      key('KeyE',pressed)
    }
    game.advance(dt,input.read(game))
  }
  function run(frames,repair=false){for(let i=0;i<frames;i++)step(repair)}
  return {game,events,navigate:input.navigate,step,run,key,tap,world,read:()=>input.read(game)}
}

test('manual low pass through the RAM lane, climb, turn and douse the fan',t=>{
  const {game:g,key,run,world}=start(t,0,0)
  world.angle=Math.PI
  key('KeyW')
  key('ShiftLeft')
  run(77)
  assert.ok(Math.abs(g.player.x)<.01&&g.player.z>-.6)
  assert.ok(g.player.y>=g.flightFloor(g.player.x,g.player.z)-.001&&g.player.y<.4)
  key('ShiftLeft',false)
  key('Space')
  run(80)
  key('Space',false)
  key('KeyW',false)
  key('KeyD')
  run(25)
  key('KeyD',false)
  assert.ok(g.player.x<-.2&&g.player.y>1.5)
  assert.ok(g.near&&!g.assisted)
  run(274,true)
  assert.equal(g.index,1)
  assert.equal(g.hits,0)
})

test('a fast broadside into a DIMM bounces back and damages the hull once',t=>{
  const {game:g,key,step,run,events}=start(t,0,0)
  key('KeyD')
  for(let n=0;n<70&&!g.bump;n++)step()
  const impactX=g.player.x
  assert.ok(g.bump>0&&g.player.vx<0)
  assert.ok(impactX>0&&impactX<.31)
  assert.equal(g.hull,92)
  key('KeyD',false)
  run(10)
  assert.ok(g.player.x<impactX)
  assert.equal(events.filter(e=>e==='crash').length,1)
})

test('a scrape after a short run-up deflects the ship without taking hull',t=>{
  const {game:g,key,step,events}=start(t,0,0)
  g.player.x=.244
  key('KeyD')
  for(let n=0;n<40&&!g.bump;n++)step()
  assert.ok(g.bump>0&&g.player.vx<0)
  assert.ok(events.includes('bump'))
  assert.equal(g.hits,0)
  assert.equal(g.hull,100)
})

test('glancing contact preserves the component of motion along the wall',t=>{
  const {game:g,key,step,run}=start(t,0,0)
  g.player.x=.19
  key('KeyD')
  key('KeyS')
  for(let n=0;n<40&&!g.bump;n++)step()
  const z=g.player.z
  assert.ok(g.player.vx<0&&g.player.vz>0)
  run(24)
  assert.ok(g.player.x<.31&&g.player.z>z+.13)
})

test('horizontal steering holds the launch altitude, even against a wall',t=>{
  const {game:g,key,step}=start(t,0,0)
  const startY=g.player.y
  key('KeyW')
  for(let n=0;n<175;n++){
    if(n===88){key('KeyW',false);key('KeyD')}
    step()
    assert.equal(g.hover,startY)
    assert.equal(g.player.y,startY)
  }
  assert.ok(g.player.z< -2&&g.player.x<.31)
})

test('a manual climb clears the same DIMM bank without collision',t=>{
  const {game:g,key,run}=start(t,0,0)
  key('Space')
  run(84)
  key('Space',false)
  assert.ok(g.player.y>g.flightFloor(.5585,g.player.z))
  key('KeyD')
  run(96)
  assert.ok(g.player.x>1.71)
  assert.equal(g.hits,0)
  assert.equal(g.bump,0)
})

test('map heading rotates movement, diagonals normalize and key repeat never toggles the map',t=>{
  const {read,world,key,tap}=start(t,0,0)
  tap('KeyM')
  key('KeyM',true,true)
  assert.ok(world.map)
  world.angle=Math.PI/2
  key('ArrowUp')
  assert.ok(read().x<-.999)
  key('ArrowRight')
  const move=read()
  assert.ok(Math.abs(Math.hypot(move.x,move.z)-1)<1e-6)
  assert.ok(move.x<0&&move.z<0)
  key('ArrowUp',false)
  key('ArrowRight',false)
  tap('KeyM')
  assert.ok(!world.map)
})

test('N approaches the objective and manual input cancels without resuming',t=>{
  const {key,tap,read}=start(t,0,0)
  for(const code of ['KeyA','ArrowRight']){
    tap('KeyN')
    assert.equal(read().auto,true)
    key(code)
    assert.ok(!read().auto)
    key(code,false)
    assert.ok(!read().auto)
  }
  tap('KeyN')
  tap('KeyS')
  assert.ok(!read().auto,'a short manual tap should cancel between physics steps')
})

test('assisted flight preserves manual climb and descent, then cancels on impact',t=>{
  const {game:g,key,tap,read}=start(t,0,0)
  tap('KeyN')
  assert.equal(read().lift,0)
  for(const [code,expected] of [['Space',1],['ShiftLeft',-1]]){
    key(code)
    const command=read()
    assert.equal(command.lift,expected)
    assert.ok(command.auto&&Math.hypot(command.x,command.z)>0)
    key(code,false)
    assert.equal(read().lift,0)
  }
  g.bump=.1
  assert.ok(!read().auto)
  g.bump=0
  assert.ok(!read().auto)
})

test('F lands, Space jumps and boosts once, F retrieves the parked ship',t=>{
  const {game:g,events,run,tap}=start(t,0,0)
  tap('KeyF')
  run(66)
  assert.ok(!g.flying&&g.player.grounded&&g.ship)
  tap('Space')
  run(23)
  assert.ok(!g.player.grounded&&g.player.vy>0)
  tap('Space')
  run(16)
  tap('Space')
  run(184)
  assert.deepEqual(events.filter(e=>e==='jump'||e==='boost'),['jump','boost'])
  assert.ok(g.player.grounded)
  tap('KeyF')
  run(80)
  assert.ok(g.flying&&!g.ship&&!g.transition&&g.player.y>2)
})

test('keyboard-only docking and walking to the live network socket',t=>{
  const {game:g,run,tap,key,step}=start(t,0,1)
  g.index=g.jobs.findIndex(job=>job.type==='nic')
  g.prepareJob()
  Object.assign(g.player,{x:g.job.x,z:g.job.z,y:2.3})
  tap('KeyF')
  run(73)
  const field=g.field
  assert.ok(field.active&&g.player.grounded)
  key('KeyS')
  run(21)
  key('KeyS',false)
  run(20)
  step(true)
  assert.equal(field.phase,1)
  key('KeyA')
  run(50)
  key('KeyA',false)
  key('KeyW')
  run(138)
  key('KeyW',false)
  run(28)
  assert.ok(g.near&&!g.assisted)
  step(true)
  run(95)
  assert.equal(field.seat,1)
  assert.equal(g.hits,0)
})

// Play from the normal launch position with the production controls and all
// hazards enabled. No positioning, invulnerability or objective state writes.
function flyShift(t,level,port,score=0,paced=false){
  const {game:g,events,step,key,tap}=start(t,level,port,score)
  let destination,observed,thrust,lastJob
  let flash=-1,strafe=null
  const pattern=[]
  let launchAt=0,useAt=0,pressedAt=-Infinity,gates=0,relays=0
  let lowestHull=100,lowestHealth=100,damage=0
  const budget=g.jobs.length*45/dt
  for(let frame=0;frame<budget&&g.mode!=='won'&&g.mode!=='lost';frame++){
    if(lastJob!==g.index){
      lastJob=g.index
      if(g.job.type==='cpu'&&level<3)assert.equal(g.route.length,3+level)
      if(g.job.type==='route')assert.equal(g.relay.points.length,4)
      pattern.length=0
      gates+=g.route.length
      relays+=g.relay?.points.length??0
    }
    let repair=false
    // Clear the DIMMs before requesting horizontal steering. Altitude
    // remains under the pilot's control for every ring and airborne relay.
    const altitude=g.relay?.target?.y??g.gate?.y??(g.cargo?4.2:g.job.fire?3.45:2.44)
    const delta=altitude-g.hover
    const flying=g.flying&&!g.transition&&!g.cargo?.busy
    const next=flying&&Math.abs(delta)>.024?(delta>0?'Space':'ShiftLeft'):null
    if(next!==thrust){
      if(thrust)key(thrust,false)
      if(next)key(next)
      thrust=next
    }
    // The slower playthrough watches for the approaching red line while on
    // foot. Jumping does not cancel horizontal steering or skip pad dwell.
    if(paced&&!g.flying&&g.field?.active&&!g.field.finishing&&g.player.grounded&&g.sweep&&!g.sweep.hit){
      const approach=g.player.z-g.sweep.z
      if(approach>.55&&approach<1.04)tap('Space')
    }
    let walk=null
    if(!g.grace&&!g.transition&&!g.cargo?.busy&&!g.field?.finishing){
      if(g.target!==observed){
        observed=g.target
        launchAt=g.time+(paced&&!g.field?.plate ? 1 : 0)
        useAt=0
      }
      const parity=g.field?.active&&g.field.type==='parity'
      if(parity){
        // Read the flashed lights, then walk the actual row using A/D. This
        // also checks that crossing an intermediate pad does not commit it.
        if(g.field.playing){
          if(g.field.flash>=0&&flash!==g.field.flash)pattern.push(g.field.flash)
          flash=g.field.flash
        }else if(g.time>=launchAt){
          assert.equal(g.field.mistakes,0)
          const pad=g.field.pads[pattern[g.field.phase]]
          assert.equal(pad,g.field.target,'flashed bay must match the accepted pad')
          const dx=pad.x-g.player.x
          if(Math.abs(dx)>.11)walk=dx>0?'KeyD':'KeyA'
        }
      }else if(g.target!==destination&&g.time>=launchAt&&(!g.flying||g.player.y>2.04)){
        destination=g.target
        tap('KeyN')
      }
      if(!g.near)useAt=0
      else if(!useAt)useAt=g.time+(paced?.35:0)
      // E during the parity task would replay the pattern.
      if(g.near&&!parity&&g.time>=useAt){
        if(g.job.fire)repair=!g.releaseRequired
        else if(g.relay){
          const r=g.relay
          if(r.kind!=='route')repair=!r.collecting
          else if(frame-pressedAt>55){repair=true;pressedAt=frame}
        }else if(frame-pressedAt>55){
          repair=true
          pressedAt=frame
          if(g.field?.active&&g.field.type==='nic'&&g.field.phase===1){
            assert.equal(g.field.port,port)
            assert.ok(g.player.grounded&&g.field.onDeck(g.player))
            assert.ok(distance(g.player,g.target)<.373)
          }
        }
      }
    }
    if(strafe!==walk){
      if(strafe)key(strafe,false)
      if(walk)key(walk)
      strafe=walk
    }
    const before=g.hull
    step(repair)
    damage+=Math.max(0,before-g.hull)
    lowestHull=Math.min(lowestHull,g.hull)
    lowestHealth=Math.min(lowestHealth,g.integrity)
  }
  const p=g.player
  const detail='Shift '+(level+1)+', incident '+(g.index+1)+' at '+g.time.toFixed(1)+'s, '+g.instruction+
    ', pose '+[p.x,p.y,p.z].map(v=>v.toFixed(3))+', minimum hull '+lowestHull+', health '+lowestHealth.toFixed(1)
  assert.equal(g.mode,'won',detail)
  assert.equal(events.filter(e=>e==='fixed').length,g.jobs.length)
  assert.equal(events.filter(e=>e==='winch').length,4*g.jobs.filter(j=>j.type==='disk'&&!j.fire).length)
  assert.equal(events.filter(e=>e==='gate').length,gates)
  assert.equal(events.filter(e=>e==='relay').length,relays)
  assert.ok(lowestHull>0&&lowestHealth>0)
  assert.ok(g.score>score)
  return {score:g.score,seconds:g.time,damage,hits:g.hits,lowestHull,lowestHealth}
}

for(let level=0;level<shifts.length;level++)for(let port=0;port<4;port++){
  test('navigate shift '+(level+1)+' with live port '+(port+1),t=>{
    flyShift(t,level,port)
  })
}

test('paced campaign survives every shift with carried score',t=>{
  assert.equal(shifts.length,9)
  let score=0,total=0,hits=0,damage=0
  for(let level=0;level<shifts.length;level++){
    const run=flyShift(t,level,level%4,score,true)
    score=run.score
    total+=run.seconds
    hits+=run.hits
    damage+=run.damage
    t.diagnostic('Shift '+(level+1)+' · '+run.seconds.toFixed(1)+' s · '+run.hits+(run.hits===1?' hit':' hits')+' · '+
      run.damage+' damage · minimum hull '+run.lowestHull+'% · minimum health '+run.lowestHealth.toFixed(1)+'%')
  }
  t.diagnostic('Total '+(total/60).toFixed(2)+' min · '+hits+' hits · '+damage+' damage · '+score+' pts')
  assert.ok(total>=20*60&&total<=30*60,'paced campaign should run for 20–30 simulated minutes')
})

function atSocket(t,live,wrong){
  const result=start(t,0,live),g=result.game
  g.index=g.jobs.findIndex(job=>job.type==='nic')
  g.prepareJob()
  g.mode='running'
  g.flying=false
  g.ship={...g.player}
  const field=g.field
  field.active=true
  field.phase=1
  const {x,z}=field.ports[wrong]
  Object.assign(g.player,{x,z:z+.31,y:g.floor(x,z+.31,.037,Infinity),grounded:true})
  return result
}

test('pressing N during a wrong-port shock keeps the cable in hand',t=>{
  const {game:g,tap,run,step}=atSocket(t,3,0)
  step(true)
  run(21)
  assert.ok(g.shock>0&&!g.player.grounded&&!g.field.onDeck(g.player))
  tap('KeyN')
  assert.ok(!g.transition&&!g.flying&&g.field.phase===1)
  run(5/dt)
  assert.ok(g.near&&distance(g.player,g.target)<.373)
})

for(let live=0;live<4;live++)for(let wrong=0;wrong<4;wrong++){
  if(live===wrong)continue
  test('recover from port '+(wrong+1)+' and navigate to '+(live+1),t=>{
    const {game:g,events,navigate,step}=atSocket(t,live,wrong)
    const field=g.field
    assert.ok(g.near)
    step(true)
    assert.equal(field.phase,1)
    assert.equal(g.hull,80)
    assert.ok(g.shock>0&&g.recovery>0)
    for(let i=0;i<70;i++)step()
    assert.ok(g.player.grounded&&g.shock===0)
    step(true)
    assert.equal(g.hits,1,'repeated contact during recovery')
    step()
    navigate()
    for(let i=0;i<6/dt;i++)step()
    assert.ok(g.near&&distance(g.player,field.target)<.373,'blocked by a neighboring socket')
    step(true)
    assert.equal(field.phase,2)
    for(let i=0;i<1/dt;i++)step()
    assert.equal(field.seat,1)
    assert.ok(events.includes('fixed'))
  })
}

test('the socket is an obstacle and the seated plug stays in place until takeoff',t=>{
  const {game:g,step}=atSocket(t,0,0)
  const scene=new T.Scene(),kit=networkKit(scene,glowTexture())
  const socket=g.target
  const pos=new T.Vector3()
  const plug=scene.getObjectByName('RJ45 plug')
  const assembly=scene.getObjectByName('Ethernet repair')
  const draw=()=>kit.tick(g,dt,g.time)
  assert.ok(g.floor(socket.x,socket.z)>g.player.y+.112)
  draw()
  step(true)
  while(g.job.type==='nic'&&g.time<1){draw();step()}
  for(let i=0;i<2/dt;i++){step();draw()}
  assert.equal(g.grace,0)
  assert.ok(assembly.visible)
  plug.getWorldPosition(pos)
  assert.ok(distance(pos,socket)<1e-5)
  assert.ok(pos.y>socket.y)
  g.board()
  for(let i=0;i<1/dt;i++){step();draw()}
  assert.ok(g.flying&&!assembly.visible)
})
