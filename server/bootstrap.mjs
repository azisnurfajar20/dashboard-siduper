import { config as loadDotenv } from 'dotenv';
import { createApp } from './app.mjs';
import { authConfig, googleCredentials } from './access/config.mjs';
import { createDirectory } from './access/directory.mjs';
import { createSupabase } from './access/supabase.mjs';
import { createAudit, createDatabase, directoryWriteLock, persistentSessionStore } from './access/storage.mjs';
import { createSheetsService } from './sheets.mjs';
import { createPhotoService } from './photos.mjs';
import { studentFolderRoot } from './id-card-config.mjs';
import { createStudentFolderService } from './id-card.mjs';

loadDotenv({ path: ['.env.local', '.env'], quiet: true });

export async function configuredApp(env = process.env, html) {
  const config = authConfig(env);
  const credentials = await googleCredentials(env);
  const sheets = createSheetsService({ spreadsheetId: config.studentSheet, credentials });
  let directory, supabase, database;
  if (config.provider === 'supabase') {
    if (config.serverless) database = createDatabase(config);
    directory = createDirectory({
      spreadsheetId: config.userSheet, tabs: config.tabs,
      credentials: (await googleCredentials(env, 'GOOGLE_USER', false)) ?? credentials,
      writeLock: database ? directoryWriteLock(database) : undefined,
    });
    supabase = createSupabase(config);
  }
  const app = await createApp({
    config, sheets, photos: createPhotoService({ credentials }),
    folders: createStudentFolderService({ credentials, folderId: env.GOOGLE_DRIVE_STUDENT_FOLDER_ID?.trim() || studentFolderRoot }), directory, supabase, html,
    audit: createAudit({ sessionDir: config.sessionDir, database }),
    sessionStore: database ? persistentSessionStore(database) : undefined,
  });
  return { app, config };
}
