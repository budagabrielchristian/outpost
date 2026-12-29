"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** The database checks that the caller is an admin and that this member asked for it. */
export async function approveCoach(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_coach", { member: String(formData.get("id") ?? "") });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}
