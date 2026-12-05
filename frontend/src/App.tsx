import { Route, Routes } from "react-router-dom";
import { AppShell } from "./components/shell/app-shell";
import { AgentsPage } from "./pages/agents";
import { ChatPage } from "./pages/chat";
import { CodebasePage } from "./pages/codebase";
import { HistoryPage } from "./pages/history";
import { NotFoundPage } from "./pages/not-found";
import { PlaygroundPage } from "./pages/playground";
import { ProblemsPage } from "./pages/problems";
import { SettingsPage } from "./pages/settings";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<ChatPage />} />
        <Route path="chat/:id" element={<ChatPage />} />
        <Route path="agents" element={<AgentsPage />} />
        <Route path="codebase" element={<CodebasePage />} />
        <Route path="problems" element={<ProblemsPage />} />
        <Route path="playground" element={<PlaygroundPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
