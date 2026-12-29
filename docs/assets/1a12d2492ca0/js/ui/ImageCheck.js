import { MODES, RIDDLE_GROUPS } from '../core/Modes.js';

export function imageReport({ manifest, preloadedImages }) {
  const groups = RIDDLE_GROUPS.map(group => {
    const label = MODES.find(mode => mode.group === group)?.label ?? 'その他';
    const items = manifest[group] ?? [];
    const loaded = items.filter(item => preloadedImages.has(item.url));
    const failed = items.filter(item => !preloadedImages.has(item.url));
    return { label, loaded, failed, total: items.length };
  });
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  const failed = groups.flatMap(group => group.failed);
  return { groups, total, failed };
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function setupImageCheck(context) {
  const dialog = document.getElementById('image-dialog');
  const list = document.getElementById('image-list');
  const { groups, total, failed } = imageReport(context);
  const summary = total ? `${total - failed.length} / ${total} 枚` : '画像なし';
  for (const id of ['image-count', 'image-total']) {
    const count = document.getElementById(id);
    count.textContent = failed.length ? `${summary}　失敗 ${failed.length}枚` : summary;
    count.className = failed.length || !total ? 'image-warning' : 'image-success';
  }
  document.getElementById('image-check').addEventListener('click', () => {
    if (!list.childElementCount) {
      if (failed.length) {
        const errors = element('section', '');
        errors.className = 'image-errors';
        errors.append(element('h3', '読み込み失敗'));
        for (const item of failed) errors.append(element('div', item.id));
        list.append(errors);
      }
      for (const { label, loaded, total } of groups) {
        const heading = element('h3', label);
        const count = element('span', total ? `${loaded.length} / ${total} 枚` : '画像なし');
        if (loaded.length < total || !total) count.className = 'image-warning';
        heading.append(count);
        list.append(heading);
        if (!loaded.length) continue;
        const grid = element('div', '');
        grid.className = 'image-grid';
        for (const item of loaded) {
          const figure = element('figure', '');
          const image = context.preloadedImages.get(item.url);
          image.alt = '';
          figure.append(image, element('figcaption', item.id.slice(item.id.indexOf('/') + 1)));
          grid.append(figure);
        }
        list.append(grid);
      }
    }
    dialog.showModal();
    list.scrollTop = 0;
  });
  return dialog;
}
