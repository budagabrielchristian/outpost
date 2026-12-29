import { Suspense } from "react";
import { SidebarView } from "@/components/shell/Sidebar";
import { ViewerSidebar } from "@/components/shell/ViewerSidebar";
import { OnboardingGate } from "@/components/shell/OnboardingGate";
import { LessonWatcher } from "@/components/shell/LessonWatcher";

/** Everything you train with: pages beside the sidebar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Suspense fallback={<SidebarView viewer={null} authEnabled={false} pathname="" />}>
        <ViewerSidebar />
      </Suspense>
      <main className="min-w-0 flex-1 pt-12 pb-20 md:pt-0 md:pb-0">{children}</main>
      <Suspense fallback={null}>
        <OnboardingGate />
      </Suspense>
      <Suspense fallback={null}>
        <LessonWatcher />
      </Suspense>
    </div>
  );
}
