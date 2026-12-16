// 以完整的方形体积切分地表、地幔和星核。每格只属于一片，贯通柱里的格子也保留。
// 只为相邻片的交界生成两面，整块翻开时会露出真实的台阶断层，内部没有空球。
import { Vector3 } from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { CrustMesh, coordinate, extent, indexOf, incident, material, middle, seat, step } from './造型.ts';
import { chartIndex, mapSurface } from './表皮.ts';

const { abs, max, min, floor, sin, cos } = Math;
const plane=extent*extent;

// 远离穿刺线的厚层成大块，通道内受到剪切的物质破成小块。扰动施加在取样位置，格面仍严格正交。
function cellsAt(scale:number,seed:number) {
  const side=Math.ceil(extent/scale)+5;
  const count=side**3;
  const random=mulberry32(seed);
  const sx=new Float32Array(count),sy=new Float32Array(count),sz=new Float32Array(count);
  const ids=new Uint16Array(count);
  for(let k=0;k<count;k++){
    sx[k]=k%side+.12+.76*random();
    sy[k]=floor(k/side)%side+.12+.76*random();
    sz[k]=floor(k/(side*side))+.12+.76*random();
  }
  return (x:number,y:number,z:number,label:number)=>{
    const u=2+x/scale,v=2+y/scale,w=2+z/scale;
    let best=Infinity,id=0;
    for(let c=floor(w)-1;c<=floor(w)+1;c++) for(let b=floor(v)-1;b<=floor(v)+1;b++){
      const left=floor(u)-1+side*(b+side*c);
      for(let i=left;i<left+3;i++){
        const dx=u-sx[i],dy=v-sy[i],dz=w-sz[i];
        const d=dx*dx+dy*dy+dz*dz;
        if(d<best){best=d;id=i;}
      }
    }
    return ids[id] ||= label;
  };
}

function fill(model:CrustMesh,heights:Uint8Array) {
  const {cells,pieces}=model;
  const rock=cellsAt(17.27,46577),rim=cellsAt(6.8,78214),core=cellsAt(3.17,82349);
  const random=mulberry32(842571);
  const low=middle-.5;
  const curl=Array.from({length:extent},(_,i)=>1.61*sin(.119*i)+.85*cos(.33*i)+.41*sin(.68*i));
  for(let k=1;k<extent-1;k++) {
    const z=k-low,az=abs(z),reach=(step*z-seat.z)/incident.z;
    const ox=incident.x*reach/step,oy=incident.y*reach/step;
    const bore=(.069+.061*max(0,reach-.35))/step;
    for(let j=1;j<extent-1;j++) {
      const y=j-low,ay=abs(y),dy=y-oy;
      for(let i=1;i<extent-1;i++) {
        const x=i-low,ax=abs(x);
        const h=max(ax,ay,az);
        const face=h===az ? (z>0?2:5) : h===ax ? (x>0?0:3) : y>0?1:4;
        const index=h===az ? chartIndex(face,i,j) : h===ax ? chartIndex(face,j,k) : chartIndex(face,k,i);
        if(h>heights[index])continue;
        const dx=x-ox,r2=dx*dx+dy*dy;
        const radius=bore+.49*curl[i]+.38*curl[j];
        const opening=22+9*max(0,reach-.38)+1.4*curl[k]+curl[j];
        const channel=r2<radius*radius;
        const cell=channel?core:r2<opening*opening?rim:rock;
        const bloom=channel?.19:.94;
        const id=cell(i+bloom*(curl[k]+.46*curl[j]),j+bloom*(curl[i]+.69*curl[k]),
          k+bloom*(curl[j]-.47*curl[i]),pieces.length+1);
        if(id>pieces.length) pieces.push({center:new Vector3(),count:0,seed:random(),channel});
        cells[indexOf(i,j,k)]=id;
        const piece=pieces[id-1];
        piece.count++;
        piece.center.x+=x;
        piece.center.y+=y;
        piece.center.z+=z;
      }
    }
  }
  for(const piece of pieces)piece.center.multiplyScalar(step/piece.count);
}

// 一个切平面内，将同一物体、同一侧、同种材质的相连格合为最大矩形。格点明暗在着色时逐格取。
function meshFaces(model:CrustMesh,axis:number) {
  const { cells }=model;
  const strides=[1,extent,plane];
  const advance=strides[axis],right=strides[(axis+1)%3],up=strides[(axis+2)%3];
  const from=new Int32Array(plane),to=new Int32Array(plane);
  const coord=(i:number)=>coordinate(i,axis);
  function draw(mask:Int32Array,h:number,sign:number) {
    for(let y=1;y<extent-1;y++)for(let x=1;x<extent-1;x++){
      const p=y*extent+x,value=mask[p];
      if(!value)continue;
      let w=1,d=1;
      while(mask[p+w]===value)w++;
      next:while(y+d<extent-1){
        const start=p+d*extent;
        for(let j=0;j<w;j++)if(mask[start+j]!==value)break next;
        d++;
      }
      for(let j=0;j<d;j++)mask.fill(0,p+extent*j,p+extent*j+w);
      const u0=coordinate(x,(axis+1)%3),u1=coordinate(x+w,(axis+1)%3);
      const v0=coordinate(y,(axis+2)%3),v1=coordinate(y+d,(axis+2)%3);
      const u=(u0+u1)*.5,v=(v0+v1)*.5;
      model.face(axis===0?h:axis===1?v:u,axis===1?h:axis===2?v:u,axis===2?h:axis===0?v:u,
        sign*(axis+1),u1-u0,v1-v0,abs(value)-1,value>0?material.land:material.section);
      x+=w-1;
    }
  }
  for(let s=1;s<extent;s++){
    for(let y=1;y<extent-1;y++)for(let x=1;x<extent-1;x++){
      const k=s*advance+y*up+x*right;
      const a=cells[k-advance],b=cells[k];
      if(a===b)continue;
      const p=y*extent+x;
      from[p]=b?-a:a;
      to[p]=a?-b:b;
    }
    draw(from,coord(s),1);
    draw(to,coord(s),-1);
  }
}

export function addCrust(model:CrustMesh) {
  const heights=mapSurface(model);
  fill(model,heights);
  for(let i=0;i<3;i++)meshFaces(model,i);
  return heights;
}
