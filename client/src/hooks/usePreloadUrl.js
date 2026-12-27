import { useRerender } from "./useRerender";

const settledUrls = new Set();

export function usePreloadUrl(url) {
  const rerender = useRerender();

  if (!url || settledUrls.has(url)) {
    return false;
  }

  const img = new Image();
  img.src = url;

  if (img.complete) {
    settledUrls.add(url);
    return false;
  }

  const markSettled = () => {
    settledUrls.add(url);
    rerender();
  };

  img.onload = markSettled;
  img.onerror = markSettled;
  return true;
}
