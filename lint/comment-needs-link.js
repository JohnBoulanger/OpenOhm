const neededByTools = /^\/\s*<reference\s|^\s*@vitest-environment\s/;

export default {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      needsLink:
        "Delete this comment, and rename or simplify the code if it needs explaining. Keep a comment only for a hardware fact or an outside bug, with a link to the source.",
    },
  },
  create(context) {
    return {
      "Program, StyleSheet"() {
        const groups = [];
        for (const comment of context.sourceCode.getAllComments?.() ??
          context.sourceCode.comments) {
          if (comment.type === "Shebang" || neededByTools.test(comment.value)) continue;
          const last = groups.at(-1)?.at(-1);
          const continuesLast =
            last?.type === "Line" &&
            comment.type === "Line" &&
            comment.loc.start.line === last.loc.end.line + 1 &&
            comment.loc.start.column === last.loc.start.column;
          if (continuesLast) groups.at(-1).push(comment);
          else groups.push([comment]);
        }
        for (const group of groups) {
          if (group.some((comment) => /https:\/\/\S+/.test(comment.value))) continue;
          context.report({
            loc: { start: group[0].loc.start, end: group.at(-1).loc.end },
            messageId: "needsLink",
          });
        }
      },
    };
  },
};
