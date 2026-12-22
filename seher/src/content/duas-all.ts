/** Every dua: the core collection first, then the library arranged by occasion. */
import { CORE_DUAS } from "./duas";
import { LIBRARY_DUAS } from "./duas-library";
import type { DuaEntry } from "./duas-model";

export const DUAS: DuaEntry[] = [...CORE_DUAS, ...LIBRARY_DUAS];

export function duaById(id: string): DuaEntry | undefined {
  return DUAS.find((x) => x.id === id);
}
