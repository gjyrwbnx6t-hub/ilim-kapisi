import { redirect } from "next/navigation";
import { MADRASA_LEVELS } from "@/data/madrasas";

export default function LibraryIndexPage() {
  redirect(`/kutuphane/${MADRASA_LEVELS[0].slug}`);
}
