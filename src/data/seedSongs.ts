import type { Song } from '../types/song';

export const SEED_SONGS: Song[] = [
  {
    id: 'song-glass-harbor',
    title: 'Glass Harbor',
    genre: 'Alt-Rock',
    bpm: 132,
    musicalKey: 'F Major',
    tuning: 'FACGCE',
    createdAt: '2026-12-18T19:10:00.000Z',
    updatedAt: '2026-12-22T20:15:00.000Z',
    versions: [
      {
        id: 'ver-gh-official',
        name: 'Main Version',
        isOfficial: true,
        updatedAt: '2026-12-22T20:15:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'glass-harbor-official',
          fileName: 'glass-harbor-full-band.wav',
          durationSec: 16,
        },
        lyrics: `Verse 1
Salt on the windshield, harbor lights bend low
We left the tape deck humming down the coast road
Half-empty coffee cooling by the gear shift
Counting the mileposts till the fog lifts

Chorus
Hold the wire steady till the skyline breaks apart
Every ringing chord is keeping time inside the dark

Verse 2
Lanterns on the jetty throwing copper on the glass
We traded all our maps to watch the freighters pass
Keep the windows open, let the cold air fill the cab
Everything we wanted was already in our hands`,
        attachments: [
          {
            id: 'att-gh-lead',
            title: 'Glass Harbor — Lead Sheet',
            fileName: 'Glass_Harbor_Lead_Sheet.pdf',
            category: 'Lead Sheet',
            mimeType: 'application/pdf',
            sizeBytes: 42800,
            uploadedBy: 'Maya',
            uploadedAt: '2026-12-22T20:15:00.000Z',
            demoPreset: 'gh-lead-sheet',
          },
          {
            id: 'att-gh-tab',
            title: 'Intro Riff Tab (FACGCE)',
            fileName: 'Glass_Harbor_Intro_Tab.pdf',
            category: 'Guitar Tab',
            mimeType: 'application/pdf',
            sizeBytes: 38400,
            uploadedBy: 'Sam',
            uploadedAt: '2026-12-21T19:40:00.000Z',
            demoPreset: 'gh-intro-tab',
          },
        ],
        notes: [
          {
            id: 'note-gh-1',
            timestampSec: 3.6,
            author: 'Maya',
            text: 'Let that open C string ring right before the kick enters.',
            createdAt: '2026-12-21T22:10:00.000Z',
          },
          {
            id: 'note-gh-2',
            timestampSec: 8.2,
            author: 'Sam',
            text: 'Bass slides cleanly into Bb here — feels way tighter.',
            createdAt: '2026-12-22T15:30:00.000Z',
          },
          {
            id: 'note-gh-3',
            timestampSec: 12.8,
            author: 'Devon',
            text: 'Keep the vocal harmony soft on the turnaround.',
            createdAt: '2026-12-22T20:15:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-gh-3',
            summary: 'Added Verse 2 imagery about the jetty and cold air',
            author: 'Maya',
            createdAt: '2026-12-22T20:15:00.000Z',
            attachmentNames: ['Glass Harbor — Lead Sheet', 'Intro Riff Tab (FACGCE)'],
            changeLabel: '5 lines updated · 36 words added',
            lyricsSnapshot: `Verse 1
Salt on the windshield, harbor lights bend low
We left the tape deck humming down the coast road
Half-empty coffee cooling by the gear shift
Counting the mileposts till the fog lifts

Chorus
Hold the wire steady till the skyline breaks apart
Every ringing chord is keeping time inside the dark

Verse 2
Lanterns on the jetty throwing copper on the glass
We traded all our maps to watch the freighters pass
Keep the windows open, let the cold air fill the cab
Everything we wanted was already in our hands`,
          },
          {
            id: 'hist-gh-2',
            summary: 'Uploaded open-tuning intro tab PDF from rehearsal',
            author: 'Sam',
            createdAt: '2026-12-21T19:40:00.000Z',
            attachmentNames: ['Intro Riff Tab (FACGCE)'],
            changeLabel: 'Guitar Tab',
            lyricsSnapshot: `Verse 1
Salt on the windshield, harbor lights bend low
We left the tape deck humming down the coast road
Half-empty coffee cooling by the gear shift
Counting the mileposts till the fog lifts

Chorus
Hold the wire steady till the skyline breaks apart
Every ringing chord is keeping time inside the dark`,
          },
          {
            id: 'hist-gh-1',
            summary: 'First late-night lyric draft after tracking demo',
            author: 'Sam',
            createdAt: '2026-12-18T19:10:00.000Z',
            attachmentNames: [],
            changeLabel: 'Initial draft',
            lyricsSnapshot: `Verse 1
Salt on the windshield, harbor lights bend low
We left the radio on down the coast road

Chorus
Hold the wire steady till the morning breaks`,
          },
        ],
      },
      {
        id: 'ver-gh-halftime',
        name: 'Half-Time Chorus',
        isOfficial: false,
        updatedAt: '2026-12-22T21:00:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'glass-harbor-halftime',
          fileName: 'glass-harbor-halftime-take.wav',
          durationSec: 16,
        },
        lyrics: `Verse 1
Salt on the windshield, harbor lights bend low
We left the tape deck humming down the coast road
Half-empty coffee cooling by the gear shift
Counting the mileposts till the fog lifts

Chorus (Half-Time Feel)
Hold the wire steady till the skyline breaks apart
Leave a beat of silence where we used to rush the start`,
        attachments: [
          {
            id: 'att-ghh-chart',
            title: 'Half-Time Chorus Chart',
            fileName: 'Glass_Harbor_HalfTime_Chart.pdf',
            category: 'Chord Chart',
            mimeType: 'application/pdf',
            sizeBytes: 34200,
            uploadedBy: 'Sam',
            uploadedAt: '2026-12-22T21:00:00.000Z',
            demoPreset: 'gh-halftime-chart',
          },
        ],
        notes: [
          {
            id: 'note-ghh-1',
            timestampSec: 4.5,
            author: 'Sam',
            text: 'Snare hitting half-time makes the chorus feel twice as big.',
            createdAt: '2026-12-22T20:42:00.000Z',
          },
          {
            id: 'note-ghh-2',
            timestampSec: 11.2,
            author: 'Maya',
            text: 'Maybe try holding the Am7 turnaround into Verse 2?',
            createdAt: '2026-12-22T21:00:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-ghh-1',
            summary: 'Rewrote second chorus line to fit slower backbeat',
            author: 'Sam',
            createdAt: '2026-12-22T21:00:00.000Z',
            attachmentNames: ['Half-Time Chorus Chart'],
            changeLabel: '2 lines updated · 2 words added',
            lyricsSnapshot: `Verse 1
Salt on the windshield, harbor lights bend low
We left the tape deck humming down the coast road
Half-empty coffee cooling by the gear shift
Counting the mileposts till the fog lifts

Chorus (Half-Time Feel)
Hold the wire steady till the skyline breaks apart
Leave a beat of silence where we used to rush the start`,
          },
        ],
      },
      {
        id: 'ver-gh-acoustic',
        name: 'Acoustic Outro',
        isOfficial: false,
        updatedAt: '2026-12-22T18:10:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'glass-harbor-acoustic',
          fileName: 'glass-harbor-acoustic-outro.wav',
          durationSec: 16,
        },
        lyrics: `Outro Tag
All the static fades behind the cedar pier
Just the tide and breathing, ringing soft and clear

Fold the headlights down into the gravel lot
Keep this melody even if the rest gets lost`,
        attachments: [
          {
            id: 'att-gha-outro',
            title: 'Acoustic Outro Tab',
            fileName: 'Glass_Harbor_Acoustic_Outro.pdf',
            category: 'Guitar Tab',
            mimeType: 'application/pdf',
            sizeBytes: 31900,
            uploadedBy: 'Devon',
            uploadedAt: '2026-12-22T18:10:00.000Z',
            demoPreset: 'gh-acoustic-outro',
          },
        ],
        notes: [
          {
            id: 'note-gha-1',
            timestampSec: 6.4,
            author: 'Devon',
            text: 'Love the bare room tone when the fingerpicking slows down.',
            createdAt: '2026-12-22T18:10:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-gha-1',
            summary: 'Sketched stripped acoustic ending lines and fingerpick tab',
            author: 'Devon',
            createdAt: '2026-12-22T18:10:00.000Z',
            attachmentNames: ['Acoustic Outro Tab'],
            changeLabel: 'Initial draft',
            lyricsSnapshot: `Outro Tag
All the static fades behind the cedar pier
Just the tide and breathing, ringing soft and clear

Fold the headlights down into the gravel lot
Keep this melody even if the rest gets lost`,
          },
        ],
      },
    ],
  },
  {
    id: 'song-velvet-pocket',
    title: 'Velvet Pocket',
    genre: 'Neo-Soul',
    bpm: 88,
    musicalKey: 'D Minor',
    tuning: 'Standard',
    createdAt: '2026-12-16T14:20:00.000Z',
    updatedAt: '2026-12-21T23:05:00.000Z',
    versions: [
      {
        id: 'ver-vp-official',
        name: 'Main Version',
        isOfficial: true,
        updatedAt: '2026-12-21T23:05:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'velvet-pocket-official',
          fileName: 'velvet-pocket-groove.wav',
          durationSec: 16,
        },
        lyrics: `Verse 1
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall
Don't rush the turn, let the bassline breathe out slow
We got all night to see where the pocket goes

Hook
Stay in the velvet pocket, hum it low and sweet
Nothing else matters when the snare sits off the beat`,
        attachments: [
          {
            id: 'att-vp-chart',
            title: 'Velvet Pocket — Chord Chart',
            fileName: 'Velvet_Pocket_Chord_Chart.pdf',
            category: 'Chord Chart',
            mimeType: 'application/pdf',
            sizeBytes: 36500,
            uploadedBy: 'Maya',
            uploadedAt: '2026-12-21T23:05:00.000Z',
            demoPreset: 'vp-chord-chart',
          },
        ],
        notes: [
          {
            id: 'note-vp-1',
            timestampSec: 2.7,
            author: 'Maya',
            text: 'G13 voicing sounds extra silky with the top E muted.',
            createdAt: '2026-12-21T16:40:00.000Z',
          },
          {
            id: 'note-vp-2',
            timestampSec: 10.9,
            author: 'Devon',
            text: 'Ghost note pickup here before we loop back to Dm9.',
            createdAt: '2026-12-21T23:05:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-vp-1',
            summary: 'Locked in hook lyrics and chord chart PDF',
            author: 'Maya',
            createdAt: '2026-12-21T23:05:00.000Z',
            attachmentNames: ['Velvet Pocket — Chord Chart'],
            changeLabel: 'Initial draft',
            lyricsSnapshot: `Verse 1
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall
Don't rush the turn, let the bassline breathe out slow
We got all night to see where the pocket goes

Hook
Stay in the velvet pocket, hum it low and sweet
Nothing else matters when the snare sits off the beat`,
          },
        ],
      },
      {
        id: 'ver-vp-keys',
        name: 'Late-Night Keys',
        isOfficial: false,
        updatedAt: '2026-12-21T23:50:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'velvet-pocket-keys',
          fileName: 'velvet-pocket-solo-keys.wav',
          durationSec: 16,
        },
        lyrics: `Verse 1 (Rubato)
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall
Hold that suspended chord until the room gets still
Let the quiet say what the rhythm never will`,
        attachments: [
          {
            id: 'att-vpk-voicings',
            title: 'Late-Night Keys Voicings',
            fileName: 'Velvet_Pocket_Keys_Voicings.pdf',
            category: 'Lead Sheet',
            mimeType: 'application/pdf',
            sizeBytes: 31100,
            uploadedBy: 'Sam',
            uploadedAt: '2026-12-21T23:50:00.000Z',
            demoPreset: 'vp-keys-voicings',
          },
        ],
        notes: [
          {
            id: 'note-vpk-1',
            timestampSec: 5.4,
            author: 'Sam',
            text: 'Could open the whole live set with just this solo take.',
            createdAt: '2026-12-21T23:50:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-vpk-1',
            summary: 'Wrote alternate ending lines for solo Rhodes intro',
            author: 'Sam',
            createdAt: '2026-12-21T23:50:00.000Z',
            attachmentNames: ['Late-Night Keys Voicings'],
            changeLabel: '2 lines updated · 1 word trimmed',
            lyricsSnapshot: `Verse 1 (Rubato)
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall
Hold that suspended chord until the room gets still
Let the quiet say what the rhythm never will`,
          },
        ],
      },
      {
        id: 'ver-vp-bridge',
        name: 'Double-Time Bridge',
        isOfficial: false,
        updatedAt: '2026-12-22T12:15:00.000Z',
        audio: {
          kind: 'preset',
          presetId: 'velvet-pocket-bridge',
          fileName: 'velvet-pocket-bridge-demo.wav',
          durationSec: 16,
        },
        lyrics: `Verse 1
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall

Bridge (Lifted)
Step out the doorway, hear the avenue wake up
Spinning the dial till the morning fills the cup`,
        attachments: [
          {
            id: 'att-vpb-bridge',
            title: 'Double-Time Bridge Chart',
            fileName: 'Velvet_Pocket_Bridge_Chart.pdf',
            category: 'Chord Chart',
            mimeType: 'application/pdf',
            sizeBytes: 29400,
            uploadedBy: 'Devon',
            uploadedAt: '2026-12-22T12:15:00.000Z',
            demoPreset: 'vp-bridge-chart',
          },
        ],
        notes: [
          {
            id: 'note-vpb-1',
            timestampSec: 8.0,
            author: 'Devon',
            text: 'Brushed 16th hats bring great lift right here.',
            createdAt: '2026-12-22T12:15:00.000Z',
          },
        ],
        history: [
          {
            id: 'hist-vpb-1',
            summary: 'Added bridge lyric idea and uploaded Em11 chart',
            author: 'Devon',
            createdAt: '2026-12-22T12:15:00.000Z',
            attachmentNames: ['Double-Time Bridge Chart'],
            changeLabel: '3 lines updated',
            lyricsSnapshot: `Verse 1
Amber lamp throwing shadows across the wall
Keys running warm while the midnight raindrops fall

Bridge (Lifted)
Step out the doorway, hear the avenue wake up
Spinning the dial till the morning fills the cup`,
          },
        ],
      },
    ],
  },
];
