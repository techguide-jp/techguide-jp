export type MonthlyLetterImage = {
  data: string;
  alt: string;
};

export const maxLetterImageSide = 1440;
export const maxLetterImageBytes = 450 * 1024;
export const maxLetterImageAlt = 150;

export const letterImageSrc = (image: MonthlyLetterImage) =>
  `data:image/jpeg;base64,${image.data}`;

// 送信時と履歴表示時に、別の月や後の版の画像を使わない。
export const letterImageId = (month: string, version: number) =>
  `monthly-letter-${month}-v${version}`;

export const letterImageReference = (html: string) => {
  const match =
    /<img src="cid:(monthly-letter-(\d{4}-(?:0[1-9]|1[0-2]))-v(\d+))"/.exec(
      html,
    );
  return match
    ? { contentId: match[1], month: match[2], version: Number(match[3]) }
    : null;
};

export const previewLetterImage = (
  html: string,
  month: string,
  version: number,
  image: MonthlyLetterImage | null | undefined,
) =>
  image
    ? html.replace(
        `<img src="cid:${letterImageId(month, version)}"`,
        () => `<img src="${letterImageSrc(image)}"`,
      )
    : html;
