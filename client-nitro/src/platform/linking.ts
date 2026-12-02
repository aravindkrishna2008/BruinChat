import { Linking as NitroLinking } from 'nitro-ui-core'

/** React Native's Linking (openURL only, which is all BChat uses: mailto: and https:). */
export const Linking = {
  openURL(url: string): Promise<void> {
    return NitroLinking.openURL(url)
  },
}
