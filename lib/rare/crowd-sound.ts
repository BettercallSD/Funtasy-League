// Crowd noise made with the Web Audio API — no sound files. Louder, longer
// and brighter the better the goal; a missed sitter gets a groan.

const MUTE_KEY = "rare-muted";
let context: AudioContext | null = null;

export function isMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // storage blocked — the choice just won't persist
  }
}

/** Browsers only allow audio after a tap or key press — call this from one. */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    // no Web Audio — the game works silently
  }
}

/** `level` 0 = groan, 1 (polite) to 5 (stadium erupts). Returns a stop function. */
export function playCrowd(level: number, delaySeconds: number): () => void {
  if (!context || isMuted()) return () => {};
  const sources = renderCrowd(context, level, context.currentTime + delaySeconds);
  return () => {
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
  };
}

/** Schedules the crowd into `ctx` (also usable with an OfflineAudioContext). */
export function renderCrowd(
  ctx: BaseAudioContext,
  level: number,
  start: number,
): AudioScheduledSourceNode[] {
  const groan = level === 0;
  const length = groan ? 1.6 : 1.1 + level * 0.55;
  const sources: AudioScheduledSourceNode[] = [];

  // Keeps dozens of stacked voices from clipping.
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14;
  master.ratio.value = 6;
  const output = ctx.createGain();
  output.gain.value = groan ? 0.8 : 0.6 + level * 0.24;
  master.connect(output).connect(ctx.destination);

  const envelope = (node: AudioNode, peak: number, attack: number) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.setValueAtTime(peak, start + length * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    node.connect(gain).connect(master);
  };

  // The stadium roar underneath.
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    const t = i / ctx.sampleRate;
    data[i] = (Math.random() * 2 - 1) * (0.75 + 0.25 * Math.sin(t * (6 + level * 3)));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.7;
  band.frequency.setValueAtTime(groan ? 500 : 800, start);
  band.frequency.linearRampToValueAtTime(groan ? 220 : 1100 + level * 150, start + length * 0.4);
  noise.connect(band);
  envelope(band, groan ? 0.25 : 0.12 + level * 0.07, 0.2);
  sources.push(noise);

  // Voices: buzzy tones pushed through mouth-shaped filters that open from
  // "yeh" to "aah" (or sink to "ohh" for a groan).
  const mouth = ctx.createGain();
  const formants = groan
    ? [
        [500, 420, 0.9],
        [1000, 750, 0.5],
      ]
    : [
        [420, 800, 1],
        [2100, 1250, 0.7],
        [2900, 2600, 0.3],
      ];
  for (const [from, to, amount] of formants) {
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.Q.value = 5;
    formant.frequency.setValueAtTime(from, start);
    formant.frequency.linearRampToValueAtTime(to, start + 0.35);
    const gain = ctx.createGain();
    gain.gain.value = amount;
    mouth.connect(formant).connect(gain);
    envelope(gain, 1, groan ? 0.3 : 0.12);
  }

  const voices = groan ? 18 : 10 + level * 9;
  for (let i = 0; i < voices; i += 1) {
    const pitch = groan ? 100 + Math.random() * 90 : 170 + Math.random() * 280;
    const onset = start + Math.random() * 0.22;
    const voice = ctx.createOscillator();
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime(pitch * (groan ? 1.1 : 0.8), onset);
    voice.frequency.linearRampToValueAtTime(pitch * (groan ? 0.95 : 1.15), onset + 0.3);
    voice.frequency.linearRampToValueAtTime(pitch * (groan ? 0.7 : 0.95), start + length);

    const wobble = ctx.createOscillator();
    wobble.frequency.value = 4 + Math.random() * 4;
    const depth = ctx.createGain();
    depth.gain.value = pitch * 0.035;
    wobble.connect(depth).connect(voice.frequency);

    const share = ctx.createGain();
    share.gain.value = 1.6 / voices;
    voice.connect(share).connect(mouth);
    sources.push(voice, wobble);
  }

  for (const source of sources) {
    source.start(start);
    source.stop(start + length);
  }
  return sources;
}

/** Short physical match foley (boot thud, post clang, net swish), reusing the unlocked AudioContext. */
export function playShotFoley(event: "kick" | "post" | "net" | "miss", power = 1): void {
  if (!context || isMuted()) return;
  const ctx = context;
  const now = ctx.currentTime;

  if (event === "kick" || event === "miss") {
    // Low leather-on-boot thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(event === "miss" ? 135 : 150 + power * 30, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.11);
    gain.gain.setValueAtTime(Math.min(0.32, 0.14 + power * 0.14), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // Crisp strike snap
    const snapLen = Math.ceil(ctx.sampleRate * 0.045);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i += 1) {
      snapData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / snapLen, 2.5);
    }
    const snap = ctx.createBufferSource();
    snap.buffer = snapBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 950;
    hp.Q.value = 1.2;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(Math.min(0.18, 0.06 + power * 0.09), now);
    snap.connect(hp).connect(snapGain).connect(ctx.destination);
    snap.start(now);
    return;
  }

  if (event === "post") {
    // Ringing hollow metal goalpost clang (two inharmonic partials)
    for (const [freq, amp, dur] of [
      [540, 0.22, 0.55],
      [1128, 0.12, 0.34],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + dur);
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
    return;
  }

  // Nylon net whip / ripple swish
  const dur = 0.28 + power * 0.14;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    const p = i / data.length;
    data[i] = (Math.random() * 2 - 1) * Math.sin(p * Math.PI) * (1 - p * 0.5);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1600, now);
  bp.frequency.exponentialRampToValueAtTime(520, now + dur);
  bp.Q.value = 1.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.min(0.24, 0.08 + power * 0.12), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(bp).connect(gain).connect(ctx.destination);
  src.start(now);
}
