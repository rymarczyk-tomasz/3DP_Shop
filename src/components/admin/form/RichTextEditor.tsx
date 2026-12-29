"use client";

import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading3, Italic, Link2, List, ListOrdered, type LucideIcon } from "lucide-react";
import { useImperativeHandle, useState, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { adminFormContent } from "@/content/pl/admin-form";
import { cn } from "@/lib/cn";
import { isAllowedHref, normalizeHref } from "@/lib/rich-text/links";

const { editor: content } = adminFormContent;

// Only what src/lib/rich-text/clean.ts lets through. Anything else that is pasted turns into plain
// text here, and the server cleans the result again.
const extensions = [
  StarterKit.configure({
    heading: { levels: [3] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    link: { openOnClick: false, isAllowedUri: (href) => isAllowedHref(href) },
  }),
];

// The look of the shop (src/components/shop/RichText.tsx).
const inputStyles =
  "min-h-64 space-y-3 px-4 py-3 text-base outline-none wrap-anywhere [&_a]:text-accent-text " +
  "[&_a]:underline [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 " +
  "[&_ul]:list-disc [&_ul]:pl-6";

type Tool = {
  label: string;
  icon: LucideIcon;
  isActive: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
};

const tools: readonly Tool[] = [
  {
    label: content.bold,
    icon: Bold,
    isActive: (editor) => editor.isActive("bold"),
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    label: content.italic,
    icon: Italic,
    isActive: (editor) => editor.isActive("italic"),
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    label: content.heading,
    icon: Heading3,
    isActive: (editor) => editor.isActive("heading"),
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    label: content.bulletList,
    icon: List,
    isActive: (editor) => editor.isActive("bulletList"),
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    label: content.orderedList,
    icon: ListOrdered,
    isActive: (editor) => editor.isActive("orderedList"),
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
];

type ToolButtonProps = Pick<Tool, "label" | "icon"> & { pressed: boolean; onClick: () => void };

function ToolButton({ label, icon: Icon, pressed, onClick }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      // The text keeps the focus, so nothing typed right after the click is lost.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-tap items-center justify-center rounded-field hover:bg-surface-2",
        pressed && "bg-accent-soft text-accent-soft-text",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </button>
  );
}

// Not a <form>: the dialog sits inside the form of a product or a category, and its submit would reach that one.
function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [initial] = useState(() => String(editor.getAttributes("link").href ?? ""));
  const [address, setAddress] = useState(initial);
  const [failed, setFailed] = useState(false);

  function submit() {
    const href = normalizeHref(address);
    if (!href) {
      setFailed(true);
      return;
    }
    onClose();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !initial) {
      // Nothing is selected, so the address itself becomes the text.
      chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] });
    } else {
      chain.setLink({ href });
    }
    chain.run();
  }

  return (
    <Dialog
      title={content.linkTitle}
      description={content.linkDescription}
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <div className="flex flex-col gap-4">
        <Input
          label={content.linkAddress}
          placeholder={content.linkPlaceholder}
          inputMode="url"
          autoCapitalize="none"
          autoComplete="off"
          value={address}
          error={failed ? content.linkError : undefined}
          onChange={(event) => {
            setAddress(event.target.value);
            setFailed(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            submit();
          }}
        />
        <div className="flex flex-wrap gap-3">
          <Button onClick={submit}>{content.linkSubmit}</Button>
          {initial && (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
              }}
            >
              {content.linkRemove}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}

type RichTextEditorProps = {
  // The editor's JSON, as the page read it from the database. Used once, when the editor starts.
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  labelId: string;
  errorId?: string;
  ref?: Ref<{ focus: () => void }>;
};

export function RichTextEditor({
  value,
  onChange,
  onBlur,
  labelId,
  errorId,
  ref,
}: RichTextEditorProps) {
  const [linking, setLinking] = useState(false);
  const editor = useEditor({
    extensions,
    // Not cleaned here: a text over the limits has to be refused at the save, not cut on opening.
    content: value as JSONContent | null,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        ...(errorId ? { "aria-invalid": "true", "aria-describedby": errorId } : {}),
        class: inputStyles,
      },
    },
    // Plain objects: a Server Action takes no others, and the editor's have no prototype.
    onUpdate: ({ editor: current }) => onChange(JSON.parse(JSON.stringify(current.getJSON()))),
    onBlur,
  });
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current && {
        tools: tools.map((tool) => tool.isActive(current)),
        link: current.isActive("link"),
      },
  });
  useImperativeHandle(ref, () => ({ focus: () => editor?.commands.focus() }), [editor]);

  return (
    <div
      className={cn(
        "rounded-field border border-border-strong bg-bg",
        "has-[.ProseMirror-focused]:outline-2 has-[.ProseMirror-focused]:outline-offset-2 has-[.ProseMirror-focused]:outline-accent-ui",
        errorId && "border-danger-border",
      )}
    >
      <div
        role="group"
        aria-label={content.toolbar}
        className="flex flex-wrap gap-1 border-b border-border-strong p-1"
      >
        {tools.map(({ label, icon, run }, index) => (
          <ToolButton
            key={label}
            label={label}
            icon={icon}
            pressed={active?.tools[index] ?? false}
            onClick={() => editor && run(editor)}
          />
        ))}
        <ToolButton
          label={content.link}
          icon={Link2}
          pressed={active?.link ?? false}
          onClick={() => setLinking(true)}
        />
      </div>
      <EditorContent editor={editor} />
      {editor && linking && <LinkDialog editor={editor} onClose={() => setLinking(false)} />}
    </div>
  );
}
