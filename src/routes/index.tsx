import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const Game = lazy(() => import("@/components/Game"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Project DarkFlorest" },
      { name: "description", content: "Sobrevivência de terror numa floresta escura. Jogue no celular deitado." },
      { property: "og:title", content: "Project DarkFlorest" },
      { property: "og:description", content: "Sobrevivência de terror numa floresta escura." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <ClientOnly fallback={<div className="game-root" />}>
      <Suspense fallback={<div className="game-root" />}><Game /></Suspense>
    </ClientOnly>
  );
}
