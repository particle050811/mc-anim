// 下方字幕框在画面里的位置：pipeline/合成/字幕卡.ts 照它画框，画面上要躲开字幕的界面（如开箱时弹的箱子窗口）也读它。纯数据。
// 1 个界面像素 = 画面高 / 90；框高 = 字高 8 + 上下各留 1，框底离画面底 6 个界面像素。思索界面开着时字幕卡挪到思索按钮上沿以上，不走这里。
export const subtitleUiPerPictureHeight = 90;
export const subtitleCharHeightUi = 8;
export const subtitleBoxMarginUi = 1;
export const subtitleBoxHeightUi = subtitleCharHeightUi + 2 * subtitleBoxMarginUi;
export const subtitleBottomMarginUi = 6;

/** 下方字幕框顶边的画面 y（像素；取整和 字幕卡.ts 画框一样） */
export const subtitleBoxTopPx = (pictureHeight: number) => {
  const s = pictureHeight / subtitleUiPerPictureHeight;
  return Math.round(pictureHeight - subtitleBottomMarginUi * s) - Math.round(subtitleBoxHeightUi * s);
};
