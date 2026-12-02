import { bchatNative } from '../ui/native'

export interface AlertButton {
  text?: string
  style?: 'default' | 'cancel' | 'destructive'
  onPress?: (value?: string) => void
}

export interface ActionSheetOption {
  text: string
  style?: 'default' | 'cancel' | 'destructive'
}

export interface ActionSheetOptions {
  title?: string
  message?: string
  options: ActionSheetOption[]
}

/** React Native's Alert, presented with UIAlertController. */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], _options?: { cancelable?: boolean }) {
    const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }]
    const native = list.map((button) => ({ text: button.text ?? 'OK', style: button.style ?? 'default' }))
    bchatNative().alert(title, message, native).then(
      (index) => list[index]?.onPress?.(),
      (error) => console.error('Alert failed', error),
    )
  },
}

/** An action sheet; resolves with the chosen option's index, or null when dismissed without a choice. */
export async function showActionSheet(options: ActionSheetOptions): Promise<number | null> {
  const native = options.options.map((option) => ({ text: option.text, style: option.style ?? 'default' }))
  const index = await bchatNative().actionSheet(options.title, options.message, native)
  return index >= 0 ? index : null
}
