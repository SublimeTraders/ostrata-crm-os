import { Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";

export type BlogImageAlign = "left" | "center" | "right";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      insertTwoColumns: () => ReturnType;
      insertThreeColumns: () => ReturnType;
      insertImageText: (side?: "left" | "right") => ReturnType;
    };
    blogImage: {
      setBlogImage: (attrs: {
        src: string;
        alt?: string;
        title?: string;
        layout?: "full" | "wide" | "half";
        align?: BlogImageAlign;
      }) => ReturnType;
      insertImagePlaceholder: () => ReturnType;
    };
  }
}

const placeholderNode = {
  type: "imagePlaceholder" as const,
  attrs: {},
};

export const Column = Node.create({
  name: "column",
  content: "block+",
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "column",
        class: "blog-column",
      }),
      0,
    ];
  },
});

export const Columns = Node.create({
  name: "columns",
  group: "block",
  content: "column column+",
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      layout: {
        default: "equal",
        parseHTML: (element) => element.getAttribute("data-layout") || "equal",
        renderHTML: (attributes) => ({
          "data-layout": attributes.layout || "equal",
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const layout = (HTMLAttributes["data-layout"] as string) || "equal";
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        "data-layout": layout,
        class: `blog-columns blog-columns--${layout}`,
      }),
      0,
    ];
  },

  addCommands() {
    return {
      insertTwoColumns:
        () =>
        ({ commands }) =>
          commands.insertContent({
            type: "columns",
            attrs: { layout: "equal" },
            content: [
              { type: "column", content: [{ type: "paragraph" }] },
              { type: "column", content: [{ type: "paragraph" }] },
            ],
          }),
      insertThreeColumns:
        () =>
        ({ commands }) =>
          commands.insertContent({
            type: "columns",
            attrs: { layout: "three" },
            content: [
              { type: "column", content: [{ type: "paragraph" }] },
              { type: "column", content: [{ type: "paragraph" }] },
              { type: "column", content: [{ type: "paragraph" }] },
            ],
          }),
      insertImageText:
        (side = "left") =>
        ({ commands }) =>
          commands.insertContent({
            type: "columns",
            attrs: { layout: side === "left" ? "media-left" : "media-right" },
            content:
              side === "left"
                ? [
                    { type: "column", content: [placeholderNode] },
                    { type: "column", content: [{ type: "paragraph" }] },
                  ]
                : [
                    { type: "column", content: [{ type: "paragraph" }] },
                    { type: "column", content: [placeholderNode] },
                  ],
          }),
    };
  },
});

export const ImagePlaceholder = Node.create({
  name: "imagePlaceholder",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'div[data-type="image-placeholder"]' }];
  },

  renderHTML() {
    return ["div", { "data-type": "image-placeholder", class: "blog-image-placeholder" }];
  },

  addCommands() {
    return {
      insertImagePlaceholder:
        () =>
        ({ commands }) =>
          commands.insertContent(placeholderNode),
    };
  },
});

export const BlogImage = Image.extend({
  name: "image",
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      layout: {
        default: "full",
        parseHTML: (element) =>
          element.getAttribute("data-layout") ||
          element.closest("figure")?.getAttribute("data-layout") ||
          "full",
        renderHTML: (attributes) => ({
          "data-layout": attributes.layout || "full",
        }),
      },
      align: {
        default: "center",
        parseHTML: (element) =>
          element.getAttribute("data-align") ||
          element.closest("figure")?.getAttribute("data-align") ||
          "center",
        renderHTML: (attributes) => ({
          "data-align": attributes.align || "center",
        }),
      },
    };
  },

  renderHTML({ HTMLAttributes }) {
    const layout = (HTMLAttributes["data-layout"] as string) || "full";
    const align = (HTMLAttributes["data-align"] as string) || "center";
    const { src, alt, title } = HTMLAttributes;
    return [
      "figure",
      {
        class: `blog-inline-image blog-inline-image--${layout} blog-inline-image--align-${align}`,
        "data-layout": layout,
        "data-align": align,
      },
      [
        "img",
        mergeAttributes({
          src,
          alt: alt ?? "",
          title: title ?? undefined,
          loading: "lazy",
        }),
      ],
    ];
  },

  addCommands() {
    return {
      ...this.parent?.(),
      setBlogImage:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              src: attrs.src,
              alt: attrs.alt ?? "",
              title: attrs.title,
              layout: attrs.layout ?? "full",
              align: attrs.align ?? "center",
            },
          }),
    };
  },
});
