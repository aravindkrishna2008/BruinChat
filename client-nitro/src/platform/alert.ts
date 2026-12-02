// STUB: owned by F1
export type AlertButton = { text: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void };

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]): void {
    console.warn(`[Alert stub] ${title}${message ? `: ${message}` : ""}`, buttons?.map((b) => b.text).join(", ") ?? "");
  },
};

export async function showActionSheet(_options: {
  title?: string;
  message?: string;
  options: { text: string; style?: "default" | "cancel" | "destructive" }[];
}): Promise<number | null> {
  return null;
}
