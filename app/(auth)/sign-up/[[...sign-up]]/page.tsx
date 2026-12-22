import { SignUp } from "@clerk/nextjs";
import { isClerkConfigured } from "@/config/environment";

export default function SignUpPage() {
  if (!isClerkConfigured()) {
    return <AuthNotConfigured />;
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-6 py-12">
      <SignUp />
    </main>
  );
}

function AuthNotConfigured() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-6 py-12">
      <p role="status">Sign up is unavailable until Clerk is configured for this environment.</p>
    </main>
  );
}
