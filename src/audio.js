const files = import.meta.glob('../ios/SnakeClash/Audio/*.wav', { eager: true, query: '?url', import: 'default' });
const clips = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop().slice(0, -4), url]));

export class GameAudio {
  constructor(muted) {
    this.muted = muted;
    this.music = new Audio(clips.ambient);
    this.music.loop = true;
    this.music.volume = .45;
    this.music.preload = 'none';
    this.voices = new Map();
    this.nextDot = 0;
    this.dot = 0;
  }

  playVoice(voice) { voice.play().catch(() => {}); }

  sync(playing) {
    if (!this.muted && playing) {
      if (this.music.paused) this.playVoice(this.music);
    } else {
      this.music.pause();
      for (const voice of this.voices.values()) voice.pause();
    }
  }

  play(name) {
    if (this.muted || !Object.hasOwn(clips, name)) return;
    let voice = this.voices.get(name);
    if (!voice) {
      voice = new Audio(clips[name]);
      voice.volume = name.startsWith('dot-') ? .46 : .68;
      this.voices.set(name, voice);
    }
    voice.currentTime = 0;
    this.playVoice(voice);
  }

  playDot() {
    const now = performance.now();
    if (now < this.nextDot) return;
    this.nextDot = now + 100;
    this.play(`dot-${this.dot++ % 6}`);
  }
}
