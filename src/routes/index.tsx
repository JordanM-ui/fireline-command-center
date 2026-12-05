import { createFileRoute } from "@tanstack/react-router";
import { CommandCenter } from "@/components/command/command-center";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Operations Command Center — Fire/EMS" },
      { name: "description", content: "Configurable multi-pane mission control dashboard for Fire/EMS command staff: CAD, staffing and analytics on one screen." },
      { property: "og:title", content: "Operations Command Center — Fire/EMS" },
      { property: "og:description", content: "Monitor CAD, staffing rosters and EMS analytics side by side on one wall display." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CommandCenter,
});
