import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "aura67",
    short_name: "aura67",
    start_url: "/",
    display: "standalone",
    background_color: "#0c1310",
    theme_color: "#0c1310",
    icons: [
      { src: "/192.png", sizes: "192x192", type: "image/png" },
      { src: "/512.png", sizes: "512x512", type: "image/png" },
      { src: "/marca.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
export const dynamic = "force-static";
