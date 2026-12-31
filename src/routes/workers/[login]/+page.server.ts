import {
  isPublishedWorkerSurveyMonth,
  outdatedPreferencesFormMessage,
  readPreferencesInput,
} from "$lib/workerPreferences";
import { hasPublishedLetter } from "$lib/server/notifications/monthlyLetterRepository";
import { latestPublishedSurveyMonth } from "$lib/monthlyLetter";
import {
  loadPreferencesForViewer,
  updateOwnPreferences,
} from "$lib/server/workers/workerPreferencesService";
import { error, fail, redirect } from "@sveltejs/kit";
import { requireAdmin, requireUser } from "$lib/server/auth/guards";
import {
  loadPayoutAccountForViewer,
  updateOwnPayoutAccount,
} from "$lib/server/payoutAccounts/payoutAccountService";
import {
  loadWorkerProfile,
  updateWorkerAdminNote,
  updateWorkerSelfProfile,
} from "$lib/server/workers/workerProfileService";
import { getNotificationContact } from "$lib/server/notifications/contactRepository";
import { listAnsweredWorkerSurveyMonths } from "$lib/server/workers/workerPreferencesRepository";

export const load = async (event) => {
  const user = requireUser(event);
  const login = event.params.login;
  if (!user.isAdmin && user.login !== login) {
    throw redirect(303, "/work");
  }
  const latestMonth = latestPublishedSurveyMonth();
  const surveyMonth = event.url.searchParams.get("surveyMonth") ?? latestMonth;
  if (!isPublishedWorkerSurveyMonth(surveyMonth)) {
    error(404, "この月のアンケートは公開されていません。");
  }

  const profile = await loadWorkerProfile(login);
  const payoutAccount = await loadPayoutAccountForViewer(login, user);
  const canViewNotificationContact = user.isAdmin || user.login === login;
  const notificationContact = canViewNotificationContact
    ? await getNotificationContact(login)
    : null;

  const [preferences, answeredMonths, hasLetter] = await Promise.all([
    loadPreferencesForViewer(login, user, surveyMonth),
    listAnsweredWorkerSurveyMonths(login),
    user.login === login && hasPublishedLetter(surveyMonth),
  ]);
  return {
    profile: user.isAdmin
      ? profile
      : {
          ...profile,
          adminNote: "",
          adminNoteUpdatedBy: null,
          adminNoteUpdatedAt: null,
        },
    preferences,
    hasLetter,
    surveyMonths: [...new Set([latestMonth, surveyMonth, ...answeredMonths])]
      .filter((month) => month <= latestMonth)
      .sort()
      .reverse(),
    payoutAccount,
    notificationContact,
    canViewNotificationContact,
    canEditSelf: user.login === login,
  };
};

export const actions = {
  savePreferences: async (event) => {
    const user = requireUser(event);
    const preferencesInput = readPreferencesInput(
      await event.request.formData(),
    );
    const surveyMonth =
      event.url.searchParams.get("surveyMonth") ?? latestPublishedSurveyMonth();
    if (
      !preferencesInput ||
      preferencesInput.month !== surveyMonth ||
      !isPublishedWorkerSurveyMonth(surveyMonth)
    )
      return fail(409, {
        scope: "preferences",
        message: outdatedPreferencesFormMessage,
      });
    try {
      const result = await updateOwnPreferences(
        event.params.login,
        user.login,
        preferencesInput,
      );
      if (!result.ok)
        return fail(400, {
          scope: "preferences",
          message: result.message,
          preferencesInput,
        });
      return { scope: "preferences", message: "現在の希望を保存しました。" };
    } catch {
      return fail(500, {
        scope: "preferences",
        message: "希望を保存できませんでした。時間をおいて再度お試しください。",
        preferencesInput,
      });
    }
  },
  saveSelfProfile: async (event) => {
    const user = requireUser(event);
    const result = await updateWorkerSelfProfile(
      await event.request.formData(),
      user.login,
      event.params.login,
    );
    if (!result.ok) {
      return fail(400, {
        message: result.message,
        outcome: "error" as const,
        actionName: "saveSelfProfile" as const,
      });
    }
    return {
      message: "プロフィールを保存しました。",
      outcome: "success" as const,
      actionName: "saveSelfProfile" as const,
    };
  },
  savePayoutAccount: async (event) => {
    const user = requireUser(event);
    const result = await updateOwnPayoutAccount(
      await event.request.formData(),
      user.login,
      event.params.login,
    );
    if (!result.ok) {
      return fail(400, {
        messages: result.messages,
        outcome: "error" as const,
        actionName: "savePayoutAccount" as const,
      });
    }
    return {
      message: "振込先情報を保存しました。",
      outcome: "success" as const,
      actionName: "savePayoutAccount" as const,
    };
  },
  saveAdminNote: async (event) => {
    const user = requireAdmin(event);
    const result = await updateWorkerAdminNote(
      await event.request.formData(),
      user.login,
      user.isAdmin,
      event.params.login,
    );
    if (!result.ok) {
      return fail(400, {
        message: result.message,
        outcome: "error" as const,
        actionName: "saveAdminNote" as const,
      });
    }
    return {
      message: "管理者メモを保存しました。",
      outcome: "success" as const,
      actionName: "saveAdminNote" as const,
    };
  },
};
