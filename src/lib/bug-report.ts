// Never derive diagnostics from URL, search params, DOM, console logs, storage, or headers.
import { MEMBER_TABS } from "./route";
import { currentBuildId } from "./version-check";

export const BUG_REPORT_MAX = 2000;
export const BUG_REPORT_MIN = 10;
export const bugReportStatuses = { new: "Yeni", in_review: "İnceleniyor", resolved: "Çözüldü" } as const;
export type BugReportStatus = keyof typeof bugReportStatuses;
export const bugReportScreens: Record<string,string> = { home:"Özet", studio:"Teklif Stüdyosu", pending:"Formlar", approved:"Onaylanan formlar", archive:"Müşteriler", accounting:"Ön Muhasebe", glass:"Cam Siparişi", settings:"Ayarlar", stats:"Raporlar", calendar:"Planlama", unknown:"Bilinmiyor" };
export type BugReportInput = { submission_id: string; description: string; screen: string; app_version: string };
export type BugReport = BugReportInput & { id:string; tenant_id:string; status:BugReportStatus; created_at:string; updated_at:string };
export function bugReportContext(tab:string, build = currentBuildId()) {
  return { screen: MEMBER_TABS.has(tab) ? tab : "unknown", app_version: /^[A-Za-z0-9._-]{1,80}$/.test(build) ? build : "unknown" };
}
