import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/NativeSwitch'

/** UISwitch. */
@iOS({ language: 'swift', implementation: { className: 'HybridNativeSwitch' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridNativeSwitch' } })
export declare class NativeSwitch extends View {
  public constructor()
  value: boolean
  enabled: boolean
  /** Track color when on, 0xRRGGBBAA. */
  onTrackColor: number | undefined
  /** UISwitch tintColor (React Native trackColor.false), 0xRRGGBBAA. */
  offTrackColor: number | undefined
  thumbColor: number | undefined
  /** Called with the new value after a user toggle. */
  onValueChange: ((value: boolean) => void) | undefined
}
