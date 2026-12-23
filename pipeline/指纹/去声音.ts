// 去掉模块里的声音定义，剩下的才影响画面。指纹照旧（声音、画面同一个，决策/0015），这里另算一把只看画面的钥匙（指纹.ts 的 pictureKey）：
// 钥匙没变就沿用旧画面、只重混声音（验收/沿用画面.ts）。起因：改声音要把画面整段重渲，用户 10-15 起嫌过几次，12-22 改一声雷的淡出又白渲了 12 分钟。
// 去掉的：场时间线、段定义的实参对象里只管声音的字段，和只被它们用到的顶层声明、import（段的闭包都是纯模块，没有副作用）；anim cues 生成的文件整个当空的。
// 认不出的写法原样留着，钥匙跟着变、照常重渲。画面代码自己读声音的，readsSound 认出来，整段不给钥匙。
import path from 'node:path';
import ts from 'typescript';
import { continueOldSeg } from '../../engine/段/老段接续.ts';
import { defineSeg } from '../../engine/段/段定义.ts';
import type { SoundUrl } from '../../engine/段/段画面.tsx';
import { defineSceneTimeline, windowSeg } from '../../engine/段/窗口段.ts';
import { sceneSoundListFile } from '../段框架/场声音清单.ts';
import { soundTableFile, soundUrlFile } from '../段框架/生成.ts';

type FieldsOf<T> = Partial<Record<keyof T, true>>;
const sceneFields = { sound: true, gainAutomation: true } satisfies FieldsOf<Parameters<typeof defineSceneTimeline>[0]>;
const segFields = { sound: true, soundTable: true, excludeSceneSound: true } satisfies FieldsOf<Parameters<typeof windowSeg>[1]>;
const soundFields = new Set([...Object.keys(sceneFields), ...Object.keys(segFields)]);
/** 收声音定义的工厂。名字从函数上取，改名时跟着走 */
const factoryNames = new Set([defineSceneTimeline, continueOldSeg, windowSeg, defineSeg].map((f) => f.name));

const generatedNames = new Set([soundTableFile, soundUrlFile, sceneSoundListFile]);
/** anim cues 生成的声音表、声音地址、场的声音清单 */
export const isGeneratedSoundFile = (file: string) => generatedNames.has(path.basename(file));

const parse = (text: string) => ts.createSourceFile('模块.js', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const propName = (p: ts.ObjectLiteralElementLike) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null);

/** 标识符是不是在引用一个变量：属性名、对象键、绑定名不算 */
const isReference = (n: ts.Identifier) => {
  const p = n.parent;
  if (ts.isPropertyAccessExpression(p)) return p.name !== n;
  if (ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p)) return p.name !== n;
  if (ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p)) return false;
  if (ts.isVariableDeclaration(p) || ts.isFunctionDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p)) return p.name !== n && (!ts.isBindingElement(p) || p.propertyName !== n);
  return true;
};

const isExported = (s: ts.Statement) => ts.canHaveModifiers(s) && (ts.getModifiers(s) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const importBindings = (s: ts.ImportDeclaration): (ts.ImportClause | ts.NamespaceImport | ts.ImportSpecifier)[] => {
  const clause = s.importClause;
  if (!clause) return [];
  const named = clause.namedBindings;
  return [...(clause.name ? [clause] : []), ...(!named ? [] : ts.isNamespaceImport(named) ? [named] : named.elements)];
};

/** 模块文本（规范化过的 JS）去掉声音定义；没有声音定义的一个字不动 */
export const stripSound = (text: string): string => {
  if (![...factoryNames].some((name) => text.includes(`${name}(`))) return text;
  const sf = parse(text);
  const dropped = new Set<ts.Node>();
  const refs = new Map<string, ts.Identifier[]>();
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && factoryNames.has(n.expression.text)) {
      for (const a of n.arguments) if (ts.isObjectLiteralExpression(a)) for (const p of a.properties) if (soundFields.has(propName(p) ?? '')) dropped.add(p);
    }
    if (ts.isIdentifier(n) && isReference(n)) {
      const list = refs.get(n.text);
      if (list) list.push(n);
      else refs.set(n.text, [n]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!dropped.size) return text;

  // 能整条去掉的顶层声明：没导出、一条只声明一个名字的变量和函数，import 的每个绑定
  const units = new Map<string, ts.Node>();
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s)) for (const b of importBindings(s)) units.set(b.name!.text, b);
    else if (isExported(s)) continue;
    else if (ts.isFunctionDeclaration(s) && s.name) units.set(s.name.text, s);
    else if (ts.isVariableStatement(s) && s.declarationList.declarations.length === 1) {
      const name = s.declarationList.declarations[0]!.name;
      if (ts.isIdentifier(name)) units.set(name.text, s);
    }
  }
  const insideDropped = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n; p; p = p.parent) if (dropped.has(p)) return true;
    return false;
  };
  const inside = (n: ts.Node, owner: ts.Node) => n.pos >= owner.pos && n.end <= owner.end;
  // 只去掉「因为声音没了才没人用」的：本来就没人用的留着，免得误伤靠副作用的写法
  for (let changed = true; changed; ) {
    changed = false;
    for (const [name, unit] of units) {
      if (dropped.has(unit)) continue;
      const uses = refs.get(name) ?? [];
      if (uses.some(insideDropped) && uses.every((u) => insideDropped(u) || inside(u, unit))) {
        dropped.add(unit);
        changed = true;
      }
    }
  }

  const f = ts.factory;
  const keepImport = (s: ts.ImportDeclaration): ts.Statement | undefined => {
    const bindings = importBindings(s);
    if (!bindings.some((b) => dropped.has(b))) return s;
    if (bindings.every((b) => dropped.has(b))) return undefined;
    const clause = s.importClause!;
    const named = clause.namedBindings;
    const kept = !named || dropped.has(named) ? undefined : ts.isNamespaceImport(named) ? named : f.createNamedImports(named.elements.filter((e) => !dropped.has(e)));
    return f.updateImportDeclaration(s, s.modifiers, f.updateImportClause(clause, clause.phaseModifier, clause.name && !dropped.has(clause) ? clause.name : undefined, kept && ts.isNamedImports(kept) && !kept.elements.length ? undefined : kept), s.moduleSpecifier, s.attributes);
  };
  const result = ts.transform(sf, [
    (context) => {
      const strip = (n: ts.Node): ts.Node => {
        if (ts.isObjectLiteralExpression(n) && n.properties.some((p) => dropped.has(p))) return ts.visitEachChild(f.updateObjectLiteralExpression(n, n.properties.filter((p) => !dropped.has(p))), strip, context);
        return ts.visitEachChild(n, strip, context);
      };
      return (root) => {
        const statements = root.statements.flatMap((s) => {
          if (dropped.has(s)) return [];
          const kept = ts.isImportDeclaration(s) ? keepImport(s) : s;
          return kept ? [ts.visitNode(kept, strip) as ts.Statement] : [];
        });
        return f.updateSourceFile(root, statements);
      };
    },
  ]);
  try {
    return ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed }).printFile(result.transformed[0]!);
  } finally {
    result.dispose();
  }
};

const soundSources = new Set(['时间线.ts', '段.ts']);
const segNames = new Set(['seg', 'segment', 'timeline']);
const soundReadFields = new Set<string>(['sound', 'gainAutomation'] satisfies (keyof typeof sceneFields)[]);
/** 声音地址里装的两样：画面不读这两个字段就拿不到声音数据 */
const soundUrlFields = new Set<string>(['urls', '表'] satisfies (keyof SoundUrl)[]);

/**
 * 去掉声音定义后，这个模块还读不读声音：用了生成的声音表；声音地址除了整个交给别的函数（definePicture 这类）还拿去干别的；读段、场时间线上的 sound、gainAutomation。
 * resolve：说明符 → 目标文件。宁可多认：认错了只是照常重渲
 */
export const readsSound = (text: string, resolve: (specifier: string) => string | undefined): boolean => {
  if (!/\bsound|\bgainAutomation|\burls\b|表/.test(text)) return false;
  const sf = parse(text);
  const fromSoundSource = new Set<string>();
  const urlNames = new Set<string>();
  let reads = false;
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier)) continue;
    const target = path.basename(resolve(s.moduleSpecifier.text) ?? '');
    const names = importBindings(s).map((b) => b.name!.text);
    if (target === soundTableFile) reads = true;
    if (target === soundUrlFile) for (const n of names) urlNames.add(n);
    if (soundSources.has(target)) for (const n of names) fromSoundSource.add(n);
  }
  const isSeg = (e: ts.Expression): boolean =>
    ts.isIdentifier(e) ? fromSoundSource.has(e.text) || segNames.has(e.text) : ts.isPropertyAccessExpression(e) ? segNames.has(e.name.text) || isSeg(e.expression) : ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === 'useSeg';
  const visit = (n: ts.Node) => {
    if (reads) return;
    if (ts.isPropertyAccessExpression(n) && (soundUrlFields.has(n.name.text) || (soundReadFields.has(n.name.text) && isSeg(n.expression)))) reads = true;
    if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && soundReadFields.has(n.argumentExpression.text) && isSeg(n.expression)) reads = true;
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && isSeg(n.initializer) && n.name.elements.some((e) => soundReadFields.has((e.propertyName ?? e.name).getText(sf)))) reads = true;
    if (ts.isIdentifier(n) && urlNames.has(n.text) && isReference(n) && !(ts.isCallExpression(n.parent) && n.parent.arguments.includes(n))) reads = true;
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return reads;
};
