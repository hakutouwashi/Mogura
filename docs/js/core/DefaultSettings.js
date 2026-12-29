export const defaultSettings = Object.freeze({
  gameDurationSec: 70,
  scoreHitMole: 100,
  scoreHitOther: 50,
  comboBonusInterval: 5,
  comboBonusPoints: 200,
  riddleLifetimeSec: 8,
  maxActive: 5,
  spawnIntervalStartSec: 7,
  spawnIntervalMinSec: 0.1,
  moleRatioStartPercent: 80,
  moleRatioEndPercent: 65,
  allowNegativeScore: false,
  keyLayout: 'keyboard',
  resultAutoReturnSec: 0,
  resultCountUpSec: 1.5
});

const ranges = {
  gameDurationSec: [10, 600], scoreHitMole: [0, 10000],
  scoreHitOther: [0, 10000], riddleLifetimeSec: [0.5, 30],
  comboBonusInterval: [0, 100], comboBonusPoints: [0, 10000],
  maxActive: [1, 9], spawnIntervalStartSec: [0.1, 10],
  spawnIntervalMinSec: [0.1, 10],
  moleRatioStartPercent: [0, 100], moleRatioEndPercent: [0, 100],
  resultAutoReturnSec: [0, 60], resultCountUpSec: [0, 5]
};

export function normalizeSettings(input = {}) {
  const result = { ...defaultSettings };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return result;
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const value = Number(input[key]);
    if (input[key] === '' || input[key] == null || !Number.isFinite(value)) continue;
    result[key] = Math.max(min, Math.min(max, value));
  }
  result.comboBonusInterval = Math.round(result.comboBonusInterval);
  result.comboBonusPoints = Math.round(result.comboBonusPoints);
  result.maxActive = Math.round(result.maxActive);
  result.moleRatioStartPercent = Math.round(result.moleRatioStartPercent);
  result.moleRatioEndPercent = Math.round(result.moleRatioEndPercent);
  result.scoreHitMole = Math.round(result.scoreHitMole);
  result.scoreHitOther = Math.round(result.scoreHitOther);
  result.allowNegativeScore = typeof input.allowNegativeScore === 'boolean'
    ? input.allowNegativeScore : defaultSettings.allowNegativeScore;
  result.keyLayout = ['keyboard', 'phone'].includes(input.keyLayout)
    ? input.keyLayout : defaultSettings.keyLayout;
  if (result.spawnIntervalMinSec > result.spawnIntervalStartSec) {
    [result.spawnIntervalMinSec, result.spawnIntervalStartSec] =
      [result.spawnIntervalStartSec, result.spawnIntervalMinSec];
  }
  return result;
}
