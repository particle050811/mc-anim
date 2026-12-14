// 前锋过镜、实体细节和摄影机取同一条眼线。
// 当散星飞向主世界时，镜头已经回到星图拿来接续的原轨道。
import { lerp, smoothstep, smootherstep } from '@engine/core/数学.ts';
import * as T from 'three';
import { rupture, strikeLens, spaceCut, viewTilt } from './天体.ts';

// 入轨时方月转过一小段弧。白闪收掉以后才看得到这段视差。
// 余转在箭尖进入轮廓前结束。后续受击点、板块的支点和各机位仍用同一组初始姿态。
export function lunarAttitude(sec:number){
  const tilt=smootherstep(.52,spaceCut,sec)*(1-smootherstep(1.36,2.126,sec));
  return new T.Quaternion().setFromEuler(new T.Euler(.113*tilt,-.246*tilt,0,'YXZ')).multiply(viewTilt);
}

// 从正面偏到箭路侧方，留出背壳出口与喷射方向。撤远时追的是慢一拍的地幔，不追早已飞出画面的箭尖。
// 接入下一镜的眼位和视轴沿用原轨道，散星按同一机位重新解算过镜位置。
export function novaLens(sec:number):ReturnType<typeof strikeLens>{
  const shot=strikeLens(sec);
  const t=sec-rupture;
  const track=smootherstep(-1.94,-.37,t)*(1-smootherstep(1.02,2.01,t));
  const clear=smootherstep(spaceCut+.053,spaceCut+.47,sec)*(1-smootherstep(-1.23,-.515,t));
  if(!track&&!clear)return shot;
  const orbit=smootherstep(-1.57,.41,t);
  const pan=smootherstep(-.267,.87,t);
  const wide=smootherstep(-.35,1.13,t);
  const after=smoothstep(.41,1.57,t);
  const flank=smootherstep(-.277,.251,t)*(1-smootherstep(.676,1.44,t));
  const yaw=.06+.48*orbit+.295*flank-.58*after;
  const distance=4.54+.26*orbit+8.81*wide;
  const up=.018+.133*orbit-.39*after+.026*flank;
  const kick=t<0?0:Math.sin(54*t)*Math.exp(-10*t);
  const x=Math.sin(yaw)*Math.cos(up)*distance;
  const y=Math.sin(up)*distance;
  const z=Math.cos(yaw)*Math.cos(up)*distance;
  const catchUp=smootherstep(-1.904,-1.091,t)*(1-smootherstep(-1.09,-.353,t));
  const w=.14+.41*pan-.37*catchUp;
  return {
    eye:[lerp(shot.eye[0],x,track),lerp(shot.eye[1],y,track),lerp(shot.eye[2],z,track)],
    target:[lerp(shot.target[0],w*.77,track),lerp(shot.target[1],.015+.17*pan+.023*kick-.103*catchUp,track)+.177*clear,
      lerp(shot.target[2],-.031-.37*pan,track)],
    fov:lerp(shot.fov,40.7+3.2*wide+.72*kick,track),
    roll:lerp(shot.roll,-.048-.084*orbit+.108*after,track),
  };
}
