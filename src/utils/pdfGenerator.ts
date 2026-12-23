import type { DemoSheetPreset } from '../types/song';

function escapePdfText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    // Strip non-ASCII punctuation that standard Type1 Helvetica/Courier cannot render directly
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ');
}

interface PdfLine {
  text: string;
  font?: 'sans' | 'sans-bold' | 'mono';
  size?: number;
  gapAfter?: number;
}

/**
 * Creates a clean, standards-compliant single-page PDF Blob entirely in the
 * browser so demo chord charts and guitar tabs preview and download as real PDFs.
 */
function buildPdfBlob(title: string, subtitle: string, lines: PdfLine[]): Blob {
  const ops: string[] = [];

  // Subtle cream studio margin accent rule
  ops.push('0.83 0.57 0.29 RG');
  ops.push('1.5 w');
  ops.push('54 748 m 558 748 l S');

  // Header title & subtitle
  ops.push('0.12 0.11 0.10 rg');
  ops.push('BT /F2 20 Tf 54 716 Td (' + escapePdfText(title) + ') Tj ET');

  ops.push('0.42 0.39 0.35 rg');
  ops.push('BT /F1 10 Tf 54 698 Td (' + escapePdfText(subtitle) + ') Tj ET');

  // Thin divider under header
  ops.push('0.85 0.82 0.77 RG');
  ops.push('0.6 w');
  ops.push('54 684 m 558 684 l S');

  let y = 660;
  for (const line of lines) {
    if (y < 60) break;
    const size = line.size ?? 10.5;
    const fontKey = line.font === 'sans-bold' ? '/F2' : line.font === 'mono' ? '/F3' : '/F1';
    if (line.font === 'sans-bold') {
      ops.push('0.55 0.34 0.14 rg');
    } else if (line.font === 'mono') {
      ops.push('0.16 0.15 0.14 rg');
    } else {
      ops.push('0.20 0.19 0.17 rg');
    }

    if (line.text.length > 0) {
      ops.push(`BT ${fontKey} ${size} Tf 54 ${y.toFixed(1)} Td (${escapePdfText(line.text)}) Tj ET`);
    }
    y -= (line.gapAfter ?? size * 1.48);
  }

  // Quiet footer
  ops.push('0.55 0.52 0.47 rg');
  ops.push('BT /F1 8 Tf 54 36 Td (RiffBranch Studio Folio - Exported Sheet) Tj ET');

  const streamContent = ops.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> >>\nendobj',
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj',
    '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (const offset of offsets) {
    pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

const PRESET_CACHE = new Map<DemoSheetPreset, { blob: Blob; url: string }>();

export interface DemoSheetLine {
  text: string;
  font?: 'sans' | 'sans-bold' | 'mono';
  size?: number;
  gapAfter?: number;
}

export interface DemoSheetContent {
  title: string;
  subtitle: string;
  lines: DemoSheetLine[];
}

export function getDemoSheetContent(preset: DemoSheetPreset): DemoSheetContent {
  switch (preset) {
    case 'gh-lead-sheet':
      return {
        title: 'Glass Harbor — Lead Sheet',
        subtitle: 'Alt-Rock  ·  132 BPM  ·  Key: F Major  ·  Tuning: FACGCE  ·  Main Version',
        lines: [
          { text: 'FORM OVERVIEW', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Intro (8 bars)  ->  Verse 1 (16 bars)  ->  Chorus (8 bars)  ->  Verse 2  ->  Outro', font: 'sans', gapAfter: 24 },
          { text: 'VERSE PROGRESSION (2x)', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Fmaj9     | Dm11      | Bbmaj7    | C6add9    |', font: 'mono', size: 11, gapAfter: 18 },
          { text: 'Let top C and E strings ring through every bar transition.', font: 'sans', size: 10, gapAfter: 24 },
          { text: 'CHORUS PROGRESSION (Driving Eighth Notes)', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Dm11      | Bbmaj7    | Fmaj9     | C6add9    |', font: 'mono', size: 11, gapAfter: 18 },
          { text: '| Dm11      | Bbmaj7    | Fmaj9     | C6add9    |', font: 'mono', size: 11, gapAfter: 24 },
          { text: 'ARRANGEMENT NOTES', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '– Drums enter softly on bar 5 of intro with floor tom swell.', font: 'sans', gapAfter: 16 },
          { text: '– Bass locks to root notes on beats 1 and 3, slides into Bb.', font: 'sans', gapAfter: 16 },
          { text: '– Vocal harmony enters soft on final turnaround line.', font: 'sans', gapAfter: 16 },
        ],
      };

    case 'gh-intro-tab':
      return {
        title: 'Glass Harbor — Open Tuning Intro Tab',
        subtitle: 'Tuning: FACGCE (low to high)  ·  Capo: None  ·  Tempo: 132 BPM',
        lines: [
          { text: 'INTRO RIFF (Play 2x, let all notes sustain)', font: 'sans-bold', size: 10, gapAfter: 20 },
          { text: 'e|-----0-----------0-----------0-----------0-----|', font: 'mono', size: 10.5, gapAfter: 14 },
          { text: 'C|-------0-----------0-----------0-----------0---|', font: 'mono', size: 10.5, gapAfter: 14 },
          { text: 'G|---0-----0-----0-----0-----0-----0-----0-----0-|', font: 'mono', size: 10.5, gapAfter: 14 },
          { text: 'C|-----------4-----------2-----------0-----------|', font: 'mono', size: 10.5, gapAfter: 14 },
          { text: 'A|-0-----------2-----------3-----------5---------|', font: 'mono', size: 10.5, gapAfter: 14 },
          { text: 'F|-----------------------------------------------|', font: 'mono', size: 10.5, gapAfter: 28 },
          { text: 'PICKING HAND', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Thumb covers F, A, and low C strings. Index, middle, and ring float', font: 'sans', gapAfter: 16 },
          { text: 'over the upper G, C, and e strings. Keep dynamics light in bars 1–4.', font: 'sans', gapAfter: 24 },
          { text: 'TONE NOTE', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Neck pickup, light spring reverb (~20%), tape delay eighth-note slap.', font: 'sans', gapAfter: 16 },
        ],
      };

    case 'gh-halftime-chart':
      return {
        title: 'Glass Harbor — Half-Time Chorus Chart',
        subtitle: 'Alternate Idea  ·  132 BPM (Half-Time Snare on Beat 3)  ·  FACGCE',
        lines: [
          { text: 'CHORUS — WIDE HALF-TIME POCKET', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Bbmaj7    | Fmaj9     | Dm11      | C6add9 Am7 |', font: 'mono', size: 11, gapAfter: 22 },
          { text: 'FEEL NOTES', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '– Snare moves from beats 2 & 4 to one wide backbeat on beat 3.', font: 'sans', gapAfter: 16 },
          { text: '– Hold the Am7 turnaround for one extra beat before Verse 2.', font: 'sans', gapAfter: 16 },
          { text: '– Let clean guitars shimmer wide left/right through bar 8.', font: 'sans', gapAfter: 22 },
          { text: 'VERSE (Unchanged from Main Version)', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Fmaj9     | Dm11      | Bbmaj7    | C6add9    |', font: 'mono', size: 11, gapAfter: 16 },
        ],
      };

    case 'gh-acoustic-outro':
      return {
        title: 'Glass Harbor — Acoustic Outro Tab',
        subtitle: 'Alternate Idea  ·  Fingerpicked Acoustic  ·  No Drums  ·  FACGCE',
        lines: [
          { text: 'QUIET OUTRO TAG (Slow down gently last 2 bars)', font: 'sans-bold', size: 10, gapAfter: 20 },
          { text: 'e|---0---0---0-------0---|', font: 'mono', size: 11, gapAfter: 15 },
          { text: 'C|-----0---0-------0-----|', font: 'mono', size: 11, gapAfter: 15 },
          { text: 'G|-0-------------0-------|', font: 'mono', size: 11, gapAfter: 15 },
          { text: 'C|-----------------------|', font: 'mono', size: 11, gapAfter: 15 },
          { text: 'A|-----------3-0---------|', font: 'mono', size: 11, gapAfter: 15 },
          { text: 'F|-----------------------|', font: 'mono', size: 11, gapAfter: 24 },
          { text: 'CHORDS', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Fmaj9     | Bbmaj7    | Fmaj9     | Dm11 C6add9 |', font: 'mono', size: 11, gapAfter: 18 },
          { text: 'Let room ambience decay naturally on the final open harmonic.', font: 'sans', gapAfter: 16 },
        ],
      };

    case 'vp-chord-chart':
      return {
        title: 'Velvet Pocket — Chord Chart',
        subtitle: 'Neo-Soul  ·  88 BPM Swung  ·  Key: D Minor  ·  Standard Tuning',
        lines: [
          { text: 'MAIN GROOVE (Laid Back behind Beat 2 & 4)', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Dm9       | G13       | Cmaj9     | A7alt     |', font: 'mono', size: 11, gapAfter: 24 },
          { text: 'HOOK PROGRESSION', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Bbmaj7    | Am7       | Gm9       | C13       |', font: 'mono', size: 11, gapAfter: 18 },
          { text: '| Bbmaj7    | Am7       | Dm9       | Dm9       |', font: 'mono', size: 11, gapAfter: 24 },
          { text: 'VOICING TIPS', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Dm9:   x-5-3-5-5-x     G13:   3-x-3-4-5-x', font: 'mono', size: 10.5, gapAfter: 16 },
          { text: 'Cmaj9: x-3-2-4-3-x     A7alt: 5-x-5-6-6-x', font: 'mono', size: 10.5, gapAfter: 22 },
          { text: 'Mute the top E string on G13 for a warmer blended pocket.', font: 'sans', gapAfter: 16 },
        ],
      };

    case 'vp-keys-voicings':
      return {
        title: 'Velvet Pocket — Late-Night Keys Voicings',
        subtitle: 'Alternate Idea  ·  Solo Electric Piano  ·  88 BPM Rubato',
        lines: [
          { text: 'LEFT & RIGHT HAND SHAPES', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Dm9:    LH (D2, A2)    RH (C4, E4, F4, A4)', font: 'mono', size: 10.5, gapAfter: 16 },
          { text: 'G9:     LH (G1, F2)    RH (A3, B3, D4, F4)', font: 'mono', size: 10.5, gapAfter: 16 },
          { text: 'Cmaj9:  LH (C2, G2)    RH (B3, D4, E4, G4)', font: 'mono', size: 10.5, gapAfter: 16 },
          { text: 'A7b13:  LH (A1, G2)    RH (C#4, F4, G4, C5)', font: 'mono', size: 10.5, gapAfter: 24 },
          { text: 'PERFORMANCE NOTE', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Slow stereo tremolo, gentle sustain pedal. No drums until chorus 2.', font: 'sans', gapAfter: 16 },
        ],
      };

    case 'vp-bridge-chart':
      return {
        title: 'Velvet Pocket — Double-Time Bridge',
        subtitle: 'Alternate Idea  ·  88 BPM w/ Brushed 16th Hats  ·  Standard Tuning',
        lines: [
          { text: 'LIFTED BRIDGE (4 bars x 2)', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: '| Em11      | A13       | Dm9       | G13       |', font: 'mono', size: 11, gapAfter: 18 },
          { text: '| Em11      | A13       | Bbmaj7    | C13       |', font: 'mono', size: 11, gapAfter: 24 },
          { text: 'RHYTHM NOTES', font: 'sans-bold', size: 10, gapAfter: 18 },
          { text: 'Switch hi-hat to light brushed 16ths entering Em11 to lift energy', font: 'sans', gapAfter: 16 },
          { text: 'without bumping tempo. Drop straight back to snare pocket on Dm9.', font: 'sans', gapAfter: 16 },
        ],
      };
  }
}

export function getDemoSheetPdf(preset: DemoSheetPreset): { blob: Blob; url: string } {
  const cached = PRESET_CACHE.get(preset);
  if (cached) return cached;

  const content = getDemoSheetContent(preset);
  const blob = buildPdfBlob(content.title, content.subtitle, content.lines);
  const url = URL.createObjectURL(blob);
  const entry = { blob, url };
  PRESET_CACHE.set(preset, entry);
  return entry;
}
