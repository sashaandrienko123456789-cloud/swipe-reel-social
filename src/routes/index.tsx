import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import App from "@/App";

const description = "Flash — лента коротких видео: смотрите, лайкайте, подписывайтесь и публикуйте свои ролики.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Flash — короткие видео" },
      { name: "description", content: description },
      { property: "og:title", content: "Flash — короткие видео" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

// The whole app is one screen that depends on the browser session, so it renders on the client only.
function Index() {
  return (
    <ClientOnly fallback={<div className="fixed inset-0 bg-black" />}>
      <App />
    </ClientOnly>
  );
}
