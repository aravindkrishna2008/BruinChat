import type { FontAsset } from 'nitro-ui-renderer'
import Quicksand_500Medium from '../assets/fonts/Quicksand_500Medium.ttf'
import Quicksand_600SemiBold from '../assets/fonts/Quicksand_600SemiBold.ttf'
import Quicksand_700Bold from '../assets/fonts/Quicksand_700Bold.ttf'

/** Bundled faces, keyed by the @expo-google-fonts/quicksand family names the Expo client uses. */
export const bundledFonts: Record<string, FontAsset> = {
  Quicksand_500Medium,
  Quicksand_600SemiBold,
  Quicksand_700Bold,
}

/** Resolves an RN `fontFamily` to a bundled face; unknown families fall back to the system font. */
export function resolveFont(fontFamily: string): FontAsset | undefined {
  return bundledFonts[fontFamily]
}
