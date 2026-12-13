import * as T from 'three'
import { Batch, random, texture } from './materials.js'

const sides=[-1,1], q=Math.PI/2
const ink=0x10151e, carbon=0x252c38, iron=0x586375, steel=0xb4c1cc
const pearl=0xe8e9e5, active=0xffa121, locked=0x44ffab, idle=0x465569
const group=(parent,x=0,y=0,z=0)=>{
  const obj=new T.Group()
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
const basic=color=>new T.MeshBasicMaterial({color,toneMapped:false})
const damp=(a,b,dt)=>a+(b-a)*(1-Math.exp(-dt*26))

function screw(b,x,y,z,r=.022) {
  b.cyl('shell',ink,x,y,z,r*1.22,.006)
  b.cyl('shell',steel,x,y+.004,z,r,.008)
  for(const a of [.34,.34+q])b.box('shell',carbon,x,y+.008,z,r*1.42,.002,r*.24,0,0,a)
}

// Two opposed package rows on a keyed board. Contacts and capacitors are
// modeled on both faces so a camera orbit also reveals the solder side.
function memoryStick(parent,mats) {
  const tag=texture(512,128,(c,w,h)=>{
    const rand=random(57)
    c.fillStyle='#ebede7'
    c.fillRect(0,0,w,h)
    c.fillStyle='#17232a'
    c.font='bold 33px Arial'
    c.fillText('DDR4   ECC',14,37)
    c.font='bold 23px monospace'
    c.fillText('RDIMM  /  3200',211,35)
    c.font='17px monospace'
    c.fillText('CN-02G8XR-73823   2Rx4    REV A02',16,117)
    for(let i=15;i<393;){
      const width=1+rand()*5
      c.fillRect(i,50,width,42)
      i+=width+rand()*4+1
    }
    for(let i=0;i<21;i++)for(let j=0;j<21;j++){
      if(rand()>.43)c.fillRect(408+i*4,20+j*4,4,4)
    }
  })
  const stick=group(parent)
  const b=new Batch(stick,{...mats,tag:new T.MeshStandardMaterial({map:tag,roughness:.65})})
  b.box('shell',0x116047,0,.213,0,.039,.326,3.178,.004)
  b.box('shell',0x8cb487,0,.377,0,.038,.006,3.166)
  for(const sign of sides){
    b.box('shell',0x144735,0,.028,sign*.811,.039,.056,1.548)
    const x=sign*.024
    // Eight data ICs, one ECC IC. The index dots go on the pin-one corner.
    for(let i=-4;i<=4;i++) {
      const z=i*.346
      b.box('shell',0x202731,sign*.038,.204,z,.045,.188,.289,.006)
      b.cyl('shell',iron,sign*.061,.273,z+sign*.115,.008,.002,0,q)
      b.box('shell',0xd2d5c5,x,.332,z-.121,.003,.008,.033)
      for(const k of [-1,0,1]){
        const p=z+k*.052
        b.box('shell',steel,x,.334,p,.015,.024,.034)
        b.box('shell',0xad8857,x,.334,p,.018,.025,.021)
        b.box('shell',0x33815a,x,.086,p,.002,.026,.006)
      }
    }
    for(let i=0;i<144;i++){
      const z=(i-71.5)*.0217
      if(Math.abs(z)>.036)b.box('shell',0xeab54c,sign*.021,.036,z,.004,.064,.015)
    }
    b.box('shell',pearl,sign*.063,.204,0,.005,.209,.834,.002)
    b.plane('tag',sign*.066,.204,0,.831,.206,0,sign*q)
  }
  b.finish(false)
  return stick
}

function ramDeck(root,mats,glow) {
  const stick=memoryStick(root,mats)
  // The housing and clips are symmetric. Turning the assembly around Y puts
  // the lifted card on the outside edge of either memory bank.
  const base=new Batch(root,mats)
  base.box('shell',ink,.43,.004,0,.148,.025,3.293,.01)
  for(const s of sides)base.box('shell',iron,.43+s*.064,.018,0,.019,.028,3.287,.004)
  // An antistatic service rail spans the gap between the two center DIMMs.
  // Its tread is flush with the simulated walking surface.
  base.box('shell',carbon,0,-.007,0,.306,.017,3.14,.006)
  for(const k of sides){
    base.box('shell',iron,k*.142,.001,0,.017,.006,3.12,.002)
    base.box('shell',steel,k*.105,.002,0,.005,.003,3.12)
    for(let i=0;i<14;i++){
      const z=k*(.222+i*.095)
      for(const s of sides)base.box('shell',ink,s*.063,.002,z,.052,.002,.022)
    }
  }
  const levers=[]
  const indicators=[]
  for(const s of [1,-1,0]){
    const z=1.73*s
    const light=basic(idle)
    const b=new Batch(root,{...mats,light})
    if(s){
      base.box('shell',carbon,.095,-.01,z,.739,.027,.403,.012)
      base.box('shell',ink,0,-.003,z,.462,.015,.355,.007)
      base.box('shell',iron,.43,.047,z,.132,.111,.235,.021)
      base.box('shell',pearl,.43,.107,z,.125,.042,.128,.013)
      const pivot=group(root,0,-.006,z+s*.146)
      pivot.scale.y=.72
      levers.push(pivot)
      const arm=new Batch(pivot,{...mats,light})
      for(const k of sides){
        const x=k*.212
        base.box('shell',iron,x,.012,z,.065,.033,.372,.012)
        base.cyl('shell',steel,x,.012,z+s*.146,.032,.09,0,q)
        base.cyl('shell',carbon,x+k*.046,.012,z+s*.146,.018,.005,0,q)
        screw(base,x,.029,z-s*.124,.016)
        // The lower turns of the spring retract inside the socket.
        for(let j=0;j<4;j++)arm.cyl('shell',steel,x*.53,-.02-j*.013,-s*.227,.035,.008)
        arm.box('shell',carbon,x*.8,0,-s*.149,.041,.036,.304,.014)
        arm.box('light',0xffffff,x*.8,.019,-s*.152,.018,.01,.262,.004)
      }
      arm.cyl('shell',steel,0,.011,0,.022,.402,0,q)
      arm.box('shell',0xdbdfdf,0,.002,-s*.151,.318,.024,.29,.012)
      arm.box('shell',carbon,0,.014,-s*.128,.286,.014,.186,.006)
      for(const k of sides){
        arm.box('light',0xffffff,k*.046,.023,-s*.131,.134,.005,.036,0,0,-s*k*.54)
      }
      for(let k=0;k<3;k++)arm.box('shell',steel,0,.018,-s*(.245+k*.018),.245,.008,.009)
      arm.finish(false)
    }else{
      base.box('shell',carbon,.109,-.006,0,.652,.023,.352,.011)
      base.box('shell',ink,0,.005,0,.379,.01,.293,.004)
      for(const k of sides){
        b.box('light',0xffffff,k*.173,.012,0,.014,.005,.267)
        for(const j of sides)b.box('light',0xffffff,k*.075,.013,.043*j,.031,.005,.111,0,0,k*j*.6)
        // A row of pilot lamps confirms continuity along the whole rail.
        for(let n=0;n<7;n++)b.box('light',0xffffff,.119,.005,k*(.262+n*.192),.012,.003,.058)
        screw(base,.297,.006,k*.117,.018)
      }
      b.finish(false)
    }
    indicators.push(light)
  }
  base.finish(false)
  const halo=new T.Sprite(new T.SpriteMaterial({map:glow,color:active,toneMapped:false,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  root.add(halo)
  halo.scale.setScalar(.79)
  return (state,dt,t,reset,player)=>{
    const reverse=root.position.x<0
    root.rotation.y=reverse?Math.PI:0
    const {phase=0,seat=0}=state
    const travel=seat*seat*(3-2*seat)
    stick.position.set(.43,-.366*travel,reverse?.01:-.01)
    stick.rotation.z=-.056*(1-travel)
    for(let i=0;i<3;i++){
      const index=i===2?2:reverse?1-i:i
      const done=phase>index
      indicators[i].color.setHex(done?locked:phase===index?active:idle)
      if(i===2)continue
      // The sprung grip yields beneath a boot, then locks fully flush.
      const pressure=player?.grounded?1-T.MathUtils.smoothstep(
        Math.hypot(player.x-root.position.x,player.z-(index===0?.08:-3.38)),.17,.31):0
      const target=done?0:(i===0?1:-1)*(.247-.212*pressure)
      const rot=levers[i].rotation
      rot.x=reset?target:damp(rot.x,target,dt)
    }
    halo.position.set(0,phase<2?.074:.026,phase<2?(phase===0?1:-1)*(reverse?-1:1)*1.73:reverse?.01:-.01)
    halo.material.color.setHex(phase>2?locked:active)
    halo.material.opacity=phase>2?.35+.52*Math.sin(Math.PI*seat):.18+.075*Math.sin(t*5.5)
  }
}

function supplies(root,mats) {
  const base=new Batch(root,mats)
  base.box('shell',iron,0,-.005,0,1.968,.012,.737,.006)
  base.box('shell',carbon,0,-.002,0,.526,.01,.721,.004)
  const pedals=[]
  for(const s of sides) {
    const x=s*.605
    for(let i=-4;i<=4;i++)base.box('shell',iron,s*.178,.003,i*.073,.038,.003,.028)
    base.box('shell',steel,s*.133,.003,0,.007,.003,.67)
    const color=s<0?0xff6805:0x1d64f3
    base.box('shell',ink,x,.003,0,.743,.018,.717,.009)
    base.box('shell',iron,x,.008,0,.72,.013,.683,.006)
    base.box('shell',ink,x,.014,0,.664,.006,.624,.003)
    const pedal=group(root,x)
    pedals.push(pedal)
    const p=new Batch(pedal,mats)
    p.box('shell',carbon,0,-.024,0,.606,.042,.564,.019)
    p.box('shell',color,0,-.012,0,.578,.025,.545,.012)
    // White enamel inlaid into each raised rubber tread.
    p.box('shell',0xffffff,0,.002,0,.3,.005,.067,.002)
    if(s>0)p.box('shell',0xffffff,0,.003,0,.067,.005,.302,.002)
    for(const k of sides){
      for(const j of sides){
        screw(base,x+k*.333,.016,j*.311,.018)
        for(let n=0;n<3;n++)p.cyl('shell',steel,k*.295,-.025-n*.009,j*.173,.026,.006)
      }
      for(let i=-4;i<=4;i++){
        p.box('shell',s<0?0xe65000:0x134ec9,i*.052,.002,k*.217,.026,.006,.056)
      }
      base.box('shell',steel,x+k*.323,.017,0,.018,.012,.229,.006)
    }
    p.finish(false)
  }
  // The instrument is canted toward the treads. A sliding white cursor shows
  // instantaneous A load and a second row fills while balance is maintained.
  const gauge=group(root,0,.106,-.69)
  gauge.rotation.x=.51
  base.box('shell',carbon,0,.021,-.72,1.909,.062,.343,.021)
  const b=new Batch(gauge,mats)
  b.box('shell',iron,0,-.024,0,1.947,.071,.37,.023)
  b.box('shell',ink,0,.01,0,1.812,.027,.324,.012)
  b.box('shell',0x233041,0,.026,.113,1.426,.005,.039)
  for(const s of sides){
    screw(b,s*.924,.012,0,.025)
    b.box('shell',pearl,s*.771,.027,.003,.073,.009,.016)
    if(s>0)b.box('shell',pearl,s*.771,.027,.003,.016,.009,.073)
    b.box('shell',0x6dffb4,s*.093,.026,0,.011,.005,.193)
  }
  for(let i=-10;i<=10;i++)b.box('shell',steel,i*.071,.026,-.108,.006,.006,i%5?.018:.038)
  b.finish(false)
  base.finish(false)
  const count=25
  const bars=new T.InstancedMesh(new T.BoxGeometry(.046,.008,.113),basic(0xffffff),count)
  const m=new T.Matrix4()
  for(let i=0;i<count;i++){
    bars.setMatrixAt(i,m.makeTranslation((i-12)*.057,.028,-.005))
    bars.setColorAt(i,bars.material.color)
  }
  gauge.add(bars)
  const cursor=new T.Mesh(new T.BoxGeometry(.017,.014,.178),basic(0xffffff))
  cursor.position.set(0,.036,-.008)
  const stable=new T.Mesh(new T.BoxGeometry(1.42,.007,.034),basic(locked))
  stable.position.set(0,.033,.113)
  gauge.add(cursor,stable)
  const dim=new T.Color(0x283648),blue=new T.Color(0x429eff),orange=new T.Color(0xff8022)
  const green=new T.Color(locked),target=new T.Color(0x146451)
  let last=-1
  return (state,dt,t,reset)=>{
    const {plate=0,hold=0,load=50}=state
    for(let i=0;i<2;i++){
      const y=plate===sides[i]?.017:.062
      const p=pedals[i].position
      p.y=reset?y:damp(p.y,y,dt)
    }
    cursor.position.x=(load-50)*.01368
    stable.scale.x=Math.min(1,hold/1.5)
    stable.visible=hold>0
    const complete=hold>=1.5
    const current=complete?count:Math.round(load*.24)
    if(current===last)return
    last=current
    for(let i=0;i<count;i++){
      const on=i>=Math.min(12,current)&&i<=Math.max(12,current)
      const color=on?(i<11?orange:i>13?blue:green):Math.abs(i-12)<2?target:dim
      bars.setColorAt(i,complete?green:color)
    }
    bars.instanceColor.needsUpdate=true
  }
}

export function fieldKit(scene,glow) {
  const mats={shell:new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.32})}
  const ram=group(scene,0,1.27,-1.65)
  const power=group(scene,0,1.47,-7.49)
  const memory=ramDeck(ram,mats,glow)
  const balance=supplies(power,mats)
  ram.visible=power.visible=false
  let owner=null,previous=null,lastField=null,completed=null
  return {tick(game,dt,time){
    const job=game.job
    const state=game.field
    // The simulation changes objectives as soon as a repair succeeds. Keep
    // the finished hardware under the engineer until they leave the deck.
    if(owner!==game)completed=null
    else if(previous!==job&&game.grace&&lastField?.active){
      if(previous?.type==='ram')completed={job:previous,phase:3,seat:1}
      if(previous?.type==='psu')completed={job:previous,hold:1.5,load:lastField.load}
    }
    if(completed&&!game.grace&&(game.flying||Math.abs(game.player.x-completed.job.x)>1.2||
       Math.abs(game.player.z-completed.job.z)>2.4))completed=null
    const ramActive=job?.type==='ram'
    const powerActive=job?.type==='psu'&&(!job.fire||!!state)
    ram.visible=ramActive||completed?.job.type==='ram'
    power.visible=powerActive||completed?.job.type==='psu'
    if(ram.visible){
      ram.position.x=(ramActive?job:completed.job).x
      memory(ramActive?state??{}:completed,dt,time,ramActive&&previous!==job,game.player)
    }
    if(power.visible){
      power.position.x=(powerActive?job:completed.job).x
      balance(powerActive?state??{}:completed,dt,time,powerActive&&previous!==job)
    }
    owner=game
    lastField=state
    previous=job
  }}
}
