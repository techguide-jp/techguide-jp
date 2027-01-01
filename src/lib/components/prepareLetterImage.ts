import {
  maxLetterImageSide,
  maxLetterImageBytes,
} from "$lib/monthlyLetterImage";

export const letterImageTypes = ["image/jpeg", "image/png", "image/webp"];
export const letterImageLimitMB = 10;

export const prepareLetterImage = async (file: File) => {
  if (!letterImageTypes.includes(file.type)) {
    throw new Error("JPEG、PNG、WebPのいずれかを選んでください。");
  }
  if (file.size > letterImageLimitMB * 1024 * 1024) {
    throw new Error(`${letterImageLimitMB}MB以下の画像を選んでください。`);
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ratio = Math.min(
      1,
      maxLetterImageSide / Math.max(bitmap.width, bitmap.height),
    );
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    // 写真の向きを反映し、位置情報等を含めずに白背景の静止画へ変換する。
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.78, 0.65, 0.5, 0.35]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (!url.startsWith("data:image/jpeg;base64,")) throw new Error();
      const data = url.split(",")[1];
      if (data.length <= (maxLetterImageBytes * 4) / 3) return data;
    }
    throw new Error("圧縮後の画像が大きすぎます。小さい画像を選んでください。");
  } finally {
    bitmap.close();
  }
};
