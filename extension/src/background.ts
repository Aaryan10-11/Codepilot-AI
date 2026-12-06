// Clicking the toolbar icon (or Alt+Shift+L) opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);

// Show a small marker on the icon while a LeetCode problem is open.
const PROBLEM = /^https:\/\/leetcode\.com\/problems\/[^/]+/;

function mark(tabId: number, url: string | undefined) {
  const onProblem = Boolean(url && PROBLEM.test(url));
  void chrome.action.setBadgeText({ tabId, text: onProblem ? "●" : "" });
  if (onProblem) void chrome.action.setBadgeBackgroundColor({ tabId, color: "#4a8ad6" });
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.url || info.status === "complete") mark(tabId, tab.url);
});
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId).then((tab) => mark(tabId, tab.url), () => undefined);
});
