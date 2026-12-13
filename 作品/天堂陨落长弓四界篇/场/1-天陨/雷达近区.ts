// 雷达用格号索引哪一处真实冲击覆盖这一列。重叠处取先到的一道，中心保留原实测编号。
import { scarContains, scars } from './地壳.ts';
export const localSpan=1088;
export const surveyCell=4;
export const localWidth=localSpan*2/surveyCell;
export function localSurvey(){
  const pixels=new Uint8Array(localWidth*localWidth);
  const sites=scars('earth');
  const order=sites.map((s,i)=>({s,i})).sort((a,b)=>b.s.at-a.s.at);
  for(const {s,i} of order){
    const extent=Math.ceil(s.r*1.55/surveyCell);
    const cx=Math.floor((s.x+localSpan)/surveyCell),cz=Math.floor((s.z+localSpan)/surveyCell);
    for(let j=Math.max(0,cz-extent);j<=Math.min(localWidth-1,cz+extent);j++){
      for(let k=Math.max(0,cx-extent);k<=Math.min(localWidth-1,cx+extent);k++){
        const x=k*surveyCell+surveyCell/2-localSpan,z=j*surveyCell+surveyCell/2-localSpan;
        if(scarContains('earth',s,x,z))pixels[j*localWidth+k]=i+1;
      }
    }
  }
  return pixels;
}
