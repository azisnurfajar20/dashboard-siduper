import { Suspense, lazy } from 'react';
import { createBrowserRouter, Outlet } from 'react-router-dom';
import App from '../App.tsx';
import AuthLayout from 'layouts/auth-layout';
import PageLoader from 'components/loading/PageLoader';
import SignIn from 'pages/authentication/SignIn';
import { ForgotPassword, ResetPassword } from 'pages/authentication/Recovery';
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
const Administration = lazy(() => import('pages/access/Administration'));
const AccountProfile = lazy(() => import('pages/access/AccountProfile'));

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
        { path: paths.manageUsers, element: <Administration module="users" /> },
        { path: paths.manageSchools, element: <Administration module="schools" /> },
        { path: paths.managePermissions, element: <Administration module="permissions" /> },
        { path: paths.audit, element: <Administration module="audit" /> },
        { path: paths.settings, element: <Administration module="settings" /> },
        { path: paths.profile, element: <AccountProfile /> },
      ],
    },
    { element: <AuthLayout />, children: [
      { path: paths.signin, element: <SignIn /> },
      { path: paths.forgot, element: <ForgotPassword /> },
      { path: paths.reset, element: <ResetPassword /> },
    ] },
    { path: '*', element: <Page404 /> },
  ],
}]);
