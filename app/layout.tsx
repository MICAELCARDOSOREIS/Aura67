import "./style.css";
export const metadata = {
  title: "aura1000 • Comunidade",
  description: "Um espaço para conversar sobre música, jogos e tudo mais.",
  icons: { icon: "/marca.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
