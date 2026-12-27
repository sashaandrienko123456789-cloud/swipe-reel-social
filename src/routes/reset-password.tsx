import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import ResetPasswordView from "@/components/ResetPasswordView";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "Flash — новый пароль" }, { name: "robots", content: "noindex" }],
  }),
  component: ResetPassword,
});

// Reads the recovery session from the link in the browser, so it renders on the client only.
function ResetPassword() {
  return (
    <ClientOnly fallback={<div className="fixed inset-0 bg-[#0a0a0f]" />}>
      <ResetPasswordView />
    </ClientOnly>
  );
}
