const { Jimp } = require('jimp');
const path = require('path');

const SRC = path.join(__dirname, 'wwasd.png');
const OUT = path.join(__dirname, 'img');

(async () => {
  const src = await Jimp.read(SRC);

  // 1. Горизонтальный логотип для шапки/логина: max 700 px по ширине
  const logo = src.clone().resize({ w: 700, h: Jimp.AUTO });
  await logo.write(path.join(OUT, 'logo.png'));

  // 2. Квадратная обрезка значка (только графический символ слева)
  const iconSrc = src.clone().crop({ x: 0, y: 180, w: 580, h: 580 });

  // 3. Иконки
  const sizes = [
    { file: 'logo-icon.png', size: 512, bg: null },
    { file: 'logo-icon-192.png', size: 192, bg: null },
    { file: 'apple-touch-icon.png', size: 180, bg: 0xFFFFFFFF },
    { file: 'favicon-32x32.png', size: 32, bg: 0xFFFFFFFF },
  ];

  for (const { file, size, bg } of sizes) {
    let canvas;
    if (bg) {
      canvas = new Jimp({ width: size, height: size, color: bg });
    } else {
      canvas = new Jimp({ width: size, height: size, color: 0x00000000 });
    }

    const resized = iconSrc.clone().resize({ w: size, h: size });
    canvas.composite(resized, 0, 0);
    await canvas.write(path.join(OUT, file));
  }

  console.log('Logos generated in img/');
})().catch(e => { console.error(e); process.exit(1); });
