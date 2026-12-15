// 保持 PNG 默认导出的同步 data URI 契约。同步 XHR 不能设 arraybuffer，x-user-defined 把高位字节映射到 U+F780…U+F7FF，取低八位还原。
// 仅无头渲染的本地包使用，Studio 的热更新仍走内联。
let uri;
module.exports = {
  __esModule: true,
  get default() {
    if (uri) return uri;
    const file = __resourceQuery.slice(1) + '.png';
    const request = new XMLHttpRequest();
    request.open('GET', __webpack_public_path__ + file, false);
    request.overrideMimeType('text/plain; charset=x-user-defined');
    request.send();
    if (request.status !== 200) throw new Error('无法读取打包贴图 ' + file + '，HTTP ' + request.status);
    const text = request.responseText;
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    // 外部指定的浏览器可能没有 toBase64。每块字节数须是三的倍数，避免中间插入填充。
    let encoded;
    if (bytes.toBase64) encoded = bytes.toBase64();
    else {
      const step = 3 * 8192;
      const parts = [];
      for (let i = 0; i < bytes.length; i += step) parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + step))));
      encoded = parts.join('');
    }
    uri = 'data:image/png;base64,' + encoded;
    return uri;
  },
};
