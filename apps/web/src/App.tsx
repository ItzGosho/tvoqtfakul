import { CityPage } from './pages/public/CityPage';
import { UniversityPage } from './pages/public/UniversityPage';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { StatusPage } from './components/ui';
import { CalculatorPage } from './pages/public/CalculatorPage';
import { AboutPage } from './pages/public/AboutPage';
import { ProgrammePage } from './pages/public/ProgrammePage';
import { SecondDziPage } from './pages/public/SecondDziPage';
import { DirectionsPage } from './pages/public/DirectionsPage';
import { DirectionPage } from './pages/public/DirectionPage';
import { DziPage } from './pages/public/DziPage';
import { CalendarPage } from './pages/public/CalendarPage';
import { HowItWorksPage } from './pages/public/HowItWorksPage';
import { PrivacyPage } from './pages/public/PrivacyPage';
import { AuthPage } from './pages/account/AuthPage';
import { SettingsPage } from './pages/account/SettingsPage';
import { DashboardPage } from './pages/student/DashboardPage';
import { ProfilePage } from './pages/student/ProfilePage';
import { StudentClassesPage } from './pages/student/StudentClassesPage';
import { InterviewPage } from './pages/student/InterviewPage';
import { TeacherPage } from './pages/teacher/TeacherPage';
import { ClassDashboardPage } from './pages/teacher/ClassDashboardPage';
import { AdminPage } from './pages/admin/AdminPage';
import { TeachersAdminPage } from './pages/admin/TeachersAdminPage';
import { FormulasPage } from './pages/admin/FormulasPage';
import { FormulaEditorPage } from './pages/admin/FormulaEditorPage';
import { MinimumsPage } from './pages/admin/MinimumsPage';
import { FlagsPage } from './pages/admin/FlagsPage';
import { AuditPage } from './pages/admin/AuditPage';
import { UsagePage } from './pages/admin/UsagePage';
import { ConsultantsAdminPage } from './pages/admin/ConsultantsAdminPage';
import { ComparePage } from './pages/public/ComparePage';
import { QuestionsPage } from './pages/student/QuestionsPage';
import { ConsultantPage } from './pages/consultant/ConsultantPage';
import { Protected } from './layout/Protected';
import { Layout } from './layout/Layout';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<AboutPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="calculator" element={<CalculatorPage />} />
        <Route path="universities/:code" element={<UniversityPage />} />
        <Route path="cities/:id" element={<CityPage />} />
        <Route path="programmes/:id" element={<ProgrammePage />} />
        <Route path="login" element={<AuthPage />} />
        <Route path="register" element={<AuthPage register />} />
        <Route path="second-dzi" element={<SecondDziPage />} />
        <Route path="directions" element={<DirectionsPage />} />
        <Route path="directions/:code" element={<DirectionPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="dzi" element={<DziPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="how-it-works" element={<HowItWorksPage />} />
        <Route path="accuracy" element={<Navigate to="/how-it-works" replace />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route element={<Protected />}>
          <Route path="interview" element={<InterviewPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route element={<Protected role="student" />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="classes" element={<StudentClassesPage />} />
          <Route path="questions" element={<QuestionsPage />} />
        </Route>
        <Route element={<Protected role="consultant" />}>
          <Route path="consultant" element={<ConsultantPage />} />
        </Route>
        <Route element={<Protected role="teacher" />}>
          <Route path="teacher" element={<TeacherPage />} />
          <Route path="teacher/classes/:id" element={<ClassDashboardPage />} />
        </Route>
        <Route element={<Protected role="admin" />}>
          <Route path="admin" element={<AdminPage />} />
          <Route path="admin/teachers" element={<TeachersAdminPage />} />
          <Route path="admin/consultants" element={<ConsultantsAdminPage />} />
          <Route path="admin/formulas" element={<FormulasPage />} />
          <Route path="admin/formulas/:id" element={<FormulaEditorPage />} />
          <Route path="admin/minimums" element={<MinimumsPage />} />
          <Route path="admin/flags" element={<FlagsPage />} />
          <Route path="admin/audit" element={<AuditPage />} />
          <Route path="admin/usage" element={<UsagePage />} />
        </Route>
        <Route
          path="*"
          element={
            <StatusPage title="Тази страница не съществува" description="Адресът може да е стар или написан с грешка.">
              <Link className="primary" to="/directions">
                Открий посока
              </Link>
              <Link className="secondary" to="/">
                Към началото
              </Link>
            </StatusPage>
          }
        />
      </Route>
    </Routes>
  );
}
