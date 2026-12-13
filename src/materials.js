import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { surfaces } from './simulation.js'

export function random(seed) {
  return ()=>{ seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296 }
}

export function texture(w,h,draw,repeat=false) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d')
  draw(ctx,w,h)
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}

export function studio(renderer,scene){
  // A high dynamic range studio reflected in the sheet metal and visor.
  const w=512,h=256, pixels=new Uint16Array(w*h*4)
  const lights=[
    [-.45,.7,.55, .30,.43, 4.8,5.1,5.4],
    [-.55,.30,-.8, .32,.12, 2,3.2,6.9],
    [.85,.44,-.25,.40,.08, 3,3.9,5.2],
    [.03,.99,.05,.5,.24,1.4,1.6,2],
    [.10,.1,.95,.13,.5,1.8,2,2.7]
  ]
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++){
    const v=(y/h-.5)*Math.PI,u=(x/w-.5)*Math.PI*2
    const a=Math.cos(v)*Math.cos(u), b=Math.sin(v), c=Math.cos(v)*Math.sin(u)
    const s=.025+.105*Math.max(0,b)
    let R=s*.62,G=s*.77,B=s*1.24
    for(const [lx,ly,lz,wx,wy,r,g,blue] of lights){
      const weight=Math.max(0,Math.min(1,(a*lx+b*ly+c*lz-.48)*5)) /
        (1+Math.pow((a*lz-c*lx)/wx,12)+Math.pow((ly>.9?c:b-ly)/wy,10))
      R+=r*weight;G+=g*weight;B+=blue*weight
    }
    for(const f of [R,G,B,1])pixels[i++]=T.DataUtils.toHalfFloat(f)
  }
  const panorama=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType)
  panorama.mapping=T.EquirectangularReflectionMapping
  panorama.needsUpdate=true
  const gen=new T.PMREMGenerator(renderer)
  scene.environment=gen.fromEquirectangular(panorama).texture
  scene.environmentIntensity=.56
  gen.dispose()
  panorama.dispose()
  const key=new T.DirectionalLight(0xfff8ee,2.34)
  key.position.set(-8,11,5)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-12,right:12,top:13,bottom:-13,near:.5,far:34})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.016
  key.shadow.bias=-.00012
  key.shadow.radius=2
  scene.add(key)
  const rim=new T.DirectionalLight(0x89acff,1.96)
  rim.position.set(1,4,-7)
  scene.add(rim,new T.HemisphereLight(0xc4d9ff,0x353853,.36))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
}

function brushed() {
  const rand=random(22)
  const brush=texture(512,512,(c,w,h)=>{
    c.fillStyle='#d4d4d4'
    c.fillRect(0,0,w,h)
    for(let i=0;i<9000;i++) {
      c.fillStyle='rgba(255,255,255,'+rand()*.11+')'
      c.fillRect(rand()*w,rand()*h,rand()*w*.55,.9)
      c.fillStyle='rgba(12,15,20,'+rand()*.06+')'
      c.fillRect(rand()*w,rand()*h,rand()*w*.55,.9)
    }
  },true)
  return brush
}

export function pcb() {
  return texture(1536,2560,(c,w,h)=>{
    const rand=random(477)
    c.fillStyle='#12372a'
    c.fillRect(0,0,w,h)
    c.save()
    c.scale(w/12.6,h/20)
    c.translate(6.3,10)
    for(let i=0;i<132;i++) {
      const x=rand()*12-6,z=rand()*16-10
      const sign=rand()>.5?1:-1
      const run=rand()*2+.1,bend=rand()*1.45,lead=rand()*2
      c.save()
      c.translate(x,z)
      if(rand()>.5)c.rotate(Math.PI/2)
      for(let k=0;k<3+rand()*9;k++){
        c.translate(0,.039)
        c.lineWidth=.012
        c.strokeStyle=rand()>.7?'#397159':'#164b3d'
        c.beginPath()
        c.moveTo(0,0)
        c.lineTo(run,0)
        c.lineTo(run+bend,sign*bend)
        c.lineTo(run+bend+lead,sign*bend)
        c.stroke()
        c.fillStyle=rand()>.78?'#ccae65':'#7c9c83'
        c.beginPath()
        c.arc(0,0,.018,0,2*Math.PI)
        c.fill()
        c.fillStyle='#102625'
        c.fillRect(-.009,-.009,.018,.018)
      }
      c.restore()
    }
    for(let i=0;i<330;i++) {
      const x=rand()*12-6,z=rand()*13-10
      c.strokeStyle='#a9c7ae'
      c.fillStyle='#bfcebb'
      c.lineWidth=.007
      c.font='.06px monospace'
      c.strokeRect(x,z,.11,.064)
      c.fillText('R'+Math.floor(rand()*3000),x+.13,z+.055)
      c.fillStyle='#d5ac5b'
      for(let k=0;k<4;k++) c.fillRect(x+k*.036,z-.04,.021,.029)
    }
    c.font='bold .18px monospace'
    c.fillStyle='#a7b9ac'
    c.fillText('POWEREDGE    R6525      REV A01',-3.15,-5.29)
    c.fillText('CPU 1',-3.4,.51)
    c.fillText('CPU 2',2.7,.51)
    c.restore()
    // Contact shadow layers under socket edges.
    for(const blur of [.42,.15,.05]){
      c.shadowColor='#01050af2'
      c.shadowBlur=blur*w/12.6
      c.fillStyle='#061816'
      for(const {x,z,w:width,d} of surfaces) {
        c.fillRect((6.3+x-width/2)*w/12.6,(10+z-d/2)*h/20,width*w/12.6,d*h/20)
      }
    }
  })
}

export function decal(kind) {
  const rand=random(8932)
  return texture(512,256,(c,w,h)=>{
    if(kind==='vent') {
      for(let y=0;y<8;y++)for(let x=0;x<18;x++) {
        const X=x*28+10+(y%2)*14,Y=y*31+19
        for(const offset of [2,0]){
          c.beginPath()
          for(let k=0;k<6;k++)c.lineTo(X+12*Math.sin(k*1.0472),Y+offset+13*Math.cos(k*1.0472))
          c.closePath()
          c.fillStyle=offset?'#eef3ff':'#090d13'
          c.fill()
        }
      }
      return
    }
    c.fillStyle=kind==='dark'?'#1d2227':'#e6e6e2'
    c.fillRect(0,0,w,h)
    c.fillStyle=kind==='dark'?'#d6e1ea':'#181a1b'
    c.font='bold 42px Arial'
    c.fillText(kind==='dark'?'NVMe   PCIe':'DELL  EMC',23,54)
    c.font='bold 21px monospace'
    c.fillText(kind==='dark'?'U.2   SSD   2.5"':'POWEREDGE   R6525',23,84)
    for(let i=0;i<2;i++) {
      let x=24
      while(x<339) {
        const width=2+rand()*5
        c.fillRect(x,106+i*66,width,38)
        x+=width+2+rand()*4
      }
    }
    c.font='16px monospace'
    c.fillText('CN-08W12G-77921-0A0      A02',24,234)
    for(let i=0;i<21;i++)for(let j=0;j<21;j++)if(rand()<.53)c.fillRect(372+5*i,18+5*j,5,5)
    c.font='bold 27px Arial'
    c.fillText('CE  FCC',365,202)
    c.font='14px Arial'
    c.fillText('Made in China',367,228)
  })
}

export function glowTexture(){
  return texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [stop,a] of [[0,1],[.1,.78],[.27,.32],[.5,.105],[.74,.035],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+a+')')
    c.fillStyle=g
    c.fillRect(0,0,128,128)
  })
}

export function materials(){
  const metal=(roughness,metalness,other={})=>new T.MeshStandardMaterial({roughness,metalness,vertexColors:true,...other})
  const brush=brushed()
  return {
    steel:metal(.39,.69,{map:brush,bumpMap:brush,bumpScale:.0009}),
    nickel:metal(.30,.79),
    matte:metal(.64,.08),
    satin:metal(.38,.43),
    board:metal(.67,.018,{map:pcb()}),
    bright:new T.MeshBasicMaterial({vertexColors:true}),
    whiteLabel:metal(.62,.03,{map:decal('white')}),
    blackLabel:metal(.52,.06,{map:decal('dark')}),
    holes:metal(.58,.14,{map:decal('vent'),alphaTest:.4})
  }
}

// Bake the static chassis into a handful of buffers, one draw per finish.
export class Batch {
  constructor(group,materials) {
    this.group=group
    this.materials=materials
    this.buffers={}
    this.boxGeo=new T.BoxGeometry()
    this.cylGeo=new T.CylinderGeometry(1,1,1,16)
    this.planeGeo=new T.PlaneGeometry()
    this.rounded=new Map()
    this.matrix=new T.Matrix4()
    this.normal=new T.Matrix3()
    this.v=new T.Vector3()
    this.color=new T.Color()
  }

  add(g,m,col,x,y,z,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0) {
    const data=this.buffers[m]??={p:[],n:[],uv:[],color:[],index:[]}
    const base=data.p.length/3
    const {normal,position,uv}=g.attributes
    this.matrix.makeRotationFromEuler(new T.Euler(rx,ry,rz))
    this.matrix.scale(this.v.set(sx,sy,sz))
    this.matrix.setPosition(x,y,z)
    this.normal.getNormalMatrix(this.matrix)
    this.color.set(col)
    for(let i=0;i<position.count;i++){
      const v=this.v.fromBufferAttribute(position,i).applyMatrix4(this.matrix)
      data.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(normal,i).applyNormalMatrix(this.normal)
      data.n.push(v.x,v.y,v.z)
      data.uv.push(uv.getX(i),uv.getY(i))
      data.color.push(this.color.r,this.color.g,this.color.b)
    }
    if(g.index)for(const j of g.index.array)data.index.push(j+base)
    else for(let i=0;i<position.count;i++)data.index.push(i+base)
  }

  box(m,col,x,y,z,w,h,d,bevel=0,rx=0,ry=0,rz=0) {
    if(!bevel)return this.add(this.boxGeo,m,col,x,y,z,w,h,d,rx,ry,rz)
    const key=[w,h,d,bevel].join()
    if(!this.rounded.has(key))this.rounded.set(key,new RoundedBoxGeometry(w,h,d,1,bevel))
    this.add(this.rounded.get(key),m,col,x,y,z,1,1,1,rx,ry,rz)
  }

  cyl(m,col,x,y,z,r,h,rx=0,rz=0) {
    this.add(this.cylGeo,m,col,x,y,z,r,h,r,rx,0,rz)
  }

  plane(m,x,y,z,w,d,rx=-Math.PI/2,ry=0,col=0xffffff) {
    this.add(this.planeGeo,m,col,x,y,z,w,d,1,rx,ry)
  }

  tube(m,col,points,r,segments=28) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const start=this.buffers[m]?.index.length??0
    this.add(new T.TubeGeometry(curve,segments,r,8,false),m,col,0,0,0)
    const data=this.buffers[m]
    ;(data.tubes??=[]).push([start,data.index.length])
  }

  finish(cast=true) {
    for(const [key,data] of Object.entries(this.buffers)) {
      const geo=new T.BufferGeometry()
      for(const [field,name,size] of [['p','position',3],['n','normal',3],['uv','uv',2],['color','color',3]]) {
        geo.setAttribute(name,new T.Float32BufferAttribute(data[field],size))
      }
      geo.setIndex(data.index)
      if(data.tubes)geo.userData.tubes=data.tubes
      const mesh=new T.Mesh(geo,this.materials[key])
      mesh.receiveShadow=key!=='bright'
      mesh.castShadow=cast&&!['bright','board','holes','whiteLabel','blackLabel'].includes(key)
      this.group.add(mesh)
    }
    this.buffers={}
  }
}
