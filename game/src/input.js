// Emberwild — keyboard and mouse, in one place. The game reads this module
// and never touches a DOM event directly, so the input mapping is one list
// to read and one place to change.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false },
    // One-shot actions the game loop consumes each frame.
    pressed: new Set(),
  };

  const keyName = (event) => event.key.toLowerCase();

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.add(key);
      input.keys.add(key);
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** The movement vector from the keys held down right now. */
export function moveVector(input) {
  let dx = 0;
  let dy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) dx -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) dx += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) dy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) dy += 1;
  return { dx, dy };
}

/** True once for a key pressed since the last frame; consumes it. */
export function wasPressed(input, key) {
  if (!input.pressed.has(key)) return false;
  input.pressed.delete(key);
  return true;
}

/** True once for a mouse click since the last frame; consumes it. */
export function wasClicked(input) {
  if (!input.mouse.clicked) return false;
  input.mouse.clicked = false;
  return true;
}

/** Clear the one-shot presses at the end of a frame. */
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
