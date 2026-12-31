// PROTOTYPE, throwaway (issue #36): the bar that switches between the windsurfers.
import { MODELS, type ModelName } from '../view/prototypeModels';

const LABELS: Record<ModelName, string> = { today: "Today's windsurfer", quaternius: 'Quaternius', makehuman: 'MakeHuman' };

export function createSwitcher(show: (model: ModelName) => void) {
  const url = new URL(location.href);
  const asked = url.searchParams.get('model') as ModelName;
  let at = Math.max(0, MODELS.indexOf(asked));
  const bar = document.createElement('div');
  bar.id = 'prototype';
  bar.style.cssText =
    'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99;background:#111c;color:#fff;font:600 15px system-ui;padding:8px 14px;border-radius:99px;display:flex;gap:14px;align-items:center;box-shadow:0 2px 12px #0006;white-space:nowrap';
  const label = document.createElement('span');
  label.style.cssText = 'min-width:12.5em;text-align:center';
  const go = (to: number) => {
    at = (to + MODELS.length) % MODELS.length;
    const model = MODELS[at]!;
    label.textContent = `${at + 1}: ${LABELS[model]}`;
    url.searchParams.set('model', model);
    try {
      history.replaceState(null, '', url);
    } catch {
      // Not allowed on some file:// pages, and only a convenience.
    }
    show(model);
  };
  const arrow = (text: string, by: number) => {
    const button = document.createElement('button');
    button.textContent = text;
    button.tabIndex = -1;
    button.style.cssText = 'all:unset;cursor:pointer;padding:0 8px;font-size:18px';
    button.addEventListener('click', () => go(at + by));
    return button;
  };
  bar.append(arrow('←', -1), label, arrow('→', 1));
  document.body.append(bar);
  // The arrow keys sail, so 1, 2 and 3 switch.
  addEventListener('keydown', (event) => {
    const chosen = Number(event.key) - 1;
    if (chosen in MODELS) go(chosen);
  });
  go(at);
}
