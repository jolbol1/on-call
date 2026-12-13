import { clamp } from './simulation.js'

export function controls(world, actions) {
  const keys=new Set()
  const touch={x:0,y:0,repair:false,rise:false,dive:false}
  const $=s=>document.querySelector(s)
  const stick=$('#stick')
  const knob=stick.firstElementChild
  const held=new Map()
  const canvas=$('#stage')
  const keycaps=new Map([...document.querySelectorAll('.keys kbd')].map(el=>[el.textContent,el]))
  let destination=null,drag=null,stickId=null,trigger=false
  const label=code=>code.replace(/^Key/,'')
  const down=code=>keys.has(code)
  const locked=()=>document.pointerLockElement===canvas
  function release(){if(locked())document.exitPointerLock()}
  function look(){
    if(locked()){release();return}
    if(!canvas.requestPointerLock)return actions.look?.(false,true)
    // Use relative motion without confining the cursor to the browser edge.
    try{canvas.requestPointerLock()?.catch(()=>{})}catch{actions.look?.(false,true)}
  }
  document.addEventListener?.('pointerlockchange',()=>{
    drag=null
    touch.repair=trigger=false
    actions.look?.(locked())
    if(locked()&&!actions.active())release()
  })
  document.addEventListener?.('pointerlockerror',()=>actions.look?.(false,true))
  document.addEventListener?.('mousemove',e=>{
    if(!locked()||!actions.active())return
    world.rotate(e.movementX*.48,e.movementY*.48)
  })
  const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
  // Keep each finger independent. A lift on the climb button must not
  // release steering, even when both pointers end outside their controls.
  function endPress(id){
    const press=held.get(id)
    if(!press)return
    held.delete(id)
    const {el,prop}=press
    if(prop==='stick'){
      stickId=null
      touch.x=touch.y=0
      knob.style.transform=''
      return
    }
    let sameButton=false, sameAction=false
    for(const other of held.values()){
      if(other.el===el)sameButton=true
      if(other.prop===prop)sameAction=true
    }
    if(!sameButton)el.classList.remove('held')
    if(!sameAction)touch[prop]=false
  }
  function clear(){
    destination=null
    drag=null
    keys.clear()
    for(const id of held.keys())endPress(id)
    trigger=false
    touch.rise=touch.dive=touch.repair=false
    for(const k of keycaps.values())k.classList.remove('down')
  }
  window.addEventListener('blur',clear)
  window.addEventListener('pagehide',clear)
  document.addEventListener?.('visibilitychange',()=>{if(document.hidden)clear()})
  window.addEventListener('orientationchange',clear)
  window.screen?.orientation?.addEventListener?.('change',clear)

  // Capture can fail if iOS has already interrupted the gesture. Window
  // listeners still track its moves and release when capture is unavailable.
  function capture(el,id){
    try{el.setPointerCapture?.(id)}catch{}
  }
  function finishPointer(e){
    const id=e.pointerId
    if(e.type!=='lostpointercapture'||e.target===held.get(id)?.el)endPress(id)
    // Leave a real canvas release for the tap-to-navigate handler.
    if(drag?.id===id&&(e.type!=='pointerup'||e.target!==canvas))drag=null
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    window.addEventListener(type,finishPointer,true)
  }
  // Touch identifiers and pointer IDs are different namespaces. Match by
  // the touch's original surface if WebKit omitted the pointer's end event.
  function reconcileTouches(e){
    const stillDown=el=>Array.from(e.touches).some(t=>el.contains(t.target))
    for(const [id,press] of held){
      if(press.type==='touch'&&!stillDown(press.el))endPress(id)
    }
    if(drag?.type==='touch'&&!stillDown(canvas))drag=null
  }
  for(const type of ['touchend','touchcancel']){
    window.addEventListener(type,reconcileTouches,{capture:true,passive:true})
  }
  window.addEventListener('pointerdown',e=>{
    // A browser can reuse a pointer ID after an interrupted press.
    endPress(e.pointerId)
    if(drag?.id===e.pointerId)drag=null
    // A new primary touch starts a fresh sequence, even after the OS took
    // the previous finger away without delivering any terminal events.
    if(e.pointerType==='touch'&&e.isPrimary){
      for(const [id,press] of held)if(press.type==='touch')endPress(id)
      if(drag?.type==='touch')drag=null
    }
  },true)
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||$('#console').open||e.target.matches?.('input,select,textarea'))return
    if(e.code==='KeyT'&&actions.active()){release();return actions.status()}
    if(!e.repeat&&e.code==='KeyQ'&&actions.active())return actions.ack?.()
    if(e.code==='Escape'&&locked()){release();return}
    if(e.code==='Space'&&e.target.matches?.('button:focus-visible'))return
    if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Space'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    if(e.code==='KeyN')return navigate()
    actions.unlock()
    if(['Escape','KeyP'].includes(e.code))return actions.pause()
    if(e.code==='KeyV')return actions.mute()
    
    if(!actions.active())return
    if(e.code==='KeyL')return look()
    if(e.code==='KeyR')return actions.aim()
    if(e.code==='KeyM'){e.preventDefault();release();return world.overview()}
    if(e.code==='KeyF'){destination=null;return actions.board()}
    // Even a tap that ends between simulation steps cancels an approach.
    if(movement.has(e.code))destination=null
    if(e.code==='KeyE')trigger=true
    keys.add(e.code)
    if(e.code==='Space')actions.jump()
    keycaps.get(label(e.code))?.classList.add('down')
  })
  window.addEventListener('keyup',e=>{
    keys.delete(e.code)
    keycaps.get(label(e.code))?.classList.remove('down')
  })
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('pointerdown',e=>{
    if(!actions.active()||drag)return
    if(locked()){
      if(e.button===0)touch.repair=trigger=true
      return
    }
    actions.unlock()
    capture(canvas,e.pointerId)
    drag={x:e.clientX,y:e.clientY,dx:0,dy:0,id:e.pointerId,type:e.pointerType,moved:false,steering:stickId!==null}
  })
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.dx+=dx;drag.dy+=dy
    drag.x=e.clientX;drag.y=e.clientY
    if(Math.hypot(drag.dx,drag.dy)>5)drag.moved=true
    if(drag.moved)world.rotate(dx,dy)
  })
  canvas.addEventListener('pointercancel',()=>{
    if(locked())touch.repair=trigger=false
  })
  canvas.addEventListener('pointerup',e=>{
    if(locked()){
      if(e.button===0)touch.repair=false
      return
    }
    if(drag?.id!==e.pointerId)return
    if(!drag.moved&&e.pointerType==='mouse'&&e.button===0&&!world.map&&actions.game().flying){
      drag=null
      actions.unlock()
      look()
      return
    }
    if(!drag.moved&&!drag.steering&&e.button===0){
      const pos=world.pick(e.clientX,e.clientY)
      if(pos)destination=pos
    }
    drag=null
  })
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(actions.active()){
      world.zoom(clamp(e.deltaY*(e.deltaMode===1?28:1),-140,140))
      if(world.map)release()
    }
  },{passive:false})
  canvas.addEventListener('dblclick',()=>{if(!locked()&&actions.active())actions.aim()})

  function navigate(){
    if(!actions.active())return
    actions.unlock()
    const game=actions.game()
    if(game.grace||game.cargo?.busy||game.field?.finishing)return
    // A shock or a jump briefly puts the engineer above the deck. Calling
    // the ship at that point would discard the cable still in their hand.
    const field=game.field
    if(!game.flying&&!game.near&&(!field?.active||game.player.grounded&&!field.onDeck(game.player)))actions.board()
    destination=actions.job()
    if(!game.field?.active)actions.aim()
    $('#beacon').blur()
  }
  $('#beacon').addEventListener('click',navigate)
  function adjust(e){
    if(stickId!==e.pointerId)return
    const rect=stick.getBoundingClientRect()
    if(!rect.width){endPress(e.pointerId);return}
    const x=e.clientX-rect.x-rect.width/2,y=e.clientY-rect.y-rect.height/2
    const limit=rect.width*.37
    const divisor=Math.max(limit,Math.hypot(x,y))
    touch.x=x/divisor;touch.y=y/divisor
    knob.style.transform='translate('+touch.x*limit+'px,'+touch.y*limit+'px)'
  }
  stick.addEventListener('pointerdown',e=>{
    if(!actions.active())return
    // The replacement thumb may be non-primary if climb is still held.
    if(stickId!==null)endPress(stickId)
    actions.unlock()
    destination=null
    if(drag)drag.steering=true
    stickId=e.pointerId
    held.set(stickId,{el:stick,prop:'stick',type:e.pointerType})
    capture(stick,stickId)
    adjust(e)
  })
  window.addEventListener('pointermove',adjust,true)
  for(const [id,prop] of [['jumpBtn','rise'],['diveBtn','dive'],['repairBtn','repair'],['hint','repair']]){
    const el=$('#'+id)
    el.addEventListener('pointerdown',e=>{
      if(!actions.active())return
      actions.unlock()
      held.set(e.pointerId,{el,prop,type:e.pointerType})
      capture(el,e.pointerId)
      el.classList.add('held')
      if(prop==='rise')actions.jump()
      if(prop==='repair')trigger=true
      touch[prop]=true
    })
  }
  $('#boardBtn').onclick=()=>{destination=null;actions.board()}
  $('#edge').onclick=navigate
  return {clear,navigate,release,read(game){
    if(game.cargo?.busy||game.field?.finishing){destination=null;return {}}
    let x=Number(down('KeyD')||down('ArrowRight'))-Number(down('KeyA')||down('ArrowLeft'))+touch.x
    let y=Number(down('KeyS')||down('ArrowDown'))-Number(down('KeyW')||down('ArrowUp'))+touch.y
    const length=Math.hypot(x,y)
    const repair=down('KeyE')||touch.repair||trigger
    trigger=false
    const lift=Number(down('Space')||touch.rise)-Number(down('ShiftLeft')||down('ShiftRight')||touch.dive)
    if(length<=.09)x=y=0
    // Navigation only steers horizontally. Vertical thrust stays with the
    // pilot, and any impact disengages steering instead of pushing a wall.
    if(length>.09||game.transition?.landing||(game.flying?game.bump>0:lift))destination=null
    if(game.transition)return {repair}
    if(destination) {
      const incident=destination===game.target
      const socket=incident&&game.field?.active&&game.field.type==='nic'&&game.field.phase===1
      // Approach the pin side of a socket, never through an adjacent housing.
      const targetZ=destination.z+(socket?.31:0)
      const d=Math.hypot(destination.x-game.player.x,targetZ-game.player.z)
      const stop=socket?.025:incident&&destination.fire?(game.flying?2.69:1.1):game.field?.active?(game.field.type==='nic'?.318:.037):.146
      if((destination.type&&!incident)||d<stop)destination=null
      else{
        const scale=Math.min(1,(d-stop)*(game.flying?1.78:6.2)+.105)
        return {x:scale*(destination.x-game.player.x)/d,z:scale*(targetZ-game.player.z)/d,auto:true,lift,repair}
      }
    }
    const norm=Math.max(1,length)
    x/=norm
    y/=norm
    const c=Math.cos(world.angle),s=Math.sin(world.angle)
    return {x:x*c+y*s,z:-x*s+y*c,repair,lift}
  }}
}
