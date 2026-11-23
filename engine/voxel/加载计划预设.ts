// Node 里算加载计划（pipeline/渲/加载计划.ts）时，入口头一个 import：在地形视图、渲染级别这些模块求值之前，照这一页的渲染设置（级别）设好，
// 模块顶层读设置的（渲染级别.ts 的 isPreview）才和页面上一样。只 import 渲染设置.ts：import 了别的、它们就先于这里求值了
import { setRenderSettings } from '../core/渲染设置.ts';

export type PlanPreset = { level: string; tele?: import('../段/望远参数.ts').TeleConfig };
const preset = (globalThis as { __animPlanPreset?: PlanPreset }).__animPlanPreset;
if (!preset) throw new Error('加载计划预设：pipeline/渲/加载计划.ts 打包前要先挂 globalThis.__animPlanPreset');
setRenderSettings({ level: preset.level });
