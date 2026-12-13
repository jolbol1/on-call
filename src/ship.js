import * as T from 'three'
import { Batch, texture } from './materials.js'
import { BASE, surfaces } from './simulation.js'

const q=Math.PI/2, signs=[-1,1]
const pearl=0xf5f8ff, navy=0x161f34, orange=0xff5909, trim=0x384358
const steel=0x92a7bd, cyan=0x46ecff, blue=0x2952e1, white=0xe1fbff

// Cross sections are [station, half-width, half-height, vertical offset].
// The cockpit and the engine fairings share the same smooth loft.
function loft(sections,power=.82) {
  const points=[],uv=[],index=[],n=24
  const curve=x=>Math.sign(x)*Math.abs(x)**power
  sections.forEach(([z,w,h,y=0],j)=>{
    for(let i=0;i<n;i++) {
      const a=i*Math.PI*2/n
      points.push(w*curve(Math.cos(a)),y+h*curve(Math.sin(a)),z)
      uv.push(i/n,j/(sections.length-1))
      if(!j)continue
      const l=(j-1)*n+i,r=(j-1)*n+(i+1)%n
      index.push(l,r,l+n,r,r+n,l+n)
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function printedMark() {
  return texture(512,192,c=>{
    c.fillStyle='#f4f7ff'
    c.fillRect(0,0,512,192)
    c.fillStyle='#111a31'
    c.font='900 172px Arial, sans-serif'
    c.textAlign='center'
    c.fillText('SRE',256,157)
    c.fillStyle='#ff5700'
    c.fillRect(0,0,40,192)
    c.fillRect(472,0,40,192)
  })
}

// A thin canopy with angle-dependent reflections lets the helmet show through.
function canopy(body) {
  const glass=new T.Mesh(new T.SphereGeometry(1,32,14,0,Math.PI*2,0,q),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 n,ray;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        ray=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,ray;
      void main(){
        vec3 normal=normalize(n),view=normalize(ray);
        float rim=pow(1.-clamp(dot(normal,view),0.,1.),2.4);
        vec3 r=reflect(-view,normal);
        float light=smoothstep(.86,.98,dot(r,normalize(vec3(-.45,.65,.4))));
        float streak=smoothstep(.96,1.,1.-abs(r.y+.23*r.x-.72))*max(0.,r.z);
        vec3 tint=mix(vec3(.015,.25,.42),vec3(.56,.87,1.),rim+light);
        gl_FragColor=vec4(tint+streak*.52,.125+.66*rim+.5*light+.4*streak);
        #include <colorspace_fragment>
      }`
  }))
  glass.position.set(0,92,65)
  glass.scale.set(186,214,252)
  glass.renderOrder=2
  body.add(glass)
}

function buildHull(body,mats) {
  const b=new Batch(body,mats)
  const box=b.box.bind(b),disc=b.cyl.bind(b)
  const sphere=new T.SphereGeometry(1,18,12)
  const ball=(m,c,x,y,z,w,h,d)=>b.add(sphere,m,c,x,y,z,w,h,d)
  const ring=(m,c,x,y,z,r,t,sx=1,sy=1,rx=0)=>
    b.add(new T.TorusGeometry(r,t,6,32),m,c,x,y,z,sx,sy,1,rx)
  const fin=(x,outline,width,c)=>{
    const shape=new T.Shape(outline.map(([z,y])=>new T.Vector2(z,y)))
    const geo=new T.ExtrudeGeometry(shape,{depth:width-4,bevelSegments:1,bevelSize:2,bevelThickness:2})
    b.add(geo,'paint',c,x+width/2-2,0,0,1,1,1,0,-q)
  }

  // Pearl upper shell, a dark wraparound bumper, then a narrow orange waterline.
  b.add(loft([[-399,8,4],[-390,128,58],[-311,209,104],[-156,245,122],
    [113,239,123],[279,194,99],[434,143,68],[482,113,49],[493,4,3]],.72),
    'paint',pearl,0,-23,0)
  b.add(loft([[-405,8,5],[-399,134,47],[-310,216,75],[-145,251,91],
    [110,246,89],[295,199,73],[418,152,57],[478,122,40],[495,10,5]],.66),
    'metal',navy,0,-79,0)
  b.add(loft([[-374,140,16],[-267,233,20],[-114,254,22],[133,247,21],
    [313,199,18],[433,148,14],[485,110,11],[496,1,6]],.62),
    'paint',orange,0,-31,0)
  box('paint',pearl,0,92,-269,270,35,132,15,-.25)
  b.plane('badge',0,110,-273,231,87,q-.25,Math.PI)
  box('metal',trim,0,27,-370,252,49,54,13)
  for(let i=-4;i<=4;i++)box('metal',navy,i*24,28,-397,14,33,8)
  box('metal',navy,0,-49,-400,226,76,25,11)
  box('bright',0xff4316,0,-47,-414,159,11,7)
  box('bright',white,0,-47,-417,97,4,3)

  // Recess the windscreen into a dark oval seal.
  ball('metal',navy,0,75,65,201,49,268)
  ring('metal',steel,0,92,65,186,7,1,1.36,q)
  box('metal',trim,0,114,211,173,74,78,23,.36)
  box('bright',0x00aeec,0,151,224,92,4,37,1,.36)
  box('metal',navy,0,154,226,8,4,35,1,.36)
  box('metal',trim,0,140,-49,218,135,56,23,-.17)
  box('paint',blue,0,153,-76,143,60,29,12,-.17)
  box('bright',cyan,0,151,-93,84,9,6)
  for(const s of signs) {
    box('paint',orange,s*138,51,282,21,28,95,6,.16,s*-.22)
    for(let j=0;j<3;j++)box('metal',trim,s*155,57-j*5,-201-j*27,42,23,11,4,-.15,0,-s*.55)
    box('metal',navy,s*88,6,467,67,32,37,13,.1,-s*.16)
    box('bright',white,s*88,9,487,50,13,8,4,.1,-s*.16)
  }
  canopy(body)

  // Front coolant nozzle. The last ring sits just behind the stream origin.
  for(const [z,r,length,finish,color] of [
    [466,72,80,'metal',trim],[512,57,44,'metal',steel],[530,62,23,'paint',orange],
    [551,52,22,'metal',navy],[570,58,20,'metal',steel],[582,45,5,'metal',navy],
    [585,25,4,'bright',cyan]
  ])disc(finish,color,0,-68,z,r,length,q)
  ring('bright',cyan,0,-68,584,40,3)

  for(const s of signs) {
    const x=397*s
    // Swept wing shoulders carry two independent lift/propulsion pods.
    box('metal',trim,s*277,-34,-31,275,83,418,25,0,s*.46)
    box('paint',pearl,s*277,9,-24,262,48,374,18,0,s*.46)
    box('paint',orange,s*268,34,-17,44,8,359,3,0,s*.46)
    for(let j=0;j<3;j++)box('metal',navy,s*(279-j*13),36,-105-j*24,55,9,12,3,0,s*.46)
    b.add(loft([[-381,85,90],[-358,106,113],[-332,120,124],[-218,126,128],
      [68,122,125],[179,110,109],[201,98,94]],.77),'paint',pearl,x,0,0)
    // Mid-cowl stripes and longitudinal seams give the close-up shape scale.
    b.add(loft([[-192,127,130],[-123,127,130]],.77),'paint',orange,x,0,0)
    b.add(loft([[-112,126,129],[-98,126,129]],.77),'metal',navy,x,0,0)
    box('metal',navy,x,123,-13,82,14,108,6,.015)
    for(let j=0;j<4;j++)box('metal',steel,x,131,-50+j*24,73,7,9,2,.19)
    box('metal',trim,x+s*120,0,-10,15,42,166,5)
    box('bright',cyan,x+s*128,0,-10,4,10,112)
    // Intake and rear engine bell.
    disc('metal',trim,x,0,200,99,19,q)
    disc('metal',navy,x,0,211,85,10,q)
    for(let j=-3;j<=3;j++)box('metal',trim,x,j*18,218,2*Math.sqrt(76**2-(j*18)**2),6,12)
    ring('bright',cyan,x,0,217,82,4)
    for(const [z,r,length,color] of [[-372,101,41,navy],[-396,107,25,steel],
      [-425,98,39,trim],[-458,107,39,navy],[-479,105,8,steel],[-486,92,12,navy]]) {
      disc('metal',color,x,0,z,r,length,q)
    }
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      box('metal',trim,x+Math.sin(a)*104,Math.cos(a)*104,-452,23,11,49,2,0,0,-a)
    }
    ring('bright',cyan,x,0,-494,80,6)
    disc('bright',0x038eea,x,0,-494,66,7,q)
    disc('bright',white,x,0,-499,43,6,q)
    disc('metal',navy,x,-120,-26,86,40)
    disc('metal',steel,x,-143,-26,80,15)
    disc('bright',cyan,x,-153,-26,62,6)
    // Swept twin tail fins sit clear of the cockpit when viewed from behind.
    fin(x,[[-370,74],[-455,228],[-367,228],[-192,119],[-246,72]],34,navy)
    fin(x,[[-445,210],[-455,239],[-364,239],[-314,210]],38,orange)
    fin(x,[[-398,174],[-409,192],[-321,192],[-294,174]],38,pearl)
    box('bright',0xff6324,x,237,-435,25,12,25,5)
  }
  // Append the pilot to the existing finish batches. Limiting each draw range
  // leaves an empty seat when the engineer steps out without extra draw calls.
  const emptyCounts=new Map(Object.entries(b.buffers).map(([key,data])=>[mats[key],data.index.length]))
  ball('paint',pearl,0,181,62,97,95,90)
  box('metal',navy,0,180,103,178,122,118,56)
  box('mirror',0x081328,0,180,109,159,101,121,49)
  box('paint',blue,0,271,62,32,11,73,5)
  box('paint',pearl,0,248,121,46,25,25,8)
  box('bright',cyan,0,249,135,30,10,4)
  for(const s of signs) {
    ball('bright',cyan,28*s,180,169,8,19,4)
    disc('metal',steel,s*93,181,68,38,17,0,q)
    disc('paint',blue,s*103,181,68,31,11,0,q)
    disc('paint',pearl,s*111,181,68,19,6,0,q)
    ball('paint',blue,s*90,142,69,28,27,33)
    box('paint',pearl,s*96,140,115,32,30,63,14,-.13,-s*.24)
    box('metal',navy,s*86,145,158,37,35,42,15)
    box('paint',orange,s*90,145,137,33,32,11,4,0,-s*.24)
  }
  b.finish(false)
  const seats=body.children.filter(m=>m.material.vertexColors)
  return occupied=>{
    for(const m of seats)m.geometry.setDrawRange(0,occupied?Infinity:(emptyCounts.get(m.material)??0))
  }
}

// Wing-mounted scissor skids pivot inward and recess into the belly in flight.
function landingGear(body,material) {
  return signs.map(s=>{
    const joint=new T.Group()
    joint.position.set(s*217,-64,-10)
    body.add(joint)
    const b=new Batch(joint,{metal:material})
    for(const j of signs){
      b.box('metal',steel,s*14,-105,j*122,22,226,27,6,-j*.24,0,s*.13)
      b.cyl('metal',trim,0,0,j*96,26,42,0,q)
      b.box('metal',orange,s*22,-165,j*136,30,40,35,5,-j*.24,0,s*.13)
    }
    b.box('metal',navy,s*27,-216,0,61,40,441,15)
    b.box('metal',steel,s*27,-193,0,55,11,355,4)
    b.finish(false)
    return joint
  })
}

function engines(body,glow) {
  const flare=new T.SpriteMaterial({map:glow,color:0x0099ff,blending:T.AdditiveBlending,
    transparent:true,toneMapped:false,depthWrite:false})
  const plume=new T.ShaderMaterial({
    uniforms:{phase:{value:0},ignition:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying float core,viewWeight;
      void main(){
        mat4 model=modelViewMatrix*instanceMatrix;
        vec4 p=model*vec4(position,1.);
        vec3 radial=normalize(mat3(model)*vec3(position.x,0.,position.z));
        viewWeight=smoothstep(.0,.58,abs(dot(radial,normalize(p.xyz))));
        core=uv.y;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float phase,ignition;
      varying float core,viewWeight;
      void main(){
        float ripple=.84+.16*sin(phase+core*26.);
        float light=smoothstep(.0,.96,core)*(.14+.86*viewWeight)*ripple;
        vec3 color=mix(vec3(.018,.08,.88),vec3(.13,.87,1.),core*core);
        gl_FragColor=vec4(color,light*ignition);
        #include <colorspace_fragment>
      }`
  })
  const jetGeo=new T.CylinderGeometry(1,.28,1,20,1,true)
  jetGeo.translate(0,-.5,0)
  const group=new T.Group()
  body.add(group)
  const jets=new T.InstancedMesh(jetGeo,plume,4)
  jets.frustumCulled=false
  jets.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(jets)
  for(const x of [-397,397]){
    const exhaust=new T.Sprite(flare)
    exhaust.position.set(x,0,-548)
    exhaust.scale.set(620,620,1)
    group.add(exhaust)
  }
  const matrix=new T.Matrix4(),scale=new T.Vector3()
  return (time,power,ignition)=>{
    group.visible=ignition>0
    if(!group.visible)return
    const pulse=Math.sin(time*38)*.062+Math.sin(time*21)*.038
    plume.uniforms.phase.value=time*42
    plume.uniforms.ignition.value=ignition
    flare.opacity=(.75+power*.24+pulse)*ignition
    for(let i=0;i<2;i++){
      const x=397*signs[i]
      const flicker=(1+signs[i]*pulse)*ignition
      matrix.makeRotationX(q).scale(scale.set(67,(345+power*534)*flicker,67))
      jets.setMatrixAt(i,matrix.setPosition(x,0,-498))
      matrix.makeScale(53,(574-power*113)*flicker,53)
      jets.setMatrixAt(i+2,matrix.setPosition(x,-153,-26))
    }
    jets.instanceMatrix.needsUpdate=true
  }
}

// Project the shadow onto each platform separately, so it never floats off the
// edge of a heat sink. The vertex shader limits coverage to the craft footprint.
function contactShadow(scene) {
  const vertices=[],indices=[]
  for(const {x,z,w,d,top} of [...surfaces,{x:0,z:0,w:12.45,d:20,top:BASE}]){
    const k=vertices.length/3
    for(const sx of signs)for(const sz of signs)vertices.push(x+sx*w*.5,top+.041,z+sz*d*.5)
    indices.push(k,k+1,k+2,k+1,k+3,k+2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  const center=new T.Vector3(),pods=new T.Vector3()
  const material=new T.ShaderMaterial({
    uniforms:{center:{value:center},pods:{value:pods}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform vec3 center;
      varying vec3 delta;
      void main(){
        vec3 p=position;
        p.xz=clamp(position.xz,center.xz-1.3,center.xz+1.3);
        delta=center-p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 pods;
      varying vec3 delta;
      void main(){
        float height=max(0.,delta.y-.09);
        float strength=exp(-dot(delta.xz,delta.xz)/(0.027+height*.032))/(1.+height*.8);
        // A soft cyan wash below the lift jets fades as the craft climbs.
        vec2 offset=delta.xz-sign(dot(delta.xz,pods.xy))*pods.xy;
        float spill=exp(-dot(offset,offset)/(.003+.011*height)-1.72*height)*pods.z;
        vec3 color=mix(vec3(.008,.014,.036),vec3(.037,.68,1.),min(1.,spill*1.94));
        gl_FragColor=vec4(color,min(.82,.78*strength+spill*.55));
      }`
  })
  const mesh=new T.Mesh(g,material)
  scene.add(mesh)
  return (position,yaw,ignition)=>{
    mesh.visible=!!position
    if(!position)return
    center.copy(position)
    pods.set(.135*Math.cos(yaw),-.135*Math.sin(yaw),ignition)
  }
}

export function rescueShip(scene,glow) {
  const body=new T.Group()
  body.name='SRE rescue craft'
  body.scale.setScalar(.00034)
  scene.add(body)
  const finish=(roughness,metalness,options={})=>
    new T.MeshStandardMaterial({roughness,metalness,vertexColors:true,...options})
  const mats={
    paint:finish(.36,.21),metal:finish(.36,.56),mirror:finish(.13,.64),
    bright:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),
    badge:finish(.44,.12,{map:printedMark()})
  }
  const setPilot=buildHull(body,mats)
  const gear=landingGear(body,mats.metal)
  const thrust=engines(body,glow)
  const shadow=contactShadow(scene)
  const nozzle=new T.Vector3()
  let yaw,roll=0,pitch=0,occupied,session
  function tick(game,dt,time) {
    const flying=game.flying
    const p=flying?game.player:game.ship
    if(!p){body.visible=false;shadow(null);return}
    body.visible=true
    if(flying!==occupied){
      occupied=flying
      setPilot(occupied)
    }
    // Extend the skids ahead of touchdown and keep the engines lit while
    // an empty ship flies back to collect a pilot.
    const tr=game.transition
    const flight=tr?(tr.landing?1-tr.time/tr.total:tr.time/tr.total):Number(flying)
    const ignition=T.MathUtils.smoothstep(flight,0,.28)
    const fold=T.MathUtils.smoothstep(flight,.12,.89)
    const a=p.angle||0
    const vx=flying?p.vx||0:0,vz=flying?p.vz||0:0
    const power=Math.min(1,Math.hypot(vx,vz)/4.4)
    const damp=1-Math.exp(-dt*10)
    if(session!==game){session=game;yaw=a;pitch=roll=0}
    const turn=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))
    yaw+=turn*(1-Math.exp(-dt*(game.spraying?20:11)))
    const side=vx*Math.cos(yaw)-vz*Math.sin(yaw)
    const bank=T.MathUtils.clamp(.26*turn*power-.055*side,-.41,.41)
    const lift=T.MathUtils.clamp(p.vy||0,-4.5,4.5)
    const aim=game.spraying&&game.sprayTarget
      ?T.MathUtils.clamp(Math.atan2(p.y-game.sprayTarget.y-.25,Math.hypot(p.x-game.sprayTarget.x,p.z-game.sprayTarget.z))-.34,-.16,.29)
      :0
    roll+=((-bank+Math.sin(time*2.4)*.016)*fold-roll)*damp
    pitch+=((aim+.118*power-.038*lift+.018*Math.sin(time*3))*fold-pitch)*damp
    gear[0].rotation.z=fold*1.34
    gear[1].rotation.z=-fold*1.34
    body.rotation.set(pitch,yaw,roll,'YXZ')
    body.position.set(p.x,p.y+fold*.015*Math.sin(time*3.9),p.z)
    mats.bright.color.setScalar(.14+.86*ignition)
    thrust(time,power,ignition)
    shadow(body.position,yaw,ignition)
    nozzle.set(0,-68,598)
    body.localToWorld(nozzle)
  }
  return {tick,nozzle}
}
