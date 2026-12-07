import { redirect } from "next/navigation";

/** Seasons now live in Records › Seasons. Old links land there. */
export default function Seasons() {
  redirect("/records?tab=seasons");
}
