import { fail } from "@sveltejs/kit";
import { formatMonthLabel } from "$lib/month";
import {
  monthlyLetterEditPeriod,
  monthlyLetterMaxLength,
  monthlyLetterSubjectMaxLength,
} from "$lib/monthlyLetter";
import { readLetterImage } from "$lib/server/notifications/monthlyLetterImage";
import { requireAdmin } from "$lib/server/auth/guards";
import { env } from "$lib/server/env";
import {
  getMonthlyLetterTemplates,
  getMonthlyWorkerLetter,
  saveMonthlyLetterTemplates,
  saveMonthlyWorkerLetter,
} from "$lib/server/notifications/monthlyLetterRepository";
import type { Actions, PageServerLoad } from "./$types";
import {
  defaultWorkerPartnerQuestion,
  isSurveyQuestionFormat,
  readSurveyOptions,
  surveyHintMaxLength,
  surveyOptionLimit,
  surveyOptionMaxLength,
  surveyQuestionLimit,
  surveyQuestionMaxLength,
  type WorkerSurveyQuestion,
} from "$lib/workerPreferences";
import {
  getMonthlyWorkerSurvey,
  saveMonthlyWorkerSurvey,
} from "$lib/server/workers/workerPreferencesRepository";

import { getAudienceEstimate } from "$lib/server/notifications/letterCounts";
export const load: PageServerLoad = async (event) => {
  requireAdmin(event);
  const period = monthlyLetterEditPeriod();
  const [audience, letter, templates, survey] = await Promise.all([
    getAudienceEstimate(period.settlementMonth),
    getMonthlyWorkerLetter(period.sendMonth),
    getMonthlyLetterTemplates(),
    getMonthlyWorkerSurvey(period.surveyMonth),
  ]);
  return {
    ...period,
    audience,
    previewOrigin: env.appOrigin ?? event.url.origin,
    previewHasReplyTo: Boolean(env.emailReplyTo),
    letter,
    templates,
    survey,
  };
};

export const actions = {
  saveSurvey: async (event) => {
    const admin = requireAdmin(event);
    const form = await event.request.formData();
    const sendMonth = String(form.get("surveyMonth") ?? "");
    const versionField = String(form.get("surveyVersion") ?? "");
    const version = Number(versionField);
    const labels = form.getAll("question").map(String);
    const hints = form.getAll("questionHint").map(String);
    const formats = form.getAll("questionFormat").map(String);
    const options = form.getAll("questionOptions").map(String);
    const required = form.getAll("questionRequired").map(String);
    const partnerRequired = form.get("partnerQuestionRequired");
    const surveyInput = {
      sendMonth,
      version,
      partnerQuestion: {
        ...defaultWorkerPartnerQuestion,
        label: String(form.get("partnerQuestionLabel") ?? "").trim(),
        required: partnerRequired === "true",
      },
      questions: labels.map((label, index) => {
        const format = formats[index];
        return {
          label: label.trim(),
          hint: (hints[index] ?? "").trim(),
          format: isSurveyQuestionFormat(format) ? format : ("text" as const),
          optionsText: options[index] ?? "",
          required: required[index] === "true",
        };
      }),
    };

    if (sendMonth !== monthlyLetterEditPeriod().surveyMonth) {
      return fail(409, {
        surveyInput,
        surveyExpired: true,
        surveyMessage:
          "編集できる配信月が変わりました。画面を再読み込みしてください。",
      });
    }
    if (
      !/^\d+$/.test(versionField) ||
      version >= 2147483647 ||
      labels.length !== hints.length ||
      labels.length < 1 ||
      labels.length > surveyQuestionLimit ||
      surveyInput.questions.some(
        ({ label, hint }) =>
          !label ||
          label.length > surveyQuestionMaxLength ||
          hint.length > surveyHintMaxLength,
      )
    ) {
      return fail(400, {
        surveyInput,
        surveyMessage: `設問は1〜${surveyQuestionLimit}問、各${surveyQuestionMaxLength}文字以内で入力してください。補足は${surveyHintMaxLength}文字以内です。`,
      });
    }
    if (
      formats.length !== labels.length ||
      options.length !== labels.length ||
      !formats.every(isSurveyQuestionFormat)
    ) {
      return fail(400, {
        surveyInput,
        surveyMessage: "設問ごとに回答形式を選んでください。",
      });
    }
    if (
      required.length !== labels.length ||
      !required.every((value) => value === "true" || value === "false") ||
      (partnerRequired !== "true" && partnerRequired !== "false")
    ) {
      return fail(400, {
        surveyInput,
        surveyMessage: "各設問の必須・任意を選んでください。",
      });
    }
    if (
      !surveyInput.partnerQuestion.label ||
      surveyInput.partnerQuestion.label.length > surveyQuestionMaxLength
    ) {
      return fail(400, {
        surveyInput,
        surveyMessage: `提携案件への参画希望の質問文は${surveyQuestionMaxLength}文字以内で入力してください。`,
      });
    }
    const questions = surveyInput.questions.map<WorkerSurveyQuestion>(
      ({ label, hint, format, optionsText, required }) =>
        format === "text"
          ? { label, hint, required }
          : {
              label,
              hint,
              required,
              format,
              options: readSurveyOptions(optionsText),
            },
    );
    const invalidOptionsIndex = questions.findIndex(
      ({ options }) =>
        options &&
        (options.length < 2 ||
          options.length > surveyOptionLimit ||
          options.some((option) => option.length > surveyOptionMaxLength) ||
          new Set(options).size !== options.length),
    );
    if (invalidOptionsIndex !== -1) {
      return fail(400, {
        surveyInput,
        surveyMessage: `設問${invalidOptionsIndex + 1}の選択肢は、重複しない内容を2〜${surveyOptionLimit}件入力してください。1件あたり${surveyOptionMaxLength}文字以内です。`,
      });
    }
    try {
      const saved = await saveMonthlyWorkerSurvey({
        sendMonth,
        version,
        questions: [...questions, surveyInput.partnerQuestion],
        updatedBy: admin.login,
      });
      if (!saved)
        return fail(409, {
          surveyInput,
          surveyMessage:
            "別の画面で設問が更新されました。入力を控えて再読み込みしてください。",
        });
      return {
        surveyMessage: `${formatMonthLabel(sendMonth)}配信分の設問を保存しました。`,
      };
    } catch {
      return fail(500, {
        surveyInput,
        surveyMessage:
          "設問を保存できませんでした。時間をおいて再度お試しください。",
      });
    }
  },
  saveTemplates: async (event) => {
    requireAdmin(event);
    const form = await event.request.formData();
    const templateInput = {
      requiredSubject: String(form.get("requiredSubject") ?? ""),
      standardSubject: String(form.get("standardSubject") ?? ""),
      defaultBody: String(form.get("defaultBody") ?? ""),
    };
    const versionField = String(form.get("templatesVersion") ?? "");
    const version = Number(versionField);
    const inputs = { templateInput, templatesVersion: versionField };

    if (!/^\d+$/.test(versionField) || version >= 2147483647) {
      return fail(400, {
        ...inputs,
        templatesMessage: "画面を開き直してください。",
      });
    }
    if (
      [templateInput.requiredSubject, templateInput.standardSubject].some(
        (subject) =>
          !subject.trim() ||
          subject.length > monthlyLetterSubjectMaxLength ||
          /[\r\n\u0085\u2028\u2029]/.test(subject),
      )
    ) {
      return fail(400, {
        ...inputs,
        templatesMessage: `件名はどちらも${monthlyLetterSubjectMaxLength}文字以内の1行で入力してください。`,
      });
    }
    if (
      !templateInput.defaultBody.trim() ||
      templateInput.defaultBody.length > monthlyLetterMaxLength
    ) {
      return fail(400, {
        ...inputs,
        templatesMessage: `デフォルト文は1〜${monthlyLetterMaxLength.toLocaleString("ja-JP")}文字で入力してください。`,
      });
    }

    try {
      const saved = await saveMonthlyLetterTemplates(
        {
          requiredSubject: templateInput.requiredSubject.trim(),
          standardSubject: templateInput.standardSubject.trim(),
          defaultBody: templateInput.defaultBody.replace(/\r\n?/g, "\n").trim(),
        },
        version,
      );
      if (!saved) {
        return fail(409, {
          ...inputs,
          templatesMessage:
            "別の画面で共通設定が更新されました。入力を控えて再読み込みしてください。",
        });
      }
      return { templatesMessage: "月次メールの共通設定を保存しました。" };
    } catch {
      return fail(500, {
        ...inputs,
        templatesMessage:
          "共通設定を保存できませんでした。時間をおいて再度お試しください。",
      });
    }
  },
  save: async (event) => {
    const admin = requireAdmin(event);
    const form = await event.request.formData();
    const body = String(form.get("body") ?? "");
    const sendMonth = String(form.get("sendMonth") ?? "");
    const version = Number(form.get("version") ?? "invalid");
    if (sendMonth !== monthlyLetterEditPeriod().sendMonth) {
      return fail(409, {
        message:
          "本文の保存期限を過ぎました。入力を控えて画面を再読み込みしてください。",
        letterExpired: true,
        body,
        sendMonth,
      });
    }
    if (!Number.isSafeInteger(version) || version < 0 || version > 2147483647) {
      return fail(400, {
        message: "画面を開き直してください。",
        body,
        sendMonth,
      });
    }
    if (body.length > monthlyLetterMaxLength) {
      return fail(400, {
        message: `本文は${monthlyLetterMaxLength.toLocaleString("ja-JP")}文字以内で入力してください。`,
        body,
        sendMonth,
        version,
      });
    }

    try {
      const current =
        version > 0 ? await getMonthlyWorkerLetter(sendMonth) : null;
      const result = readLetterImage(form, current?.image ?? null);
      if ("error" in result)
        return fail(400, { message: result.error, body, sendMonth, version });
      if (result.image && !body.trim()) {
        return fail(400, {
          message: "画像を載せる場合は本文も入力してください。",
          body,
          sendMonth,
          version,
        });
      }
      const saved = await saveMonthlyWorkerLetter({
        image: result.image,
        sendMonth,
        body: body.replace(/\r\n?/g, "\n").trim(),
        updatedBy: admin.login,
        version,
      });
      if (!saved) {
        return fail(409, {
          message:
            "別の画面で本文が更新されました。入力を控えて再読み込みしてください。",
          body,
          sendMonth,
          version,
        });
      }
      return { message: "お手紙を保存しました。" };
    } catch {
      return fail(500, {
        message:
          "お手紙を保存できませんでした。時間をおいて再度お試しください。",
        body,
        sendMonth,
        version,
      });
    }
  },
} satisfies Actions;
