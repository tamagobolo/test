// Popup controller - ties together UI, content script, and background

document.addEventListener("DOMContentLoaded", () => {
  const btnAuth = document.getElementById("btn-auth");
  const btnFetch = document.getElementById("btn-fetch");
  const btnExport = document.getElementById("btn-export");
  const authStatus = document.getElementById("auth-status");
  const authText = document.getElementById("auth-text");
  const spreadsheetIdInput = document.getElementById("spreadsheet-id");
  const sheetNameInput = document.getElementById("sheet-name");
  const maxScrollInput = document.getElementById("max-scroll");
  const progressSection = document.getElementById("progress-section");
  const progressFill = document.getElementById("progress-fill");
  const progressText = document.getElementById("progress-text");
  const resultSection = document.getElementById("result-section");
  const resultCount = document.getElementById("result-count");
  const resultLink = document.getElementById("result-link");
  const errorSection = document.getElementById("error-section");
  const errorText = document.getElementById("error-text");

  let collectedBookmarks = [];

  // --- Helpers ---

  function showError(msg) {
    errorSection.classList.remove("hidden");
    errorText.textContent = msg;
  }

  function clearError() {
    errorSection.classList.add("hidden");
    errorText.textContent = "";
  }

  function showProgress(show) {
    if (show) {
      progressSection.classList.remove("hidden");
    } else {
      progressSection.classList.add("hidden");
    }
  }

  function updateProgress(pct, text) {
    progressFill.style.width = `${pct}%`;
    progressText.textContent = text;
  }

  function setAuthState(connected) {
    if (connected) {
      authStatus.className = "status-badge connected";
      authText.textContent = "Google接続済み";
      btnAuth.textContent = "再認証";
      btnFetch.disabled = false;
    } else {
      authStatus.className = "status-badge disconnected";
      authText.textContent = "Google未接続";
      btnAuth.textContent = "Googleアカウント連携";
      btnFetch.disabled = true;
    }
  }

  // --- Load saved settings ---

  chrome.storage.local.get(
    ["spreadsheetId", "sheetName", "maxScroll"],
    (data) => {
      if (data.spreadsheetId) spreadsheetIdInput.value = data.spreadsheetId;
      if (data.sheetName) sheetNameInput.value = data.sheetName;
      if (data.maxScroll) maxScrollInput.value = data.maxScroll;
    }
  );

  // Save settings on change
  function saveSettings() {
    chrome.storage.local.set({
      spreadsheetId: spreadsheetIdInput.value.trim(),
      sheetName: sheetNameInput.value.trim() || "Bookmarks",
      maxScroll: parseInt(maxScrollInput.value, 10) || 50,
    });
  }

  spreadsheetIdInput.addEventListener("change", saveSettings);
  sheetNameInput.addEventListener("change", saveSettings);
  maxScrollInput.addEventListener("change", saveSettings);

  // --- Check auth on load ---

  chrome.runtime.sendMessage({ action: "checkAuth" }, (response) => {
    setAuthState(response && response.success);
  });

  // --- Auth button ---

  btnAuth.addEventListener("click", () => {
    clearError();
    btnAuth.disabled = true;

    chrome.runtime.sendMessage({ action: "authenticate" }, (response) => {
      btnAuth.disabled = false;
      if (response && response.success) {
        setAuthState(true);
      } else {
        setAuthState(false);
        showError(response?.error || "認証に失敗しました");
      }
    });
  });

  // --- Fetch bookmarks button ---

  btnFetch.addEventListener("click", async () => {
    clearError();
    resultSection.classList.add("hidden");
    collectedBookmarks = [];
    btnExport.disabled = true;

    const maxScrolls = parseInt(maxScrollInput.value, 10) || 50;

    // Get active tab
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (
      !tab ||
      (!tab.url.includes("x.com/i/bookmarks") &&
        !tab.url.includes("twitter.com/i/bookmarks"))
    ) {
      showError("x.com/i/bookmarks を開いた状態で実行してください");
      return;
    }

    // Inject content script if not already there
    try {
      await chrome.tabs.sendMessage(tab.id, { action: "ping" });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"],
      });
      // Wait for script to initialize
      await new Promise((r) => setTimeout(r, 500));
    }

    showProgress(true);
    updateProgress(0, "スクロールしてブックマークを取得中...");

    btnFetch.disabled = true;

    // Listen for progress updates
    const progressListener = (message) => {
      if (message.action === "scrapeProgress") {
        const pct = Math.round((message.current / message.total) * 100);
        updateProgress(
          pct,
          `スクロール ${message.current}/${message.total} - ${message.count}件取得`
        );
      }
    };
    chrome.runtime.onMessage.addListener(progressListener);

    chrome.tabs.sendMessage(
      tab.id,
      { action: "fetchBookmarks", maxScrolls },
      (response) => {
        chrome.runtime.onMessage.removeListener(progressListener);
        showProgress(false);
        btnFetch.disabled = false;

        if (chrome.runtime.lastError) {
          showError(
            "コンテンツスクリプトとの通信に失敗しました。ページをリロードしてください。"
          );
          return;
        }

        if (response && response.success) {
          collectedBookmarks = response.bookmarks;
          resultSection.classList.remove("hidden");
          resultCount.textContent = `${collectedBookmarks.length}件のブックマークを取得しました`;
          resultLink.classList.add("hidden");

          if (collectedBookmarks.length > 0) {
            btnExport.disabled = false;
          } else {
            showError("ブックマークが見つかりませんでした");
          }
        } else {
          showError(response?.error || "ブックマークの取得に失敗しました");
        }
      }
    );
  });

  // --- Export button ---

  btnExport.addEventListener("click", () => {
    clearError();

    if (collectedBookmarks.length === 0) {
      showError("先にブックマークを取得してください");
      return;
    }

    const spreadsheetId = spreadsheetIdInput.value.trim();
    const sheetName = sheetNameInput.value.trim() || "Bookmarks";

    btnExport.disabled = true;
    showProgress(true);
    updateProgress(50, "スプレッドシートに書き込み中...");

    chrome.runtime.sendMessage(
      {
        action: "exportToSheets",
        spreadsheetId,
        sheetName,
        bookmarks: collectedBookmarks,
      },
      (response) => {
        showProgress(false);
        btnExport.disabled = false;

        if (response && response.success) {
          resultSection.classList.remove("hidden");
          resultCount.textContent = `${response.count}件をスプレッドシートに書き出しました`;

          // Save the spreadsheet ID for next time
          spreadsheetIdInput.value = response.spreadsheetId;
          saveSettings();

          resultLink.href = response.url;
          resultLink.classList.remove("hidden");
        } else {
          showError(response?.error || "書き出しに失敗しました");
        }
      }
    );
  });
});
