import * as T from 'three'
import { Batch } from './materials.js'

const q=Math.PI/2,tau=2*Math.PI,sides=[-1,1]
const ink=0x091325,navy=0x243349,slate=0x536883,steel=0xc4d2e3
const gold=0xf8b635,ice=0xf1f7ff,cyan=0x33e7ff,green=0x63ffac
const blue=0x468aff,pink=0xff50d6,yellow=0xffc640
const light=(color,extra)=>new T.MeshBasicMaterial({color,toneMapped:false,...extra})
const unit=new T.Vector3(0,1,0)
const octagon=new T.CylinderGeometry(1,1,1,8)
const ring=new T.TorusGeometry(1,.052,6,48)
const pinRing=new T.TorusGeometry(1,.096,6,28)
const head=new T.ConeGeometry(.165,.214,8)
const v=new T.Vector3(),axis=new T.Vector3(),rotation=new T.Quaternion()
const mat=new T.Matrix4(),tint=new T.Color()

// Both finishes of a prefab share an instance transform. Each type of relay
// costs two draws regardless of how many stations are on the route.
function instances(root,mats,build,capacity=8){
  const source=new T.Group()
  const b=new Batch(source,mats)
  build(b)
  b.finish(false)
  const meshes=source.children.map(({geometry,material})=>{
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.frustumCulled=false
    mesh.setColorAt(0,tint.setHex(0xffffff))
    root.add(mesh)
    return mesh
  })
  let n=0
  return {
    place(x,y,z,yaw,scale,body,led){
      mat.makeRotationY(yaw).scale(v.setScalar(scale)).setPosition(x,y,z)
      for(const mesh of meshes){
        mesh.setMatrixAt(n,mat)
        mesh.setColorAt(n,mesh.material===mats.lit?led:body)
      }
      n++
    },
    flush(){
      for(const mesh of meshes){
        mesh.visible=n>0
        mesh.count=n
        if(!n)continue
        mesh.instanceColor.needsUpdate=true
        mesh.instanceMatrix.needsUpdate=true
      }
      n=0
    }
  }
}

function fastener(b,x,y,z,r=.018){
  b.cyl('shell',ink,x,y,z,r*1.2,.012)
  b.cyl('shell',steel,x,y+.006,z,r,.009)
  b.box('shell',navy,x,y+.011,z,r*1.33,.003,r*.29,0,0,.55)
}

function bundle(b) {
  // Three luminous data wafers, retained by four corner clamps.
  for(const layer of [-1,0,1]){
    const y=layer*.107
    b.box('shell',navy,0,y,0,.482,.093,.389,.021)
    b.box('lit',0x83ffff,0,y+.007,0,.488,.049,.397,.013)
    for(const s of sides)for(let i=0;i<4;i++){
      b.box('shell',ink,s*(.12-i*.036),y+.005,s*.199,.016,.054,.005)
    }
  }
  for(const s of sides)for(const t of sides){
    const x=s*.202,z=t*.165
    b.box('shell',steel,x,0,z,.067,.337,.126,.018)
    b.box('shell',slate,x,.165,t*.129,.067,.024,.124,.009)
    fastener(b,x,.176,z,.014)
  }
  b.box('shell',steel,0,.154,0,.347,.024,.319,.011)
  b.box('shell',ink,0,.168,0,.292,.015,.265,.007)
  for(const i of [-1,0,1])b.box('lit',0xffffff,0,.179,i*.061,.178,.009,.029)
}

function uplink(b){
  b.add(octagon,'shell',ink,0,-.04,0,.503,.141,.503)
  b.add(octagon,'shell',steel,0,.022,0,.467,.048,.467)
  b.cyl('shell',navy,0,.051,0,.337,.037)
  b.add(ring,'lit',0xffffff,0,.069,0,.297,.297,.297,q)
  for(let i=0;i<8;i++){
    const a=i*tau/8
    b.box('shell',slate,.446*Math.sin(a),0,.446*Math.cos(a),.129,.131,.082,.014,0,a)
    b.box('lit',0xffffff,.451*Math.sin(a),.065,.451*Math.cos(a),.094,.018,.048,0,0,a)
  }
  // The arrow is a solid marker readable from every horizontal approach.
  b.cyl('lit',0xffffff,0,.215,0,.052,.244)
  b.add(head,'lit',0xffffff,0,.418,0)
}

function probe(b){
  // An optical probe with a recessed sapphire lens and four gold pin blocks.
  b.add(octagon,'shell',ink,0,-.056,0,.377,.18,.377)
  b.add(octagon,'shell',0x1543a7,0,.019,0,.367,.119,.367)
  b.cyl('shell',ink,0,.081,0,.214,.086)
  b.add(pinRing,'shell',steel,0,.126,0,.181,.181,.181,q)
  b.cyl('shell',0x1f56ac,0,.126,0,.152,.027)
  b.add(pinRing,'lit',0xffffff,0,.141,0,.124,.124,.124,q)
  b.add(new T.SphereGeometry(1,20,10),'lit',0x83efff,0,.134,0,.083,.052,.083)
  for(let i=0;i<4;i++){
    const a=i*q,x=Math.sin(a),z=Math.cos(a)
    const strip=(key,col,r,y,w,h,d,bevel=0)=>b.box(key,col,r*x,y,r*z,w,h,d,bevel,0,a)
    strip('shell',gold,.313,.029,.261,.148,.136,.019)
    strip('shell',navy,.308,.105,.205,.018,.098,.006)
    strip('lit',0xffffff,.382,.036,.158,.026,.008)
    strip('shell',steel,.322,-.082,.176,.032,.166,.011)
    for(let k=-2;k<=2;k++){
      const px=.306*x+k*.035*z,pz=.306*z-k*.035*x
      b.add(octagon,'shell',0xffc967,px,.121,pz,.011,.023,.011)
    }
    fastener(b,(x+z)*.207,.079,(z-x)*.207)
  }
  b.cyl('shell',steel,0,-.155,0,.196,.045)
  b.cyl('lit',0xffffff,0,-.182,0,.141,.016)
}

function patchPort(b){
  // Square patch bay with a pair of spring shutters and exposed contacts.
  b.box('shell',ink,0,-.033,0,.694,.156,.591,.031)
  b.box('shell',slate,0,.024,0,.667,.129,.55,.027)
  b.box('shell',steel,0,.082,0,.579,.064,.431,.012)
  b.box('shell',ink,0,.116,0,.48,.017,.34,.006)
  b.box('shell',navy,0,.123,.072,.409,.008,.151)
  for(let i=0;i<8;i++){
    b.box('shell',0xffb735,(i-3.5)*.047,.131,-.057,.023,.017,.156,.006)
  }
  for(const s of sides){
    b.box('shell',ink,s*.314,.068,0,.096,.094,.493,.013)
    b.box('lit',0xffffff,s*.316,.119,0,.041,.011,.369)
    b.box('lit',0xffffff,0,.009,s*.295,.433,.029,.012)
    b.box('shell',ink,0,-.096,s*.294,.17,.099,.098,.018)
    b.box('lit',0xffffff,0,-.097,s*.343,.093,.024,.005)
    b.box('shell',steel,0,.126,s*.163,.174,.016,.035,.005)
    for(const t of sides)fastener(b,s*.317,.119,t*.212,.014)
  }
}

// A pair of braided patch leads branches from a narrow, dim trunk. Each
// strand is segmented so a light can travel down it with no geometry churn.
function cables(root){
  const pieces=24,count=pieces*3
  const shape=new T.CylinderGeometry(1,1,1,8)
  const jacket=new T.InstancedMesh(shape,new T.MeshStandardMaterial({color:0x263858,roughness:.38,metalness:.43}),count+2)
  const live=new T.InstancedMesh(shape,light(0xffffff),count+2)
  live.setColorAt(0,tint.setHex(0xffffff))
  jacket.frustumCulled=live.frustumCulled=false
  root.add(jacket,live)
  const a=new T.Vector3(),b=new T.Vector3()
  const junctions=[new T.Vector3(),new T.Vector3()]
  const tones=[blue,pink,0x7273cb]
  let last,step
  const connector=new T.Vector3()
  function wire(i,start,end){
    const dx=end.x-start.x,dz=end.z-start.z
    const length=Math.hypot(dx,dz)||1
    const offset=i===2?.15:Math.min(.75,length*.091)*(i===0?1:-1)
    a.set(start.x,start.y-.463,start.z)
    for(let n=0;n<pieces;n++){
      const t=(n+1)/pieces,sag=4*t*(1-t)
      b.set(start.x+dx*t+offset*dz/length*sag,start.y-.463+(end.y-start.y)*t-.18*sag,start.z+dz*t-offset*dx/length*sag)
      axis.subVectors(b,a)
      const len=axis.length()+.008
      rotation.setFromUnitVectors(unit,axis.normalize())
      v.lerpVectors(a,b,.5)
      const slot=i*pieces+n
      const r=i===2?.018:.032
      jacket.setMatrixAt(slot,mat.compose(v,rotation,axis.set(r,len,r)))
      v.y+=r*.77
      live.setMatrixAt(slot,mat.compose(v,rotation,axis.set(r*.62,len,r*.62)))
      if(i<2&&n===pieces/2-1){
        // Splice the common trunk into the middle of each colored pair.
        // Reuse the two cable draws for the ferrules and their status lamps.
        junctions[i].copy(b)
        junctions[i].y+=.463
        jacket.setMatrixAt(count+i,mat.makeScale(.093,.113,.093).setPosition(b))
        live.setMatrixAt(count+i,mat.makeScale(.067,.123,.067).setPosition(b))
        live.setColorAt(count+i,tint.setHex(tones[i]))
      }
      a.copy(b)
    }
  }
  return (relay,time,ship)=>{
    jacket.visible=live.visible=relay?.kind==='route'&&relay.points.length===4
    if(!live.visible)return
    // The tug trails the live end of each cable while it is in transit.
    // An unconnected lead stays coiled at its own terminal.
    if(relay!==last||step!==relay.index||relay.index%2){
      const [a,b,c,d]=relay.points
      connector.set(ship.x-.09*Math.sin(ship.angle),ship.y+.39,ship.z-.09*Math.cos(ship.angle))
      wire(0,a,relay.index===0?a:relay.index===1?connector:b)
      wire(1,c,relay.index<=2?c:relay.index===3?connector:d)
      wire(2,junctions[0],junctions[1])
      jacket.instanceMatrix.needsUpdate=live.instanceMatrix.needsUpdate=true
      last=relay
      step=relay.index
    }
    for(let i=0;i<3;i++){
      const linked=relay.index>i*2+1
      const livePair=Math.floor(relay.index/2)===i
      const phase=(time*.76)%1
      for(let n=0;n<pieces;n++){
        const d=Math.abs(n/pieces-phase)
        const pulse=Math.max(0,1-6*Math.min(d,1-d))
        const power=i===2?.26:linked?.85:livePair?.45+1.7*pulse:.14
        live.setColorAt(i*pieces+n,tint.setHex(tones[i]).multiplyScalar(power))
      }
    }
    live.instanceColor.needsUpdate=true
  }
}

// Telemetry is sampled in a horizontal sweep across the ship, while the
// progress arc remains fixed at the docking plane.
function contact(root,glow){
  const dock=new T.Group()
  root.add(dock)
  const outline=new T.Mesh(new T.TorusGeometry(.507,.017,8,72),light(cyan))
  outline.rotation.x=q
  const progress=new T.Mesh(new T.RingGeometry(.54,.59,96),light(green,{side:T.DoubleSide}))
  progress.rotation.x=-q
  const wave=new T.Mesh(new T.TorusGeometry(.459,.008,6,64),light(cyan))
  wave.rotation.x=q
  const curtain=new T.Mesh(new T.CylinderGeometry(.46,.185,1,40,1,true),
    light(cyan,{side:T.DoubleSide,transparent:true,opacity:.105,blending:T.AdditiveBlending,depthWrite:false}))
  const dots=[]
  for(let i=0;i<30;i++)dots.push(.506*Math.sin(i*tau/30),0,.506*Math.cos(i*tau/30))
  const haze=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(dots,3)),
    new T.PointsMaterial({map:glow,color:cyan,depthWrite:false,transparent:true,toneMapped:false,blending:T.AdditiveBlending,size:.39}))
  dock.add(outline,progress,wave,curtain,haze)
  return (relay,target,near,time)=>{
    dock.visible=!!target
    if(!target)return
    const scan=relay.kind==='scan'
    const uplink=relay.kind==='rescue'&&relay.index===relay.points.length-1
    const color=uplink?green:scan&&near?cyan:relay.kind==='rescue'?cyan:yellow
    dock.position.set(target.x,target.y-(scan?.165:.21),target.z)
    dock.scale.setScalar(relay.kind==='route'?1.12:1)
    outline.material.color.setHex(color)
    haze.material.color.setHex(color)
    haze.material.opacity=(near?.45:.3)+.08*Math.sin(time*5)
    const fraction=T.MathUtils.clamp(relay.progress??0,0,1)
    progress.visible=fraction>0
    if(progress.visible)progress.geometry.setDrawRange(0,Math.round(96*fraction)*6)
    wave.visible=curtain.visible=scan&&near
    if(wave.visible){
      const height=.32+.27*Math.sin(time*5)
      wave.position.y=height
      curtain.scale.y=height+.06
      curtain.position.y=(height-.06)*.5
    }
  }
}

export function relayKit(scene,glow){
  const root=new T.Group()
  scene.add(root)
  root.visible=false
  const mats={
    shell:new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.42}),
    lit:light(0xffffff,{vertexColors:true})
  }
  const packets=instances(root,mats,bundle)
  const receiver=instances(root,mats,uplink,1)
  const probes=instances(root,mats,probe)
  const ports=instances(root,mats,patchPort,4)
  const wires=cables(root)
  const highlight=contact(root,glow)
  const trail=Array.from({length:8},()=>new T.Vector3())
  const metal=new T.Color(),led=new T.Color()
  let last,collected=0
  return {tick(game,dt,time){
    const relay=game.relay
    root.visible=!!relay&&!game.grace
    if(!root.visible)return
    const {kind,index,points}=relay
    if(last!==relay){last=relay;collected=0}
    const ship=game.flying===false&&game.ship?game.ship:game.player
    const yaw=ship.angle||0
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    for(let i=0;i<points.length;i++){
      const point=points[i],active=i===index,done=i<index
      const body=active?1:done?.7:.42
      metal.setScalar(body)
      led.setHex(done?green:cyan).multiplyScalar(active?1:done?.8:.22)
      if(kind==='rescue'){
        if(i===points.length-1){
          receiver.place(point.x,point.y-.385,point.z,0,1,metal,led.setHex(green).multiplyScalar(active?1:.4))
        }else if(!done){
          const y=point.y+.042*Math.sin(i+time*2.5)
          packets.place(point.x,y,point.z,time*.74+i,active?1:.81,metal,led)
        }else{
          // Alternate across the wake, below the canopy and clear of the jets.
          const side=(i%2?1:-1)*.203,back=.238+.144*Math.floor(i/2)
          v.set(ship.x-back*sin+side*cos,ship.y-.129+.017*Math.sin(i+time*4),ship.z-back*cos-side*sin)
          const pos=trail[i]
          if(i>=collected||pos.distanceToSquared(v)>1)pos.copy(v)
          else pos.lerp(v,1-Math.exp(-dt*(21-i)))
          packets.place(pos.x,pos.y,pos.z,yaw,.245,metal.setScalar(1),led.setHex(cyan))
        }
      }else if(kind==='scan'){
        probes.place(point.x,point.y-.37,point.z,i*q+time*.23,1,metal,led)
      }else if(kind==='route'){
        const partner=points[i^1]
        const angle=partner?Math.atan2(partner.x-point.x,partner.z-point.z):0
        led.setHex(i<2?blue:pink).multiplyScalar(active||done?1:.57)
        ports.place(point.x,point.y-.356,point.z,angle,1,metal,led)
      }
    }
    collected=index
    packets.flush()
    receiver.flush()
    probes.flush()
    ports.flush()
    wires(relay,time,ship)
    highlight(relay,points[index],game.near,time)
  }}
}
