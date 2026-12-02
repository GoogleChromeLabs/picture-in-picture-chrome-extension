// Copyright 2018 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//      http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

chrome.action.onClicked.addListener(async (tab) => {
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id, allFrames: true },
    files: ["script.js"],
  });
  const frames = results.filter(({ result }) => result);
  const target =
    frames.find(({ result }) => result.inPictureInPicture) ||
    frames
      .filter(({ result }) => result.video)
      .map(({ frameId, result: { video } }) => ({ frameId, ...video }))
      .sort((v1, v2) => (v2.visibleArea - v1.visibleArea) || (v2.area - v1.area))[0];
  if (!target) {
    return;
  }
  // Still within the action click's user activation, which requestPictureInPicture needs.
  await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [target.frameId] },
    func: () => togglePictureInPicture(),
  });
});

chrome.runtime.onInstalled.addListener(async () => {
  const { autoPip } = await chrome.storage.local.get({ autoPip: true });
  chrome.contextMenus.create({
    id: "autoPip",
    contexts: ["action"],
    title: "Automatic picture-in-picture (BETA)",
    type: "checkbox",
    checked: autoPip,
  });
  updateContentScripts(autoPip);
});

chrome.runtime.onStartup.addListener(async () => {
  const { autoPip } = await chrome.storage.local.get({ autoPip: true });
  updateContentScripts(autoPip);
});

chrome.contextMenus.onClicked.addListener(({ checked: autoPip }) => {
  chrome.storage.local.set({ autoPip });
  updateContentScripts(autoPip);
  updateOpenTabs(autoPip);
});

async function updateContentScripts(autoPip) {
  chrome.action.setTitle({title: `Automatic picture-in-picture (${autoPip ? "on" : "off"})`});
  chrome.action.setBadgeText({ text: autoPip ? "★" : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#4285F4" });
  chrome.action.setBadgeTextColor({ color: "#fff" });
  // Registered scripts persist across sessions, so registering again would fail.
  const [registered] = await chrome.scripting.getRegisteredContentScripts({ ids: ["autoPip"] });
  if (!autoPip && registered) {
    await chrome.scripting.unregisterContentScripts({ ids: ["autoPip"] });
  } else if (autoPip && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: "autoPip",
      js: ["autoPip.js"],
      matches: ["<all_urls>"],
      runAt: "document_start"
    }]);
  }
}

// Registered content scripts only reach pages loaded afterwards. autoPip.js is not
// injected late because it would override the page's own enterpictureinpicture handler.
async function updateOpenTabs(autoPip) {
  const tabs = await chrome.tabs.query({});
  // allSettled: some tabs can't be scripted (chrome:// pages, discarded tabs).
  await Promise.allSettled(tabs.map((tab) => chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (enabled) => { globalThis.autoPipEnabled = enabled; },
    args: [autoPip],
  })));
}
