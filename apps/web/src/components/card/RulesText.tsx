import { tokenizeRules } from '@acg/content';

/** Rules text with keywords in bold, each with its glossary text as a tooltip. */
export function RulesText({ text }: { text: string }) {
  return (
    <>
      {tokenizeRules(text).map((token, i) =>
        token.entry ? (
          <strong key={i} title={`${token.entry.term}: ${token.entry.text}`}>
            {token.text}
          </strong>
        ) : (
          <span key={i}>{token.text}</span>
        ),
      )}
    </>
  );
}
