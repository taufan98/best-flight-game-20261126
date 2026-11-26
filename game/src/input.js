// Keyboard and mouse, merged into one control vector the flight model reads.
// Keyboard: arrows or WASD to pitch and bank, Shift/Ctrl (or +/-) for the
// throttle. Mouse: moving the pointer steers the plane toward it, the wheel
// works the throttle — the game is fully playable either way.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false, wheel: 0 };
  let wheelThrottle = 0;

  function key(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    keys.add(key(e));
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.active = false;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelThrottle = Math.max(-1, Math.min(1, wheelThrottle - Math.sign(e.deltaY) * 0.08));
    mouse.wheel = wheelThrottle;
  }, { passive: false });
  canvas.addEventListener('mousedown', () => {
    mouse.active = true;
  });

  return {
    mouse,
    isDown(k) {
      return keys.has(k);
    },
    pressed(k) {
      if (!keys.has(k)) return false;
      keys.delete(k);
      return true;
    },
    // Read the merged control vector. Keyboard wins when it is held; otherwise
    // the mouse steers. Returns { pitch, roll, throttle } in -1..1.
    read(currentThrottle) {
      let pitch = 0;
      let roll = 0;
      let throttle = 0;
      if (keys.has('arrowup') || keys.has('w')) pitch += 1;
      if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
      if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
      if (keys.has('arrowright') || keys.has('d')) roll += 1;
      if (keys.has('shift')) throttle += 1;
      if (keys.has('control')) throttle -= 1;
      if (keys.has('+') || keys.has('=')) throttle += 1;
      if (keys.has('-') || keys.has('_')) throttle -= 1;
      if (pitch === 0 && roll === 0 && mouse.active) {
        // Steer toward the pointer: left/right of centre banks, above/below
        // centre pitches. A dead zone in the middle keeps the plane level.
        const dx = mouse.x - 0.5;
        const dy = mouse.y - 0.5;
        if (Math.abs(dx) > 0.04) roll = Math.max(-1, Math.min(1, dx * 3));
        if (Math.abs(dy) > 0.05) pitch = Math.max(-1, Math.min(1, -dy * 2.6));
      }
      if (throttle === 0 && mouse.wheel !== 0) {
        // The wheel sets a target throttle; ease toward it.
        throttle = Math.max(-1, Math.min(1, (mouse.wheel - currentThrottle) * 4));
      }
      return { pitch, roll, throttle };
    },
  };
}
