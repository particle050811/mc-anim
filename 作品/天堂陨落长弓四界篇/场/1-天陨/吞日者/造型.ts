// 月体局部坐标。格距只控制断面的精度，贴图、寄染区和小型增生另有更细的采样。
import * as T from 'three';
import { forward, halfSide, moonSide, target, viewTilt } from '../轨道.ts';

const inverse = viewTilt.clone().invert();
export const seat = target.clone().applyQuaternion(inverse);
export const incident = forward.clone().applyQuaternion(inverse);
export const side = 144;
export const extent = side+16;
export const step = moonSide/side;
export const middle = extent/2;
export const indexOf = (x:number,y:number,z:number) => x+extent*(y+extent*z);
export const material = { land:0,section:1,root:2,chitin:3,nerve:4,crown:5 } as const;
const contactLayer = Math.round(seat.z/step);

// 正面撞点仍和原来箭路的终点精确重合，厚度差留在同一层内消化。
export const coordinate = (i:number,axis:number) => axis===2 && i-middle===contactLayer ? seat.z : (i-middle)*step;

export type Piece = {
  center: T.Vector3;
  count: number;
  seed: number;
  channel: boolean;
};

// 一个实例只是一片轴对齐的矩形。剥开后可见的内部界面也要成对保留，平时靠实体自身遮住。
export class CrustMesh {
  private readonly faces: number[] = [];
  private readonly size: number[] = [];
  readonly cells = new Uint16Array(extent**3);
  readonly pieces: Piece[] = [];
  readonly map = new Uint8Array(6*extent*extent*4);

  face(x:number,y:number,z:number,axis:number,w:number,h:number,id:number,kind:number) {
    this.faces.push(x,y,z,axis);
    this.size.push(w,h,id,kind);
  }

  box(p:T.Vector3,d:T.Vector3,id:number,kind:number) {
    for(const sign of [-1,1]) {
      this.face(p.x+sign*d.x*.5,p.y,p.z,sign,d.y,d.z,id,kind);
      this.face(p.x,p.y+sign*d.y*.5,p.z,2*sign,d.z,d.x,id,kind);
      this.face(p.x,p.y,p.z+sign*d.z*.5,3*sign,d.x,d.y,id,kind);
    }
  }

  // 每个小面只在建模时查一次同片邻格。方形剪影和格面不动，热光方向适当参考断层的整体坡向。
  private slopes() {
    const normals=new Int8Array(this.faces.length/4*3);
    const xyz=[0,0,0];
    const sums=[0,0,0];
    const layer=extent*extent;
    for(let i=0;i<this.faces.length;i+=4){
      const sign=Math.sign(this.faces[i+3]);
      const axis=Math.abs(this.faces[i+3])-1;
      const index=3*i/4;
      if(this.size[i+3]!==material.section){
        normals[index+axis]=sign*127;
        continue;
      }
      for(let j=0;j<3;j++){
        xyz[j]=Math.floor(this.faces[i+j]/step+middle-(j===axis?.5*sign:0));
        sums[j]=0;
      }
      const id=this.size[i+2]+1;
      const at=indexOf(xyz[0],xyz[1],xyz[2]);
      const loX=Math.max(-2,-xyz[0]),hiX=Math.min(2,extent-1-xyz[0]);
      const loY=Math.max(-2,-xyz[1]),hiY=Math.min(2,extent-1-xyz[1]);
      for(let k=Math.max(-2,-xyz[2]);k<=Math.min(2,extent-1-xyz[2]);k++)for(let j=loY;j<=hiY;j++){
        const row=at+k*layer+j*extent;
        for(let x=loX;x<=hiX;x++){
          if(this.cells[row+x]!==id)continue;
          const w=1/(1+x*x+j*j+k*k);
          sums[0]-=w*x;sums[1]-=w*j;sums[2]-=w*k;
        }
      }
      sums[axis]+=sign*3.9;
      const norm=127/Math.max(.001,Math.hypot(...sums));
      for(let j=0;j<3;j++)normals[index+j]=Math.round(sums[j]*norm);
    }
    return normals;
  }

  finish() {
    const plane = new T.PlaneGeometry(1,1);
    const geometry = new T.InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    geometry.setAttribute('position',plane.getAttribute('position'));
    geometry.setAttribute('panel',new T.InstancedBufferAttribute(new Float32Array(this.faces),4));
    geometry.setAttribute('parcel',new T.InstancedBufferAttribute(new Float32Array(this.size),4));
    geometry.setAttribute('slope',new T.InstancedBufferAttribute(this.slopes(),3,true));
    geometry.instanceCount = this.faces.length/4;
    const atlas = new T.DataTexture(this.map,extent,extent*6);
    atlas.needsUpdate=true;
    const volume = new T.Data3DTexture(Uint8Array.from(this.cells,id=>id?255:0),extent,extent,extent);
    volume.format=T.RedFormat;
    volume.generateMipmaps=true;
    volume.minFilter=T.LinearMipmapLinearFilter;
    volume.magFilter=T.LinearFilter;
    volume.needsUpdate=true;
    return {geometry,pieces:this.pieces,atlas,volume};
  }
}

export function facePoint(axis:number,u:number,v:number,h=halfSide) {
  if (axis===0) return new T.Vector3(h,u,v);
  if (axis===1) return new T.Vector3(v,h,u);
  return new T.Vector3(u,v,h);
}
