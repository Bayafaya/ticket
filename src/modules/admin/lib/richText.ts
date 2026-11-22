type LexicalNode = { text?: string; children?: LexicalNode[]; type?: string };

/** Есть ли в Lexical-документе хоть какой-то текст (пустой редактор = нет плана). */
export const lexicalHasContent = (value: unknown): boolean => {
  const walk = (node: LexicalNode | undefined): boolean =>
    Boolean(node) &&
    ((typeof node!.text === "string" && node!.text.trim().length > 0) ||
      (node!.children ?? []).some(walk));
  const root = (value as { root?: LexicalNode } | null | undefined)?.root;
  return walk(root);
};
