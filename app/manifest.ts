import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "aura1000",
    short_name: "aura1000",
    start_url: "/",
    display: "standalone",
    background_color: "#100e17",
    theme_color: "#100e17",
    icons: [
      { src: "/192.png", sizes: "192x192", type: "image/png" },
      { src: "/512.png", sizes: "512x512", type: "image/png" },
      { src: "/marca.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
export const dynamic = "force-static";
