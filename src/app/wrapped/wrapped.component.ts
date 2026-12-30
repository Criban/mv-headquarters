import { afterNextRender, Component, ElementRef, HostListener, viewChild, signal, computed } from '@angular/core';

export const WRAPPED_ROUTE = '#/wrapped-2026';

// Recorded BF6 increases through Dec 29, not full-year totals. See README for baselines.
const squad = [
  { name: 'Criban', role: 'Aufklärer', image: 'criban', matches: 142, minutes: 3480, shots: 82385, kills: 1824, revives: 68,
    kdStart: 2.02, kdEnd: 2.06, title: 'Die Augen des Squads.',
    quote: 'Du wusstest schon, wo der Gegner ist, bevor er selbst wusste, wo er hinwill.' },
  { name: '8lackh4wk', role: 'Sturmsoldat', image: 'blackhawk', matches: 143, minutes: 3464, shots: 81991, kills: 2034, revives: 45,
    kdStart: 2.67, kdEnd: 2.64, title: 'Die Speerspitze des Squads.',
    quote: 'Während andere noch den Angriff planten, war 8lackh4wk schon mittendrin.' },
];
const metrics = [
  ['matches', 'Matches'], ['minutes', 'Spielzeit'], ['shots', 'Schüsse'],
  ['kills', 'Kills'], ['revives', 'Revives'],
] as const;

@Component({
  selector: 'app-wrapped',
  templateUrl: './wrapped.component.html',
  styleUrl: './wrapped.component.css',
})
export class WrappedComponent {
  readonly modal = viewChild.required<ElementRef<HTMLDialogElement>>('modal');
  readonly players = squad;
  readonly kd = squad.map(({ kdStart, kdEnd }) => {
    const change = Math.round(kdEnd * 100) - Math.round(kdStart * 100);
    const format = (value: number) => value.toLocaleString('de-DE', { minimumFractionDigits: 2 });
    return {
      value: format(kdEnd),
      delta: (change > 0 ? '↑ +' : change < 0 ? '↓ −' : '±') + format(Math.abs(change) / 100),
    };
  });
  readonly rows = metrics.map(([key, label]) => {
    const [a,b] = squad.map(p => p[key]);
    const format = (n: number) => key === 'minutes' ? Math.floor(n/60) + ' h ' + String(n%60).padStart(2,'0') + ' min' : n.toLocaleString('de-DE');
    return { label, left: format(a), right: format(b), total: format(a+b), share: 100*a/(a+b) };
  });
  readonly chapters = ['Start', 'Zeit an der Front', 'Unzertrennlich', 'Munition', 'Criban', '8lackh4wk', 'Duell', 'Finale'];
  readonly index = signal(0);
  readonly player = computed(() => squad[this.index()-4]);
  readonly failed = signal(false);
  private start?: Touch;

  constructor() {
    afterNextRender(() => this.syncRoute());
  }

  open(index = 0) {
    history.pushState({ wrappedStart: index }, '', WRAPPED_ROUTE);
    this.syncRoute();
  }

  @HostListener('window:hashchange')
  syncRoute() {
    const dialog = this.modal().nativeElement;
    if (location.hash === WRAPPED_ROUTE) {
      this.go(history.state?.wrappedStart ?? 0);
      dialog.showModal();
    } else {
      dialog.close();
    }
  }

  onClose() {
    if (location.hash !== WRAPPED_ROUTE || this.modal().nativeElement.open) return;
    if (history.state?.wrappedStart != null) {
      history.back();
    } else {
      // A shared link has no in-app entry to return to.
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }
  go(index: number) {
    if (index < 0 || index >= this.chapters.length) return;
    this.failed.set(false);
    this.index.set(index);
    this.modal().nativeElement.scrollTop = 0;
  }
  touch(event: TouchEvent) {
    this.start = event.touches.length === 1 ? event.touches[0] : undefined;
  }
  swipe(event: TouchEvent) {
    if (!this.start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - this.start.clientX;
    if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - this.start.clientY)*1.5)) this.go(this.index()-Math.sign(dx));
    this.start = undefined;
  }

  async download() {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d')!;
    try {
      for (const [i,p] of squad.entries()) {
        const img = new Image();
        img.src = 'images/focus/' + p.image + '-panorama.webp';
        await img.decode();
        const width = img.width * 800 / img.height;
        ctx.save();
        ctx.beginPath();
        ctx.rect(i*540,0,540,800);
        ctx.clip();
        ctx.drawImage(img, i*540+(540-width)*.67,0,width,800);
        ctx.fillStyle = i ? '#ff651735' : '#00cfff35';
        ctx.fillRect(i*540,0,540,800);
        ctx.restore();
      }
      const shade = ctx.createLinearGradient(0,380,0,800);
      shade.addColorStop(0,'#07101700');
      shade.addColorStop(1,'#071017');
      ctx.fillStyle = shade;
      ctx.fillRect(0,0,1080,1350);
      ctx.textAlign = 'center';
      const line = (s:string,y:number,size:number,color='#fff') => {
        ctx.fillStyle = color;
        ctx.font = 'bold ' + size + 'px Arial';
        ctx.fillText(s,540,y,980);
      };
      line('MV  //  WRAPPED 2026',610,74);
      line('CRIBAN    ×    8LACKH4WK',680,42,'#82eaff');
      this.rows.forEach((row,i) => line(row.total+'  '+row.label.toUpperCase(),790+i*72,40));
      line('MINDESTWERTE BEIDER PROFILE ADDIERT',1170,30,'#82eaff');
      line('SEE YOU IN 2027',1280,56,'#ffa362');
      const link = document.createElement('a');
      link.download = 'MV-Wrapped-2026.png';
      link.href = canvas.toDataURL();
      link.click();
    } catch { this.failed.set(true); }
  }
}
