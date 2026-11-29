import { Extension, type Editor, type Range } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { foldText } from "@/lib/domain/notes";

/* ------------------------------------------------------------------ */
/* [[Wiki links]] — decorated and clickable, stored as plain text       */
/* ------------------------------------------------------------------ */

const WIKI_RE = /\[\[([^\[\]\n|]{1,200})(?:\|([^\[\]\n]{0,200}))?\]\]/g;

export interface WikiLinkOptions {
  /** Returns true when a note with this title exists (styles broken links differently). */
  exists: (title: string) => boolean;
  onOpen: (title: string) => void;
}

function decorate(doc: PMNode, exists: (t: string) => boolean): DecorationSet {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const m of node.text.matchAll(WIKI_RE)) {
      const from = pos + (m.index ?? 0);
      const title = m[1]!.trim();
      decos.push(
        Decoration.inline(from, from + m[0].length, {
          class: exists(title) ? "wiki-link" : "wiki-link wiki-link-missing",
          "data-wiki-title": title,
          title: exists(title) ? `Open “${title}” (Ctrl/⌘-click)` : `No note called “${title}” yet (Ctrl/⌘-click to create it)`,
        }),
      );
    }
  });
  return DecorationSet.create(doc, decos);
}

export const WikiLinks = Extension.create<WikiLinkOptions>({
  name: "wikiLinks",
  addOptions() {
    return { exists: () => false, onOpen: () => undefined };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const key = new PluginKey("wikiLinks");
    return [
      new Plugin({
        key,
        state: {
          init: (_, { doc }) => decorate(doc, options.exists),
          apply: (tr, old) => (tr.docChanged || tr.getMeta(key) ? decorate(tr.doc, options.exists) : old.map(tr.mapping, tr.doc)),
        },
        props: {
          decorations(state) {
            return key.getState(state) as DecorationSet;
          },
          // Ctrl/⌘-click opens the link; a plain click keeps editing the text.
          handleClick(_view, _pos, event) {
            const el = (event.target as HTMLElement | null)?.closest?.("[data-wiki-title]");
            if (!el || !(event.metaKey || event.ctrlKey)) return false;
            options.onOpen(el.getAttribute("data-wiki-title") ?? "");
            return true;
          },
        },
      }),
    ];
  },
});

/** Re-runs link decoration (e.g. after a linked note was created). */
export function refreshWikiLinks(editor: Editor) {
  editor.view.dispatch(editor.state.tr.setMeta(new PluginKey("wikiLinks"), true));
}

/* ------------------------------------------------------------------ */
/* Slash commands                                                       */
/* ------------------------------------------------------------------ */

export interface SlashItem {
  id: string;
  title: string;
  hint: string;
  keywords: string;
  run: (editor: Editor, range: Range) => void;
}

export interface SlashState {
  items: SlashItem[];
  rect: DOMRect | null;
  command: (item: SlashItem) => void;
}

export interface SlashOptions {
  items: (query: string) => SlashItem[];
  onState: (state: SlashState | null) => void;
  /** Keyboard handler installed by the menu component (arrow keys / Enter / Escape). */
  onKeyDown: (event: KeyboardEvent) => boolean;
}

export const SlashCommands = Extension.create<SlashOptions>({
  name: "slashCommands",
  addOptions() {
    return { items: () => [], onState: () => undefined, onKeyDown: () => false };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const push = (p: SuggestionProps<SlashItem, SlashItem>) =>
      options.onState({ items: p.items, rect: p.clientRect?.() ?? null, command: (item) => p.command(item) });
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        pluginKey: new PluginKey("slashCommands"),
        allowSpaces: false,
        items: ({ query }) => options.items(query),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => ({
          onStart: push,
          onUpdate: push,
          onKeyDown: ({ event }) => options.onKeyDown(event),
          onExit: () => options.onState(null),
        }),
      }),
    ];
  },
});

export function filterSlashItems(items: SlashItem[], query: string): SlashItem[] {
  const q = foldText(query.trim());
  if (!q) return items;
  return items.filter((i) => foldText(`${i.title} ${i.keywords}`).includes(q));
}
