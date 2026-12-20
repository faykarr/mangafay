import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { hashPassword, verifyPassword, generateSessionToken } from "@/lib/auth/session";
import { isSafeRemoteUrl, encodeSlugId, decodeSlugId } from "@/lib/sources/http";
import { resetDbForTests } from "@/lib/db";
import {
  createUser,
  findUserByEmailOrUsername,
  createSessionRecord,
  findUserBySessionTokenHash,
  listSourceConfigs,
  updateSourceConfig,
  upsertBookmark,
  listBookmarks,
  deleteBookmark,
  upsertReadingHistory,
  getComicHistory,
} from "@/lib/db/repositories";
import {
  parseKomikuListHtml,
  parseKomikuDetailHtml,
  parseKomikuChapterPagesHtml,
} from "@/lib/sources/providers/komiku";
import {
  parseKomikIndoListHtml,
  parseKomikIndoDetailHtml,
  parseKomikIndoChapterPagesHtml,
} from "@/lib/sources/providers/komikindo";
import {
  parseMarvelListHtml,
  parseMarvelDetailHtml,
  parseMarvelChapterPagesHtml,
} from "@/lib/sources/providers/marvel-comics";

describe("Auth & Session Crypto", () => {
  it("hashes and verifies password securely", () => {
    const hash = hashPassword("rahasia123");
    expect(hash).toContain(":");
    expect(verifyPassword("rahasia123", hash)).toBe(true);
    expect(verifyPassword("salah123", hash)).toBe(false);
  });

  it("generates unique random session tokens", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a.rawToken).not.toBe(b.rawToken);
    expect(a.tokenHash).not.toBe(b.tokenHash);
    expect(a.tokenHash.length).toBe(64);
  });
});

describe("Image Proxy SSRF Protection & Slug Encoding", () => {
  it("blocks localhost, private IPs, and non-http protocols", () => {
    expect(isSafeRemoteUrl("http://localhost:3000/secret")).toBe(false);
    expect(isSafeRemoteUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafeRemoteUrl("http://192.168.1.10/img.jpg")).toBe(false);
    expect(isSafeRemoteUrl("http://10.0.0.5/img.jpg")).toBe(false);
    expect(isSafeRemoteUrl("http://172.16.0.1/img.jpg")).toBe(false);
    expect(isSafeRemoteUrl("file:///C:/Windows/win.ini")).toBe(false);
    expect(isSafeRemoteUrl("javascript:alert(1)")).toBe(false);
  });

  it("allows valid public https URLs", () => {
    expect(isSafeRemoteUrl("https://uploads.mangadex.org/covers/abc/1.jpg")).toBe(true);
    expect(isSafeRemoteUrl("https://komiku.org/manga/one-piece/")).toBe(true);
  });

  it("round-trips base64url slug IDs", () => {
    const url = "https://komiku.org/manga/one-piece-sub-indo/";
    expect(decodeSlugId(encodeSlugId(url))).toBe(url);
  });
});

describe("SQLite Repositories (In-Memory)", () => {
  beforeEach(() => {
    process.env.MANGAFAY_DB_PATH = ":memory:";
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    delete process.env.MANGAFAY_DB_PATH;
  });

  it("seeds default sources and allows updating baseUrl and enabled state", async () => {
    const sources = await listSourceConfigs();
    expect(sources.length).toBe(5);
    expect(sources.map((s) => s.id)).toEqual([
      "sankanime",
      "komikindo",
      "komiku",
      "marvel-comics",
      "mangadex",
    ]);

    const updated = await updateSourceConfig("marvel-comics", {
      baseUrl: "https://komikmarvel.example.com/",
      enabled: false,
    });
    expect(updated?.baseUrl).toBe("https://komikmarvel.example.com");
    expect(updated?.enabled).toBe(false);
  });

  it("manages multi-user accounts, sessions, bookmarks, and reading history", async () => {
    const user = await createUser({
      username: "faykar",
      email: "faykar@example.com",
      passwordHash: hashPassword("password123"),
    });

    expect((await findUserByEmailOrUsername("faykar"))?.id).toBe(user.id);

    const { tokenHash } = generateSessionToken();
    await createSessionRecord(user.id, tokenHash, 7);
    expect((await findUserBySessionTokenHash(tokenHash))?.username).toBe("faykar");

    await upsertBookmark({
      userId: user.id,
      sourceId: "mangadex",
      comicId: "comic-1",
      title: "Spider-Man: Fake Red",
      coverUrl: "/api/proxy/image?url=https://example.com/1.jpg",
      category: "marvel",
      status: "reading",
    });

    expect(await listBookmarks(user.id, "reading")).toHaveLength(1);
    expect(await listBookmarks(user.id, "completed")).toHaveLength(0);

    await upsertReadingHistory({
      userId: user.id,
      sourceId: "mangadex",
      comicId: "comic-1",
      comicTitle: "Spider-Man: Fake Red",
      coverUrl: "/api/proxy/image?url=https://example.com/1.jpg",
      chapterId: "ch-5",
      chapterTitle: "Chapter 5",
      chapterNumber: "5",
      pageIndex: 12,
      totalPages: 24,
    });

    const hist = await getComicHistory(user.id, "mangadex", "comic-1");
    expect(hist?.pageIndex).toBe(12);
    expect(hist?.totalPages).toBe(24);

    expect(await deleteBookmark(user.id, "mangadex", "comic-1")).toBe(true);
    expect(await listBookmarks(user.id)).toHaveLength(0);
  });
});

describe("HTML Scrapers (Ad-Free Parsing)", () => {
  it("parses Komiku list, detail, and chapter pages cleanly", () => {
    const listHtml = `
      <div class="bge">
        <a href="/manga/one-piece/"><img data-src="https://img.komiku.org/op.jpg" /></a>
        <h3>One Piece</h3>
        <div class="tpe1_inf">Manga</div>
        <div class="new1"><a href="/ch/1100">Chapter 1100</a></div>
      </div>
    `;
    const list = parseKomikuListHtml(listHtml, "https://komiku.org");
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("One Piece");
    expect(list[0].coverUrl).toContain("/api/proxy/image?");

    const detailHtml = `
      <div id="Judul"><h1>One Piece</h1></div>
      <div class="ims"><img src="https://img.komiku.org/op.jpg" /></div>
      <div class="desc">Petualangan Luffy</div>
      <ul class="genre"><li><a>Action</a></li><li><a>Adventure</a></li></ul>
      <table id="Daftar_Chapter">
        <tr><td class="judulseries"><a href="/ch/one-piece-chapter-1100/">Chapter 1100</a></td></tr>
      </table>
    `;
    const detail = parseKomikuDetailHtml(
      detailHtml,
      "https://komiku.org",
      "https://komiku.org/manga/one-piece/"
    );
    expect(detail?.chapters).toHaveLength(1);
    expect(detail?.chapters[0].chapterNumber).toBe("1100");

    const pagesHtml = `
      <div id="Judul"><h1>One Piece Chapter 1100</h1></div>
      <div id="Baca_Komik">
        <img src="https://cdn.komiku.org/page1.jpg" />
        <img src="https://cdn.komiku.org/banner-ad.jpg" />
        <img data-src="https://cdn.komiku.org/page2.jpg" />
      </div>
    `;
    const pages = parseKomikuChapterPagesHtml(pagesHtml, "https://komiku.org", "ch1");
    expect(pages?.pages).toHaveLength(2);
    expect(pages?.pages[0]).toContain("/api/proxy/image?");
  });

  it("parses KomikIndo list, detail, and chapter pages cleanly", () => {
    const listHtml = `
      <div class="animepost">
        <a href="https://komikindo.sh/komik/467545-solo-leveling/" title="Komik Solo Leveling">
          <img src="https://komikindo.sh/cover.jpg" />
          <span class="typeflag Manhwa"></span>
        </a>
        <div class="tt"><h4>Solo Leveling</h4></div>
        <div class="lsch"><a href="/ch-179/">Ch. 179</a></div>
      </div>
    `;
    const list = parseKomikIndoListHtml(listHtml, "https://komikindo.sh");
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Solo Leveling");
    expect(list[0].category).toBe("manhwa");

    const detailHtml = `
      <h1 class="entry-title">Komik Solo Leveling</h1>
      <div class="thumb"><img src="https://komikindo.sh/cover.jpg" /></div>
      <div class="entry-content entry-content-single"><p>Sung Jin-Woo</p></div>
      <div id="chapter_list"><ul><li><span class="lchx"><a href="https://komikindo.sh/ch-179/">Chapter 179</a></span></li></ul></div>
    `;
    const detail = parseKomikIndoDetailHtml(
      detailHtml,
      "https://komikindo.sh",
      "https://komikindo.sh/komik/467545-solo-leveling/"
    );
    expect(detail?.title).toBe("Solo Leveling");
    expect(detail?.chapters).toHaveLength(1);

    const pagesHtml = `
      <h1 class="entry-title">Solo Leveling Chapter 179</h1>
      <div id="chimg-auh"><img src="https://cdn.example.com/1.jpg" /><img src="https://cdn.example.com/2.jpg" /></div>
    `;
    const pages = parseKomikIndoChapterPagesHtml(pagesHtml, "https://komikindo.sh", "ch1");
    expect(pages?.pages).toHaveLength(2);
  });

  it("parses Marvel comic list, detail, and pages cleanly (XoxoComic)", () => {
    const listHtml = `
      <div class="item">
        <figure class="clearfix">
          <a href="https://xoxocomic.com/comic/amazing-spider-man" title="Amazing Spider-Man Comic">
            <img src="data:image/gif;base64,R0lGOD" data-original="https://xoxocomic.com/images/series/45.jpg" />
          </a>
          <figcaption><h3><a href="https://xoxocomic.com/comic/amazing-spider-man">Amazing Spider-Man</a></h3></figcaption>
        </figure>
      </div>
    `;
    const list = parseMarvelListHtml(listHtml, "https://xoxocomic.com");
    expect(list).toHaveLength(1);
    expect(list[0].category).toBe("marvel");
    expect(list[0].coverUrl).toContain("/api/proxy/image?");

    const detailHtml = `
      <h1 class="title-detail">Amazing Spider-Man Comic</h1>
      <div class="col-image"><img src="https://xoxocomic.com/images/series/45.jpg" /></div>
      <div class="detail-content"><p>Peter Parker story</p></div>
      <div class="list-chapter"><nav><ul><li><a href="https://xoxocomic.com/comic/amazing-spider-man/issue-1">Amazing Spider-Man Issue #1</a></li></ul></nav></div>
    `;
    const detail = parseMarvelDetailHtml(
      detailHtml,
      "https://xoxocomic.com",
      "https://xoxocomic.com/comic/amazing-spider-man"
    );
    expect(detail?.title).toBe("Amazing Spider-Man");
    expect(detail?.chapters).toHaveLength(1);
    expect(detail?.chapters[0].chapterNumber).toBe("1");

    const pagesHtml = `
      <h1 class="txt-primary">Amazing Spider-Man Issue #1</h1>
      <div class="reading-detail">
        <div class="page-chapter"><img data-original="https://xoxocomic.com/p1.jpg" src="data:image/gif;base64,123" /></div>
        <div class="page-chapter"><img src="https://xoxocomic.com/banner-ad.png" /></div>
        <div class="page-chapter"><img data-original="https://xoxocomic.com/p2.jpg" /></div>
      </div>
    `;
    const pages = parseMarvelChapterPagesHtml(pagesHtml, "https://xoxocomic.com", "iss1");
    expect(pages?.pages).toHaveLength(2);
  });
});
