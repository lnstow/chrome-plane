// Generated from src/content/index.ts. Do not edit directly.
(() => {

  // src/sites.ts
  var sites = [
    { id: "japaneseasmr", title: "JapaneseASMR", url: "https://japaneseasmr.com/" },
    { id: "asmr18", title: "ASMR+18", url: "https://asmr18.fans/boys/" },
    { id: "asmrOne", title: "ASMR Online", url: "https://asmr.one/works" }
  ];
  function getSite(url) {
    const parsed = URL.parse(url);
    if (parsed?.protocol !== "https:" || parsed.username || parsed.password)
      return;
    return sites.find((site) => new URL(site.url).origin === parsed.origin);
  }
  function searchUrl(site, keyword) {
    const url = new URL(site.url);
    if (site.id === "asmr18")
      url.pathname = "/";
    url.searchParams.set(site.id === "asmrOne" ? "keyword" : "s", keyword.trim());
    return url.href;
  }
  function onlineCreditUrl(kind, name) {
    return searchUrl(sites.find((site) => site.id === "asmrOne"), "$" + (kind === "cv" ? "va" : "circle") + ":" + name + "$");
  }

  // src/model.ts
  function normalizeRj(value) {
    const code = value.trim().toUpperCase();
    return /^RJ\d+$/.test(code) ? code : "";
  }
  function normalizeName(value) {
    return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  }

  // src/content/utils.ts
  function clean(text) {
    return text?.trim().replace(/\s+/g, " ") ?? "";
  }
  function absoluteUrl(value, base) {
    if (!value?.trim())
      return;
    const url = URL.parse(value, base);
    return url && /^https?:$/.test(url.protocol) ? url.href : undefined;
  }
  function getHref(a, base) {
    const url = absoluteUrl(a?.getAttribute("href"), base);
    return url && new URL(url).origin === new URL(base).origin ? url : undefined;
  }
  function parseLinks(anchors, pageUrl) {
    return Array.from(anchors).flatMap((a) => {
      const name = clean(a.textContent);
      const url = getHref(a, pageUrl);
      return name ? [url ? { name, url } : { name }] : [];
    });
  }
  function imageUrl(img, base) {
    return absoluteUrl(img?.getAttribute("data-src") || img?.getAttribute("src"), base);
  }

  // src/content/sites/asmr-one.ts
  function parseWork(root, url, title) {
    const rj = normalizeRj(new URL(url).pathname.match(/^\/work\/(RJ\d+)\/?$/i)?.[1] ?? "");
    if (!rj)
      return;
    const credits = (kind, selector) => [...root.querySelectorAll(selector)].flatMap((element) => {
      const name = clean(element.textContent);
      return name ? [{ name, url: onlineCreditUrl(kind, name) }] : [];
    });
    return {
      rj,
      source: { siteId: "asmrOne", url },
      title,
      cover: imageUrl(root.querySelector(".q-img img"), url),
      circle: credits("circle", ".text-subtitle1 .text-grey"),
      cv: credits("cv", ".bg-teal .q-chip__content")
    };
  }
  function parseAsmrOne(doc, pageUrl) {
    if (new URL(pageUrl).pathname.startsWith("/work/")) {
      const heading = doc.querySelector("h1.text-h6");
      const root = heading?.closest(".row");
      if (root)
        return parseWork(root, pageUrl, clean(heading?.textContent));
      return;
    }
    const items = new Map;
    const entries = doc.querySelectorAll('.q-page [id^="RJ" i]');
    for (const root of entries) {
      const anchor = root.querySelector('a[href*="/work/"]');
      const url = getHref(anchor, pageUrl);
      if (!anchor || !url)
        continue;
      const title = clean(root.querySelector(".text-h6 a")?.textContent || anchor.textContent);
      const work = parseWork(root, url, title);
      if (work)
        items.set(work.rj, work);
    }
    if (entries.length && entries.length > items.size) {
      const pending = [...entries].find((entry) => !entry.querySelector('a[href*="/work/"]'));
      if (pending) {
        pending.scrollIntoView?.({ block: "center" });
        return;
      }
    }
    if (items.size)
      return [...items.values()];
    if ([...doc.querySelectorAll(".q-page .text-h6")].some((el) => clean(el.textContent) === "END" && el.style.display !== "none"))
      return [];
  }

  // src/content/sites/asmr18.ts
  function parseAsmr18(doc, pageUrl) {
    const detail = doc.querySelector("#post-data");
    if (detail) {
      const rj = normalizeRj(new URL(pageUrl).pathname.match(/\bRJ\d+\b/i)?.[0] ?? detail.querySelector(".tab_item")?.textContent ?? "");
      if (!rj)
        return;
      const tags = parseLinks(detail.querySelectorAll('#post-tag a[rel~="tag"]'), pageUrl);
      const links = (path) => tags.filter((entry) => entry.url && new URL(entry.url).pathname.startsWith(path));
      return {
        rj,
        source: { siteId: "asmr18", url: pageUrl },
        title: clean(detail.querySelector("h1")?.textContent),
        cover: absoluteUrl(detail.querySelector("video[poster]")?.getAttribute("poster"), pageUrl),
        cv: links("/cv/"),
        circle: links("/circle/")
      };
    }
    const main = doc.querySelector("#main");
    if (!main || !main.querySelector(".post-list") && !doc.querySelector(".page-h"))
      return;
    const items = new Map;
    for (const image of main.querySelectorAll(".post-list a .post-list-image")) {
      const anchor = image.closest("a");
      const url = getHref(anchor, pageUrl);
      if (!url)
        continue;
      const img = image.querySelector("img");
      const cover = imageUrl(img, pageUrl);
      const rj = normalizeRj(new URL(url).pathname.match(/\bRJ\d+\b/i)?.[0] ?? cover?.match(/\bRJ\d+/i)?.[0] ?? "");
      if (rj && !items.has(rj))
        items.set(rj, {
          rj,
          source: { siteId: "asmr18", url },
          cover,
          title: clean(anchor?.querySelector("span")?.textContent || img?.getAttribute("alt"))
        });
    }
    return [...items.values()];
  }

  // src/content/sites/japaneseasmr.ts
  function circles(root, pageUrl) {
    return parseLinks(root.querySelectorAll(".post-meta-span-category a"), pageUrl).filter((entry) => !/^(?:n?sfw|requested)\b/i.test(entry.name) && !entry.url?.includes("/category/rating/"));
  }
  function parseVoices(root, pageUrl) {
    const labels = [...root.querySelectorAll("p")].map((p) => clean(p.textContent)).filter((text) => /^cv\s*[:：]/i.test(text)).flatMap((text) => text.replace(/^cv\s*[:：]\s*/i, "").split(/[,、，]/)).map(clean).filter(Boolean);
    const tags = parseLinks(root.querySelectorAll("p.post-tags a"), pageUrl).map((tag) => {
      const label = tag.name.replace(/^cv\s*[:：]\s*/i, "");
      const pair = label.match(/^(.+?)\s*【([^】]+)】$/);
      return { name: clean(pair?.[2] ?? label), alias: clean(pair?.[1]), url: tag.url };
    });
    return labels.map((label) => {
      const matches = tags.filter((tag) => [tag.name, tag.alias].some((part) => normalizeName(part) === normalizeName(label)));
      if (matches.length !== 1)
        return { name: label };
      const { name, alias, url } = matches[0];
      return { name, ...alias && { aliases: [alias] }, ...url && { url } };
    });
  }
  function parseEntry(root, pageUrl, detail) {
    const titleElement = root.querySelector(detail ? "h1.page-title" : ".entry-title a");
    const url = detail ? pageUrl : getHref(titleElement, pageUrl);
    const text = [...root.querySelectorAll(detail ? ".entry-content p" : "p")].map((p) => p.textContent).join(`
`);
    const rj = normalizeRj(text.match(/RJ Code\s*[:：]\s*(RJ\d+)\b/i)?.[1] ?? text.match(/\[(RJ\d+)\]/i)?.[1] ?? "");
    if (!url || !rj)
      return;
    const title = clean(titleElement?.textContent);
    const cover = imageUrl(root.querySelector(detail ? "#img_cover_thumbnail img, .entry-content img.lazy" : "img.lazy, .op-square img"), pageUrl);
    return {
      rj,
      source: { siteId: "japaneseasmr", url },
      ...title && { title },
      ...cover && { cover },
      circle: circles(root, pageUrl),
      cv: parseVoices(root, pageUrl)
    };
  }
  function parseJapaneseAsmr(doc, pageUrl) {
    if (doc.querySelector("#cleanp_audio, .entry-content")) {
      const entry = parseEntry(doc, pageUrl, true);
      if (entry)
        return entry;
    }
    const cards = [...doc.querySelectorAll(".entry-preview-wrapper")];
    if (!cards.length && !doc.querySelector(".site-archive-posts, .no-results, .search-no-results"))
      return;
    return cards.flatMap((card) => parseEntry(card, pageUrl, false) ?? []);
  }

  // src/content/sites/placeholder.ts
  function parsePlaceholder() {
    return;
  }

  // src/content/sites/index.ts
  var parsers = {
    japaneseasmr: parseJapaneseAsmr,
    asmrOne: parseAsmrOne,
    asmr18: parseAsmr18
  };
  function parsePage(doc = document, pageUrl = location.href) {
    const site = getSite(pageUrl);
    return site ? parsers[site.id](doc, pageUrl) : parsePlaceholder();
  }
  function hasNextPage(doc, pageUrl) {
    switch (getSite(pageUrl)?.id) {
      case "asmrOne":
        return !!doc.querySelector('.ant-pagination-next:not(.ant-pagination-disabled):not([aria-disabled="true"])');
      case "asmr18":
        return !!doc.querySelector('a.nextpostslink, link[rel="next"]');
      default:
        return !!doc.querySelector('.pagination .next, link[rel="next"], a.next.page-numbers');
    }
  }

  // src/content/index.ts
  var host = window.top;
  var site = getSite(location.href);
  if (site && host && window.parent === host && host !== window) {
    let report = function() {
      if (document.title === "Just a moment..." || document.title === "请稍候…") {
        notify("PLANE_IFRAME_CLOUDFLARE");
        window.setTimeout(report, 1000);
        return;
      }
      const data = parsePage();
      attempts++;
      if (data && !firstCardAt)
        firstCardAt = Date.now();
      const waiting = site?.id === "asmrOne" && Array.isArray(data) && data.some((item) => !item.cover) && Date.now() - firstCardAt < 5000;
      if (!data && attempts < 70 || waiting) {
        window.setTimeout(report, 250);
        return;
      }
      if (data === undefined) {
        notify("PLANE_PARSE_FAILED");
      } else if (Array.isArray(data)) {
        notify("PLANE_RECV_LIST", { items: data, hasNext: hasNextPage(document, location.href) });
      } else {
        notify("PLANE_RECV_ITEM", data);
        if (site?.id === "japaneseasmr") {
          document.addEventListener("click", (event) => {
            if (event.target instanceof Element && event.target.closest("a")) {
              event.preventDefault();
              event.stopImmediatePropagation();
            }
          }, true);
        }
      }
    };
    const extensionOrigin = chrome.runtime.getURL("").replace(/\/$/, "");
    const notify = (type, data) => host.postMessage({ type, data }, extensionOrigin);
    let requested = false;
    let attempts = 0;
    let firstCardAt = 0;
    window.addEventListener("message", (event) => {
      if (event.source !== host || event.origin !== extensionOrigin || requested)
        return;
      if (event.data?.type === "PLANE_REQUEST_DATA") {
        requested = true;
        report();
      }
    });
    if (document.readyState === "complete")
      notify("PLANE_IFRAME_READY");
    else
      window.addEventListener("load", () => notify("PLANE_IFRAME_READY"), { once: true });
  }
})();
