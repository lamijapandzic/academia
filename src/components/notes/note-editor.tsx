"use client";

import "katex/dist/katex.min.css";
import * as React from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { TableKit } from "@tiptap/extension-table";
import Mathematics from "@tiptap/extension-mathematics";
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Sigma,
  SquareCode,
  Strikethrough,
  Table as TableIcon,
  Type,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import type { RichNode } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { filterSlashItems, SlashCommands, WikiLinks, type SlashItem, type SlashState } from "./editor-extensions";
import { MathPreview } from "./math-preview";

type MathEdit = { kind: "inline" | "block"; pos: number | null; latex: string };

const SLASH_ITEMS = (openMath: (m: MathEdit) => void): SlashItem[] => [
  {
    id: "text",
    title: "Text",
    hint: "Plain paragraph",
    keywords: "paragraph p",
    run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run(),
  },
  {
    id: "h1",
    title: "Heading 1",
    hint: "Large section heading",
    keywords: "title h1",
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run(),
  },
  {
    id: "h2",
    title: "Heading 2",
    hint: "Section heading",
    keywords: "subtitle h2",
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run(),
  },
  {
    id: "h3",
    title: "Heading 3",
    hint: "Subsection heading",
    keywords: "h3",
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run(),
  },
  {
    id: "bullet",
    title: "Bulleted list",
    hint: "Simple list",
    keywords: "ul unordered",
    run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run(),
  },
  {
    id: "ordered",
    title: "Numbered list",
    hint: "Ordered steps",
    keywords: "ol ordered 1.",
    run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run(),
  },
  {
    id: "todo",
    title: "To-do list",
    hint: "Checkboxes",
    keywords: "task check todo",
    run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run(),
  },
  {
    id: "quote",
    title: "Quote",
    hint: "Quotation or callout",
    keywords: "blockquote citation",
    run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run(),
  },
  {
    id: "code",
    title: "Code block",
    hint: "Monospaced code",
    keywords: "pre program",
    run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run(),
  },
  {
    id: "divider",
    title: "Divider",
    hint: "Horizontal line",
    keywords: "hr rule separator",
    run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run(),
  },
  {
    id: "table",
    title: "Table",
    hint: "3 × 3 table with a header row",
    keywords: "grid rows columns",
    run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: "math-inline",
    title: "Inline equation",
    hint: "LaTeX inside a sentence",
    keywords: "math latex formula katex $",
    run: (e, r) => {
      e.chain().focus().deleteRange(r).run();
      openMath({ kind: "inline", pos: null, latex: "" });
    },
  },
  {
    id: "math-block",
    title: "Equation block",
    hint: "Centred LaTeX equation",
    keywords: "math latex formula katex display $$",
    run: (e, r) => {
      e.chain().focus().deleteRange(r).run();
      openMath({ kind: "block", pos: null, latex: "" });
    },
  },
  {
    id: "link-note",
    title: "Link to note",
    hint: "Insert [[Note title]]",
    keywords: "wiki backlink reference",
    run: (e, r) =>
      e
        .chain()
        .focus()
        .deleteRange(r)
        .insertContent("[[]]")
        .setTextSelection(e.state.selection.from + 2)
        .run(),
  },
];

export function NoteEditor({
  initialContent,
  onChange,
  noteTitleExists,
  onOpenLink,
  editable = true,
  onReady,
}: {
  initialContent: RichNode;
  onChange: (doc: RichNode, editor: Editor) => void;
  noteTitleExists: (title: string) => boolean;
  onOpenLink: (title: string) => void;
  editable?: boolean;
  onReady?: (editor: Editor) => void;
}) {
  const [slash, setSlash] = React.useState<SlashState | null>(null);
  const [active, setActive] = React.useState(0);
  const [math, setMath] = React.useState<MathEdit | null>(null);
  // Callbacks read through refs so the editor (created once) always sees current props/state.
  const latest = React.useRef({ onChange, noteTitleExists, onOpenLink, slash, active });
  React.useEffect(() => {
    latest.current = { onChange, noteTitleExists, onOpenLink, slash, active };
  });

  const items = React.useMemo(() => SLASH_ITEMS(setMath), []);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    content: initialContent as object,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
      }),
      Placeholder.configure({ placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : "Write, or type “/” for commands…") }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Mathematics.configure({
        katexOptions: { throwOnError: false, strict: "ignore" },
        inlineOptions: { onClick: (node, pos) => setMath({ kind: "inline", pos, latex: String(node.attrs.latex ?? "") }) },
        blockOptions: { onClick: (node, pos) => setMath({ kind: "block", pos, latex: String(node.attrs.latex ?? "") }) },
      }),
      // The editor is created once; its callbacks read the latest props through a ref when they run (never during render).
      // eslint-disable-next-line react-hooks/refs
      WikiLinks.configure({ exists: (t) => latest.current.noteTitleExists(t), onOpen: (t) => latest.current.onOpenLink(t) }),
      // eslint-disable-next-line react-hooks/refs -- same pattern: the key handler reads the menu state when a key is pressed.
      SlashCommands.configure({
        items: (q) => filterSlashItems(items, q).slice(0, 10),
        onState: (s) => {
          setSlash(s);
          setActive(0);
        },
        onKeyDown: (event) => {
          const s = latest.current.slash;
          if (!s || !s.items.length) return false;
          if (event.key === "ArrowDown") {
            setActive((i) => (i + 1) % s.items.length);
            return true;
          }
          if (event.key === "ArrowUp") {
            setActive((i) => (i - 1 + s.items.length) % s.items.length);
            return true;
          }
          if (event.key === "Enter" || event.key === "Tab") {
            const item = s.items[latest.current.active];
            if (item) s.command(item);
            return true;
          }
          if (event.key === "Escape") {
            setSlash(null);
            return true;
          }
          return false;
        },
      }),
    ],
    editorProps: {
      attributes: { class: "note-prose", "aria-label": "Note content", role: "textbox", "aria-multiline": "true" },
    },
    onUpdate: ({ editor }) => latest.current.onChange(editor.getJSON() as RichNode, editor),
    onCreate: ({ editor }) => onReady?.(editor),
  });

  const saveMath = () => {
    if (!editor || !math) return;
    const latex = math.latex.trim();
    const chain = editor.chain().focus();
    if (math.pos == null) {
      if (latex) (math.kind === "inline" ? chain.insertInlineMath({ latex }) : chain.insertBlockMath({ latex })).run();
    } else if (!latex) {
      (math.kind === "inline" ? chain.deleteInlineMath({ pos: math.pos }) : chain.deleteBlockMath({ pos: math.pos })).run();
    } else {
      (math.kind === "inline" ? chain.updateInlineMath({ latex, pos: math.pos }) : chain.updateBlockMath({ latex, pos: math.pos })).run();
    }
    setMath(null);
  };

  return (
    <div className="relative grid gap-2">
      {editor && editable ? <Toolbar editor={editor} onMath={() => setMath({ kind: "inline", pos: null, latex: "" })} /> : null}
      <EditorContent editor={editor} />
      {slash && slash.items.length ? <SlashMenu state={slash} active={active} onHover={setActive} /> : null}
      <Dialog open={Boolean(math)} onOpenChange={(o) => !o && setMath(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{math?.pos == null ? "Insert equation" : "Edit equation"}</DialogTitle>
            <DialogDescription>LaTeX, rendered with KaTeX. Leave it empty and save to remove an existing equation.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="flex gap-2" role="radiogroup" aria-label="Equation style">
              {(["inline", "block"] as const).map((k) => (
                <Button
                  key={k}
                  size="sm"
                  role="radio"
                  aria-checked={math?.kind === k}
                  variant={math?.kind === k ? "subtle" : "ghost"}
                  disabled={math?.pos != null}
                  onClick={() => setMath((m) => (m ? { ...m, kind: k } : m))}
                >
                  {k === "inline" ? "Inline" : "Block"}
                </Button>
              ))}
            </div>
            <Textarea
              aria-label="LaTeX"
              value={math?.latex ?? ""}
              onChange={(e) => setMath((m) => (m ? { ...m, latex: e.target.value } : m))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveMath();
              }}
              rows={3}
              className="font-mono text-[13px]"
              placeholder="e.g. \\frac{1}{2} m v^2"
              autoFocus
            />
            <MathPreview latex={math?.latex ?? ""} display={math?.kind === "block"} />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setMath(null)}>
              Cancel
            </Button>
            <Button onClick={saveMath}>Save equation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SlashMenu({ state, active, onHover }: { state: SlashState; active: number; onHover: (i: number) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  React.useLayoutEffect(() => {
    const parent = ref.current?.offsetParent?.getBoundingClientRect();
    if (!state.rect || !parent) return;
    setPos({ top: state.rect.bottom - parent.top + 6, left: Math.max(0, state.rect.left - parent.left) });
  }, [state.rect]);
  React.useEffect(() => {
    ref.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label="Insert block"
      className="border-border bg-surface absolute z-30 max-h-72 w-64 overflow-y-auto rounded-lg border p-1 shadow-lg"
      style={pos ?? { visibility: "hidden" }}
    >
      {state.items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          role="option"
          aria-selected={i === active}
          data-index={i}
          onMouseEnter={() => onHover(i)}
          onMouseDown={(e) => {
            e.preventDefault();
            state.command(item);
          }}
          className={cn("flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left", i === active && "bg-surface-2")}
        >
          <span className="text-[13px] font-medium">{item.title}</span>
          <span className="text-muted-foreground text-[11.5px]">{item.hint}</span>
        </button>
      ))}
    </div>
  );
}

function Toolbar({ editor, onMath }: { editor: Editor; onMath: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      paragraph: e.isActive("paragraph"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const btn = (label: string, Icon: React.ComponentType<{ className?: string }>, on: boolean, run: () => void, disabled = false) => (
    <Tooltip content={label}>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        aria-pressed={on}
        disabled={disabled}
        onClick={run}
        className={cn(on && "bg-surface-2 text-foreground")}
      >
        <Icon className="size-3.5" />
      </Button>
    </Tooltip>
  );
  const c = () => editor.chain().focus();
  const setLink = () => {
    if (s.link) return c().unsetLink().run();
    const href = window.prompt("Link URL (https://…)");
    if (!href) return;
    if (!/^(https?:|mailto:)/i.test(href.trim())) return;
    c().extendMarkRange("link").setLink({ href: href.trim() }).run();
  };
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="border-border bg-background/95 sticky top-0 z-20 -mx-1 flex flex-wrap items-center gap-0.5 border-b px-1 py-1 backdrop-blur"
    >
      {btn("Undo", Undo2, false, () => c().undo().run(), !s.canUndo)}
      {btn("Redo", Redo2, false, () => c().redo().run(), !s.canRedo)}
      <span className="bg-border mx-1 h-5 w-px" aria-hidden />
      {btn("Text", Type, s.paragraph, () => c().setParagraph().run())}
      {btn("Heading 1", Heading1, s.h1, () => c().toggleHeading({ level: 1 }).run())}
      {btn("Heading 2", Heading2, s.h2, () => c().toggleHeading({ level: 2 }).run())}
      {btn("Heading 3", Heading3, s.h3, () => c().toggleHeading({ level: 3 }).run())}
      <span className="bg-border mx-1 h-5 w-px" aria-hidden />
      {btn("Bold", Bold, s.bold, () => c().toggleBold().run())}
      {btn("Italic", Italic, s.italic, () => c().toggleItalic().run())}
      {btn("Underline", UnderlineIcon, s.underline, () => c().toggleUnderline().run())}
      {btn("Strikethrough", Strikethrough, s.strike, () => c().toggleStrike().run())}
      {btn("Inline code", Code, s.code, () => c().toggleCode().run())}
      {btn(s.link ? "Remove link" : "Add link", Link2, s.link, setLink)}
      <span className="bg-border mx-1 h-5 w-px" aria-hidden />
      {btn("Bulleted list", List, s.bullet, () => c().toggleBulletList().run())}
      {btn("Numbered list", ListOrdered, s.ordered, () => c().toggleOrderedList().run())}
      {btn("To-do list", ListChecks, s.task, () => c().toggleTaskList().run())}
      {btn("Quote", Quote, s.quote, () => c().toggleBlockquote().run())}
      {btn("Code block", SquareCode, s.codeBlock, () => c().toggleCodeBlock().run())}
      {btn("Divider", Minus, false, () => c().setHorizontalRule().run())}
      {btn("Table", TableIcon, false, () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {btn("Equation", Sigma, false, onMath)}
    </div>
  );
}
