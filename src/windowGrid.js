/** Preferred rectangles are persistent; fitted rectangles are only a viewport projection. */
export const GRID_STEP = 50;
export const GRID_WINDOWS = ['windowMain', 'windowTemplates', 'windowSettings', 'windowFilter', 'windowFilterHorizontal', 'windowFilterFullscreen'];
const isFilterWindow = key => key === 'windowFilter' || key === 'windowFilterHorizontal' || key === 'windowFilterFullscreen';
export const canOverlapWindows = (a, b) =>
  (a === 'windowSettings' && (isFilterWindow(b) || b === 'windowTemplates'))
  || (b === 'windowSettings' && (isFilterWindow(a) || a === 'windowTemplates'))
  || (isFilterWindow(a) && isFilterWindow(b));
export const snapGrid = value => Math.round(value / GRID_STEP) * GRID_STEP;
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
  && a.y < b.y + b.height && b.y < a.y + a.height;

export function normalizeGridLayout(value) {
  const layout = {enabled: true, windows: {}};
  if (GRID_WINDOWS.includes(value?.priority)) {layout.priority = value.priority;}
  for (const key of GRID_WINDOWS) {
    const rect = value?.windows?.[key];
    if (!rect || !['x', 'y', 'width', 'height'].every(field => Number.isFinite(rect[field]))
      || rect.width <= 0 || rect.height <= 0) {continue;}
    layout.windows[key] = {
      x: Math.max(0, snapGrid(Math.min(rect.x, 100000))),
      y: Math.max(0, snapGrid(Math.min(rect.y, 100000))),
      width: Math.max(GRID_STEP, snapGrid(Math.min(rect.width, 100000))),
      height: Math.max(GRID_STEP, snapGrid(Math.min(rect.height, 100000)))
    };
  }
  return layout;
}

/** Small bounded rectangle packer: keep preferred places, then move, then shrink.
 * It never mutates the preferred layout. Units inside the search are grid cells.
 */
export function fitGridWindows(windows, viewportWidth, viewportHeight, priority) {
  if (!windows.length) {return {};}
  const columns = Math.max(1, Math.floor(viewportWidth / GRID_STEP));
  const rows = Math.max(1, Math.floor(viewportHeight / GRID_STEP));
  const keepMainUsable = columns >= 4 && rows >= 3 && columns * rows >= 12 + windows.length - 1;
  const order = [...windows].sort((a, b) => (b.key === priority) - (a.key === priority)
    || b.width * b.height - a.width * a.height || GRID_WINDOWS.indexOf(a.key) - GRID_WINDOWS.indexOf(b.key));
  for (const scale of [1, .9, .8, .7, .6, .5, .4, .3, .2, .1, 0]) {
    const placed = [];
    let attempts = 0;
    const search = index => {
      if (index === order.length) {return true;}
      if (++attempts > 3000) {return false;}
      const item = order[index];
      const isExpandedMain = item.key === 'windowMain' && !item.collapsed && keepMainUsable;
      const width = Math.min(columns, Math.max(isExpandedMain ? 4 : 1, Math.floor(item.width / GRID_STEP * scale)));
      const height = Math.min(rows, item.collapsed ? 1 : Math.max(isExpandedMain ? 3 : 1, Math.floor(item.height / GRID_STEP * scale)));
      const x = Math.max(0, Math.min(columns - width, Math.round(item.x / GRID_STEP)));
      const y = Math.max(0, Math.min(rows - height, Math.round(item.y / GRID_STEP)));
      const xs = [...new Set([x, 0, columns - width, ...placed.flatMap(rect => [rect.x + rect.width, rect.x - width])])];
      const ys = [...new Set([y, 0, rows - height, ...placed.flatMap(rect => [rect.y + rect.height, rect.y - height])])];
      const candidates = xs.flatMap(cx => ys.map(cy => ({key: item.key, x: cx, y: cy, width, height})))
        .filter(rect => rect.x >= 0 && rect.y >= 0 && rect.x + width <= columns && rect.y + height <= rows)
        .sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - Math.abs(b.x - x) - Math.abs(b.y - y));
      for (const rect of candidates) {
        if (placed.some(other => !canOverlapWindows(rect.key, other.key) && overlap(rect, other))) {continue;}
        placed.push(rect);
        if (search(index + 1)) {return true;}
        placed.pop();
      }
      return false;
    };
    if (search(0)) {
      return Object.fromEntries(placed.map(({key, ...rect}) => [key, Object.fromEntries(
        Object.entries(rect).map(([field, value]) => [field, value * GRID_STEP]))]));
    }
  }
  // Fewer screen cells than open windows: keep every title reachable in a strip.
  return Object.fromEntries(order.map((item, index) => [item.key, {
    x: 0, y: index * viewportHeight / order.length,
    width: viewportWidth, height: viewportHeight / order.length
  }]));
}
