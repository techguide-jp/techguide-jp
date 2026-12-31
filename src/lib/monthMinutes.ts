export const jstMonthRangeUtc = (month: string): { start: Date; end: Date } => {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error("Invalid month format");
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1, -9, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex + 1, 1, -9, 0, 0));
  return { start, end };
};

export const minutesBetween = (startedAt: Date, endedAt: Date): number => {
  return Math.max(
    0,
    Math.round((endedAt.getTime() - startedAt.getTime()) / 60000),
  );
};

export const minutesOverlappingRange = (
  startedAt: Date,
  endedAt: Date,
  range: { start: Date; end: Date },
): number => {
  const overlapStart = Math.max(startedAt.getTime(), range.start.getTime());
  const overlapEnd = Math.min(endedAt.getTime(), range.end.getTime());
  if (overlapEnd <= overlapStart) return 0;
  return Math.round((overlapEnd - overlapStart) / 60000);
};
