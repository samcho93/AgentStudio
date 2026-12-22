import JSZip from 'jszip';
import { chatgptTarget } from './chatgpt';
import { claudeTarget } from './claude';
import { museTarget } from './muse';
import { openaiTarget } from './openai';
import type { Files, Target } from './common';

export const TARGETS: Target[] = [claudeTarget, openaiTarget, chatgptTarget, museTarget];
export type { Files, Target, TargetId } from './common';

export async function zipFiles(files: Files): Promise<Blob> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) zip.file(path, content);
  return zip.generateAsync({ type: 'blob' });
}
