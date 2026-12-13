import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { captureSnapshots, writeSnapshot } from './snapshot-bf6.mjs';

const metrics = ['killDeath', 'hoursPlayed', 'matchesPlayed', 'accuracy', 'shotsFired'];
const counter = value => {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = value => dayFormat.format(new Date(value));
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' });

function historyTimestamp(capturedAt) {
  const date = new Date(capturedAt);
  if (Number(hourFormat.format(date)) >= 6) return date.toISOString();
  const previous = new Date(`${day(date)}T12:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString();
}
const actualTime = reading => Date.parse(reading.capturedAt ?? reading.savedAt);

export function normalizeReading(player) {
  const number = value => {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  const response = player.response;
  const killDeath = number(response.infantryKillDeath);
  if (!Number.isFinite(Date.parse(player.capturedAt)) || killDeath === null) throw new Error('Invalid reading');
  const seconds = number(response.secondsPlayed);
  const accuracy = number(typeof response.accuracy === 'string' ? response.accuracy.trim().replace(/\s*%$/, '').replace(',', '.') : response.accuracy);
  const values = {
    killDeath, hoursPlayed: seconds === null ? null : seconds / 3600,
    matchesPlayed: number(response.gameModeGroups?.find(group => group.gamemodeName === 'All')?.matches),
    accuracy: accuracy !== null && accuracy <= 100 ? accuracy : null,
    shotsFired: number(response.weaponGroups?.find(group => group.id === 'wp_temp')?.shotsFired),
    // BF6 infantryKillDeath is human kills / deaths, not total kills / deaths.
    kills: counter(response.dividedKills?.human), deaths: counter(response.deaths),
    revives: counter(response.gameModeGroups?.find(group => group.gamemodeName === 'All')?.revives)
  };
  if (killDeath === 0 && !(values.hoursPlayed > 0) && !(values.matchesPlayed > 0)) throw new Error('Empty reading');
  const capturedAt = new Date(player.capturedAt).toISOString();
  const savedAt = historyTimestamp(capturedAt);
  return { savedAt, ...(savedAt !== capturedAt ? { capturedAt } : {}), values };
}

export function validateReading(reading) {
  if (!reading || reading.source === 'demo' || typeof reading.savedAt !== 'string' || !Number.isFinite(Date.parse(reading.savedAt))) throw new Error('Invalid history date');
  if (reading.capturedAt !== undefined && (typeof reading.capturedAt !== 'string' || !Number.isFinite(Date.parse(reading.capturedAt)) || historyTimestamp(reading.capturedAt) !== new Date(reading.savedAt).toISOString())) throw new Error('Invalid capture date');
  if (!reading.values || metrics.some(key => reading.values[key] !== null && (typeof reading.values[key] !== 'number' || !Number.isFinite(reading.values[key]) || reading.values[key] < 0))) throw new Error('Invalid history metrics');
  if (reading.values.killDeath === null || (reading.values.accuracy !== null && reading.values.accuracy > 100)) throw new Error('Invalid K/D or accuracy');
  const values = Object.fromEntries(metrics.map(key => [key, reading.values[key]]));
  for (const key of ['kills', 'deaths', 'revives']) if (Object.hasOwn(reading.values, key)) {
    if (reading.values[key] !== null && counter(reading.values[key]) !== reading.values[key]) throw new Error('Invalid history counter');
    values[key] = reading.values[key];
  }
  return { savedAt: new Date(reading.savedAt).toISOString(), ...(reading.capturedAt !== undefined ? { capturedAt: new Date(reading.capturedAt).toISOString() } : {}), ...(['tracker.gg (manuell)', 'unverändert (manuell)'].includes(reading.source) ? { source: reading.source } : {}), values };
}

/** Retain the latest actual reading per player and Berlin calendar day. */
export function mergeHistory(history, snapshot, now = new Date()) {
  if (history?.version !== 2 || !history.players || typeof history.players !== 'object' || Array.isArray(history.players)) throw new Error('Invalid history file');
  if (!snapshot?.players || typeof snapshot.players !== 'object' || Array.isArray(snapshot.players)) throw new Error('Invalid snapshot');
  const players = Object.create(null);
  const names = new Set([...Object.keys(history.players), ...Object.keys(snapshot.players)]);
  for (const name of names) {
    const previous = history.players[name] ?? [];
    if (!Array.isArray(previous)) throw new Error('Invalid player history');
    const readings = previous.map(validateReading);
    if (Object.hasOwn(snapshot.players, name)) readings.push(normalizeReading(snapshot.players[name]));
    const days = new Map();
    for (const reading of readings.sort((a, b) => actualTime(a) - actualTime(b))) {
      if (actualTime(reading) > now.getTime()) throw new Error('Future history reading');
      days.set(day(reading.savedAt), reading);
    }
    players[name] = [...days.values()].sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt));
  }
  return { version: 2, generatedAt: now.toISOString(), players };
}

async function main() {
  const destination = new URL('../public/data/bf6-stats-history.json', import.meta.url);
  // Fail on missing/corrupt history instead of discarding existing days.
  const history = JSON.parse(await readFile(destination, 'utf8'));
  const snapshotPath = process.argv[2] === '--merge-snapshot' ? process.argv[3] : null;
  if (process.argv.length > 2 && !snapshotPath) throw new Error('Usage: file-history.mjs [--merge-snapshot path]');
  const captured = snapshotPath ? JSON.parse(await readFile(snapshotPath, 'utf8')) : await captureSnapshots();
  const snapshot = mergeSnapshots(JSON.parse(await readFile(new URL('../public/data/bf6-stats-snapshot.json', import.meta.url), 'utf8')), captured);
  const next = mergeHistory(history, captured);
  if (!snapshotPath && process.env.BF6_CAPTURE_PATH) await writeFile(process.env.BF6_CAPTURE_PATH, JSON.stringify(captured) + '\n');
  await writeSnapshot(snapshot);
  const temporary = new URL(destination.href + '.tmp');
  await writeFile(temporary, JSON.stringify(next) + '\n');
  await rename(temporary, destination);
  console.log('Saved shared daily history to public/data/bf6-stats-history.json');
}

/** An older concurrent capture must never replace a newer fallback response. */
export function mergeSnapshots(previous, captured) {
  const players = Object.create(null);
  for (const snapshot of [previous, captured]) {
    if (!snapshot?.players || typeof snapshot.players !== 'object' || Array.isArray(snapshot.players)) throw new Error('Invalid snapshot');
    for (const [name, player] of Object.entries(snapshot.players)) {
      normalizeReading(player);
      if (!players[name] || Date.parse(player.capturedAt) > Date.parse(players[name].capturedAt)) players[name] = player;
    }
  }
  return { players };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => { console.error('History capture failed:', error.message); process.exitCode = 1; });
}
