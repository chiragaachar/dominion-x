import sharp from "sharp";
import { readFileSync } from "node:fs";
const logo = readFileSync("public/mark.svg", "utf-8").replace(
  "<svg ",
  '<svg x="170" y="190" width="660" height="620" ',
);
for (const size of [192, 512])
  await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><rect width="1000" height="1000" fill="#000000"/>' +
        logo +
        "</svg>",
    ),
  )
    .resize(size)
    .png()
    .toFile("public/icon-" + size + ".png");
