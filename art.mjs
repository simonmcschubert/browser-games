// Makes the home page pictures in art/ from the artwork of the games. Only needed when that artwork changes:
// node art.mjs <polterprix folder> <thornkeep folder> <overcommit folder>
import sharp from 'sharp';
import { copyFileSync } from 'node:fs';
const [polterprix, thornkeep, overcommit] = process.argv.slice(2);
const picture = { quality: 52, effort: 6 }, logo = { quality: 64, effort: 6 };
// Thornkeep: a wolf meets a snapping plant in the moonlit garden.
const beasts = sharp(`${thornkeep}/tools/art/mammals.webp`), { width, height } = await beasts.metadata();
const wolf = await beasts.extract({ left: 0, top: height >> 1, width: Math.floor(width / 3), height: height >> 1 }).resize({ width: 380 }).toBuffer();
const plant = await sharp(`${thornkeep}/assets/botany.webp`).extract({ left: 624, top: 416, width: 208, height: 208 }).flop().resize({ width: 215 }).toBuffer();
const ground = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1672" height="941"><defs><radialGradient id="g"><stop stop-color="#b9f0d8" stop-opacity=".38"/><stop offset="1" stop-color="#b9f0d8" stop-opacity="0"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="9"/></filter></defs><ellipse cx="836" cy="500" rx="420" ry="230" fill="url(#g)"/><g filter="url(#b)" fill="#020c0a" fill-opacity=".75"><ellipse cx="770" cy="640" rx="160" ry="16"/><ellipse cx="1002" cy="598" rx="92" ry="13"/></g></svg>');
await Promise.all([
  sharp(`${polterprix}/release/store/library_hero.png`).extract({ left: 900, top: 0, width: 2100, height: 1240 }).resize({ height: 960 }).avif(picture).toFile('art/polterprix.avif'),
  sharp(`${polterprix}/release/store/library_logo.png`).trim().resize({ width: 640 }).avif(logo).toFile('art/polterprix-logo.avif'),
  sharp(`${thornkeep}/assets/moonveil-garden.webp`).composite([{ input: ground }, { input: wolf, left: 575, top: 285 }, { input: plant, left: 895, top: 395 }]).avif(picture).toFile('art/thornkeep.avif'),
  sharp(`${thornkeep}/assets/wordmark.webp`).trim().resize({ width: 720 }).avif(logo).toFile('art/thornkeep-logo.avif'),
  sharp(`${overcommit}/art/salt_flats.webp`).resize({ height: 960 }).avif(picture).toFile('art/overcommit.avif'),
]);
copyFileSync(`${overcommit}/art/wordmark.svg`, 'art/overcommit-logo.svg');
