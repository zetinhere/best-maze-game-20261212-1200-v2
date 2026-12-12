// Keyboard and mouse: arrows/WASD move both moths, Space spends a Mirror
// Charm, Z undoes, H hints, R restarts. Clicking a drawn button or the
// on-screen direction pad does the same things for mouse players.
export const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};
export function bindInput(canvas, handlers) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat && !KEY_DIRS[event.code]) return;
    const dir = KEY_DIRS[event.code];
    if (dir) { event.preventDefault(); handlers.move(dir); return; }
    switch (event.code) {
      case 'Space': event.preventDefault(); handlers.charm(); break;
      case 'KeyZ': handlers.undo(); break;
      case 'KeyH': handlers.hint(); break;
      case 'KeyR': handlers.restart(event.shiftKey); break;
      case 'KeyM': handlers.mute(); break;
      case 'KeyP': case 'Escape': handlers.pause(); break;
      case 'Enter': handlers.confirm(); break;
      case 'Slash': if (event.shiftKey) handlers.help(); break;
      default:
        if (/^Digit[1-8]$/.test(event.code)) handlers.level(Number(event.code.slice(5)) - 1);
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    handlers.click(x, y);
  });
}
export function hitButton(buttons, x, y) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}
