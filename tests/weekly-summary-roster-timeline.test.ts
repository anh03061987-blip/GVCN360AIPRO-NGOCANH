import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFlexibleWeekStandings,
  createDefaultFlexibleEmulationConfig,
} from '../src/utils/flexibleEmulation';
import type { StudentRecord, FlexibleEmulationRecord } from '../src/types/gvcn';

test('1. Bounding flags (allowExceedBase and allowNegative) work correctly', () => {
  const configCapped = createDefaultFlexibleEmulationConfig({
    basePoints: 100,
    allowExceedBase: false,
    allowNegative: false,
    participationConfig: {
      enabled: true,
      pointsPerTurn: 5,
      maxTurnsMode: 'unlimited',
      minTurnsPerWeek: 0,
      shortfallPenaltyMode: 'none',
      shortfallPenaltyPoints: 1,
      scopeMode: 'semester_default',
    },
  });

  const students: StudentRecord[] = [
    { id: 's1', code: 'c1', fullName: 'HS 1', gender: 'Nam', team: 1, rosterOrder: 1, role: 'Thành viên', meritPoints: 100 },
    { id: 's2', code: 'c2', fullName: 'HS 2', gender: 'Nam', team: 1, rosterOrder: 2, role: 'Thành viên', meritPoints: 100 },
  ];

  // HS 1 gets speaking bonus (+20đ) which would exceed base 100 if allowExceedBase is false -> capped at 100
  // HS 2 gets heavy violation (-120đ) which would become -20đ if allowNegative is true, but since allowNegative is false -> floored at 0
  const records: FlexibleEmulationRecord[] = [
    {
      id: 'r1',
      ownerUid: 'owner',
      workspaceId: 'ws',
      classId: 'ws',
      academicYearId: '2026-2027',
      studentId: 's1',
      studentCode: 'c1',
      studentName: 'HS 1',
      teamId: 1,
      weekId: 'week_1',
      weekNumber: 1,
      weekLabel: 'Tuần 1',
      eventDate: '2026-09-07',
      subjectOrPeriod: 'Tiết 1',
      eventType: 'speaking',
      originalContent: 'Phát biểu (4 lượt)',
      normalizedContent: 'phat bieu 4 luot',
      categoryId: 'speaking_bonus',
      categoryName: 'Phát biểu',
      severity: 'positive',
      quantity: 4,
      configuredPoint: 5,
      approvedPoint: 5,
      configVersion: 1,
      status: 'approved',
      classificationNote: '',
      idempotencyKey: 'k1',
      submittedBy: 'GV',
      submittedByUid: 'owner',
      submittedByRole: 'gvcn',
      submittedAtMs: Date.now(),
      approvedBy: 'GV',
      approvedByUid: 'owner',
      approvedAtMs: Date.now(),
      adjustmentReason: '',
      note: '',
      updatedAtMs: Date.now(),
    },
    {
      id: 'r2',
      ownerUid: 'owner',
      workspaceId: 'ws',
      classId: 'ws',
      academicYearId: '2026-2027',
      studentId: 's2',
      studentCode: 'c2',
      studentName: 'HS 2',
      teamId: 1,
      weekId: 'week_1',
      weekNumber: 1,
      weekLabel: 'Tuần 1',
      eventDate: '2026-09-07',
      subjectOrPeriod: 'Tiết 2',
      eventType: 'special_violation',
      originalContent: 'Vi phạm nặng',
      normalizedContent: 'vi phạm nặng',
      categoryId: 'sp_fighting',
      categoryName: 'Đánh nhau',
      severity: 'special',
      quantity: 1,
      configuredPoint: 120,
      approvedPoint: 120,
      configVersion: 1,
      status: 'approved',
      classificationNote: '',
      idempotencyKey: 'k2',
      submittedBy: 'GV',
      submittedByUid: 'owner',
      submittedByRole: 'gvcn',
      submittedAtMs: Date.now(),
      approvedBy: 'GV',
      approvedByUid: 'owner',
      approvedAtMs: Date.now(),
      adjustmentReason: '',
      note: '',
      updatedAtMs: Date.now(),
    },
  ];

  const standings = calculateFlexibleWeekStandings({
    weekNumber: 1,
    students,
    records,
    config: configCapped,
  });

  assert.equal(standings.studentSummaries['s1'].officialScore, 100); // capped at base
  assert.equal(standings.studentSummaries['s2'].officialScore, 0); // floored at 0
});

test('2. Team ranking and tie handling function correctly', () => {
  const config = createDefaultFlexibleEmulationConfig({
    basePoints: 100,
    rankingMode: 'average',
    participationConfig: { enabled: false, pointsPerTurn: 0, maxTurnsMode: 'unlimited', minTurnsPerWeek: 0, shortfallPenaltyMode: 'none', shortfallPenaltyPoints: 0, scopeMode: 'semester_default' },
  });

  const students: StudentRecord[] = [
    { id: 's1', code: 'c1', fullName: 'A', gender: 'Nam', team: 1, rosterOrder: 1, role: 'Thành viên', meritPoints: 100 },
    { id: 's2', code: 'c2', fullName: 'B', gender: 'Nam', team: 2, rosterOrder: 1, role: 'Thành viên', meritPoints: 100 },
  ];

  const standings = calculateFlexibleWeekStandings({
    weekNumber: 1,
    students,
    records: [],
    config,
  });

  assert.equal(standings.teamStats.length, 4);
  const t1 = standings.teamStats.find(t => t.teamId === 1);
  const t2 = standings.teamStats.find(t => t.teamId === 2);
  assert.ok(t1);
  assert.ok(t2);
  assert.equal(t1.averageOfficialScore, 100);
  assert.equal(t2.averageOfficialScore, 100);
  assert.equal(t1.rank, 1);
  assert.equal(t2.rank, 1);
  assert.equal(t1.isTied, true);
  assert.equal(t2.isTied, true);
});
