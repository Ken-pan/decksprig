import {PNG} from 'pngjs';

export function illustrationThumbnail(png) {
  const scale = Math.min(1, 480 / Math.max(png.width, png.height));
  const image = new PNG({width: Math.round(png.width * scale), height: Math.round(png.height * scale)});
  // Recoloring is per pixel, so nearest-neighbor sampling can run first.
  for (let y = 0; y < image.height; y++) {
    const row = Math.min(png.height - 1, Math.floor(y / scale)) * png.width;
    for (let x = 0; x < image.width; x++) {
      const source = (row + Math.min(png.width - 1, Math.floor(x / scale))) * 4;
      // Hidden RGB often contains high-entropy source data. Normalize only
      // fully transparent preview pixels, preserving even alpha=1 edges.
      const pixel = png.data[source + 3] ? png.data.readUInt32LE(source) : 0;
      image.data.writeUInt32LE(pixel, (y * image.width + x) * 4);
    }
  }
  return image;
}
