export async function waitForMarkdownImages(container: HTMLElement): Promise<void> {
  const loadingImages = Array.from(container.querySelectorAll<HTMLImageElement>('.orca-markdown-image'))
    .filter((image) => !image.complete);
  if (loadingImages.length === 0) return;

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(loadingImages.map((image) => image.decode())),
      new Promise<void>((resolve) => { timeout = setTimeout(resolve, 5000); }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

export function measureMarkdownLayout(
  container: HTMLElement | null,
  measure: () => void,
  delay: number,
  exportMode: boolean
): () => void {
  if (!container) return () => {};

  let cancelled = false;
  const timer = setTimeout(async () => {
    if (exportMode) await waitForMarkdownImages(container);
    if (!cancelled) measure();
  }, delay);

  // A remote image can gain its intrinsic height after the first preview pass.
  const observer = exportMode ? undefined : new ResizeObserver(measure);
  observer?.observe(container);

  return () => {
    cancelled = true;
    clearTimeout(timer);
    observer?.disconnect();
  };
}
