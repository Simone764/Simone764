// Loads profile/data/github.json, or builds clearly-labelled sample data.
import { readFile } from 'node:fs/promises';
import { seeded } from './svg.mjs';

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

export async function loadData(file, username) {
  try {
    const raw = JSON.parse(await readFile(file, 'utf8'));
    return { ...normalise(raw), sample: false };
  } catch {
    return { ...sampleData(username), sample: true };
  }
}

function normalise(raw) {
  const days = raw.calendar.map((d) => ({
    date: d.date,
    count: d.count,
    level: typeof d.level === 'number' ? d.level : (LEVELS[d.level] ?? 0),
  }));
  return { ...raw, calendar: days, streaks: streaks(days) };
}

function sampleData(username) {
  const rnd = seeded('sample:' + username);
  const days = [];
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const busy = 0.45 + 0.35 * Math.sin(d.getTime() / 4.2e9);
    const count = rnd() < busy ? Math.floor(rnd() ** 2 * 14) + 1 : 0;
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  // A clear run so the streak card has something to light up.
  for (let i = 180; i < 206 && i < days.length; i++) days[i].count ||= 2 + Math.floor(rnd() * 5);
  const max = Math.max(...days.map((d) => d.count));
  days.forEach((d) => (d.level = d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4))));
  return {
    login: username,
    stats: { commits: 1287, pullRequests: 64, issues: 23, stars: 148, repos: 31, followers: 52 },
    languages: [
      { name: 'TypeScript', size: 412000 },
      { name: 'JavaScript', size: 238000 },
      { name: 'Python', size: 151000 },
      { name: 'HTML', size: 72000 },
      { name: 'CSS', size: 41000 },
      { name: 'Shell', size: 12000 },
    ],
    calendar: days,
    totalContributions: days.reduce((a, d) => a + d.count, 0),
    streaks: streaks(days),
  };
}

/** Current and longest streak, with their dates. */
export function streaks(days) {
  let longest = { length: 0, start: null, end: null };
  let run = 0, runStart = null;
  days.forEach((d) => {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.length) longest = { length: run, start: runStart, end: d.date };
    } else run = 0;
  });
  // Today isn't over yet: a streak still counts if it ended yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current = { length: 0, start: null, end: null };
  if (i >= 0 && days[i].count > 0) {
    const end = days[i].date;
    let n = 0;
    while (i >= 0 && days[i].count > 0) {
      n++;
      i--;
    }
    current = { length: n, start: days[i + 1].date, end };
  }
  return { current, longest };
}
