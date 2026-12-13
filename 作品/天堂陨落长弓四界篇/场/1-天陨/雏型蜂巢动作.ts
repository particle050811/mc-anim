// Spore 2.2.0j 的 ProtoRedesign.setupAnim 与三个 Animate* 方法，源包 d20c4be6606f。
// 构造器把字段绑到部件，名字和序号均可能不同。下文直接使用 createBodyLayer 的部件名。
// 游戏写入的是指定轴的绝对角，保留另外两轴的原始偏转。动态帧各自从静姿开始。
import { mthCos, mthSin } from '@engine/anim/关键帧动画.ts';
import type { EntityModelData, EntityPart, PartPose } from '@engine/model/实体模型.tsx';
import sample from 'asset:模型/天陨/雏型蜂巢思维';

export const protoModel=(sample as unknown as {models:{proto:EntityModelData}}).models.proto;
const rest:Record<string,EntityPart['pose']>={};
function indexPart(part:EntityPart){
  rest[part.name]=part.pose;
  part.children.forEach(indexPart);
}
indexPart(protoModel.root);

const f=Math.fround;
const growing=[1,4,6,9,11,12,16,17,19,22,23,26,29,30,33,34,36];
const receding=[2,3,5,8,10,14,15,18,20,21,24,25,27,28,31,32,35];
const masses=['TumorBase','BiomassBase','T2BiomassBase','BiomassBaseT3','BiomassT4'];

export function protoPose(sec:number,sideDot=0,above=true,headYaw=0):Record<string,PartPose>{
  const t=f(sec*20);
  const sin=(period:number,div:number)=>f(mthSin(f(t/period))/div);
  const cos=(period:number,div:number)=>f(mthCos(f(t/period))/div);
  const out:Record<string,PartPose>={};
  function rotate(name:string,axis:number,angle:number){
    const rot=(out[name]??={}).rot??=[...rest[name].rot];
    rot[axis]=angle;
  }
  rotate('Body',1,f(f(headYaw)/f(57.295776)));
  // AnimateEye 只动 Pupil。横向按视线点积的带符号平方根移动三像素，纵向只有两档。
  const x=f(f(Math.sqrt(f(Math.abs(sideDot))))*3)*Math.sign(sideDot);
  out.Pupil={offset:[x,above?0:1,rest.Pupil.offset[2]]};
  const pulse=f(1+sin(8,8)),counter=f(1+f(mthSin(f(-t/8))/8));
  const height=f(1+cos(8,7)),counterHeight=f(1+f(mthCos(f(-t/8))/7));
  for(const name of masses)out[name]={scale:[pulse,pulse,pulse]};
  for(const id of growing)out['Brain'+id]={scale:[pulse,height,pulse]};
  for(const id of receding)out['Brain'+id]={scale:[counter,counterHeight,counter]};

  rotate('T1Body1',2,f(f(-.3)-sin(7,7)));
  rotate('T1Body2',2,sin(8,7));
  rotate('T1Body2',1,sin(8,8));
  for(const name of ['T1Body3','T1Body4','T1Body5'])rotate(name,0,sin(6,7));
  [-sin(3,4),-sin(4,3),sin(4,4),-sin(4,3),sin(4,6)].forEach((angle,i)=>{
    const name='T1Rib'+(i+1);
    rotate(name,1,angle);
    rotate(name+'Seg2',1,i===4?sin(4,4):angle);
  });

  rotate('T2Body1',0,sin(6,7));
  rotate('T2Body2',1,cos(5,7));
  rotate('T2Body3',0,cos(5,6));
  rotate('T2Body4',1,sin(6,5));
  for(const name of ['tongue2','tongue3'])rotate(name,1,cos(6,2));

  rotate('T3Body1',2,f(f(.4)-sin(7,7)));
  rotate('T3Body2',2,cos(6,7));
  rotate('T3Body3',0,sin(6,5));
  rotate('T3Body4',1,cos(6,8));
  rotate('T3Body4Head',0,sin(7,4));
  [cos(5,3),cos(6,4),-cos(5,5),-cos(4,3)].forEach((angle,i)=>{
    const name='T3Rib'+(i+2);
    rotate(name,0,angle);
    rotate(name+'Seg2',0,angle);
  });
  rotate('T4Body1',0,sin(4,5));
  rotate('T4Body1',2,sin(4,5));
  rotate('T4Body2',0,sin(6,4));
  rotate('RightHingeRotation',2,cos(9,9));
  rotate('LeftHingeRotation',2,-cos(9,9));
  rotate('BottomJaw',0,cos(5,6));
  rotate('TopJaw',0,-cos(5,6));
  return out;
}
