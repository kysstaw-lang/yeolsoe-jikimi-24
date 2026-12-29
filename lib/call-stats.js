'use strict';

/**
 * Buckets call-button click timestamps for the admin dashboard.
 * Korea has no DST, so KST (Asia/Seoul) is a fixed UTC+9 offset - no need for Intl timezone lookups.
 */
const KST_OFFSET = 9 * 60 * 60 * 1000;
const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

function kstParts(ts) {
  const d = new Date(ts + KST_OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, day: d.getUTCDate(), dow: d.getUTCDay() };
}
function dayKey(ts) {
  const p = kstParts(ts);
  return `${p.y}-${pad(p.m)}-${pad(p.day)}`;
}
function monthKey(ts) {
  const p = kstParts(ts);
  return `${p.y}-${pad(p.m)}`;
}
/** Epoch ms of KST midnight for the calendar day that `ts` (an instant) falls on. */
function kstMidnight(ts) {
  const p = kstParts(ts);
  return Date.UTC(p.y, p.m - 1, p.day) - KST_OFFSET;
}

/** `timestamps`: array of epoch-ms. Counts are "so far in the current period", all in KST. */
function buildCallStats(timestamps, now) {
  now = now || Date.now();
  const nowP = kstParts(now);
  const todayKey = dayKey(now);
  const thisMonthKey = monthKey(now);
  const mondayOffsetDays = (nowP.dow + 6) % 7; // Sun=0 -> 6 days back, Mon=1 -> 0, ...
  const weekStart = kstMidnight(now - mondayOffsetDays * DAY_MS);

  let today = 0, week = 0, month = 0, year = 0;
  const byDay = new Map();
  const byMonth = new Map();

  for (const ts of timestamps) {
    const dk = dayKey(ts);
    byDay.set(dk, (byDay.get(dk) || 0) + 1);
    byMonth.set(monthKey(ts), (byMonth.get(monthKey(ts)) || 0) + 1);
    if (dk === todayKey) today++;
    if (ts >= weekStart) week++;
    if (dk.slice(0, 7) === thisMonthKey) month++;
    if (kstParts(ts).y === nowP.y) year++;
  }

  const last14 = [];
  for (let i = 13; i >= 0; i--) {
    const key = dayKey(now - i * DAY_MS);
    last14.push({ date: key, count: byDay.get(key) || 0 });
  }
  const months = [];
  for (let i = 1; i <= nowP.m; i++) {
    const key = `${nowP.y}-${pad(i)}`;
    months.push({ month: key, count: byMonth.get(key) || 0 });
  }

  return { today, week, month, year, total: timestamps.length, last14, months };
}

/** `sources`: array of per-click source labels ('' for unknown/direct). Sorted by count, most first. */
function bySourceBreakdown(sources) {
  const counts = new Map();
  for (const s of sources) {
    const key = s || '직접 방문/알 수 없음';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts, ([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count);
}

module.exports = { buildCallStats, bySourceBreakdown };
