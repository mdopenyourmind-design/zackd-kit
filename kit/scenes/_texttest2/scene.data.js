// Dữ liệu chữ của cảnh thử _texttest2 (mốc theo tLocal, 6 s). Lời Đức có mốc từng từ giả lập (kiểu voice.json).
// U+202F (khoảng trắng hẹp không ngắt) giữa số và đơn vị → "37,5 °C" là MỘT token.
const N = ' ';

export const TEXT = {
  titles: [
    { kicker: 'Was passiert bei einer', text: '*Entzündung*?', t0: 0.10, t1: 1.60 },
  ],
  captions: [
    { t0: 1.70, t1: 3.80, text: 'Bei der *Entzündungsreaktion* weiten sich ~Blutgefäße~:', words: [
      { w: 'Bei', t0: 1.70, t1: 1.84 }, { w: 'der', t0: 1.84, t1: 1.98 },
      { w: 'Entzündungsreaktion', t0: 1.98, t1: 2.80 },
      { w: 'weiten', t0: 2.82, t1: 3.06 }, { w: 'sich', t0: 3.06, t1: 3.20 },
      { w: 'Blutgefäße:', t0: 3.20, t1: 3.80 },
    ] },
    { t0: 3.92, t1: 5.95, impact: true, text: `37,5${N}°C, 120${N}µm, *50${N}%* mehr Blut.`, words: [
      { w: `37,5${N}°C,`, t0: 3.92, t1: 4.48 }, { w: `120${N}µm,`, t0: 4.48, t1: 5.02 },
      { w: `50${N}%`, t0: 5.06, t1: 5.40 }, { w: 'mehr', t0: 5.40, t1: 5.60 }, { w: 'Blut.', t0: 5.60, t1: 5.95 },
    ] },
  ],
  steps: [
    { t0: 1.70, t1: 5.95, prefix: 'Schritt', items: [{ t: 1.70, text: 'Eindringen' }, { t: 3.0, text: 'Entzündung' }, { t: 4.6, text: 'Abstoßung' }] },
  ],
  labels: [
    { text: 'Blutgefäß', anchor: 'gefaess', t0: 1.80, t1: 2.80, key: 'accentKey2' },
    { text: 'Gewebe (Dermis)', anchor: 'gewebe', t0: 1.95, t1: 2.80 },
  ],
  alerts: [
    { text: 'Kritischer Druck', t0: 2.90, t1: 3.85, y: 420 },
  ],
  counters: [
    { label: 'Körpertemperatur', from: 36.6, to: 37.5, dec: 1, unit: '°C', t0: 3.32, t1: 4.50, y: 490 },
  ],
  compare: [
    { t0: 4.56, t1: 5.95, y: 490, left: { label: 'Haar', value: 70, unit: 'µm' }, right: { label: 'Zellweg', value: 120, unit: 'µm', note: '×1,7' } },
  ],
};
