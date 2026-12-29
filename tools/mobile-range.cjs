// The relief is shader data. Preserve the skyline alpha separately from
// the lossy colour channels, just as in the full-size bake.
const sharp = require('sharp')
sharp('public/range.webp')
  .resize(4096, 384)
  .webp({ quality: 82, alphaQuality: 100, effort: 6, smartSubsample: true })
  .toFile('public/range-mobile.webp')
