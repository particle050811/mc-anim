// 星核贯穿、背壳卸压与外层解体分开算。前两者按光头抵达当地的时间触发。
// 余下地层先由所属板块带动，二次破裂继承板块的质心速度和自转切速，此后失重漂移。
import * as T from 'three';
import { lerp, mulberry32, smoothstep } from '@engine/core/数学.ts';
import { contact, rupture } from '../轨道.ts';
import { penetrationTime } from '../贯月航迹.ts';
import { plateCount, shellPartition } from '../月壳格.ts';
import { incident, seat, step, type Piece } from './造型.ts';

const { sin,cos,exp,max,abs } = Math;
const touch = contact-rupture;
const integrate = (t:number,rise:number) => t+rise*Math.expm1(-t/rise);
// 向阳坡和夜面相交的斜断层。两岸卸荷后沿法线错动，在侧面也能看见从前壳通到月背的空隙。
const faultNormal=new T.Vector3(-.3,1,-.083).normalize();

function impulse(piece:Piece) {
  const {center,count,channel,seed}=piece;
  const offset=center.clone().sub(seat);
  const depth=offset.dot(incident);
  const normal=offset.addScaledVector(incident,-depth);
  const distance=normal.length();
  normal.normalize();
  const tangent=normal.clone().cross(incident);
  const random=mulberry32(Math.floor(2147483647*seed));
  const size=Math.cbrt(count)*step;
  const bulk=smoothstep(.025,.23,size);
  const end=smoothstep(.14,1.62,depth);
  const front=1-smoothstep(-.035,.19,depth);
  const a=Math.atan2(normal.y,normal.x);
  const band=.51*sin(3*a+1.92*center.z)+.33*cos(5*a-3.7*center.z)+.16*sin(2*a+center.z);
  const jet=1-smoothstep(.129+.061*end,.29+.251*end,distance);
  const passage=touch+penetrationTime(max(0,depth-.52*size));
  const transit=passage+max(0,distance-.079)*(.71-.47*end)+.018*seed;
  const release=-.166+.207*distance-.077*end+.057*bulk+.067*band+.033*seed;
  const begins=channel ? passage : max(passage,lerp(release,transit,jet));
  const shear=.61*sin(3*a-1.32*center.z)+.44*cos(7*a)+.38*(seed-.5);
  const reverse=front*(1-smoothstep(.069,.263,distance));
  let axial=-.33+4.23*end+.88*band;
  axial+=jet*(1.91+2.62*end+1.23*seed);
  axial=lerp(axial,-.88-1.67*seed,reverse);
  let outward=(2.89+.94*distance+.57*end)*(1+.48*band-.14*bulk);
  outward*=1-.62*jet;
  if(channel){
    axial=depth<.09 ? -1.68-1.6*random() : 5.6+5.93*random();
    outward=depth<.09 ? .87+1.27*random() : .39+1.7*random();
  }
  const velocity=incident.clone().multiplyScalar(axial)
    .addScaledVector(normal,outward).addScaledVector(tangent,shear*(.39+.21*jet));
  const axis=tangent.clone().multiplyScalar(shear>0?1:-1)
    .add(new T.Vector3(random()-.5,random()-.5,random()-.5).multiplyScalar(1.23)).normalize();
  const spin=(.86+random()*.93)*(1.16+4.17*(1-bulk)**2+4.7*Number(channel));
  const rise=channel?.009:.021+.026*bulk;
  const power=(.53+.91*jet+.48*end)*(.42+.91*seed);
  return {begins,velocity,axis,spin,rise,power,depth,distance,bulk,jet};
}

export function fracturePlan(pieces:Piece[]) {
  const groups=Array.from({length:plateCount},()=>({
    center:new T.Vector3(),velocity:new T.Vector3(),weight:0,begins:0,
  }));
  const {plate,cells}=shellPartition();
  const parts=pieces.map(piece=>{
    const motion=impulse(piece);
    // 中央通道及其卸压锥先飞出。外围是大块的断层，分区和后面远景里的残骸保持同一归属。
    const parent=piece.channel||motion.jet>.38 ? -1 : plate(piece.center).id;
    if(parent>=0){
      const cluster=groups[parent];
      cluster.weight+=piece.count;
      cluster.center.addScaledVector(piece.center,piece.count);
      cluster.velocity.addScaledVector(motion.velocity,piece.count);
      cluster.begins+=motion.begins*piece.count;
    }
    return {...motion,parent};
  });
  const bodies=groups.map((group,i)=>{
    const {center,velocity,weight}=group;
    const seed=cells[i].seed;
    center.divideScalar(max(1,weight));
    velocity.divideScalar(max(1,weight));
    const axis=center.clone().cross(incident).normalize()
      .add(new T.Vector3(sin(19*seed),cos(31*seed),sin(43*seed)).multiplyScalar(.61)).normalize();
    const spin=(seed>.47?1:-1)*(.86+abs(sin(i*4.8))*1.46);
    const begins=group.begins/max(1,weight)-.068+.085*seed;
    // 裂谷两岸的相对速度在横断面上最大。保留几片未被剪碎的厚壳作为大尺度参照。
    velocity.x*=.79+.34*seed;
    velocity.y*=1.04+.53*Math.abs(sin(31*seed));
    velocity.z-=.57*seed;
    const dip=center.dot(faultNormal);
    const slip=smoothstep(.269,.57,center.x)*(1-smoothstep(.129,.41,abs(dip)))*(2*smoothstep(-.12,.1,dip)-1);
    velocity.addScaledVector(faultNormal,1.43*slip);
    return {center,axis,spin,begins,velocity,slip};
  });
  return parts.map((part,i)=>{
    if(part.parent<0)return {...part,carrier:null};
    const body=bodies[part.parent];
    const {center,seed}=pieces[i];
    const relative=center.clone().sub(body.center);
    const wait=(.093+.67*seed**2+.29*part.bulk-.14*part.jet)*(1-.49*abs(body.slip));
    const rise=.044;
    const dt=integrate(wait,rise);
    const orientation=new T.Quaternion().setFromAxisAngle(body.axis,body.spin*dt);
    const atBreak=relative.clone().applyQuaternion(orientation);
    const tangent=body.axis.clone().cross(atBreak).multiplyScalar(body.spin*(1-exp(-wait/rise)));
    const spread=part.velocity.clone().sub(body.velocity).multiplyScalar(.42)
      .addScaledVector(atBreak,1.78+1.12*seed);
    const point=body.center.clone().add(atBreak).addScaledVector(body.velocity,dt);
    return {...part,rise,begins:body.begins,carrier:{body,atBreak,orientation,spread,tangent,wait,point}};
  });
}

export function shellRig(pieces: Piece[]) {
  const tracks=fracturePlan(pieces);
  const values=new Float32Array(pieces.length*12);
  const poses=new T.DataTexture(values,3,pieces.length,T.RGBAFormat,T.FloatType);
  const turn=new T.Quaternion(),parentTurn=new T.Quaternion(),shift=new T.Vector3();
  for(let i=0;i<pieces.length;i++){
    const at=12*i;
    values[at+8]=tracks[i].begins;
    values[at+9]=pieces[i].seed;
    values[at+10]=Number(pieces[i].channel);
    values[at+11]=tracks[i].bulk;
  }
  function update(age:number){
    for(let i=0;i<pieces.length;i++){
      const {velocity,axis,spin,rise,begins,power,depth,carrier}=tracks[i];
      const {center}=pieces[i];
      const t=max(0,age-begins);
      const travel=integrate(t,rise);
      const at=12*i;
      if(!carrier){
        turn.setFromAxisAngle(axis,spin*travel);
        shift.copy(center).applyQuaternion(turn).negate().add(center).addScaledVector(velocity,travel);
      }else{
        const {body,orientation,wait,atBreak,spread,tangent}=carrier;
        if(t<=wait){
          turn.setFromAxisAngle(body.axis,body.spin*travel);
          shift.copy(body.center).applyQuaternion(turn).negate().add(body.center);
        }else{
          // 松脱时保留母块的瞬时角速度和切速，二次剪切的冲量在数帧内传完。
          const dt=t-wait, free=integrate(dt,.029);
          parentTurn.setFromAxisAngle(body.axis,body.spin*(1-exp(-wait/rise))*(dt-free));
          turn.setFromAxisAngle(axis,spin*free).multiply(parentTurn).multiply(orientation);
          shift.copy(center).applyQuaternion(turn).negate().add(body.center).add(atBreak)
            .addScaledVector(tangent,dt).addScaledVector(spread,free);
        }
        shift.addScaledVector(body.velocity,travel);
      }
      turn.toArray(values,at);
      shift.toArray(values,at+4);
      const pulse=exp(-(((age-.38-.11*depth)/.14)**2));
      const fast=pieces[i].channel;
      values[at+7]=power*smoothstep(0,.037,t)*(.83*exp(-(fast?8.9:2.21)*t)+.17*exp(-1.8*t)+(fast?.012:.27)*pulse);
    }
    poses.needsUpdate=true;
  }
  return {poses,values,tracks,update};
}
