const icon = (path: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

export const ENLARGE_ICON = icon('M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9');

export const BODY = `
<button id="toggle" type="button">${icon('M2.5 3.5h11M5.5 8h8M5.5 12.5h8M2.5 3.5v9h3M2.5 8h3')}</button>
<nav id="nav">
  <div class="nav-head"><span id="files-title"></span>
    <button id="workspace" type="button" data-command="useWorkspace" hidden>${icon('M6.5 3.5 2.5 7.5l4 4M2.5 7.5h7a4 4 0 0 1 4 4v1')}</button>
    <button id="choose" type="button" data-command="chooseFolder">${icon('M1.8 12.5v-9h4l1.5 1.8h6.9v7.2z')}</button>
  </div>
  <div id="search"><input type="search" spellcheck="false" autocomplete="off"><output></output></div>
  <div id="files" class="nav-list"></div>
  <div id="split"></div>
  <div class="nav-head"><span id="outline-title"></span></div>
  <div id="outline" class="nav-list"></div>
  <div id="grip"></div>
</nav>
<div id="tools">
<button id="find-open" type="button">${icon('M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M10.3 10.3l3.2 3.2')}</button>
<label id="size"><span class="small" aria-hidden="true">A</span><input type="range" min="10" max="32" step="1"><span class="large" aria-hidden="true">A</span><output></output></label>
</div>
<div id="find" role="search" hidden>
  <input type="text" spellcheck="false" autocomplete="off"><output aria-live="polite"></output>
  <button type="button" data-find="previous">${icon('M3.5 10 8 5.5l4.5 4.5')}</button>
  <button type="button" data-find="next">${icon('M3.5 6 8 10.5 12.5 6')}</button>
  <button type="button" data-find="close">${icon('M4 4l8 8M12 4l-8 8')}</button>
</div>
<main id="content"></main>
<dialog id="zoom">
  <div id="zoom-stage"></div>
  <div id="zoom-bar">
    <button type="button" data-zoom="out">${icon('M3 8h10')}</button>
    <button type="button" data-zoom="in">${icon('M3 8h10M8 3v10')}</button>
    <button type="button" data-zoom="fit">${icon('M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10')}</button>
    <button type="button" data-zoom="close">${icon('M3.5 3.5l9 9M12.5 3.5l-9 9')}</button>
  </div>
</dialog>
`;
