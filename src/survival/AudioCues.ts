type Cue = "attack" | "hit" | "feed" | "hurt" | "dawn" | "dodge";

export class AudioCues {
  private context: AudioContext | null = null;

  unlock(): void {
    const context = this.ensure();
    if (context.state === "suspended") void context.resume();
  }

  play(cue: Cue): void {
    try {
      this.playCue(cue);
    } catch {
      // Sound is optional. A blocked audio context must not stop the game.
    }
  }

  private playCue(cue: Cue): void {
    const context = this.ensure();
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    if (cue === "feed") {
      this.tone(context, now, 140, 0.18, 0.05, "sine");
      this.tone(context, now + 0.12, 92, 0.28, 0.045, "sine");
      return;
    }
    if (cue === "dawn") {
      this.tone(context, now, 220, 0.4, 0.04, "triangle");
      this.tone(context, now + 0.18, 174, 0.5, 0.035, "triangle");
      return;
    }
    if (cue === "dodge") {
      this.tone(context, now, 180, 0.08, 0.03, "sine");
      return;
    }
    if (cue === "hurt") {
      this.tone(context, now, 90, 0.16, 0.06, "sawtooth");
      return;
    }
    if (cue === "hit") {
      this.tone(context, now, 70, 0.1, 0.05, "square");
      return;
    }
    this.tone(context, now, 160, 0.07, 0.04, "square");
  }

  private ensure(): AudioContext {
    if (!this.context) this.context = new AudioContext();
    return this.context;
  }

  private tone(
    context: AudioContext,
    start: number,
    frequency: number,
    duration: number,
    gainValue: number,
    type: OscillatorType,
  ): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }
}
