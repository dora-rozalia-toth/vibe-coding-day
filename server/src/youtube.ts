import { createLogger } from "./logger.js";

const log = createLogger("youtube");

export interface YoutubeVideo {
  id: string;
  title: string;
  channelTitle: string;
  url: string;
  viewCount: number;
}

interface YTSearchItem {
  id: { videoId: string };
}

interface YTVideoItem {
  id: string;
  snippet: { title: string; channelTitle: string };
  statistics: { viewCount?: string };
}

export async function searchYoutubeVideos(
  topicNames: string[],
  maxResults = 3
): Promise<YoutubeVideo[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    log.debug("YOUTUBE_API_KEY not set — skipping YouTube enrichment");
    return [];
  }

  const query = topicNames.slice(0, 3).join(" ") + " tutorial explained";
  log.info(`Searching YouTube for: "${query}"`);

  try {
    // Step 1: find candidate video IDs by relevance
    const searchUrl =
      `https://www.googleapis.com/youtube/v3/search` +
      `?part=snippet` +
      `&q=${encodeURIComponent(query)}` +
      `&type=video` +
      `&maxResults=${maxResults * 4}` +
      `&relevanceLanguage=en` +
      `&videoEmbeddable=true` +
      `&key=${apiKey}`;

    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) {
      log.warn(`YouTube search returned ${searchRes.status}: ${searchRes.statusText}`);
      return [];
    }

    const searchData = (await searchRes.json()) as { items?: YTSearchItem[] };
    const videoIds = (searchData.items ?? [])
      .map((item) => item.id.videoId)
      .filter(Boolean);

    if (videoIds.length === 0) {
      log.debug("YouTube search returned no videos");
      return [];
    }

    // Step 2: fetch statistics so we can sort by view count
    const statsUrl =
      `https://www.googleapis.com/youtube/v3/videos` +
      `?part=snippet,statistics` +
      `&id=${videoIds.join(",")}` +
      `&key=${apiKey}`;

    const statsRes = await fetch(statsUrl);
    if (!statsRes.ok) {
      log.warn(`YouTube stats returned ${statsRes.status}`);
      return [];
    }

    const statsData = (await statsRes.json()) as { items?: YTVideoItem[] };
    const videos: YoutubeVideo[] = (statsData.items ?? []).map((item) => ({
      id: item.id,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
      url: `https://www.youtube.com/watch?v=${item.id}`,
      viewCount: parseInt(item.statistics.viewCount ?? "0", 10),
    }));

    // Return top N sorted by view count
    const sorted = videos.sort((a, b) => b.viewCount - a.viewCount).slice(0, maxResults);
    log.info(`YouTube: returning ${sorted.length} videos (top by view count)`);
    sorted.forEach((v) => log.debug(`  [${(v.viewCount / 1_000).toFixed(0)}k views] ${v.title}`));

    return sorted;
  } catch (err) {
    log.error("YouTube API error:", err);
    return [];
  }
}

export function formatViewCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K views`;
  return `${n} views`;
}
