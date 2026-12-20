import { Component, effect, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, distinctUntilChanged, map, of, startWith, Subject, switchMap, tap } from 'rxjs';
import { Bf6StatsService, type Bf6Stats } from '../services/bf6-stats.service';
import { compareDailyStats, getDailyStatsHistory, HISTORY_METRICS, type HistoryMetric, type StatsSnapshot } from '../services/bf6-stats-history';
import { KdHistoryComponent } from './kd-history.component';
import { liveKdTrend } from './kd-history-chart';
import { KdTrendComponent } from './kd-trend.component';

type StatChange = { text: string; direction: 'positive' | 'negative' };
type FocusChange = { text: string; direction: 'positive' | 'negative' | 'neutral' };
type StatsState = { status: 'private' } | { status: 'loading' } | { status: 'error' } | { status: 'ready'; trend: 'up' | 'down' | null; killDeath: string; kills: string; accuracy: string; rank: string; rankName: string | null; hours: string; matches: string; revivesPerMatch: string; shots: string; capturedAt?: string; liveSnapshot?: StatsSnapshot; changes: Record<HistoryMetric, StatChange | null>; comparisonNote: string | null; focusChanges: Record<'killDeath' | 'hoursPlayed' | 'matchesPlayed', FocusChange | null>; focusComparisonNote: string | null; weapons: { weaponName: string; kills: string; image: string | null }[] };

export interface PlayerProfile {
  id: string;
  name: string;
  description: string;
  image: string;
  imageAlt: string;
  privateProfile?: boolean;
  inactive?: boolean;
  onBreak?: boolean;
}

@Component({
  selector: 'app-profile-card',
  standalone: true,
  imports: [KdHistoryComponent, KdTrendComponent],
  templateUrl: './profile-card.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './profile-card.component.css'
})
export class ProfileCardComponent {
  readonly player = input.required<PlayerProfile>();
  readonly focusMode = input(false);
  readonly statsLoaded = output<{ playerId: string; stats: Bf6Stats }>();
  readonly kdHistory = signal<StatsSnapshot[] | null>(null);
  private readonly statsService = inject(Bf6StatsService);
  private readonly reload = new Subject<void>();
  private readonly formatter = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  constructor() {
    effect(() => { this.player(); this.kdHistory.set(null); });
  }

  openKdHistory(): void {
    const snapshots = getDailyStatsHistory(this.player().name);
    const state = this.stats();
    if (state.status === 'ready' && state.liveSnapshot) {
      const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(state.liveSnapshot.savedAt));
      const existing = snapshots.findIndex(snapshot => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(snapshot.savedAt)) === day);
      if (existing >= 0) snapshots.splice(existing, 1);
      snapshots.push(state.liveSnapshot);
    }
    this.kdHistory.set(snapshots);
  }

  readonly stats = toSignal(combineLatest([
    toObservable(this.player).pipe(distinctUntilChanged((a, b) => a.name === b.name && a.id === b.id && a.privateProfile === b.privateProfile)),
    this.reload.pipe(startWith(undefined))
  ]).pipe(
    switchMap(([player]) => player.privateProfile ? of<StatsState>({ status: 'private' }) : this.statsService.getStats(player.name, player.id).pipe(
      tap(stats => this.statsLoaded.emit({ playerId: player.id, stats })),
    map((stats): StatsState => ({ status: 'ready', trend: liveKdTrend(getDailyStatsHistory(player.name), stats), killDeath: this.formatter.format(stats.killDeath), kills: this.formatValue(stats.kills), accuracy: stats.accuracy === null ? '—' : this.formatValue(stats.accuracy, 1) + ' %', rank: this.formatValue(stats.rank), rankName: stats.rankName, hours: this.formatValue(stats.hoursPlayed, 1), matches: this.formatValue(stats.matchesPlayed), revivesPerMatch: stats.revivesPerMatch === null ? '—' : this.formatter.format(stats.revivesPerMatch), shots: this.formatValue(stats.shotsFired), capturedAt: stats.capturedAt ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(stats.capturedAt)) : undefined, liveSnapshot: stats.capturedAt || stats.kills === null || stats.deaths === null ? undefined : { savedAt: new Date().toISOString(), values: { killDeath: stats.killDeath, hoursPlayed: stats.hoursPlayed, matchesPlayed: stats.matchesPlayed, accuracy: stats.accuracy, shotsFired: stats.shotsFired, kills: stats.kills, deaths: stats.deaths } }, ...this.compareStats(player.name, stats), weapons: stats.weapons.map(weapon => ({ weaponName: weapon.weaponName, kills: this.formatValue(weapon.kills), image: weapon.image })) })),
      catchError(() => of<StatsState>({ status: 'error' })),
      startWith<StatsState>({ status: 'loading' })
    ))
  ), { initialValue: { status: 'loading' } as StatsState });

  private compareStats(name: string, stats: Bf6Stats): { changes: Record<HistoryMetric, StatChange | null>; comparisonNote: string | null; focusChanges: Record<'killDeath' | 'hoursPlayed' | 'matchesPlayed', FocusChange | null>; focusComparisonNote: string | null } {
    const comparison = compareDailyStats(name, stats);
    const changes = Object.fromEntries(HISTORY_METRICS.map(key => {
      const current = stats[key];
      const previous = comparison?.baseline?.values[key];
      if (current === null || previous === null || previous === undefined) return [key, null];
      const digits = key === 'killDeath' ? 2 : key === 'accuracy' || key === 'hoursPlayed' ? 1 : 0;
      // Round at the displayed precision so tiny fluctuations do not show as +0.
      const difference = Number((current - previous).toFixed(digits));
      if (difference === 0) return [key, null];
      const text = `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${this.formatValue(Math.abs(difference), digits)}${key === 'accuracy' ? ' PP' : ''}`;
      return [key, { text, direction: difference > 0 ? 'positive' : 'negative' }];
    })) as Record<HistoryMetric, StatChange | null>;
    const date = comparison ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(comparison.baseline?.savedAt ?? comparison.savedAt)) : null;
    const focusKeys = ['killDeath', 'hoursPlayed', 'matchesPlayed'] as const;
    const focusChanges = Object.fromEntries(focusKeys.map(key => {
      const current = stats[key];
      const previous = comparison?.baseline?.values[key];
      if (current === null || previous === null || previous === undefined) return [key, null];
      return [key, changes[key]];
    })) as Record<typeof focusKeys[number], FocusChange | null>;
    return { changes, focusChanges, focusComparisonNote: comparison?.baseline ? `Vergleich zum gespeicherten Stand vom ${date} Uhr (Berlin).` : null, comparisonNote: comparison?.baseline && Object.values(changes).some(change => change !== null)
      ? `Änderung zum gespeicherten BF6-Stand vom ${date} Uhr (Berlin). Ein Stand pro Tag aus der gemeinsamen Historie. PP = Prozentpunkte.`
      : null };
  }

  private formatValue(value: number | null, digits = 0): string {
    return value === null ? '—' : new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(value);
  }

  retryStats(): void {
    this.statsService.invalidateCache(this.player().name, this.player().id);
    this.reload.next();
  }
}

