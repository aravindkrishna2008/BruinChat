// Minimal FormData accepted by nitro-networking's fetch (its RequestFormData
// shape). File parts use RN-style { uri, name, type }; the native transport
// reads file:// URIs directly.
export type FilePart = { uri: string; name?: string; type?: string };

class FormDataShim {
  private readonly parts: Array<[string, string | FilePart]> = [];
  append(name: string, value: string | FilePart): void {
    this.parts.push([name, value]);
  }
  forEach(callback: (value: string | FilePart, name: string) => void): void {
    for (const [name, value] of this.parts) callback(value, name);
  }
}

const globals = globalThis as Record<string, unknown>;
if (typeof globals.FormData === "undefined") globals.FormData = FormDataShim;
export {};
