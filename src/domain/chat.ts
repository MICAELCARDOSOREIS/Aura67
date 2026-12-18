import { z } from "zod";
export const rooms = ["geral", "música", "jogos"] as const;
const draft = z.object({
  room: z.union([z.enum(rooms), z.uuid()]),
  body: z.string().trim().min(1).max(2000),
  id: z.uuid(),
});
export type Draft = z.infer<typeof draft>;
export type Message = Draft & {
  author: string;
  created: string;
  edited?: boolean;
  reactions?: Record<string, string>;
  attachments?: { object_key: string; filename: string }[];
};
export type Change = { mid: string } & (
  { replacement: string } | { emoji: string }
);
export interface Repository {
  change?(action: Change): Promise<void>;
  save(d: Draft): Promise<void>;
  list(room: string): Promise<Message[]>;
  search?(room: string, term: string): Promise<Message[]>;
  remove?(id: string): Promise<void>;
}
const roomSchema = z.union([z.enum(rooms), z.uuid()]);
export class Chat {
  constructor(private repo: Repository) {}
  async send(room: string, body: string, id: string) {
    await this.repo.save(draft.parse({ room, body, id }));
  }
  history(room: string) {
    return this.repo.list(roomSchema.parse(room));
  }
  search(room: string, term: string) {
    if (!this.repo.search) throw Error("Busca indisponível");
    return this.repo.search(
      roomSchema.parse(room),
      z.string().trim().min(1).max(2000).parse(term),
    );
  }
  async change(action: Change) {
    if (!this.repo.change) throw Error("Alteração indisponível");
    const mid = z.uuid().parse(action.mid);
    await this.repo.change(
      "replacement" in action
        ? { mid, replacement: draft.shape.body.parse(action.replacement) }
        : { mid, emoji: z.enum(["👍", "❤️", "😂"]).parse(action.emoji) },
    );
  }
  async remove(id: string) {
    if (!this.repo.remove) throw Error("Remoção indisponível");
    await this.repo.remove(z.uuid().parse(id));
  }
}
