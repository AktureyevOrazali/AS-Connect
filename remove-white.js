const { Jimp } = require('jimp');
const path = 'img/logo.png';
const threshold = 35;

Jimp.read(path).then(img => {
  const w = img.bitmap.width;
  const h = img.bitmap.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = img.getPixelColor(x, y);
      const a = (i >>> 24) & 255;
      const r = (i >> 16) & 255;
      const g = (i >> 8) & 255;
      const b = i & 255;
      if (a > 0 && r > 255 - threshold && g > 255 - threshold && b > 255 - threshold) {
        img.setPixelColor(0x00000000, x, y);
      }
    }
  }
  return img.write(path);
}).then(() => console.log('White removed')).catch(err => { console.error(err); process.exit(1); });
