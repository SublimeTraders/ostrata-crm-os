"use client";

import type { Editor, Range } from "@tiptap/core";
import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
  type Ref,
} from "react";

export type BlogSlashCommandItem = {
  title: string;
  description: string;
  keywords: string[];
  command: (props: { editor: Editor; range: Range }) => void;
};

export type BlogSlashMenuHandle = {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
};

type BlogSlashMenuProps = {
  items: BlogSlashCommandItem[];
  command: (item: BlogSlashCommandItem) => void;
};

function BlogSlashMenuInner(
  { items, command }: BlogSlashMenuProps,
  ref: Ref<BlogSlashMenuHandle>,
) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [items]);

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (event.key === "ArrowUp") {
        setSelectedIndex((i) => (i + items.length - 1) % Math.max(items.length, 1));
        return true;
      }
      if (event.key === "ArrowDown") {
        setSelectedIndex((i) => (i + 1) % Math.max(items.length, 1));
        return true;
      }
      if (event.key === "Enter") {
        const item = items[selectedIndex];
        if (item) command(item);
        return true;
      }
      return false;
    },
  }));

  if (items.length === 0) {
    return (
      <div className="blog-slash-menu">
        <p className="blog-slash-empty">No matching commands</p>
      </div>
    );
  }

  return (
    <div className="blog-slash-menu" role="listbox">
      {items.map((item, index) => (
        <button
          key={item.title}
          type="button"
          role="option"
          aria-selected={index === selectedIndex}
          className={
            index === selectedIndex ? "blog-slash-item is-active" : "blog-slash-item"
          }
          onClick={() => command(item)}
        >
          <span className="blog-slash-item-title">{item.title}</span>
          <span className="blog-slash-item-desc">{item.description}</span>
        </button>
      ))}
    </div>
  );
}

export const BlogSlashMenu = forwardRef(BlogSlashMenuInner);

export type BlogSlashCommandOptions = Record<string, never>;

function buildItems(): BlogSlashCommandItem[] {
  return [
    {
      title: "Heading 2",
      description: "Section heading",
      keywords: ["h2", "heading", "title"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode("heading", { level: 2 }).run();
      },
    },
    {
      title: "Heading 3",
      description: "Subsection heading",
      keywords: ["h3", "subheading"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setNode("heading", { level: 3 }).run();
      },
    },
    {
      title: "Bullet list",
      description: "Simple bullet list",
      keywords: ["ul", "list", "bullets"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run();
      },
    },
    {
      title: "Numbered list",
      description: "Ordered list",
      keywords: ["ol", "numbered", "ordered"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run();
      },
    },
    {
      title: "Quote",
      description: "Pull quote / callout",
      keywords: ["blockquote", "cite"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).toggleBlockquote().run();
      },
    },
    {
      title: "Divider",
      description: "Horizontal rule",
      keywords: ["hr", "line", "separator"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).setHorizontalRule().run();
      },
    },
    {
      title: "Image",
      description: "Upload or generate an image",
      keywords: ["upload", "photo", "picture", "img", "ai", "generate"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertImagePlaceholder().run();
      },
    },
    {
      title: "Two columns",
      description: "Side-by-side text",
      keywords: ["columns", "2", "layout", "grid"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertTwoColumns().run();
      },
    },
    {
      title: "Three columns",
      description: "Three equal columns",
      keywords: ["columns", "3", "layout"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertThreeColumns().run();
      },
    },
    {
      title: "Image | Text",
      description: "Image left, text right",
      keywords: ["media", "image", "layout"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertImageText("left").run();
      },
    },
    {
      title: "Text | Image",
      description: "Text left, image right",
      keywords: ["media", "image", "layout"],
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertImageText("right").run();
      },
    },
  ];
}

export function createBlogSlashCommands(_options: BlogSlashCommandOptions = {}) {
  return Extension.create({
    name: "blogSlashCommands",

    addOptions() {
      return {
        suggestion: {
          char: "/",
          pluginKey: new PluginKey("blogSlashCommands"),
          startOfLine: false,
          allowedPrefixes: [" ", "\n"],
          items: ({ query }: { query: string }) => {
            const q = query.toLowerCase().trim();
            return buildItems().filter((item) => {
              if (!q) return true;
              const hay = `${item.title} ${item.description} ${item.keywords.join(" ")}`.toLowerCase();
              return hay.includes(q);
            });
          },
          command: ({
            editor,
            range,
            props,
          }: {
            editor: Editor;
            range: Range;
            props: BlogSlashCommandItem;
          }) => {
            props.command({ editor, range });
          },
          render: () => {
            let component: ReactRenderer<BlogSlashMenuHandle> | null = null;
            let unmount: (() => void) | undefined;

            return {
              onStart: (props: SuggestionProps<BlogSlashCommandItem>) => {
                component = new ReactRenderer(BlogSlashMenu, {
                  props: {
                    items: props.items,
                    command: props.command,
                  },
                  editor: props.editor,
                });
                unmount = props.mount(component.element);
              },
              onUpdate: (props: SuggestionProps<BlogSlashCommandItem>) => {
                component?.updateProps({
                  items: props.items,
                  command: props.command,
                });
              },
              onKeyDown: (props: { event: KeyboardEvent }) => {
                if (props.event.key === "Escape") {
                  unmount?.();
                  return true;
                }
                return component?.ref?.onKeyDown(props) ?? false;
              },
              onExit: () => {
                unmount?.();
                unmount = undefined;
                component?.destroy();
                component = null;
              },
            };
          },
        },
      };
    },

    addProseMirrorPlugins() {
      return [
        Suggestion({
          editor: this.editor,
          ...this.options.suggestion,
        }),
      ];
    },
  });
}
