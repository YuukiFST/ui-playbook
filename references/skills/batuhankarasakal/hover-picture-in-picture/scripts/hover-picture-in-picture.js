(() => {
  'use strict';

  const MOTION_MS = 460;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function viewportFor(view) {
    const visual = view.visualViewport;
    return {
      left: visual?.offsetLeft ?? 0,
      top: visual?.offsetTop ?? 0,
      width: visual?.width ?? view.document.documentElement.clientWidth,
      height: visual?.height ?? view.document.documentElement.clientHeight,
    };
  }

  function placeReader(trigger, surface, { gap = 12, inset = 12 } = {}) {
    const view = surface.ownerDocument.defaultView;
    const viewport = viewportFor(view);
    const source = trigger.getBoundingClientRect();
    const left = viewport.left + inset;
    const top = viewport.top + inset;
    const right = viewport.left + viewport.width - inset;
    const bottom = viewport.top + viewport.height - inset;

    surface.style.maxWidth = Math.max(1, right - left) + 'px';
    surface.style.maxHeight = Math.max(1, bottom - top) + 'px';
    const width = surface.offsetWidth;
    let height = surface.offsetHeight;
    const above = source.top - gap - top;
    const below = bottom - source.bottom - gap;
    const opensAbove = above >= height || (below < height && above > below);
    const available = opensAbove ? above : below;
    if (available < height && available >= 160) {
      surface.style.maxHeight = available + 'px';
      height = surface.offsetHeight;
    }
    const x = clamp(source.left + (source.width - width) / 2, left, right - width);
    const y = clamp(opensAbove ? source.top - gap - height : source.bottom + gap, top, bottom - height);
    surface.style.left = x + 'px';
    surface.style.top = y + 'px';

    const originX = clamp(source.left, left, right - 1);
    const originY = clamp(source.top, top, bottom - 1);
    return {
      source,
      origin: {
        x: originX,
        y: originY,
        width: Math.max(1, clamp(source.right, left, right) - originX),
        height: Math.max(1, clamp(source.bottom, top, bottom) - originY),
      },
      target: { x, y, width, height },
      sourceVisible: source.width > 0 && source.height > 0
        && source.right > viewport.left && source.left < viewport.left + viewport.width
        && source.bottom > viewport.top && source.top < viewport.top + viewport.height,
    };
  }

  function morphKeyframes({ origin, target }) {
    const cropX = Math.max(0, (target.width - origin.width) / 2);
    const cropY = Math.max(0, (target.height - origin.height) / 2);
    return [
      {
        transform: 'translate(' + (origin.x - target.x - cropX) + 'px, ' + (origin.y - target.y - cropY) + 'px)',
        clipPath: 'inset(' + cropY + 'px ' + cropX + 'px round 12px)',
        opacity: 0,
        easing: 'cubic-bezier(.22,.62,.35,.88)',
      },
      {
        transform: 'translate(0px, 0px)',
        clipPath: 'inset(-36px round 12px)',
        opacity: 1,
      },
    ];
  }

  function connectReader({
    trigger,
    surface,
    closeButton,
    hoverDelay = 300,
    leaveDelay = 360,
    gap = 12,
    inset = 12,
  }) {
    if (trigger.tagName !== 'BUTTON' || closeButton.tagName !== 'BUTTON'
      || !surface.id || !surface.contains(closeButton)) {
      throw new TypeError('Provide a native trigger, a reader with an ID, and its native close button.');
    }

    const doc = trigger.ownerDocument;
    const view = doc.defaultView;
    const hover = view.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    const reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
    const life = new AbortController();
    function on(target, type, listener, options = {}) {
      target?.addEventListener(type, listener, { ...options, signal: life.signal });
    }

    let mode = 'closed';
    let overTrigger = false;
    let overSurface = false;
    let openTimer;
    let closeTimer;
    let layoutFrame;
    let motion;

    trigger.setAttribute('aria-controls', surface.id);
    trigger.setAttribute('aria-expanded', 'false');
    surface.hidden = true;
    surface.inert = true;

    function finishImmediately() {
      motion?.cancel();
      motion = undefined;
      if (mode === 'closed') surface.hidden = true;
    }

    function animate(open, placement) {
      if (reducedMotion.matches || typeof surface.animate !== 'function') {
        finishImmediately();
        return;
      }
      if (motion) {
        motion.updatePlaybackRate(open ? 1 : -1);
        motion.play();
        return;
      }
      motion = surface.animate(morphKeyframes(placement), { duration: MOTION_MS, fill: 'both' });
      if (!open) {
        motion.currentTime = MOTION_MS;
        motion.reverse();
      }
      motion.onfinish = () => {
        if (mode === 'closed') finishImmediately();
      };
    }

    function clearTimers() {
      view.clearTimeout(openTimer);
      view.clearTimeout(closeTimer);
    }

    function close({ restore = false } = {}) {
      clearTimers();
      if (mode === 'closed') return;
      mode = 'closed';
      overSurface = false;
      trigger.setAttribute('aria-expanded', 'false');
      if (restore) trigger.focus({ preventScroll: true });
      surface.inert = true;
      animate(false, motion ? undefined : placeReader(trigger, surface, { gap, inset }));
    }

    function open(kind) {
      clearTimers();
      if (mode !== 'closed') {
        if (kind === 'pinned') mode = kind;
        return;
      }
      surface.hidden = false;
      const placement = placeReader(trigger, surface, { gap, inset });
      if (!placement.sourceVisible) {
        finishImmediately();
        return;
      }
      mode = kind;
      surface.inert = false;
      trigger.setAttribute('aria-expanded', 'true');
      animate(true, placement);
    }

    function closeAfterGrace() {
      view.clearTimeout(closeTimer);
      if (mode !== 'preview' || overTrigger || overSurface || surface.contains(doc.activeElement)) return;
      closeTimer = view.setTimeout(() => close(), leaveDelay);
    }

    function refresh(event) {
      if (mode === 'closed' || (event?.target instanceof view.Node && surface.contains(event.target))) return;
      view.cancelAnimationFrame(layoutFrame);
      layoutFrame = view.requestAnimationFrame(() => {
        if (mode === 'closed') return;
        if (!placeReader(trigger, surface, { gap, inset }).sourceVisible) close();
        finishImmediately();
      });
    }

    on(trigger, 'pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || !hover.matches) return;
      overTrigger = true;
      clearTimers();
      if (mode === 'closed') openTimer = view.setTimeout(() => open('preview'), hoverDelay);
    });
    on(trigger, 'pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      overTrigger = false;
      view.clearTimeout(openTimer);
      closeAfterGrace();
    });
    on(surface, 'pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || !hover.matches) return;
      overSurface = true;
      view.clearTimeout(closeTimer);
    });
    on(surface, 'pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      overSurface = false;
      closeAfterGrace();
    });
    on(surface, 'focusin', () => view.clearTimeout(closeTimer));
    on(surface, 'focusout', (event) => {
      if (!surface.contains(event.relatedTarget)) view.queueMicrotask(closeAfterGrace);
    });

    on(trigger, 'click', () => {
      if (mode === 'pinned') {
        close();
      } else {
        open('pinned');
        if (mode === 'pinned') closeButton.focus({ preventScroll: true });
      }
    });
    on(closeButton, 'click', () => close({ restore: true }));
    on(doc, 'keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || mode === 'closed') return;
      const focusInside = surface.contains(doc.activeElement);
      event.preventDefault();
      close({ restore: focusInside });
    });
    on(doc, 'pointerdown', (event) => {
      if (!surface.contains(event.target) && !trigger.contains(event.target)) close();
    });
    on(view, 'resize', refresh);
    on(view, 'scroll', refresh, { capture: true, passive: true });
    on(view.visualViewport, 'resize', refresh);
    on(view.visualViewport, 'scroll', refresh);
    on(reducedMotion, 'change', finishImmediately);
    on(hover, 'change', () => {
      if (hover.matches) return;
      overTrigger = false;
      overSurface = false;
      view.clearTimeout(openTimer);
      closeAfterGrace();
    });

    const observer = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(() => refresh()) : null;
    observer?.observe(trigger);

    return {
      destroy() {
        life.abort();
        observer?.disconnect();
        view.cancelAnimationFrame(layoutFrame);
        close({ restore: surface.contains(doc.activeElement) });
        finishImmediately();
      },
    };
  }

  function supportsDocumentPictureInPicture(view = window) {
    return view.isSecureContext === true && view.top === view
      && typeof view.documentPictureInPicture?.requestWindow === 'function';
  }

  function connectDocumentPictureInPicture({ button, render, onUnavailable, width = 480, height = 320 }) {
    const view = button.ownerDocument.defaultView;
    button.hidden = !supportsDocumentPictureInPicture(view);
    let pending = false;
    let popup;
    let disposed = false;

    async function activate(event) {
      if (pending || !event.isTrusted || !view.navigator.userActivation?.isActive) return;
      if (popup && !popup.closed) {
        popup.focus();
        return;
      }
      pending = true;
      try {
        const opened = await view.documentPictureInPicture.requestWindow({ width, height });
        if (disposed) {
          opened.close();
          return;
        }
        popup = opened;
        opened.addEventListener('pagehide', () => { if (popup === opened) popup = undefined; }, { once: true });
        render(opened);
      } catch (error) {
        popup?.close();
        popup = undefined;
        if (!disposed) onUnavailable?.(error);
      } finally {
        pending = false;
      }
    }

    if (!button.hidden) button.addEventListener('click', activate);
    return () => {
      disposed = true;
      button.removeEventListener('click', activate);
      popup?.close();
    };
  }

  window.HoverPictureInPicture = Object.freeze({
    MOTION_MS,
    connectReader,
    placeReader,
    morphKeyframes,
    supportsDocumentPictureInPicture,
    connectDocumentPictureInPicture,
  });
})();
