/** Running inside a claude.ai Artifact (the platform provides window.claude.use). */
export const isArtifact = () => typeof window !== 'undefined' && typeof (window as unknown as { claude?: { use?: unknown } }).claude?.use === 'function';

type Downloads = { save(o: { filename: string; data: Blob | string }): Promise<unknown> };
type ClaudeUse = { use(name: string): Promise<unknown> };

/**
 * Save a generated file. In an Artifact the frame can't download directly, so this goes through the
 * platform's `downloads` capability (the viewer confirms). Returns false if the file couldn't be offered.
 */
export async function saveFile(filename: string, text: string | Blob, type: string): Promise<boolean> {
  if (isArtifact()) {
    const dl = (await (window as unknown as { claude: ClaudeUse }).claude.use('downloads')) as Downloads | null;
    if (!dl) return false;
    try {
      await dl.save({ filename, data: text instanceof Blob ? text : new Blob([text], { type }) });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
