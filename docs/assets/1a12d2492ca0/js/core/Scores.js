export function combineScores(entries, samples = []) {
  const real = entries.filter(entry => !entry.id?.startsWith('demo-score-'));
  return [...real, ...samples];
}

export async function loadScores(settings, demo = false) {
  const saved = demo ? [] : await window.api.getScores();
  let entries = saved;
  if (demo || typeof settings?.showDemoScores === 'boolean') {
    let samples = [];
    if (demo || settings.showDemoScores) {
      try {
        const response = await fetch('./demo-scores.json');
        if (!response.ok) throw new Error('サンプルを取得できませんでした');
        samples = await response.json();
        if (!Array.isArray(samples)) throw new Error('サンプルの形式が不正です');
      } catch (error) {
        if (demo) throw error;
        console.warn(error);
        samples = [];
      }
    }
    entries = combineScores(saved, samples);
  }
  return entries;
}
