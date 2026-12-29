"use client";

import { DownloadButton } from "@/components/admin/DownloadButton";
import { adminReportsContent } from "@/content/pl/admin-reports";
import type { ReportKind, ReportPeriod } from "@/lib/types/admin-reports";

const { export: content } = adminReportsContent;

// A client component, because the texts hold a function.
export function ExportReportButton({
  report,
  period: { from, to },
}: {
  report: ReportKind;
  period: ReportPeriod;
}) {
  return (
    <DownloadButton
      url="/api/admin/reports/export"
      body={{ report, from, to }}
      texts={{
        ...content,
        button: content.buttons[report],
        fileName: () => content.fileName(content.fileNames[report], from, to),
      }}
    />
  );
}
