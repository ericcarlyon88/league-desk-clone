import { redirect } from "next/navigation";

/** Owners now live in Records › Owners. Old links land there. */
export default function Owners() {
  redirect("/records?tab=owners");
}
