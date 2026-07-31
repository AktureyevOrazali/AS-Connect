const { Jimp } = require('jimp');
const path = 'img/logo.png';
const threshold = 35;

Jimp.read(path).then(img => {
  const w = img.bitmap.width;
  const h = img.bitmap.height;
  const visited = new Uint8Array(w * h);
  const queue = [];
  const isWhite = (x, y) => {
    const i = img.getPixelColor(x, y);
    const a = (i >>> 24) & 255;
    const r = (i >> 16) & 255;
    const g = (i >> 8) & 255;
    const b = i & 255;
    return a > 0 && r > 255 - threshold && g > 255 - threshold && b > 255 - threshold;
  };
  const add = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isWhite(x, y)) {
      queue.push({x, y});
      img.setPixelColor(0x00000000, x, y);
    }
  };
  for (let x = 0; x < w; x++) { add(x, 0); add(x, h - 1); }
  for (let y = 0; y < h; y++) { add(0, y); add(w - 1, y); }
  while (queue.length) {
    const {x, y} = queue.shift();
    add(x + 1, y);
    add(x - 1, y);
    add(x, y + 1);
    add(x, y - 1);
  }
  return img.write(path);
}).then(() => console.log('Background removed')).catch(err => { console.error(err); process.exit(1); });
