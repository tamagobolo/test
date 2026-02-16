// Content script: runs on x.com/i/bookmarks
// Scrapes bookmark tweets from the DOM by auto-scrolling

(() => {
  const SELECTORS = {
    // Each tweet article in the timeline
    tweetArticle: 'article[data-testid="tweet"]',
    // User display name
    displayName: 'div[data-testid="User-Name"] a span',
    // Username/handle link
    userLink: 'div[data-testid="User-Name"] a[role="link"]',
    // Tweet text content
    tweetText: 'div[data-testid="tweetText"]',
    // Timestamp link (contains datetime and tweet URL)
    timestamp: 'time',
    // Media (images)
    media: 'div[data-testid="tweetPhoto"] img',
    // Quote tweet
    quoteTweet: 'div[data-testid="quoteTweet"]',
  };

  function extractBookmarks() {
    const articles = document.querySelectorAll(SELECTORS.tweetArticle);
    const bookmarks = [];

    articles.forEach((article) => {
      try {
        const bookmark = extractTweetData(article);
        if (bookmark) {
          bookmarks.push(bookmark);
        }
      } catch (_e) {
        // Skip tweets that fail to parse
      }
    });

    return bookmarks;
  }

  function extractTweetData(article) {
    // Display name
    const nameEl = article.querySelector(SELECTORS.displayName);
    const displayName = nameEl ? nameEl.textContent.trim() : "";

    // Username (handle)
    const userLinkEl = article.querySelector(SELECTORS.userLink);
    let username = "";
    let profileUrl = "";
    if (userLinkEl) {
      const href = userLinkEl.getAttribute("href");
      if (href) {
        username = href.replace(/^\//, "");
        profileUrl = `https://x.com${href}`;
      }
    }

    // Tweet text
    const textEl = article.querySelector(SELECTORS.tweetText);
    const tweetText = textEl ? textEl.innerText.trim() : "";

    // Timestamp and tweet URL
    const timeEl = article.querySelector(SELECTORS.timestamp);
    let datetime = "";
    let tweetUrl = "";
    if (timeEl) {
      datetime = timeEl.getAttribute("datetime") || "";
      const timeLink = timeEl.closest("a");
      if (timeLink) {
        const href = timeLink.getAttribute("href");
        if (href) {
          tweetUrl = `https://x.com${href}`;
        }
      }
    }

    // Media URLs
    const mediaEls = article.querySelectorAll(SELECTORS.media);
    const mediaUrls = [];
    mediaEls.forEach((img) => {
      const src = img.getAttribute("src");
      if (src && !src.includes("emoji")) {
        mediaUrls.push(src);
      }
    });

    // Has quote tweet
    const hasQuote = !!article.querySelector(SELECTORS.quoteTweet);

    if (!tweetUrl && !tweetText) {
      return null;
    }

    return {
      displayName,
      username,
      profileUrl,
      tweetText,
      tweetUrl,
      datetime,
      mediaUrls: mediaUrls.join(" | "),
      hasQuote,
    };
  }

  async function scrollAndCollect(maxScrolls, onProgress) {
    const seen = new Set();
    const allBookmarks = [];
    let scrollCount = 0;
    let noNewCount = 0;

    while (scrollCount < maxScrolls && noNewCount < 5) {
      const current = extractBookmarks();
      let newCount = 0;

      current.forEach((bm) => {
        if (!seen.has(bm.tweetUrl)) {
          seen.add(bm.tweetUrl);
          allBookmarks.push(bm);
          newCount++;
        }
      });

      if (newCount === 0) {
        noNewCount++;
      } else {
        noNewCount = 0;
      }

      scrollCount++;
      onProgress(scrollCount, maxScrolls, allBookmarks.length);

      // Scroll down
      window.scrollBy(0, window.innerHeight * 2);

      // Wait for content to load
      await new Promise((r) => setTimeout(r, 1500));
    }

    return allBookmarks;
  }

  // Listen for messages from the popup/background
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === "fetchBookmarks") {
      const maxScrolls = message.maxScrolls || 50;

      // Check we're on the bookmarks page
      if (
        !window.location.href.includes("/i/bookmarks")
      ) {
        sendResponse({
          success: false,
          error: "ブックマークページ(x.com/i/bookmarks)を開いてください",
        });
        return true;
      }

      scrollAndCollect(maxScrolls, (current, total, count) => {
        chrome.runtime.sendMessage({
          action: "scrapeProgress",
          current,
          total,
          count,
        });
      })
        .then((bookmarks) => {
          sendResponse({ success: true, bookmarks });
        })
        .catch((err) => {
          sendResponse({ success: false, error: err.message });
        });

      return true; // keep the message channel open for async response
    }

    if (message.action === "ping") {
      sendResponse({ success: true });
      return true;
    }
  });
})();
