import test from 'node:test'
import assert from 'node:assert/strict'
import { controls } from '../src/input.js'

// Exercise the movement sent to the simulation, including touches for which
// capture failed. The browser tests cover actual event propagation and layout.
function setup(t){
  const elements=new Map()
  function get(id){
    if(!elements.has(id))elements.set(id,Object.assign(new EventTarget(),{
      firstElementChild:{style:{}},
      classList:{add(){},remove(){}},
      getBoundingClientRect:()=>({x:0,y:0,width:100,height:100}),
      contains(target){return this===target},
      setPointerCapture(){throw new DOMException('Inactive pointer','NotFoundError')},
      blur(){}
    }))
    return elements.get(id)
  }
  globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{querySelector:get,querySelectorAll:()=>[]})
  t.after(()=>{delete globalThis.document;delete globalThis.window})
  const game={flying:true,player:{x:0,z:0},target:{x:8,z:0}}
  const input=controls({angle:0,pick:()=>game.target},{
    active:()=>true,game:()=>game,job:()=>game.target,unlock(){},aim(){},jump(){}
  })
  const send=(target,type,data={})=>target.dispatchEvent(Object.assign(new Event(type),data))
  function press(el,pointerId,isPrimary=true,clientX=90){
    const data={pointerId,pointerType:'touch',isPrimary,clientX,clientY:50,button:0}
    send(window,'pointerdown',data)
    send(get(el),'pointerdown',data)
  }
  const end=(pointerId,type='pointerup')=>send(window,type,{pointerId})
  const touches=(...ids)=>send(window,'touchend',{touches:ids.map(id=>({target:get(id)}))})
  return {press,end,touches,send,read:()=>input.read(game),navigate:input.navigate}
}

const idle={x:0,z:0,repair:false,lift:0}

test('even a short stick tap cancels the route before the next simulation tick',t=>{
  const {press,end,read,navigate}=setup(t)
  navigate()
  assert.ok(read().auto)
  press('#stick',0,true,50)
  end(0)
  assert.deepEqual(read(),idle)
  press('#stick',1)
  for(let frame=0;frame<1200;frame++)assert.equal(read().x,1)
  end(1,'pointercancel')
  assert.deepEqual(read(),idle)
})

test('a touch-only release preserves the other thumb in either release order',t=>{
  const {press,touches,read}=setup(t)
  press('#stick',3)
  press('#jumpBtn',8,false)
  assert.deepEqual(read(),{...idle,x:1,lift:1})
  touches('#jumpBtn')
  assert.deepEqual(read(),{...idle,lift:1})
  press('#stick',9,false,10)
  touches('#stick')
  assert.deepEqual(read(),{...idle,x:-1})
  touches()
  assert.deepEqual(read(),idle)
})

test('a new steering finger can take over even while descending, and a late lift is harmless',t=>{
  const {press,end,read}=setup(t)
  press('#diveBtn',7)
  press('#stick',8,false)
  press('#stick',9,false,10)
  end(8)
  assert.deepEqual(read(),{...idle,x:-1,lift:-1})
  end(9)
  assert.deepEqual(read(),{...idle,lift:-1})
  // The previous sequence ends without any more events.
  press('#stick',10)
  assert.deepEqual(read(),{...idle,x:1})
  end(10)
  assert.deepEqual(read(),idle)
})

test('two repair buttons keep the tool working until the last finger lifts',t=>{
  const {press,end,read}=setup(t)
  press('#repairBtn',2)
  press('#hint',3,false)
  assert.equal(read().repair,true)
  end(2)
  assert.equal(read().repair,true)
  end(3)
  assert.deepEqual(read(),idle)
})

test('leaving or rotating the page cancels all held controls and pending tool taps',t=>{
  const {press,send,read}=setup(t)
  for(const event of ['blur','pagehide','orientationchange','visibilitychange']){
    press('#stick',5)
    press('#jumpBtn',6,false)
    press('#repairBtn',7,false)
    document.hidden=event==='visibilitychange'
    send(document.hidden?document:window,event)
    assert.deepEqual(read(),idle,event)
  }
})
