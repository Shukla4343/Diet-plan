// Run once: node generate-icons.js  (no external deps needed)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPNG(size) {
  // Draw a solid blue square with a white circle
  const pixels = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2, r = size * 0.38;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = x - cx, dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const corner = Math.min(x, y, size - 1 - x, size - 1 - y);

      if (corner < size * 0.15) {
        // Rounded corner — transparent
        const cr = size * 0.15;
        const cdx = Math.max(0, cr - Math.min(x, size - 1 - x));
        const cdy = Math.max(0, cr - Math.min(y, size - 1 - y));
        if (cdx * cdx + cdy * cdy > cr * cr) {
          pixels[i + 3] = 0; continue;
        }
      }

      if (dist < r) {
        // White circle
        pixels[i] = 255; pixels[i + 1] = 255; pixels[i + 2] = 255; pixels[i + 3] = 255;
      } else {
        // Blue background  #2563eb = 37,99,235
        pixels[i] = 37; pixels[i + 1] = 99; pixels[i + 2] = 235; pixels[i + 3] = 255;
      }
    }
  }

  // Encode as PNG manually
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);

  function chunk(type, data) {
    const typeBuf = Buffer.from(type);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crcBuf = Buffer.alloc(4);
    let crc = 0xffffffff;
    const crcData = Buffer.concat([typeBuf, data]);
    for (const b of crcData) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc ^= 0xffffffff;
    crcBuf.writeUInt32BE(crc >>> 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA

  // Build raw scanlines
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter type None
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.join(__dirname, 'frontend', 'public');
fs.writeFileSync(path.join(outDir, 'icon-192.png'), createPNG(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), createPNG(512));
console.log('✅ Icons generated → frontend/public/icon-192.png & icon-512.png');
