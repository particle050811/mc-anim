import { Firestorm } from './天火倾盆.tsx';
import { firstDrill } from './地壳.ts';
import type { LandingInk } from './落地计划.ts';
import { LandingFlash } from './落地闪光.tsx';
import { Overgrowth } from './侵蚀.tsx';
import type { ReactNode } from 'react';
import { Tremors } from './余震.tsx';
import { Ejecta } from './抛射.tsx';
import { ScorchedRim } from './焚痕.tsx';
import { Domain } from './四界.tsx';
import { EndLead } from './末地主箭.tsx';
import { Curtain } from './密雨.tsx';
import { Colony } from './寄染.tsx';
import type { Realm } from './地形包.ts';

export function Purge({realm,sec,children,invert=true}:{realm:Realm;sec:number;children?:ReactNode;invert?:LandingInk}){
  const outskirts=realm==='earth'&&sec>=firstDrill-1e-6;
  return <Domain realm={realm} sec={sec}>
    {children}
    {realm==='earth'&&sec>=4.6&&<Firestorm sec={sec}/>}
    {realm!=='sky'&&<Overgrowth realm={realm} sec={sec}/>}
    {realm==='end'&&<EndLead sec={sec}/>}
    {(realm==='sky'||sec>1.07)&&<Curtain realm={realm} sec={sec}/>}
    {(realm==='sky'||sec>-.45)&&<Colony realm={realm} sec={sec}/>}
    {realm!=='sky'&&(outskirts||sec>1.4)&&<Ejecta realm={realm} sec={sec}/>}
    {(outskirts||sec>.78)&&<Tremors realm={realm} sec={sec}/>}
    {realm!=='sky'&&<ScorchedRim realm={realm} sec={sec}/>}
    <LandingFlash realm={realm} sec={sec} invert={invert}/>
  </Domain>;
}
