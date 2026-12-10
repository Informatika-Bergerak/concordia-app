DROP INDEX "ReportStatusNotification_statusHistoryId_key";

CREATE INDEX "ReportStatusNotification_statusHistoryId_idx" ON "ReportStatusNotification"("statusHistoryId");
