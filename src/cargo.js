import { sparePad } from './tasks.js'
import * as T from 'three'
import { texture } from './materials.js'
import { driveHome,HardwareBatch } from './hardware.js'
import { clamp } from './simulation.js'

const PI=Math.PI, q=PI/2, sides=[-1,1]
const navy=0x161f34, carbon=0x090f1a, iron=0x41506a, steel=0x9cacc2
const pearl=0xe7edfb, orange=0xff6212, cyan=0x5af1ff, mint=0x58ffb5, red=0xff372b
const gripHeight=.78
const mountDepth=.045
const glowMaterial=color=>new T.MeshBasicMaterial({color,toneMapped:false})

function deckTexture(){
  return texture(768,1024,(c,w,h)=>{
    const shade=c.createLinearGradient(0,0,w,h)
    shade.addColorStop(0,'#323e51')
    shade.addColorStop(.45,'#192334')
    shade.addColorStop(1,'#303d50')
    c.fillStyle=shade
    c.fillRect(0,0,w,h)
    c.strokeStyle='#8596ab'
    c.lineWidth=3
    c.strokeRect(79,110,w-158,h-220)
    c.strokeStyle='#080f1c'
    c.lineWidth=7
    c.strokeRect(88,119,w-176,h-238)
    // Die-cut anti-slip strips along both edges of the service platform.
    for(const side of sides){
      c.save()
      if(side===1){c.translate(w,0);c.scale(-1,1)}
      c.beginPath()
      c.rect(12,67,45,h-134)
      c.clip()
      c.fillStyle='#05090e'
      c.fillRect(0,0,68,h)
      c.fillStyle='#ffac24'
      for(let i=0;i<17;i++){
        c.beginPath()
        c.moveTo(0,i*64)
        c.lineTo(64,i*64+40)
        c.lineTo(64,i*64+74)
        c.lineTo(0,i*64+34)
        c.fill()
      }
      c.restore()
    }
    c.translate(w/2,h/2)
    c.strokeStyle='#8395a7'
    c.lineWidth=5
    c.setLineDash([32,12])
    c.beginPath()
    c.arc(0,0,192,0,PI*2)
    c.stroke()
    c.setLineDash([])
    c.lineWidth=3
    c.beginPath()
    c.arc(0,0,157,0,PI*2)
    c.stroke()
    c.fillStyle='#c4d3e5'
    c.fillRect(-18,-86,36,172)
    c.fillRect(-86,-18,172,36)
    c.font='bold 38px monospace'
    c.textAlign='center'
    c.fillText('NVMe   /   04',0,298)
    for(const s of sides)for(const a of sides){
      c.fillStyle='#c9d2dc'
      c.fillRect(s*256,a*321,-s*66,a*8)
      c.fillRect(s*256,a*321,-s*8,-a*66)
    }
  })
}

function signTexture(title){
  return texture(768,132,(c,w,h)=>{
    c.fillStyle='#071422'
    c.fillRect(0,0,w,h)
    c.shadowBlur=18
    c.shadowColor='#38ccff'
    c.textAlign='center'
    c.font='bold 96px Arial,sans-serif'
    c.fillStyle='#eaffff'
    c.fillText(title,w/2,101)
    c.fillStyle='#65f8ff'
    for(const x of [92,w-92]){
      c.fillRect(x-9,28,18,76)
      c.fillRect(x-38,57,76,18)
    }
  })
}

function serviceStation(scene,mats,glow,title='SERVICE'){
  const pad=new T.Group()
  pad.name='Service station'
  pad.visible=false
  pad.position.set(-8,1.55,.1)
  scene.add(pad)
  const b=new HardwareBatch(pad,{
    ...mats,
    deck:new T.MeshStandardMaterial({map:deckTexture(),roughness:.59,metalness:.2}),
    sign:new T.MeshBasicMaterial({map:signTexture(title),toneMapped:false})
  })
  const box=b.box.bind(b)
  box('body',navy,0,-.287,0,3.01,.438,4.076,.11)
  box('body',steel,0,-.085,0,3.092,.127,4.176,.046)
  box('body',iron,0,-.037,0,3.06,.061,4.133,.02)
  b.plane('deck',0,0,0,3.035,4.106)
  // The pad slides out on a pair of supports attached to the inner chassis.
  for(const s of sides){
    box('body',carbon,.19,-.497,s*1.29,3.17,.156,.278,.049)
    box('body',steel,1.552,-.318,s*1.29,.392,.411,.298,.034)
    box('body',navy,1.57,-.299,s*1.29,.131,.426,.337,.032)
    box('body',navy,s*1.515,-.17,0,.089,.32,3.818,.035)
    box('guides',0xffffff,s*1.56,-.116,0,.016,.045,3.41)
    box('guides',0xffffff,0,-.215,s*2.039,2.27,.036,.032)
    box('body',carbon,0,-.304,s*2.037,2.43,.139,.048)
    for(let n=-8;n<=8;n++)box('body',iron,n*.132,-.302,s*2.068,.039,.121,.026,0,0,0,-.23)
    for(const a of sides){
      box('body',navy,a*1.374,-.13,s*1.967,.354,.394,.299,.043)
      b.cyl('body',steel,a*1.374,.067,s*1.967,.082,.031)
      b.cyl('guides',0xffffff,a*1.374,.087,s*1.967,.06,.021)
      box('guides',0xffffff,a*1.26,.009,s*1.372,.039,.018,.437)
      box('guides',0xffffff,a*1.073,.009,s*1.591,.412,.018,.039)
      for(let k=0;k<3;k++)box('body',steel,a*1.557,-.234,s*(.347+k*.182),.041,.129,.058)
    }
  }
  // The illuminated sign stays visible when the replacement fills the pad.
  box('body',iron,0,.22,-1.942,2.516,.556,.182,.048)
  box('body',carbon,0,.226,-1.942,2.466,.477,.196,.028)
  b.plane('sign',0,.225,-1.84,2.353,.412,0)
  b.plane('sign',0,.225,-2.044,2.353,.412,0,PI)
  b.plane('sign',0,.01,1.826,2.152,.356)
  for(const s of sides){
    box('body',orange,s*1.247,.205,-1.942,.093,.57,.202,.028)
    box('guides',0xffffff,s*1.247,.445,-1.942,.094,.044,.206)
  }
  b.finish(false)
  const lamps=new T.BufferGeometry()
  const locations=[]
  for(const s of sides)for(const a of sides)locations.push(1.374*s,.117,1.967*a)
  lamps.setAttribute('position',new T.Float32BufferAttribute(locations,3))
  const light=new T.PointsMaterial({map:glow,size:1.82,depthWrite:false,transparent:true,
    blending:T.AdditiveBlending,opacity:.65,toneMapped:false})
  light.color=mats.guides.color
  pad.add(new T.Points(lamps,light))
  return pad
}

// Each arm has the same geometry. Instance its three links independently so
// their hinges can articulate without scaling any of the mechanical parts.
function threeLinks(root,materials,draw){
  const source=new T.Group()
  const b=new HardwareBatch(source,materials)
  draw(b)
  b.finish(false)
  const parts=source.children.map(mesh=>{
    const inst=new T.InstancedMesh(mesh.geometry,mesh.material,3)
    inst.frustumCulled=false
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(inst)
    return inst
  })
  const transform=new T.Matrix4(),tilt=new T.Matrix4()
  return (i,yaw,r,y,angle)=>{
    transform.makeRotationY(yaw)
    transform.setPosition(r*Math.cos(yaw),y,-r*Math.sin(yaw))
    transform.multiply(tilt.makeRotationZ(angle))
    for(const piece of parts){
      piece.setMatrixAt(i,transform)
      if(i===2)piece.instanceMatrix.needsUpdate=true
    }
  }
}

function grapple(parent,mats){
  const root=new T.Group()
  root.name='Three-jaw grapple'
  parent.add(root)
  const b=new HardwareBatch(root,mats)
  for(const [finish,color,y,r,h] of [
    ['body',navy,.474,.205,.108],['body',steel,.525,.226,.029],
    ['body',pearl,.589,.203,.106],['body',orange,.644,.174,.047],
    ['body',iron,.686,.103,.067],['guides',0xffffff,.726,.105,.023],
    ['body',carbon,.761,.077,.067]
  ])b.cyl(finish,color,0,y,0,r,h)
  b.finish(false)

  const first=.694,second=.649,shoulder=.167,pivot=.549
  function joint(b,x,r){
    b.cyl('body',carbon,x,0,0,r,.153,q)
    b.cyl('body',steel,x,0,0,r*.77,.17,q)
    b.cyl('body',iron,x,0,0,r*.46,.178,q)
  }
  const upper=threeLinks(root,mats,b=>{
    b.box('body',navy,first*.5,0,0,first,.102,.105,.027)
    b.box('body',pearl,.32,.034,0,.446,.126,.145,.036)
    b.box('body',orange,.245,.036,0,.074,.13,.151,.022)
    b.box('body',iron,.462,.039,0,.044,.128,.149,.018)
    b.cyl('body',steel,first*.5,-.083,0,.023,first*.93,0,q)
    joint(b,0,.079)
  })
  const lower=threeLinks(root,mats,b=>{
    b.box('body',iron,second*.51,0,0,second*.97,.099,.105,.027)
    b.box('body',orange,.299,.013,0,.41,.147,.157,.035)
    for(let i=0;i<3;i++)b.box('body',carbon,.228+i*.072,.013,0,.024,.149,.161,0,0,0,-.22)
    b.cyl('body',steel,.326,-.091,0,.019,second*.91,0,q)
    joint(b,0,.094)
  })
  const shoe=threeLinks(root,mats,b=>{
    b.box('body',carbon,-.062,-.051,0,.222,.084,.149,.021,0,0,.36)
    b.box('body',steel,-.127,-.072,0,.157,.063,.185,.018)
    b.box('guides',0xffffff,-.127,-.096,0,.127,.026,.174)
    joint(b,0,.068)
  })
  let previousGrip=-1
  function articulate(grip){
    if(grip===previousGrip)return
    previousGrip=grip
    // Closed tips line up with the three contact shoes on the drive. Solve
    // the elbow analytically for fixed-length links and a level end plate.
    const open=1-grip
    const tx=1.127+.304*open,ty=.136+.235*open
    const dx=tx-shoulder,dy=ty-pivot,d=Math.hypot(dx,dy)
    const angle=Math.atan2(dy,dx)+Math.acos(clamp((first*first+d*d-second*second)/(2*first*d),-1,1))
    const ex=shoulder+first*Math.cos(angle),ey=pivot+first*Math.sin(angle)
    for(let i=0;i<3;i++){
      const yaw=q+i*2*PI/3
      upper(i,yaw,shoulder,pivot,angle)
      lower(i,yaw,ex,ey,Math.atan2(ty-ey,tx-ex))
      shoe(i,yaw,tx,ty,open*.43)
    }
  }
  return {root,articulate}
}

function hoist(parent,mats,scene){
  const cable=new T.Group()
  cable.name='Hoist cable'
  parent.add(cable)
  const b=new HardwareBatch(cable,mats)
  b.cyl('body',steel,0,0,0,.015,1)
  for(const s of sides){
    const r=s===1?.033:.047
    b.cyl('body',navy,0,s*.449,0,r,.106)
    b.cyl('body',orange,0,s*.419,0,r+.003,.042)
    b.cyl('body',iron,0,s*.351,0,.023,.063)
  }
  b.finish(false)
  const up=new T.Vector3(0,1,0)
  const vector=new T.Vector3()
  let ship
  return (player,base,size)=>{
    // Follow the bob and bank of the visible hull, including on tight turns.
    ship??=scene.getObjectByName('SRE rescue craft')
    if(ship?.visible)vector.set(0,-mountDepth,0).applyQuaternion(ship.quaternion).add(ship.position)
    else vector.set(player.x,player.y-mountDepth,player.z)
    vector.sub(base)
    const length=vector.length()
    cable.position.copy(base).addScaledVector(vector,.5)
    cable.scale.set(size,length,size)
    cable.visible=length>.014
    if(cable.visible)cable.quaternion.setFromUnitVectors(up,vector.normalize())
  }
}

export function cargoRig(scene,glow){
  const drive=scene.getObjectByName(driveHome.name)
  const status=drive.getObjectByName('Drive indicator').material
  const mats={
    body:new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.333}),
    guides:glowMaterial(cyan)
  }
  const service=serviceStation(scene,mats,glow)
  const suspended=new T.Group()
  suspended.visible=false
  scene.add(suspended)
  const claw=grapple(suspended,mats)
  const rigging=hoist(suspended,mats,scene)
  const hook=new T.Vector3()
  const flare=new T.Sprite(new T.SpriteMaterial({map:glow,depthWrite:false,blending:T.AdditiveBlending,
    transparent:true,toneMapped:false}))
  flare.scale.set(.875,.875,.875)
  flare.position.set(.91,.04,-1.17)
  drive.add(flare)
  const supply=serviceStation(scene,{...mats,guides:glowMaterial(mint)},glow,'SPARE')
  supply.position.z=sparePad.z
  const spare=drive.clone()
  const spareGlow=spare.getObjectByName('Drive indicator')
  spareGlow.material=glowMaterial(mint)
  const lamp=spare.children.find(o=>o.isSprite)
  lamp.material=lamp.material.clone()
  lamp.material.color.set(mint)
  spare.position.copy(sparePad)
  scene.add(spare)
  return {tick(game,dt,time){
    const state=game.cargo
    const active=!!state
    const deploy=clamp(state?.deploy??1,0,1)
    spare.visible=supply.visible=service.visible=active
    if(active){
      if(!state.fresh)spare.position.copy(sparePad)
      else spare.position.set(-8,1.83,.1)
      lamp.material.color.set(state.fresh?red:mint)
      spareGlow.material.color.copy(lamp.material.color)
    }
    suspended.visible=active&&deploy>.005
    drive.position.copy(state?.drive??driveHome)
    const tilt=state?.attached ? .16*clamp((drive.position.y-1.88)*2,0,1) : 0
    drive.rotation.set(clamp((state?.swayZ??0)*tilt,-.09,.09),0,clamp(-(state?.swayX??0)*tilt,-.09,.09))
    const faulty=active&&!state.fresh
    status.color.set(faulty?red:mint)
    flare.material.color.copy(status.color)
    flare.material.opacity=faulty?.66+.26*Math.sin(7*time):.41
    if(!active)return
    mats.guides.color.set(cyan)
      .multiplyScalar(.88+.12*Math.sin(time*4))
    if(!suspended.visible)return
    const gripper=state.claw
    // Pay out the cable as the arms unfold below the hull.
    claw.root.position.copy(game.player)
    claw.root.position.y-=mountDepth
    claw.root.position.lerp(gripper,deploy)
    claw.root.rotation.copy(drive.rotation)
    const height=clamp((game.player.y-mountDepth-.022-gripper.y)/gripHeight,.22,1)
    claw.root.scale.set(deploy,deploy*height,deploy)
    claw.articulate(clamp(gripper.grip,0,1))
    hook.set(0,gripHeight*height*deploy,0).applyQuaternion(claw.root.quaternion).add(claw.root.position)
    rigging(game.player,hook,deploy)
  }}
}
