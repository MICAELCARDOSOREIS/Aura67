type Player = {
  destroy(): void;
  seekTo(offset: number, allow: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
};
type API = { Player: new (el: HTMLElement, config: object) => Player };
declare global {
  interface Window {
    YT?: API;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let loaded: Promise<API> | undefined;
function load() {
  return (loaded ??= new Promise<API>((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    script.onerror = () => {
      loaded = undefined;
      script.remove();
      reject(Error("YouTube indisponível"));
    };
    document.head.append(script);
  }));
}
export function mountPlayer(
  container: HTMLElement,
  id: string,
  started: string,
  end: () => void,
  error: () => void,
) {
  let destroyed = false,
    player: Player | undefined,
    timer: number | undefined;
  const offset = () => Math.max(0, (Date.now() - Date.parse(started)) / 1000);
  load()
    .then((api) => {
      if (destroyed) return;
      const el = document.createElement("div");
      container.append(el);
      player = new api.Player(el, {
        width: "100%",
        height: 210,
        videoId: id,
        playerVars: {
          origin: location.origin,
          start: Math.floor(offset()),
          autoplay: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (!destroyed)
              timer = window.setInterval(() => {
                if (
                  player?.getPlayerState() === 1 &&
                  Math.abs(player.getCurrentTime() - offset()) > 3
                )
                  player.seekTo(offset(), true);
              }, 5000);
          },
          onStateChange: ({ data }: { data: number }) => {
            if (data === 0 && !destroyed) end();
          },
          onError: () => {
            if (!destroyed) error();
          },
        },
      });
    })
    .catch(() => {
      if (!destroyed) error();
    });
  return () => {
    destroyed = true;
    clearInterval(timer);
    player?.destroy();
    container.replaceChildren();
  };
}
