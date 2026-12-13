import * as T from 'three'

// Index the actual upward-facing triangles once. The chassis is mostly static,
// so a vertical ray only has to visit the faces in a single 0.125-unit cell.
// Cable spans have headroom below them. The removable bay has a separate flag.
const binsPerUnit=8
const cols=112,rows=176
const cellX=x=>Math.floor((x+7)*binsPerUnit)
const cellZ=z=>Math.floor((z+11)*binsPerUnit)
const directions=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]

export function indexHardware(roots,removable){
  const bins=Array.from({length:cols*rows},()=>[])
  const values=[]
  const p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3()
  for(const root of roots){
    root.updateMatrixWorld(true)
    root.traverse(obj=>{
      if(!obj.isMesh||obj.isInstancedMesh||obj.material.transparent)return
      const {index,attributes,userData}=obj.geometry
      const coords=attributes.position
      const count=index?.count??coords.count
      const spans=userData.tubes??[]
      let span=0
      for(let i=0;i<count;i+=3){
        p.fromBufferAttribute(coords,index?index.getX(i):i).applyMatrix4(obj.matrixWorld)
        q.fromBufferAttribute(coords,index?index.getX(i+1):i+1).applyMatrix4(obj.matrixWorld)
        r.fromBufferAttribute(coords,index?index.getX(i+2):i+2).applyMatrix4(obj.matrixWorld)
        const ux=q.x-p.x,uz=q.z-p.z,vx=r.x-p.x,vz=r.z-p.z
        const det=ux*vz-uz*vx
        if(det>=-1e-10||Math.max(p.y,q.y,r.y)<.175)continue
        const a=Math.max(0,cellX(Math.min(p.x,q.x,r.x)))
        const b=Math.min(cols-1,cellX(Math.max(p.x,q.x,r.x)))
        const c=Math.max(0,cellZ(Math.min(p.z,q.z,r.z)))
        const d=Math.min(rows-1,cellZ(Math.max(p.z,q.z,r.z)))
        while(span<spans.length&&i>=spans[span][1])span++
        const wire=span<spans.length&&i>=spans[span][0]
        const start=values.length
        values.push(p.x,p.z,p.y,vz/det,-vx/det,-uz/det,ux/det,q.y-p.y,r.y-p.y,wire?1:root.name===removable?2:0)
        for(let z=c;z<=d;z++)for(let x=a;x<=b;x++)bins[z*cols+x].push(start)
      }
    })
  }
  const data=new Float64Array(values)
  function surface(x,z,feet=Infinity,emptyBay=false){
    const ix=cellX(x),iz=cellZ(z)
    if(ix<0||iz<0||ix>=cols||iz>=rows)return .18
    const group=bins[iz*cols+ix]
    let top=.18
    for(let n=0;n<group.length;n++){
      const i=group[n],dx=x-data[i],dz=z-data[i+1]
      const u=dx*data[i+3]+dz*data[i+4]
      if(u<-.000001||u>1.000001)continue
      const v=dx*data[i+5]+dz*data[i+6]
      if(v<-.000001||u+v>1.000001)continue
      const h=data[i+2]+u*data[i+7]+v*data[i+8]
      if(h<=top)continue
      const kind=data[i+9]
      if(kind===1&&h>feet+.296||kind===2&&emptyBay)continue
      top=h
    }
    return top
  }
  function height(x,z,radius=.037,feet=Infinity,empty=false){
    let top=surface(x,z,feet,empty)
    if(!radius)return top
    for(let i=0;i<8;i++){
      const d=directions[i]
      top=Math.max(top,surface(x+d[0]*radius,z+d[1]*radius,feet,empty))
    }
    return top
  }
  return {surface,height,triangles:data.length/10}
}
