/**
 * Reanimated-style animated numbers for NitroUI, which only has fire-and-forget UIView animations.
 * Values step on a requestAnimationFrame loop (JS runs on the UI thread here), and reactions write
 * them to native views once per frame, so an animation can be read, interrupted, retargeted or
 * driven by a gesture mid-flight, as with shared values.
 */

export type EasingFunction = (t: number) => number

/** React Native's Easing, for the curves BChat uses. */
export const Easing = {
  linear: (t: number) => t,
  quad: (t: number) => t * t,
  cubic: (t: number) => t * t * t,
  out: (easing: EasingFunction): EasingFunction => (t) => 1 - easing(1 - t),
  inOut: (easing: EasingFunction): EasingFunction => (t) => (t < 0.5 ? easing(t * 2) / 2 : 1 - easing((1 - t) * 2) / 2),
}

export interface TimingConfig { duration: number; easing?: EasingFunction }
/** Reanimated's withSpring physics; mass defaults to 1, rest thresholds match Reanimated's. */
export interface SpringConfig { damping: number; stiffness: number; mass?: number; velocity?: number }
/** Reanimated's withDecay: `velocity` in units per second, slowing by `deceleration` per millisecond. */
export interface DecayConfig { velocity: number; deceleration?: number; clamp?: [number, number] }

type Done = (finished: boolean) => void
type Step = (now: number) => boolean

const running = new Map<AnimatedValue, { step: Step; done?: Done }>()
const dirty = new Set<Reaction>()
let frame: number | null = null
let batching = 0

type Reaction = () => void

function flush() {
  if (batching) return
  for (const reaction of [...dirty]) {
    dirty.delete(reaction)
    reaction()
  }
}

/** Runs `fn`, applying each affected reaction once afterwards. */
export function batch(fn: () => void) {
  batching++
  try {
    fn()
  } finally {
    batching--
    flush()
  }
}

function tick() {
  frame = null
  const now = performance.now()
  const finished: { done?: Done }[] = []
  batch(() => {
    for (const [value, animation] of [...running]) {
      if (running.get(value) !== animation) continue
      if (animation.step(now)) {
        running.delete(value)
        finished.push(animation)
      }
    }
  })
  if (running.size) frame = requestAnimationFrame(tick)
  for (const animation of finished) animation.done?.(true)
}

function schedule() {
  frame ??= requestAnimationFrame(tick)
}

export class AnimatedValue {
  private current: number
  private velocityValue = 0
  readonly reactions = new Set<Reaction>()

  constructor(initial: number) {
    this.current = initial
  }

  get value(): number {
    return this.current
  }

  /** Sets the value now, stopping any animation (its callback gets `false`). */
  set value(next: number) {
    this.stop()
    this.write(next)
  }

  /** Units per second of the running animation, or 0. */
  get velocity(): number {
    return running.has(this) ? this.velocityValue : 0
  }

  get isAnimating(): boolean {
    return running.has(this)
  }

  stop() {
    const animation = running.get(this)
    if (!animation) return
    running.delete(this)
    animation.done?.(false)
  }

  timing(to: number, { duration, easing = Easing.inOut(Easing.quad) }: TimingConfig, done?: Done) {
    const from = this.current
    let start: number | null = null
    this.start((now) => {
      start ??= now
      const t = duration > 0 ? Math.min(1, (now - start) / duration) : 1
      this.write(from + (to - from) * easing(t))
      return t >= 1
    }, done)
  }

  spring(to: number, { damping, stiffness, mass = 1, velocity }: SpringConfig, done?: Done) {
    let v = velocity ?? this.velocity
    let last: number | null = null
    this.start((now) => {
      const elapsed = Math.min(64, last === null ? 16 : now - last)
      last = now
      let x = this.current
      for (let ms = 0; ms < elapsed; ms++) {
        const acceleration = (-stiffness * (x - to) - damping * v) / mass
        v += acceleration / 1000
        x += v / 1000
      }
      this.velocityValue = v
      const resting = Math.abs(v) < 2 && Math.abs(x - to) < 0.01
      this.write(resting ? to : x)
      return resting
    }, done)
  }

  decay({ velocity, deceleration = 0.998, clamp }: DecayConfig, done?: Done) {
    let v = velocity
    let last: number | null = null
    this.start((now) => {
      const elapsed = Math.min(64, last === null ? 16 : now - last)
      last = now
      v *= Math.pow(deceleration, elapsed)
      this.velocityValue = v
      let x = this.current + (v * elapsed) / 1000
      let stopped = Math.abs(v) < 1
      if (clamp && (x < clamp[0] || x > clamp[1])) {
        x = Math.min(clamp[1], Math.max(clamp[0], x))
        stopped = true
      }
      this.write(x)
      return stopped
    }, done)
  }

  private start(step: Step, done?: Done) {
    this.stop()
    running.set(this, { step, done })
    schedule()
  }

  private write(next: number) {
    if (next === this.current) return
    this.current = next
    for (const reaction of this.reactions) dirty.add(reaction)
    flush()
  }
}

/** Calls `apply` now and whenever any of `values` changes (once per frame). Returns an unsubscribe. */
export function react(values: readonly AnimatedValue[], apply: () => void): () => void {
  const reaction: Reaction = () => apply()
  for (const value of values) value.reactions.add(reaction)
  apply()
  return () => {
    dirty.delete(reaction)
    for (const value of values) value.reactions.delete(reaction)
  }
}

/** React Native's interpolate with clamping at both ends. `input` must increase. */
export function interpolate(value: number, input: readonly number[], output: readonly number[]): number {
  if (value <= input[0]) return output[0]
  for (let i = 1; i < input.length; i++) {
    if (value <= input[i]) {
      const t = (value - input[i - 1]) / (input[i] - input[i - 1])
      return output[i - 1] + (output[i] - output[i - 1]) * t
    }
  }
  return output[output.length - 1]
}
