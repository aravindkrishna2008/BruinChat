type AnimationType = 'spring' | 'linear' | 'easeInEaseOut' | 'easeIn' | 'easeOut' | 'keyboard'
type AnimationProperty = 'opacity' | 'scaleX' | 'scaleY' | 'scaleXY'

interface LayoutAnimationAnim {
  type?: AnimationType
  property?: AnimationProperty
  duration?: number
  delay?: number
  springDamping?: number
  initialVelocity?: number
}

export interface LayoutAnimationConfig {
  duration: number
  create?: LayoutAnimationAnim
  update?: LayoutAnimationAnim
  delete?: LayoutAnimationAnim
}

let pending: LayoutAnimationConfig | null = null
const CONFIGURATION_TTL_MS = 100

/**
 * React Native's LayoutAnimation, reduced to what NitroUI can honor: a configured animation makes
 * the next FlatList data change apply with UIKit's batch-update animation (rows glide to their new
 * positions, inserted and removed rows fade). UIKit picks the duration and curve; the config's
 * are not applied. Other layout changes are not animated.
 */
export const LayoutAnimation = {
  Types: { spring: 'spring', linear: 'linear', easeInEaseOut: 'easeInEaseOut', easeIn: 'easeIn', easeOut: 'easeOut', keyboard: 'keyboard' } as const,
  Properties: { opacity: 'opacity', scaleX: 'scaleX', scaleY: 'scaleY', scaleXY: 'scaleXY' } as const,
  configureNext(config: LayoutAnimationConfig) {
    pending = config
    // Like React Native, the configuration only applies to the update that follows; a render
    // scheduled from a socket or timer callback can land a frame or two later.
    setTimeout(() => {
      if (pending === config) pending = null
    }, CONFIGURATION_TTL_MS)
  },
}

/** The pending LayoutAnimation configuration, consumed by the first list update that reads it. */
export function takeLayoutAnimation(): LayoutAnimationConfig | null {
  const config = pending
  pending = null
  return config
}
