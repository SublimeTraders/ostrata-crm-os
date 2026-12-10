import { redirect } from "next/navigation";

export default function PersonalSpaceIndexPage() {
  redirect("/dashboard/personal/settings");
}
