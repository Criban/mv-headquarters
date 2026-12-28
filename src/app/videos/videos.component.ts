import { DatePipe } from '@angular/common';
import { Component, computed, inject, effect, signal, ChangeDetectionStrategy, ElementRef, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { VideoLibrary } from './video-library';
import { SquadVideo } from '../data/videos';

@Component({
  selector: 'app-videos',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './videos.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './videos.component.css',
})
export class VideosComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly frame = viewChild<ElementRef<HTMLElement>>('frame');
  private readonly mobile = window.matchMedia('(max-width:760px), (pointer:coarse)');
  private readonly playRequested = signal(false);
  readonly showPoster = computed(() => !this.playRequested() && this.mobile.matches);
  readonly library = inject(VideoLibrary);
  private readonly selection = signal(this.library.available().find(video => this.library.isNew(video)));
  readonly selected = computed<SquadVideo | undefined>(() => this.selection() ?? this.library.available()[0]);
  readonly playerUrl = computed(() => {
    const video = this.selected();
    return video ? this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${video.id}?playsinline=1&rel=0${this.playRequested() ? '&autoplay=1' : ''}`,
    ) : null;
  });

  constructor() {
    effect(onCleanup => {
      const frame = this.frame()?.nativeElement;
      if (!frame) return;
      // In Chromium device emulation a cross-origin frame can be rendered at
      // a different pixel density from its container. Real HiDPI screens
      // normally report matching densities and need no compensation.
      const observer = new ResizeObserver(([entry]) => {
        const pixels = entry.devicePixelContentBoxSize?.[0]?.inlineSize;
        const width = entry.contentRect.width;
        const expected = width * window.devicePixelRatio;
        const scale = pixels && expected > pixels + 1 ? expected / pixels : 1;
        frame.style.setProperty('--embed-size', `${scale * 100}%`);
      });
      observer.observe(frame);
      onCleanup(() => observer.disconnect());
    });
    effect(() => {
      const current = this.selected();
      if (current) this.library.markSeen(current);
    });
  }

  selectVideo(video: SquadVideo): void {
    if (!this.library.isAvailable(video)) return;
    this.selection.set(video);
    if (this.mobile.matches || this.showPoster()) {
      this.playRequested.set(true);
      this.frame()?.nativeElement.scrollIntoView({ block: 'nearest' });
    }
  }
}
