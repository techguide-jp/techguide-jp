import { fail, isHttpError, isRedirect } from "@sveltejs/kit";
import { ZodError, z } from "zod";
import { ReviewError, ensure } from "./validation";

export const idSchema = z.uuid();
export function readData(form: FormData): unknown {
  const value = form.get("data");
  ensure(
    typeof value === "string" && value.length < 2800000,
    "入力内容や画像の容量を確認してください。",
  );
  return JSON.parse(value);
}
export const handleAction = async (run: () => Promise<string>) => {
  try {
    return { message: await run() };
  } catch (e) {
    if (isRedirect(e) || isHttpError(e)) throw e;
    if (e instanceof ReviewError) return fail(409, { message: e.message });
    if (e instanceof SyntaxError || e instanceof ZodError)
      return fail(400, {
        message:
          "入力内容を確認してください。必須項目、日付、金額、文字数に誤りがあります。",
      });
    const code = (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505")
      return fail(409, {
        message:
          "すでに登録されたか、募集枠が埋まりました。再読み込みしてください。",
      });
    console.error(
      "レビューの処理に失敗",
      e instanceof Error ? e.name : "unknown",
      code,
    );
    return fail(503, {
      message:
        "処理を完了できませんでした。再読み込みして最新の状態をご確認ください。",
    });
  }
};
