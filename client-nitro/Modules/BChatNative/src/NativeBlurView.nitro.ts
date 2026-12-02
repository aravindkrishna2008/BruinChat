import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeBlurView'

/** UIVisualEffectView with a blur whose strength follows expo-blur's `intensity`. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeBlurView' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeBlurView' } })
export declare class NativeBlurView extends View {
  public constructor()
  /** 0 to 100. */
  intensity: number
  /** An expo-blur tint such as `light`, `dark`, `default`, `extraLight`, `regular`, `prominent` or a `systemMaterial` variant. */
  tint: string
}
