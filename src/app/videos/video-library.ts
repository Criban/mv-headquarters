import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import { SQUAD_VIDEOS, SquadVideo } from '../data/videos';

const SEEN_KEY = 'mv-seen-videos:v1';

@Injectable({ providedIn: 'root' })
export class VideoLibrary implements OnDestroy {
  private readonly today = signal(this.localDate());
  private midnightTimer?: ReturnType<typeof setTimeout>;
  readonly videos = [...SQUAD_VIDEOS].reverse();
  readonly available = computed(() => this.videos.filter(video => this.isAvailable(video)));
  private readonly seen = signal(this.loadSeen());
  readonly hasNew = computed(() => this.available().some(video => this.isNew(video)));

  constructor() {
    this.saveSeen();
    this.scheduleMidnightUpdate();
  }

  isAvailable(video: SquadVideo): boolean {
    return !video.publishDate || video.publishDate < this.today();
  }

  isNew(video: SquadVideo): boolean {
    return this.isAvailable(video) && !this.seen().has(video.id);
  }

  markSeen(video: SquadVideo): void {
    if (!this.isNew(video)) return;
    this.seen.update(ids => new Set(ids).add(video.id));
    this.saveSeen();
  }

  private loadSeen(): Set<string> {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
      if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return new Set(ids);
    } catch { /* Start with the latest release if storage is unavailable or invalid. */ }
    return new Set(this.available().slice(1).map(video => video.id));
  }

  private saveSeen(): void {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...this.seen()])); }
    catch { /* In-memory tracking still works. */ }
  }
  ngOnDestroy(): void {
    clearTimeout(this.midnightTimer);
  }

  private localDate(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private scheduleMidnightUpdate(): void {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    this.midnightTimer = setTimeout(() => {
      this.today.set(this.localDate());
      this.scheduleMidnightUpdate();
    }, midnight.getTime() - now.getTime());
  }
}
