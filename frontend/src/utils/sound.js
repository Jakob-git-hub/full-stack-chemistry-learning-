// ---------------------------------------------------------------------------
// Das Klacken, wenn zwei Teile ineinanderstecken. Die Welle wird einmal
// ausgerechnet: ein harter Anschlag (gefiltertes Rauschen, 20 ms), darunter der
// Korpus der Kugel (Dreieckston, der in der Tonhöhe fällt).
//
// Bewusst kein AudioContext: Ihn zu öffnen hält die Seite an, und zwar genau in
// dem Moment, in dem das erste Atom einrastet. Ein Audio-Element tut das nicht.
// ---------------------------------------------------------------------------
const RATE = 22050;
const LENGTH = 0.11;

/** Abtastwerte von −1 bis 1. */
export function strike() {
  const samples = new Float32Array(Math.round(RATE * LENGTH));
  const cutoff = 2 * Math.sin((Math.PI * 2600) / RATE);
  let [low, band, phase] = [0, 0, 0];
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE;
    const noise = t < 0.02 ? (Math.random() * 2 - 1) * (1 - t / 0.02) ** 3 : 0;
    low += cutoff * band;
    band += cutoff * (noise - low - 0.8 * band);
    phase += (190 + 230 * Math.exp(-t / 0.018)) / RATE;
    const triangle = 4 * Math.abs((phase % 1) - 0.5) - 1;
    const fade = Math.min(1, (LENGTH - t) / 0.01);
    samples[i] = Math.max(-1, Math.min(1, (band * 0.42 + triangle * 0.2 * Math.exp(-t / 0.024)) * fade));
  }
  return samples;
}

function toWav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => view.setInt16(44 + i * 2, value * 32767, true));
  return new Blob([view], { type: "audio/wav" });
}

let source = null;

export function klack({ pitch = 1, volume = 1 } = {}) {
  if (typeof Audio === "undefined" || !URL.createObjectURL) return;
  source ??= URL.createObjectURL(toWav(strike()));
  const player = new Audio(source);
  player.volume = volume;
  player.preservesPitch = false;
  player.playbackRate = pitch;
  // Ton ist Beiwerk: Verbietet ihn der Browser, geht alles genauso weiter.
  player.play()?.catch?.(() => {});
}
