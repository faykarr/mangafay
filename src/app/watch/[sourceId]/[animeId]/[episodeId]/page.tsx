import { AnimePlayer } from "@/components/anime/AnimePlayer";

export default async function WatchEpisodePage({
  params,
}: {
  params: Promise<{ sourceId: string; animeId: string; episodeId: string }>;
}) {
  const { sourceId, animeId, episodeId } = await params;

  return (
    <AnimePlayer
      sourceId={sourceId}
      animeId={animeId}
      episodeId={episodeId}
    />
  );
}
