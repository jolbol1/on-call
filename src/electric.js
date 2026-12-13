import * as T from 'three'
import { Batch, random } from './materials.js'
import { heightAt } from './simulation.js'

const live = [.21, .32, 1], corona = [.43, .77, 1], warning = [1, .31, .035]
const circle = Math.PI * 2

// Turned ceramic insulator, copper collars and nickel-plated contact. The
// origin is the discharge point, so changing the post height never moves it.
function terminal() {
  const group = new T.Group()
  const mat = new T.MeshStandardMaterial({ vertexColors:true, roughness:.36, metalness:.42 })
  const b = new Batch(group, { post:mat })
  const disc = (color,y,r,h) => b.cyl('post',color,0,y,0,r,h)
  disc(0x1c2838,-.335,.103,.05)
  disc(0xc4853a,-.304,.086,.021)
  disc(0x455267,-.193,.05,.232)
  for (let i=0; i<4; i++) {
    disc(0xcad8ee,-.267+i*.048,.078,.021)
    disc(0x77889f,-.282+i*.048,.068,.011)
  }
  disc(0x302b31,-.089,.087,.028)
  disc(0xff8c31,-.072,.084,.011)
  disc(0xcd853e,-.056,.071,.023)
  b.add(new T.SphereGeometry(.05,12,8),'post',0xdbe9ff,0,-.043,0)
  b.finish(false)
  return group.children[0]
}

// Send all channels, branches, contact glows and spark trails in one draw.
// A projected capsule has a crisp white core from either side and remains a
// luminous point when a segment is viewed end-on.
function discharge(glow) {
  return new T.ShaderMaterial({
    uniforms: { halo: { value:glow } },
    transparent:true, depthWrite:false, toneMapped:false,
    side:T.DoubleSide, forceSinglePass:true, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 startPoint, endPoint;
      attribute vec3 hue;
      varying vec2 coord;
      varying vec3 tint;
      varying float span, cap, opacity;
      void main() {
        vec3 a = (modelViewMatrix * vec4(startPoint.xyz, 1.)).xyz;
        vec3 b = (modelViewMatrix * vec4(endPoint.xyz, 1.)).xyz;
        vec3 p = mix(a, b, uv.x);
        vec2 delta = (a.xy * b.z - b.xy * a.z) / max(.01, -(a.z+b.z)*.5);
        float len = length(delta);
        vec2 tangent = len > .00001 ? delta / len : vec2(1., 0.);
        float radius = max(startPoint.w, -.004 * p.z);
        vec2 corner = 2. * uv - 1.;
        span = len * .5 / radius;
        cap = mix(1., .29, smoothstep(.0, .7, span));
        coord = corner * vec2(span + cap, 1.);
        p.xy += radius * (corner.x * cap * tangent + corner.y * vec2(-tangent.y, tangent.x));
        tint = hue;
        opacity = endPoint.w * smoothstep(.13, .54, -p.z);
        gl_Position = projectionMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D halo;
      varying vec2 coord;
      varying vec3 tint;
      varying float span, cap, opacity;
      void main() {
        vec2 q = vec2(max(0., abs(coord.x) - span) / cap, coord.y);
        float d = length(q);
        float glow = texture2D(halo, .5 + q * .5).a;
        float core = 1. - smoothstep(.023, .119, d);
        gl_FragColor = vec4(tint * glow * 1.34 + vec3(.86 * core), opacity);
      }
    `
  })
}

function boltBuffer(count, material) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  const attr = size => new T.InstancedBufferAttribute(new Float32Array(count*size),size)
    .setUsage(T.DynamicDrawUsage)
  const a = attr(4), b = attr(4), tint = attr(3)
  geo.setAttribute('startPoint',a)
  geo.setAttribute('endPoint',b)
  geo.setAttribute('hue',tint)
  const mesh = new T.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  let n = 0
  function segment(x,y,z,u,v,w,r,color,energy) {
    a.setXYZW(n,x,y,z,r)
    b.setXYZW(n,u,v,w,energy)
    tint.setXYZ(n,color[0],color[1],color[2])
    n++
  }
  function commit() {
    geo.instanceCount = n
    mesh.visible = n > 0
    if(n) {
      a.needsUpdate = b.needsUpdate = tint.needsUpdate = true
      n = 0
    }
  }
  return { mesh, segment, commit }
}

function channel(draw, arc, rng) {
  const {x,y,z,length,axis} = arc
  const dx = axis==='x'?1:0, dz = 1-dx
  const count = Math.min(36,Math.ceil(length*13))
  let ax=x-dx*length/2, ay=y, az=z-dz*length/2
  const phase = rng()*circle
  for (let i=1; i<=count; i++) {
    const t=i/count, d=(t-.5)*length
    const envelope = Math.sin(Math.PI*t)
    const across = envelope*(Math.sin(phase+9*t)*.076 + (rng()-.5)*.115)
    const rise = envelope*(Math.cos(phase+13*t)*.06 + (rng()-.33)*.127)
    const bx=x+dx*d-dz*across, by=y+rise, bz=z+dz*d+dx*across
    draw(ax,ay,az,bx,by,bz,.088+rng()*.031,live,.94)
    if (i%4===2 && i<count) {
      // Thin forks split off the ionized path and taper into the air gap.
      let px=bx, py=by, pz=bz
      const theta = rng()*circle
      const step = (rng()>.5?1:-1)*.043
      for(let k=0; k<4; k++) {
        const r=.047*(1+rng()*.44)
        const nx=px+dx*step-dz*Math.cos(theta)*r
        const ny=py+Math.sin(theta)*r+(rng()-.5)*.068
        const nz=pz+dz*step+dx*Math.cos(theta)*r
        draw(px,py,pz,nx,ny,nz,.049-.009*k,live,.81-.145*k)
        px=nx;py=ny;pz=nz
      }
    }
    ax=bx;ay=by;az=bz
  }
}

// A small pre-discharge shower warns the pilot without implying the gap is
// already bridged. Sparks follow ballistic paths independently of frame rate.
function sparks(draw,x,y,z,hot,time,seed) {
  const color = hot ? corona : warning
  const power = hot ? .82+.12*Math.sin(time*22+seed) : .59+.21*Math.sin(time*9+seed)
  draw(x,y,z,x,y,z,hot ? .35 : .23,color,power)
  for(let j=0; j<(hot?12:6); j++) {
    const angle = j*2.4+seed
    const t = (time*(3.2+.71*Math.cos(angle))+j*.217+seed)%1
    const vx=Math.cos(angle)*.229, vz=Math.sin(angle)*.229
    const vy=.42+.21*Math.sin(angle*7)
    const end=t+.084
    draw(x+vx*t,y+(vy-.62*t)*t,z+vz*t,
         x+vx*end,y+(vy-.62*end)*end,z+vz*end,
         hot ? .021 : .016,color,(1-t)*.98)
  }
}

function shock(draw,game,time) {
  const p = game.player
  const radius = game.flying ? .214 : .126
  const strength = Math.min(1, game.shock*5)
  const rng = random(118 + Math.floor(time*21))
  for(let i=0;i<3;i++) {
    const a=i*circle/3 + time*8
    for(let j=0;j<6;j++){
      const b=a+j*.23
      const r=radius*(.8+rng()*.31)
      const y=p.y+(game.flying ? 0 : .097)+.09*Math.sin(3*b)
      draw(p.x+Math.cos(b)*r,y,p.z+Math.sin(b)*r,
           p.x+Math.cos(b+.26)*r,y+(rng()-.5)*.112,p.z+Math.sin(b+.26)*r,
           .047,corona,strength)
    }
  }
}

export function electricalEffects(scene, glow) {
  const cap = terminal()
  const material = discharge(glow)
  const matrix = new T.Matrix4()
  let posts, bolts, capacity=0

  function allocate(size) {
    if(posts) {
      scene.remove(posts,bolts.mesh)
      posts.dispose()
      bolts.mesh.geometry.dispose()
    }
    capacity=size
    posts=new T.InstancedMesh(cap.geometry,cap.material,capacity*2)
    posts.frustumCulled=false
    // At most 36 main segments, nine four-segment forks, 26 contact
    // effects per pair and 18 segments of feedback on the pilot.
    bolts=boltBuffer(capacity*98+18,material)
    scene.add(posts,bolts.mesh)
  }

  return {
    tick(game,dt,time) {
      const arcs = game.arcs ?? []
      if(!posts||arcs.length>capacity)allocate(Math.max(1,arcs.length))
      posts.visible=arcs.length>0
      posts.count=2*arcs.length
      for(let i=0;i<arcs.length;i++) {
        const arc=arcs[i], hot=arc.phase==='live'
        for(let k=0;k<2;k++) {
          const d = (k-.5)*arc.length
          const x=arc.x+(arc.axis==='x'?d:0)
          const z=arc.z+(arc.axis==='z'?d:0)
          const height=Math.max(.16,arc.y-heightAt(x,z))
          matrix.makeScale(1,height/.36,1)
          matrix.setPosition(x,arc.y,z)
          posts.setMatrixAt(i*2+k,matrix)
          if(arc.phase!=='safe')sparks(bolts.segment,x,arc.y,z,hot,time,i*1.73+k*.93)
        }
        // Hold the discharge shape briefly so the fork remains legible.
        if(hot)channel(bolts.segment,arc,random(8543+i*39193+Math.floor(time*17)))
      }
      posts.instanceMatrix.needsUpdate=true
      if(game.shock>0)shock(bolts.segment,game,time)
      bolts.commit()
    }
  }
}
