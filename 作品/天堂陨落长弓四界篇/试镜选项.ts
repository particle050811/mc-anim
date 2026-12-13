// 仅在独立核对段内切换，正式作品与声音表均不读取此文件。
type Studies={
  bench:'station'|'forge'; caption:'title'|'cast';
  titles:'native'|'film'|'off'; outerLight:boolean;
};
export const studies:Studies={
  bench:'forge',caption:'title',titles:'film',outerLight:true,
};
