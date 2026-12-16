import Markdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import type { Root, RootContent } from "mdast";

// Work on parsed text so citation syntax inside code or a link stays literal.
function citations() {
  function transform(nodes: RootContent[]) {
    return nodes.flatMap((node): RootContent[] => {
      if (node.type === "link" || node.type === "linkReference") return [node];
      if (node.type === "text")
        return node.value
          .split(/(\[P\d+\])/g)
          .map((value) =>
            /^\[P\d+\]$/.test(value)
              ? {
                  type: "link",
                  url: "#cite-" + value.slice(1, -1),
                  children: [{ type: "text", value }],
                }
              : { type: "text", value },
          );
      if ("children" in node)
        node.children = transform(node.children) as typeof node.children;
      return [node];
    });
  }
  return (tree: Root) => {
    tree.children = transform(tree.children);
  };
}
export default function RichText({
  text,
  onCitation,
  labels,
}: {
  text: string;
  labels: string[];
  onCitation: (label: string, el: HTMLButtonElement) => void;
}) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkMath, citations]}
      rehypePlugins={[
        [rehypeKatex, { trust: false, maxSize: 12, maxExpand: 500 }],
      ]}
      components={{
        img: () => null,
        a: ({ href, children }) => {
          if (href?.startsWith("#cite-")) {
            const label = href.slice(6);
            return labels.includes(label) ? (
              <button
                className="inline-cite"
                onClick={(e) => onCitation(label, e.currentTarget)}
              >
                {children}
              </button>
            ) : (
              <>{children}</>
            );
          }
          return href && /^https?:\/\//i.test(href) ? (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ) : (
            <>{children}</>
          );
        },
      }}
    >
      {text}
    </Markdown>
  );
}
