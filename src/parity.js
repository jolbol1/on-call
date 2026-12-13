import * as T from 'three'
import { Batch,random,texture } from './materials.js'

const centers=[-4.89,-2.445,0,2.445,4.89]
const deck=1.306, row=8.36
const radius=.55, rest=.078, travel=.028
const interval=.79, flashTime=.53, dwell=.22
const tau=2*Math.PI,q=Math.PI/2
const smooth=T.MathUtils.smoothstep

function pattern(level,seed){
  // Rebuilds begin in chapter five, with a longer pattern every two chapters.
  const difficulty=Math.max(0,Math.min(2,Math.floor((level-4)/2)))
  const rng=random(Number.isInteger(seed)?seed:Math.floor(seed*0x7fffffff))
  const order=[]
  // Begin away from the docking point. Introduce three distinct bays before
  // permitting a repeat, and limit the length of each early walk.
  for(let i=0;i<3+difficulty;i++){
    const last=order.at(-1)??2
    const choices=[]
    for(let k=0;k<centers.length;k++){
      if(k===last||Math.abs(last-k)>2+difficulty)continue
      if(i<3&&order.includes(k))continue
      choices.push(k)
    }
    order.push(choices[Math.floor(rng()*choices.length)])
  }
  return order
}

export class ParityRepair {
  constructor(job,level=0,seed=Math.random()){
    this.job=job
    this.type='parity'
    this.pads=centers.map((x,i)=>({type:this.type,x,y:deck+rest,z:row,bay:i+1}))
    this.sequence=pattern(level,seed)
    this.steps=this.sequence.map(i=>this.pads[i])
    this.phase=0
    this.seat=0
    this.locked=false
    this.active=false
    this.mistakes=0
    this.replays=0
    this.latched=2
    this.contact=-1
    this.hold=0
    this.press=centers.map(()=>0)
    this.feedback=-1
    this.feedbackTime=0
    this.done=false
    this.preview(.88)
  }
  get target(){
    if(!this.active)return this.job
    return this.steps[Math.min(this.phase,this.steps.length-1)]
  }
  get finishing(){return this.phase===this.steps.length}
  get guided(){return this.mistakes>0||this.replays>=2}
  get prompt(){
    if(!this.active)return 'Land on the drive bays'
    if(this.finishing)return 'Verifying RAID parity'
    if(this.playing){
      if(this.feedbackTime>0)return 'Wrong bay · Watch again'
      return this.flash<0?'Watch the bay lights':'Watch · Bay '+(this.flash+1)
    }
    const guide=this.guided?' · Bay '+this.target.bay:''
    return 'Stand on the pads in order · '+this.phase+'/'+this.steps.length+guide
  }
  get verb(){return 'Replay pattern'}
  onDeck(p){
    return Math.abs(p.y-deck)<.2&&Math.abs(p.x)<6.1&&Math.abs(p.z-row)<1.6
  }
  canUse(p){
    return this.active&&!this.playing&&!this.finishing&&p.grounded&&this.onDeck(p)
  }
  support(x,z,r=0){
    const i=Math.round(x/2.445)+2
    if(i<0||i>=centers.length)return 0
    const dx=x-centers[i],dz=z-row,d=Math.hypot(dx,dz)
    if(d<radius+r)return deck+rest-travel*this.press[i]
    if(d<.78+r)return deck+.044
    if(Math.abs(dx)<.5+r&&Math.abs(dz+.927)<.095+r)return deck+.091
    return 0
  }
  preview(delay){
    this.playing=true
    this.clock=-delay
    this.flash=-1
    this.hold=0
  }
  engage(game){
    if(this.locked||!this.canUse(game.player))return
    this.locked=true
    this.replays++
    this.feedbackTime=0
    this.preview(.41)
    game.notify('parity','Replaying the pattern · Progress saved')
  }
  update(game,dt,repair){
    if(!repair)this.locked=false
    if(!this.active||this.done)return
    const p=game.player
    let pad=Math.round(p.x/2.445)+2
    if(pad<0||pad>=centers.length||Math.hypot(p.x-centers[pad],p.z-row)>radius)pad=-1
    if(pad!==this.latched)this.latched=-1
    const contact=p.grounded&&this.onDeck(p)?pad:-1
    if(contact!==this.contact)this.hold=0
    this.contact=contact
    this.feedbackTime=Math.max(0,this.feedbackTime-dt)
    for(let i=0;i<this.press.length;i++){
      const down=Number(this.finishing||contact===i)
      this.press[i]+=(down-this.press[i])*(1-Math.exp(-dt*24))
    }
    if(this.finishing){
      this.seat=Math.min(1,this.seat+dt/.89)
      if(this.seat===1){
        this.done=true
        game.resolve()
      }
      return
    }
    if(this.playing){
      this.clock+=dt
      const index=Math.floor(this.clock/interval)
      this.flash=index>=0&&index<this.sequence.length&&this.clock%interval<flashTime?this.sequence[index]:-1
      if(index>=this.sequence.length){
        this.playing=false
        // A player waiting on the starting bay should never count as a miss.
        if(contact!==this.sequence[this.phase])this.latched=contact
        game.notify('parity',this.guided?'Follow the pulsing light':'Repeat the pattern · Pause on each pad')
      }
      return
    }
    // The pads are in one row. Crossing a pad en route to another one must
    // not commit it, even when several pads lie between two touch targets.
    if(contact<0||contact===this.latched||Math.hypot(p.vx,p.vz)>.28){
      this.hold=0
      return
    }
    this.hold+=dt
    if(this.hold<dwell)return
    this.hold=0
    this.feedback=this.latched=contact
    if(contact!==this.sequence[this.phase]){
      this.mistakes++
      game.streak=0
      this.feedbackTime=.69
      this.preview(.88)
      game.notify('parity','Wrong bay · Combo reset · Watch again')
      return
    }
    // Correct unaided recall earns an extra bonus per pad.
    if(!game.assisted&&!this.guided)game.score+=75
    game.assisted=false
    this.phase++
    this.feedbackTime=.57
    game.notify('parity',this.finishing?'Sequence complete · Verifying':'Bay '+(contact+1)+' confirmed · '+this.phase+'/'+this.steps.length)
  }
}

const silver=0xcbd4de,iron=0x657185,carbon=0x232d3d,black=0x0c1220
const idle=0x52697e,signal=0x43eeff,accepted=0x45ffad,wrong=0xff4637,guide=0xffba3d

// A single strip of engraved, anti-slip key faces. The bright numerals are
// large enough to follow the pattern when the camera shows the entire row.
function keyFaces(root){
  const map=texture(1600,320,c=>{
    const rng=random(615)
    for(let i=0;i<5;i++){
      c.save()
      c.translate(320*i+160,160)
      const shade=c.createRadialGradient(-44,-72,5,0,0,160)
      shade.addColorStop(0,'#374459')
      shade.addColorStop(.86,'#1b2437')
      shade.addColorStop(.95,'#0b1221')
      shade.addColorStop(1,'#39455a')
      c.fillStyle=shade
      c.fillRect(-160,-160,320,320)
      for(let k=0;k<1200;k++){
        c.fillStyle=rng()>.5?'#ffffff0e':'#00000026'
        c.fillRect(rng()*318-159,rng()*318-159,2,2)
      }
      for(const s of [-1,1])for(let j=-5;j<=5;j++){
        const x=s*94,y=j*16
        c.fillStyle='#111a2b'
        c.fillRect(x,y-3,s*(44-1.08*j*j),7)
        c.fillStyle='#435267'
        c.fillRect(x,y+3,s*(44-1.08*j*j),2)
      }
      c.textAlign='center'
      c.font='bold 213px Arial, sans-serif'
      c.fillStyle='#040712'
      c.fillText(i+1,0,79)
      c.fillStyle='#eef6ff'
      c.fillText(i+1,0,74)
      c.fillStyle='#91a5ba'
      c.font='bold 21px monospace'
      c.fillText('B A Y',0,-99)
      for(let n=-1;n<=1;n++)c.fillRect(n*17-6,108,12,5)
      c.restore()
    }
  })
  const panel=new T.MeshBasicMaterial({map,toneMapped:false})
  const b=new Batch(root,{panel})
  const face=new T.CircleGeometry(.527,40)
  const count=face.attributes.position.count
  for(const [i,x] of centers.entries()){
    const g=face.clone()
    const uv=g.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,(i+.01+.98*uv.getX(j))/5)
    b.add(g,'panel',0xffffff,x,rest+.0015,0,1,1,1,-q)
  }
  b.finish(false)
  const key=root.children.find(child=>child.material===panel)
  const position=key.geometry.attributes.position
  position.setUsage(T.DynamicDrawUsage)
  return (id,y)=>{
    for(let j=id*count;j<(id+1)*count;j++)position.setY(j,y+rest+.0015)
    position.needsUpdate=true
  }
}

function switches(root){
  const frame=new T.Group()
  const mats={
    shell:new T.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:.56}),
    button:new T.MeshStandardMaterial({vertexColors:true,roughness:.28,metalness:.64}),
    lens:new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  }
  const b=new Batch(frame,mats)
  const box=b.box.bind(b)
  const profile=[[.785,-.026],[.785,.01],[.764,.031],[.708,.031],[.698,.042],
    [.655,.042],[.655,.026],[.558,.026],[.548,.037],[.548,-.019]]
  b.add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),40),'shell',iron,0,0,0)
  b.add(new T.RingGeometry(.707,.754,40),'shell',silver,0,.032,0,1,1,1,-q)
  b.add(new T.RingGeometry(.554,.66,40),'shell',black,0,.034,0,1,1,1,-q)
  b.add(new T.CylinderGeometry(.544,.542,.056,40),'button',silver,0,rest-.028,0)
  for(let i=0;i<8;i++){
    const arc=new T.RingGeometry(.569,.646,6,1,i*tau/8+.029,tau/8-.058)
    b.add(arc,'lens',0xffffff,0,.037,0,1,1,1,-q)
  }
  // Countersunk cross-head screws, a sleeve and a protected rear light pipe.
  for(const a of [-1,1])for(const s of [-1,1]){
    const x=a*.514,z=s*.514
    b.add(new T.CircleGeometry(.039,10),'shell',black,x,.033,z,1,1,1,-q)
    b.add(new T.CircleGeometry(.031,10),'shell',silver,x,.035,z,1,1,1,-q)
    for(const angle of [.32,.32+q])box('shell',carbon,x,.036,z,.043,.003,.009,0,0,angle)
  }
  box('shell',carbon,0,.028,-.927,.986,.105,.184,.031)
  box('shell',black,0,.073,-.927,.867,.021,.13,.01)
  box('lens',0xffffff,0,.084,-.927,.747,.014,.094)
  for(const s of [-1,1])box('shell',silver,s*.449,.041,-.927,.079,.098,.179,.017)
  b.finish(false)

  const matrix=new T.Matrix4()
  let buttons,lamps
  for(const source of frame.children){
    const mesh=new T.InstancedMesh(source.geometry,source.material,5)
    if(source.material===mats.button)buttons=mesh
    if(source.material===mats.lens)lamps=mesh
    centers.forEach((x,i)=>mesh.setMatrixAt(i,matrix.makeTranslation(x,0,0)))
    root.add(mesh)
  }
  buttons.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const setFace=keyFaces(root)
  const offsets=centers.map(()=>0)
  return (i,press,color)=>{
    const y=-travel*press
    if(Math.abs(y-offsets[i])>.00003){
      offsets[i]=y
      buttons.setMatrixAt(i,matrix.makeTranslation(centers[i],y,0))
      buttons.instanceMatrix.needsUpdate=true
      setFace(i,y)
    }
    lamps.setColorAt(i,color)
    if(i===4)lamps.instanceColor.needsUpdate=true
  }
}

function highlights(root,glow){
  const cue=new T.Group()
  const light=new T.MeshBasicMaterial({toneMapped:false})
  const b=new Batch(cue,{light})
  for(const s of [-1,1]){
    const arc=new T.RingGeometry(.845,.873,28,1,s*q-.76,1.52)
    b.add(arc,'light',0xffffff,0,.062,0,1,1,1,-q)
    for(const a of [-1,1]){
      b.box('light',0xffffff,s*.967,.061,a*.079,.041,.01,.21,0,0,a*s*.59)
    }
  }
  b.finish(false)
  root.add(cue)
  const flares=new T.BufferGeometry(),points=[]
  for(const x of centers)points.push(x,.113,-.927,x-.604,.077,0,x+.604,.077,0)
  flares.setAttribute('position',new T.Float32BufferAttribute(points,3))
  const colors=new T.BufferAttribute(new Float32Array(points.length),3).setUsage(T.DynamicDrawUsage)
  flares.setAttribute('color',colors)
  root.add(new T.Points(flares,new T.PointsMaterial({map:glow,vertexColors:true,
    size:1.83,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})))
  return (i,color,mark,time)=>{
    const power=mark===i?.83:.25
    for(let j=0;j<3;j++)colors.setXYZ(i*3+j,color.r*power,color.g*power,color.b*power)
    if(mark===i){
      light.color.copy(color)
      cue.position.x=centers[i]
      cue.scale.setScalar(1+.054*Math.sin(time*7))
    }
    if(i===4){
      colors.needsUpdate=true
      cue.visible=mark>=0
    }
  }
}

export function parityKit(scene,glow){
  const root=new T.Group()
  root.name='RAID parity switches'
  root.visible=false
  root.position.set(0,deck,row)
  scene.add(root)
  const pad=switches(root)
  const lights=highlights(root,glow)
  const color=new T.Color(),primed=new T.Color(signal)
  return {tick(game,dt,time){
    const state=game.field?.type==='parity'?game.field:!game.flying?game.lastField:null
    root.visible=state?.type==='parity'
    if(!root.visible)return
    const correcting=state.playing&&state.feedbackTime>0
    const mark=state.finishing?-1:correcting?state.feedback:state.playing?state.flash:
      state.feedbackTime>0?state.feedback:state.guided?state.sequence[state.phase]:-1
    for(let i=0;i<5;i++){
      if(state.finishing)color.setHex(accepted).multiplyScalar(.84+.16*Math.sin(6*time-i))
      else if(i===mark){
        const hue=correcting?wrong:state.playing?signal:state.feedbackTime>0?accepted:guide
        color.setHex(hue).multiplyScalar(.9+.1*Math.sin(8*time))
      }else if(state.hold&&state.contact===i){
        color.setHex(idle).lerp(primed,state.hold/dwell)
      }else if(!state.playing&&state.sequence.indexOf(i)>=0&&state.sequence.indexOf(i)<state.phase){
        color.setHex(accepted).multiplyScalar(.34)
      }else color.setHex(idle)
      pad(i,state.press[i],color)
      lights(i,color,mark,time)
    }
  }}
}
