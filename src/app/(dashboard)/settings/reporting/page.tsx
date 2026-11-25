import { redirect } from "next/navigation";

interface SettingsReportingPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SettingsReportingPage({
  searchParams,
}: SettingsReportingPageProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolved)) {
    if (typeof value === "string") {
      params.set(key, value);
    } else if (Array.isArray(value)) {
      for (const v of value) params.append(key, v);
    }
  }

  const query = params.toString();
  redirect(query ? `/reporting?${query}` : "/reporting");
}
