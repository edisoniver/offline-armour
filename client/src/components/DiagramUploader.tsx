import { useRef } from 'react';
import { db } from '../lib/db';
import type { Diagram } from '../lib/db';
import { v4 as uuidv4 } from 'uuid';
import { useAppStore } from '../store/useStore';

export default function DiagramUploader({ assetProfileId }: { assetProfileId?: string | null }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { setDiagrams, currentPayloadHash, currentFolderName } = useAppStore();

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);
    for (const file of fileArray) {
      const reader = new FileReader();
      await new Promise<void>((resolve) => {
        reader.onload = async () => {
          const id = uuidv4();
          const now = Date.now();
          const diagram: Diagram = {
            id,
            name: file.name,
            createdAt: now,
            updatedAt: now,
            imageDataUrl: String(reader.result),
            assetProfileId: assetProfileId ?? null,
            payloadHash: currentPayloadHash,
            folderName: currentFolderName,
          };
          await db.diagrams.put(diagram);
          resolve();
        };
        reader.readAsDataURL(file);
      });
    }
    // Reload all diagrams after upload
    const all = await db.diagrams.orderBy('updatedAt').reverse().toArray();
    setDiagrams(all);
  }

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  );
}


