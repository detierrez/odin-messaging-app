import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@lib/query-client";
import { SelectedChatProvider, SocketProvider } from "@providers";
import { ConnectionNotice, Surface } from "./common";
import Aside from "./features/aside/Aside";
import View from "./features/chat/View";
import s from "./App.module.css";

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SocketProvider>
        <ConnectionNotice />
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
