import * as T from 'three'
import { HardwareBatch } from './hardware.js'

const q=Math.PI/2
const ink=0x111720,graphite=0x333e4f,nickel=0xbac7d6
const amber=0xffa31c,green=0x36ff9d

// Coordinates are relative to the top of the mounting plate at y=1.550.
// Turn the profiles around the stem so the rolled edges reflect the studio.
function turned(profile){
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48)
}

function mount(b,x) {
  b.box('shell',ink,x,-.055,0,.62,.074,.62,.021)
  b.box('shell',nickel,x,-.019,0,.619,.027,.619,.012)
  b.box('shell',graphite,x,-.006,0,.607,.012,.607,.009)
  for(const s of [-1,1])for(const t of [-1,1]){
    const px=x+s*.254,z=t*.254
    b.cyl('shell',ink,px,.0003,z,.034,.001)
    b.cyl('shell',nickel,px,.001,z,.026,.001)
    for(const a of [.2,.2+q])b.box('shell',ink,px,.002,z,.033,.001,.007,0,0,a*s)
  }
  b.add(turned([[.278,0],[.278,.007],[.272,.011],[.23,.011]]),'shell',ink,x,0,0)
  b.add(turned([[.269,.007],[.266,.016],[.258,.024],[.242,.024],
    [.235,.017],[.235,.008]]),'shell',nickel,x,0,0)
  b.add(new T.RingGeometry(.203,.241,48),'shell',ink,x,.017,0,1,1,1,-q)
  // Four tool slots in the retaining nut.
  for(let i=0;i<4;i++){
    const a=i*q
    b.box('shell',graphite,x+.25*Math.sin(a),.024,.25*Math.cos(a),.022,.001,.014,0,0,a)
  }
}

function pushButton(parent,x,glow){
  const cap=new T.Group()
  cap.position.x=x
  parent.add(cap)
  const lens=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const b=new HardwareBatch(cap,{lens})
  b.add(turned([[.216,-.01],[.23,.014],[.23,.046],[.223,.053]]),'lens',0xbdc6ce,0,0,0)
  b.add(turned([[.223,.053],[.214,.058],[.205,.059]]),'lens',0xffffff,0,0,0)
  b.add(new T.CircleGeometry(.206,48),'lens',0xdce1e6,0,.059,0,1,1,1,-q)
  // Moulded power glyph stays readable when the overhead lighting cuts out.
  b.add(new T.RingGeometry(.087,.121,44,1,q+.5,Math.PI*2-1),'lens',ink,0,.06,0,1,1,1,-q)
  b.box('lens',ink,0,.059,-.078,.036,.002,.128)
  for(const z of [-.142,-.014])b.cyl('lens',ink,0,.059,z,.018,.002)
  b.finish(false)

  const halo=new T.Sprite(new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,toneMapped:false}))
  halo.position.y=.069
  cap.add(halo)
  const ripple=new T.Mesh(new T.RingGeometry(.239,.255,56),new T.MeshBasicMaterial({
    color:green,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending
  }))
  ripple.rotation.x=-q
  ripple.position.set(x,.064,0)
  parent.add(ripple)

  let latched=false,flash=0
  return (pressed,active,dt,time)=>{
    if(pressed!==latched){
      latched=pressed
      flash=pressed ? 1 : 0
    }
    cap.position.y=pressed ? -.03 : 0
    const pulse=.5+.5*Math.cos(5.6*time)
    lens.color.set(pressed?green:amber)
    lens.color.multiplyScalar(pressed ? 1+flash : active ? .84+.47*pulse : .17)
    halo.material.color.set(pressed?green:amber)
    halo.material.opacity=pressed ? .28+.58*flash : active ? .24+.26*pulse : .025
    halo.scale.setScalar(.87+.21*pulse+.29*flash)
    ripple.visible=flash>0
    if(flash>0){
      ripple.scale.setScalar(1+1.82*(1-flash))
      ripple.material.opacity=flash
      flash=Math.max(0,flash-dt*2.35)
    }
  }
}

export function breakers(scene,glow){
  const group=new T.Group()
  group.position.set(0,1.55,3.55)
  group.visible=false
  scene.add(group)
  const shell=new T.MeshStandardMaterial({vertexColors:true,metalness:.55,roughness:.33})
  const mounts=new HardwareBatch(group,{shell})
  const controls=[-1.52,1.52].map(x=>{
    mount(mounts,x)
    return pushButton(group,x,glow)
  })
  mounts.finish(false)
  return {
    tick(game,dt,time){
      group.visible=game.job?.type==='restart'
      if(!group.visible)return
      const phase=game.field?.phase??0
      for(let i=0;i<2;i++)controls[i](phase>i,phase===i,dt,time)
    }
  }
}
