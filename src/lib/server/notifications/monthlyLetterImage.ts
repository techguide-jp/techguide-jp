import jpeg from "jpeg-js";
import {
  maxLetterImageAlt,
  maxLetterImageBytes,
  maxLetterImageSide,
  type MonthlyLetterImage,
} from "$lib/monthlyLetterImage";

export const validJpeg = (data: string) => {
  if (data.length > Math.ceil(maxLetterImageBytes / 3) * 4) return false;
  const bytes = Buffer.from(data, "base64");
  if (
    bytes.length < 4 ||
    bytes.length > maxLetterImageBytes ||
    bytes.toString("base64") !== data ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    return false;
  try {
    const { width, height } = jpeg.decode(bytes, {
      maxMemoryUsageInMB: 64,
      maxResolutionInMP: 2.1,
      tolerantDecoding: false,
    });
    return (
      width > 0 && height > 0 && Math.max(width, height) <= maxLetterImageSide
    );
  } catch {
    return false;
  }
};

type ImageInput = { image: MonthlyLetterImage | null } | { error: string };

export const readLetterImage = (
  form: FormData,
  current: MonthlyLetterImage | null,
): ImageInput => {
  const mode = form.get("imageAction") ?? "keep";
  const alt = form.get("imageAlt") ?? current?.alt ?? "";
  const data = form.get("imageData");
  if (
    form.getAll("imageAction").length > 1 ||
    form.getAll("imageData").length > 1 ||
    (mode !== "replace" && data !== null)
  )
    return { error: "画像は1枚だけ選んでください。" };
  if (mode === "remove") return { image: null };
  if (
    typeof alt !== "string" ||
    alt.length > maxLetterImageAlt ||
    /[\r\n]/.test(alt) ||
    alt.includes("\0")
  ) {
    return {
      error: `画像の説明は1行、${maxLetterImageAlt}文字以内で入力してください。`,
    };
  }
  if (mode === "keep")
    return { image: current ? { ...current, alt: alt.trim() } : null };
  if (mode !== "replace" || typeof data !== "string" || !validJpeg(data)) {
    return { error: "画像を読み込めませんでした。別の画像を選んでください。" };
  }
  return { image: { data, alt: alt.trim() } };
};
