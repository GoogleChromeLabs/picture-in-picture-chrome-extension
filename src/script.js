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

function getVideoArea(video) {
  const rect = video.getClientRects()[0] || { width: 0, height: 0 };
  return rect.width * rect.height;
}

function findLargestPlayingVideo() {
  const videos = Array.from(document.querySelectorAll('video'))
    .filter(video => video.readyState != 0)
    .filter(video => video.disablePictureInPicture == false)
    .sort((v1, v2) => getVideoArea(v2) - getVideoArea(v1));

  if (videos.length === 0) {
    return;
  }

  return videos[0];
}

async function requestPictureInPicture(video) {
  await video.requestPictureInPicture();
  const observer = new ResizeObserver(maybeUpdatePictureInPictureVideo);
  observer.observe(video);
  video.addEventListener('leavepictureinpicture', () => observer.disconnect(), { once: true });
}

function maybeUpdatePictureInPictureVideo(entries, observer) {
  if (!document.pictureInPictureElement) {
    observer.disconnect();
    return;
  }
  const video = findLargestPlayingVideo();
  if (video && video !== document.pictureInPictureElement) {
    observer.disconnect();
    requestPictureInPicture(video);
  }
}

// Run by background.js only in the frame it picks from the result below.
function togglePictureInPicture() {
  if (document.pictureInPictureElement) {
    return document.exitPictureInPicture();
  }
  const video = findLargestPlayingVideo();
  if (video) {
    return requestPictureInPicture(video);
  }
}

(() => {
  const video = findLargestPlayingVideo();
  return {
    inPictureInPicture: Boolean(document.pictureInPictureElement),
    videoArea: video ? getVideoArea(video) : null,
  };
})();
