
export default function ({ types: t }) {
  const getAttributes = (props) => {
    if (t.isIdentifier(props) || t.isMemberExpression(props) || t.isCallExpression(props)) return [t.jsxSpreadAttribute(props)];
    return ((props && props.properties) || []).map((prop) => {
      if (t.isSpreadElement(prop)) return t.jsxSpreadAttribute(prop.argument);
      const key = t.jsxIdentifier(prop.key.name || String(prop.key.value));
      const value = t.isStringLiteral(prop.value) && !/["\n]/.test(prop.value.value) ? prop.value : t.jsxExpressionContainer(prop.value);
      if (t.isBooleanLiteral(prop.value) && prop.value.value) return t.jsxAttribute(key, null);
      return t.jsxAttribute(key, value);
    });
  };
  const processChildren = (children) =>
    children.map((c) => {
      if (t.isJSXElement(c) || t.isJSXFragment(c) || t.isJSXExpressionContainer(c)) return c;
      if (t.isStringLiteral(c) && !/[{}<>]/.test(c.value) && c.value.trim() === c.value && c.value) return t.jsxText(c.value);
      return t.jsxExpressionContainer(c);
    });
  const nameOf = (callee) => (t.isIdentifier(callee) ? callee.name : null);
  return {
    visitor: {
      CallExpression: {
        exit(path, state) {
          const n = nameOf(path.node.callee);
          if (!path.node.callee.__jsx) return;
          const props = getAttributes(path.node.arguments[0]);
          const children = processChildren(path.node.arguments.slice(1));
          if (path.node.__key) props.push(t.jsxAttribute(t.jsxIdentifier("key"), t.isStringLiteral(path.node.__key) ? path.node.__key : t.jsxExpressionContainer(path.node.__key)));
          const name = path.node.__tag || t.jsxIdentifier(n);
          const open = t.jsxOpeningElement(name, props);
          open.selfClosing = children.length === 0;
          const close = children.length === 0 ? null : t.jsxClosingElement(name);
          path.replaceWith(t.jsxElement(open, close, children));
        },
      },
      ConditionalExpression(path) {
        if (path.node.alternate.operator === "void") path.replaceWith(t.logicalExpression("&&", path.node.test, path.node.consequent));
      },
    },
  };
}
