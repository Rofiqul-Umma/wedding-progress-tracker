/**
 * Reference-counted overlay stack so stacked dialogs (`ConfirmModal` over
 * `Modal`, `ImageViewer` over `PreviewModal`) keep `#app-shell` inert until the
 * final overlay closes, while temporarily marking lower overlays inert.
 */
const stack: HTMLElement[] = [];

export function hasActiveOverlay(): boolean {
  return stack.length > 0;
}

export function acquireOverlayLayer(layer: HTMLElement | null): () => void {
  const shell = typeof document !== 'undefined' ? document.getElementById('app-shell') : null;
  if (layer) {
    const prevTop = stack[stack.length - 1];
    if (prevTop && prevTop !== layer) {
      prevTop.setAttribute('inert', '');
    }
    stack.push(layer);
  }
  if (shell) {
    shell.setAttribute('inert', '');
  }

  return () => {
    if (layer) {
      const idx = stack.lastIndexOf(layer);
      if (idx !== -1) stack.splice(idx, 1);
      layer.removeAttribute('inert');
    }
    const nextTop = stack[stack.length - 1];
    if (nextTop) {
      nextTop.removeAttribute('inert');
    } else if (shell) {
      shell.removeAttribute('inert');
    }
  };
}
