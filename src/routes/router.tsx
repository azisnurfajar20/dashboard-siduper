import { Suspense, lazy } from 'react';
import { createBrowserRouter, Outlet } from 'react-router-dom';
import App from '../App.tsx';
import AuthLayout from 'layouts/auth-layout';
import PageLoader from 'components/loading/PageLoader';
import SignIn from 'pages/authentication/SignIn';
import Page404 from 'pages/errors/Page404';
import { WorkspaceLayout } from 'siduper/Workspace';
import { tabs } from 'siduper/data';
import paths from './paths';

const Dashboard = lazy(() => import('pages/dashboard/Dashboard'));
const StudentPage = lazy(() => import('siduper/Operations').then(module => ({ default: module.StudentPage })));
const ProcessPage = lazy(() => import('siduper/Operations').then(module => ({ default: module.ProcessPage })));
const IdCardPage = lazy(() => import('siduper/Operations').then(module => ({ default: module.IdCardPage })));
const SourcePage = lazy(() => import('siduper/Operations').then(module => ({ default: module.SourcePage })));
const Reports = lazy(() => import('siduper/Reports'));
const Tracking = lazy(() => import('siduper/tracking/TrackingList'));
const StudentProfile = lazy(() => import('siduper/tracking/StudentProfile'));

export default createBrowserRouter([{
  element: <App />,
  children: [
    {
      element: <WorkspaceLayout><Suspense fallback={<PageLoader height={280} />}><Outlet /></Suspense></WorkspaceLayout>,
      children: [
        { index: true, element: <Dashboard /> },
        { path: paths.tracking, element: <Tracking /> },
        { path: paths.studentProfile, element: <StudentProfile /> },
        { path: paths.attention, element: <Tracking view="attention" /> },
        { path: paths.students, element: <StudentPage /> },
        { path: paths.placement, element: <ProcessPage key="placement" tab={tabs.placement} title="Placement" description="Pantau progres interview, posisi, dan penempatan siswa." /> },
        { path: paths.ojt, element: <ProcessPage key="ojt" tab={tabs.ojt} title="OJT" description="Pantau proses, periode, dan lokasi pelatihan kerja." /> },
        { path: paths.documents, element: <ProcessPage key="documents" tab={tabs.documents} title="Dokumen" description="Lihat checklist dan tautan dokumen per siswa." /> },
        { path: paths.idCard, element: <IdCardPage /> },
        { path: paths.reports, element: <Reports /> },
        { path: paths.status, element: <SourcePage /> },
      ],
    },
    { element: <AuthLayout />, children: [{ path: paths.signin, element: <SignIn /> }] },
    { path: '*', element: <Page404 /> },
  ],
}]);
