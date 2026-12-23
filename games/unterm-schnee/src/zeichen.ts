/** The seven signs of the stones, drawn the same way on the TV and on the phones. */
export const ZEICHEN = ['moon', 'fir', 'star', 'drop', 'candle', 'flake', 'sun'] as const; const PI = Math.PI;
export function zeichne(c: CanvasRenderingContext2D, nr: number, x: number, y: number, r: number, dick = 0.13) {
  const n = ZEICHEN[nr]; c.save(); c.translate(x, y); c.scale(r, r); c.lineWidth = dick; c.lineCap = c.lineJoin = 'round'; c.beginPath();
  if (n === 'moon') { c.arc(0.12, 0, 0.88, 0.7, 2 * PI - 0.7); c.arc(0.64, 0, 0.587, -1.305, 1.305, true); c.closePath(); }
  else if (n === 'fir') { for (let i = 0; i < 3; i++) { c.moveTo(-0.3 - 0.2 * i, -0.3 + 0.5 * i); c.lineTo(0, -0.95 + 0.5 * i); c.lineTo(0.3 + 0.2 * i, -0.3 + 0.5 * i); } c.moveTo(0, -0.9); c.lineTo(0, 1); }
  else if (n === 'star') { for (let i = 0; i < 10; i++) { const q = i % 2 ? 0.4 : 0.95, b = (i * PI) / 5 - PI / 2; c.lineTo(Math.cos(b) * q, Math.sin(b) * q); } c.closePath(); }
  else if (n === 'drop') { c.moveTo(0, -0.95); c.bezierCurveTo(0.3, -0.4, 0.7, 0, 0.6, 0.45); c.arc(0, 0.38, 0.6, 0.1, PI - 0.1); c.bezierCurveTo(-0.7, 0, -0.3, -0.4, 0, -0.95); }
  else if (n === 'candle') { c.rect(-0.26, -0.08, 0.52, 1.03); c.moveTo(0, -0.08); c.lineTo(0, -0.3); c.moveTo(0, -1); c.bezierCurveTo(0.3, -0.66, 0.22, -0.32, 0, -0.32); c.bezierCurveTo(-0.22, -0.32, -0.3, -0.66, 0, -1); }
  else if (n === 'flake') { for (let i = 0; i < 6; i++) { const b = (i * PI) / 3, X = (q: number) => Math.cos(b) * q, Y = (q: number) => Math.sin(b) * q; c.moveTo(0, 0); c.lineTo(X(0.95), Y(0.95)); for (const s of [-1, 1]) { c.moveTo(X(0.55), Y(0.55)); c.lineTo(X(0.55) + Math.cos(b + s) * 0.33, Y(0.55) + Math.sin(b + s) * 0.33); } } }
  else { c.arc(0, 0, 0.42, 0, 2 * PI); for (let i = 0; i < 8; i++) { const b = (i * PI) / 4; c.moveTo(Math.cos(b) * 0.65, Math.sin(b) * 0.65); c.lineTo(Math.cos(b) * 0.95, Math.sin(b) * 0.95); } }
  c.stroke(); c.restore();
}
