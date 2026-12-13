// 天陨下界 92827d812ee7，相对 (898.5,50,-299.5)；由第 0 级的实格列生成。
// 每行给出局部 z、最左 x、各列厚度和顶下五格的基岩掩码，逐字按 36 进制读。
// 除基岩和下面列出的矿脉，其余填充都是原下界岩。每列自 y=127 连续向下，无气腔。
import type { LandmarkCutout } from '@engine/voxel/导入地形.ts';

const courses:readonly [number,number,string,string][]=[
  [-8,-2,"kkkk","bl5n"],
  [-7,-4,"lkkkkkk","vb37n7n"],
  [-6,-5,"llllllllkkk","fv31j3f335f"],
  [-5,-5,"lllllllllkkk","3dffj7fn7b9f"],
  [-4,-7,"lklllllllmllkkk","57d777fn7r55fbn"],
  [-3,-7,"lkllllllllllkkk","b99fff177fd1f9n"],
  [-2,-8,"lllllllllllllkkkk","7b9vjfrl7f7737jpf"],
  [-1,-8,"lllllllllllkkkkk","b375357bf3dbf5r3"],
  [0,-7,"lllkkkkkkkkkkkk","j53f75f7f7rbf37"],
  [1,-7,"hhgffhgggikkkkk","n17n1bb3r1f77nb"],
  [2,-6,"ccddfeeffgikk","357737l7f33db"],
  [3,-6,"bcdefgfffffj","3f59njvn7dd3"],
  [4,-6,"cefhlljhgfgj","97ffdb7f1brh"],
  [5,-4,"lllllllihgh","bn3ff7d3713"],
  [6,-3,"lllllllg","h777bfd7"],
  [7,-2,"lllll","b1f13"],
];
const minerals:readonly [number,number,number,number][]=[
  [5,58,-5,3],
  [6,58,-5,3],
  [3,57,-4,3],
  [4,57,-4,3],
  [5,58,-4,3],
  [7,67,0,4],
  [-3,64,1,3],
  [-3,65,1,3],
  [-2,64,1,3],
  [-2,65,1,3],
  [-2,66,1,3],
  [-1,64,1,3],
  [-1,65,1,3],
  [-1,66,1,3],
  [0,65,1,3],
  [-3,65,2,3],
  [-2,64,2,3],
  [-2,65,2,3],
  [-2,66,2,3],
  [-1,64,2,3],
  [-1,65,2,3],
  [-1,66,2,3],
  [0,65,2,3],
  [0,66,2,3],
  [2,64,5,2],
  [2,65,5,2],
  [3,64,5,2],
  [3,65,5,2],
  [2,64,6,2],
  [2,65,6,2],
  [3,57,6,2],
  [3,64,6,2],
  [3,65,6,2],
];
export const roofHeight=78;
const rootX=898,rootZ=-300;
export const roofCuts:LandmarkCutout[]=courses.map(([z,x,heights])=>({
  from:[rootX+x,95,rootZ+z],to:[rootX+x+heights.length-1,127,rootZ+z],
}));

export function roofCells(emit:(x:number,y:number,z:number,tile:number)=>void) {
  const slot=(x:number,y:number,z:number)=>x+32*z+1024*y;
  const seam=new Map(minerals.map(([x,y,z,id])=>[slot(x,y,z),id]));
  for(const [z,left,heights,bits] of courses){
    for(let column=0; column<heights.length;column++){
      const depth=parseInt(heights[column],36);
      const mask=parseInt(bits[column],36);
      const x=left+column;
      for(let k=0;k<depth;k++){
        const y=roofHeight-1-k;
        emit(x,y+.5,z,(mask & (1<<k)) ? 0 : seam.get(slot(x,y,z))??1);
      }
    }
  }
}
