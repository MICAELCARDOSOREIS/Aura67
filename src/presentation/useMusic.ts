import { useState, useMemo, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { videoId } from "../domain/music";
import { playlist } from "../infra/music";
import { searchYouTube, type MusicSearchResult } from "../infra/musicSearch";
import { mountPlayer } from "../infra/youtube";
export function useCurrentMusic(room: string, user: string) {
  const repo = useMemo(() => playlist(room), [room]);
  const query = useQuery({
    queryKey: ["music", user, room],
    queryFn: repo.load,
    refetchInterval: user === "local" ? false : 30000,
  });
  return {
    id: query.data?.started ? query.data.videos?.[0] : undefined,
  };
}
export function useMusicQueue(
  user: string,
  room: string,
  onAdded?: (action: string | number) => void,
) {
  const repo = useMemo(() => playlist(room), [room]);
  const cache = useQueryClient();
  const key = useMemo(() => ["music", user, room], [user, room]);
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async (action: string | number) =>
      repo.change(typeof action === "number" ? action : videoId(action)),
    onSuccess: (_, action) => {
      onAdded?.(action);
      void cache.invalidateQueries({ queryKey: key });
    },
  });
  return {
    addLink: (link: string) => mutate(link),
    addId: (id: string) => mutate(`https://youtu.be/${id}`),
    skip: (revision: number) => mutate(revision),
    isPending,
    isError,
  };
}
export function useMusic(room: string, user: string) {
  const repo = useMemo(() => playlist(room), [room]);
  const cache = useQueryClient();
  const key = useMemo(() => ["music", user, room], [room, user]);
  const queue = useMusicQueue(user, room, (action) => {
    if (typeof action === "string") setLink("");
  });
  const { isPending, isError } = queue;
  const query = useQuery({
    queryKey: key,
    queryFn: repo.load,
    refetchInterval: user === "local" ? false : 30000,
  });
  const [link, setLink] = useState("");
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<MusicSearchResult[]>([]);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const player = useRef<{
    key: string;
    room: string;
    cleanup: () => void;
  } | null>(null);
  const search = useMutation({
    mutationFn: (q: string) => searchYouTube(q),
    onMutate: () => setResults([]),
    onSuccess: (items) => setResults(items),
  });
  useEffect(
    () =>
      repo.watch(() => {
        void cache.invalidateQueries({ queryKey: key });
      }),
    [repo, cache, key],
  );
  const { started, revision = 0, videos = [] } = query.data ?? {};
  const first = videos[0];
  useEffect(() => {
    if (!first || !started) {
      if (player.current?.room === room) {
        player.current.cleanup();
        player.current = null;
        setPlaying(false);
      }
      return;
    }
    const playerKey = `${room}:${first}:${started}`;
    if (player.current?.key === playerKey || !ref.current) return;
    const start = (id: string, startedAt: string, expectedRevision: number) => {
      const nextKey = `${room}:${id}:${startedAt}`;
      if (player.current?.key === nextKey || !ref.current) return;
      player.current?.cleanup();
      setFailed(false);
      const cleanup = mountPlayer(
        ref.current,
        id,
        startedAt,
        () => {
          void repo
            .change(expectedRevision)
            .then(async () => {
              await cache.invalidateQueries({ queryKey: key });
              const next = await repo.load();
              const nextTrack = next.videos[0];
              if (nextTrack && next.started) {
                start(nextTrack, next.started, next.revision);
              } else {
                player.current?.cleanup();
                player.current = null;
                setPlaying(false);
              }
            })
            .catch(() => setFailed(true));
        },
        () => setFailed(true),
      );
      player.current = { key: nextKey, room, cleanup };
      setPlaying(true);
    };
    start(first, started, revision);
  }, [first, started, revision, room]);
  useEffect(
    () => () => {
      player.current?.cleanup();
      player.current = null;
    },
    [],
  );
  return {
    ref,
    playing,
    link,
    setLink,
    term,
    setTerm,
    results,
    searching: search.isPending,
    searchError: search.isError,
    searchSuccess: search.isSuccess,
    search: () => search.mutate(term),
    isPending,
    isError,
    failed,
    add: () => queue.addLink(link),
    addId: (id: string) => queue.addId(id),
    skip: () => queue.skip(revision),
    videos,
    unavailable: query.isError,
    loading: query.isPending,
  };
}
