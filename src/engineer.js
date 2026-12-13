import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function engineer(scene,glow) {
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group()
    g.position.set(x,y,z)
    parent.add(g)
    return g
  }
  const root=group(scene), body=group(root),head=group(body,0,1.48,.015)
  const material=(color,roughness=.38,metalness=.22)=>new T.MeshStandardMaterial({color,roughness,metalness})
  const white=material(0xf4f7ff,.32,.16), rubber=material(0x161e32,.65,.13)
  const blue=material(0x304cff,.32,.3),steel=material(0x72859c,.29,.64)
  const visor=material(0x071126,.18,.63),orange=material(0xff6605)
  const cyan=new T.MeshBasicMaterial({color:0x68eeff,toneMapped:false})
  const mesh=(parent,geometry,material,x,y,z)=>{
    const m=new T.Mesh(geometry,material)
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  const box=(parent,mat,x,y,z,w,h,d,r=.05)=>mesh(parent,new RoundedBoxGeometry(w,h,d,2,r),mat,x,y,z)
  const sphere=new T.SphereGeometry(1,24,16)
  const ball=(parent,mat,x,y,z,w,h,d)=>{
    const m=mesh(parent,sphere,mat,x,y,z)
    m.scale.set(w,h,d)
    return m
  }
  const disc=(parent,mat,x,y,z,r,d,rz=0)=>{
    const m=mesh(parent,new T.CylinderGeometry(r,r,d,24),mat,x,y,z)
    m.rotation.z=rz
    return m
  }
  // A pressure suit with a tool pack, a short radio aerial and service lamp.
  box(body,rubber,0,.61,0,.575,.415,.424,.128)
  box(body,white,0,.844,0,.656,.566,.486,.148)
  box(body,blue,0,.833,.235,.36,.25,.064,.032)
  box(body,cyan,0,.869,.271,.184,.047,.021,.01)
  disc(body,rubber,0,1.12,0,.34,.139)
  box(body,rubber,0,.83,-.286,.658,.73,.341,.103)
  box(body,blue,0,.845,-.42,.584,.567,.153,.075)
  box(body,white,0,.846,-.49,.399,.283,.077,.034)
  for(let i=0;i<3;i++)box(body,steel,0,.786+i*.063,-.532,.223,.033,.019,.009)
  box(body,orange,.314,.578,.055,.156,.223,.201)
  ball(head,white,0,.013,0,.561,.521,.516)
  box(head,rubber,0,.016,.226,1.009,.683,.659,.323)
  box(head,visor,0,.012,.254,.947,.602,.666,.291)
  for(const s of [-1,1]){
    ball(head,cyan,s*.162,.027,.586,.045,.108,.023)
    disc(head,steel,s*.521,0,.009,.203,.092,Math.PI/2)
    disc(head,blue,s*.589,0,.009,.169,.087,Math.PI/2)
    disc(head,white,s*.636,0,.009,.096,.026,Math.PI/2)
  }
  disc(head,steel,-.441,.375,-.158,.021,.562,-.176)
  ball(head,orange,-.491,.659,-.158,.059,.059,.059)
  box(head,blue,0,.498,.024,.162,.073,.447,.034)
  box(head,white,0,.4,.349,.256,.154,.156)
  box(head,cyan,0,.397,.431,.143,.072,.036,.018)

  const limbs=[]
  for(const side of [-1,1]){
    const leg=group(body,side*.18,.538,0)
    box(leg,rubber,0,-.153,0,.24,.324,.252,.084)
    box(leg,white,0,-.3,0,.272,.219,.281,.064)
    box(leg,rubber,0,-.439,.046,.315,.218,.401,.069)
    box(leg,blue,0,-.48,.04,.326,.089,.42,.043)
    const arm=group(body,side*.382,1.006,0)
    arm.rotation.z=side*.222
    ball(arm,blue,0,-.045,0,.164,.166,.169)
    box(arm,white,0,-.219,0,.244,.324,.25,.104)
    box(arm,rubber,0,-.392,.055,.234,.233,.242,.098)
    box(arm,orange,0,-.303,.012,.247,.065,.258,.028)
    limbs.push({leg,arm,side})
  }
  const shadowMat=new T.MeshBasicMaterial({color:0x000008,transparent:true,map:glow,depthWrite:false})
  const shadow=mesh(scene,new T.PlaneGeometry(2.5,2.5),shadowMat,0,0,0)
  shadow.rotation.x=-Math.PI/2
  const ring=mesh(scene,new T.RingGeometry(.574,.602,52),new T.MeshBasicMaterial({color:0x97d7ff,transparent:true,opacity:.89,depthWrite:false}),0,0,0)
  ring.rotation.x=-Math.PI/2
  const jet=mesh(body,new T.ConeGeometry(.204,.63,14),cyan,0,.17,-.38)
  jet.rotation.x=Math.PI
  let gait=0,face=0,squash=0
  return {
    land(){squash=.16},
    animate(game,dt,t,azimuth) {
      shadow.visible=ring.visible=root.visible=!game.flying
      if(game.flying)return
      const p=game.player, active=game.mode!=='ready'
      const walking=Math.min(1,Math.hypot(p.vx,p.vz)/2.18)
      if(!active)face=azimuth-.08
      else {
        const turn=p.angle-face
        face+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*17))
      }
      root.position.set(p.x,p.y,p.z)
      root.rotation.y=face
      root.scale.setScalar(.086)
      squash*=Math.exp(-dt*16)
      body.scale.y=1-squash
      gait+=dt*walking*14.3
      body.position.y=.023+.021*Math.sin(t*3)+(p.grounded?.082*walking*Math.abs(Math.cos(gait)):0)
      body.rotation.x=walking*.102+(game.repair?.18:0)
      head.rotation.y=!active?.17*Math.sin(t*1.55):0
      head.rotation.x=(game.repair?.256:0)+.05*Math.sin(t*2.6)
      for(const {leg,arm,side} of limbs) {
        leg.rotation.x=p.grounded?Math.sin(gait)*side*.772*walking:side*.463
        arm.rotation.x=game.repair?-1.29+Math.sin(t*20)*side*.387:-leg.rotation.x*.82-.13
        arm.rotation.z=side*(p.grounded?.238:.945)
      }
      jet.visible=!p.grounded&&!game.airJump&&p.vy>0
      white.emissive.setHex(game.recovery>.47&&Math.floor(t*12)%2?0x9e3119:0x000000)
      const floor=game.floor(p.x,p.z)
      shadow.position.set(p.x,floor+.006,p.z)
      shadow.scale.setScalar(.093)
      ring.scale.setScalar(.103)
      shadowMat.opacity=.97/(1+(p.y-floor)*.631)
      ring.position.copy(shadow.position)
      ring.position.y+=.004
    }
  }
}
