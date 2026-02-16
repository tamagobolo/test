// Background service worker
// Handles Google OAuth2 authentication and Sheets API calls

const SHEETS_API_BASE = "https://www.googleapis.com/v4/spreadsheets";

// --- Auth ---

async function getAuthToken(interactive = true) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (token) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(token);
      }
    });
  });
}

async function removeAuthToken(token) {
  return new Promise((resolve) => {
    chrome.identity.removeCachedAuthToken({ token }, () => {
      resolve();
    });
  });
}

// --- Sheets API helpers ---

async function sheetsRequest(path, options = {}) {
  const token = await getAuthToken(false);
  const url = `${SHEETS_API_BASE}${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (response.status === 401) {
    // Token expired, remove and retry once
    await removeAuthToken(token);
    const newToken = await getAuthToken(true);
    const retryResponse = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${newToken}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    if (!retryResponse.ok) {
      const errData = await retryResponse.json().catch(() => ({}));
      throw new Error(errData.error?.message || `API error: ${retryResponse.status}`);
    }
    return retryResponse.json();
  }

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error?.message || `API error: ${response.status}`);
  }

  return response.json();
}

async function createSpreadsheet(title) {
  const data = await sheetsRequest("", {
    method: "POST",
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: "Bookmarks",
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });
  return data.spreadsheetId;
}

async function writeToSheet(spreadsheetId, sheetName, bookmarks) {
  const headers = [
    "表示名",
    "ユーザー名",
    "プロフィールURL",
    "ツイート本文",
    "ツイートURL",
    "日時",
    "メディアURL",
    "引用ツイート",
  ];

  const rows = [headers];

  bookmarks.forEach((bm) => {
    rows.push([
      bm.displayName || "",
      bm.username ? `@${bm.username}` : "",
      bm.profileUrl || "",
      bm.tweetText || "",
      bm.tweetUrl || "",
      bm.datetime || "",
      bm.mediaUrls || "",
      bm.hasQuote ? "あり" : "",
    ]);
  });

  const range = `${sheetName}!A1`;

  // Clear existing data first
  await sheetsRequest(
    `/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`,
    { method: "POST", body: JSON.stringify({}) }
  ).catch(() => {
    // Sheet might not exist yet, ignore clear errors
  });

  // Write data
  await sheetsRequest(
    `/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({
        range,
        majorDimension: "ROWS",
        values: rows,
      }),
    }
  );

  // Format header row (bold + background color)
  await sheetsRequest(`/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: {
              sheetId: 0,
              startRowIndex: 0,
              endRowIndex: 1,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.11, green: 0.63, blue: 0.95 },
                textFormat: {
                  bold: true,
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                },
              },
            },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          autoResizeDimensions: {
            dimensions: {
              sheetId: 0,
              dimension: "COLUMNS",
              startIndex: 0,
              endIndex: headers.length,
            },
          },
        },
      ],
    }),
  });

  return rows.length - 1; // exclude header
}

// --- Message handler ---

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === "authenticate") {
    getAuthToken(true)
      .then((token) => {
        sendResponse({ success: true, token });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (message.action === "checkAuth") {
    getAuthToken(false)
      .then((token) => {
        sendResponse({ success: true, token });
      })
      .catch(() => {
        sendResponse({ success: false });
      });
    return true;
  }

  if (message.action === "exportToSheets") {
    const { spreadsheetId, sheetName, bookmarks } = message;

    (async () => {
      try {
        let targetId = spreadsheetId;

        // Create new spreadsheet if no ID provided
        if (!targetId) {
          const title = `X Bookmarks ${new Date().toLocaleDateString("ja-JP")}`;
          targetId = await createSpreadsheet(title);
        }

        const count = await writeToSheet(targetId, sheetName, bookmarks);
        const url = `https://docs.google.com/spreadsheets/d/${targetId}`;

        sendResponse({
          success: true,
          spreadsheetId: targetId,
          url,
          count,
        });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();

    return true;
  }

  // Relay progress from content script to popup
  if (message.action === "scrapeProgress") {
    chrome.runtime.sendMessage(message).catch(() => {
      // Popup might not be open
    });
  }
});
