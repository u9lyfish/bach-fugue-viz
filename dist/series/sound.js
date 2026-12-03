const limit = (value, low, high) => Math.min(high, Math.max(low, value));

function within(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Audio took too long to start")), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The fallback plays the same quarter-note events as the pre-rendered native player.
class LiveClock {
  constructor(context, score, start, ended) {
    this.context = context;
    this.score = score;
    this.origin = context.currentTime - start * score.quarterSeconds;
    this.nodes = new Set();
    this.tracks = score.voices.map((notes, voice) => {
      const register = voice / Math.max(1, score.voices.length - 1);
      const real = new Float32Array(6);
      const imag = new Float32Array([0, 1, .37 - .13 * register, .13 + .06 * register, .055, .022]);
      const shape = context.createPeriodicWave(real, imag, {disableNormalization: true});
      const pan = context.createStereoPanner ? context.createStereoPanner() : context.createGain();
      if (pan.pan) pan.pan.value = -.32 + .64 * register;
      pan.connect(context.destination);
      // A late start can land in a tied note or a chord spanning the chosen bar.
      let cursor = notes.findIndex(note => note[0] + note[1] > start);
      if (cursor === -1) cursor = notes.length;
      return {notes, cursor, shape, pan};
    });
    this.tick();
    this.timer = setInterval(() => {
      if (this.time >= score.duration) ended();
      else this.tick();
    }, 65);
  }

  get time() {
    return limit((this.context.currentTime - this.origin) / this.score.quarterSeconds,
                 0, this.score.duration);
  }

  tick() {
    const {context, score} = this;
    const now = context.currentTime;
    const horizon = (now + .32 - this.origin) / score.quarterSeconds;
    for (const track of this.tracks) {
      while (track.cursor < track.notes.length && track.notes[track.cursor][0] <= horizon) {
        const [start, duration, key] = track.notes[track.cursor++];
        const original = this.origin + start * score.quarterSeconds;
        const end = original + duration * score.quarterSeconds;
        if (end <= now) continue;
        const begin = Math.max(now, original);
        const attack = Math.min(.022, (end - begin) * .3);
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.setPeriodicWave(track.shape);
        oscillator.frequency.value = 440 * 2 ** ((key - 69) / 12);
        volume.gain.setValueAtTime(0, begin);
        volume.gain.linearRampToValueAtTime(.20, begin + attack);
        volume.gain.linearRampToValueAtTime(.15, end);
        volume.gain.linearRampToValueAtTime(0, end + .06);
        oscillator.connect(volume);
        volume.connect(track.pan);
        oscillator.onended = () => {
          oscillator.disconnect();
          volume.disconnect();
          this.nodes.delete(oscillator);
        };
        this.nodes.add(oscillator);
        oscillator.start(begin);
        oscillator.stop(end + .06);
      }
    }
  }

  stop() {
    clearInterval(this.timer);
    for (const track of this.tracks) track.pan.disconnect();
    for (const node of this.nodes) {
      try { node.stop(); } catch { /* the scheduled release may just have completed */ }
    }
    this.nodes.clear();
  }
}

export class Sound {
  constructor(onEnd = () => {}, onError = () => {}, onPause = onError) {
    this.onEnd = onEnd;
    this.onError = onError;
    this.onPause = onPause;
    this.audio = new Audio();
    this.audio.preload = "none";
    this.audio.setAttribute("playsinline", "");
    this.epoch = 0;
    this.position = 0;
    this.mode = null;
    this.audio.addEventListener("ended", () => {
      if (this.mode === "media" && this.audio.ended) this.finish();
    });
    this.audio.addEventListener("pause", () => {
      if (this.mode === "media" && this.started && this.audio.paused &&
          !this.audio.ended && !this.audio.error) {
        this.pause();
        this.onPause();
      }
    });
    this.audio.addEventListener("error", () => {
      if (this.mode === "media" && this.started && this.audio.error) {
        const at = this.time;
        const token = this.epoch;
        this.startLive(at, token).catch(error => {
          if (token === this.epoch) { this.pause(); this.onError(error); }
        });
      }
    });
  }

  load(id, score) {
    this.pause();
    this.download?.abort();
    if (this.audio.hasAttribute("src")) {
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    if (this.blobURL) URL.revokeObjectURL(this.blobURL);
    this.blobURL = null;
    this.score = score;
    this.position = 0;
    this.remote = new URL("./audio/" + encodeURIComponent(id) + ".mp3", import.meta.url).href;
    const download = new AbortController();
    this.download = download;
    // A Blob URL permits native seeking even on a static host without HTTP byte ranges.
    this.blobReady = fetch(this.remote, {signal: download.signal}).then(response => {
      if (!response.ok) throw new Error("Audio file unavailable");
      return response.arrayBuffer();
    }).then(bytes => {
      if (!download.signal.aborted) {
        this.blobURL = URL.createObjectURL(new Blob([bytes], {type: "audio/mpeg"}));
        return this.blobURL;
      }
    }).catch(() => null);
  }

  // May also be called directly inside a navigation gesture before awaiting a score fetch.
  prime() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return Promise.resolve(false);
      if (!this.context) {
        this.context = new Context();
        this.context.addEventListener?.("statechange", () => {
          if (this.mode === "live" && this.context.state !== "running") {
            this.pause();
            this.onPause();
          }
        });
      }
      return (this.context.state === "running" ? Promise.resolve() : this.context.resume())
        .then(() => this.context.state === "running", () => false);
    } catch { return Promise.resolve(false); }
  }

  get time() {
    if (this.mode === "live") return this.live.time;
    if (this.mode === "media" && this.started && !this.audio.seeking && this.audio.readyState >= 2) {
      const seconds = this.audio.currentTime;
      if (Number.isFinite(seconds)) {
        this.position = limit(seconds / this.score.quarterSeconds, 0, this.score.duration);
      }
    }
    return this.position;
  }

  get playing() {
    return !!this.started && (this.mode === "live" ||
           (this.mode === "media" && !this.audio.paused && !this.audio.ended));
  }

  pause() {
    this.position = this.time;
    this.epoch++;
    this.mode = null;
    this.started = false;
    this.audio.pause();
    this.audio.muted = false;
    if (this.live) { this.live.stop(); this.live = null; }
  }

  finish() {
    this.pause();
    this.position = this.score.duration;
    this.onEnd();
  }

  async startLive(quarter, token, ready = this.prime()) {
    if (token !== this.epoch) return false;
    this.mode = null;
    this.started = false;
    this.audio.pause();
    this.audio.muted = false;
    if (!(await within(ready, 1800))) throw new Error("The audio device is unavailable");
    if (token !== this.epoch) return false;
    this.live = new LiveClock(this.context, this.score, quarter, () => {
      if (this.epoch === token && this.mode === "live") this.finish();
    });
    this.mode = "live";
    this.started = true;
    return true;
  }

  async play(quarter = this.time) {
    if (!this.score) throw new Error("Select a score before playing");
    this.pause();
    const token = this.epoch;
    const score = this.score;
    const start = limit(Number(quarter) || 0, 0, score.duration);
    const seconds = start * score.quarterSeconds;
    this.position = start;
    const ready = this.prime();
    const first = this.blobURL || this.remote;
    let lastSource;
    const attempt = async src => {
      lastSource = src;
      const streaming = src === this.remote;
      if (this.audio.src !== src) this.audio.src = src;
      this.mode = "media";
      // A server without byte ranges may accept play() but start at zero. Keep the
      // unverified remote seek silent until decoded media reaches the requested bar.
      this.audio.muted = streaming && seconds > .05;
      const seek = () => {
        if (token !== this.epoch || this.mode !== "media") return;
        try { this.audio.currentTime = seconds; } catch { /* Wait for metadata. */ }
      };
      this.audio.addEventListener("loadedmetadata", seek, {once: true});
      try {
        seek();
        const began = performance.now();
        // Keep this call in the same gesture turn as selecting Play on a phone.
        await within(this.audio.play(), streaming ? 1500 : 3600);
        const confirmUntil = performance.now() + (streaming ? 240 : 650);
        while (token === this.epoch) {
          const delta = this.audio.currentTime - seconds;
          const elapsed = (performance.now() - began) / 1000;
          if (this.audio.readyState >= 2 && !this.audio.seeking &&
              delta >= -.095 && delta <= Math.min(.85, elapsed + .12)) break;
          if (performance.now() >= confirmUntil) throw new Error("The player did not seek");
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        if (token !== this.epoch) return false;
        this.audio.muted = false;
        if (this.audio.paused) await within(this.audio.play(), 450);
        if (token !== this.epoch) return false;
        this.started = true;
        return true;
      } catch (error) {
        if (token === this.epoch) {
          this.mode = null;
          this.audio.pause();
          this.audio.muted = false;
        }
        throw error;
      } finally {
        this.audio.removeEventListener("loadedmetadata", seek);
      }
    };
    try {
      return await attempt(first);
    } catch {
      if (token !== this.epoch) return false;
      if (this.blobURL && this.blobURL !== lastSource) {
        try { return await attempt(this.blobURL); }
        catch { if (token !== this.epoch) return false; }
      }
      try {
        return await this.startLive(start, token, ready);
      } catch (error) {
        if (token !== this.epoch) return false;
        const buffered = await within(this.blobReady, 1500).catch(() => null);
        if (token !== this.epoch) return false;
        if (buffered && buffered !== lastSource) return attempt(buffered);
        throw error;
      }
    }
  }

  dispose() {
    this.pause();
    this.download?.abort();
    this.audio.removeAttribute("src");
    this.audio.load();
    if (this.blobURL) URL.revokeObjectURL(this.blobURL);
    this.blobURL = null;
    this.context?.close().catch(() => {});
  }
}
