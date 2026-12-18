import { Offline } from "../src/presentation/Offline";
import "./style.css";
export const metadata = {
  title: "aura67 • Comunidade",
  description: "Um espaço para conversar sobre música, jogos e tudo mais.",
  icons: { icon: "/marca.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Offline />
        {children}
      </body>
    </html>
  );
}
