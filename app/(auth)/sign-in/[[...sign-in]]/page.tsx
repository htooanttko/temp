import { SignIn } from "@clerk/nextjs";
import { isClerkConfigured } from "@/config/environment";

export default function SignInPage() {
  if (!isClerkConfigured()) {
    return <AuthNotConfigured />;
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-6 py-12">
      <SignIn />
    </main>
  );
}

function AuthNotConfigured() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-6 py-12">
      <p role="status">Sign in is unavailable until Clerk is configured for this environment.</p>
    </main>
  );
}
