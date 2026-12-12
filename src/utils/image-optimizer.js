
async function fileToImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = reject;

    img.src =
      URL.createObjectURL(file);
  });
}

async function convertHeic(file) {
  // Loaded on demand, only when someone actually picks a HEIC/HEIF photo.
  // A static import here put a third-party CDN request in the boot path of the
  // WHOLE app (config.js -> image-optimizer.js), so a slow, blocked or stale CDN
  // response could stop every Lovify module from starting.
  const { default: heic2any } = await import(
    "https://cdn.jsdelivr.net/npm/heic2any/+esm"
  );

  const converted =
    await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.9,
    });

  return new File(
    [converted],
    file.name.replace(
      /\.(heic|heif)$/i,
      ".jpg"
    ),
    {
      type: "image/jpeg",
    }
  );
}

export async function optimizeProfileImage(
  file,
  artistName = "artist"
) {
  let workingFile = file;

  const extension =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase();

  if (
    extension === "heic" ||
    extension === "heif"
  ) {
    workingFile =
      await convertHeic(file);
  }

  const image =
    await fileToImage(
      workingFile
    );

  const size = Math.min(
    image.width,
    image.height
  );

  const sx =
    (image.width - size) / 2;

  const sy =
    (image.height - size) / 2;

  const canvas =
    document.createElement(
      "canvas"
    );

  canvas.width = 800;
  canvas.height = 800;

  const ctx =
    canvas.getContext("2d");

  ctx.drawImage(
    image,
    sx,
    sy,
    size,
    size,
    0,
    0,
    800,
    800
  );

  const blob =
    await new Promise(
      (resolve) => {
        canvas.toBlob(
          resolve,
          "image/webp",
          0.8
        );
      }
    );

if (!blob) {
  throw new Error(
    "Failed to generate WEBP image"
  );
}

console.log(
  "Optimized blob:",
  blob
);

console.log(
  "Blob size:",
  blob.size
);

const resultFile = new File(
  [blob],
  "profile.webp",
  {
    type: "image/webp",
  }
);

console.log(
  "Result file:",
  resultFile
);

console.log(
  "Result size:",
  resultFile.size
);

return resultFile;
}