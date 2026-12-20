// webpack loader：打包阶段把 9.1 MB 方块表.json 预编译为紧凑二进制 BTB1 外置资源（data/*.bin），
// 省去把 9 MB JSON 内联进主线程 JS 包（消除 webpack big-string 序列化与浏览器主线程建表耗时）。
const path = require('node:path');

module.exports = function blockTableCompile(source) {
  const repoRoot = path.resolve(__dirname, '../..');
  const compilerPath = path.join(repoRoot, 'engine', 'voxel', '方块表编译.ts');
  const glowPath = path.join(repoRoot, 'engine', 'voxel', '方块发光.ts');
  const facePath = path.join(repoRoot, 'engine', 'voxel', '面格式.ts');
  if (this.addDependency) {
    this.addDependency(compilerPath);
    this.addDependency(glowPath);
    this.addDependency(facePath);
  }
  const { compileBlockTableData, encodeCompiledBlockTable } = require(compilerPath);
  const text = Buffer.isBuffer(source) ? source.toString('utf8') : String(source);
  const compiled = compileBlockTableData(JSON.parse(text));
  const bin = encodeCompiledBlockTable(compiled);
  return Buffer.from(bin.buffer, bin.byteOffset, bin.byteLength);
};
module.exports.raw = true;
