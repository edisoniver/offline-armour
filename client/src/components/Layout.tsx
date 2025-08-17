import { AppBar, Box, Container, Toolbar, Typography } from '@mui/material';

export default function Layout({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flex: 1 }}>Offline Armour</Typography>
          {right}
        </Toolbar>
      </AppBar>
      <Container sx={{ py: 2, flex: 1 }}>{children}</Container>
    </Box>
  );
}


