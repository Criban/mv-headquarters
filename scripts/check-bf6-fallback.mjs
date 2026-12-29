import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import ts from 'typescript';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = await mkdtemp(path.join(root, 'scripts', '.bf6-check-'));
const files = ['accuracy', 'weapon-stats', 'bf6-stats-history', 'bf6-stats.service', 'history-totals', 'battlefield-history'];
try {
  for (const file of files) {
    const source = await readFile(path.join(root, file === 'history-totals' || file === 'battlefield-history' ? 'src/app/data' : 'src/app/services', `${file}.ts`), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, experimentalDecorators: true } }).outputText;
    await writeFile(path.join(temporary, `${file}.mjs`), compiled.replace(/from '\.\/(accuracy|weapon-stats|bf6-stats-history)'/g, "from './$1.mjs'"));
  }
  const { Bf6StatsService } = await import(pathToFileURL(path.join(temporary, 'bf6-stats.service.mjs')));
  const snapshot = JSON.parse(await readFile(path.join(root, 'public/data/bf6-stats-snapshot.json'), 'utf8'));
  const name = 'MV-8lackh4wk';
  for (const missing of [false, true]) {
    const scheduler = new TestScheduler(assert.deepEqual);
    scheduler.run(({ cold }) => {
      const http = { get(url) {
        if (url.endsWith('history.json')) return of({ version: 2, players: {} });
        if (url.endsWith('snapshot.json')) return missing ? throwError(() => new Error('Missing snapshot')) : of(snapshot);
        if (url.includes('/profile/')) return of(snapshot.players[name].profile);
        return cold('6000ms (a|)', { a: { infantryKillDeath: 3 } });
      } };
      const injector = Injector.create({ providers: [{ provide: HttpClient, useValue: http }] });
      const service = runInInjectionContext(injector, () => new Bf6StatsService());
      const events = [];
      service.getStats(name).subscribe(stats => events.push([scheduler.now(), stats.capturedAt ?? stats.killDeath]));
      scheduler.flush();
      assert.deepEqual(events, missing ? [[6000, 3]] : [[5000, snapshot.players[name].capturedAt], [6000, 3]]);
    });
  }
  const parser = runInInjectionContext(Injector.create({ providers: [{ provide: HttpClient, useValue: {} }] }), () => new Bf6StatsService());
  const parseMatches = gameModeGroups => parser.parseStats({ infantryKillDeath: 2, matchesPlayed: 999, gameModes: [{ matches: 888 }], maps: [{ wins: 258, losses: 196 }], gameModeGroups }, {}).matchesPlayed;
  assert.equal(parseMatches([{ gamemodeName: 'Conquest', matches: 123 }, { gamemodeName: 'All', matches: 576 }]), 576);
  assert.equal(parseMatches([{ gamemodeName: 'All', matches: '576' }]), 576);
  assert.equal(parseMatches([{ gamemodeName: 'All', matches: 0 }]), 0);
  assert.equal(parseMatches([]), null);
  assert.equal(parseMatches(undefined), null);
  assert.equal(parseMatches([{ gamemodeName: 'Conquest', matches: 123 }]), null);
  assert.equal(parseMatches([{ gamemodeName: 'All', matches: -1 }]), null);
  assert.equal(parseMatches([{ gamemodeName: 'All' }]), null);
  console.log('PASS matches from All gameModeGroups entry, zero and missing/invalid counts');
  const parseRevivesPerMatch = gameModeGroups => parser.parseStats({ infantryKillDeath: 2, gameModeGroups }, {}).revivesPerMatch;
  assert.equal(parseRevivesPerMatch([{ gamemodeName: 'All', matches: 10, revives: 25 }]), 2.5);
  assert.equal(parseRevivesPerMatch([{ gamemodeName: 'All', matches: 10, revives: 0 }]), 0);
  for (const group of [{ matches: 0, revives: 5 }, { matches: 10 }, { matches: 10, revives: -1 }, { matches: 1.5, revives: 5 }, { matches: 10, revives: 1.5 }]) {
    assert.equal(parseRevivesPerMatch([{ gamemodeName: 'All', ...group }]), null);
  }
  assert.equal(parseRevivesPerMatch([{ gamemodeName: 'Multiplayer', matches: 10, revives: 25 }]), null);
  const parseShots = weaponGroups => parser.parseStats({ infantryKillDeath: 2, shotsFired: 999, weaponGroups }, {}).shotsFired;
  assert.equal(parseShots([{ id: 'wp_other', shotsFired: 123 }, { id: 'wp_temp', shotsFired: 236067 }]), 236067);
  assert.equal(parseShots([{ id: 'wp_temp', shotsFired: '236067' }]), 236067);
  assert.equal(parseShots([{ id: 'wp_temp', shotsFired: 0 }]), 0);
  assert.equal(parseShots(undefined), null);
  assert.equal(parseShots([]), null);
  assert.equal(parseShots([{ id: 'wp_other', shotsFired: 123 }]), null);
  assert.equal(parseShots([{ id: 'wp_temp', shotsFired: -1 }]), null);
  assert.equal(parseShots([{ id: 'wp_temp' }]), null);
  console.log('PASS shots from wp_temp weapon group, zero and missing/invalid counts');
  assert.throws(() => parser.parseStats({ infantryKillDeath: 0 }, {}), /K\/D/);
  assert.throws(() => parser.parseStats({ infantryKillDeath: 0, kills: 0, deaths: 0, secondsPlayed: 0 }, {}), /K\/D/);
  assert.throws(() => parser.parseStats({ infantryKillDeath: 0, deaths: 100 }, { playerProfiles: [{ stats: [{ name: 'human_kills_total', value: 200 }] }] }), /K\/D/);
  assert.equal(parser.parseStats({ infantryKillDeath: 0, kills: 0, deaths: 10, secondsPlayed: 600 }, {}).killDeath, 0, 'A genuine zero K/D remains valid');
  for (const mode of ['live', 'stats-error', 'profile-error', 'invalid-kd', 'empty-zero', 'missing-snapshot']) {
    const calls = [];
    const http = { get(url) {
      calls.push(url);
      if (url === 'data/bf6-stats-history.json') return of({ version: 2, players: {} });
      if (url.startsWith('data/')) return mode === 'missing-snapshot' ? throwError(() => new Error('Missing snapshot')) : of(snapshot);
      if ((mode === 'stats-error' || mode === 'missing-snapshot') && url.includes('/stats/')) return throwError(() => new Error('API failure'));
      if (mode === 'profile-error' && url.includes('/profile/')) return throwError(() => new Error('Profile failure'));
      if (url.includes('/profile/')) return of(snapshot.players[name].profile);
      return of(mode === 'invalid-kd' ? { infantryKillDeath: null } : mode === 'empty-zero' ? { infantryKillDeath: 0, deaths: 0, secondsPlayed: 0 } : snapshot.players[name].response);
    } };
    const injector = Injector.create({ providers: [{ provide: HttpClient, useValue: http }] });
    const service = runInInjectionContext(injector, () => new Bf6StatsService());
    if (mode === 'missing-snapshot') {
      await assert.rejects(firstValueFrom(service.getStats(name)), /Missing snapshot/);
    } else {
      const result = await firstValueFrom(service.getStats(name));
      assert.equal(result.killDeath, Number(snapshot.players[name].response.infantryKillDeath));
      assert.equal(result.shotsFired, Number(snapshot.players[name].response.weaponGroups.find(group => group.id === 'wp_temp').shotsFired));
      assert.equal(result.matchesPlayed, Number(snapshot.players[name].response.gameModeGroups.find(group => group.gamemodeName === 'All').matches));
      const all = snapshot.players[name].response.gameModeGroups.find(group => group.gamemodeName === 'All');
      assert.equal(result.revivesPerMatch, all.revives / all.matches);
      assert.ok(Number.isFinite(result.shotsFired));
      assert.ok(result.weapons.length > 0);
      assert.equal(result.capturedAt, mode === 'live' ? undefined : snapshot.players[name].capturedAt);
      assert.equal(calls.includes('data/bf6-stats-snapshot.json'), mode !== 'live');
      const firstCallCount = calls.filter(url => url !== 'data/bf6-stats-history.json').length;
      await firstValueFrom(service.getStats(name));
      assert.equal(calls.filter(url => url !== 'data/bf6-stats-history.json').length, mode === 'live' ? firstCallCount : firstCallCount * 2,
        'Only successful API responses should be cached');
      if (mode === 'live') {
        service.invalidateCache(name);
        await firstValueFrom(service.getStats(name));
        assert.equal(calls.filter(url => url !== 'data/bf6-stats-history.json').length, firstCallCount * 2, 'Reload must bypass cached stats');
        const realNow = Date.now;
        try {
          Date.now = () => realNow() + 5 * 60 * 1000 + 1;
          await firstValueFrom(service.getStats(name));
          assert.equal(calls.filter(url => url !== 'data/bf6-stats-history.json').length, firstCallCount * 3, 'Expired stats must be fetched again');
        } finally {
          Date.now = realNow;
        }
      }
    }
    console.log(`PASS ${mode}`);
  }
  for (const mode of ['name-success', 'name-error', 'invalid-kd', 'empty-zero', 'profile-error', 'both-error', 'unknown-id']) {
    const calls = [];
    const playerName = 'MV-Criban';
    const playerId = mode === 'unknown-id' ? 'unknown' : '353727533';
    const http = { get(url, options) {
      if (url === 'data/bf6-stats-history.json') return of({ version: 2, players: {} });
      if (url.startsWith('data/')) { calls.push({ snapshot: true }); return of(snapshot); }
      const params = options.params;
      calls.push({ url, name: params.get('name'), playerid: params.get('playerid') });
      const byId = params.has('playerid');
      if (mode === 'both-error' || mode === 'unknown-id' || (!byId && mode === 'name-error')) return throwError(() => new Error('Player not found'));
      if (!byId && mode === 'profile-error' && url.includes('/profile/')) return throwError(() => new Error('Profile not found'));
      if (url.includes('/profile/')) return of(snapshot.players[playerName].profile);
      return of(!byId && mode === 'invalid-kd' ? { infantryKillDeath: null } : !byId && mode === 'empty-zero' ? { infantryKillDeath: 0, deaths: 0, secondsPlayed: 0 } : snapshot.players[playerName].response);
    } };
    const service = runInInjectionContext(Injector.create({ providers: [{ provide: HttpClient, useValue: http }] }), () => new Bf6StatsService());
    const result = await firstValueFrom(service.getStats(playerName, playerId));
    const usesSnapshot = mode === 'both-error' || mode === 'unknown-id';
    assert.equal(result.capturedAt, usesSnapshot ? snapshot.players[playerName].capturedAt : undefined);
    const idCalls = calls.filter(call => call.playerid);
    assert.equal(idCalls.length, mode === 'name-success' || mode === 'unknown-id' ? 0 : mode === 'both-error' ? 4 : 2);
    for (const call of idCalls) {
      assert.equal(call.playerid, '353727533');
      assert.equal(call.name, null, 'ID lookup must omit name');
    }
    assert.equal(calls.some(call => call.snapshot), usesSnapshot);
    if (!usesSnapshot) {
      const count = calls.length;
      await firstValueFrom(service.getStats(playerName, playerId));
      assert.equal(calls.filter(url => url !== 'data/bf6-stats-history.json').length, count, 'Successful ID fallback must be cached');
      service.invalidateCache(playerName, playerId);
      await firstValueFrom(service.getStats(playerName, playerId));
      assert.equal(calls.filter(url => url !== 'data/bf6-stats-history.json').length, count * 2);
    }
    console.log(`PASS playerid fallback ${mode}`);
  }
  for (const mode of ['pc-name', 'pc-id', 'ea-name', 'ea-id', 'both-fail']) {
    const attempts = [];
    const http = { get(url, options) {
      if (url === 'data/bf6-stats-history.json') return of({ version: 2, players: {} });
      if (url.startsWith('data/')) return of(snapshot);
      const params = options.params;
      const platform = params.get('platform');
      const byId = params.has('playerid');
      attempts.push({ platform, byId });
      if (mode === 'both-fail' || (platform === 'pc' && mode.startsWith('ea-')) || (mode === `${platform}-id` && !byId)) return throwError(() => new Error('API failure'));
      return of(url.includes('/profile/') ? snapshot.players[name].profile : snapshot.players[name].response);
    } };
    const service = runInInjectionContext(Injector.create({ providers: [{ provide: HttpClient, useValue: http }] }), () => new Bf6StatsService());
    const result = await firstValueFrom(service.getStats(name, '1811857213'));
    assert.equal(!!result.capturedAt, mode === 'both-fail');
    assert.ok(attempts.some(call => call.platform === 'pc'));
    assert.ok(attempts.slice(0, 2).every(call => call.platform === 'pc'));
    assert.equal(attempts.some(call => call.platform === 'ea'), mode.startsWith('ea-') || mode === 'both-fail');
    if (mode.endsWith('-id')) assert.ok(attempts.some(call => call.platform === mode.slice(0, 2) && call.byId));
  }
  console.log('PASS pc first, ea fallback, player ID retry and stored fallback');
  const { captureSnapshots } = await import('./snapshot-bf6.mjs');
  const originalFetch = globalThis.fetch;
  const platforms = [];
  try {
    globalThis.fetch = async url => {
      const parsed = new URL(url);
      const platform = parsed.searchParams.get('platform');
      platforms.push(platform);
      if (platform === 'pc') return { ok: false, status: 503 };
      const player = snapshot.players[name];
      return { ok: true, json: async () => parsed.pathname.endsWith('/profile/') ? player.profile : player.response };
    };
    const captured = await captureSnapshots();
    assert.deepEqual(Object.keys(captured.players), ['MV-8lackh4wk', 'MV-Criban', 'MV-54bI44']);
    assert.ok(platforms.includes('ea') && platforms.includes('pc'));
    assert.equal(platforms[0], 'pc');
    globalThis.fetch = async url => {
      const parsed = new URL(url);
      if (parsed.searchParams.get('name') === 'MV-Criban' || parsed.searchParams.get('playerid') === '353727533') return { ok: false, status: 503 };
      const player = snapshot.players[name];
      return { ok: true, json: async () => parsed.pathname.endsWith('/profile/') ? player.profile : player.response };
    };
    const partial = await captureSnapshots();
    assert.deepEqual(Object.keys(partial.players), ['MV-8lackh4wk', 'MV-54bI44'], 'A failed player does not discard successful captures');
    const { mergeHistory, mergeSnapshots } = await import('./file-history.mjs');
    const history = JSON.parse(await readFile(path.join(root, 'public/data/bf6-stats-history.json'), 'utf8'));
    const merged = mergeHistory(history, partial);
    assert.deepEqual(merged.players['MV-Criban'], history.players['MV-Criban'], 'Failed player history stays unchanged');
    assert.deepEqual(mergeSnapshots(snapshot, partial).players['MV-Criban'], snapshot.players['MV-Criban'], 'Failed player fallback stays unchanged');
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(captureSnapshots(), /No player statistics/);
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log('PASS scheduled snapshot pc first and ea fallback');
  const { historyTotals } = await import(pathToFileURL(path.join(temporary, 'history-totals.mjs')));
  const { BATTLEFIELD_HISTORY } = await import(pathToFileURL(path.join(temporary, 'battlefield-history.mjs')));
  const bf6 = { hoursPlayed: 10.25, shotsFired: 2000, matchesPlayed: 12 };
  const totals = historyTotals(BATTLEFIELD_HISTORY['353727533'], bf6);
  assert.deepEqual(totals, { hours: { value: 749.8727777777779, partial: false }, shots: { value: 1339806, partial: false }, matches: { value: 1876, partial: false } });
  const hawkTotals = historyTotals(BATTLEFIELD_HISTORY['1811857213'], bf6);
  assert.deepEqual(hawkTotals, { hours: { value: 747.8958333333334, partial: false }, shots: { value: 1672500, partial: false }, matches: { value: 2254, partial: false } });
  assert.equal(historyTotals([{ game: 'Battlefield 6', stats: [], totals: bf6 }], bf6).shots.value, 2000);
  assert.deepEqual(historyTotals([], null).shots, { value: null, partial: true });
  assert.deepEqual(historyTotals([], { ...bf6, shotsFired: 0 }).shots, { value: 0, partial: false });
  assert.deepEqual(historyTotals(BATTLEFIELD_HISTORY['353727533'], { ...bf6, shotsFired: null }).shots, { value: 1337806, partial: true });
  console.log('PASS history totals, BF6 counted once, missing values and zero');
} finally {
  for (const file of files) await unlink(path.join(temporary, `${file}.mjs`)).catch(() => {});
  await rmdir(temporary);
}
