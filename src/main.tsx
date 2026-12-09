import { CssBaseline, ThemeProvider } from '@mui/material';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/open-sans/400.css';
import '@fontsource/epilogue/500.css';
import BreakpointsProvider from 'providers/BreakpointsProvider';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import router from 'routes/router';
import { WorkspaceProvider } from 'siduper/Workspace';
import { theme } from 'theme/theme';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <BreakpointsProvider>
        <CssBaseline />
        <WorkspaceProvider>
          <RouterProvider router={router} />
        </WorkspaceProvider>
      </BreakpointsProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
