// Web names the Expo code uses, typed against the NitroUI runtime.
// FormData is installed by ./installFormData.
import type { FilePart } from "./installFormData";

type FetchResult = Awaited<ReturnType<typeof fetch>>;

declare global {
  type RequestInit = NonNullable<Parameters<typeof fetch>[1]>;
  // The Expo code reads JSON bodies untyped, as RN's lib types do.
  type Response = Omit<FetchResult, "json"> & { json(): Promise<any> };
  interface FormData {
    append(name: string, value: string | FilePart): void;
    forEach(callback: (value: string | FilePart, name: string) => void): void;
  }
  var FormData: { new (): FormData; prototype: FormData };
}

export {};
