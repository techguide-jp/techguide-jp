import { clearProjectIssuesCache } from "$lib/server/github/projectClient";
import { error, json } from "@sveltejs/kit";
import {
  homeThreads,
  reviewCampaigns,
  reviewTasks,
  auditLogs,
  authSessions,
  emailDeliveries,
  emailNotificationEvents,
  monthlyWorkerLetters,
  monthlyWorkerLetterSettings,
  monthlyWorkerSurveys,
  monthlyWorkerSurveyResponses,
  githubProjectStatusSyncs,
  issueCompletionReports,
  issueHourlyRates,
  monthlyFeedback,
  monthlyPayments,
  monthlySettlementSnapshots,
  monthlyWorkSubmissions,
  paymentNotices,
  supplementalPayments,
  userNotificationContacts,
  workLogChangeRequests,
  workerPayoutAccounts,
  workerCollaborations,
  workerProfiles,
  workSessions,
} from "$lib/server/db/schema";
import { db } from "$lib/server/db/client";
import { env } from "$lib/server/env";
import { cleanupEmailPreviews } from "$lib/server/notifications/previewStore";
import { defaultMonthlyLetterTemplates } from "$lib/monthlyLetter";

export const POST = async () => {
  if (!env.e2eTestMode) {
    throw error(404, "Not found");
  }

  clearProjectIssuesCache();
  await db.delete(homeThreads);
  await db.delete(reviewTasks);
  await db.delete(reviewCampaigns);
  await db.delete(auditLogs);
  await db.delete(emailDeliveries);
  await db.delete(emailNotificationEvents);
  await db.delete(monthlyWorkerLetters);
  await db.delete(monthlyWorkerSurveys);
  await db.delete(monthlyWorkerSurveyResponses);
  await db
    .insert(monthlyWorkerLetterSettings)
    .values(defaultMonthlyLetterTemplates)
    .onConflictDoUpdate({
      target: monthlyWorkerLetterSettings.id,
      set: { ...defaultMonthlyLetterTemplates, version: 1 },
    });
  await db.delete(paymentNotices);
  await db.delete(supplementalPayments);
  await db.delete(issueCompletionReports);
  await db.delete(monthlyPayments);
  await db.delete(monthlySettlementSnapshots);
  await db.delete(monthlyWorkSubmissions);
  await db.delete(monthlyFeedback);
  await db.delete(issueHourlyRates);
  await db.delete(workLogChangeRequests);
  await db.delete(workSessions);
  await db.delete(githubProjectStatusSyncs);
  await db.delete(authSessions);
  await db.delete(workerPayoutAccounts);
  await db.delete(workerCollaborations);
  await db.delete(workerProfiles);
  await db.delete(userNotificationContacts);
  await cleanupEmailPreviews(0, 0);

  return json({ ok: true });
};
