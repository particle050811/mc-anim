// SRParasites 1.10.9 的 ModelVenkrol、SII、SIII、SIV，取自本地包 91051446401d。
// 对照 func_78087_a 的绝对关节角，以及 func_78086_a 的出土偏移。所有被改写的节点初始角均为零。
// sec 和 phase 都是秒，phase 只偏移整株的实体年龄。默认是已经出土、状态 0、完全张开的常态。
import { mthSin } from '@engine/anim/关键帧动画.ts';
import type { PartPose as JointPose } from '@engine/model/实体模型.tsx';

type Stage = 1 | 2 | 3 | 4;
type PartPose = Record<string, JointPose>;
type BeckonState = {
  status?: number;
  body?: number;
  floorTimer?: number;
  partialTick?: number;
};

const f = Math.fround;
const opening = [.6, .5, .6, .5] as const;
const corners = ['FL','FR','BL','BR'] as const;
const sides = ['F','R','L','B'] as const;

export function beckonPose(stage:Stage, sec:number, phase:number, state:BeckonState = {}):PartPose {
  const pose:PartPose = {};
  const ticks=f((sec+phase)*20);
  const active=(state.status ?? 0)>0;
  const body=f(state.body ?? (active ? 0 : opening[stage-1]));
  // 对齐游戏查表和 Java float 的乘法顺序。先算振子，再分别给各节赋值。
  const wave=(factor:number,rate:number,weight:number)=>
    f(f(f(factor)*mthSin(f(ticks*f(rate))))*f(weight));
  const light=stage!==4 && active;
  const first=stage===1 && !active;
  const roll=wave(stage>=3 ? -.3 : .3,first ? .091688 : .051688,light ? .0011 : .011);
  const sway=wave(-.6,first ? .053515 : .013515,light ? .0011 : .011);
  for(let i=1;i<=5;i++)pose['body'+i]={rot:[roll,0,sway]};

  // 每组四节从第一节的 X 轴弯曲转到后续的 Y 轴。第四节重置，保留它下面的静态子树。
  const branch=(name:string,pitch:number,yaw:number,tip:number)=>{
    pose['joint'+name+'1']={rot:[pitch,0,0]};
    pose['joint'+name+'2']={rot:[0,yaw,0]};
    pose['joint'+name+'3']={rot:[0,tip,0]};
    pose['joint'+name+'4']={rot:[0,0,0]};
  };
  if(stage!==4){
    const pulse=wave(.3,.1,stage===1 ? (active ? .25 : .15) : .1);
    const spread=(name:string,side:number,lift:number,bend:number)=>{
      branch(name,f(Math.min(body,f(lift))+side*pulse),side*Math.min(body,f(bend)),0+pulse);
    };
    for(const name of corners)spread(name,name.endsWith('L') ? -1 : 1,stage===2 ? .5 : .6,stage===1 ? .45 : .5);
    if(stage!==1)for(const name of sides)spread(name,name==='F'||name==='L' ? -1 : 1,.5,stage===3 ? .3 : .5);

    // 旧 ModelRenderer 的 offset 在像素缩放前以格计，和旋转中心相加时须先换成像素。
    if(state.floorTimer!==undefined && state.floorTimer>=0){
      const partial=f(state.partialTick ?? (ticks-Math.floor(ticks)));
      pose.mainbody={offset:[16*f(partial*f(.091)),f(22.8)+16*f(state.floorTimer),16*f(partial*f(.092))]};
    }
    return pose;
  }

  const lowerX=wave(-.3,.11688,.31),lowerY=wave(-.6,.093515,.273),lowerTip=wave(.3,.1,.29);
  branch('DBL',-lowerTip,lowerTip,lowerTip);
  branch('DBR',lowerTip,-lowerTip,lowerTip);
  branch('DFL',-lowerY,lowerY,lowerX);
  branch('DFR',lowerX,-lowerX,lowerY);

  const middleX=wave(-.3,.11688,.41),middleY=wave(-.6,.093515,.373);
  branch('ML',-middleX,0,-middleY);
  branch('MR',middleX,0,middleY);
  branch('MF',wave(.3,.1,.39),0,wave(.6,.11,.38));
  branch('MB',middleX,0,middleY);

  // 四阶的四条触须使用不同的振子排列，保留原模型的 taclejoint 字段拼法。
  const arc=wave(-.3,.0711688,.11),bend=wave(-.6,.083515,.143);
  const curl=wave(.3,.061,.139),sweep=wave(.6,.0711,.128);
  const tentacle=(name:string,angles:number[])=>{
    angles.forEach((angle,i)=>{ pose['taclejoint'+name+(i+1)]={rot:[angle,0,0]}; });
  };
  tentacle('BL',[arc,sweep,bend,arc,bend,sweep,bend,arc]);
  tentacle('BR',[bend,curl,bend,arc,bend,curl,bend,arc]);
  tentacle('FL',[curl,sweep,curl,arc,curl,sweep,curl,arc]);
  tentacle('FR',[sweep,arc,curl,bend,sweep,arc,curl,bend]);
  return pose;
}
