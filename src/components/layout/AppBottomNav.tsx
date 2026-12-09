import BottomGameNav from "@/components/layout/BottomGameNav";
import { getRequestRearapcaDueCount } from "@/lib/home-lobby-data";

export default async function AppBottomNav() {
  const dueCount = await getRequestRearapcaDueCount();
  return <BottomGameNav rearapcaDueCount={dueCount} />;
}
