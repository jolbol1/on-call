import * as T from 'three'
import { texture } from './materials.js'
import { HardwareBatch } from './hardware.js'

const PI=Math.PI,q=PI/2
const ports=[-1.23,-.41,.41,1.23], sides=[-1,1]
const bayZ=-9.03,deck=1.36
const anchor=new T.Vector3(-.24,.046,-6.52-bayZ)
const loose=new T.Vector3(0,.061,-7.28-bayZ)
const parked=new T.Quaternion().setFromEuler(new T.Euler(0,PI-.26,0))
const vertical=new T.Quaternion().setFromEuler(new T.Euler(q,PI,0,'YXZ'))
const graphite=0x303748,black=0x0c1019,ink=0x050911
const chrome=0xc8d4e4,steel=0x74869c,gold=0xf5b548
const blue=0x0088e7,ice=0x62dcff,live=0x39ffe0,dead=0xff8338
const smooth=T.MathUtils.smoothstep

function materials(){
  const digits=texture(768,192,c=>{
    c.fillStyle='#0a111d'
    c.fillRect(0,0,768,192)
    c.fillStyle='#f1ffff'
    c.textAlign='center'
    c.font='bold 160px Arial, sans-serif'
    for(let i=0;i<4;i++)c.fillText(i+1,i*192+96,152)
  })
  return {
    metal:new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.59}),
    body:new T.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.13}),
    lens:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
    print:new T.MeshBasicMaterial({map:digits,toneMapped:false}),
    clear:new T.MeshStandardMaterial({color:0xafdfff,roughness:.17,metalness:.17,
      transparent:true,depthWrite:false,opacity:.23})
  }
}

// The opening is wide at the pins, with a narrower, stepped key for the latch.
// Its local XY plane faces straight up once it is mounted on the NIC.
function insulator(){
  const outline=new T.Shape([[-.132,-.108],[.132,-.108],[.132,.108],[-.132,.108]].map(([x,y])=>new T.Vector2(x,y)))
  const key=[[-.089,.063],[.089,.063],[.089,-.052],[.05,-.052],[.05,-.072],
    [.034,-.072],[.034,-.094],[-.034,-.094],[-.034,-.072],[-.05,-.072],
    [-.05,-.052],[-.089,-.052]]
  outline.holes.push(new T.Path(key.map(([x,y])=>new T.Vector2(x,y))))
  return new T.ExtrudeGeometry(outline,{depth:.116,bevelThickness:.003,bevelSize:.003,bevelSegments:1})
}

function socket(b,x,i,insert){
  const box=b.box.bind(b)
  // A dark floor and four folded walls leave a real cavity for the plug.
  box('body',black,x,.003,0,.402,.045,.333,.017)
  box('metal',steel,x,.025,0,.364,.018,.291,.008)
  box('body',ink,x,.035,0,.315,.009,.244)
  b.add(insert,'body',0x171b24,x,.036,0,1,1,1,-q)
  for(const s of sides){
    box('metal',chrome,x+s*.148,.092,0,.034,.123,.258,.009)
    box('metal',chrome,x,.092,s*.12,.263,.123,.024,.009)
    box('metal',steel,x+s*.171,.084,0,.014,.077,.119)
    box('metal',chrome,x+s*.179,.086,0,.005,.021,.108)
    box('metal',0xacbdcf,x+s*.102,.151,0,.013,.009,.067)
    box('body',black,x+s*.109,.157,-.085,.066,.017,.037,.008)
    box('lens',0xffffff,x+s*.109,.168,-.085,.051,.009,.023)
    box('lens',0xffffff,x+s*.109,.103,.133,.046,.013,.005)
  }
  for(let pin=0;pin<8;pin++){
    const px=x+(pin-3.5)*.0184
    box('metal',gold,px,.094,-.052,.009,.088,.007,0,-.159)
    box('metal',0xffdd85,px,.141,-.059,.009,.017,.007)
    box('metal',0xcb8435,px,.043,-.035,.01,.008,.043)
  }
  // Raised, tilted number plates remain legible from both walking and map view.
  box('body',graphite,x,.076,-.244,.136,.133,.072,.014)
  box('metal',steel,x,.199,-.246,.219,.21,.046,.017,-.79)
  box('lens',0xffffff,x,.21,-.235,.212,.201,.031,.013,-.79)
  const panel=new T.PlaneGeometry(.19,.181)
  const uv=panel.attributes.uv
  for(let k=0;k<uv.count;k++)uv.setX(k,(i+.025+.95*uv.getX(k))/4)
  b.add(panel,'print',0xffffff,x,.222,-.223,1,1,1,-.79)
  box('body',black,x,.063,.149,.198,.057,.02,.009)
  box('lens',0xffffff,x,.068,.161,.147,.014,.004)
  box('lens',0xffffff,x,.03,.172,.129,.006,.01)
}

// A single color buffer drives the activity lights and the trim around each
// number. The live link also has a unique silhouette, a pulsing double ring.
function rack(root,mats,glow){
  const b=new HardwareBatch(root,mats), insert=insulator(), ranges=[]
  // A single low-profile shield secures all four jacks to the riser cover.
  // The return flange hides the shipping label underneath the active NIC.
  b.box('metal',steel,0,-.011,.214,3.49,.028,1.25,.013)
  b.box('body',graphite,0,.001,-.02,3.45,.016,.732)
  b.box('metal',chrome,0,.008,.353,3.434,.014,.021)
  for(const s of sides){
    for(let i=0;i<19;i++){
      const x=s*(.15+i*.075)
      b.box('body',black,x,.004,.59,.038,.005,.287,0,0,-s*.193)
      b.box('metal',0xabbed5,x+s*.022,.008,.59,.009,.005,.286,0,0,-s*.193)
    }
    for(const z of [-.286,.685]){
      const x=s*1.625
      b.cyl('body',black,x,.011,z,.065,.014)
      b.cyl('metal',chrome,x,.02,z,.045,.012)
      for(const angle of [0,q])b.box('body',black,x,.027,z,.053,.004,.011,0,0,angle+.36)
    }
  }
  ports.forEach((x,i)=>{
    const start=b.buffers.lens?.color.length/3||0
    socket(b,x,i,insert)
    ranges.push([start,b.buffers.lens.color.length/3])
  })
  const {x,y,z}=anchor
  b.box('body',black,x,.008,z,.234,.05,.135,.021)
  b.box('metal',chrome,x,.029,z,.216,.046,.124,.017)
  b.cyl('body',graphite,x,y,z+.015,.051,.107,q)
  b.cyl('body',blue,x,y,z-.04,.038,.084,q)
  for(const s of sides){
    b.cyl('metal',steel,x+s*.081,.051,z,.018,.014)
    b.box('body',black,x+s*.081,.059,z,.023,.002,.006)
    b.cyl('metal',chrome,x,y,z-.039+s*.023,.04,.009,q)
  }
  b.finish(false)
  const signal=root.children.find(o=>o.material===mats.lens).geometry.attributes.color
  const selected=new T.Group()
  root.add(selected)
  const rings=new HardwareBatch(selected,mats)
  rings.add(new T.RingGeometry(.263,.277,64),'lens',live,0,.014,0,1,1,1,-q)
  for(let k=0;k<4;k++){
    const arc=new T.RingGeometry(.299,.318,16,1,PI*k/2+.16,PI/2-.32)
    rings.add(arc,'lens',live,0,.015,0,1,1,1,-q)
  }
  for(const s of sides)rings.box('lens',live,s*.033,.019,.38,.09,.008,.023,0,0,-s*.58)
  rings.finish(false)
  const flash=new T.Sprite(new T.SpriteMaterial({map:glow,color:live,depthWrite:false,
    toneMapped:false,blending:T.AdditiveBlending}))
  flash.position.set(0,.173,.043)
  selected.add(flash)
  const color=new T.Color()
  let previous=-1
  return (port,time,finished)=>{
    selected.visible=!finished
    if(previous!==port){
      previous=port
      ranges.forEach(([start,end],i)=>{
        color.set(i===port?live:dead)
        for(let j=start;j<end;j++)signal.setXYZ(j,color.r,color.g,color.b)
      })
      signal.needsUpdate=true
      selected.position.x=ports[port]
    }
    const pulse=.5+.5*Math.sin(4.8*time)
    flash.material.opacity=.37+.23*pulse
    flash.scale.setScalar(.49+.06*pulse)
    selected.scale.set(1+pulse*.077,1,1+pulse*.077)
  }
}

function terminal(root,mats){
  const plug=new T.Group()
  plug.name='RJ45 plug'
  root.add(plug)
  const b=new HardwareBatch(plug,mats),box=b.box.bind(b)
  // +Z points down the cable's mating axis. A clear jacket reveals the eight
  // colored cores, the crimp bar and the plated ends of the contacts.
  box('body',0x7395ae,0,-.014,.069,.149,.047,.144,.011)
  box('body',graphite,0,.01,.066,.131,.008,.129)
  const cores=[0xffefdd,0xff7026,0xdcffe7,0x287bff,0xe6efff,0x21c26c,0xfff5d8,0xa85d38]
  for(let k=0;k<8;k++){
    const x=(k-3.5)*.0184
    box('body',cores[k],x,.024,.029,.013,.019,.079)
    box('metal',gold,x,.032,.106,.011,.023,.076)
    box('lens',0xffcf6b,x,.045,.112,.009,.003,.061)
    box('metal',0xffdf99,x,.017,.144,.01,.044,.004)
  }
  box('clear',0xffffff,0,.012,.069,.155,.076,.154,.009)
  for(const s of sides){
    box('metal',chrome,s*.074,.007,.07,.008,.076,.138)
    box('lens',0xe6fbff,s*.075,.046,.066,.003,.003,.106)
  }
  box('clear',0xffffff,0,-.053,.041,.054,.018,.163,0,.25)
  box('body',0x9ac9dc,0,-.068,-.027,.05,.014,.05,0,.25)
  box('body',0x075ea5,0,0,-.039,.156,.107,.077,.021)
  box('body',blue,0,0,-.079,.132,.102,.068,.017)
  box('lens',ice,0,0,-.075,.143,.108,.012)
  b.cyl('body',0x10598c,0,0,-.154,.036,.13,q)
  for(let i=0;i<5;i++)b.cyl('body',blue,0,0,-.11-i*.022,.055-i*.004,.014,q)
  b.finish(false)
  return plug
}

// Sweep the same short ribbon of rings along a moving centerline. Transporting
// the frame from ring to ring prevents twists as the plug turns upright.
function lead(root,mats){
  const steps=42,radial=10,radius=.019
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array((steps+1)*radial*3),3)
  const normal=new T.BufferAttribute(new Float32Array(position.array.length),3)
  geometry.setAttribute('position',position.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('normal',normal.setUsage(T.DynamicDrawUsage))
  const colors=[],indices=[],circle=[]
  for(let j=0;j<radial;j++)circle.push([Math.cos(j*PI*2/radial),Math.sin(j*PI*2/radial)])
  for(let i=0;i<=steps;i++)for(let j=0;j<radial;j++){
    const a=i*radial+j,b=i*radial+(j+1)%radial
    if(i<steps)indices.push(a,b,a+radial,b,b+radial,a+radial)
    colors.push(...new T.Color(j===0?0x7bdfff:j===1?0x177de7:0x009ff7).toArray())
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const wire=new T.Mesh(geometry,mats.body)
  wire.name='Ethernet cable'
  wire.frustumCulled=false
  root.add(wire)
  const shadow=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:0x030c20,transparent:true,opacity:.44,depthWrite:false
  }))
  shadow.scale.y=.001
  shadow.position.y=-.005
  shadow.frustumCulled=false
  root.add(shadow)

  const knots=Array.from({length:8},()=>new T.Vector3())
  const curve=new T.CatmullRomCurve3(knots)
  const [start,exit,a,b,bend,crown,tail,end]=knots
  start.copy(anchor)
  exit.copy(anchor)
  exit.z-=.15
  const points=Array.from({length:steps+1},()=>new T.Vector3())
  const along=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3()
  const towardAnchor=new T.Vector3(),lift=new T.Vector3()
  const last=new T.Vector3(Infinity,0,0)
  return (plug,bank)=>{
    tail.set(0,0,-.322).applyQuaternion(plug.quaternion).add(plug.position)
    if(tail.distanceToSquared(last)<1e-10)return
    last.copy(tail)
    end.set(0,0,-.21).applyQuaternion(plug.quaternion).add(plug.position)
    // Keep slack near the fixed strain relief even at the furthest socket.
    const slack=Math.min(.18,start.distanceTo(end)*.14)
    a.lerpVectors(start,end,.34)
    b.lerpVectors(start,end,.65)
    a.x+=slack
    a.y=.009+Math.max(0,end.y-.25)*.09
    b.x-=slack*.53
    b.y=.014+Math.max(0,end.y-.09)*.23
    // Curl back towards the strain relief as the plug rotates. The rounded
    // bend stays clear of the outer wall instead of folding back on itself.
    const verticality=smooth((tail.y-end.y)/.112,0,1)
    towardAnchor.subVectors(start,end).setY(0).normalize()
    lift.copy(end).addScaledVector(towardAnchor,.352)
    lift.y+=.048
    bend.lerpVectors(b,tail,.34).lerp(lift,verticality)
    lift.copy(end).addScaledVector(towardAnchor,.121)
    lift.y+=.184
    crown.lerpVectors(b,tail,.68).lerp(lift,verticality)
    shadow.visible=Math.abs(end.x)<1.86&&end.z>-.85&&end.z<2.64
    for(let i=0;i<=steps;i++){
      const t=i/steps,v=curve.getPoint(t,points[i])
      // The NIC's blue release tab, socket lip and the metal lid support the lead.
      const dx=Math.max(0,Math.abs(v.x-bank*.664)-.26)
      const dz=Math.max(0,Math.abs(v.z-2.02)-.255)
      const tab=.159*(1-smooth(Math.hypot(dx,dz),.027,.23))
      const socket=.171*(1-smooth(Math.abs(v.z),.17,.43))+.025*(1-smooth(v.z,.84,1))
      v.y=Math.max(v.y,(.008+tab+socket)*(1-smooth(t,.91,1)))
    }
    up.set(0,1,0)
    for(let i=0;i<=steps;i++){
      const p=points[i]
      along.subVectors(points[Math.min(steps,i+1)],points[Math.max(0,i-1)]).normalize()
      side.crossVectors(up,along).normalize()
      up.crossVectors(along,side).normalize()
      for(let j=0;j<radial;j++){
        const [c,s]=circle[j]
        const x=c*side.x+s*up.x,y=c*side.y+s*up.y,z=c*side.z+s*up.z
        const idx=i*radial+j
        position.setXYZ(idx,p.x+x*radius,p.y+y*radius,p.z+z*radius)
        normal.setXYZ(idx,x,y,z)
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}

export function networkKit(scene,glow){
  const root=new T.Group()
  root.visible=false
  root.name='Ethernet repair'
  scene.add(root)
  const mats=materials()
  const lights=rack(root,mats,glow)
  const plug=terminal(root,mats)
  const cable=lead(root,mats)
  const hand=new T.Vector3(),orientation=new T.Quaternion(),euler=new T.Euler()
  const source=new T.Vector3(),start=new T.Quaternion(),target=new T.Vector3()
  const shade=new T.Mesh(new T.PlaneGeometry(.46,.61),new T.MeshBasicMaterial({
    map:glow,transparent:true,depthWrite:false,color:0x050b1c
  }))
  shade.rotation.x=-q
  root.add(shade)
  let previous=-1,carry=0,angle=0
  return {tick(game,dt,time){
    // Keep the seated plug under the player after the next incident starts.
    const active=game.job?.type==='nic'
    const field=active?game.field:game.lastField
    const job=active?game.job:field?.job
    root.visible=job?.type==='nic'&&!!field&&(active||!game.flying)
    if(!root.visible){previous=-1;return}
    root.position.set(job.x,deck,bayZ)
    const {port,phase}=field
    lights(port,time,field.seat===1)
    if(phase===0){
      plug.position.copy(loose)
      plug.quaternion.copy(parked)
    }else{
      const p=game.player
      if(previous<1)angle=p.angle
      const turn=p.angle-angle
      angle+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*17))
      const s=Math.sin(angle),c=Math.cos(angle)
      hand.set(p.x-job.x+.107*c+.026*s,p.y-deck+.094,p.z-bayZ-.107*s+.026*c)
      orientation.setFromEuler(euler.set(-.1,angle,0,'YXZ'))
      if(phase===1){
        if(previous!==1)carry=previous===0?0:1
        carry=Math.min(1,carry+dt*5)
        const grab=smooth(carry,0,1)
        plug.position.lerpVectors(loose,hand,grab)
        plug.position.y+=.053*Math.sin(PI*grab)
        plug.quaternion.slerpQuaternions(parked,orientation,grab)
      }else{
        if(previous!==2){
          source.copy(previous===1?plug.position:hand)
          start.copy(previous===1?plug.quaternion:orientation)
          target.set(ports[port],.19,0)
        }
        // Align over the key before descending. The pins stop on the springs,
        // with the flexible latch and boot clear of the metalwork.
        const t=field.seat,align=smooth(t,.07,.69)
        plug.position.lerpVectors(source,target,align)
        plug.position.y=source.y+(.393-source.y)*smooth(t,0,.47)-.203*smooth(t,.67,1)
        plug.quaternion.slerpQuaternions(start,vertical,align)
      }
    }
    previous=phase
    cable(plug,Math.sign(job.x))
    shade.visible=phase<2&&Math.abs(plug.position.x)<1.77&&plug.position.z>-.74&&plug.position.z<2.53
    shade.position.set(plug.position.x,plug.position.z<.835?.012:-.005,plug.position.z)
    shade.material.opacity=.89/(1+Math.max(0,plug.position.y-.061)*6)
  }}
}
