import { UserProfile } from "@clerk/nextjs";

export default function SettingsPage() {
  return <main className="space-y-6"><div><h1 className="text-3xl font-bold">Account settings</h1><p className="mt-2 text-stone-700">Manage your profile, sign-in methods, and security through Clerk.</p></div><div className="overflow-x-auto rounded-lg border border-black/10 bg-white p-3"><UserProfile /></div></main>;
}
