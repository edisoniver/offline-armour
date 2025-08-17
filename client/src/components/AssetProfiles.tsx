import { useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../lib/db';
import type { AssetProfile } from '../lib/db';
import { Box, Button, Divider, List, ListItem, ListItemButton, ListItemText, TextField, Typography } from '@mui/material';

export default function AssetProfiles({ onUse }: { onUse: (payload: unknown, profileName?: string) => void }) {
  const [profiles, setProfiles] = useState<AssetProfile[]>([]);
  const [name, setName] = useState('');
  const [payload, setPayload] = useState('');

  async function refresh() {
    const list = await db.table('assetProfiles').orderBy('updatedAt').reverse().toArray();
    setProfiles(list as AssetProfile[]);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function addProfile() {
    if (!name.trim() || !payload.trim()) return;
    const now = Date.now();
    const item: AssetProfile = { id: uuidv4(), name: name.trim(), payload: JSON.parse(payload), createdAt: now, updatedAt: now };
    await db.table('assetProfiles').put(item);
    setName('');
    setPayload('');
    refresh();
  }

  async function removeProfile(id: string) {
    await db.table('assetProfiles').delete(id);
    refresh();
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="subtitle1">Asset Payloads</Typography>
      <TextField size="small" label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField size="small" label="Payload JSON" multiline minRows={3} value={payload} onChange={(e) => setPayload(e.target.value)} />
      <Button size="small" variant="outlined" onClick={addProfile}>Save Payload</Button>
      <Divider />
      <List dense sx={{ maxHeight: 200, overflow: 'auto' }}>
        {profiles.map((p) => (
          <ListItem key={p.id} secondaryAction={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" onClick={() => onUse(p.payload, p.name)}>Use</Button>
              <Button size="small" color="error" onClick={() => removeProfile(p.id)}>Delete</Button>
            </Box>
          }>
            <ListItemButton onClick={() => onUse(p.payload, p.name)}>
              <ListItemText primary={p.name} secondary={new Date(p.updatedAt).toLocaleString()} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </Box>
  );
}


