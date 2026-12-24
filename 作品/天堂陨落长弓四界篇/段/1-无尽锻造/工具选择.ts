// 神匠锻铸之砧左边那一栏工具（库/界面/匠魂工具栏.ts）。末行第三格是本片的长弓，使用成弓相同的动图帧。
import { pngCanvas } from '@库/界面/匠魂工具台.ts';
import { drawTools,layoutTools,type ToolPanel } from '@库/界面/匠魂工具栏.ts';
import { bowAt } from '../../场/1-天陨/无尽动图.ts';
export type { ToolPanel };

const heaven={key:'heaven',name:'天堂陨落长弓'};
export const toolSelections={station:layoutTools('station',heaven),forge:layoutTools('forge',heaven)};

export function drawToolSelection(ctx:CanvasRenderingContext2D,{kind,sec,selected=heaven.key,...rest}:{
  kind:ToolPanel;x:number;y:number;sec:number;selected?:string;hover?:string;beam?:boolean;
}){
  drawTools(ctx,toolSelections[kind],{sec,selected,...rest,drawOwn:()=>ctx.drawImage(pngCanvas(bowAt(sec)),1,1,16,16)});
}
