export function createInput(canvas) {
  const held = new Set();
  let pointer = null;
  const controlKeys = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS',
    'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'Enter', 'KeyP', 'Escape',
    'Digit1', 'Digit2', 'Digit3',
  ]);

  window.addEventListener('keydown', (event) => {
    if (!controlKeys.has(event.code)) return;
    held.add(event.code);
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX / innerWidth * 2 - 1, y: event.clientY / innerHeight * 2 - 1 };
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; });

  return {
    steering() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      const up = held.has('ArrowUp') || held.has('KeyW');
      const down = held.has('ArrowDown');
      const throttleUp = held.has('ShiftLeft') || held.has('ShiftRight');
      const throttleDown = held.has('ControlLeft') || held.has('ControlRight') || held.has('KeyS');
      return {
        steerX: (right ? 1 : 0) - (left ? 1 : 0),
        steerY: (down ? 1 : 0) - (up ? 1 : 0),
        throttleUp,
        throttleDown,
        pointer,
      };
    },
    startRequested() { return held.has('Space') || held.has('Enter'); },
    pauseRequested() { return held.has('KeyP') || held.has('Escape'); },
    get key1() { return held.has('Digit1'); },
    get key2() { return held.has('Digit2'); },
    get key3() { return held.has('Digit3'); },
  };
}
