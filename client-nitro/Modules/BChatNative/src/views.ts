import { processColor, registerView, viewPropsSetters, type ColorValue, type SharedViewProps } from 'nitro-ui-renderer'
import { NativeActivityIndicator } from './NativeActivityIndicator.nitro'
import { NativeBlurView } from './NativeBlurView.nitro'
import { NativeDashedBorder } from './NativeDashedBorder.nitro'
import { NativeSwitch } from './NativeSwitch.nitro'

export interface ActivityIndicatorHostProps extends Omit<SharedViewProps, 'children'> {
  animating?: boolean
  hidesWhenStopped?: boolean
  color?: ColorValue
  size?: 'small' | 'large'
}

export interface SwitchHostProps extends Omit<SharedViewProps, 'children'> {
  value?: boolean
  enabled?: boolean
  onTrackColor?: ColorValue
  offTrackColor?: ColorValue
  thumbColor?: ColorValue
  onValueChange?: (value: boolean) => void
}

export interface DashedBorderHostProps extends Omit<SharedViewProps, 'children'> {
  strokeColor?: ColorValue
  lineWidth?: number
  radius?: number
  dotted?: boolean
}

export interface BlurHostProps extends SharedViewProps {
  intensity?: number
  tint?: string
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BChatActivityIndicator: { view: NativeActivityIndicator; props: ActivityIndicatorHostProps }
    BChatSwitch: { view: NativeSwitch; props: SwitchHostProps }
    BChatBlurView: { view: NativeBlurView; props: BlurHostProps }
    BChatDashedBorder: { view: NativeDashedBorder; props: DashedBorderHostProps }
  }
}

const color = (value: ColorValue | undefined) => (value === undefined ? undefined : processColor(value))

export const ActivityIndicatorHost = registerView('BChatActivityIndicator', () => new NativeActivityIndicator(), {
  ...viewPropsSetters,
  animating: (view, value) => { view.animating = value ?? true },
  hidesWhenStopped: (view, value) => { view.hidesWhenStopped = value ?? true },
  color: (view, value) => { view.color = color(value) },
  size: (view, value) => { view.size = value ?? 'small' },
})

export const SwitchHost = registerView('BChatSwitch', () => new NativeSwitch(), {
  ...viewPropsSetters,
  value: (view, value) => { view.value = value ?? false },
  enabled: (view, value) => { view.enabled = value ?? true },
  onTrackColor: (view, value) => { view.onTrackColor = color(value) },
  offTrackColor: (view, value) => { view.offTrackColor = color(value) },
  thumbColor: (view, value) => { view.thumbColor = color(value) },
  onValueChange: (view, value) => { view.onValueChange = value },
})

export const BlurHost = registerView('BChatBlurView', () => new NativeBlurView(), {
  ...viewPropsSetters,
  intensity: (view, value) => { view.intensity = value ?? 50 },
  tint: (view, value) => { view.tint = value ?? 'default' },
})

export const DashedBorderHost = registerView('BChatDashedBorder', () => new NativeDashedBorder(), {
  ...viewPropsSetters,
  strokeColor: (view, value) => { view.strokeColor = value === undefined ? 0x000000ff : processColor(value) },
  lineWidth: (view, value) => { view.lineWidth = value ?? 1 },
  radius: (view, value) => { view.radius = value ?? 0 },
  dotted: (view, value) => { view.dotted = value ?? false },
})
