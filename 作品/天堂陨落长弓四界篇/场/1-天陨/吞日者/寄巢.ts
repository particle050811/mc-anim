// 寄生节点在轨道镜头里表现为成片的暗色寄巢层和浅色瘢痕。细长的分节结构扎进地形，随所在壳片一起翻动。
// 色彩和形状取自本片 SRP 原模对照里的四阶召唤柱、卷须、寄巢石和寄染树群。
import * as T from 'three';
import { mulberry32 } from '@engine/core/数学.ts';
import { CrustMesh, extent, facePoint, indexOf, material, middle, step } from './造型.ts';
import { chartIndex } from './表皮.ts';

const { sin,cos,round } = Math;
const sites = [
  // 面、面内横纵位置、增生高度（壳格）
  [2,-.52,.31,8.4],[2,.28,.38,5.3],[2,.49,-.43,9.2],[2,-.27,-.55,4.7],
  [2,-.754,-.153,10.4],[2,.692,.247,5.8],[2,.032,.71,7.3],[2,.269,-.119,3.5],
  [0,.21,.51,9.4],[0,-.32,.65,7.5],[0,-.49,-.37,10.7],[0,.489,-.254,6.8],
  [1,.31,-.316,6.5],[1,-.37,.49,2.1],[1,.578,.41,3.1],[3,.274,.492,8.2],[3,-.372,-.157,6.3],
  [4,.157,.446,7.9],[4,-.627,.143,7.2],[5,.222,.344,7.9],[5,-.452,-.449,9.2],
];

export function addColonies(model: CrustMesh, heights: Uint8Array) {
  for (const [site,[face,x,y,height]] of sites.entries()) {
    const random = mulberry32(1091989+site*49177);
    const axis=face%3,sign=face<3?1:-1;
    const ground = (u:number,v:number) => {
      const i=Math.floor(u/step)+middle,j=Math.floor(v/step)+middle;
      if(i<2||i>=extent-2||j<2||j>=extent-2) return;
      const k=chartIndex(face,i,j);
      const h=heights[k];
      const lattice=sign>0?middle+h-1:middle-h;
      const q=facePoint(axis,i,j,lattice);
      const id=model.cells[indexOf(q.x,q.y,q.z)]-1;
      if(id<0)return;
      return {id,k,h,u:(i+.5-middle)*step,v:(j+.5-middle)*step};
    };
    const node=ground(x,y);
    if(!node) continue;
    function box(id:number,u:number,v:number,h:number,width:number,length:number,depth:number,kind:number) {
      model.box(facePoint(axis,u,v,sign*h),facePoint(axis,width,length,depth),id,kind);
    }
    // 皮下分枝沿格顶延伸。并入月面的每一节取自己的承托片，不能拖着整条山脊飞走。
    for (let j=0;j<14;j++){
      const angle=j*2.399963+random()*.49;
      const reach=height*(.74+random()*3.03);
      const drift=(random()-.5)*1.21;
      let u=x,v=y;
      for(let d=0;d<reach;d++){
        const part=ground(u,v);
        if(!part) break;
        const w=(.47+height*.188*(1-d/reach))*step;
        const rise=w*(.92+.28*sin(j*1.54+d));
        box(part.id,part.u,part.v,(part.h-.43)*step,w,w,2.14*rise,material.root);
        if(random()<.59) box(part.id,part.u,part.v,(part.h-.41)*step+rise,.49*w,.46*w,.32*w,
          random()<.79?material.nerve:material.chitin);
        if(d%3===1 && j%2){
          const side=step*(d%2?1:-1);
          box(part.id,part.u+side*cos(angle),part.v+side*sin(angle),part.h*step+.54*w,
            .54*w,.59*w,1.82*w,material.chitin);
        }
        model.map[4*part.k+1]=255;
        const a=angle+drift*d/reach+.37*sin(d*.45+j);
        u+=step*cos(a);v+=step*sin(a);
      }
    }
    const tower=(u:number,v:number,size:number,active:boolean)=>{
      const p=ground(u,v);
      if(!p)return;
      const unit=size*step;
      const mast = (dx:number,dy:number,z:number,w:number,h:number,kind:number)=>{
        box(p.id,p.u+dx*unit,p.v+dy*unit,p.h*step+z*unit,w*unit,w*unit,h*unit,kind);
      };
      mast(0,0,.211,.279,.904,material.root);
      mast(0,0,.45,.365,.14,material.chitin);
      mast(0,0,.691,.186,.541,material.root);
      if(active){
        // 活巢的亮冠收成阶梯，斑纹沿黑色节肢内侧断续向下。小型瘢痕只冒出深色茎部。
        mast(0,0,.842,.287,.135,material.crown);
        mast(0,0,.929,.224,.054,material.crown);
        mast(0,0,.979,.166,.058,material.crown);
        mast(0,0,1.028,.096,.053,material.crown);
      }
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2;
        const dx=cos(a),dy=sin(a);
        for(let i=1;i<=6;i++){
          const t=i/6;
          const r=.52*t,z=.379+.192*t*t;
          mast(r*dx,r*dy,z,.196-.106*t,.191-.095*t,material.root);
          if(active&&i<6){
            mast(r*dx,r*dy,z+.086-.046*t,i%3===0?.031:.064,.035,material.crown);
          }
        }
        if(!active) continue;
        for(let i=1;i<=7;i++){
          const t=i/7, r=.103+.365*t;
          const z=.871-.492*t*t;
          const w=.091-.049*t;
          mast(r*dx,r*dy,z,w,.086+.131*t,i<3?material.crown:material.root);
        }
      }
    };
    tower(x,y,height*1.27,site%5!==1&&site!==7);
    for(let i=0;i<37;i++) {
      const a=i*2.399963,r=step*height*(.39+1.31*random());
      tower(x+cos(a)*r,y+sin(a)*r,height*(.107+.56*random()**3),i%7===0);
    }
    // 少数背光山脊上可见钩状的节段，留足方月边线，远观仍先读到天体。
    for(let j=0;j<4;j++) {
      const phase=2.09*j+random()*1.05;
      const span=height*(1.03+1.48*random());
      const count=round(span*1.94);
      for(let i=0;i<count;i++){
        const t=i/count,a=phase+.82*t,r=step*span*(.04+t*.67);
        const h=node.h*step+step*span*(-.026+.925*sin(t*2.27)+.021*t);
        const w=step*(2.33-1.47*t);
        box(node.id,node.u+r*cos(a),node.v+r*sin(a),h,w,w*1.02,w*1.14,material.root);
        if(i%3===0 && i>3 && t<.76){
          box(node.id,node.u+(r+.4*w)*cos(a),node.v+(r+.4*w)*sin(a),h+.57*w,
            w*.58,w*.62,w*.97,j%2?material.chitin:material.nerve);
        }
        if(j%2===1 && i%4<2 && t>.16 && t<.71){
          box(node.id,node.u+(r-.57*w)*cos(a),node.v+(r-.57*w)*sin(a),h,
            w*.38,w*.38,w*.67,material.crown);
        }
      }
    }
  }
}
