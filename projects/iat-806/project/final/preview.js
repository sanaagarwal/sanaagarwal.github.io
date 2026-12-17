// Isolated browser-only examples. No AI calls, votes or database writes.
const previewSize = new URLSearchParams(location.search).get('preview');
const previewMode =
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  ['0', '4', '19', '20', '60'].includes(previewSize);

function startResultsPreview() {
  if (!previewMode) return false;
  noCanvas();
  noLoop();
  showScene(STATES.end);
  return true;
}

function previewControls() {
  const menu = add(controls, 'div', '', 'samples');
  add(menu, 'strong', 'Simulated responses');
  for (const size of [0, 4, 19, 20, 60]) {
    const item = button(String(size), () => (location.search = '?preview=' + size), menu);
    item.disabled = size === Number(previewSize);
  }
}

function exampleStats() {
  const stats = { total: Number(previewSize) };
  function increment(metric) {
    stats[metric] = (stats[metric] || 0) + 1;
  }

  for (let i = 0; i < stats.total; i++) {
    const path = [
      'independent',
      'assisted',
      'delegated',
      'independent',
      'delegated',
      'independent',
      'assisted',
      'delegated',
      'assisted',
      'default',
      'independent',
      'delegated',
    ][i % 12];
    const equal = path === 'delegated' ? i % 5 < 2 : i % 5 < 3;
    const judgment = equal ? 'same' : ['human', 'ai', 'unsure'][i % 3];
    increment('path.' + path);
    increment('responsibility.' + judgment);
    increment('cross.' + path + '.' + judgment);
    increment('group.' + (path === 'default' ? 'C' : 'BABCBAA'[i % 7]));
    increment(
      'reason.' + ['lives', 'vulnerable', 'commitment', 'none', 'lives', 'other', 'skip'][i % 7],
    );
    if (path === 'assisted' || (path === 'delegated' && i % 2)) increment('advice.received');
  }
  return stats;
}
