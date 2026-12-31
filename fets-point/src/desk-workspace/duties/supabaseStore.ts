import { supabase } from "../../lib/supabase";
import type { Store, Plan, Snapshot } from "./day";
async function request(
  centre: string,
  day: string,
  version: number | null = null,
  plan: Plan | null = null,
): Promise<Snapshot> {
  const { data, error } = await supabase.rpc("desk_daily_duties_v1", {
    p_centre: centre,
    p_day: day,
    p_version: version,
    p_plan: plan,
  });
  if (error || !data || !Array.isArray(data.people))
    throw error || Error("No duty data");
  return data;
}
export const dutyStore: Store = {
  read: (centre, day) => request(centre, day),
  write: request,
};
