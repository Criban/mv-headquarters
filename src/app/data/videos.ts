export interface SquadVideo {
  id: string;
  title: string;
  addedOn: string;
  /** Veröffentlichung als YYYY-MM-DD, z. B. '2026-10-19'.
   * Anklickbar ab 00:00 Uhr am Folgetag (Ortszeit des Besuchers).
   * Ohne Datum ist das Video sofort verfügbar.
   */
  publishDate?: string;
}

// Neue Shorts unten ergänzen. Die Video-Auswahl zeigt die neuesten zuerst.
export const SQUAD_VIDEOS: readonly SquadVideo[] = [
  { id: 'S_lo5pVSCRg', addedOn: '2026-10-01', title: 'Ehrenmate in letzter Sekunde' },
  { id: 'Gg72FdawYWs', addedOn: '2026-10-01', title: 'Thanks for Standing Still' },
  { id: 'oSJwFtVtVBc', addedOn: '2026-10-01', title: 'Smooth Slide Kill' },
  { id: 'Eqj8P500MZA', addedOn: '2026-10-01', title: 'Hip-Fire Luck Level 100' },
  { id: 'DKfsIzFnCxY', addedOn: '2026-10-01', title: 'Wenn der Mate regelt' },
  { id: 'szdSzdoI9Hw', addedOn: '2026-10-01', title: '2 Sekunden vor dem Einschlag' },
  { id: 'T6UlTTTZtlA', addedOn: '2026-10-01', title: 'Bester Panzerfahrer' },
  { id: 'yxQZAnmMPWs', addedOn: '2026-10-01', title: 'Die Granate hats erledigt' },
  { id: 'LN52-LySPXI', addedOn: '2026-10-01', title: 'Präzisionslandung auf dem Boot' },
  { id: 'Z7blPZ9gbVw', addedOn: '2026-10-01', title: 'Wenn das ganze Team da steht' },
  { id: 'inbxlK1G8hQ', addedOn: '2026-10-07', title: 'Was passiert hier denn?' },
  { id: 'ode9q5VBj78', addedOn: '2026-10-07', title: 'Wenn ich es schaffe...' },
  { id: '41IbFY5jXh0', addedOn: '2026-10-17', title: '1v1 oder Tanzkurs?'},
  { id: 'R52afg0ZDhQ', addedOn: '2026-10-19', title: 'Ehre für den Versuch!'},
  { id: '-AgiQMZvIAI', addedOn: '2026-10-19', title: 'ANDI IST WIEDER DA!'},
  { id: 'jxGXTJido8A', addedOn: '2026-10-19', title: 'Dutzende Hammer-Schläge & KEIN TREFFER?!'},
  { id: 'aSK1EX4xYhQ', addedOn: '2026-10-19', title: 'Totgeglaubte leben (und laufen) länger'},
  { id: 'hGjO5Y-QEwM', addedOn: '2026-10-19', title: 'Um die Ecke gesprungen & DIESEN Lucky Kill gedrückt!'},
  { id: '7Q6z2_7u_fQ', addedOn: '2026-10-19', title: 'Wenn dich das Spiel mitten im Gunfight komplett ablenkt...'},
  { id: 'N993NyWCfJU', addedOn: '2026-10-19', title: 'Von der Übermacht überrannt'},
  { id: '7iWjF4UbC-4', addedOn: '2026-10-24', title: 'Camper-Nest auf dem Berg komplett gesäubert!'},
  { id: 'gMr0LXxo5so', addedOn: '2026-10-24', title: 'LMG Dauerfeuer gegen die Zombie-Horde!'},
  { id: '9prgdllKHJA', addedOn: '2026-10-24', title: 'Wenn die HE-Granaten heute einfach PERFEKT fliegen'},
  { id: 'C-CvOIkBmJA', addedOn: '2026-10-24', title: 'Erst ballert der Panzer, dann finisht auch noch der Heli!'},
  { id: 'EFflqk5HV24', addedOn: '2026-10-24', title: 'Style-Punkte beim Flagge einnehmen geholt!'},
  { id: 'iN4Gj4uO7i4', addedOn: '2026-10-24', title: 'Wenn du deinen eigenen Play kurz selber nicht fassen kannst!'},
  { id: 'ybZONpIEZa8', addedOn: '2026-10-24', title: 'Wenn du den Gegner nicht siehst, aber das C4 perfekt sitzt!'},
  { id: 'SOoeoUNRL5g', addedOn: '2026-10-24', title: 'Mate gerächt, in Deckung gezerrt & den nächsten Gegner geholt!'},
  { id: 'FEfs1GDskbU', addedOn: '2026-10-24', title: 'C4-Kills machen einfach IMMER Spaß.'},
  { id: 'tE39VF5-HDY', addedOn: '2026-11-02', title: 'Warte... warte... GOTCHA!'},
  { id: 'S565GC2hiXo', addedOn: '2026-11-02', title: 'Kein Weg ist zu lang für einen ordentlichen C4-Kill!'},
  { id: 'L4YFhLobogo', addedOn: '2026-11-02', title: 'Wenn dein Mate sagt „Risky“ & du trotzdem den Panzer holst!'},
  { id: 'BRH6Flw19D4', addedOn: '2026-11-02', title: 'Das erste Mal den Turm in Battlefield 6 einstürzen sehen!'},
  { id: '4hPS_PkR-70', addedOn: '2026-11-02', title: '„Schaffst du das?!“ 😂 – Wenn der Rettungsversuch schiefgeht!'},
  { id: 'JlpHvBKq3H4', addedOn: '2026-11-02', title: '„Da kamen gefühlt 6 Granaten!“ 💣 – Wenn die Deckung plötzlich zur Falle wird!'},
  { id: 'f8Vve_jDWY0', addedOn: '2026-11-02', title: '5 Kills in wenigen Sekunden! 💥'},
  { id: '1hf5yu7f0KY', addedOn: '2026-11-07', title: 'Einfach vom Backseat geballert!'},
  { id: 'cUn3Cqm-7IE', addedOn: '2026-11-07', title: 'Erst gespawnt & direkt den Kill geklaut bekommen!'},
  { id: 'VHBAU2c2F_I', addedOn: '2026-11-15', title: 'Weg vom Panzer vorausgesehen & mit C4 zerlegt!'},
  { id: '4TtZ2IxRfTM', addedOn: '2026-12-28', title: '„Falsche Ausfahrt genommen!“ 💥 – Panzer mit C4 aus der Nähe zerlegt! | BF6'},
];
