const colour = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const message =
  "Use a colour from the design system, like var(--ink). They are all in src/renderer/ui/tokens.css.";

export const designColoursInCode = {
  meta: { type: "problem", schema: [], messages: { message } },
  create(context) {
    function check(node, text) {
      if (colour.test(text)) context.report({ node, messageId: "message" });
    }
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.raw);
      },
    };
  },
};

export const designColoursInStyles = {
  meta: { type: "problem", schema: [], messages: { message } },
  create(context) {
    const { lexer } = context.sourceCode;
    function report(node) {
      context.report({ node, messageId: "message" });
    }
    return {
      Hash: report,
      Raw(node) {
        if (colour.test(node.value)) report(node);
      },
      Function(node) {
        if (colour.test(`${node.name}(`)) report(node);
      },
      "Declaration Identifier"(node) {
        if (lexer.match("<named-color>", node).matched) report(node);
      },
    };
  },
};
