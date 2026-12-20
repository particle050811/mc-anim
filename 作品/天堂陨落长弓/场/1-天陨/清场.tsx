import { Overgrowth } from './侵蚀.tsx';
import type { ReactNode } from 'react';
import { Tremors } from './余震.tsx';
import { Ejecta } from './抛射.tsx';
import { ScorchedRim } from './焚痕.tsx';
import { Domain } from './四界.tsx';
import { EndLead } from './末地主箭.tsx';
import { Curtain } from './密雨.tsx';
import { Colony } from './寄染.tsx';
import { Fallout } from './天降.tsx';
import type { Realm } from './地形包.ts';

export function Purge({realm,sec,children}:{realm:Realm;sec:number;children?:ReactNode}){
  return <Domain realm={realm} sec={sec}>
    {children}
    <Overgrowth realm={realm} sec={sec}/>
    {realm==='end'&&<EndLead sec={sec}/>}
    {sec>1.07&&<Curtain realm={realm} sec={sec}/>}
    {sec>-.45&&<Colony realm={realm} sec={sec}/>}
    {sec>1.4&&<Ejecta realm={realm} sec={sec}/>}
    {sec>.78&&<Tremors realm={realm} sec={sec}/>}
    <ScorchedRim realm={realm} sec={sec}/>
    {sec>-.45&&sec<2.07&&<Fallout realm={realm} sec={sec}/>}
  </Domain>;
}
