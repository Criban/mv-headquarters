import { WrappedComponent, WRAPPED_ROUTE } from './wrapped/wrapped.component';
import { afterNextRender, Component, computed, DestroyRef, HostListener, inject, Injector, signal, ChangeDetectionStrategy } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';
import { ProfileCardComponent, type PlayerProfile } from './profile-card/profile-card.component';
import { Bf6StatsService, type Bf6Stats } from './services/bf6-stats.service';
import { removeLegacyStatsHistory } from './services/bf6-stats-history';
import { VideosComponent } from './videos/videos.component';
import { VideoLibrary } from './videos/video-library';
import { BattlefieldHistoryComponent } from './battlefield-history/battlefield-history.component';
import { ClanKdComponent } from './clan-kd/clan-kd.component';
import { SquadKdComponent } from './clan-kd/squad-kd.component';

const VIDEOS_ROUTE = '#/videos';
const LAST_SOLDIER_KEY = 'mv-last-soldier';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [WrappedComponent, ProfileCardComponent, VideosComponent, BattlefieldHistoryComponent, ClanKdComponent, SquadKdComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly videoLibrary = inject(VideoLibrary);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  readonly loaderVisible = signal(true);
  readonly clanOpening = signal(true);
  readonly focusOpen = signal(false);
  private readonly homeTitle = this.document.title;
  readonly focusPortraits = [
    { route: '#/spieler/blackhawk', title: 'Blackhawk', src: 'images/focus/blackhawk-panorama.webp', alt: 'Blackhawk steht mit Gewehr in der Garage.' },
    { route: '#/spieler/criban', title: 'Criban', src: 'images/focus/criban-panorama.webp', alt: 'Criban steht mit Gewehr in der Garage.' },
  ];

  @HostListener('window:hashchange')
  syncRoute(): void {
    const win = this.document.defaultView;
    if (!win) return;
    const hash = win.location.hash;
    if (hash === WRAPPED_ROUTE) return;

    const index = this.focusPortraits.findIndex(player => player.route === hash);
    const videos = hash === VIDEOS_ROUTE;
    if (hash && !videos && index < 0) {
      win.history.replaceState(null, '', win.location.pathname + win.location.search);
    }
    this.closeHistory();
    if (index >= 0) this.selected.set(index);
    this.focusOpen.set(index >= 0);
    this.view.set(index >= 0 ? 'squad' : videos ? 'videos' : 'clan');
    const title = videos ? 'Videos' : this.focusPortraits[index]?.title;
    this.document.title = title ? title + ' | MV Headquarters' : this.homeTitle;
  }

  private navigate(hash: string): void {
    const win = this.document.defaultView;
    if (!win || win.location.hash === hash) return;
    win.history.pushState(null, '', hash || win.location.pathname + win.location.search);
    this.syncRoute();
  }
  skipToMain(event: Event): void { event.preventDefault(); this.document.getElementById('main')?.focus(); }
  private transitionSequence = 0;
  private transitionScene(update: () => void, zoomPlayer?: number, playerSwitch = false): void {
    const doc = this.document as Document & { startViewTransition?: (callback: () => Promise<void>) => { finished: Promise<void> } };
    if (!doc.startViewTransition || this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update();
      return;
    }
    const root = this.document.documentElement;
    const transitionId = ++this.transitionSequence;
    root.classList.add('scene-view-transition');
    root.classList.toggle('scene-player-switch', playerSwitch);
    if (zoomPlayer !== undefined) {
      const mobile = this.document.defaultView?.matchMedia('(max-width: 760px)').matches;
      const target = mobile ? this.document.querySelectorAll<HTMLElement>('.mobile-soldier-card')[zoomPlayer] : this.document.querySelector<HTMLElement>(zoomPlayer === 0 ? '.clan-blackhawk' : '.clan-criban');
      const rect = target?.getBoundingClientRect();
      if (rect) {
        root.style.setProperty('--scene-origin-x', `${rect.left + rect.width / 2}px`);
        root.style.setProperty('--scene-origin-y', `${rect.top + rect.height * .35}px`);
      }
      root.classList.add('scene-zoom-in');
    } else {
      root.classList.remove('scene-zoom-in');
    }
    try {
      const transition = doc.startViewTransition(() => new Promise<void>(resolve => {
        update();
        afterNextRender(() => {
          const image = this.document.querySelector<HTMLImageElement>(this.focusOpen() ? '.focus-scene-image' : '.clan-picture img');
          if (!image || typeof image.decode !== 'function') { resolve(); return; }
          // Keep the old snapshot visible until the new scene is decoded; don't block indefinitely on an image failure.
          const timeout = setTimeout(resolve, 1800);
          image.decode().catch(() => undefined).then(() => { clearTimeout(timeout); resolve(); });
        }, { injector: this.injector });
      }));
      const cleanup = () => {
        if (transitionId !== this.transitionSequence) return;
        root.classList.remove('scene-view-transition', 'scene-zoom-in', 'scene-player-switch');
        root.style.removeProperty('--scene-origin-x');
        root.style.removeProperty('--scene-origin-y');
      };
      transition.finished.then(cleanup, cleanup);
    } catch {
      root.classList.remove('scene-view-transition', 'scene-zoom-in', 'scene-player-switch');
      root.style.removeProperty('--scene-origin-x');
      root.style.removeProperty('--scene-origin-y');
      update();
    }
  }
  changeFocusPlayer(step: number): void {
    this.selectSoldier((this.selected() + step + this.focusPortraits.length) % this.focusPortraits.length, false, true);
  }
  onMobileClanScroll(event: Event): void {
    const track = event.currentTarget as HTMLElement;
    if (track.clientWidth) this.visibleSoldier.set(Math.max(0, Math.min(this.focusPortraits.length - 1, Math.round(track.scrollLeft / track.clientWidth))));
  }
  moveMobileSoldier(step: number): void {
    const track = this.document.querySelector<HTMLElement>('.mobile-clan-track');
    if (!track) return;
    const next = Math.max(0, Math.min(this.focusPortraits.length - 1, this.visibleSoldier() + step));
    const reducedMotion = this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  }
  openSelectedPlayer(): void {
    this.selectSoldier(this.selected());
  }
  openMainView(view: 'clan' | 'videos'): void {
    const returnToClan = this.focusOpen() && view === 'clan';
    const update = () => {
      this.navigate(view === 'clan' ? '' : VIDEOS_ROUTE);
      afterNextRender(() => {
        const mobile = this.document.defaultView?.matchMedia('(max-width: 760px)').matches;
        const track = mobile && returnToClan ? this.document.querySelector<HTMLElement>('.mobile-clan-track') : null;
        if (track) track.scrollLeft = this.selected() * track.clientWidth;
        const target = returnToClan ? (mobile ? this.document.querySelectorAll<HTMLButtonElement>('.mobile-soldier-card')[this.selected()] : this.document.querySelector<HTMLButtonElement>(this.selected() === 0 ? '.clan-blackhawk' : '.clan-criban')) : this.document.getElementById('main');
        target?.focus({ preventScroll: true });
      }, { injector: this.injector });
    };
    if (returnToClan) this.transitionScene(update); else update();
  }

  readonly view = signal<'squad' | 'clan' | 'videos'>('clan');
  readonly selected = signal(0);
  readonly visibleSoldier = signal(0);
  readonly historyOpen = signal(false);
  readonly hasHistoryStats = computed(() => !this.players[this.selected()].privateProfile);
  readonly playerStats = signal<Partial<Record<string, Bf6Stats>>>({});
  readonly selectedStats = computed(() => this.playerStats()[this.players[this.selected()].id] ?? null);
  recordStats(event: { playerId: string; stats: Bf6Stats }): void {
    this.playerStats.update(players => ({ ...players, [event.playerId]: event.stats }));
  }
  readonly players: PlayerProfile[] = [
    { id: '1811857213', image: 'images/8lackh4wk-forward-m16.png', imageAlt: 'Soldat mit grauer Kapuze, dunkler Schutzbrille und Gesichtsmaske schaut nach vorne und zielt mit einer M16 ohne Vordergriff und mit rundem Thermalvisier in den Vordergrund', name: 'MV-8lackh4wk', description: 'Born to Rush, built to destroy.' },
    { id: '353727533', image: 'images/criban-black-armor-low-ready.png', imageAlt: 'Soldat mit schwarzer Vollgesichtsmaske, Helm mit hochgeklapptem Nachtsichtgerät und dunkler Rüstung hält sein Gewehr einhändig schräg vor dem Körper mit dem Lauf nach unten', name: 'MV-Criban', description: 'Wir geben unser Bestes – meistens reicht\'s.' },
    { id: 'unknown', image: 'images/kingcoffee-coffee-break.png', imageAlt: 'Soldat mit Helm und Sonnenbrille lehnt entspannt mit einem Kaffeebecher an einer Versorgungskiste.', name: 'MV-KingCoffee', description: 'Noch einen Kaffee. Dann vielleicht.', privateProfile: true, onBreak: true },
    { id: '1008896742053', image: 'images/54bi44-camping-chair.png', imageAlt: 'Soldat mit Kapuze und Schutzbrille sitzt entspannt auf einem Campingstuhl', name: 'MV-54bI44', description: 'Kurze Einsatzpause.', onBreak: true },
  ];
  readonly squadPlayers = this.players.slice(0, 2);
  private readonly statsService = inject(Bf6StatsService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const loaderTimeout = setTimeout(() => this.loaderVisible.set(false), 2000);
    const openingTimeout = setTimeout(() => this.clanOpening.set(false), 7000);
    this.destroyRef.onDestroy(() => clearTimeout(loaderTimeout));
    this.destroyRef.onDestroy(() => clearTimeout(openingTimeout));
    try {
      const savedName = this.document.defaultView?.localStorage.getItem(LAST_SOLDIER_KEY);
      const savedIndex = this.players.findIndex(player => player.name === savedName && !player.inactive);
      if (savedIndex >= 0) {
        this.selected.set(savedIndex);
      }
    } catch { /* Keep the default when browser storage is unavailable. */ }
    if (this.selected() >= this.focusPortraits.length) this.selected.set(0);
    this.syncRoute();
    removeLegacyStatsHistory();
    for (const player of this.players.filter(player => !player.privateProfile)) {
      this.statsService.getStats(player.name, player.id).pipe(
        catchError(() => EMPTY), takeUntilDestroyed(this.destroyRef)
      ).subscribe(stats => {
        this.recordStats({ playerId: player.id, stats });
      });
    }
  }
  toggleHistory(): void { this.historyOpen.update(open => !open); }
  closeHistory(): void { this.historyOpen.set(false); }
  selectSoldier(index: number, scrollToDetails = false, rememberSelection = scrollToDetails): void {
    if (!this.players[index] || this.players[index].inactive) return;
    if (index >= this.focusPortraits.length) return;
    const opening = !this.focusOpen();
    const update = () => {
      this.navigate(this.focusPortraits[index].route);
      if (opening) afterNextRender(() => this.document.getElementById('main')?.focus({ preventScroll: true }), { injector: this.injector });
    };
    if (rememberSelection) {
      try { this.document.defaultView?.localStorage.setItem(LAST_SOLDIER_KEY, this.players[index].name); }
      catch { /* Selection still works when storage is unavailable. */ }
    }
    const desktopPlayerSwitch = !opening && index !== this.selected() && this.document.defaultView?.matchMedia('(min-width: 761px)').matches;
    if (opening && this.view() === 'clan') this.transitionScene(update, index);
    else if (desktopPlayerSwitch) this.transitionScene(update, undefined, true);
    else update();
  }
}
