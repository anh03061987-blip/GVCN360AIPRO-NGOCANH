import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeParticipationConfig,
  resolveWeeklyParticipationConfig,
  calculateParticipationScore,
  createDefaultFlexibleEmulationConfig,
} from '../src/utils/flexibleEmulation';

test('1. Disabled participation config returns zero points and neutral label', () => {
  const config = normalizeParticipationConfig({ enabled: false, pointsPerTurn: 2 });
  const res = calculateParticipationScore(5, config);
  assert.equal(res.bonusPoints, 0);
  assert.equal(res.penaltyPoints, 0);
  assert.equal(res.netPoints, 0);
});

test('2. Unlimited turns mode without minimum', () => {
  const config = normalizeParticipationConfig({
    enabled: true,
    pointsPerTurn: 2,
    maxTurnsMode: 'unlimited',
    minTurnsPerWeek: 0,
    shortfallPenaltyMode: 'none',
  });
  const res = calculateParticipationScore(4, config);
  assert.equal(res.actualTurns, 4);
  assert.equal(res.countedTurns, 4);
  assert.equal(res.bonusPoints, 8);
  assert.equal(res.penaltyPoints, 0);
  assert.equal(res.netPoints, 8);
});

test('3. Capped turns mode respects maxTurnsPerWeek', () => {
  const config = normalizeParticipationConfig({
    enabled: true,
    pointsPerTurn: 3,
    maxTurnsMode: 'capped',
    maxTurnsPerWeek: 3,
    minTurnsPerWeek: 0,
    shortfallPenaltyMode: 'none',
  });
  const res = calculateParticipationScore(6, config);
  assert.equal(res.actualTurns, 6);
  assert.equal(res.countedTurns, 3);
  assert.equal(res.bonusPoints, 9);
  assert.equal(res.netPoints, 9);
});

test('4. Shortfall penalty modes: none, fixed, per_missing_turn', () => {
  const base = { enabled: true, pointsPerTurn: 2, maxTurnsMode: 'unlimited' as const, minTurnsPerWeek: 3 };

  // Mode: none
  const rNone = calculateParticipationScore(1, normalizeParticipationConfig({ ...base, shortfallPenaltyMode: 'none' }));
  assert.equal(rNone.penaltyPoints, 0);
  assert.equal(rNone.netPoints, 2);

  // Mode: fixed
  const rFixed = calculateParticipationScore(1, normalizeParticipationConfig({ ...base, shortfallPenaltyMode: 'fixed', shortfallPenaltyPoints: 3 }));
  assert.equal(rFixed.missingTurns, 2);
  assert.equal(rFixed.penaltyPoints, 3);
  assert.equal(rFixed.bonusPoints, 2);
  assert.equal(rFixed.netPoints, -1);

  // Mode: per_missing_turn
  const rPer = calculateParticipationScore(1, normalizeParticipationConfig({ ...base, shortfallPenaltyMode: 'per_missing_turn', shortfallPenaltyPoints: 1.5 }));
  assert.equal(rPer.missingTurns, 2);
  assert.equal(rPer.penaltyPoints, 3); // 2 missing * 1.5
  assert.equal(rPer.bonusPoints, 2);
  assert.equal(rPer.netPoints, -1);
});

test('5. Weekly overrides (weekOverrides) without mutating semester default', () => {
  const classConfig = createDefaultFlexibleEmulationConfig({
    speakingPoints: 5,
    participationConfig: {
      enabled: true,
      pointsPerTurn: 2,
      maxTurnsMode: 'unlimited',
      minTurnsPerWeek: 0,
      shortfallPenaltyMode: 'none',
      shortfallPenaltyPoints: 1,
      scopeMode: 'weekly_custom',
      weekOverrides: {
        week_10: { pointsPerTurn: 10, minTurnsPerWeek: 1, shortfallPenaltyMode: 'fixed', shortfallPenaltyPoints: 2 },
      },
    },
  });

  const week2Config = resolveWeeklyParticipationConfig(classConfig, 2);
  assert.equal(week2Config.pointsPerTurn, 2);
  assert.equal(week2Config.minTurnsPerWeek, 0);

  const week10Config = resolveWeeklyParticipationConfig(classConfig, 10);
  assert.equal(week10Config.pointsPerTurn, 10);
  assert.equal(week10Config.minTurnsPerWeek, 1);
  assert.equal(week10Config.shortfallPenaltyMode, 'fixed');
  assert.equal(week10Config.shortfallPenaltyPoints, 2);
});

test('6. Backward compatibility when missing participationConfig', () => {
  const legacyConfig = createDefaultFlexibleEmulationConfig({ speakingPoints: 4 });
  (legacyConfig as any).participationConfig = undefined;
  const resolved = resolveWeeklyParticipationConfig(legacyConfig, 1);
  assert.equal(resolved.enabled, true);
  assert.equal(resolved.pointsPerTurn, 4);
  const score = calculateParticipationScore(3, resolved);
  assert.equal(score.bonusPoints, 12);
});
