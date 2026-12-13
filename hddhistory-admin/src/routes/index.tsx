import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Provider } from "react-redux";
import Layout from "../components/layout/Layout";
import LoginPage from "../pages/users/LoginPage";
import CourseList from "../pages/courses/CourseList";
import LessonList from "../pages/lessons/LessonList";
import ProtectedRoute from "./ProtectedRoute";
import { store } from "../store";
import LessonDetail from "../pages/lessons/LessonDetail";
import LessonCreate from "../pages/lessons/LessonCreate";
import CourseDetail from "../pages/courses/CourseDetail";
import KeypointList from "../pages/keypoints/KeypointList";
import UserProgressSummaryList from "../pages/user-progress/UserProgressSummaryList";
import UserProgressDetail from "../pages/user-progress/UserProgressDetail";
import TheoryList from "../pages/theories/TheoryList";
import TheoryDocumentList from "../pages/theories/TheoryDetail";
import TheoryCreate from "../pages/theories/TheoryCreate";
import ExerciseList from "../pages/exercises/ExerciseList";
import ExerciseCreate from "../pages/exercises/ExerciseCreate";
import ExerciseDetail from "../pages/exercises/ExerciseDetail";
import KeypointDetail from "../pages/keypoints/KeypointDetail";
import SettingsPage from "../pages/setting/Setting";
import CategoryList from "../pages/categories/categoryList";
import LearningImportList from "../pages/learning-imports/LearningImportList";
import LearningImportDetail from "../pages/learning-imports/LearningImportDetail";
import StreakConfigPage from "../pages/streak-config/StreakConfigPage";
import SpacedReviewConfigPage from "../pages/spaced-review-config/SpacedReviewConfigPage";
import GeneratedQuestionsPage from "../pages/generated-questions/GeneratedQuestionsPage";
import CoachPage from "../pages/coach/CoachPage";
import KnowledgeGraphPage from "../pages/knowledge-graph/KnowledgeGraphPage";
import KnowledgeGraphExtractPage from "../pages/knowledge-graph/KnowledgeGraphExtractPage";
import AdminAuditPage from "../pages/admin-audit/AdminAuditPage";
import CommunityChatGuidePage from "../pages/community/CommunityChatGuidePage";
import CommunityModerationPage from "../pages/community/CommunityModerationPage";
import CommunityRoomSuggestionList from "../pages/community/CommunityRoomSuggestionList";
import CommunitySanctionList from "../pages/community/CommunitySanctionList";
import CommunityOfficialProfilePage from "../pages/community/CommunityOfficialProfilePage";
import CommunityTopicList from "../pages/community/CommunityTopicList";
import CommunityWeeklyPage from "../pages/community/CommunityWeeklyPage";
import ReanchorReasonList from "../pages/reanchor-reasons/ReanchorReasonList";
import StatisticsPage from "../pages/statistics/Statistics";
import DriveUploadPage from "../pages/drive-upload/DriveUploadPage";
import CourseImportJobDetail from "../pages/imports/CourseImportJobDetail";
import VoiceoverBatch from "../pages/voiceover/VoiceoverBatch";
import StudyThemeList from "../pages/study-themes/StudyThemeList";
import HistoryVideoList from "../pages/history-videos/HistoryVideoList";
import NotificationsPage from "../pages/notifications/NotificationsPage";

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Provider store={store}>
        <Routes>
          {/* Public route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/drive-upload" element={<DriveUploadPage />} />

            <Route path="/" element={<Layout />}>
              {/* Redirect from "/" to "/course" */}
              <Route index element={<Navigate to="/course" replace />} />

              <Route path="category" element={<CategoryList />} />

              <Route path="learning-imports" element={<LearningImportList />} />
              <Route
                path="learning-imports/:jobId"
                element={<LearningImportDetail />}
              />

              <Route
                path="reanchor-reasons"
                element={<ReanchorReasonList />}
              />

              <Route path="study-themes" element={<StudyThemeList />} />
              <Route path="history-videos" element={<HistoryVideoList />} />
              <Route path="streak-config" element={<StreakConfigPage />} />
              <Route path="spaced-review-config" element={<SpacedReviewConfigPage />} />
              <Route path="generated-questions" element={<GeneratedQuestionsPage />} />
              <Route path="coach" element={<CoachPage />} />
              <Route path="knowledge-graph" element={<KnowledgeGraphPage />} />
              <Route
                path="knowledge-graph/extract"
                element={<KnowledgeGraphExtractPage />}
              />
              <Route path="admin-audit" element={<AdminAuditPage />} />

              <Route
                path="community/moderation"
                element={<CommunityModerationPage />}
              />
              <Route path="community/topics" element={<CommunityTopicList />} />
              <Route
                path="community/official-profile"
                element={<CommunityOfficialProfilePage />}
              />
              <Route
                path="community/room-suggestions"
                element={<CommunityRoomSuggestionList />}
              />
              <Route path="community/weekly" element={<CommunityWeeklyPage />} />
              <Route
                path="community/sanctions"
                element={<CommunitySanctionList />}
              />
              <Route
                path="community/chat-guide"
                element={<CommunityChatGuidePage />}
              />

              <Route path="course" element={<CourseList />} />
              <Route path="course/:courseId" element={<CourseDetail />} />

              <Route path="lesson" element={<LessonList />} />
              <Route path="lesson/create" element={<LessonCreate />} />
              <Route path="lesson/:lessonId" element={<LessonDetail />} />



              <Route path="keypoint" element={<KeypointList />} />
              <Route path="keypoint/:keypointId" element={<KeypointDetail />} />

              <Route path="theory" element={<TheoryList />} />
              <Route path="theory/:theoryId" element={<TheoryDocumentList />} />
              <Route path="theory/create" element={<TheoryCreate />} />

              <Route path="exercise" element={<ExerciseList />} />
              <Route path="exercise/:exerciseId" element={<ExerciseDetail />} />
              <Route path="exercise/create" element={<ExerciseCreate />} />



              <Route
                path="progress/user/:userId"
                element={<UserProgressSummaryList />}
              />
              <Route
                path="progress/user/:userId/course/:courseId"
                element={<UserProgressDetail />}
              />



              <Route path="settings" element={<SettingsPage />} />

              <Route path="statistics" element={<StatisticsPage />} />

              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="voiceover" element={<VoiceoverBatch />} />
              <Route
                path="course-import-jobs/:jobId"
                element={<CourseImportJobDetail />}
              />
              {/* Đường dẫn lạ (kể cả trang đã bỏ như /output, /video/*,
                  /roleplay/*) về trang chủ admin thay vì trang trắng. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </Provider>
    </BrowserRouter>
  );
}
