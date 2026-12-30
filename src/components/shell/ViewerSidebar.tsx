import { getViewer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Sidebar } from "./Sidebar";

/** Sidebar with the signed-in user. Rendered inside <Suspense> because it reads cookies. */
export async function ViewerSidebar() {
  const viewer = await getViewer();
  return (
    <Sidebar
      viewer={
        viewer
          ? {
              name: viewer.profile.display_name,
              role: viewer.profile.role,
              avatar: viewer.profile.avatar_url,
              admin: viewer.admin,
              username: viewer.profile.username,
            }
          : null
      }
      authEnabled={isSupabaseConfigured}
    />
  );
}
