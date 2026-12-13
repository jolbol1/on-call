import assert from 'node:assert/strict'
import test from 'node:test'
import { controls } from '../src/input.js'
import { Shift } from '../src/simulation.js'

// Start above the array, then use the game's own landing, movement and
// interaction code. The synthetic stage passes tap coordinates in world units.
function land(t,level,seed=.65){
  t.mock.method(Math,'random',()=>seed)
  const events=[]
  const game=new Shift(level,0,name=>events.push(name))
  game.index=game.jobs.findIndex(job=>job.type==='parity')
  assert.ok(game.index>=0)
  game.prepareJob()
  const field=game.field
  game.mode='running'
  game.streak=2
  game.hover=2.65
  Object.assign(game.player,{x:0,y:game.hover,z:8.36})

  const nodes=new Map()
  function element(id){
    if(!nodes.has(id))nodes.set(id,Object.assign(new EventTarget(),{
      firstElementChild:{style:{}},blur(){},matches(){return false},setPointerCapture(){}
    }))
    return nodes.get(id)
  }
  globalThis.window=element('window')
  globalThis.document={querySelector:element,querySelectorAll:()=>[]}
  t.after(()=>{
    delete globalThis.window
    delete globalThis.document
  })
  const input=controls({angle:0,pick:(x,z)=>({x,z})},{
    active:()=>true,game:()=>game,job:()=>game.target,unlock(){},aim(){},
    jump:()=>game.jump(),board:()=>game.board()
  })
  function key(code,held=true){
    window.dispatchEvent(Object.assign(new Event(held?'keydown':'keyup'),{code}))
  }
  function press(code){key(code);key(code,false)}
  function tap({x,z}){
    for(const type of ['pointerdown','pointerup']){
      element('#stage').dispatchEvent(Object.assign(new Event(type),{
        pointerId:1,button:0,clientX:x,clientY:z
      }))
    }
  }
  function step(frames=1){
    for(let i=0;i<frames;i++)game.advance(1/120,input.read(game))
  }
  function until(check){
    for(let i=0;i<1500&&!check();i++)step()
    assert.ok(check(),field.prompt)
  }
  assert.equal(game.target,game.job)
  press('KeyF')
  step(72)
  assert.ok(field.active&&field.playing&&game.player.grounded&&!game.flying)
  return {game,field,events,step,until,key,press,tap}
}

for(const [level,length] of [[4,3],[6,4],[7,4],[8,5]]){
  test('chapter '+(level+1)+' previews '+length+' bays without scoring the landing pad',t=>{
    const {game,field,step}=land(t,level)
    const target=game.target,shown=[]
    for(let i=0;i<650&&field.playing;i++){
      if(field.flash>=0&&shown.at(-1)!==field.flash)shown.push(field.flash)
      step()
    }
    assert.equal(field.playing,false)
    assert.equal(shown.length,length)
    assert.deepEqual(shown,field.sequence)
    assert.notEqual(shown[0],2)
    assert.equal(new Set(shown.slice(0,3)).size,3)
    step(60)
    assert.equal(game.target,target)
    assert.equal(field.phase,0)
    assert.equal(field.mistakes,0)
    const depressed=field.support(0,8.36)
    assert.ok(depressed>game.job.y&&depressed<field.pads[2].y)
  })
}

for(const style of ['walking','tapping']){
  test(style+' across intermediate pads completes the array exactly once',t=>{
    const {game,field,events,step,until,key,tap}=land(t,8)
    const incident=game.index
    until(()=>!field.playing)
    for(const [i,target] of field.steps.entries()){
      assert.equal(game.target,target)
      if(style==='walking'){
        const code=target.x<game.player.x?'KeyA':'KeyD'
        key(code)
        until(()=>Math.abs(game.player.x-target.x)<.14)
        key(code,false)
      }else tap(target)
      until(()=>field.phase===i+1)
      step(48)
      assert.equal(field.phase,i+1)
      assert.equal(field.mistakes,0)
    }
    until(()=>field.done)
    step(60)
    assert.equal(game.index,incident+1)
    assert.equal(events.filter(name=>name==='fixed').length,1)
  })
}

test('early Navigate, held replay and a wrong press preserve the next correct bay',t=>{
  const {game,field,step,until,key,press,tap}=land(t,4,.37)
  const first=game.target
  press('KeyN')
  until(()=>field.phase===1)
  const next=game.target
  key('KeyE')
  step(650)
  assert.equal(field.replays,1)
  assert.equal(game.target,next)
  key('KeyE',false)
  step()
  tap(field.pads.find(pad=>pad!==first&&pad!==next))
  until(()=>field.mistakes===1)
  assert.equal(game.streak,0)
  assert.ok(field.playing)
  step(650)
  assert.ok(field.guided&&!field.playing)
  assert.equal(field.mistakes,1)
  assert.equal(field.phase,1)
  assert.equal(game.target,next)
  press('KeyN')
  until(()=>field.phase===2)
  press('KeyN')
  until(()=>field.done)
  assert.equal(field.mistakes,1)
})
