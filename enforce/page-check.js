// Runs inside a rendered page and lists the playbook rules it breaks: the ones that only show after layout.
// Load it as a classic script (paste it in a console, `page.addScriptTag`, `agent-browser eval`), then call `uiPlaybookCheck()`.
// Returns [{ check, rule, element, problem }]; an empty list is a pass. It only reads the page.
// `uiPlaybookCheck.rules` maps each check to its guideline, "topic › section › name", verified by `npm run check`.
globalThis.uiPlaybookCheck = (() => {
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const styleOf = (element) => getComputedStyle(element);
  const isShown = (element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && element.getBoundingClientRect().width > 1;
  const textOf = (element) => element.textContent.replace(/\s+/g, ' ').trim();
  const nameOf = (element) => {
    const id = element.id ? `#${element.id}` : '';
    const slot = element.dataset.slot ? `[data-slot=${element.dataset.slot}]` : '';
    return `${element.localName}${id}${slot} "${(textOf(element) || element.getAttribute('aria-label') || element.getAttribute('placeholder') || '').slice(0, 50)}"`;
  };
  const textRects = (element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter((rect) => rect.width > 0);
  };
  const isNumber = (text) => /^[-+−(]?\s*(R\$|US\$|\$|€|£)?\s*[-+−]?\d[\d.,\s]*\s*(%|[a-zA-Z]{1,3})?\)?$/.test(text);

  // Columns of real tables whose body cells are all numbers or dashes, with at least two numbers.
  function numericColumns() {
    return all('table').filter(isShown).flatMap((table) => {
      const rows = [...table.tBodies].flatMap((body) => [...body.rows]).filter((row) => row.cells.length > 1 && isShown(row));
      const head = table.tHead?.rows[table.tHead.rows.length - 1];
      if (!head || rows.some((row) => row.cells.length !== head.cells.length)) return [];
      return [...head.cells].flatMap((header, index) => {
        const cells = rows.map((row) => row.cells[index]).filter((cell) => !/^[-–—]?$/.test(textOf(cell)));
        return cells.length > 1 && cells.every((cell) => isNumber(textOf(cell))) ? [{ table, header, cells }] : [];
      });
    });
  }
  const textEdge = (cell, side) => {
    const rects = textRects(cell);
    return side === 'right' ? Math.max(...rects.map((rect) => rect.right)) : Math.min(...rects.map((rect) => rect.left));
  };
  const deepestText = (element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, (node) => (/\d/.test(node.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP));
    return walker.nextNode()?.parentElement ?? element;
  };
  const spread = (values) => Math.max(...values) - Math.min(...values);

  const checks = {
    'sideways-scroll': {
      rule: 'mobile › Layout › Nothing scrolls sideways by accident',
      find: () => {
        const page = document.scrollingElement;
        const extra = page.scrollWidth - page.clientWidth;
        return extra > 1 ? [[page, `the page is ${extra}px wider than the window`]] : [];
      },
    },
    'numbers-right-aligned': {
      rule: 'tables-and-lists › Tables › Numbers right-aligned, header too',
      find: () => numericColumns().flatMap(({ header, cells }) => {
        if (spread(cells.map((cell) => textEdge(cell, 'right'))) > 1.5) return [[header, 'the numbers below do not end on the same x']];
        return [];
      }),
    },
    'tabular-figures': {
      rule: 'tables-and-lists › Tables › Tabular figures, one precision',
      find: () => numericColumns().flatMap(({ header, cells }) => {
        const loose = cells.some((cell) => {
          const style = styleOf(deepestText(cell));
          return !style.fontVariantNumeric.includes('tabular-nums') && !style.fontFeatureSettings.includes('tnum') && !/mono/i.test(style.fontFamily.split(',')[0]);
        });
        return loose ? [[header, 'the numbers below do not use `tabular-nums`']] : [];
      }),
    },
    'stable-scrollbar': {
      rule: 'layout-and-hierarchy › Stable layout › A scrollbar that appears moves nothing',
      find: () => {
        if (innerWidth <= 640) return []; // phones draw the scrollbar over the content
        const scrollers = new Set(numericColumns().flatMap(({ table }) => {
          let box = table.parentElement;
          while (box && box !== document.body && !/auto/.test(styleOf(box).overflowY)) box = box.parentElement;
          const bounded = box && box !== document.body && (styleOf(box).maxHeight !== 'none' || box.scrollHeight > box.clientHeight + 1);
          return bounded ? [box] : [];
        }));
        return [...scrollers].filter((box) => !styleOf(box).scrollbarGutter.includes('stable')).map((box) => [box, 'the numbers jump sideways when its scrollbar appears; add `scrollbar-gutter: stable`']);
      },
    },
    'lone-word-heading': {
      rule: 'typography-and-truncation › Wrapping and rhythm › No heading leaves one word alone',
      find: () => all('h1, h2, h3, h4').filter((heading) => isShown(heading) && /\s/.test(textOf(heading))).flatMap((heading) => {
        const words = [];
        const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          for (const match of walker.currentNode.data.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(walker.currentNode, match.index);
            range.setEnd(walker.currentNode, match.index + match[0].length);
            words.push(range.getBoundingClientRect());
          }
        }
        const last = words.at(-1);
        const alone = words.length > 2 && words.at(-2).bottom <= last.top + 1 && !/balance|pretty/.test(styleOf(heading).textWrapStyle ?? styleOf(heading).textWrap);
        return alone ? [[heading, 'its last line has a single word; add `text-wrap: balance`']] : [];
      }),
    },
    'cut-without-ellipsis': {
      rule: 'typography-and-truncation › Truncation › Clipped text ends in an ellipsis',
      find: () => all('body *').filter((element) => element.childElementCount === 0 && textOf(element) && element.scrollWidth > element.clientWidth + 1 && isShown(element)).flatMap((element) => {
        const style = styleOf(element);
        const cut = /hidden|clip/.test(style.overflowX) && style.textOverflow !== 'ellipsis' && style.maskImage === 'none' && element.clientWidth > 1;
        return cut ? [[element, 'its text is cut with no sign that there is more']] : [];
      }),
    },
    'squashed-icon': {
      rule: 'layout-and-hierarchy › Stable layout › Say which children shrink',
      find: () => all('svg[viewBox]').filter((icon) => icon.checkVisibility({ opacityProperty: true, visibilityProperty: true })).flatMap((icon) => {
        const { width, height } = icon.viewBox.baseVal;
        const box = icon.getBoundingClientRect();
        const squashed = width === height && box.height <= 48 && /flex/.test(styleOf(icon.parentElement).display) && box.height - box.width > 1 && styleOf(icon).flexShrink !== '0';
        return squashed ? [[icon.parentElement, `its ${Math.round(box.height)}px icon was squeezed to ${Math.round(box.width)}px; add \`flex-shrink: 0\``]] : [];
      }),
    },
    'small-field-text': {
      rule: 'mobile › Input › Fields at 16px or more on touch',
      find: () => (innerWidth > 640 ? [] : all('input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden], [type=button], [type=submit]), textarea, select').filter((field) => isShown(field) && parseFloat(styleOf(field).fontSize) < 16).map((field) => [field, `its text is ${styleOf(field).fontSize}; under 16px, iOS zooms the page when it gets focus`])),
    },
    'grows-from-center': {
      rule: 'motion › Motion and continuity › Grow from the trigger',
      find: () => all('[role=menu], [role=listbox], [data-slot=popover-content]').filter(isShown).flatMap((popup) => {
        const style = styleOf(popup);
        const moves = style.animationName !== 'none' || /transform|scale|all/.test(style.transitionProperty);
        const [x, y] = style.transformOrigin.split(' ').map(parseFloat);
        const centered = Math.abs(x - popup.offsetWidth / 2) < 1 && Math.abs(y - popup.offsetHeight / 2) < 1;
        return moves && parseFloat(style.transitionDuration) + parseFloat(style.animationDuration) > 0 && centered ? [[popup, 'it scales from its own center; set `transform-origin` to the variable the library gives for the trigger']] : [];
      }),
    },
    'dark-page-declared': {
      rule: 'surfaces-color-icons › Surfaces and icons › Dark pages declare it',
      find: () => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const background = [document.body, document.documentElement].map((element) => styleOf(element).backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)');
        if (!background) return [];
        canvas.fillStyle = background;
        canvas.fillRect(0, 0, 1, 1);
        const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
        const dark = 0.2126 * red + 0.7152 * green + 0.0722 * blue < 60;
        return dark && !styleOf(document.documentElement).colorScheme.includes('dark') ? [[document.documentElement, 'the page is dark but scrollbars and native controls stay light; set `color-scheme: dark`']] : [];
      },
    },
  };

  const run = () => Object.entries(checks).flatMap(([check, { rule, find }]) => find().map(([element, problem]) => ({ check, rule, element: nameOf(element), problem })));
  run.rules = Object.fromEntries(Object.entries(checks).map(([check, { rule }]) => [check, rule]));
  return run;
})();
