import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { clamp01, deg, mod, mulberry32, rad, smoothstep } from '@engine/core/数学.ts';
import { sampleAnim } from '@engine/anim/基岩动画.ts';
import type { AnimationLayerSetting } from '@engine/model/基岩实体.tsx';
import { entityTexture } from '@engine/model/贴图方盒.tsx';
import { png } from '@engine/model/贴图.ts';
import { GlowQuads } from '@库/特效/光片.tsx';
import { hexRgb, type GlowItem } from '@库/特效/命中火花状态.ts';
import { defineCreature } from '@库/生物/定义生物.ts';
import malice from 'asset:贴图/天陨/malignant_flesh';
import tissue from 'asset:贴图/天陨/fibrous_flesh';
import flesh from 'asset:贴图/天陨/primal_flesh';
import blob from 'asset:模型/天陨/肉块';
import blobSkin from 'asset:贴图/天陨/肉块';
import blobMove from 'asset:动画/天陨/肉块';
import pig from 'asset:模型/天陨/血肉猪';
import pigSkin from 'asset:贴图/天陨/血肉猪';
import pigMove from 'asset:动画/天陨/血肉猪';
import cow from 'asset:模型/天陨/血肉牛';
import cowSkin from 'asset:贴图/天陨/血肉牛';
import cowMove from 'asset:动画/天陨/血肉牛';
import cradle from 'asset:模型/天陨/本源温床';
import cradleSkin from 'asset:贴图/天陨/本源温床';
import cradleMove from 'asset:动画/天陨/本源温床';
import { cutTime, scars } from './地壳.ts';
import { footholds, surface, type Realm } from './地形.ts';

type V=T.Vector3Tuple;
const bestiary=[
  defineCreature({name:'血肉牛',model:cow,贴图:cowSkin,animation:{file:cowMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'肉块',model:blob,贴图:blobSkin,animation:{file:blobMove,defaultLayers:[{name:'ground.loop'}]}}),
  defineCreature({name:'血肉猪',model:pig,贴图:pigSkin,animation:{file:pigMove,defaultLayers:[{name:'walk'}]}}),
  defineCreature({name:'本源温床',model:cradle,贴图:cradleSkin,animation:{file:cradleMove,defaultLayers:[{name:'cradle.work'}]}}),
];

const tau=Math.PI*2;
const {sin,cos,hypot}=Math;
const skin=[png(malice),png(tissue),png(flesh)];
const realmSeeds={nether:733,end:327,sky:936,earth:891};
const plumes={nether:'#ff890b',end:'#e8ff52',sky:'#85ffe8',earth:'#adff3a'};
// 保真包中宽五格、顶面同高的生长点。四周山坡和岛缘还有许多较小的召唤柱。
const hives:Record<Realm,V[]>={
  nether: [[16,0,1],[-4,-1,-13],[6,3,25],[-23,-1,-10],[20,1,-14],[14,1,13],[3,4,39],[-31,-1,-20],[40,2,2],[50,15,37],[52,8,-46],[63,11,17],[-47,-1,-14]],
  end: [[19,2,0],[-11,-1,14],[7,0,-11],[6,1,15],[-9,-2,-10],[21,1,-12],[-5,0,25],[23,3,16],[15,-9,-33],[7,0,41],[36,2,-9],[-19,-9,33],[44,5,42],[46,1,-40],[1,-1,58],[-43,-2,-43],[57,1,6],[-41,-2,38],[30,3,46],[42,0,-28],[-32,-1,50]],
  sky: [[14,16,1],[-18,16,18],[7,1,-11],[12,17,15],[29,17,-5],[-7,16,25],[11,16,30],[-31,16,-18],[41,17,-2],[-34,17,-42],[60,9,4],[14,9,-60]],
  earth: [[18,0,0],[-14,1,13],[2,2,-21],[10,0,10],[-18,0,-6],[23,1,-15],[-11,1,-18],[-33,1,20],[13,4,-38],[-40,5,-14],[35,0,-12],[-57,6,3],[41,5,-38],[-34,16,-49],[68,-10,4],[22,4,-51],[-55,5,-16]],
};

// 方位角从局部 +X 向 +Z 量。让开正面的两瓣，俯冲时能从冠心一直看到根部。
const profiles = {
  nether: { view: .61, fronds: 5, wake: .79, eye: .25, lift: 1.19 },
  end:    { view: -1.94, fronds: 7, wake: 1.01, eye: -1.04, lift: .84 },
  sky:    { view: 2.53, fronds: 6, wake: .68, eye: 2.79, lift: 1.05 },
  earth:  { view: -.55, fronds: 6, wake: .58, eye: -.31, lift: .94 },
};
const crownSpeed = 340;
type Motion = (pose: T.Object3D, sec: number) => number;
type Cluster = {
  origin: V; release: number; travel: V; axis: T.Vector3; spin: number; life: number; move?: Motion;
};
type Piece = { cluster: number; local: T.Matrix4; tint: T.Color; scatter: V };
type Pose = { matrix: T.Matrix4; scatter: number; glow: number };

function colony(realm: Realm) {
  const {view, fronds, wake, eye, lift} = profiles[realm];
  const groundHit = scars(realm)[0].at;
  const pierce = (height: number) => groundHit - Math.min(9, height) / crownSpeed;
  const rng = mulberry32(realmSeeds[realm]);
  const glow = plumes[realm];
  const sites = footholds(realm);
  const fungusIndex = realm === 'sky' ? 1 : 0;
  const batches: Piece[][] = Array.from({length: 5}, () => []);
  const clusters: Cluster[] = [];
  const local = new T.Object3D();
  const cluster = (origin: V, release: number, angle: number, speed: number,
    rise: number, move?: Motion, spin = 4 + rng()*5) => {
    // 单根骨节绕同一个轴翻出去。贴近镜头这一侧顺势分向两边，避开轴心。
    const front = smoothstep(.45, .98, cos(angle - view));
    const nearLava = realm==='nether' && origin[1]<.22 && origin[0]>=4 && origin[2]>=2;
    const aim = nearLava ? (origin[0] < .83*origin[2] ? 2.17 : -.38)
      : angle + (sin(angle-view) < 0 ? -1 : 1) * front * .79;
    const travel: V = [cos(aim)*speed, rise*lift, sin(aim)*speed];
    const axis = new T.Vector3(sin(aim), .19*(rng()-.5), -cos(aim)).normalize();
    clusters.push({origin, release, travel, axis, spin, life: .49 + .23*rng(), move});
    return clusters.length - 1;
  };
  const box = (id: number, layer: number, at: V, size: V, color: string, rot: V = [0,0,0]) => {
    local.position.set(...at);
    local.scale.set(...size);
    local.rotation.set(...rot);
    local.updateMatrix();
    batches[layer].push({cluster: id, local: local.matrix.clone(), tint: new T.Color(color),
      scatter: [(rng()-.5)*5, (rng()-.5)*6, (rng()-.5)*5]});
  };
  // 同一组碎块沿用原来的随机序列，局部减少盒子不能改变别处的角速度、飞行时间和落点。
  const omit = (count: number) => {
    for (let i=0;i<count*3;i++) rng();
  };
  const sky = realm==='sky', hot = realm==='nether', host = realm==='earth';
  // 发光的短纹依附在感染层上。脚点周围保留实心平台，给避让和落脚留出三格。
  const ground = new Map<number,number>();
  for (const [x,y,z] of surface(realm)) {
    ground.set(64*x+z,y);
    const r = hypot(x,z);
    const foot = sites.some(([fx,,fz]) => Math.abs(x-fx)<=1 && Math.abs(z-fz)<=1);
    if (!foot && r>5.7 && rng()<.23*(r-5.6)) continue;
    const h = foot ? .15 : .084+.12*rng();
    ground.set(64*x+z,y+h);
    const id = cluster([x,y+h,z], cutTime(realm,x,z), Math.atan2(z,x)+.6*(rng()-.5),
      3.6+rng()*7, 5+rng()*6);
    box(id, rng()<.36 ? 1 : 0, [0,-.45,0], [.999,.9,.999], rng()<.4 ? '#893947' : '#e17a81');
    if (rng()<.37 && !foot) {
      const ang = rng()*tau;
      box(id,3,[0,.029,0],[.095,.062,.85],'#380e18',[0,ang,0]);
      box(id,4,[0,.068,0],[hot?.072:.031,.015,.62],hot?'#fd5915':sky?'#3ba498':'#cf1835',[0,ang,0]);
    }
    if (r>3 && !foot && rng()<.22) for (let i=0;i<4;i++) {
      const length = .12+rng()*.64;
      box(id,2,[rng()*.74-.37,length/2,rng()*.74-.37],[.12,length,.13],'#de7077',[.17,0,(rng()-.5)*.67]);
    }
  }

  // 四界共用从根部传到顶部的收缩和受击顺序，轮廓分别由菌褶、焦甲、肋骨和原来的环状骨节组成。
  for (let i=0;i<29;i++) {
    const y = i*.25+.2;
    const width = .84+1.39*Math.exp(-i*.23)+.49*smoothstep(18,29,i);
    const turn = view+.24*sin(y*1.12);
    const side = Math.floor(i/4)%2 ? 1 : -1;
    const id = cluster([0,y,0], pierce(y), view+side*(1.3+.48*sin(i*.35)), 6+.74*y,
      3+2.1*cos(i*.91), (pose,t) => {
        const wave = Math.exp(-(((t-wake-.047*y)/.112)**2));
        const stop = smoothstep(1.12,1.29,t);
        const breath = sin(6*t-y*.85)*(1-stop);
        const pulse = 1 + .038*breath + .12*wave - .077*stop;
        pose.scale.set(pulse,1,pulse);
        pose.position.x += .067*breath;
        return .52+.22*breath+1.12*wave+.34*stop;
      });
    if (sky) {
      const collar = Math.exp(-((y-4.76)**2)/.24);
      const girth = .97+.62*width+.52*collar;
      box(id,3,[0,0,0],[girth*.92,.364,girth*.91],i%3?'#698590':'#7da2aa',[0,view+.21*sin(y),0]);
      for (let j=0;j<fronds;j++) {
        const a=j*tau/fronds+turn;
        const r=.47*girth;
        box(id,3,[r*cos(a),0,r*sin(a)],[.32,.31,.44+.23*collar],
          j%2 ? '#acd0b2':'#7799a5',[0,-a,.052]);
        if (i%3!==2) {
          if ((i+j)%4!==0) omit(1);
          else box(id,4,[(r+.178)*cos(a),0,(r+.178)*sin(a)],[.087,.16,.149],glow,[0,-a,0]);
        }
      }
      continue;
    }
    if (hot) {
      const girth = .96+width+.91*Math.exp(-((y-4.56)**2)/2.7);
      const cut = .13*sin(.77*i);
      box(id,0,[0,0,0],[girth,.39,girth*.87],'#a0473a',[0,view+.18*sin(.73*y),0]);
      for (let j=0;j<fronds;j++) {
        const a=view+j*tau/fronds+.15*sin(i*.71+j*3);
        const r=girth*.52+cut, size=girth*.67;
        box(id,3,[r*cos(a),0,r*sin(a)],[.45,.387,size],
          (i+j*2)%5<3 ? '#392b37':'#513439',[0,-a,-.17]);
        if (i%3!==2) {
          const d=r+.237;
          box(id,4,[d*cos(a),.037,d*sin(a)],[.073,.102+.103*sin(a*6)**2,.38+.25*cos(i+j)],
            (i+j)%5 ? '#fb400c':'#ffb73b',[0,-a,.14]);
        }
      }
      continue;
    }
    if (host) {
      // 肌壁从颈部向腹部变厚。前侧成对的弯肋在中间留出一张纵向开合的口。
      const chest = Math.exp(-((y-4.18)**2)/3.45);
      const gut = Math.exp(-((y-2.43)**2)/1.72);
      const thick = .49+.28*width+.36*chest+.31*gut;
      const broad = .51+.23*width+.97*chest+.51*gut;
      const opening=.33+.43*chest-.21*gut;
      box(id,i%4?2:1,[0,0,0],[thick*1.86,.393,broad*1.79],i%4?'#fc9589':'#edac93',[0,-view,0]);
      for (const side of [-1,1]) {
        const rib=(r:number,h:number,z:number,w:V,color:string,layer:number,curve=0) =>
          box(id,layer,[r*cos(view)-side*z*sin(view),h,r*sin(view)+side*z*cos(view)],w,color,
            [0,-view+side*curve,0]);
        rib(.14,0,broad*.87,[thick*1.7,.52,.57],i%4?'#ea6167':'#f39680',2,.13);
        rib(thick*.87,0,(opening+broad)*.5,[.58,.43,broad-opening+.38],i%4?'#914051':'#c87d69',3,.12);
        rib(thick+.09,0,opening*.48,[.28,.33,opening*1.07],i%5?'#320a20':'#65102b',3);
        if (i%3!==2) {
          const ivory=y>2.03&&y<5.98;
          rib(thick+.23,.02,opening+.09,[.23,.24,.35],ivory?'#c1494c':'#b44351',3,.18);
          rib(thick+.15,.012,opening*.67,[.228,.145,opening*(i%3?1.01:.63)],
            ivory?'#ffcaa0':'#f16847',ivory?3:4,-.33);
          rib(.57*thick,.083,.94*broad,[thick*1.19,.135,.27],i%3?'#f2937d':'#e7b57c',3,.33);
        }
      }
      continue;
    }
    box(id,i%4 ? 0 : 1,[0,0,0],[width,.37,width*.96],i%3 ? '#95404a' : '#c86955',[0,turn+.06*i,0]);
    for (let j=0;j<fronds;j++) {
      const a = j*tau/fronds+turn, radius = .55*width;
      box(id,3,[radius*cos(a),0,radius*sin(a)],[.19,.34,.28],i%4 ? '#33141d' : '#522636',[0,-a,.03]);
      if (i%3!==2) box(id,4,[(radius+.111)*cos(a),0,(radius+.111)*sin(a)],[.061,.135,.13],glow,[0,-a,0]);
    }
  }

  // 每一瓣保持自己的转轴和散开时刻。天堂的宽伞要能从上方读出菌斑，从下方看见发光菌褶。
  for (let j=0;j<fronds;j++) {
    const a = view+(j+.5)*tau/fronds;
    const hinge: V = [.49*cos(a),5.12,.49*sin(a)];
    const far = cos(a-view)<0;
    const delay = .026*(j%3);
    const id = cluster(hinge, pierce(8.7)+.009+delay*.31, a, 10+.8*(j%4), 3.8+(far?3:0), (pose,t) => {
      const feel = smoothstep(wake+delay,1.19+delay,t);
      const tense = smoothstep(1.18+delay,1.33+delay*.4,t);
      const pulse = .043*sin(6.2*t+2*a)*(1-feel);
      const twist = realm==='end' ? .67*feel-.39*tense : .09*feel*sin(a*3);
      const fold = realm==='nether' ? -.24*feel+.318*tense :
        realm==='sky' ? -.41*feel+.15*tense :
        realm==='end' ? -.15*feel+.24*tense : .125*feel-.29*tense;
      pose.rotation.set(0,-a-twist,pulse+fold*(far?1:.8));
      return .6+.53*feel;
    },5.9);
    if (sky) {
      const spread=.97+.057*sin(j*8);
      for (let k=0;k<6;k++) {
        const r=(.25+k*.537)*spread,h=2.73-.115*k-.033*k*k;
        const w=(r+.61)*1.19;
        const slope=-.14-k*.046;
        const cells=[1,2,2,2,3,3][k];
        for (let cell=0;cell<cells;cell++) {
          const z=w*((cell+.5)/cells-.5);
          const drop=.033*sin(4*a+cell*3+k*1.27);
          box(id,3,[r,h+drop,z],[.693,.61,w/cells+.018],
            k<2?'#44688b':k<5?'#318e97':'#52b2ad',[0,0,slope]);
          box(id,3,[r-.08,h-.32+drop,z],[.717,.271,w/cells+.012],'#cedeb8',[0,0,slope]);
        }
        for (const side of [-1,1]) {
          box(id,k%3===2?4:3,[r-.084,h-.492,w*side*.219],[.712,.133,.138],
            k%3===2?glow:'#967797',[0,0,slope]);
        }
      }
      for (let k=0;k<3;k++) {
        const r=.76+.98*k*spread;
        const dz=.33*(r+.61)*sin(a+k*4.13);
        box(id,3,[r,2.94-.26*k-.17*k*k,dz],[.48,.224,.39],k===2?'#ffd78e':'#acd6bb',[0,0,-.17-.09*k]);
      }
      for (const s of [-1,1]) {
        const len=.55+.54*sin(5*a+s)**2;
        box(id,3,[2.76*spread,.87-len*.5,s*.84],[.105,len+.26,.092],'#b4cbb5');
        box(id,4,[2.76*spread,.78-len,s*.84],[.163,.16,.17],s>0?glow:'#ffdf8f');
      }
    } else if (hot || host) {
      // 低机位能认出外撇的双角，林中则由前、侧、后三对附肢包住胸口，露出负空间。
      const side = sin(a-view)<0 ? -1 : 1;
      const profile = (u:number): V => {
        if (hot) {
          const outer = j===1||j===3;
          const spread = outer?3.42:2.34;
          const height = outer?3.07:j===2?1.53:2.31;
          return [spread*(1-(1-u)**2.3),height*u**1.59-.27*sin(Math.PI*u),side*.47*u];
        }
        const front=cos(a-view)>.45;
        const h=front ? .43*sin(Math.PI*u)-2.17*u**2 : far ? 1.94*sin(u*2.74)+.29*u : .94*sin(u*3.72)-.82*u;
        return [(front?2.13:2.94)*u+.61*sin(Math.PI*u),h,side*(.19+1.28*u)*u];
      };
      for (let k=0;k<=18;k++) {
        const u=k/18,[r,h,curl]=profile(u);
        const width=hot ? 1.03-.84*u : .77-.41*u+.21*sin(u*3.14);
        const face=hot ? k>11 ? '#ecc28e' : '#4c3738' : '#f89c8f';
        box(id,hot?3:1,[r,h,curl],[width,.195+width*.75,width*.96],face,[0,-.13,.11]);
        const ridge = hot ? '#271f2a' : '#8c273d';
        if (k%2===0) {
          box(id,3,[r+width*.17,h+(hot?-.08:.18),curl],[width*.87,width*.8,width*1.08],
            hot&&k>12?'#bc825b':ridge,[0,.21,-.23]);
        } else omit(1);
        if (k%4===2 && k>=6) {
          box(id,3,[r-.116,h+(hot?.23:-.28),curl],[.51,.17,.225],
            hot?'#eabb85':'#f7c494',[0,0,hot?-.85:.88]);
        }
        if (k%4===0 && k>=8) {
          box(id,hot?4:3,[r+width*.215,h+.036,curl],[width*.9,.127,width*1.11],
            hot?'#ff6321':'#e17764',[0,0,-.27]);
        }
      }
    } else for (let k=0;k<=18;k++) {
      const length = (far?3.33:3.17)+.13*sin(a*3.32);
      const u=k/18;
      const r=2.01*sin(u*2.31);
      const h=length*u;
      const w=.49-.29*u;
      const curl=.86*u*u;
      box(id,1,[r,h,curl],[w,.415,w*1.16],'#c46361',[0,-.13,.11]);
      box(id,3,[r+.16,h,curl],[w*.62,.405,w],'#331521',[0,-.13,.11]);
      if (k%4===2 && k>=6) box(id,3,[r-.23,h,curl],[.44,.083,.16],'#f0c492',[0,0,.77]);
      if (k%4===0 && k>=8) box(id,4,[r+w*.31+.15,h,curl],[.051,.116,w*.56],glow);
    }
    for (let k=0;k<17;k++) {
      const f=k/16,r=.7+3*f,ax=a+.33*sin(f*3.8);
      const x=r*cos(ax),z=r*sin(ax);
      const root=cluster([x,.29+(1-f)**3*2,z],cutTime(realm,x,z),ax,6+2.8*f,6+3*cos(a*2));
      const heft=host?1.48:hot?1.31:1;
      const layer=sky||hot ? 3 : 0;
      box(root,layer,[0,0,0],[.42*heft,(.44-.23*f)*heft,(.48-.25*f)*heft],
        sky?'#849da1':hot?'#3c2e38':host?'#ef8e83':'#a6564a',[0,-ax,0]);
    }
  }
  for (let k=0;k<6;k++) {
    const y=6.73+k*.33,w=1.92-.16*Math.abs(k-2);
    const id=cluster([0,y,0],pierce(y),view+(k%2===0?-1.1:1.79),11+k*.68,1.5+k*.68);
    const span=sky?3.39-.421*k : hot?2.72-.19*k : host ? 2.22+.28*sin(k*.93) : w;
    const color=sky?(k<4?'#3c7588':'#62aba6'):hot?(k===1?'#ae3926':'#442c32'):host?'#ea857a':k===2?'#fe6542':'#471927';
    box(id,host?2:3,[0,0,0],[span,.41,span],color,[0,host||hot ? -view : k*.32,0]);
  }
  for (let n=0;n<4;n++) {
    const a=n*Math.PI/2+view;
    const id=cluster([1.27*cos(a),7.5,1.27*sin(a)],pierce(7.5),a,13,5,(pose,t) => {
      const blink = smoothstep(wake,wake+.072,t)*(1-smoothstep(wake+.074,wake+.2,t));
      const alert = smoothstep(1.09,1.31,t);
      pose.rotation.set(0,-a,.24*alert);
      pose.position.y += .18*alert;
      pose.scale.y = 1-.83*blink+.14*alert;
      return .83-.45*blink+.39*alert;
    });
    if (sky) {
      for (let k=-2;k<=2;k++) {
        const h=.154*Math.abs(k);
        box(id,3,[.25,.33-h,k*.37],[.47,.38,.46],'#518998',[0,0,-.29]);
        box(id,3,[.324,.51-h,k*.37],[.37,.18,.226],k%2?'#f3cd77':'#f8e5ac',[0,0,-.29]);
      }
      omit(17);
      continue;
    }
    if (hot || host) {
      // 一对不等宽的眼窝和深色眉弓。保留原有眨眼和抬头，让远景也能从缝里看见亮光。
      for (let k=-4;k<=4;k++) {
        const f=k/4, ridge=Math.abs(f);
        const h=hot ? ridge*.28 : .15*cos(f*4.3);
        const r=hot ? .17-.15*ridge : .13-.19*ridge;
        box(id,3,[r,h,f*1.21],[.68,.85-ridge*.23,.346],hot?'#261c25':'#490d27',[0,0,-.08]);
        if (k===0) {
          box(id,3,[r+.32,h-.21,0],[.48,.75,.34],hot?'#db965c':'#983452');
          box(id,3,[r+.51,h-.42,0],[.18,.25,.23],hot?'#eec290':'#fac69b');
        } else {
          const wide=hot?.23:.41;
          box(id,4,[r+.353,h-.13,f*1.21],[.129,wide-.221*ridge+.064,.325],
            hot?'#ff8122':glow);
          box(id,3,[r+.43,h+.14,f*1.21],[.235,.258,.348],
            hot?'#6b493e':'#c0505c',[0,0,.12]);
        }
      }
      continue;
    }
    for (let k=-4;k<=4;k++) {
      const w=1.05-Math.abs(k)*.21;
      box(id,3,[-.102,k*.18,0],[.44,.2,w+.29],'#521b2a');
      box(id,4,[.125,k*.18,0],[.115,.182,w],glow);
      box(id,3,[.204,k*.18,0],[.098,.19,w*.26],'#210a16');
    }
  }

  // 母体先抬眼，再收触须，最后菌盖才被牵动。眼睑在第一次亮光后合一次，第二次没能合上。
  const [fx,fy,fz] = sites[fungusIndex];
  const fungusAt = cutTime(realm,fx,fz);
  const retreat = Math.atan2(fz,fx);
  const liftEye = (t: number) => smoothstep(wake-.095,wake+.16,t);
  const recoil = (t: number) => smoothstep(1.19,1.37,t);
  const lean = (t: number) => .09*sin(t*5)*(1-liftEye(t))+.17*liftEye(t)-.4*recoil(t);
  const pivot: V = [fx,fy+.15,fz];
  const spore = (rank: number, offset: number, speed: number, fn?: Motion) =>
    cluster(pivot,fungusAt,retreat+offset,speed,5+rank*1.15,(pose,t) => {
      pose.position.x += rank*.24*lean(t)*cos(eye);
      pose.position.z += rank*.24*lean(t)*sin(eye);
      pose.position.y += rank*(.044*liftEye(t)-.12*recoil(t)+(sky?.097:0));
      return fn?.(pose,t) ?? 1;
    });
  for (let level=0;level<4;level++) {
    const radius=[1.24,1.04,1.06,.82][level];
    const id=spore(level,.26*sin(level),7.1+level*.61);
    for (let j=0;j<13;j++) {
      const a=tau*j/13;
      const body=sky?(level%2?'#7598a1':'#557081'):hot?(level%2?'#483439':'#693e37'):
        host?(level%2?'#bc5961':'#fb967f'):level%2?'#735670':'#655b72';
      box(id,host?1:3,[radius*cos(a),.46+level*.58,radius*sin(a)],[.64,.94,.61],body,[0,-a,0]);
    }
  }
  for (let k=0;k<23;k++) {
    const a=tau*rng(),r=rng()*1.51;
    const h=3.54-r*.94+rng()*.69;
    const id=spore(4,1.04*cos(a),7+5*rng(),(pose,t) => {
      const bend=sin(6*t+a)*.052 + (realm==='sky' ? .22 : .10)*liftEye(t)-.15*recoil(t);
      pose.rotation.z=bend*.52;
      pose.rotation.x=sky?.025*bend:cos(a)*bend*.39;
      return .61+.4*liftEye(t);
    });
    if (sky) {
      const dir=tau*((k-1)%11)/11,outer=k>11;
      const d=k===0?0:outer?1.71:.74;
      const size=k===0?1.31:outer?1.29:.74;
      const height=k===0?4.12:outer?3.32:3.83;
      const slope=k===0?0:outer?-.41:-.23;
      const x=d*cos(dir),z=d*sin(dir);
      box(id,3,[x,height,z],[1.26,.72,size],outer?'#4694a1':'#527399',[0,-dir,slope]);
      box(id,3,[x,height-.377,z],[1.17,.284,size*.95],'#edceb1',[0,-dir,slope]);
      if (outer) box(id,4,[x,height-.539,z],[.71,.114,.172],glow,[0,-dir,slope]);
      else if (k===0) box(id,3,[0,3.01,0],[1.34,1.83,1.26],'#c6c7a5');
      else box(id,3,[x,height+.37,z],[.42,.19,.28],k%3?'#efd7ae':'#f1845a',[0,-dir,slope]);
      continue;
    }
    if (hot || host) {
      const size=hot?.45:.58;
      const height=h+(hot?.33:0);
      const cx=r*cos(a),cz=r*sin(a);
      box(id,host?2:3,[cx,height-.65,cz],[size,1.68,size],hot?'#442738':'#d46969',[0,-a,-.32]);
      box(id,3,[cx+.17*cos(a),height,cz+.17*sin(a)],[.39,.61,.42],hot?'#cea274':'#db917e',[0,-a,-.21]);
      box(id,4,[cx+.138*cos(a),height-.21,cz+.138*sin(a)],[.45,.11,.45],hot?'#ff6d11':'#e65632',[0,-a,-.21]);
      continue;
    }
    box(id,3,[r*cos(a),h-.59,r*sin(a)],[.18,1.25,.18],'#efdcb7',[0,a,-.13]);
    box(id,3,[r*cos(a),h+.065,r*sin(a)],[.56,.28,.59],k%3?'#da6842':'#eba764',[0,a,0]);
    box(id,4,[r*cos(a),h-.092,r*sin(a)],[.51,.039,.49],'#ffc97c',[0,a,0]);
  }
  for (let ring=0;ring<5;ring++) {
    const id=spore(3,.07,8.92,(pose,t) => {
      const blink = smoothstep(wake+.13,wake+.193,t)*(1-smoothstep(wake+.21,wake+.32,t));
      const tilt=(realm==='end'?.85:.37)*liftEye(t);
      const yaw=eye+.32*(1-liftEye(t))-.18*recoil(t);
      const stare=ring===4 ? .12*liftEye(t)-.047*recoil(t) : 0;
      pose.position.x+=1.31*cos(yaw);
      pose.position.z+=1.31*sin(yaw);
      pose.position.y+=1.91+stare;
      pose.rotation.set(0,-yaw,tilt);
      if (ring>0) pose.scale.y=1-.93*blink-.32*recoil(t);
      return .65+.27*liftEye(t);
    });
    const eyeColor=['#372131','#edc5a3',sky?'#6ffff4':'#fac063',sky?'#219eab':'#ff652a','#2e040e'];
    box(id,ring===2||ring===3?4:3,[.074*ring,0,0],[.19,(1.26-ring*.22)*(hot?.69:1),1.56-ring*.29],
      eyeColor[ring]);
  }
  for (const side of [-1,1]) {
    const id=spore(2,side*.64,9.4,(pose,t) => {
      pose.rotation.y=-eye-side*(.65+.18*liftEye(t)-.4*recoil(t));
      pose.position.y+=1.73;
      pose.rotation.z=.24*liftEye(t)-.26*recoil(t);
      return 1;
    });
    for (let k=0;k<14;k++) {
      const u=k/13;
      box(id,3,[1+u*1.62,-1.31*u+.22*sin(k*.46),side*.36*sin(k*.31)],
        [.246,.31,.243],'#b4958d',[0,0,.32]);
    }
  }

  // 多足以前足探地，后足蹬离。两组三脚交替换支点，第二拍前身抬起，足尖仍钉在原格。
  const [sx,sy,sz]=sites[4];
  const heading = {earth:-2.16,nether:2.5,sky:1.49,end:-2.93}[realm];
  const crawlAt = cutTime(realm,sx,sz);
  const forward = (u:number) => smoothstep(wake-.28,wake+.061,u)*.61-.35
    + .47*smoothstep(wake+.13,wake+.31,u) - .59*smoothstep(1.27,1.49,u);
  const arch = (t:number) => smoothstep(1.01,1.22,t)-smoothstep(1.27,1.47,t);
  const spine = (t:number) => 1.31+.041*cos(t*14)+arch(t)*.39-.22*recoil(t);
  const world = (u:number,h:number,v:number): V =>
    [sx+u*cos(heading)-v*sin(heading),sy+.15+h,sz+u*sin(heading)+v*cos(heading)];
  const abdomen=cluster([sx,sy,sz],crawlAt,.28,10.1,7.7,(pose,t) => {
    pose.position.set(...world(forward(t),spine(t),0));
    pose.rotation.set(0,-heading,.37*arch(t)-.07*recoil(t));
    return .85+.48*arch(t);
  });
  for (let k=-3;k<=3;k++) {
    const wide=host?1.33:hot?1.23:1;
    box(abdomen,hot?3:1,[k*.23,.05*cos(k),0],[.35,.55*wide,wide*(.72-.088*Math.abs(k))],
      hot?'#523438':host?'#ef8871':'#cc6277',[0,0,k*.062]);
  }
  const vertical=new T.Vector3(0,1,0);
  for (const side of [-1,1]) {
    box(abdomen,4,[.856,.09,side*.153],[.091,.11,.124],sky?'#83efdd':'#ff551a');
    for (let i=-1;i<=1;i++) {
      const stride = (side*(i===0?-1:1)===1 ? -.061 : .071);
      // 三格台外可能已经没有感染层。左右两组各自记住上次落脚时的整格顶高。
      const stops = [-.35,.26,.73,.14].map(offset => {
        const [tx,,tz] = world(offset+i*.94,0,side*1.32);
        return ground.get(Math.round(tx)*64+Math.round(tz)) ?? sy;
      });
      for (const upper of [true,false]) {
        const axis = new T.Vector3();
        const id=cluster([sx,sy,sz],crawlAt,.28+side*.21,10.1,7.7,(pose,t) => {
          const shift=t+stride;
          const first=smoothstep(wake-.21,wake+.028,shift);
          const second=smoothstep(wake+.13,wake+.28,shift);
          const dodge=smoothstep(1.28,1.48,shift);
          const hop=sin(Math.PI*first)+sin(Math.PI*second)+sin(Math.PI*dodge);
          const foot=-.35+.61*first+.47*second-.59*dodge;
          const floor=stops[0]+(stops[1]-stops[0])*first+(stops[2]-stops[1])*second+(stops[3]-stops[2])*dodge;
          const high=arch(t);
          const hip=world(forward(t)+i*.36,spine(t)+.115*i*high,.19*side);
          const knee=world(foot+i*.79,1.58+.19*hop+.31*high,side*(.85+.17*high));
          const toe=world(foot+i*.94,floor-sy-.15+.042+.27*hop,side*1.32);
          const a=upper ? hip : knee, b=upper ? knee : toe;
          axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
          pose.position.set(...a).addScaledVector(axis,.5);
          pose.scale.y=axis.length();
          pose.quaternion.setFromUnitVectors(vertical,axis.normalize());
          return 1;
        },7);
        box(id,3,[0,0,0],upper?[.208,1.16,.2]:[.152,1.055,.16],'#321722');
        if (!upper) box(id,3,[0,-.33,0],[.174,.14,.18],'#ffe3a3');
      }
    }
  }

  // 外圈整柱先失去支撑，折到半途才断开。失光的暗块能衬出下一层喷起的地壳。
  for (const [index,[cx,cy,cz]] of hives[realm].entries()) {
    if (realm==='end' && cz<0 && cx>0 && cx<17) continue;
    const span=4.3+rng()*8.4, twist=rng()*tau;
    const t=cutTime(realm,cx,cz);
    const blooms=index%3===2;
    const id=cluster([cx,cy,cz],t,Math.atan2(cz,cx),6+rng()*4,3+rng()*5,
      (_,sec) => .48+.18*sin(sec*6.8+index)+.22*smoothstep(wake,1.39,sec),2.95);
    for (let k=0;k<12;k++) {
      const u=k/12,w=(.33+.22*cos(u*6)+.14*rng())*(span/4);
      const height=span*(u+.04)*(sky?.789:1);
      const girth=sky?span*(.083+.044*cos(6.1*u)**2):hot?span*(.16+.046*sin(4*u+.25)):
        host?span*(.108+.172*sin(u*3.21)**2):w;
      const tint=sky?'#729599':hot?(k%2?'#432a36':'#623635'):host?'#db6c64':k%3?'#7d383f':'#441f25';
      const yaw=sky?.095*k:host||hot?.053*k:.42*k;
      box(id,sky||hot?3:1,[0,height,0],[girth,span*(sky?.085:.105),girth],tint,[0,yaw,0]);
      if (k%2===0) {
        if (hot || sky || host) {
          if (k%4===0) omit(1);
          else box(id,4,[0,height,0],[girth*1.037,.052,girth*1.037],host?'#df4632':glow,[0,yaw,0]);
        } else box(id,4,[0,height,0],[w*1.07,.095,w*1.07],glow,[0,.42*k,0]);
      }
    }
    // 远处用同样的外轮廓交代生境。留下来的少数亮纹只标出冲击的先后。
    const available=(blooms?8:4)*8+1;
    if (sky) {
      const r=span*(blooms?.316:.26);
      for (let k=0;k<3;k++) {
        const w=r*(1.54-.35*k);
        box(id,3,[0,span*(.776+.078*k),0],[w,.098*span,w],k?'#4c7695':'#357c89',[0,twist+.18*k,0]);
      }
      for (let j=0;j<8;j++) {
        const a=twist+j*tau/8,d=r*.808;
        const p:V=[d*cos(a),.745*span,d*sin(a)];
        box(id,3,p,[r*.635,r*.48,r*.842],'#5cb2b0',[0,-a,-.42]);
        box(id,4,[p[0],p[1]-.19*r,p[2]],[r*.448,r*.136,r*.125],glow,[0,-a,-.43]);
        if (j%2) box(id,3,[p[0]*.87,p[1]+.235*r,p[2]*.87],[r*.23,r*.128,r*.227],'#fbdba8',[0,-a,-.29]);
      }
      omit(available-23);
      continue;
    }
    if (hot || host) {
      for (const sign of [-1,1]) {
        const a=twist+(sign===1?0:Math.PI);
        for (let k=0;k<8;k++) {
          const u=k/7;
          const r=hot ? span*(.071+.249*sin(1.73*u)):span*(.092+.274*u);
          const h=hot ? .62+.437*u*u : .57+.118*sin(4.24*u)-.146*u;
          const size=span*(hot?.129-.083*u:.117-.061*u);
          box(id,hot?3:1,[r*cos(a),span*h,r*sin(a)],[size,.133*span,size],
            hot?(k>4?'#cb9964':'#392a36'):'#f09281',[0,-a,host?-.26:.14]);
          if (k===4) box(id,4,[r*cos(a),span*h,r*sin(a)],[size*1.09,.032*span,size*1.09],
            hot?'#ff5e0b':'#e16546',[0,-a,.14]);
        }
      }
      omit(available-18);
      continue;
    }
    for (let j=0;j<(blooms?8:4);j++) {
      const a=j*tau/(blooms?8:4)+twist;
      for (let k=0;k<7;k++) {
        const u=k/6, r=.07*span+.147*span*sin(2.58*u);
        const h=span*(.6+u*(blooms?.22:.56)),w=(1.06-.53*u)*span*.069;
        const at:V=[cos(a)*r,h,sin(a)*r];
        box(id,0,at,[w,span*.11,w*1.38],blooms?'#bc7858':'#68202c',[0,-a,0]);
        if (k===5) box(id,4,at,[w*1.15,span*.053,w*1.43],glow,[0,-a,0]);
      }
    }
    box(id,4,[0,span*.92,0],[span*.094,span*.124,span*.094],glow,[0,twist,.42]);
  }
  return {batches,clusters,sites,fungusIndex,groundHit};
}

// 受击当下冻结局部姿态，整组先翻出，再把组内方块甩开。菌盖和腿不会退回静止姿势。
function sample(clusters: Cluster[], sec: number) {
  const root=new T.Object3D(),spin=new T.Quaternion();
  return clusters.map((part):Pose | null => {
    const age=Math.max(0,sec-part.release);
    if (age>=part.life) return null;
    root.position.set(...part.origin);
    root.scale.setScalar(1);
    root.rotation.set(0,0,0);
    const light=part.move?.(root,Math.min(sec,part.release)) ?? .68;
    if (age>0) {
      const [x,y,z]=part.travel;
      root.position.x+=x*age;
      root.position.y+=age*(y-12.4*age);
      root.position.z+=z*age;
      root.quaternion.premultiply(spin.setFromAxisAngle(part.axis,part.spin*age));
      root.scale.multiplyScalar(1-smoothstep(.17,part.life,age));
    }
    root.updateMatrix();
    return {matrix:root.matrix.clone(),scatter:Math.max(0,age-.071),
      glow:light*(1-.92*smoothstep(.008,.14,age))};
  });
}

function Tissue({pieces,layer,poses}:{pieces:Piece[];layer:number;poses:(Pose|null)[]}) {
  const mesh=useMemo(() => {
    const mat=layer===4 ? new T.MeshBasicMaterial({color:new T.Color(1.91,1.69,1.47)})
      : new T.MeshStandardMaterial({map:layer<3?entityTexture(skin[layer]):null,roughness:.84});
    const instance=new T.InstancedMesh(new T.BoxGeometry(),mat,pieces.length);
    instance.frustumCulled=false;
    return instance;
  },[layer,pieces]);
  useEffect(() => () => {mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();},[mesh]);
  const matrix=new T.Matrix4(),color=new T.Color();
  let n=0;
  for (const piece of pieces) {
    const pose=poses[piece.cluster];
    if (!pose) continue;
    matrix.multiplyMatrices(pose.matrix,piece.local);
    if (pose.scatter) {
      for (let k=0;k<3;k++) matrix.elements[12+k]+=piece.scatter[k]*pose.scatter;
    }
    mesh.setMatrixAt(n,matrix);
    mesh.setColorAt(n++,layer===4 ? color.copy(piece.tint).multiplyScalar(pose.glow) : piece.tint);
  }
  mesh.count=n;
  mesh.instanceMatrix.needsUpdate=true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  return <primitive object={mesh}/>;
}

function bodyMotion(realm: Realm, at: V, index: number, sec: number) {
  const [x,y,z]=at;
  const release=cutTime(realm,x,z);
  const age=Math.max(0,sec-release);
  const t=Math.min(sec,release);
  const {wake,view,lift}=profiles[realm];
  const alert=wake+[.064,.021,.162,.135][index];
  const sense=smoothstep(alert-.06,alert+.17,t);
  const back=smoothstep(1.14+index*.045,1.44+index*.045,t);
  const away=Math.atan2(z,x);
  const side=sin(away-view)>0?1:-1;
  const step=smoothstep(alert-.49,alert-.081,t);
  const going=sin(Math.PI*step);
  const leaving=sin(Math.PI*back);
  const rooted=index===3, leaping=index===1;
  const start=alert+.169;
  const leap=clamp01((t-start)/.368);
  const move=leaping ? .37-.79*leap : -.44+.70*step-.68*back;
  const forward=rooted ? 0 : move;
  const yaw=away+Math.PI+.27*side*(1-sense)-side*.48*back;
  const stature={
    end:[1.26,1.48,1.26,1.76], nether:[1.44,1.72,1.58,1.97],
    sky:[1.45,1.84,1.44,2.05], earth:[1.56,1.75,1.49,2.14],
  }[realm][index];
  const scale=stature*(1-smoothstep(.2,.47,age));
  const size=leaping?.78:rooted?.91:index===2?.67:1.07;
  const liftFeet=leaping ? .082+(stature-1.48)/16+3.03*leap*(1-leap) : 0;
  const throwAngle=away+side*.34;
  const speed=rooted ? 8.4 : leaping ? 16.1 : 12.7;
  const position: V=[
    x-forward*cos(away)+age*speed*cos(throwAngle),
    y+.15+liftFeet+size*scale+age*((rooted?6.3:10.6)*lift-13*age),
    z-forward*sin(away)+age*speed*sin(throwAngle),
  ];
  // 走路动画从 Molang 的步幅和相位取姿势，单传秒数不会迈腿。
  const stride=index===2 ? .91 : 1.48;
  const phase=deg(tau*(move+.44)/stride)/38.1704;
  const amount=.49*going+.67*leaving+.45*smoothstep(0,.092,age);
  const env={'变量':{limb_swing:phase,limb_swing_amount:amount}};
  const walk=bestiary[index].animationFiles?.walk;
  if (walk && age<.1) {
    // 原模型牛腿长 12 像素、前蹄距轴最远 3 像素，猪腿分别为 6、2。按最低蹄角补摆腿时的高度。
    const angle=rad(sampleAnim(walk,t,{env}).skeleton.leg0.rot![0]);
    const reach=(index===0?12:6)*(cos(angle)-1)+(index===0?3:2)*Math.abs(sin(angle));
    position[1]+=reach*scale/16*(1-smoothstep(0,.1,age));
  }
  const layers: AnimationLayerSetting[]=rooted ? [
    {name:'cradle.work',sec:t+.3},
    {name:'cradle.spike',sec:Math.min(.615,Math.max(0,t-alert))},
  ] : leaping ? [
    t<start-.28 ? {name:'ground.loop',sec:t+1.5} :
    t<start ? {name:'jump.startup',sec:t-start+.28} :
    leap<1 ? {name:'jump.air.loop',sec:t-start} :
    t<start+.648 ? {name:'jump.impact',sec:t-start-.368} : {name:'ground.loop',sec:t-start-.648},
  ] : [{name:'walk'}];
  return {
    position,scale,size,layers,yaw:-90-deg(yaw),hurt:age>0 ? 1-smoothstep(.036,.18,age) : 0,
    rotation:[sin(throwAngle)*age*8,age*side*2.3,-cos(throwAngle)*age*8] as V,
    head:[7-41*sense+15*back-4*cos(t*6)*(1-sense),-side*(12+19*sense),side*7*back],
    env,
  };
}

export function Colony({realm,sec}:{realm:Realm;sec:number}) {
  const {sites,batches,clusters,fungusIndex,groundHit}=useMemo(() => colony(realm),[realm]);
  const poses=sample(clusters,sec);
  const rand=mulberry32(realmSeeds[realm]+376);
  const sparks:GlowItem[]=[];
  const {wake}=profiles[realm];
  const gather=smoothstep(wake,1.33,sec);
  const pulse=(1-smoothstep(groundHit-.02,groundHit+.065,sec))*(.66+.18*sin(sec*7.38)+.43*gather);
  const tint=hexRgb(plumes[realm]);
  if (pulse>0) for (let i=0;i<114;i++) {
    const a=rand()*tau+sec*.26;
    const r=1.54+rand()*3.42-.61*gather;
    const h=mod(rand()*7.5+sec*.96+1.61*gather,7.5);
    const alpha=pulse*smoothstep(0,.71,h)*(1-smoothstep(6.12,7.46,h));
    const width=.029*rand()+.016;
    if (realm==='sky') {
      const local=i%3===1;
      const center=sites[fungusIndex];
      const radius=local?.52*r:r;
      const position:V=[(local?center[0]:0)+radius*cos(a),local?h*.51:h*.82,
        (local?center[2]:0)+radius*sin(a)];
      sparks.push({a:position,w:width*1.73,color:local?[1,.79,.4]:tint,alpha:.86*alpha});
    } else sparks.push({a:[r*cos(a),h,r*sin(a)],w:width,color:tint,alpha});
  }
  return <>
    {batches.map((pieces,layer) => <Tissue key={layer} pieces={pieces} layer={layer} poses={poses}/>)}
    {sites.filter((_,i) => i!==fungusIndex && i!==4).map((at,i) => {
      const Body=bestiary[i];
      const pose=bodyMotion(realm,at,i,sec);
      if (pose.scale<.01) return null;
      return <group key={i} position={pose.position} scale={pose.scale} rotation={pose.rotation}>
        <group position={[0,-pose.size,0]} rotation={[-Math.PI/2,0,0]}>
          <Body pose={{loc:[0,0,0],yaw:pose.yaw}} sec={Math.max(0,sec)} layers={pose.layers}
            bonePose={i===0||i===2 ? {head:{rot:pose.head}} : undefined}
            env={pose.env} hurt={pose.hurt}/>
        </group>
      </group>;
    })}
    <pointLight position={[0,6.75,0]} color={plumes[realm]} intensity={pulse*5.6} distance={6}/>
    <GlowQuads items={sparks} nearFade={[1.1,2.4]}/>
  </>;
}
