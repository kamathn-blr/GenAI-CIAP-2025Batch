"use client";

import katex from "katex";
import "katex/dist/katex.min.css";

export function MathText({ text }: { text: string }) {
  if (!text) return null;

  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);

  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
          const html = katex.renderToString(part.slice(2, -2).trim(), {
            displayMode: true,
            throwOnError: false,
          });
          return (
            <span
              key={idx}
              className="my-1 block overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
          const html = katex.renderToString(part.slice(1, -1).trim(), {
            displayMode: false,
            throwOnError: false,
          });
          return (
            <span
              key={idx}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}
