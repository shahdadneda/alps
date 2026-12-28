// Keep the skyline in alpha. Deriving it from the lossy blue channel
// creates holes in areas of thick fog with similar extinction values.
const fs = require('node:fs')
const sharp = require('sharp')
const width = 12288,
  height = 1152
const rgb = fs.readFileSync('.checks/range.ppm').subarray(-width * height * 3)
const rgba = Buffer.alloc(width * height * 4)
for (let i = 0; i < width * height; i++) {
  rgba[4 * i] = rgb[3 * i]
  rgba[4 * i + 1] = rgb[3 * i + 1]
  rgba[4 * i + 2] = rgb[3 * i + 2]
  rgba[4 * i + 3] = rgb[3 * i + 2] === 255 ? 0 : 255
}
sharp(rgba, { raw: { width, height, channels: 4 } })
  .resize(8192, 768)
  .webp({ quality: 87, alphaQuality: 100, effort: 6, smartSubsample: true })
  .toFile('public/range.webp')
