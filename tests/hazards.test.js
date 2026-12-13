import test from 'node:test'
import assert from 'node:assert/strict'
import { Shift, heightAt, walkHeight } from '../src/simulation.js'

// Exercise the same fixed simulation step as the flight controller.
const dt = 1 / 120
const spray = { repair:true }

function start(level=0) {
  const events = []
  const game = new Shift(level, 0, event => events.push(event))
  game.mode = 'running'
  return { game, events }
}

function advance(game, seconds, input) {
  for (let i=0; i<Math.round(seconds/dt); i++) game.advance(dt, input)
}

function place(game, x, y, z) {
  Object.assign(game.player, {x,y,z,vx:0,vy:0,vz:0,grounded:!game.flying})
  game.hover = y
}

function close(actual, expected, tolerance=1e-6) {
  assert.ok(Math.abs(actual-expected) < tolerance, `${actual} should be within ${tolerance} of ${expected}`)
}

test('waiting to launch and non-running modes freeze the incident clock, damage and rewards', () => {
  const {game,events} = start()
  game.mode = 'ready'
  advance(game, 22)
  assert.equal(game.time, 0)
  game.advance(dt, spray)
  assert.equal(game.mode, 'running')
  game.elapsedJob = game.spreadAt
  game.hull = 20
  const a = game.arcs[0]
  place(game, a.x, a.y, a.z)
  // The browser also suspends its frame loop. Here we test only Shift's
  // guard against advancing while the simulation is not running.
  for (const mode of ['paused','suspended','lost','won']) {
    game.mode = mode
    const before = JSON.stringify(game)
    advance(game, 2, {x:1,repair:true})
    assert.equal(JSON.stringify(game), before)
  }
  assert.deepEqual(events, [])
})

test('contacts warn, fire, go safe and repeat on the shorter cycle of each shift', () => {
  for (const level of [0,1,2]) {
    const {game} = start(level)
    const a = game.arcs[0]
    const period = 5.5-level*.48
    place(game, a.x, a.y, a.z+.44)
    for (const [phase,t] of [['warning',.01],['warning',1.39],['live',1.41],
      ['live',3.5],['safe',3.52],['safe',period-.01],['warning',period+.01]]) {
      game.time = period-a.offset+t-dt
      game.advance(dt)
      assert.equal(a.phase, phase)
      assert.equal(game.arcWarning, phase==='safe' ? null : a)
      assert.equal(game.hits, 0)
    }
  }
})

test('only live contacts damage within the cylindrical gap and rounded ends on either axis', () => {
  for (const axis of ['x','z']) {
    const {game} = start()
    const a = game.arcs[0]
    a.axis = axis
    function at(beyond, across, above) {
      const along = -(a.length/2 + beyond)
      place(game, a.x+(axis==='x'?along:across), a.y+above, a.z+(axis==='x'?across:along))
      game.advance(dt)
    }
    at(0,0,0)
    assert.equal(a.phase,'warning')
    assert.equal(game.hull,100)
    game.time = .1
    at(0,0,.28)
    at(.18,.19,0)
    assert.equal(a.phase,'live')
    assert.equal(game.hull,100)
    at(.17,.18,0)
    assert.equal(game.hull,80)
  }
})

test('electric shock briefly blocks flight controls, breaks the streak and grants recovery', () => {
  const {game,events} = start()
  const a = game.arcs[0]
  game.time = .1
  game.streak = 4
  place(game, a.x, a.y, a.z)
  game.advance(dt)
  assert.equal(game.hull,80)
  assert.equal(game.streak,0)
  assert.ok(game.shock>0 && game.hover>a.y)
  advance(game,.45,{x:1,lift:-1})
  assert.equal(game.player.x,0)
  assert.ok(game.player.y>a.y)
  place(game, a.x, a.y, a.z)
  advance(game,1.12)
  assert.equal(game.shock,0)
  assert.equal(game.hull,80)
  advance(game,.06)
  assert.equal(game.hull,60)
  assert.equal(game.hits,2)
  assert.deepEqual(events,['shock','shock'])
  close(game.integrity,100-(game.time-.1)*.59)
})

test('a contact at suit height shocks an engineer on foot and knocks them upward', () => {
  const {game} = start()
  const a = game.arcs[0]
  game.flying = false
  game.time = .1
  place(game,a.x,walkHeight(a.x,a.z),a.z)
  game.advance(dt)
  assert.equal(game.hull,80)
  assert.ok(game.player.vy>0)
  game.advance(dt)
  assert.equal(game.player.grounded,false)
})

test('heat requires sustained exposure, clears with distance or altitude and respects recovery', () => {
  const {game,events} = start()
  const j = game.job
  const near = () => place(game,j.x+.73,j.y+.7,j.z)
  near()
  advance(game,.4)
  place(game,j.x+.75,j.y+.7,j.z)
  advance(game,.1)
  near()
  advance(game,.4)
  place(game,j.x,j.y+1.56,j.z)
  advance(game,.5)
  assert.equal(game.hits,0)
  near()
  advance(game,.425)
  assert.equal(game.hull,86)
  advance(game,1.55)
  assert.equal(game.hits,1)
  advance(game,.08)
  assert.equal(game.hull,72)
  assert.deepEqual(events,['heat','heat'])
  close(game.integrity,100-game.time*.59)
})

test('surges start nine seconds after the second repair and damage a low pilot only once', () => {
  const {game,events} = start()
  game.index = 1
  game.resolve()
  place(game,0,2,-9.6)
  advance(game,8.99)
  assert.equal(game.sweep,null)
  advance(game,.18)
  assert.equal(game.sweep.hit,true)
  assert.equal(game.hull,83)
  advance(game,7)
  assert.equal(game.sweep,null)
  assert.equal(events.filter(e=>e==='hit').length,1)
  assert.equal(events.filter(e=>e==='surge').length,1)
})

test('climbing, leaving the board or jumping over the surge prevents damage', () => {
  for (const escape of ['climb','outside','jump']) {
    const {game} = start()
    game.flying = escape!=='jump'
    place(game,escape==='outside'?6.4:0,escape==='climb'?2.64:walkHeight(0,-1),-1)
    game.sweep = {z:-1.55,hit:false}
    if (!game.flying) game.jump()
    advance(game,.4)
    assert.equal(game.hits,0,escape)
    assert.equal(game.sweep.hit,false,escape)
  }
})

test('late fan and CPU jobs spread once, accelerating server decay without damaging the pilot', () => {
  for (const [level,deadline,x] of [[0,21,1.52],[1,18,1.52],[2,32,3.06]]) {
    const {game,events} = start(level)
    // Later shifts now open with a distinct repair. Exercise their first fire.
    game.index=game.jobs.findIndex(j=>j.type===(level===2?'cpu':'fan'))
    game.prepareJob()
    game.streak = 2
    const decay = .59+.22*level
    advance(game,deadline-.02)
    assert.equal(game.spreadIn,1)
    assert.equal(game.spread,null)
    advance(game,.04)
    const second = game.spread
    assert.ok(second?.fire)
    close(second.x,x)
    assert.equal(second.z,game.job.z)
    assert.equal(second.y,heightAt(second.x,second.z))
    assert.equal(game.streak,0)
    assert.equal(game.hull,100)
    close(game.integrity,100-game.time*decay-8,.04)
    const before = game.integrity
    advance(game,1)
    close(before-game.integrity,decay+1.34)
    assert.equal(game.spread,second)
    assert.deepEqual(events,['spread'])
  }
})

test('a spread requires two distinct sprays and gives one reward only after both fires are out', () => {
  const {game,events} = start()
  advance(game,21.1)
  const first = game.job, second = game.spread
  const between = () => place(game,0,first.y+.6,first.z)
  between()
  assert.equal(game.sprayTarget,first)
  advance(game,2.2,spray)
  assert.equal(game.progress,1)
  assert.equal(game.sprayTarget,second)
  assert.equal(game.spraying,false)
  const before = game.integrity
  advance(game,1,spray)
  close(before-game.integrity,.59)
  assert.equal(game.spreadProgress,0)
  assert.equal(game.score,0)
  place(game,first.x,first.y+.6,first.z)
  advance(game,.5)
  assert.equal(game.hits,0)
  place(game,second.x,second.y+.6,second.z)
  advance(game,.5)
  assert.equal(game.hits,1)
  between()
  advance(game,1,spray)
  assert.equal(game.progress,1)
  assert.ok(game.spreadProgress>0 && game.spreadProgress<1)
  advance(game,2,spray)
  assert.equal(game.index,1)
  assert.equal(game.spread,null)
  assert.equal(game.score,500)
  assert.deepEqual(events,['spread','contained','heat','fixed'])
})

test('blue packets repair both health pools once each, up to 100, only within reach', () => {
  const {game,events} = start()
  game.integrity = 92
  game.hull = 68
  const [a,b] = game.packets
  place(game,a.x+.67,a.y,a.z)
  game.advance(dt)
  place(game,a.x,a.y+1.93,a.z)
  game.advance(dt)
  assert.equal(game.collected,0)
  place(game,a.x,a.y,a.z)
  advance(game,1)
  assert.equal(game.hull,88)
  close(game.integrity,97-game.time*.59)
  assert.equal(game.score,100)
  assert.equal(game.collected,1)
  place(game,b.x,b.y,b.z)
  game.advance(dt)
  assert.equal(game.hull,100)
  assert.equal(game.integrity,100)
  assert.equal(game.score,200)
  assert.equal(game.collected,2)
  assert.deepEqual(events,['packet','packet'])
})

test('repair grace suppresses live contacts until the next job starts', () => {
  const {game} = start()
  game.index = 1
  game.resolve()
  const a = game.arcs[0]
  place(game,a.x,a.y,a.z)
  advance(game,1.3)
  assert.equal(a.phase,'live')
  assert.equal(game.hits,0)
  assert.equal(game.integrity,100)
  advance(game,.14)
  assert.equal(game.hull,80)
  assert.ok(game.integrity<100)
})

test('a busy drive winch suspends server decay and contact damage', () => {
  const {game} = start()
  game.resolve()
  const bay = game.job
  place(game,bay.x,3.5,bay.z)
  game.integrity = 80
  advance(game,1,spray)
  assert.equal(game.elapsedJob,0)
  assert.equal(game.integrity,80)
  assert.equal(game.cargo.busy,false)
  advance(game,.45,spray)
  assert.ok(game.cargo.busy)
  const before = game.integrity
  game.sweep = {z:bay.z-.15,hit:false}
  game.arcs = [{x:bay.x,y:bay.y+1.64,z:bay.z,axis:'x',length:1,offset:.1}]
  advance(game,.85)
  assert.equal(game.arcs[0].phase,'live')
  assert.equal(game.integrity,before)
  assert.equal(game.hull,100)
  assert.equal(game.hits,0)
})

test('using the wrong network port can kill the engineer before any further actions', () => {
  const {game,events} = start()
  game.index = game.jobs.findIndex(j=>j.type==='nic')
  game.prepareJob()
  game.flying = false
  game.hull = 20
  const field = game.field
  field.active = true
  const cable = field.target
  place(game,cable.x,cable.y,cable.z)
  game.advance(dt,spray)
  game.advance(dt)
  assert.equal(field.phase,1)
  const wrong = field.ports[(field.port+1)%4]
  place(game,wrong.x,wrong.y,wrong.z)
  advance(game,3,spray)
  assert.equal(field.phase,1)
  assert.equal(game.hull,0)
  assert.equal(game.mode,'lost')
  assert.equal(game.score,0)
  assert.deepEqual(events,['field','shock','lost'])
})

test('holding spray after the final repair cannot repeat the resolution or completion bonus', () => {
  const {game,events} = start(3)
  game.index = game.jobs.length-1
  game.prepareJob()
  // Shift four ends at the processor. Begin with the coolant already charged.
  game.gateIndex = game.route.length
  assert.equal(game.job.fire,true)
  const j = game.job
  place(game,j.x,j.y+.75,j.z+1.4)
  advance(game,2.2,spray)
  assert.equal(game.mode,'won')
  assert.equal(game.index,game.jobs.length)
  const score = game.score
  assert.ok(score>500)
  advance(game,3,spray)
  assert.equal(game.score,score)
  assert.equal(game.index,game.jobs.length)
  assert.deepEqual(events,['fixed','won'])
})

for (const source of ['fatal heat','fatal spread']) {
  test(source+' defeats a last-tick spray and cannot trigger another loss or reward', () => {
    const {game,events} = start()
    const j = game.job
    place(game,j.x,j.y+.6,j.z)
    game.progress = .999
    if (source==='fatal heat') {
      game.hull = 14
      game.heatTime = .41
    } else {
      game.integrity = 8
      game.elapsedJob = game.spreadAt
    }
    advance(game,3,spray)
    assert.equal(game.mode,'lost')
    assert.equal(game.index,0)
    assert.equal(game.score,0)
    assert.equal(game.hull,source==='fatal heat'?0:100)
    assert.equal(game.integrity===0,source==='fatal spread')
    assert.deepEqual(events,[source==='fatal heat'?'heat':'spread','lost'])
  })
}

for (const action of ['a pickup','boarding','the final repair']) {
  test('zero server integrity ends the shift before '+action, () => {
    const {game,events} = start()
    game.integrity = .001
    if (action==='a pickup') {
      const p = game.packets[0]
      place(game,p.x,p.y,p.z)
    } else if (action==='boarding') {
      game.board()
    } else {
      game.index = game.jobs.length-1
      game.prepareJob()
      game.flying = false
      place(game,game.job.x,game.job.y,game.job.z)
      Object.assign(game.field,{active:true,load:50,hold:1.499})
    }
    game.advance(dt)
    assert.equal(game.mode,'lost')
    assert.equal(game.integrity,0)
    advance(game,2,spray)
    assert.equal(game.score,0)
    assert.equal(game.collected,0)
    assert.deepEqual(events,action==='boarding'?['landing','lost']:['lost'])
  })
}
