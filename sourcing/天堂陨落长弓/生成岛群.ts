// ./anim --work 天堂陨落长弓 --low-priority probe <本文件> <输出目录> [inner outer | test]
// 仅使用现有的取材库。输出内、外圈均为 4096² 单通道，先 x 后 z，原点位于正中央。
import path from 'node:path';
import fs from 'node:fs';
import {decode, encode} from 'fast-png';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const code=process.env.ANIM_CODE_ROOT!;
const project=(file:string)=>import(pathToFileURL(path.join(code,file)).href);
const {passGate}=await project('pipeline/闸/闸.ts');
const {config}=await project('pipeline/环境/配置.ts');
if(!process.argv[2])throw new Error('请给出独立输出目录');
const out=path.resolve(process.argv[2]), tasks=process.argv.length>3?process.argv.slice(3):['inner','outer'];
if(!tasks.every(v=>['inner','outer','test'].includes(v)))throw new Error('采样范围为 inner、outer 或 test');
const home=config('java_home')||process.env.JAVA17_HOME||'';
const javaTool=(name:string)=>home?path.join(home,'bin',name):name;
const root=path.join(config('游戏'),'取材服务端','libraries');
const version='1.20.1-20230612.114412';
const server=path.join(root,'net/minecraft/server');
const jar=path.join(server,'1.20.1/server-1.20.1.jar');
const head=['srg','extra'].map(part=>path.join(server,version,'server-'+version+'-'+part+'.jar'));
const libraries=execFileSync('unzip',['-p',jar,'META-INF/libraries.list'],{encoding:'utf8'}).trim().split(/\r?\n/).map(row=>{
  const [sha,,file]=row.split('\t');
  const lib=path.join(root,file!);
  if(createHash('sha256').update(fs.readFileSync(lib)).digest('hex')!==sha)throw new Error('本机库与原包清单不符 '+lib);
  return lib;
});
for(const f of head)fs.accessSync(f,fs.constants.R_OK);
const cp=[out,...head,...libraries].join(path.delimiter);
const source=path.join(import.meta.dirname,'EndAtlas.java');
const jvm=['-XX:-UsePerfData','-XX:ActiveProcessorCount=1','-Xmx192m','-Djava.awt.headless=true','-Djava.io.tmpdir='+out,'-Duser.home='+out];
const run=(tool:string,args:string[])=>new Promise<void>((resolve,reject)=>{
  const nice=process.platform!=='win32';
  const job=spawn(nice?'nice':tool,nice?['-n','10',tool,...args]:args,{cwd:out,stdio:'inherit'});
  job.once('error',reject);
  job.once('exit',(code,signal)=>code===0?resolve():reject(new Error(tool+' 退出 '+(signal??code))));
});
const sample=async()=>{
  fs.mkdirSync(out,{recursive:true});
  await run(javaTool('javac'),[...jvm.map(arg=>'-J'+arg),'-proc:none','-encoding','UTF-8','-d',out,'-cp',cp,source]);
  await run(javaTool('java'),[...jvm,'-cp',cp,'EndAtlas','2',...tasks]);
  // 仓库的 PNG 管线能同步加载。每个颜色分量存一个覆盖率值，渲染时恢复成单通道纹理。
  for(const task of tasks){
    const name=task==='inner'?'内圈':task==='outer'?'外圈':'试采';
    const data=fs.readFileSync(path.join(out,name+'.u8'));
    const side=task==='test'?512:4096;
    if(data.byteLength!==side*side)throw new Error(name+'的分布数据尺寸不符');
    const png=encode({width:side/4,height:side,channels:4,depth:8,data:new Uint8Array(data)});
    if(!data.equals(Buffer.from(decode(png).data)))throw new Error(name+'编码损失了采样值');
    fs.writeFileSync(path.join(out,name+'.png'),png);
  }
};
if(tasks.length===1&&tasks[0]==='test')await sample();
else await passGate(sample,undefined,{}, {kind:'外岛采样',work:'天堂陨落长弓',purpose:'查询原版末地最终密度形成外岛覆盖率',estimatedSec:810});
