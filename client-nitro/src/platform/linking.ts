// STUB: owned by F1
import { Linking as NitroLinking } from "nitro-ui-core";

export const Linking = {
  openURL(url: string): Promise<void> {
    return NitroLinking.openURL(url);
  },
};
