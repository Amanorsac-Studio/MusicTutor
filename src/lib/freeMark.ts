import type { CanvasSize } from './formats';

/**
 * The mark on the free version's recordings and streams.
 *
 * Sized from the shorter side, so it reads the same on a wide picture and a
 * tall one, and set in from the corner far enough that cropping it away takes
 * a piece of the lesson with it.
 */
export function drawFreeMark(ctx: CanvasRenderingContext2D, size: CanvasSize): void {
  const unit = Math.min(size.width, size.height);
  const font = Math.round(unit * 0.03);
  const pad = font * 0.7;
  const height = font * 2;
  const text = 'Made with MusicTutor';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.font = `600 ${font}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(text).width + pad * 2;
  const x = size.width - width - unit * 0.05;
  const y = size.height - height - unit * 0.05;
  ctx.fillStyle = 'rgba(7, 17, 27, 0.62)';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillText(text, x + pad, y + height / 2);
  ctx.restore();
}
