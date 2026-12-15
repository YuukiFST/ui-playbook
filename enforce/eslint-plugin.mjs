// ESLint plugin with the playbook rules that source code alone can prove broken. No dependencies; works on JS and TS.
// Every rule is an entry in `checks`: `rule` is the guideline it enforces ("topic › section › name", verified by `npm run check`),
// and `find` returns what is wrong, so a message always says which guideline it comes from and what to write instead.

const UI_TEXT_ATTRIBUTES = /^(placeholder|label|title|description|alt|aria-label|aria-description|titulo|descricao|rotulo|mensagem)$/;
const LOADING_ICON = /^(Loader\w*|Spinner|LoadingSpinner|Carregando)$/;
const BUTTON = /^(button|Button|\w+Button|AlertDialogAction)$/;
const LINK = /^(a|Link|NavLink|AnchorLink)$/;

const stringOf = (node) => {
  if (node.type === 'TemplateElement') return node.value.cooked ?? '';
  if (node.type === 'JSXText') return node.value;
  return typeof node.value === 'string' ? node.value : '';
};
const elementName = (element) => element?.openingElement?.name?.name ?? '';

// True for text a person reads: JSX text, a label-like attribute, or a toast argument, also through `a ? b : c`, `a && b` and templates.
function isUiText(node) {
  if (node.type === 'JSXText') return true;
  let child = node;
  let parent = node.parent;
  while (
    (parent?.type === 'ConditionalExpression' && parent.test !== child) ||
    (parent?.type === 'LogicalExpression' && parent.right === child) ||
    (parent?.type === 'TemplateLiteral' && !parent.expressions.includes(child))
  ) {
    child = parent;
    parent = parent.parent;
  }
  if (parent?.type === 'JSXExpressionContainer') parent = parent.parent;
  if (parent?.type === 'JSXElement' || parent?.type === 'JSXFragment') return true;
  if (parent?.type === 'JSXAttribute') return UI_TEXT_ATTRIBUTES.test(parent.name.name);
  if (parent?.type === 'CallExpression' && parent.callee !== child) {
    const { callee } = parent;
    return (callee.object?.name ?? callee.name) === 'toast';
  }
  return false;
}

// False for one piece of a longer text, such as the value in `<span>{value ?? 'no data'} {unit}</span>`.
function isWholeText(node) {
  let child = node;
  while (child.parent && child.parent.type !== 'JSXElement' && child.parent.type !== 'JSXFragment') child = child.parent;
  const siblings = child.parent?.children ?? [];
  return siblings.every((sibling) => sibling === child || (sibling.type === 'JSXText' && sibling.value.trim() === ''));
}

const onStrings = (find) => (report) => {
  const visit = (node) => {
    const found = find(stringOf(node), node);
    if (found) report(node, found);
  };
  return { Literal: visit, TemplateElement: visit, JSXText: visit };
};
const onClass = (pattern, message) => onStrings((text, node) => (node.type !== 'JSXText' && pattern.test(text) ? { message: message(text.match(pattern)[0].trim()) } : undefined));
const onText = (pattern, message) => onStrings((text, node) => (pattern.test(text) && isUiText(node) ? { message } : undefined));

export const checks = {
  'no-viewport-height': {
    rule: 'mobile › Layout › App shell `100dvh`, hero `100svh`',
    find: onClass(/(?<![\w-])(min-h-screen|h-screen|100vh)(?![\w-])/, (found) => `\`${found}\` hides what is pinned to the bottom behind the mobile browser bar. Use \`dvh\` for an app shell (\`h-dvh\`, \`min-h-dvh\`) or \`svh\` for a hero.`),
  },
  'no-transition-all': {
    rule: 'motion › Motion and continuity › Transition only what changes',
    find: onClass(/(?<![\w-])(transition-all(?![\w-])|transition:\s*all\b)/, () => 'Name the properties that change (`transition-colors`, `transition-[opacity,transform]`): `all` also animates layout and theme changes nobody meant to animate.'),
  },
  'no-scale-from-zero': {
    rule: 'motion › Motion and continuity › Nothing grows from zero',
    find: (report) => {
      const message = 'Start at `0.9` or more (`0.75` for a small icon swap) and fade in; from 0 it looks like it came out of nowhere.';
      const classes = onClass(/(?<![\w-])(scale-0|zoom-in-0|zoom-out-0)(?![\w-])|\bscale\(0\)/, () => message)(report);
      return {
        ...classes,
        Property(node) {
          const isState = node.key.name === 'scale' && node.value.value === 0;
          const owner = node.parent.parent?.parent;
          if (isState && owner?.type === 'JSXAttribute' && /^(initial|exit)$/.test(owner.name.name)) report(node, { message });
        },
      };
    },
  },
  'no-waiting-presence': {
    rule: 'motion › Motion and continuity › Never make people wait for an animation',
    find: (report) => ({
      JSXOpeningElement(node) {
        if (node.name.name !== 'AnimatePresence') return;
        const mode = node.attributes.find((attribute) => attribute.name?.name === 'mode');
        if (mode?.value?.value === 'wait') report(mode, { message: '`mode="wait"` holds the new content until the old one has left. Use `mode="popLayout"`, or keep the element mounted.' });
      },
    }),
  },
  'ellipsis-character': {
    rule: 'typography-and-truncation › Truncation › Elided content uses the ellipsis character',
    fixable: true,
    find: onStrings((text, node) => {
      if (!/(?<!\.)\.{3}(?!\.)/.test(text) || !isUiText(node)) return undefined;
      return {
        message: 'Write `…`, not three periods.',
        fix: (fixer, source) => fixer.replaceText(node, source.getText(node).replace(/(?<!\.)\.{3}(?!\.)/g, '…')),
      };
    }),
  },
  'loading-button-keeps-label': {
    rule: 'loading-and-speed › Loading states › A loading button keeps its width',
    find: (report) => {
      const message = 'The button changes width when it starts loading and its neighbors jump. Give the shared button a `loading` prop that hides the label with `visibility: hidden`, lays the spinner on top of it and keeps the name in `aria-label`.';
      const inButton = (node) => node.parent.type === 'JSXExpressionContainer' && BUTTON.test(elementName(node.parent.parent));
      const overlaid = (node) => node.openingElement.attributes.some((attribute) => attribute.name?.name === 'className' && /(?<![\w-])absolute(?![\w-])/.test(attribute.value?.value ?? ''));
      const isSpinner = (node) => LOADING_ICON.test(elementName(node)) && !overlaid(node);
      const isLabel = (node) => stringOf(node).trim() !== '' || node.type === 'TemplateLiteral';
      return {
        ConditionalExpression(node) {
          const branches = [node.consequent, node.alternate];
          if (inButton(node) && branches.some(isSpinner) && branches.some((branch) => isLabel(branch) || branch.value === null)) report(node, { message });
        },
        LogicalExpression(node) {
          if (inButton(node) && isSpinner(node.right)) report(node, { message });
        },
      };
    },
  },
  'no-are-you-sure': {
    rule: 'errors-and-safety › Preventing mistakes › Say what deleting does, not "Are you sure?"',
    find: onText(/\b(tem certeza|are you sure)\b/i, 'Name the item and what will happen to it instead of asking if the person is sure.'),
  },
  'no-generic-empty-state': {
    rule: 'tables-and-lists › Empty states › Say why it is empty and what fills it',
    find: onStrings((text, node) => {
      const generic = /^\s*(nenhum (dado|registro)( encontrado)?|sem dados|no data( found)?|no records( found)?)\s*\.?\s*$/i.test(text);
      return generic && isUiText(node) && isWholeText(node) ? { message: 'Say what is missing ("Nenhuma fatura ainda") and what makes it appear.' } : undefined;
    }),
  },
  'no-vague-link': {
    rule: 'navigation › Navigation and scrolling › Links look like links and name their destination',
    find: onStrings((text, node) => {
      const vague = /^\s*(saiba mais|clique aqui|learn more|click here|read more|leia mais)\s*$/i.test(text);
      return vague && node.type === 'JSXText' && LINK.test(elementName(node.parent)) ? { message: 'Say where the link goes or what it fixes ("Resolver a verificação do domínio").' } : undefined;
    }),
  },
  'no-disabled-zoom': {
    rule: 'mobile › Input › Fields at 16px or more on touch',
    find: (report) => ({
      Property(node) {
        const blocksZoom = (node.key.name === 'userScalable' && node.value.value === false) || (node.key.name === 'maximumScale' && node.value.value === 1);
        if (blocksZoom) report(node, { message: 'Zoom is never disabled. Give the fields 16px on touch, so iOS does not zoom by itself.' });
      },
      Literal(node) {
        if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(?!\.?\d)/.test(stringOf(node))) report(node, { message: 'Zoom is never disabled. Give the fields 16px on touch, so iOS does not zoom by itself.' });
      },
    }),
  },
};

function toRule({ rule, fixable, find }) {
  return {
    meta: { type: 'problem', fixable: fixable ? 'code' : undefined, docs: { description: rule }, schema: [] },
    create(context) {
      const source = context.sourceCode;
      return find((node, { message, fix }) => context.report({ node, message: `${message} [${rule}]`, fix: fix && ((fixer) => fix(fixer, source)) }));
    },
  };
}

const plugin = {
  meta: { name: 'ui-playbook' },
  rules: Object.fromEntries(Object.entries(checks).map(([name, check]) => [name, toRule(check)])),
};
plugin.configs = {
  recommended: { plugins: { 'ui-playbook': plugin }, rules: Object.fromEntries(Object.keys(checks).map((name) => [`ui-playbook/${name}`, 'error'])) },
};
export default plugin;
