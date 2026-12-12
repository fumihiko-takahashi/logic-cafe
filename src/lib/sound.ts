// 効果音。音の素材は持たず、その場で合成する（ファイルを読み込まないので、オフラインでも鳴る）。
// 設定で「鳴らす」にしたときだけ鳴る（初期値は鳴らさない）。
import { getData } from '../store/store';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (!getData().settings.sound) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** カップを受け皿に置く音：陶器の小さな「コトン」 */
export function playCup(force = false): void {
  const a = force ? forceAudio() : audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  const out = a.createGain();
  out.gain.value = 0.22;
  out.connect(a.destination);
  // 陶器の響き：いくつかの高い音が、それぞれ違う速さで消えていく
  for (const [f, g, d] of [[1760, 0.5, 0.32], [2730, 0.32, 0.22], [4170, 0.18, 0.14], [5900, 0.08, 0.08]] as const) {
    const o = a.createOscillator();
    const e = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + 0.003);
    e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(e).connect(out);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  // 置いたときの、やわらかい低い音
  const o = a.createOscillator();
  const e = a.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(110, t + 0.09);
  e.gain.setValueAtTime(0.5, t);
  e.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(e).connect(out);
  o.start(t);
  o.stop(t + 0.12);
}

/** ページをめくる音：紙がこすれる「サッ」 */
export function playPage(force = false): void {
  const a = force ? forceAudio() : audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  const len = 0.32;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  bp.frequency.setValueAtTime(2600, t);
  bp.frequency.exponentialRampToValueAtTime(700, t + len);
  const e = a.createGain();
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(0.16, t + 0.06);
  e.gain.linearRampToValueAtTime(0.06, t + 0.16);
  e.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(e).connect(a.destination);
  src.start(t);
  src.stop(t + len);
}

/** 設定画面の試し聞き用（設定を切り替えた直後でも鳴らす） */
function forceAudio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
