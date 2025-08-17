import { useEffect, useState } from 'react';
import { fetchDefects, fetchDefectHistory, fetchDefectPhotos } from '../lib/api';
import { db } from '../lib/db';

export default function DefectPanel() {
  const [loading, setLoading] = useState(false);
  const [defects, setDefects] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [history, setHistory] = useState<any>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await fetchDefects();
      setDefects(data as any[]);
      await db.defectSnapshots.put({ id: String(Date.now()), fetchedAt: Date.now(), defects: data });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function selectDefect(d: any) {
    setSelected(d);
    try {
      const [p, h] = await Promise.all([
        fetchDefectPhotos(d.id ?? d.defectId ?? d.DefectID),
        fetchDefectHistory(d.id ?? d.defectId ?? d.DefectID),
      ]);
      setPhotos(p as any[]);
      setHistory(h);
    } catch (e) {
      console.error(e);
    }
  }

  return (
    <div style={{ borderLeft: '1px solid #444', paddingLeft: 12, minWidth: 320 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h3 style={{ margin: 0 }}>Defects</h3>
        <button onClick={load} disabled={loading}>{loading ? 'Loading...' : 'Refresh'}</button>
      </div>
      <ul style={{ maxHeight: 200, overflow: 'auto', paddingLeft: 16 }}>
        {defects?.map((d: any) => (
          <li key={String(d.id ?? d.defectId ?? d.DefectID)}>
            <button onClick={() => selectDefect(d)}>
              {String(d.name ?? d.DefectName ?? d.title ?? d.id)}
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: 0 }}>Selected</h4>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(selected, null, 2)}</pre>
          <h4 style={{ margin: '8px 0 0' }}>Photos</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {photos?.map((p: any, idx: number) => (
              <img key={idx} src={p.url ?? p.imageUrl ?? p} alt="photo" style={{ maxWidth: 120, maxHeight: 120, objectFit: 'cover' }} />
            ))}
          </div>
          <h4 style={{ margin: '8px 0 0' }}>History</h4>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(history, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}


