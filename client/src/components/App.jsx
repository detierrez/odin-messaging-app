import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@lib/query-client";
import { useStatus } from "@hooks/useQueries";
import { SelectedChatProvider, SocketProvider } from "@providers";
import { Surface } from "./common";
import Aside from "./features/aside/Aside";
import View from "./features/chat/View";
import s from "./App.module.css";

function StatusWatcher() {
  useStatus();
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <StatusWatcher />
      <SocketProvider>
        <SelectedChatProvider>
          <Surface className={s.body}>
            <Aside className={s.aside} />
            <View className={s.main} />
          </Surface>
        </SelectedChatProvider>
      </SocketProvider>
    </QueryClientProvider>
  );
}
