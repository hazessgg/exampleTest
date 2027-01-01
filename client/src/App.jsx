import { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { session } from './api';
import Layout from './components/Layout';
import AuthPage from './pages/AuthPage';
import TeacherHome from './pages/TeacherHome';
import ClassesPage from './pages/ClassesPage';
import ExamEditor from './pages/ExamEditor';
import ResultsPage from './pages/ResultsPage';
import AttemptPage from './pages/AttemptPage';
import StudentHome from './pages/StudentHome';
import TakeExam from './pages/TakeExam';
import AdminHome from './pages/AdminHome';
import QuestionBankPage from './pages/QuestionBankPage';
import LearningPage from './pages/LearningPage';
import CoursesPage from './pages/CoursesPage';
import TeacherCoursesPage from './pages/TeacherCoursesPage';
import ManualExamPage from './pages/ManualExamPage';
import SearchPage from './pages/SearchPage';
import NotificationPage from './pages/NotificationPage';
import ProfilePage from './pages/ProfilePage';
import ExamIndexPage from './pages/ExamIndexPage';
import AttemptHistoryPage from './pages/AttemptHistoryPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  const [user, setUser] = useState(session.user);

  if (!user || !session.token) {
    return <AuthPage onAuth={setUser} />;
  }

  const logout = () => { session.clear(); setUser(null); };
  const teacher = user.role === 'teacher';
  const admin = user.role === 'admin';

  return (
    <Layout user={user} onLogout={logout}>
      <Routes>
        {admin ? (
          <>
            <Route path="/" element={<AdminHome />} />
            <Route path="/users" element={<AdminHome />} />
          </>
        ) : teacher ? (
          <>
            <Route path="/" element={<TeacherHome />} />
            <Route path="/classes" element={<ClassesPage />} />
            <Route path="/question-bank" element={<QuestionBankPage />} />
            <Route path="/courses" element={<TeacherCoursesPage />} />
            <Route path="/exams" element={<ExamIndexPage />} />
            <Route path="/exams/new" element={<ManualExamPage />} />
            <Route path="/exams/:id" element={<ExamEditor />} />
            <Route path="/exams/:id/results" element={<ResultsPage />} />
            <Route path="/attempts/:id" element={<AttemptPage />} />
          </>
        ) : (
          <>
            <Route path="/" element={<StudentHome />} />
            <Route path="/take/:id" element={<TakeExam />} />
            <Route path="/attempts/:id" element={<AttemptPage />} />
            <Route path="/learning" element={<LearningPage />} />
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/attempts" element={<AttemptHistoryPage />} />
          </>
        )}
        <Route path="/search" element={<SearchPage />} />
        <Route path="/notifications" element={<NotificationPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
