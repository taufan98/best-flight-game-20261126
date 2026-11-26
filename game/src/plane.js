// How the Kestrel K-7 looks from behind: a high-wing courier prop plane with
// a coral-red fuselage, cream wings, a spinning prop disc and lit nav lights.
// Drawn in screen space, centred where the camera sits, banked with the plane.
import { PALETTE } from './config.js';

// Draw the plane at (cx, cy) on `ctx`, banked by `roll` radians and pitched by
// `pitch` (nose up lifts the nose in the drawing). `scale` sizes the plane to
// the canvas; `t` is the running clock, used for the prop blur and the lights.
export function drawPlane(ctx, cx, cy, roll, pitch, scale, t, throttle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll * 0.55);
  ctx.scale(scale, scale);

  const noseLift = -pitch * 34;

  // Soft shadow of the plane on the air below it, so it reads as flying.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#0b2a44';
  ctx.beginPath();
  ctx.ellipse(0, 96, 74, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tail: horizontal stabiliser and fin, drawn first so the fuselage covers them.
  ctx.fillStyle = '#e2543e';
  ctx.beginPath(); // fin
  ctx.moveTo(-6, -52 + noseLift * 0.4);
  ctx.lineTo(-2, -96 + noseLift * 0.4);
  ctx.lineTo(10, -96 + noseLift * 0.4);
  ctx.lineTo(14, -52 + noseLift * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f6ead2'; // stabiliser
  ctx.beginPath();
  ctx.moveTo(-64, -46 + noseLift * 0.4);
  ctx.lineTo(-10, -56 + noseLift * 0.4);
  ctx.lineTo(10, -56 + noseLift * 0.4);
  ctx.lineTo(64, -46 + noseLift * 0.4);
  ctx.lineTo(56, -34 + noseLift * 0.4);
  ctx.lineTo(-56, -34 + noseLift * 0.4);
  ctx.closePath();
  ctx.fill();

  // Main wing, cream with coral tips, seen from behind and slightly above.
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath();
  ctx.moveTo(-118, 6 + noseLift * 0.2);
  ctx.lineTo(-16, -8 + noseLift * 0.2);
  ctx.lineTo(16, -8 + noseLift * 0.2);
  ctx.lineTo(118, 6 + noseLift * 0.2);
  ctx.lineTo(108, 20 + noseLift * 0.2);
  ctx.lineTo(-108, 20 + noseLift * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2543e'; // wing tips
  ctx.beginPath();
  ctx.moveTo(-118, 6 + noseLift * 0.2);
  ctx.lineTo(-100, 3 + noseLift * 0.2);
  ctx.lineTo(-94, 19 + noseLift * 0.2);
  ctx.lineTo(-108, 20 + noseLift * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(118, 6 + noseLift * 0.2);
  ctx.lineTo(100, 3 + noseLift * 0.2);
  ctx.lineTo(94, 19 + noseLift * 0.2);
  ctx.lineTo(108, 20 + noseLift * 0.2);
  ctx.closePath();
  ctx.fill();

  // Fuselage: a rounded courier body, coral with a cream cheatline, tapering
  // to the tail.
  ctx.fillStyle = '#e2543e';
  ctx.beginPath();
  ctx.moveTo(0, -58 + noseLift * 0.4);
  ctx.quadraticCurveTo(20, -30 + noseLift * 0.3, 17, 6 + noseLift * 0.2);
  ctx.quadraticCurveTo(15, 44, 8, 62);
  ctx.lineTo(-8, 62);
  ctx.quadraticCurveTo(-15, 44, -17, 6 + noseLift * 0.2);
  ctx.quadraticCurveTo(-20, -30 + noseLift * 0.3, 0, -58 + noseLift * 0.4);
  ctx.closePath();
  ctx.fill();
  // Cheatline and windows.
  ctx.fillStyle = '#f6ead2';
  ctx.fillRect(-15, -6 + noseLift * 0.25, 30, 5);
  ctx.fillStyle = '#20344a';
  ctx.beginPath();
  ctx.ellipse(0, -34 + noseLift * 0.35, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fc6e2'; // windscreen glint
  ctx.beginPath();
  ctx.ellipse(-3, -37 + noseLift * 0.35, 5, 3, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Fixed gear, two little wheels under the belly.
  ctx.fillStyle = '#20344a';
  ctx.beginPath();
  ctx.arc(-13, 66, 6, 0, Math.PI * 2);
  ctx.arc(13, 66, 6, 0, Math.PI * 2);
  ctx.fill();

  // Propeller: a translucent disc with two blurred blades, spinning faster
  // with the throttle. Drawn in front of the nose.
  const spin = t * (4 + throttle * 26);
  ctx.save();
  ctx.translate(0, -58 + noseLift * 0.4);
  ctx.globalAlpha = 0.16 + throttle * 0.1;
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const a of [spin, spin + Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -30, Math.sin(a) * -30);
    ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.stroke();
  }
  ctx.fillStyle = '#e2543e';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Nav lights: red on the left wing, green on the right, blinking white
  // on the tail — lit, as the brief asks, so the plane reads at a glance.
  const blink = (t % 1.2) < 0.15;
  ctx.fillStyle = '#ff4d4d';
  ctx.beginPath();
  ctx.arc(-116, 12 + noseLift * 0.2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#39d353';
  ctx.beginPath();
  ctx.arc(116, 12 + noseLift * 0.2, 4, 0, Math.PI * 2);
  ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -96 + noseLift * 0.4, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return PALETTE;
}
