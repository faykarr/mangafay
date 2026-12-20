import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { resetDbForTests } from "@/lib/db";
import { createUser } from "@/lib/db/repositories";
import { hashPassword } from "@/lib/auth/session";
import {
  listAnimeSourceConfigs,
  updateAnimeSourceConfig,
  upsertAnimeWatchlist,
  listAnimeWatchlist,
  deleteAnimeWatchlist,
  upsertAnimeWatchHistory,
  getAnimeHistory,
} from "@/lib/db/anime-repositories";
import {
  extractUrlFromEmbedOrBase64,
  detectStreamType,
  dedupeMirrors,
} from "@/lib/anime/mirror-utils";
import {
  parseAnoboyListHtml,
  parseAnoboyScheduleHtml,
  parseAnoboyEpisodeStreamsHtml,
} from "@/lib/anime/providers/anoboy";
import {
  parseSamehadakuListHtml,
  parseSamehadakuDetailHtml,
  parseSamehadakuEpisodeStreamsHtml,
} from "@/lib/anime/providers/samehadaku";

describe("Anime Mirror Decoder & Stream Classifier", () => {
  it("decodes base64 iframe embeds and strips ad params", () => {
    const rawIframe =
      '<iframe src="https://kotaksb.fun/video-embed/?vid=abc123&ads=popup1" allowfullscreen></iframe>';
    const b64 = Buffer.from(rawIframe, "utf8").toString("base64");
    const extracted = extractUrlFromEmbedOrBase64(b64);
    expect(extracted).toBe("https://kotaksb.fun/video-embed/?vid=abc123");
    expect(detectStreamType(extracted)).toBe("embed");
  });

  it("detects direct mp4/m3u8 streams and prioritizes direct & Blogger CDN", () => {
    expect(detectStreamType("https://cdn.example.com/ep1.mp4")).toBe("direct");
    expect(detectStreamType("https://cdn.example.com/master.m3u8")).toBe("direct");
    expect(extractUrlFromEmbedOrBase64("about:blank")).toBe("");

    const sorted = dedupeMirrors([
      { id: "1", label: "Other", url: "https://other.example/embed", type: "embed" },
      { id: "2", label: "Blogger", url: "https://www.blogger.com/video.g?token=xyz", type: "embed" },
      { id: "3", label: "Direct", url: "https://cdn.example/video.mp4", type: "direct" },
    ]);
    expect(sorted.map((m) => m.label)).toEqual(["Direct", "Blogger", "Other"]);
  });
});

describe("SQLite Anime Repositories", () => {
  beforeEach(() => {
    process.env.MANGAFAY_DB_PATH = ":memory:";
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    delete process.env.MANGAFAY_DB_PATH;
  });

  it("seeds anime sources and manages watchlist + watch history", () => {
    const sources = listAnimeSourceConfigs();
    expect(sources.map((s) => s.id)).toEqual(["anoboy", "samehadaku"]);

    const updated = updateAnimeSourceConfig("anoboy", {
      baseUrl: "https://anoboy.newdomain/",
      enabled: false,
    });
    expect(updated?.baseUrl).toBe("https://anoboy.newdomain");
    expect(updated?.enabled).toBe(false);

    const user = createUser({
      username: "otaku_id",
      email: "otaku@example.com",
      passwordHash: hashPassword("secret123"),
    });

    upsertAnimeWatchlist({
      userId: user.id,
      sourceId: "anoboy",
      animeId: "one-piece",
      title: "One Piece",
      coverUrl: "/api/proxy/image?url=https://example.com/op.jpg",
      status: "watching",
    });
    expect(listAnimeWatchlist(user.id, "watching")).toHaveLength(1);

    upsertAnimeWatchHistory({
      userId: user.id,
      sourceId: "anoboy",
      animeId: "one-piece",
      animeTitle: "One Piece",
      coverUrl: "/api/proxy/image?url=https://example.com/op.jpg",
      episodeId: "ep-1120",
      episodeTitle: "One Piece Episode 1120",
      episodeNumber: "1120",
    });

    const hist = getAnimeHistory(user.id, "anoboy", "one-piece");
    expect(hist?.episodeNumber).toBe("1120");
    expect(deleteAnimeWatchlist(user.id, "anoboy", "one-piece")).toBe(true);
    expect(listAnimeWatchlist(user.id)).toHaveLength(0);
  });
});

describe("Anime HTML Parsers (Anoboy & Samehadaku)", () => {
  it("parses Anoboy list, schedule, and Base64 Blogger mirrors", () => {
    const listHtml = `
      <a class="abch-card abch-episode" href="https://anoboy.be/one-piece-episode-1120-subtitle-indonesia/" title="One Piece Episode 1120">
        <img src="https://anoboy.be/op.jpg" />
      </a>
    `;
    const list = parseAnoboyListHtml(listHtml, "https://anoboy.be");
    expect(list).toHaveLength(1);
    expect(list[0].latestEpisode).toBe("Ep. 1120");

    const schedHtml = `
      <div>
        <h2>Monday</h2>
        <div>
          <a href="https://anoboy.be/anime/one-piece/" title="One Piece"><img src="https://anoboy.be/op.jpg" /></a>
        </div>
      </div>
    `;
    const sched = parseAnoboyScheduleHtml(schedHtml, "https://anoboy.be");
    expect(sched).toHaveLength(1);
    expect(sched[0].dayLabel).toBe("Senin");

    const bloggerIframe = Buffer.from(
      '<iframe src="https://www.blogger.com/video.g?token=TESTTOKEN"></iframe>',
      "utf8"
    ).toString("base64");
    const epHtml = `
      <h1>One Piece Episode 1120 Subtitle Indonesia</h1>
      <select class="mirror">
        <option value="">Select Server</option>
        <option value="${bloggerIframe}">HD-1</option>
      </select>
    `;
    const streams = parseAnoboyEpisodeStreamsHtml(epHtml, "https://anoboy.be", "ep1");
    expect(streams?.mirrors).toHaveLength(1);
    expect(streams?.mirrors[0].url).toContain("blogger.com/video.g");
  });

  it("parses Samehadaku list, detail, and mirror streams", () => {
    const listHtml = `
      <article class="bs">
        <a href="https://samehadaku.li/anime/solo-leveling/" title="Solo Leveling">
          <img src="https://samehadaku.li/sl.jpg" />
          <div class="tt">Solo Leveling</div>
          <span class="epx">Ep 12</span>
        </a>
      </article>
    `;
    const list = parseSamehadakuListHtml(listHtml, "https://samehadaku.li");
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Solo Leveling");

    const detailHtml = `
      <h1 class="entry-title">Solo Leveling</h1>
      <div class="thumb"><img src="https://samehadaku.li/sl.jpg" /></div>
      <div class="eplister">
        <ul>
          <li><a href="https://samehadaku.li/solo-leveling-episode-12/"><span class="epl-num">12</span><span class="epl-title">Episode 12</span></a></li>
        </ul>
      </div>
    `;
    const detail = parseSamehadakuDetailHtml(
      detailHtml,
      "https://samehadaku.li",
      "https://samehadaku.li/anime/solo-leveling/"
    );
    expect(detail?.episodes).toHaveLength(1);

    const b64 = Buffer.from(
      '<iframe src="https://kotaksb.fun/video-embed/?vid=123&ads=1"></iframe>',
      "utf8"
    ).toString("base64");
    const epHtml = `
      <h1 class="entry-title">Solo Leveling Episode 12</h1>
      <select class="mirror"><option value="${b64}">Video HD</option></select>
    `;
    const streams = parseSamehadakuEpisodeStreamsHtml(epHtml, "https://samehadaku.li", "ep12");
    expect(streams?.mirrors).toHaveLength(1);
    expect(streams?.mirrors[0].url).toBe("https://kotaksb.fun/video-embed/?vid=123");
  });
});
